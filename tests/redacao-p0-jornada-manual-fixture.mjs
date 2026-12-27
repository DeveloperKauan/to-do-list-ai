// Driver Node privado de Redação manual: duas sessões de aluno e um revisor
// fictício na MESMA fábrica P0. Não é o launcher green e não serve browser.
import {randomUUID} from 'node:crypto';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
import {criarLeitorRedacaoP0Fixture} from '../motor/redacao-p0-leitura.mjs';
import {criarEnvioRedacaoP0Fixture} from '../motor/redacao-p0-envio.mjs';
import {criarRevisorRedacaoP0Fixture} from '../motor/redacao-p0-revisor.mjs';

const MODO='somente-fixture-jornada-manual-redacao-p0-v1';
const cookieP0=/^prepara_red_local=[A-Za-z0-9_-]{43}$/;
const leituraAluno=new Set(['/resumo','/ultima-devolutiva']);
const mutacaoAluno=new Set(['/envio','/operacao','/retirar','/consultar-retirada']);
const revisao=new Set(['/fila','/original','/devolutiva','/historico']);
const estado=x=>Object.freeze({estado:x});
const descartada=()=>Object.freeze({situacao:'descartada',dados:null});
const bloqueada=()=>Object.freeze({situacao:'bloqueada',dados:null});
export async function iniciarRedacaoP0JornadaManualFixture({modo,aguardarRespostaFixture=null}={}){
  if(modo!==MODO||(aguardarRespostaFixture!==null&&typeof aguardarRespostaFixture!=='function'))
    throw TypeError('Jornada manual sintética desativada.');
  const p0=await iniciarRedacaoP0Local({modo:'somente-fixture-redacao-p0-v1'});
  const destino=new URL(p0.url);
  if(destino.protocol!=='http:'||destino.hostname!=='127.0.0.1'||destino.username||destino.password||
    destino.pathname!=='/'||destino.search||destino.hash){await p0.fechar();throw TypeError('Destino sintético inválido.');}
  let fechando=false,fechamento=null,epocaRevisao=0,revisoesPendentes=0,epocaFila=0,alunosPendentes=0;
  async function pedir(rota,{cookie=null,metodo='GET',tipo=null,corpo=null,operacao=null}={}){
    const headers={};
    if(cookie!==null){if(!cookieP0.test(cookie))throw Error('Sessão sintética inválida.');headers.Cookie=cookie;}
    if(metodo==='POST')headers.Origin=destino.origin;
    if(tipo!==null)headers['Content-Type']=tipo;
    if(operacao!==null)headers['X-Operacao']=operacao;
    const r=await fetch(destino.origin+'/api/redacao'+rota,{method:metodo,headers,cache:'no-store',
      redirect:'error',signal:AbortSignal.timeout(5000),...(corpo===null?{}:{body:corpo})});
    if(rota==='/original'&&r.status===200)return {status:r.status,tipo:r.headers.get('content-type'),
      bytes:new Uint8Array(await r.arrayBuffer())};
    return {status:r.status,dados:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]??null};
  }
  async function sair(c){
    const r=await pedir('/sair',{cookie:c.cookie,metodo:'POST'});
    if(r.status!==200||r.dados?.encerrada!==true)throw Error('Saída sintética inconclusiva.');
  }
  async function login(titular,perfil){
    const r=await pedir('/sessao',{metodo:'POST',tipo:'application/json',corpo:JSON.stringify({chave:p0.chavesFixture[titular]})});
    if(r.status!==200||r.dados?.perfil!==perfil||!cookieP0.test(r.cookie??''))throw Error('Admissão sintética inconclusiva.');
    return {titular,perfil,cookie:r.cookie,geracao:randomUUID(),epoca:0,pendentes:0,filaEpoca:null,originalEpoca:null,publicacaoEpoca:null};
  }
  // Canal privado fixo: o chamador do driver não fornece titular, papel,
  // cookie ou geração. Cada admissão revoga a anterior e gera outra.
  function canal(titular,perfil){
    let atual=null,transicao=null,falhou=false,invalidar=()=>{};
    const limpar=()=>{atual=null;invalidar();};
    const contexto=()=>atual?{perfil:atual.perfil,titular:atual.titular,geracao:atual.geracao}:null;
    function capturar(){
      if(fechando||atual===null)throw Error('Sessão sintética indisponível.');
      return atual; // capturar ANTES de qualquer await nos transportes
    }
    async function transitar(admitir){
      if((fechando||falhou)&&admitir||transicao)throw TypeError('Transição sintética inválida.');
      const anterior=atual;limpar();
      const p=(async()=>{
        try{
          if(anterior)await sair(anterior);
          if(!admitir||fechando)return estado('encerrada');
          const nova=await login(titular,perfil);
          if(fechando){await sair(nova);return estado('encerrada');}
          atual=nova;return estado('admitida');
        }catch{falhou=true;limpar();return estado('indisponivel');}
      })();
      transicao=p;
      try{return await p;}finally{if(transicao===p)transicao=null;}
    }
    async function fecharCanal(){
      if(transicao)await transicao;
      if(atual)await transitar(false);
    }
    return {atual:()=>atual,contexto,capturar,definirInvalidacao:f=>{invalidar=f;},
      admitir:(...args)=>{if(args.length)throw TypeError('Canal fixo.');return transitar(true);},
      encerrar:(...args)=>{if(args.length)throw TypeError('Canal fixo.');return transitar(false);},fecharCanal};
  }
  const canalA=canal('alunoA','aluno'),canalB=canal('alunoB','aluno'),canalR=canal('revisor','revisor');
  async function gancho(camada,rota){
    // Somente para atrasar resposta na bancada. Nunca corpo, recibo,
    // texto, operação, titular, geração ou cookie.
    if(aguardarRespostaFixture)await aguardarRespostaFixture(Object.freeze({camada,rota}));
  }
  function comporAluno(canal){
    const leitorBase=criarLeitorRedacaoP0Fixture({modo:'somente-fixture-leitura-redacao-p0-v1',
      contextoAtual:canal.contexto,consultar:async rota=>{
        if(!leituraAluno.has(rota))throw Error('Leitura sintética inválida.');
        const c=canal.capturar(),r=await pedir(rota,{cookie:c.cookie});
        if(r.status!==200)throw Error('Leitura sintética indisponível.');
        await gancho('aluno',rota);return r.dados;
      }});
    const envioBase=criarEnvioRedacaoP0Fixture({modo:'somente-fixture-envio-redacao-p0-v1',
      contextoAtual:canal.contexto,requisitar:async p=>{
        if(!mutacaoAluno.has(p.rota)||p.metodo!=='POST')throw Error('Mutação sintética inválida.');
        const c=canal.capturar(),r=await pedir(p.rota,{cookie:c.cookie,metodo:'POST',tipo:p.tipo,
          corpo:p.rota==='/envio'?p.bytes:JSON.stringify(p.corpo),operacao:p.rota==='/envio'?p.operacao:null});
        await gancho('aluno',p.rota);return {status:r.status,dados:r.dados};
      }});
    canal.definirInvalidacao(()=>envioBase.estado());
    async function ler(acao){
      const c=canal.atual(),ep=c?.epoca,rev=epocaRevisao;
      if(c&&(c.pendentes||revisoesPendentes))return descartada();
      const r=await leitorBase[acao]();
      return c!==canal.atual()||c&&(c.epoca!==ep||rev!==epocaRevisao)?descartada():r;
    }
    async function agir(acao){
      const c=canal.atual();
      if(c){c.epoca++;c.pendentes++;epocaFila++;alunosPendentes++;}
      try{
        const r=await envioBase[acao]();return c!==canal.atual()?descartada():r;
      }finally{if(c){c.epoca++;c.pendentes--;epocaFila++;alunosPendentes--;}}
    }
    const leitor=Object.freeze({resumo:()=>ler('resumo'),devolutiva:()=>ler('devolutiva')});
    const envio=Object.freeze({estado:()=>envioBase.estado(),selecionar:x=>envioBase.selecionar(x),cancelar:()=>envioBase.cancelar(),
      enviar:()=>agir('enviar'),consultarEnvio:()=>agir('consultarEnvio'),retirar:()=>agir('retirar'),
      consultarRetirada:()=>agir('consultarRetirada')});
    return Object.freeze({leitor,envio,admitir:canal.admitir,encerrar:canal.encerrar});
  }
  const alunoA=comporAluno(canalA),alunoB=comporAluno(canalB);
  const revisorBase=criarRevisorRedacaoP0Fixture({modo:'somente-fixture-revisor-redacao-p0-v1',
    contextoAtual:canalR.contexto,requisitar:async p=>{
      if(!revisao.has(p.rota)||p.metodo!=='POST')throw Error('Revisão sintética inválida.');
      const c=canalR.capturar(),r=await pedir(p.rota,{cookie:c.cookie,metodo:'POST',tipo:'application/json',corpo:JSON.stringify(p.corpo)});
      await gancho('revisor',p.rota);
      return p.rota==='/original'&&r.status===200?{status:r.status,tipo:r.tipo,bytes:r.bytes}:{status:r.status,dados:r.dados};
    }});
  canalR.definirInvalidacao(()=>revisorBase.estado());
  async function fila(){
    const c=canalR.atual(),ep=epocaFila;
    if(c&&alunosPendentes)return descartada();
    const r=await revisorBase.fila();
    if(c!==canalR.atual()||c&&ep!==epocaFila){
      if(c){c.filaEpoca=null;c.originalEpoca=null;}return descartada();
    }
    if(c){c.filaEpoca=r.situacao==='ok'&&r.dados?.estado==='fila_disponivel'?ep:null;c.originalEpoca=null;c.publicacaoEpoca=null;}
    return r;
  }
  async function abrirOriginal(id){
    const c=canalR.atual(),ep=epocaFila;
    if(c&&(alunosPendentes||c.filaEpoca!==ep))return bloqueada();
    const r=await revisorBase.abrirOriginal(id);
    if(c!==canalR.atual()||c&&ep!==epocaFila){
      if(c){c.filaEpoca=null;c.originalEpoca=null;}return descartada();
    }
    if(c)c.originalEpoca=r.situacao==='ok'&&r.dados?.estado==='original_confirmado'?ep:null;
    return r;
  }
  function cancelarOriginal(){
    const c=canalR.atual(),ep=c?.originalEpoca,r=revisorBase.cancelar();
    if(c&&r.situacao==='ok')c.originalEpoca=null;
    return c&&ep!==epocaFila&&r.situacao==='ok'?descartada():r;
  }
  async function agirRevisor(acao,arg){
    const c=canalR.atual(),ep=epocaFila;
    if(c&&acao==='publicar'&&(alunosPendentes||c.originalEpoca!==ep))return bloqueada();
    if(c){epocaRevisao++;revisoesPendentes++;}
    try{
      const r=await revisorBase[acao](arg);
      if(c!==canalR.atual()||c&&ep!==epocaFila){
        if(c){c.filaEpoca=null;c.originalEpoca=null;c.publicacaoEpoca=null;}return descartada();
      }
      if(c&&acao==='publicar'&&r.situacao!=='bloqueada'){c.filaEpoca=null;c.originalEpoca=null;}
      if(c&&r.situacao==='ok'&&['publicacao_confirmada','publicacao_observada'].includes(r.dados?.estado))
        c.publicacaoEpoca=ep;
      return r;
    }finally{if(c){epocaRevisao++;revisoesPendentes--;}}
  }
  function estadoRevisor(){
    const c=canalR.atual(),r=revisorBase.estado(),e=r.dados?.estado;
    if(c&&(e==='fila_disponivel'&&c.filaEpoca!==epocaFila||
      e==='original_confirmado'&&c.originalEpoca!==epocaFila||
      ['publicacao_confirmada','publicacao_observada'].includes(e)&&c.publicacaoEpoca!==epocaFila))return descartada();
    return r;
  }
  const revisor=Object.freeze({admitir:canalR.admitir,encerrar:canalR.encerrar,
    estado:estadoRevisor,fila,abrirOriginal,cancelar:cancelarOriginal,
    publicar:x=>agirRevisor('publicar',x),consultarPublicacao:()=>agirRevisor('consultarPublicacao')});
  function fechar(){
    if(fechamento)return fechamento;
    fechando=true;
    fechamento=(async()=>{
      try{await Promise.all([canalA.fecharCanal(),canalB.fecharCanal(),canalR.fecharCanal()]);}
      finally{await p0.fechar();}
    })();
    return fechamento;
  }
  return Object.freeze({alunoA,alunoB,revisor,fechar});
}
