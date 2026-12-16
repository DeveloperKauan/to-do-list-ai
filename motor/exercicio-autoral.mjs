// Curadoria fechada por padrão. Sem rota, evento, gabarito oficial ou uso de
// material real. O chamador autêntico guarda o contexto e o recibo da tentativa.
import {selarArtefatoEditorial,validarLiberacao} from './conteudo.mjs';

const slug=x=>typeof x==='string' && /^[a-z0-9][a-z0-9._-]{0,71}$/.test(x);
const id=x=>slug(x) && x.startsWith('autoral-') && x.length>8;
const versao=x=>Number.isSafeInteger(x) && x>0;
const limpo=(x,n)=>typeof x==='string' && x.length>0 && x.length<=n && x.trim()===x &&
  !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x);
const data=x=>typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
const camposEscopo=['prova','edicao','matriz','versaoMatriz','competencia'];
const vazio=(estado)=>({estado,exercicio:null});
function exigir(ok) {
  if (!ok) throw new TypeError('Curadoria autoral inválida.');
}
function campos(x,ks) {
  exigir(x && Object.getPrototypeOf(x)===Object.prototype && Object.keys(x).length===ks.length &&
    ks.every(k=>Object.hasOwn(x,k)));
}
function escopo(s) {
  campos(s,camposEscopo);
  exigir(slug(s.prova) && slug(s.matriz) && slug(s.competencia) && versao(s.versaoMatriz) &&
    Number.isInteger(s.edicao) && s.edicao>=2009 && s.edicao<=2100);
  return JSON.stringify(camposEscopo.map(k=>s[k]));
}
export function selarExercicioAutoral(e) {
  campos(e,['id','versao','escopo','papel','fonte','enunciado','opcoes','correta']);
  exigir(id(e.id) && versao(e.versao) && ['pratica','revisao_reservada'].includes(e.papel) &&
    limpo(e.enunciado,2200));
  escopo(e.escopo);
  campos(e.fonte,['tipo','licenca','credito']);
  exigir(e.fonte.tipo==='autoral' && e.fonte.licenca==='licenca-propria' && limpo(e.fonte.credito,160));
  exigir(Array.isArray(e.opcoes) && e.opcoes.length>=2 && e.opcoes.length<=5);
  const vistas=new Set(), textos=new Set();
  for (const o of e.opcoes) {
    campos(o,['id','texto','devolutiva']);
    exigir(slug(o.id) && !vistas.has(o.id) && limpo(o.texto,400) && !textos.has(o.texto) &&
      limpo(o.devolutiva,1600));
    vistas.add(o.id);
    textos.add(o.texto);
  }
  exigir(vistas.has(e.correta));
  return selarArtefatoEditorial({tipo:'exercicio-autoral-v1',documento:e});
}

export function criarExerciciosAutorais({competencias=[],exercicios=[],liberacoes=[],revogados=[]}={}) {
  exigir([competencias,exercicios,liberacoes,revogados].every(Array.isArray));
  const curriculo=new Set(competencias.map(escopo));
  const pacotes=new Map(), versoes=new Map(), publicado=new Map(), bloqueios=new Map();
  for (const e of structuredClone(exercicios)) {
    const selo=selarExercicioAutoral(e), trilha=escopo(e.escopo);
    exigir(curriculo.has(trilha));
    if (!versoes.has(e.id)) versoes.set(e.id,new Map());
    const grupo=versoes.get(e.id);
    const anterior=grupo.values().next().value;
    exigir(!anterior || (anterior.trilha===trilha && anterior.e.papel===e.papel));
    exigir(!grupo.has(e.versao));
    grupo.set(e.versao,{e,selo,trilha});
    pacotes.set(selo,e);
  }
  for (const l of structuredClone(liberacoes)) {
    validarLiberacao(l);
    exigir(pacotes.has(l.sha256) && !publicado.has(l.sha256));
    publicado.set(l.sha256,l.publicarEm);
  }
  for (const v of revogados) {
    campos(v,['sha256','em']);
    exigir(publicado.has(v.sha256) && data(v.em) && v.em>=publicado.get(v.sha256) && !bloqueios.has(v.sha256));
    bloqueios.set(v.sha256,v.em);
  }
  function vigente(r,c) {
    campos(r,['id','versao','escopo']);
    campos(c,['ambiente','avaliacaoEmAndamento','hoje']);
    exigir(id(r.id) && versao(r.versao) && data(c.hoje) && typeof c.avaliacaoEmAndamento==='boolean');
    if (c.ambiente!=='treino' || c.avaliacaoEmAndamento) return {motivo:'apoio_bloqueado'};
    const alvo=escopo(r.escopo);
    const atual=[...(versoes.get(r.id)?.values() ?? [])]
      .filter(v=>publicado.has(v.selo) && publicado.get(v.selo)<=c.hoje)
      .sort((a,b)=>b.e.versao-a.e.versao)[0];
    if (!atual || atual.trilha!==alvo || atual.e.papel!=='pratica' ||
        (bloqueios.has(atual.selo) && bloqueios.get(atual.selo)<=c.hoje)) return {motivo:'sem_exercicio'};
    if (atual.e.versao!==r.versao) return {motivo:'versao_atualizada'};
    return {e:atual.e};
  }
  return Object.freeze({
    consultar(ref,contexto) {
      const {e,motivo}=vigente(ref,contexto);
      if (!e) return vazio(motivo);
      return {estado:'disponivel',exercicio:{id:e.id,versao:e.versao,fonte:{...e.fonte},
        enunciado:e.enunciado,opcoes:e.opcoes.map(({id,texto})=>({id,texto}))}};
    },
    devolverAposTentativaConfirmada(ref,recibo,contexto) {
      const {e,motivo}=vigente(ref,contexto);
      if (!e) return {estado:motivo,devolutiva:null};
      campos(recibo,['tentativaId','id','versao','opcao','chute']);
      exigir(slug(recibo.tentativaId) && recibo.id===e.id && recibo.versao===e.versao &&
        typeof recibo.chute==='boolean');
      const o=e.opcoes.find(op=>op.id===recibo.opcao);
      exigir(Boolean(o));
      // Acerto da atividade, não nota/escore nem evidência de domínio da banca.
      return {estado:'editorial',devolutiva:{texto:o.devolutiva,acertou:recibo.opcao===e.correta,
        tentativaId:recibo.tentativaId}};
    }
  });
}
