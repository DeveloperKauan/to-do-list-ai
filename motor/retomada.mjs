// Redutor de simulado cronometrado. A aplicação autentica, serializa e grava as revisões.
import {createHash} from 'node:crypto';

const formato = 'prepara:rodada:1';
const campos = ['id','versao','ocorrencia'];
const codigo = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/u.test(x);
const tempo = n => Number.isSafeInteger(n) && n >= 0 && n <= 253402300799999;
const copiaRef = ({id,versao,ocorrencia}) => ({id,versao,ocorrencia});
const mesmaRef = (a,b) => campos.every(k=>a[k]===b[k]);
function exigir(ok, aviso='Rodada ou operação inválida') {
  if (!ok) throw new TypeError(aviso);
}
const tentativaId = (rodadaId, ref) => createHash('sha256')
  .update(JSON.stringify([rodadaId,...campos.map(k=>ref[k])])).digest('hex');

function selecao({estado, modo, segundos, itens}) {
  exigir(estado==='pronto' && modo==='avaliacao' && Number.isInteger(segundos) &&
    segundos>=1 && segundos<=86400 && Array.isArray(itens) && itens.length>=1 &&
    itens.length<=300, 'Use uma seleção de avaliação do servidor');
  const ids=new Set(), variantes=new Set();
  const seguras = itens.map(r => {
    exigir(r?.tipo==='objetiva' && r.versaoRubrica===null && campos.every(k=>codigo(r[k])) &&
      !ids.has(r.id) && !variantes.has(r.ocorrencia), 'Seleção de objetivas incompatível');
    ids.add(r.id);
    variantes.add(r.ocorrencia);
    return Object.freeze({...copiaRef(r), tipo:'objetiva', versaoRubrica:null});
  });
  return Object.freeze({estado, modo, segundos, itens:Object.freeze(seguras)});
}

export function abrirRodada(rodada, {rodadaId, agora}) {
  exigir(codigo(rodadaId) && tempo(agora));
  const selecaoFixa=selecao(rodada);
  const prazo=agora+selecaoFixa.segundos*1000;
  exigir(tempo(prazo), 'Prazo inválido');
  return Object.freeze({formato, rodadaId, rodada:selecaoFixa, inicio:agora, prazo,
    revisao:0, respostas:Object.freeze([]), encerramento:null});
}

function comando(o) {
  exigir(o && ['rodadaId','operacaoId',...campos].every(k=>codigo(o[k])) &&
    typeof o.resposta==='string' && /^[A-E]$/.test(o.resposta) &&
    typeof o.chute==='boolean', 'Resposta inválida');
  return {rodadaId:o.rodadaId, operacaoId:o.operacaoId, ...copiaRef(o),
    resposta:o.resposta, chute:o.chute};
}
function igual(a,b) {
  return mesmaRef(a,b) && a.resposta===b.resposta && a.chute===b.chute;
}
function fechar(estado, motivo, em) {
  return Object.freeze({...estado, revisao:estado.revisao+1, encerramento:Object.freeze({motivo,em})});
}
function registrar(estado, op, agora) {
  const novo=Object.freeze({...op, tentativaId:tentativaId(estado.rodadaId,op), em:agora});
  return Object.freeze({...estado, revisao:estado.revisao+1,
    respostas:Object.freeze([...estado.respostas, novo])});
}

function relogio(estado, agora) {
  const ultimo=estado.encerramento?.em ?? estado.respostas.at(-1)?.em ?? estado.inicio;
  exigir(tempo(agora) && agora>=ultimo, 'Relógio anterior ao último registro');
  return !estado.encerramento && agora>=estado.prazo ? fechar(estado,'tempo',estado.prazo) : estado;
}

// Restaurar após ler da gravação privada. Não autentica JSON do navegador.
export function restaurarRodada(salva) {
  exigir(salva?.formato===formato && Array.isArray(salva.respostas));
  let estado=abrirRodada(salva.rodada,{rodadaId:salva.rodadaId, agora:salva.inicio});
  exigir(estado.prazo===salva.prazo && salva.respostas.length<=estado.rodada.itens.length);
  for (const r of salva.respostas) {
    const op=comando(r);
    exigir(op.rodadaId===estado.rodadaId && tempo(r.em) && r.em<estado.prazo &&
      r.em>=(estado.respostas.at(-1)?.em ?? estado.inicio) &&
      estado.rodada.itens.some(i=>mesmaRef(i,op)) && r.tentativaId===tentativaId(estado.rodadaId,op) &&
      !estado.respostas.some(a=>a.id===op.id || a.operacaoId===op.operacaoId));
    estado=registrar(estado,op,r.em);
  }
  if (salva.encerramento===null) {
    exigir(salva.revisao===estado.revisao);
    return estado;
  }
  const {motivo,em}=salva.encerramento ?? {};
  exigir(tempo(em) && em>=(estado.respostas.at(-1)?.em ?? estado.inicio) &&
    (motivo==='tempo' && em===estado.prazo || motivo==='entrega' && em<estado.prazo) &&
    salva.revisao===estado.revisao+1);
  return fechar(estado,motivo,em);
}

function disponivel(lote, estado, ref) {
  exigir(typeof lote?.disponivelNoSimulado==='function', 'Informe o lote privado vigente');
  return lote.disponivelNoSimulado(estado.rodada,ref)===true;
}
const recibo = ({operacaoId, tentativaId, em}) => ({operacaoId,tentativaId,em});

