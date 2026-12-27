// Revisor único da bancada P0. Nenhum login, nota, IA, PII ou UI real.
// A montagem confiável captura a autoridade de revisão no início do HTTP.
import {createHash,randomUUID} from 'node:crypto';
import {types} from 'node:util';
const MODO='somente-fixture-revisor-redacao-p0-v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const rubricas=new Set(['Argumentação','Coesão','Proposta de intervenção']);
const arquivos=Object.freeze({
  foto:Object.freeze({tipo:'image/png',bytes:20623,sha:'9f2769b24ba0de1d67c628a5d9cbd4f67bee9d4a20887347ae70200353c5b592'}),
  pdf:Object.freeze({tipo:'application/pdf',bytes:1796,sha:'4b7097b2a128ed56e9b8032312d1ba9424f85b4963a40fb470117604a352c926'})
});
const texto=x=>typeof x==='string'&&x.trim()===x&&x.length>=12&&x.length<=700&&!/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(x);
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&
  Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
function snapshot(x,ks){
  if(!x||typeof x!=='object'||types.isProxy(x)||Object.getPrototypeOf(x)!==Object.prototype)return null;
  const d=Object.getOwnPropertyDescriptors(x);
  if(Reflect.ownKeys(d).length!==ks.length||
    !ks.every(k=>Object.hasOwn(d,k)&&Object.hasOwn(d[k],'value')))return null;
  return Object.fromEntries(ks.map(k=>[k,d[k].value]));
}
function arrayDenso(x){
  if(!Array.isArray(x)||types.isProxy(x))return null;
  const d=Object.getOwnPropertyDescriptors(x),n=d.length?.value;
  if(!Number.isSafeInteger(n)||n<0||n>32||Reflect.ownKeys(d).length!==n+1)return null;
  const out=[];
  for(let i=0;i<n;i++){
    const desc=d[String(i)];
    if(!desc||!Object.hasOwn(desc,'value'))return null;
    out.push(desc.value);
  }
  return out;
}
function dtoItem(x,estado){
  const v=snapshot(x,['recibo','formato','recebidaEm','estado','devolutiva']);
  if(!v||!uuid(v.recibo)||typeof v.formato!=='string'||!Object.hasOwn(arquivos,v.formato)||!iso(v.recebidaEm)||v.estado!==estado)return null;
  if(estado==='aguarda_revisao'){
    if(v.devolutiva!==null)return null;
    return {recibo:v.recibo,formato:v.formato};
  }
  const d=snapshot(v.devolutiva,['criterio','comentario','publicadaEm']);
  if(!d||!rubricas.has(d.criterio)||!texto(d.comentario)||!iso(d.publicadaEm))return null;
  return {recibo:v.recibo,formato:v.formato,criterio:d.criterio,comentario:d.comentario};
}
function lista(x,estado){
  const v=snapshot(x,['itens']),itens=v&&arrayDenso(v.itens);
  if(!itens)return null;
  const ids=new Set(),out=[];
  for(const bruto of itens){
    const item=dtoItem(bruto,estado);
    if(!item||ids.has(item.recibo))return null;
    ids.add(item.recibo);out.push(item);
  }
  return out;
}
const protoArray=Object.getPrototypeOf(Uint8Array.prototype);
const typedGet=k=>Object.getOwnPropertyDescriptor(protoArray,k).get;
const tamanhoBytes=typedGet('byteLength'),bufferBytes=typedGet('buffer'),offsetBytes=typedGet('byteOffset');
function original(x,formato){
  const v=snapshot(x,['status','tipo','bytes']),a=arquivos[formato];
  if(!v||v.status!==200||v.tipo!==a.tipo||!v.bytes||types.isProxy(v.bytes)||!(v.bytes instanceof Uint8Array)||
      tamanhoBytes.call(v.bytes)!==a.bytes)return null;
  const copia=Buffer.from(new Uint8Array(bufferBytes.call(v.bytes),offsetBytes.call(v.bytes),a.bytes));
  if(createHash('sha256').update(copia).digest('hex')!==a.sha)return null;
  return {tipo:a.tipo,bytes:copia};
}
function contexto(fn){
  try{
    const c=snapshot(fn(),['perfil','titular','geracao']);
    return c&&c.perfil==='revisor'&&c.titular==='revisor'&&uuid(c.geracao)?{geracao:c.geracao}:null;
  }catch{return null;}
}
const iguais=(a,b)=>a===null&&b===null||a!==null&&b!==null&&a.geracao===b.geracao;
const novo=ctx=>({ctx,estado:'sem_fila',fila:[],alvo:null,publicacao:null,resultado:null});
const indisponivel=()=>Object.freeze({situacao:'indisponivel',dados:null});
const bloqueada=()=>Object.freeze({situacao:'bloqueada',dados:null});
const descartada=()=>Object.freeze({situacao:'descartada',dados:null});
const pendente=new Set(['consultando_fila','abrindo_original','publicando','consultando_publicacao']);
function vista(s){
  const d={estado:s.estado};
  if(s.estado==='original_confirmado'){d.recibo=s.alvo.recibo;d.formato=s.alvo.formato;}
  if(s.estado==='publicacao_inconclusiva')d.recibo=s.publicacao.recibo;
  if(s.estado==='publicacao_confirmada'||s.estado==='publicacao_observada')d.recibo=s.resultado.recibo;
  return Object.freeze({situacao:s.estado.endsWith('_inconclusiva')||s.estado.endsWith('_inconclusivo')?'inconclusiva':'ok',
    dados:Object.freeze(d)});
}
const pedido=(rota,corpo)=>Object.freeze({rota,metodo:'POST',tipo:'application/json',corpo:Object.freeze(corpo)});
const conferirPublicacao=(v,p)=>v&&v.recibo===p.recibo&&v.formato===p.formato&&v.criterio===p.criterio&&v.comentario===p.comentario;
export function criarRevisorRedacaoP0Fixture({modo,contextoAtual,requisitar,gerarOperacao=randomUUID}={}){
  if(modo!==MODO||typeof contextoAtual!=='function'||typeof requisitar!=='function'||typeof gerarOperacao!=='function')
    throw new TypeError('Revisão sintética desativada.');
  let atual=novo(null);
  function sincronizar(){
    const c=contexto(contextoAtual);
    if(!iguais(c,atual.ctx)){
      // Nenhum texto, alvo, fila ou operação da admissão anterior migra.
      atual.fila=[];atual.alvo=null;atual.publicacao=null;atual.resultado=null;
      atual=novo(c);
    }
    return atual;
  }
  const vigente=s=>sincronizar()===s&&s.ctx!==null;
  async function consultar(s,r,deco){
    let dado=null;
    try{dado=await requisitar(r);}catch{}
    if(!vigente(s))return {antiga:true};
    let valor=null;
    try{valor=deco(dado);}catch{}
    return vigente(s)?{antiga:false,valor}:{antiga:true};
  }
  function json200(x,decodificar){
    const v=snapshot(x,['status','dados']);
    return v&&v.status===200?decodificar(v.dados):null;
  }
  async function fila(){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(pendente.has(s.estado)||s.estado==='publicacao_inconclusiva')return bloqueada();
    s.fila=[];s.alvo=null;s.resultado=null;s.estado='consultando_fila';
    const r=await consultar(s,pedido('/fila',{}),x=>json200(x,y=>lista(y,'aguarda_revisao')));
    if(r.antiga)return descartada();
    if(!r.valor){s.estado='fila_inconclusiva';return vista(s);}
    s.fila=r.valor;s.estado='fila_disponivel';
    // Sem nome/titular, datas, comentários, bytes, operação ou histórico.
    return Object.freeze({situacao:'ok',dados:Object.freeze({estado:s.estado,
      itens:Object.freeze(s.fila.map(v=>Object.freeze({...v,estado:'aguarda_revisao'})))})});
  }
  async function abrirOriginal(recibo){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(!['fila_disponivel','original_confirmado'].includes(s.estado)||!uuid(recibo))return bloqueada();
    const alvo=s.fila.find(v=>v.recibo===recibo);
    if(!alvo)return bloqueada();
    s.alvo=null;s.estado='abrindo_original';
    const r=await consultar(s,pedido('/original',{recibo}),x=>original(x,alvo.formato));
    if(r.antiga)return descartada();
    if(!r.valor){s.fila=[];s.estado='original_inconclusivo';return vista(s);}
    s.alvo=alvo;s.estado='original_confirmado';
    // Bytes sintéticos verificados. Não persistir nem reter no controlador.
    return Object.freeze({situacao:'ok',dados:Object.freeze({estado:s.estado,recibo,
      formato:alvo.formato,tipo:r.valor.tipo,bytes:r.valor.bytes})});
  }
  function cancelar(){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(s.estado!=='original_confirmado')return bloqueada();
    s.alvo=null;s.estado='fila_disponivel';return vista(s);
  }
  function concluir(s,estado){
    s.resultado={recibo:s.publicacao.recibo};s.publicacao=null;s.estado=estado;
    return vista(s);
  }
  async function publicar(candidato){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(s.estado!=='original_confirmado'||!s.alvo)return bloqueada();
    let p=null;
    try{
      const v=snapshot(candidato,['criterio','comentario']);
      if(!v||!rubricas.has(v.criterio)||typeof v.comentario!=='string')return bloqueada();
      const comentario=v.comentario.trim(),alvo=s.alvo;
      if(!texto(comentario))return bloqueada();
      const operacao=gerarOperacao();
      if(!uuid(operacao)||!vigente(s)||s.estado!=='original_confirmado'||s.alvo!==alvo)return bloqueada();
      p={recibo:alvo.recibo,formato:alvo.formato,operacao,criterio:v.criterio,comentario};
    }catch{return bloqueada();}
    s.publicacao=p;s.alvo=null;s.fila=[];s.estado='publicando';
    const r=await consultar(s,pedido('/devolutiva',{recibo:p.recibo,operacao:p.operacao,
      criterio:p.criterio,comentario:p.comentario}),x=>json200(x,y=>dtoItem(y,'corrigida')));
    if(r.antiga)return descartada();
    if(!conferirPublicacao(r.valor,p)){s.estado='publicacao_inconclusiva';return vista(s);}
    return concluir(s,'publicacao_confirmada');
  }
  async function consultarPublicacao(){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(s.estado!=='publicacao_inconclusiva'||!s.publicacao)return bloqueada();
    const p=s.publicacao;s.estado='consultando_publicacao';
    const r=await consultar(s,pedido('/historico',{}),x=>json200(x,y=>lista(y,'corrigida')));
    if(r.antiga)return descartada();
    const observado=r.valor?.find(v=>v.recibo===p.recibo);
    if(!conferirPublicacao(observado,p)){s.estado='publicacao_inconclusiva';return vista(s);}
    // /historico não devolve a operação de revisão. Mesmo recibo/conteúdo
    // observado não prova que esta operação foi a responsável pelo commit.
    return concluir(s,'publicacao_observada');
  }
  const estado=()=>{const s=sincronizar();return s.ctx?vista(s):indisponivel();};
  return Object.freeze({estado,fila,abrirOriginal,cancelar,publicar,consultarPublicacao});
}
