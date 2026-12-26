// Servidor/offline: converte uma preferência local VALIDADA e uma escolha
// explícita em PROPOSTA de bloco fixo compatível com o writer. Não cria
// tentativa/sessão, não pontua, não consulta acervo bruto nem autoriza uso.
// O chamador confiável fornece itensDaSessao() do lote inteiro, histórico
// canônico e decisão VIGENTE por ocorrência/uso. Nunca aceitar estes
// argumentos diretamente de browser ou de uma consulta documental.
import {createHash} from 'node:crypto';
import {validarPlanoSemanal,OBJETIVOS_PLANO,DIAS_PLANO} from '../prepara/plano-semanal.js';

const provas=new Set(OBJETIVOS_PLANO.filter(o=>o!=='Vestibulares'));
const camposTrilha=['disciplina','assunto','habilidade'];
const exato=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&
  Reflect.ownKeys(o).length===ks.length&&ks.every(k=>dado(o,k));
function dado(o,k){
  const d=o&&Object.getOwnPropertyDescriptor(o,k);
  return !!d&&d.enumerable&&Object.hasOwn(d,'value');
}
const texto=v=>typeof v==='string'&&v.length>0&&v.length<=256&&v.trim()===v&&!/[\u0000-\u001f\u007f]/u.test(v);
const inteiro=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function densa(xs,max){
  if(!Array.isArray(xs)||Object.getPrototypeOf(xs)!==Array.prototype||xs.length>max||
    Reflect.ownKeys(xs).length!==xs.length+1)return false;
  for(let i=0;i<xs.length;i++)if(!dado(xs,String(i)))return false;
  return true;
}
const congelar=v=>{
  if(v&&typeof v==='object'&&!Object.isFrozen(v)){for(const x of Object.values(v))congelar(x);Object.freeze(v);}
  return v;
};
const abster=(motivo,extra={})=>congelar({estado:'abstencao',motivo,...extra});
const indisponivel=motivo=>congelar({estado:'indisponivel',motivo});
const reconfirmar=motivo=>congelar({estado:'reconfirmar',motivo});
class AutoridadeInconclusiva extends Error{}
const exigir=ok=>{if(!ok)throw TypeError('Recorte de início incompatível');};
const mesmaTrilha=(a,b)=>camposTrilha.every(k=>a[k]===b[k]);
function trilha(x,estrita=true){
  exigir(x&&Object.getPrototypeOf(x)===Object.prototype&&
    (estrita?exato(x,camposTrilha):camposTrilha.every(k=>dado(x,k)))&&camposTrilha.every(k=>texto(x[k])));
  return Object.fromEntries(camposTrilha.map(k=>[k,x[k]]));
}
function escolha(x){
  exigir(exato(x,['dia','prova','edicao','trilha','minutos'])&&DIAS_PLANO.includes(x.dia)&&provas.has(x.prova)&&
    inteiro(x.edicao,2000,2100)&&inteiro(x.minutos,1,60));
  return {dia:x.dia,prova:x.prova,edicao:x.edicao,trilha:trilha(x.trilha),minutos:x.minutos};
}
function planoWriter(x){
  exigir(exato(x,['prova','edicao','trilha','segundos'])&&provas.has(x.prova)&&
    inteiro(x.edicao,2000,2100)&&inteiro(x.segundos,1,3600));
  return {prova:x.prova,edicao:x.edicao,trilha:trilha(x.trilha),segundos:x.segundos};
}
function referencia(x,segundosMax){
  exigir(exato(x,['id','versao','ocorrencia','segundos'])&&[x.id,x.versao,x.ocorrencia].every(texto)&&
    inteiro(x.segundos,1,segundosMax));
  return {id:x.id,versao:x.versao,ocorrencia:x.ocorrencia,segundos:x.segundos};
}
const chave=x=>JSON.stringify([x.id,x.versao,x.ocorrencia]);