export function gravarResposta(estado, op, {agora,lote}) {
  const entrada=comando(op);
  exigir(estado.rodadaId===entrada.rodadaId, 'Resposta de outra rodada');
  estado=relogio(estado,agora);
  const retorno=(situacao, comprovante=null) => ({estado,situacao,comprovante});
  const anterior=estado.respostas.find(a=>a.operacaoId===entrada.operacaoId);
  // O recibo anterior confirma a gravação, não a validade editorial da questão.
  if (anterior) return igual(anterior,entrada)
    ? retorno('gravada',recibo(anterior)) : retorno('conflito_operacao');
  if (estado.encerramento) return retorno(estado.encerramento.motivo==='tempo' ? 'prazo_expirado' : 'encerrada');
  const item=estado.rodada.itens.find(i=>mesmaRef(i,entrada));
  if (!item || !disponivel(lote,estado,item)) return retorno('item_indisponivel');
  if (estado.respostas.some(a=>a.id===entrada.id)) return retorno('ja_respondida');
  estado=registrar(estado,entrada,agora);
  return retorno('gravada',recibo(estado.respostas.at(-1)));
}

export function encerrarRodada(estado, {agora}) {
  estado=relogio(estado,agora);
  return estado.encerramento ? estado : fechar(estado,'entrega',agora);
}

// Devolver 'visao' ao titular somente depois de persistir a expiração, se houver.
export function retomarRodada(estado, {agora,lote}) {
  estado=relogio(estado,agora);
  const gravadas=new Map(estado.respostas.map(r=>[r.id,r]));
  const itens=estado.rodada.itens.filter(i=>disponivel(lote,estado,i)).map(i=>{
    const r=gravadas.get(i.id);
    return {...copiaRef(i), marcada:r?.resposta ?? null, chute:r?.chute ?? null, confirmacao:r ? recibo(r) : null};
  });
  return {estado, visao:{rodadaId:estado.rodadaId, revisao:estado.revisao,
    situacao:estado.encerramento ? 'encerrada' : 'em_andamento', encerramento:estado.encerramento,
    prazo:estado.prazo, agora, restantesMs:estado.encerramento ? 0 : estado.prazo-agora, itens}};
}

// Decisão de sincronização, não de gravação. Uma visão deve vir do servidor.
export function reconciliarEnvios(rodadaId, pendentes, visao=null) {
  exigir(codigo(rodadaId) && Array.isArray(pendentes) && pendentes.length<=300 &&
    (visao===null || (visao.rodadaId===rodadaId && ['encerrada','em_andamento'].includes(visao.situacao))),
  'Fila inválida');
  const decisoes=[], ids=new Map();
  for (const p of pendentes) {
    const op=comando(p);
    exigir(op.rodadaId===rodadaId, 'Operação de outra rodada');
    const anterior=ids.get(op.operacaoId);
    if (anterior) {
      exigir(igual(anterior,op), 'Conflito na fila de envio');
      continue;
    }
    ids.set(op.operacaoId,op);
    const item=visao?.itens.find(i=>mesmaRef(i,op));
    let acao;
    if (!visao) acao='aguardar_rede';
    else if (!item) acao='item_indisponivel';
    else if (item.confirmacao) {
      const mesmaOperacao=item.confirmacao.operacaoId===op.operacaoId;
      const mesmoValor=item.marcada===op.resposta && item.chute===op.chute;
      acao=mesmaOperacao ? (mesmoValor ? 'confirmada' : 'conflito_operacao') : 'ja_respondida';
    } else if (visao.situacao==='encerrada') {
      acao=visao.encerramento?.motivo==='tempo' ? 'prazo_expirado' : 'encerrada';
    } else acao='reenviar_mesmo_id';
    decisoes.push({operacaoId:op.operacaoId,acao});
  }
  return decisoes;
}

// A rota deve responder só com 'itens' ao aluno e derivar do lote atual.
// 'eventos' é privado; deduplicar por tentativaId na gravação do histórico.
export function devolutivaRodada(estado, {agora,lote}) {
  const retomada=retomarRodada(estado,{agora,lote});
  estado=retomada.estado;
  if (!estado.encerramento) return {estado, situacao:'aguarde_encerramento', itens:[], eventos:[]};
  exigir(typeof lote.corrigir==='function', 'Lote sem correção');
  const gravadas=new Map(estado.respostas.map(r=>[r.id,r]));
  const itens=[], eventos=[];
  for (const ref of retomada.visao.itens) {
    const r=gravadas.get(ref.id);
    if (!r) {
      itens.push({...copiaRef(ref), situacao:'sem_resposta'});
      continue;
    }
    const tentativa={...copiaRef(r), tentativaId:r.tentativaId, em:new Date(r.em).toISOString(),
      ambiente:'simulado', dica:false, chute:r.chute};
    const {correcao,evento}=lote.corrigir(tentativa,r.resposta,{rodada:estado.rodada,encerrado:true});
    if (correcao?.estado!=='oficial' || typeof correcao.acertou!=='boolean') {
      itens.push({...copiaRef(ref), situacao:'sem_correcao'});
      continue;
    }
    exigir(evento?.tentativaId===r.tentativaId && mesmaRef(evento,r) &&
      evento.correcao==='oficial' && evento.acertou===correcao.acertou, 'Evento incompatível com a correção');
    itens.push({...copiaRef(ref),situacao:'corrigida',acertou:correcao.acertou,
      explicacao:typeof correcao.explicacao==='string' ? correcao.explicacao : null});
    eventos.push(evento);
  }
  return {estado, situacao:'encerrada', itens, eventos};
}
