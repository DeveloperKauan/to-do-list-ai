// Jornada de Redação no entrypoint green, exclusivamente loopback de QA.
// Uma única autoridade P0/Jornada V2. Nenhum arquivo arbitrário, login,
// identidade, recibo cru, PII ou rota de produção é fornecido ao browser.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {iniciarRedacaoP0JornadaFixture} from './redacao-p0-jornada-fixture.mjs';
const raiz=new URL('../',import.meta.url),ler=p=>readFileSync(new URL(p,raiz));
const pinos=Object.freeze({
 'prepara/index.html':'cd2bb670522956c04531a588f36a3ed93e7759c0',
 'prepara/app.js':'9b25efa1f672fa4ef83582e83bda15b2f7ef3057',
 'prepara/boot.js':'f05c0b5425dcd0ac9143e308ca019baa3b87f263',
 'prepara/demo.js':'270eeb5abbdc553359a6ff9236cb6c050ea14c9b',
 'prepara/state.js':'d9a90a527ff160f53cc8691760c9fa43dc0226f8',
 'prepara/workspace.js':'1d8cbf8f8d39ad03f761520d53381159e1e6c826',
 'prepara/practice.js':'1d3de35cea80db450d026b57cb4ad315d52aead3',
 'prepara/report.js':'865c0124b595f04d4562ecd1b51f8b2ba87d5313',
 'prepara/ui.js':'722df532a470943d7f5b81ec54415a15574917fa',
 'prepara/plano-ui.js':'bc73fa15e8c3275f67b3135014feb2ab9f5d8a7c',
 'prepara/plano-semanal.js':'c202010c59e5236187b6025cd7f358aa455ef891',
 'prepara/style.css':'ed23f97868a6206b6fe8abe0e40c5ed30ba88c1f',
 'prepara/motion.css':'760310c5d91869688d1575f3f56dd251ba0da1ff',
 'prepara/acervo.css':'2fa4a507f5db870b2566a9bed9298d54ed6db3c2',
 'prepara/assets/icons.svg':'4f4512786f5181b8fe878b7dec35f3afe96a9955',
 'prepara/assets/miolo.svg':'29915671b97766ad84fe1593225945b4a3ab9876',
 'prepara/assets/studio.svg':'46ea17da6ee6af6822c21f9a5c0e93a8e7fdd2ba',
 'prepara/assets/inter.woff2':'58255ad0e6248b24619ed9b4cd37a2643f2020e1',
 'prepara/assets/plus-jakarta-sans.woff2':'133a785937f8333448efcc836946983a320f0c8a',
 'servidor/fixtures-redacao/folha-sintetica.pdf':'81967f1934b6035b9d5b695ff67d850ddf1697ca',
 'servidor/fixtures-redacao/folha-sintetica.png':'8fe5231987288f4c9f6121797896434de3b8e2a9',
 'servidor/redacao-p0-local.mjs':'df550b0b481c8bac42410c96ed5ac6a3beeaa67c',
 'motor/redacao-p0-leitura.mjs':'318bbf195e8c22d53dbfba111b175e437066cc07',
 'motor/redacao-p0-envio.mjs':'61873f5d2726621b403f8054fe6a391a9cc57909',
 'tests/redacao-p0-jornada-fixture.mjs':'4d56a17af204641c228cf92d6cb07f6cd7db43a4',
 'tests/redacao-green-client.js':'1e5d77e66de53e9bd262d141ba43322d3987d6b1',
 'tests/redacao-green-jornada-client.js':'736c302ef2d662d4cb94aa46197f95722f4711ef'
});
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':
  p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