// Não ler enunciado, alternativas, gabarito, imagem, texto-base ou nota.
// Cada grupo é o ID canônico inteiro (não cortar variantes antes do veto).
// O lote é de servidor; projeção mínima só para escolha e estimativa.
function recorte(itens){
  exigir(densa(itens,100000));
  const ids=new Set();
  return itens.map(g=>{
    exigir(g&&Object.getPrototypeOf(g)===Object.prototype&&['id','segundos','ocorrencias'].every(k=>dado(g,k))&&
      texto(g.id)&&!ids.has(g.id)&&(g.segundos===null||inteiro(g.segundos,1,Number.MAX_SAFE_INTEGER))&&
      densa(g.ocorrencias,1000)&&g.ocorrencias.length>0);
    ids.add(g.id);
    const refs=new Set(),campos=['id','versao','ocorrencia','prova','edicao','tipo','correcao','classificacao','resolucao','trilhas'];
    const ocorrencias=g.ocorrencias.map(o=>{
      exigir(o&&Object.getPrototypeOf(o)===Object.prototype&&campos.every(k=>dado(o,k))&&
        o.id===g.id&&[o.versao,o.ocorrencia,o.prova,o.tipo,o.correcao,o.classificacao,o.resolucao].every(texto)&&
        inteiro(o.edicao,2000,2100)&&densa(o.trilhas,100)&&!refs.has(chave(o)));
      refs.add(chave(o));
      return {id:o.id,versao:o.versao,ocorrencia:o.ocorrencia,prova:o.prova,edicao:o.edicao,
        tipo:o.tipo,correcao:o.correcao,classificacao:o.classificacao,resolucao:o.resolucao,
        trilhas:o.trilhas.map(t=>trilha(t,false))};
    });
    return {id:g.id,segundos:g.segundos,vetado:ocorrencias.some(o=>o.correcao==='anulada'),ocorrencias};
  });
}
function elegivel(o,p){
  return o.prova===p.prova&&o.edicao===p.edicao&&o.tipo==='objetiva'&&o.correcao==='oficial'&&
    o.classificacao==='revisada'&&o.resolucao==='revisada'&&o.trilhas.length===1&&mesmaTrilha(o.trilhas[0],p.trilha);
}
function permitido(ref,lote,autorizarUso){
  for(const uso of ['treino','resultado']){
    let r;
    try{r=autorizarUso(Object.freeze({lote,id:ref.id,versao:ref.versao,ocorrencia:ref.ocorrencia,uso}));}
    catch{throw new AutoridadeInconclusiva();}
    if(typeof r!=='boolean')throw new AutoridadeInconclusiva();
    if(!r)return false;
  }
  return true;
}
const seloPreferencia=p=>createHash('sha256').update(JSON.stringify(p),'utf8').digest('hex');

export function proporBlocoTreino(arg){
  if(!exato(arg,['preferencia','escolha','lote','itens','vistosAntes','autorizarUso']))return abster('pedido_invalido');
  if(arg.preferencia===null)return abster('sem_preferencia');
  let pref,e;
  try{pref=validarPlanoSemanal(arg.preferencia);}catch{return abster('preferencia_invalida');}
  try{e=escolha(arg.escolha);}catch{return abster('escolha_invalida');}
  if(pref.objetivo!=='Vestibulares'&&pref.objetivo!==e.prova)return abster('objetivo_divergente');
  const previsto=pref.semana.find(d=>d.dia===e.dia).minutos;
  if(previsto===0)return abster('sem_tempo_planejado');
  if(e.minutos>previsto)return abster('duracao_acima_preferencia');
  if(!texto(arg.lote)||typeof arg.autorizarUso!=='function'||!densa(arg.vistosAntes,100000)||!arg.vistosAntes.every(texto))
    return abster('contexto_invalido');
  const lote=arg.lote,autorizarUso=arg.autorizarUso;
  const p={prova:e.prova,edicao:e.edicao,trilha:e.trilha,segundos:e.minutos*60},vistos=new Set(arg.vistosAntes);
  let ordem=[],custo=0,minimo=Infinity;
  try{
    // A ordem de grupos/ocorrências é a decisão do recorte do servidor.
    // Não trocar edição/trilha; uma autorização de outra variante não
    // vale para a ocorrência escolhida. Escolha um ID canônico, uma vez.
    for(const g of recorte(arg.itens)){
      if(g.vetado||g.segundos===null||vistos.has(g.id))continue;
      const o=g.ocorrencias.find(o=>elegivel(o,p)&&permitido(o,lote,autorizarUso));
      if(!o)continue;
      minimo=Math.min(minimo,g.segundos);
      if(custo+g.segundos>p.segundos)continue;
      ordem.push({id:o.id,versao:o.versao,ocorrencia:o.ocorrencia,segundos:g.segundos});
      custo+=g.segundos;
      if(ordem.length===20)break;
    }
  }catch(err){return abster(err instanceof AutoridadeInconclusiva?'autoridade_inconclusiva':'recorte_invalido');}
  if(!ordem.length)return minimo===Infinity?abster('sem_atividade_elegivel'):abster('tempo_insuficiente',{segundosNecessarios:minimo});
  return congelar({estado:'proposta',lote,preferenciaSelo:seloPreferencia(pref),escolha:e,
    plano:p,ordem,estimativaSegundos:custo});
}

