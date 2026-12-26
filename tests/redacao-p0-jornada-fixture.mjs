// Composição privada do laboratório de Redação: mesma autoridade HTTP para
// leitura e mutação. Não serve UI, não exporta sessão, não abre porta pública.
import {randomUUID} from 'node:crypto';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
import {criarLeitorRedacaoP0Fixture} from '../motor/redacao-p0-leitura.mjs';
import {criarEnvioRedacaoP0Fixture} from '../motor/redacao-p0-envio.mjs';

const MODO='somente-fixture-jornada-redacao-p0-v1';
const cookieP0=/^prepara_red_local=[A-Za-z0-9_-]{43}$/;
const rotasMutacao=new Set(['/envio','/operacao','/retirar','/consultar-retirada']);
const rotasLeitura=new Set(['/resumo','/ultima-devolutiva']);
const retorno=(estado)=>Object.freeze({estado});
export async function iniciarRedacaoP0JornadaFixture({modo,aguardarRespostaFixture=null}={}){
  if(modo!==MODO||(aguardarRespostaFixture!==null&&typeof aguardarRespostaFixture!=='function'))
    throw new TypeError('Jornada sintética desativada.');
  const p0=await iniciarRedacaoP0Local({modo:'somente-fixture-redacao-p0-v1'});
  const destino=new URL(p0.url);
  if(destino.protocol!=='http:'||destino.hostname!=='127.0.0.1'||
    destino.username||destino.password||destino.pathname!=='/'||destino.search||destino.hash){
    await p0.fechar();throw new TypeError('Destino sintético inválido.');
  }
  let atual=null,troca=null,fechado=false,fechamento=null,trocaInconclusiva=false;
  const contextoAtual=()=>atual?{perfil:'aluno',titular:atual.titular,geracao:atual.geracao}:null;
  async function pedir(rota,{cookie=null,metodo='GET',tipo=null,corpo=null,operacao=null}={}){
    const headers={};
    if(cookie!==null){
      if(!cookieP0.test(cookie))throw new TypeError('Sessão sintética inválida.');
      headers.Cookie=cookie;
    }
    if(metodo==='POST')headers.Origin=destino.origin;
    if(tipo!==null)headers['Content-Type']=tipo;
    if(operacao!==null)headers['X-Operacao']=operacao;
    const r=await fetch(destino.origin+'/api/redacao'+rota,{method:metodo,headers,cache:'no-store',
      redirect:'error',signal:AbortSignal.timeout(5000),...(corpo===null?{}:{body:corpo})});
    return {status:r.status,dados:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]??null};
  }
  async function sair(ctx){
    const r=await pedir('/sair',{cookie:ctx.cookie,metodo:'POST'});
    if(r.status!==200||r.dados?.encerrada!==true)throw Error('Encerramento sintético inconclusivo.');
  }
  async function login(titular){
    const r=await pedir('/sessao',{metodo:'POST',tipo:'application/json',
      corpo:JSON.stringify({chave:p0.chavesFixture[titular]})});
    if(r.status!==200||r.dados?.perfil!=='aluno'||!cookieP0.test(r.cookie??''))
      throw Error('Admissão sintética inconclusiva.');
    return {titular,geracao:randomUUID(),cookie:r.cookie,epocaLeitura:0,acoesPendentes:0};
  }
  function sessao(){
    // Executado sincronamente antes de qualquer await em ambos os
    // transportes. Nunca obter cookie consultando novo perfil depois.
    if(fechado||atual===null)throw Error('Sessão sintética indisponível.');
    return atual;
  }
  const leitorBase=criarLeitorRedacaoP0Fixture({modo:'somente-fixture-leitura-redacao-p0-v1',contextoAtual,
    consultar:async rota=>{
      if(!rotasLeitura.has(rota))throw Error('Leitura sintética indisponível.');
      const ctx=sessao();
      const r=await pedir(rota,{cookie:ctx.cookie});
      if(r.status!==200)throw Error('Leitura sintética indisponível.');
      // Gancho estrito para atrasar uma resposta real já recebida em teste.
      // Não entrega DTO, cookie, token, operação, identidade ou geração.
      if(aguardarRespostaFixture)await aguardarRespostaFixture(Object.freeze({rota}));
      return r.dados;
    }});
  const envioBase=criarEnvioRedacaoP0Fixture({modo:'somente-fixture-envio-redacao-p0-v1',contextoAtual,
    requisitar:async pedido=>{
      if(!rotasMutacao.has(pedido.rota)||pedido.metodo!=='POST')throw Error('Mutação sintética indisponível.');
      const ctx=sessao();
      const r=await pedir(pedido.rota,{cookie:ctx.cookie,metodo:'POST',tipo:pedido.tipo,
        corpo:pedido.rota==='/envio'?pedido.bytes:JSON.stringify(pedido.corpo),
        operacao:pedido.rota==='/envio'?pedido.operacao:null});
      if(aguardarRespostaFixture)await aguardarRespostaFixture(Object.freeze({rota:pedido.rota}));
      return {status:r.status,dados:r.dados};
    }});
  const descartada=()=>Object.freeze({situacao:'descartada',dados:null});
  // Uma geração protege identidade, mas não ordena leitura/alteração de
  // uma mesma sessão. Não usar a geração como contador de leitura: isso
  // apagaria a operação em andamento do controlador de envio.
  async function lerSeguro(acao){
    const ctx=atual,epoca=ctx?.epocaLeitura;
    if(ctx?.acoesPendentes>0)return descartada();
    const r=await leitorBase[acao]();
    return ctx!==atual||(ctx!==null&&ctx.epocaLeitura!==epoca)?descartada():r;
  }
  async function agir(acao){
    const ctx=atual;
    if(ctx){ctx.epocaLeitura++;ctx.acoesPendentes++;}
    try{
      const r=await envioBase[acao]();
      return ctx!==atual?descartada():r;
    }finally{
      // Um contexto antigo em voo nunca bloqueia as leituras do novo.
      if(ctx){ctx.epocaLeitura++;ctx.acoesPendentes--;}
    }
  }
  const leitor=Object.freeze({resumo:()=>lerSeguro('resumo'),devolutiva:()=>lerSeguro('devolutiva')});
  const envio=Object.freeze({estado:()=>envioBase.estado(),selecionar:c=>envioBase.selecionar(c),
    cancelar:()=>envioBase.cancelar(),enviar:()=>agir('enviar'),consultarEnvio:()=>agir('consultarEnvio'),
    retirar:()=>agir('retirar'),consultarRetirada:()=>agir('consultarRetirada')});
  function limpar(){
    atual=null;
    // Elimina imediatamente a seleção/recibos RAM do controlador. Se havia
    // uma resposta em voo, ela será descartada pela verificação posterior.
    envio.estado();
  }
  async function trocarPerfil(titular){
    if(fechado||troca||trocaInconclusiva||![null,'alunoA','alunoB'].includes(titular))throw new TypeError('Troca sintética inválida.');
    const anterior=atual;limpar();
    const andamento=(async()=>{
      try{
        if(anterior)await sair(anterior);
        if(fechado)return retorno('encerrada');
        if(titular===null)return retorno('encerrada');
        const nova=await login(titular);
        if(fechado){await sair(nova);return retorno('encerrada');}
        atual=nova;
        return retorno('admitida');
      }catch{
        // Não admitir outro perfil após logout/login inconclusivo. O
        // laboratório deve ser encerrado antes de qualquer nova admissão.
        trocaInconclusiva=true;limpar();return retorno('indisponivel');
      }
    })();
    troca=andamento;
    try{return await andamento;}finally{if(troca===andamento)troca=null;}
  }
  function fechar(){
    if(fechamento)return fechamento;
    fechado=true;
    const anterior=atual,pendente=troca;
    limpar();
    fechamento=(async()=>{
      try{
        if(pendente)await pendente;
        if(anterior)await sair(anterior);
      }finally{await p0.fechar();}
    })();
    return fechamento;
  }
  // Sem URL, chaves, cookie, geracao, titular, P0 interno ou acesso
  // arbitrário a rotas. A montagem é opt-in Node e termina no processo.
  return Object.freeze({leitor,envio,trocarPerfil,fechar});
}
