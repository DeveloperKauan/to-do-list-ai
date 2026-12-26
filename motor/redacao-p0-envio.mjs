// Controle transacional do aluno SOMENTE para os dois documentos sintéticos
// P0. Não é cliente de produção, não autentica, não monta DOM nem storage.
import {createHash,randomUUID} from 'node:crypto';
import {types} from 'node:util';
const MODO='somente-fixture-envio-redacao-p0-v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const perfis=new Set(['alunoA','alunoB']);
const rubricas=new Set(['Argumentação','Coesão','Proposta de intervenção']);
const arquivos=Object.freeze({
  'image/png':Object.freeze({formato:'foto',bytes:20623,sha:'9f2769b24ba0de1d67c628a5d9cbd4f67bee9d4a20887347ae70200353c5b592'}),
  'application/pdf':Object.freeze({formato:'pdf',bytes:1796,sha:'4b7097b2a128ed56e9b8032312d1ba9424f85b4963a40fb470117604a352c926'})
});
function snapshot(x,ks){
  // O transporte normal devolve JSON puro; mesmo numa callback de teste,
  // não validar uma leitura e depois projetar outra. Proxies não fazem
  // parte deste contrato, e accessors são recusados sem invocação.
  if(!x||typeof x!=='object'||types.isProxy(x)||Object.getPrototypeOf(x)!==Object.prototype)return null;
  const d=Object.getOwnPropertyDescriptors(x);
  if(Reflect.ownKeys(d).length!==ks.length||
    !ks.every(k=>Object.hasOwn(d,k)&&Object.hasOwn(d[k],'value')))return null;
  return Object.fromEntries(ks.map(k=>[k,d[k].value]));
}
const protoArray=Object.getPrototypeOf(Uint8Array.prototype);
const typedGet=k=>Object.getOwnPropertyDescriptor(protoArray,k).get;
const tamanhoBytes=typedGet('byteLength'),bufferBytes=typedGet('buffer'),offsetBytes=typedGet('byteOffset');
function copiarBytes(x,tamanho){
  if(!x||types.isProxy(x)||!(x instanceof Uint8Array)||tamanhoBytes.call(x)!==tamanho)return null;
  // Slots intrínsecos, não propriedades redefinidas por uma subclasse.
  return Buffer.from(new Uint8Array(bufferBytes.call(x),offsetBytes.call(x),tamanho));
}
function capturar(contextoAtual){
  try {
    const c=snapshot(contextoAtual(),['perfil','titular','geracao']);
    if(!c||c.perfil!=='aluno'||!perfis.has(c.titular)||!uuid(c.geracao))return null;
    return {titular:c.titular,geracao:c.geracao};
  } catch {return null;}
}
const iguais=(a,b)=>a===null&&b===null||a!==null&&b!==null&&a.titular===b.titular&&a.geracao===b.geracao;
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&
  Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