// O objeto é uma proposta PRIVADA que o servidor mantém, não uma concessão.
// Recomputar da autoridade e comparar a fotografia exata; se houver
// alteração, exigir nova escolha, jamais substituir o bloco silenciosamente.
function normalizarProposta(v){
  exigir(exato(v,['estado','lote','preferenciaSelo','escolha','plano','ordem','estimativaSegundos'])&&
    v.estado==='proposta'&&texto(v.lote)&&typeof v.preferenciaSelo==='string'&&/^[a-f0-9]{64}$/.test(v.preferenciaSelo)&&
    densa(v.ordem,20)&&v.ordem.length>0&&inteiro(v.estimativaSegundos,1,3600));
  const p=planoWriter(v.plano),ordem=v.ordem.map(r=>referencia(r,p.segundos));
  return {estado:'proposta',lote:v.lote,preferenciaSelo:v.preferenciaSelo,escolha:escolha(v.escolha),
    plano:p,ordem,estimativaSegundos:v.estimativaSegundos};
}
export function revalidarPropostaTreino(arg){
  if(!exato(arg,['proposta','preferencia','lote','itens','vistosAntes','autorizarUso']))return reconfirmar('contexto_invalido');
  let anterior;
  try{anterior=normalizarProposta(arg.proposta);}catch{return reconfirmar('proposta_invalida');}
  if(anterior.lote!==arg.lote)return reconfirmar('lote_mudou');
  const atual=proporBlocoTreino({preferencia:arg.preferencia,escolha:anterior.escolha,lote:arg.lote,
    itens:arg.itens,vistosAntes:arg.vistosAntes,autorizarUso:arg.autorizarUso});
  if(atual.estado!=='proposta')return reconfirmar(atual.motivo);
  if(JSON.stringify(atual)!==JSON.stringify(anterior))return reconfirmar('proposta_desatualizada');
  // O chamador ainda verifica sessão ativa e usa iniciarTreino canônico,
  // com operação explícita/idempotente. Isto NÃO é commit nem grant.
  return congelar({estado:'compativel_para_commit',lote:atual.lote,plano:atual.plano,ordem:atual.ordem});
}

// Para cada abertura (e nova consulta antes de exibir conteúdo/resultado):
// usar a referência EXATA projetada do writer, sem reler preferência. O
// orçamento e a ordem congelados não mudam se o aluno edita o Planner.
// Receber ref sem recibo; identidade do recibo/sessão é verificada pelo
// writer e chamador. Recusa não devolve sugestão ou substituição.
export function verificarAberturaBloco(arg){
  if(!exato(arg,['loteCongelado','loteAtual','plano','referencia','itens','autorizarUso'])||
    !texto(arg.loteCongelado)||!texto(arg.loteAtual)||typeof arg.autorizarUso!=='function')return indisponivel('contexto_invalido');
  const loteAtual=arg.loteAtual,autorizarUso=arg.autorizarUso;
  if(arg.loteCongelado!==loteAtual)return indisponivel('lote_mudou');
  try{
    const p=planoWriter(arg.plano),ref=referencia(arg.referencia,p.segundos);
    const g=recorte(arg.itens).find(g=>g.id===ref.id);
    if(!g||g.vetado||g.segundos!==ref.segundos)return indisponivel('ocorrencia_indisponivel');
    const o=g.ocorrencias.find(o=>chave(o)===chave(ref));
    if(!o||!elegivel(o,p)||!permitido(ref,loteAtual,autorizarUso))return indisponivel('ocorrencia_indisponivel');
    return congelar({estado:'disponivel'});
  }catch(err){return indisponivel(err instanceof AutoridadeInconclusiva?'autoridade_inconclusiva':'recorte_invalido');}
}