const cabecalhos={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy':'no-referrer'};
const responder=(res,status,tipo,b)=>{res.writeHead(status,{...cabecalhos,'Content-Type':tipo});res.end(b)};
const json=(res,status,b)=>responder(res,status,'application/json; charset=utf-8',JSON.stringify(b));
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const acoes=new Set(['selecionar_pdf','selecionar_foto','cancelar_selecao','enviar','consultar_envio','retirar','consultar_retirada']);
const descartada=()=>Object.freeze({situacao:'descartada',dados:null});

export function projetarTransacaoFixture(s,ciclo,{ocupada=false,ativo=true}={}){
  const saida=(estado,formato=null,reciboConfirmado=false,retiradaConfirmada=false)=>
    Object.freeze({fixture:true,ciclo,estado,formato,reciboConfirmado,retiradaConfirmada});
  if(!Number.isSafeInteger(ciclo)||ciclo<1)throw TypeError('Ciclo inválido');
  if(!ativo||s?.situacao==='indisponivel')return saida('indisponivel');
  if(ocupada)return saida('ocupada');
  if(!exato(s,['situacao','dados'])||!['ok','inconclusiva'].includes(s.situacao))throw TypeError('Estado de teste inválido');
  const d=s.dados,f=()=>['pdf','foto'].includes(d.formato);
  switch(d?.estado){
    case 'sem_selecao':
      if(exato(d,['estado'])&&s.situacao==='ok')return saida(d.estado);break;
    case 'selecionada':
      if(exato(d,['estado','formato'])&&f()&&s.situacao==='ok')return saida(d.estado,d.formato);break;
    case 'envio_inconclusivo':
      if(exato(d,['estado','formato'])&&f()&&s.situacao==='inconclusiva')return saida(d.estado,d.formato);break;
    case 'envio_confirmado':
      if(exato(d,['estado','formato','recibo'])&&f()&&uuid(d.recibo)&&s.situacao==='ok')
        return saida(d.estado,d.formato,true);break;
    case 'retirada_inconclusiva':
      if(exato(d,['estado'])&&s.situacao==='inconclusiva')return saida(d.estado);break;
    case 'removida_no_registro_ativo':
      if(exato(d,['estado','comprovante'])&&uuid(d.comprovante)&&s.situacao==='ok')
        return saida(d.estado,null,false,true);break;
  }
  throw TypeError('Estado de teste inválido');
}
async function corpo(req){
  if(req.headers['content-type']!=='application/json')throw TypeError('Tipo inválido');
  let n=0;const partes=[];
  for await(const b of req){n+=b.length;if(n>256)throw TypeError('Pedido de teste grande');partes.push(b);}
  const t=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(partes)),p=JSON.parse(t);
  if(JSON.stringify(p)!==t||!exato(p,['ciclo','acao'])||!Number.isSafeInteger(p.ciclo)||p.ciclo<1||!acoes.has(p.acao))
    throw TypeError('Pedido de teste inválido');
  return p;
}
export async function iniciarRedacaoGreenJornadaFixture(){
  const arquivos=new Map(),amostras=new Map();
  for(const [p,h] of Object.entries(pinos)){
    const b=ler(p);if(blob(b)!==h)throw TypeError('Blob da bancada divergente: '+p);
    if(p.startsWith('prepara/'))arquivos.set('/'+p.slice(8),{bytes:b,tipo:mime(p)});
    if(p==='tests/redacao-green-client.js')arquivos.set('/redacao-green-client.js',{bytes:b,tipo:mime(p)});
    if(p==='tests/redacao-green-jornada-client.js')arquivos.set('/qa-redacao-jornada-controller.js',{bytes:b,tipo:mime(p)});
    if(p.endsWith('/folha-sintetica.pdf'))amostras.set('selecionar_pdf',{tipo:'application/pdf',bytes:b});
    if(p.endsWith('/folha-sintetica.png'))amostras.set('selecionar_foto',{tipo:'image/png',bytes:b});
  }
  arquivos.set('/',arquivos.get('/index.html'));
  arquivos.set('/boot.js',{bytes:Buffer.from("export const montarTreinoFixture=null;\nexport { montarRedacaoFixture } from './qa-redacao-jornada-controller.js';\n"),tipo:'text/javascript; charset=utf-8'});
  const lab=await iniciarRedacaoP0JornadaFixture({modo:'somente-fixture-jornada-redacao-p0-v1'});
  let ciclo=0,ativo=false,trocando=false,emAcao=null,fechado=false,fechamento=null,url,server;
  // Marcador de revisão do snapshot de teste; não é identidade, segredo,
  // geração de sessão ou prova de autorização. A Jornada continua dona.
  async function trocarPerfil(titular){
    if(fechado||trocando||![null,'alunoA','alunoB'].includes(titular))throw TypeError('Troca de teste inválida');
    trocando=true;ativo=false;emAcao=null;++ciclo;
    try{
      const r=await lab.trocarPerfil(titular);
      if(!fechado&&r.estado==='admitida')ativo=true;
      return r;
    }finally{trocando=false;}
  }
  const transacao=()=>projetarTransacaoFixture(lab.envio.estado(),ciclo,
    {ocupada:emAcao!==null,ativo:ativo&&!trocando&&!fechado});
  async function leitura(acao){
    const c=ciclo;
    const r=await lab.leitor[acao]();
    return c!==ciclo?descartada():r;
  }
  async function agir(p){
    if(fechado||trocando||!ativo||emAcao||p.ciclo!==ciclo)return false;
    const marca={ciclo:++ciclo};emAcao=marca;
    let r;
    try{
      if(amostras.has(p.acao)){
        const a=amostras.get(p.acao);
        r=lab.envio.selecionar({tipo:a.tipo,bytes:new Uint8Array(a.bytes)});
      }else r=await lab.envio[{
        cancelar_selecao:'cancelar',enviar:'enviar',consultar_envio:'consultarEnvio',
        retirar:'retirar',consultar_retirada:'consultarRetirada'
      }[p.acao]]();
    }finally{if(emAcao===marca)emAcao=null;}
    return !fechado&&ativo&&marca.ciclo===ciclo&&['ok','inconclusiva'].includes(r?.situacao);
  }
  try{
    if((await trocarPerfil('alunoA')).estado!=='admitida')throw Error('Admissão de teste indisponível');
    server=createServer(async(req,res)=>{
      try{
        if(req.method==='GET'){
          const arq=arquivos.get(req.url);
          if(arq){responder(res,200,arq.tipo,arq.bytes);return}
          if(req.url==='/qa/redacao/transacao'){json(res,200,transacao());return}
          if(req.url==='/qa/redacao/resumo'){json(res,200,await leitura('resumo'));return}
          if(req.url==='/qa/redacao/devolutiva'){json(res,200,await leitura('devolutiva'));return}
        }
        if(req.method==='POST'&&req.url==='/qa/redacao/transacao'){
          if(req.headers.origin!==url){json(res,403,{erro:'operacao_de_teste_indisponivel'});return}
          const p=await corpo(req);
          if(!await agir(p)){json(res,409,{erro:'operacao_de_teste_indisponivel'});return}
          res.writeHead(204,cabecalhos);res.end();return;
        }
        json(res,404,{erro:'indisponivel'});
      }catch{if(!res.headersSent&&!res.destroyed)json(res,400,{erro:'operacao_de_teste_indisponivel'});else res.end();}
    });
    server.listen(0,'127.0.0.1');await once(server,'listening');
    url='http://127.0.0.1:'+server.address().port;
  }catch(e){if(server?.listening)await new Promise(ok=>server.close(ok));await lab.fechar();throw e;}
  // A prova interna pertence exclusivamente ao driver Node de QA. Nada
  // divulga o retorno bruto de envio no HTTP/browser.
  return Object.freeze({url,pinos:Object.keys(pinos).length,trocarPerfil,
    estadoTransacaoFixture:()=>lab.envio.estado(),
    fechar(){
      if(fechamento)return fechamento;
      fechado=true;ativo=false;++ciclo;
      fechamento=(async()=>{
        try{await lab.fechar()}finally{await new Promise((ok,falha)=>server.close(e=>e?falha(e):ok()))}
      })();return fechamento;
    }});
}
