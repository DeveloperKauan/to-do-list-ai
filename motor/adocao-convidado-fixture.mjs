// Planejamento PURO de adoção da demonstração local, somente para bancada.
// Não é API, autenticação, armazenamento ou correção. A identidade da conta,
// a prova de posse de origem, o CAS e a confirmação primária são do chamador.
// Nunca tratar as marcações como exposição confirmada, tentativa ou domínio.
import {createHash} from 'node:crypto';
import {validarPlanoSemanal} from '../prepara/plano-semanal.js';

const MAX_MARCACOES=512, MAX_ADOCOES=64;
const PROVENIENCIA='autoral_local_nao_verificada';
const uuid=x=>typeof x==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const codigo=x=>typeof x==='string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(x);
const sha=x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
const inteiro=x=>Number.isSafeInteger(x) && x>=0;
const exigir=ok=>{if(!ok) throw new TypeError('Contrato de adoção inválido');};
const dato=(o,k)=>{
  const d=Object.getOwnPropertyDescriptor(o,k);
  return !!d && d.enumerable && Object.hasOwn(d,'value');
};
function campos(o,ks){
  exigir(o!==null && typeof o==='object' && !Array.isArray(o) &&
    [Object.prototype,null].includes(Object.getPrototypeOf(o)) &&
    Reflect.ownKeys(o).length===ks.length && ks.every(k=>dato(o,k)));
}
function lista(xs,max){
  exigir(Array.isArray(xs) && Object.getPrototypeOf(xs)===Array.prototype &&
    xs.length<=max && Reflect.ownKeys(xs).length===xs.length+1);
  for(let i=0;i<xs.length;i++) exigir(dato(xs,String(i)));
}
function unicos(xs,k){
  exigir(new Set(xs.map(x=>x[k])).size===xs.length);
}
const serial=x=>JSON.stringify(x);
const porId=(a,b)=>a.historicoId===b.historicoId?0:a.historicoId<b.historicoId?-1:1;
const hash=x=>createHash('sha256').update(serial(x),'utf8').digest('hex');
const congelar=x=>{
  if(x && typeof x==='object' && !Object.isFrozen(x)){
    for(const v of Object.values(x)) congelar(v);
    Object.freeze(x);
  }
  return x;
};
const plano=x=>x===null?null:validarPlanoSemanal(x);

function marcacoes(xs,fonte,guardadas=false){
  lista(xs,MAX_MARCACOES);
  const out=xs.map(x=>{
    campos(x,guardadas?['historicoId','itemId','demoRevisao','proveniencia']:
      ['historicoId','itemId','demoRevisao']);
    exigir(uuid(x.historicoId) && fonte.ids.has(x.itemId) &&
      x.demoRevisao===fonte.revisao &&
      (!guardadas || x.proveniencia===PROVENIENCIA));
    return {historicoId:x.historicoId,itemId:x.itemId,demoRevisao:x.demoRevisao,
      proveniencia:PROVENIENCIA};
  });
  unicos(out,'historicoId');
  return out.sort(porId);
}
function normalizarFonte(fonteFixture){
  // Fonte injetada pelo servidor da bancada, nunca pelo corpo do visitante.
  campos(fonteFixture,['revisao','ids']);
  exigir(codigo(fonteFixture.revisao));
  lista(fonteFixture.ids,MAX_MARCACOES);
  exigir(fonteFixture.ids.length>0 && fonteFixture.ids.every(codigo));
  const ids=new Set(fonteFixture.ids);
  exigir(ids.size===fonteFixture.ids.length);
  return {revisao:fonteFixture.revisao,ids};
}
function normalizarConta(c,fonte){
  // Já isolada pelo chamador: não há campo de dono ou identidade a reassociar.
  campos(c,['revisao','plano','marcacoes','adocoes']);
  exigir(inteiro(c.revisao));
  lista(c.adocoes,MAX_ADOCOES);
  const adocoes=c.adocoes.map(a=>{
    campos(a,['operacaoId','origemAutorizada','preimagemSha256','revisao']);
    exigir(uuid(a.operacaoId) && uuid(a.origemAutorizada) && sha(a.preimagemSha256) &&
      inteiro(a.revisao) && a.revisao>0 && a.revisao<=c.revisao);
    return {operacaoId:a.operacaoId,origemAutorizada:a.origemAutorizada,
      preimagemSha256:a.preimagemSha256,revisao:a.revisao};
  });
  unicos(adocoes,'operacaoId');unicos(adocoes,'origemAutorizada');unicos(adocoes,'revisao');
  for(let i=1;i<adocoes.length;i++) exigir(adocoes[i-1].revisao<adocoes[i].revisao);
  return {revisao:c.revisao,plano:plano(c.plano),marcacoes:marcacoes(c.marcacoes,fonte,true),adocoes};
}
const conflito=estado=>congelar({estado,proposta:null,registroAdocao:null});
const registro=a=>({operacaoId:a.operacaoId,revisao:a.revisao});
function normalizarPedido(pedido,fonte,origemAutorizada){
  exigir(uuid(origemAutorizada));
  campos(pedido,['operacaoId','revisaoEsperada','plano','marcacoes']);
  exigir(uuid(pedido.operacaoId) && inteiro(pedido.revisaoEsperada));
  const desejado={plano:plano(pedido.plano),marcacoes:marcacoes(pedido.marcacoes,fonte)};
  return {desejado,preimagemSha256:hash({origemAutorizada,revisaoEsperada:pedido.revisaoEsperada,...desejado})};
}
// Selo interno da MESMA preimagem, inclusive quando o estado da conta impede
// a proposta. Não autentica ou emite concessão, nem expõe marcações/plano.
export function selarPreimagemAdocaoFixture(entrada){
  campos(entrada,['fonteFixture','origemAutorizada','pedido']);
  const {fonteFixture,origemAutorizada,pedido}=entrada;
  const {preimagemSha256}=normalizarPedido(pedido,normalizarFonte(fonteFixture),origemAutorizada);
  return congelar({operacaoId:pedido.operacaoId,preimagemSha256});
}

