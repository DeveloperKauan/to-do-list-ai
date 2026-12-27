// Adaptador de leitura de uma bancada P0. Não autentica ninguém, não toca
// em estado de visitante, DOM, cookies, storage, conta real ou servidor público.
// A montagem de teste é dona da geração não reutilizável e do transporte.
const ESTADOS=new Set(['sem_envio','aguardando_revisao','devolutiva_disponivel','indisponivel']);
const CRITERIOS=new Set(['Argumentação','Coesão','Proposta de intervenção']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function exato(v,ks){
  if(!v || Object.getPrototypeOf(v)!==Object.prototype)return false;
  const d=Object.getOwnPropertyDescriptors(v);
  return Reflect.ownKeys(d).length===ks.length && ks.every(k=>Object.hasOwn(d,k)&&Object.hasOwn(d[k],'value'));
}
function estado(v){return typeof v==='string'&&ESTADOS.has(v);}
function resumo(v){
  if(!exato(v,['redacao'])||!exato(v.redacao,['estado'])||!estado(v.redacao.estado))return null;
  return Object.freeze({redacao:Object.freeze({estado:v.redacao.estado})});
}
function devolutiva(v){
  if(exato(v,['estado'])&&estado(v.estado)&&v.estado!=='devolutiva_disponivel')
    return Object.freeze({estado:v.estado});
  if(!exato(v,['estado','criterio','comentario'])||v.estado!=='devolutiva_disponivel'||
    !CRITERIOS.has(v.criterio)||typeof v.comentario!=='string'||v.comentario.length<12||
    v.comentario.length>700||/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(v.comentario))return null;
  // Texto opaco; a interface futura deve inseri-lo como texto, nunca HTML.
  return Object.freeze({estado:v.estado,criterio:v.criterio,comentario:v.comentario});
}
const indisponivel=tipo=>Object.freeze({situacao:'indisponivel',
  dados:tipo==='resumo'?resumo({redacao:{estado:'indisponivel'}}):devolutiva({estado:'indisponivel'})});
const descartada=()=>Object.freeze({situacao:'descartada',dados:null});
export function criarLeitorRedacaoP0Fixture({modo,contextoAtual,consultar}={}){
  if(modo!=='somente-fixture-leitura-redacao-p0-v1'||
    typeof contextoAtual!=='function'||typeof consultar!=='function')
    throw new TypeError('Leitura sintética desativada.');
  const sequencia={resumo:0,devolutiva:0};
  function capturar(){
    try {
      const c=contextoAtual();
      if(!exato(c,['perfil','titular','geracao'])||c.perfil!=='aluno'||
        !['alunoA','alunoB'].includes(c.titular)||typeof c.geracao!=='string'||!UUID.test(c.geracao))return null;
      // Não devolvemos identidade nem geração no DTO de saída.
      return {titular:c.titular,geracao:c.geracao};
    } catch { return null; }
  }
  const igual=(a,b)=>a&&b&&a.titular===b.titular&&a.geracao===b.geracao;
  async function ler(tipo){
    const id=++sequencia[tipo], a=capturar();
    if(!a)return indisponivel(tipo);
    let bruto=null;
    try {
      // O transporte confiável usa sua própria sessão, não recebe usuário,
      // token, chave ou geração do chamador e deve usar no-store.
      bruto=await consultar(tipo==='resumo'?'/resumo':'/ultima-devolutiva');
    } catch {}
    // Não entregar fallback de uma leitura antiga sobre o estado de uma
    // conta nova; a montagem futura ignora situacao:'descartada' por completo.
    if(sequencia[tipo]!==id||!igual(a,capturar()))return descartada();
    let dados=null;
    try{dados=tipo==='resumo'?resumo(bruto):devolutiva(bruto);}
    catch{}
    if(!dados||dados.estado==='indisponivel'||dados.redacao?.estado==='indisponivel')return indisponivel(tipo);
    return Object.freeze({situacao:'ok',dados});
  }
  return Object.freeze({resumo:()=>ler('resumo'),devolutiva:()=>ler('devolutiva')});
}