function dtoEnvio(x,formato){
  const v=snapshot(x,['recibo','formato','recebidaEm','estado','devolutiva']);
  if(!v||!uuid(v.recibo)||v.formato!==formato||!iso(v.recebidaEm))return null;
  if(v.estado==='aguarda_revisao'){
    if(v.devolutiva!==null)return null;
  }else if(v.estado==='corrigida'){
    const d=snapshot(v.devolutiva,['criterio','comentario','publicadaEm']);
    if(!d||!rubricas.has(d.criterio)||
      typeof d.comentario!=='string'||d.comentario.length<12||d.comentario.length>700||
      /[\u0000-\u0008\u000b-\u001f\u007f]/u.test(d.comentario)||!iso(d.publicadaEm))return null;
  }else return null;
  // Um recibo testemunha o envio, não a situação atual da revisão. Não
  // devolver comentários, timestamps ou atribuição pelo caminho de mutação.
  return {recibo:v.recibo,formato};
}
function dtoRetirada(x){
  const v=snapshot(x,['estado','comprovante']);
  return v&&v.estado==='removida_no_registro_ativo'&&uuid(v.comprovante)?{comprovante:v.comprovante}:null;
}
const novo=ctx=>({ctx,estado:'sem_selecao',doc:null,formato:null,envio:null,retirada:null,recibo:null,comprovante:null});
const indisponivel=()=>Object.freeze({situacao:'indisponivel',dados:null});
const descartada=()=>Object.freeze({situacao:'descartada',dados:null});
const bloqueada=()=>Object.freeze({situacao:'bloqueada',dados:null});
function vista(s){
  const estado=s.estado;
  const dados={estado};
  if(estado==='selecionada'||estado==='enviando'||estado==='envio_inconclusivo')dados.formato=s.formato;
  if(estado==='envio_confirmado'){dados.formato=s.formato;dados.recibo=s.recibo;}
  if(estado==='removida_no_registro_ativo')dados.comprovante=s.comprovante;
  return Object.freeze({situacao:estado.endsWith('_inconclusivo')||estado.endsWith('_inconclusiva')?'inconclusiva':'ok',
    dados:Object.freeze(dados)});
}
export function criarEnvioRedacaoP0Fixture({modo,contextoAtual,requisitar,gerarOperacao=randomUUID}={}){
  if(modo!==MODO||typeof contextoAtual!=='function'||typeof requisitar!=='function'||typeof gerarOperacao!=='function')
    throw new TypeError('Envio sintético desativado.');
  let atual=novo(null);
  function sincronizar(){
    const ctx=capturar(contextoAtual);
    if(!iguais(ctx,atual.ctx)){
      // Não conservar bytes ou identificadores em memória do controlador ao
      // trocar autoridade. Uma requisição já transmitida não pode ser desfeita.
      atual.doc=null;
      atual.envio=null;
      atual.retirada=null;
      atual.recibo=null;
      atual.comprovante=null;
      atual=novo(ctx);
    }
    return atual;
  }
  const conferirAtual=s=>sincronizar()===s&&s.ctx!==null;
  function gerar(s){
    try{const id=gerarOperacao();return uuid(id)&&id!==s.envio&&id!==s.retirada?id:null;}catch{return null;}
  }
  function selecionar(candidato){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(!['sem_selecao','selecionada'].includes(s.estado))return bloqueada();
    // A escolha explícita de um arquivo inválido não deixa o anterior
    // selecionado silenciosamente.
    s.doc=null;s.formato=null;s.estado='sem_selecao';
    try{
      const v=snapshot(candidato,['tipo','bytes']);
      if(!v||typeof v.tipo!=='string'||!Object.hasOwn(arquivos,v.tipo))return bloqueada();
      const a=arquivos[v.tipo],copia=copiarBytes(v.bytes,a.bytes);
      if(!copia||createHash('sha256').update(copia).digest('hex')!==a.sha)return bloqueada();
      if(!conferirAtual(s)||s.estado!=='sem_selecao')return descartada();
      s.doc={tipo:v.tipo,bytes:copia};s.formato=a.formato;s.estado='selecionada';
      return vista(s);
    }catch{return bloqueada();}
  }
  function cancelar(){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(!['sem_selecao','selecionada'].includes(s.estado))return bloqueada();
    s.doc=null;s.formato=null;s.estado='sem_selecao';return vista(s);
  }
  async function executar(s,pedido,esperados,decodificar,confirmar,inconclusivo){
    let bruto=null;
    try{
      // A montagem confiável deve vincular cookie/sessão ao entrar nesta
      // função de transporte, não reconsultar um perfil depois de um await.
      // O pedido não leva identidade, geração ou cookie como parâmetro.
      bruto=await requisitar(Object.freeze(pedido));
    }catch{}
    if(!conferirAtual(s))return descartada();
    let dados=null;
    try{const v=snapshot(bruto,['status','dados']);if(v&&esperados.includes(v.status))dados=decodificar(v.dados);}catch{}
    if(!conferirAtual(s))return descartada();
    if(dados)confirmar(dados);else s.estado=inconclusivo;
    return vista(s);
  }
  async function enviar(){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(s.estado!=='selecionada'||!s.doc)return bloqueada();
    const doc=s.doc,id=gerar(s);
    if(!id||!conferirAtual(s)||s.estado!=='selecionada'||s.doc!==doc)return bloqueada();
    s.envio=id;s.estado='enviando';s.doc=null;
    return executar(s,{rota:'/envio',metodo:'POST',tipo:doc.tipo,operacao:id,bytes:doc.bytes},[200,201],
      d=>dtoEnvio(d,s.formato),d=>{s.recibo=d.recibo;s.estado='envio_confirmado';},'envio_inconclusivo');
  }
  async function consultarEnvio(){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(s.estado!=='envio_inconclusivo'||!uuid(s.envio))return bloqueada();
    s.estado='consultando_envio';
    return executar(s,{rota:'/operacao',metodo:'POST',tipo:'application/json',corpo:Object.freeze({operacao:s.envio})},[200],
      d=>dtoEnvio(d,s.formato),d=>{s.recibo=d.recibo;s.estado='envio_confirmado';},'envio_inconclusivo');
  }
  async function retirar(){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(s.estado!=='envio_confirmado'||!uuid(s.recibo)||!uuid(s.envio))return bloqueada();
    const envio=s.envio,recibo=s.recibo,id=gerar(s);
    if(!id||!conferirAtual(s)||s.estado!=='envio_confirmado'||s.envio!==envio||s.recibo!==recibo)return bloqueada();
    s.retirada=id;s.estado='retirando';
    return executar(s,{rota:'/retirar',metodo:'POST',tipo:'application/json',
      corpo:Object.freeze({operacaoEnvio:s.envio,operacaoRetirada:id})},[200],dtoRetirada,
      d=>{s.recibo=null;s.comprovante=d.comprovante;s.estado='removida_no_registro_ativo';},'retirada_inconclusiva');
  }
  async function consultarRetirada(){
    const s=sincronizar();
    if(!s.ctx)return indisponivel();
    if(s.estado!=='retirada_inconclusiva'||!uuid(s.retirada))return bloqueada();
    s.estado='consultando_retirada';
    return executar(s,{rota:'/consultar-retirada',metodo:'POST',tipo:'application/json',
      corpo:Object.freeze({operacaoRetirada:s.retirada})},[200],dtoRetirada,
      d=>{s.recibo=null;s.comprovante=d.comprovante;s.estado='removida_no_registro_ativo';},'retirada_inconclusiva');
  }
  function estado(){const s=sincronizar();return s.ctx?vista(s):indisponivel();}
  // Esta transação RAM acompanha um único envio explícito. Não reenvia,
  // restaura outro documento, recupera operação de outra geração, cria
  // upload real, credencial, armazenamento ou sessão de aluno.
  return Object.freeze({estado,selecionar,cancelar,enviar,consultarEnvio,retirar,consultarRetirada});
}