/**
 * Estado/autoridade são entradas internas, não JSON de endpoint. O pedido
 * aceita apenas preferências e referências de demonstração autodeclaradas.
 * origemAutorizada é um identificador de concessão reservado pelo chamador
 * ao titular, com finalidade e consumo atômico, não um token nem prova
 * verificada aqui. A mesma concessão não pode ser reaproveitada em outra
 * conta: o chamador deve impor isso junto do CAS, no banco primário.
 * O retorno proposta exige commit e releitura antes de apagar dados locais.
 */
export function proporAdocaoConvidadoFixture(entrada){
  campos(entrada,['fonteFixture','contaConfirmada','origemAutorizada','pedido']);
  const {fonteFixture,contaConfirmada,origemAutorizada,pedido}=entrada;
  const fonte=normalizarFonte(fonteFixture);
  const conta=normalizarConta(contaConfirmada,fonte);
  const {desejado,preimagemSha256}=normalizarPedido(pedido,fonte,origemAutorizada);
  const anterior=conta.adocoes.find(a=>a.operacaoId===pedido.operacaoId);
  if(anterior){
    if(anterior.origemAutorizada!==origemAutorizada || anterior.preimagemSha256!==preimagemSha256)
      return conflito('operacao_conflitante');
    // Não é novo commit, nem prova de readback no primário.
    return congelar({estado:'ja_registrada_no_snapshot',proposta:null,registroAdocao:registro(anterior)});
  }
  if(conta.adocoes.some(a=>a.origemAutorizada===origemAutorizada))
    return conflito('origem_ja_adotada');
  if(conta.revisao!==pedido.revisaoEsperada)
    return conflito('revisao_conflitante');
  if(desejado.plano===null && desejado.marcacoes.length===0)
    return conflito('sem_dados');
  if(conta.plano!==null && desejado.plano!==null && serial(conta.plano)!==serial(desejado.plano))
    return conflito('plano_conflitante');
  const uniao=new Map(conta.marcacoes.map(x=>[x.historicoId,x]));
  for(const a of desejado.marcacoes){
    const atual=uniao.get(a.historicoId);
    if(atual && serial(atual)!==serial(a)) return conflito('historico_conflitante');
    if(!atual) uniao.set(a.historicoId,a);
  }
  if(conta.revisao===Number.MAX_SAFE_INTEGER || conta.adocoes.length>=MAX_ADOCOES ||
    uniao.size>MAX_MARCACOES) return conflito('limite_bancada');
  const adocao={operacaoId:pedido.operacaoId,origemAutorizada,preimagemSha256,
    revisao:conta.revisao+1};
  const proposta={revisao:adocao.revisao,plano:conta.plano??desejado.plano,
    marcacoes:[...uniao.values()].sort(porId),
    adocoes:[...conta.adocoes,adocao]};
  // O registro se tornará recibo interno somente após confirmação primária.
  return congelar({estado:'proposta',proposta,registroAdocao:registro(adocao)});
}
