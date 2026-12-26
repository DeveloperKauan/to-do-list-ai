// Ensaio de conversão green, somente loopback, identidade/relógio/eventos
// sintéticos internos. O checkout existente é a única autoridade; não há
// conta, SDK, preço real, pagamento, migração nem armazenamento de aluno.
import {readFileSync} from 'node:fs';
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {criarCheckoutFixture} from '../servidor/checkout-fixture.mjs';
const raiz=new URL('../',import.meta.url),ler=p=>readFileSync(new URL(p,raiz));
const pinos=Object.freeze({
 'prepara/index.html':'ad21a8d2a3c1cded047ce1dd22483d53d62db0e4',
 'prepara/app.js':'b2e4370f7d9497349e170b8c97c27692b19f3bf4',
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
 'servidor/checkout-fixture.mjs':'0ad522f8649a0e0e520bd5e207106eeeb7d649a2',
 'tests/conversao-green-client.js':'0b6704187702f8c56c9d276b03cfc0d5dd18d0f0'
});
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':
  p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
const cabecalhos={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy':'no-referrer'};
const responder=(res,status,tipo,b)=>{res.writeHead(status,{...cabecalhos,'Content-Type':tipo});res.end(b)};
const json=(res,status,b)=>responder(res,status,'application/json; charset=utf-8',JSON.stringify(b));
const modo='fixture_sintetica_sem_provedor',titular='fixture-titular-conversao';
const oferta=Object.freeze({ofertaId:'fixture-oferta-conversao',versaoOferta:'fixture-versao-conversao',
  termosVersao:'fixture-termos-conversao',valorMenor:1234,moeda:'XTS'});
const finais=new Set(['falhou_fixture','cancelado_fixture','revogado_fixture']);
const eventos=new Set(['pago_fixture','falha_fixture','cancelado_fixture','estorno_fixture','contestacao_fixture']);
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));

// Não publica IDs/credenciais/preço de outra oferta. O único ponteiro
// intencaoId é interno ao processo de teste; nenhuma segunda contabilidade.
export function criarNucleoConversaoGreenFixture(){
  let intencaoId=null,op=0,ordem=0,eventosSeq=0,agora=1000000;
  const segredo=randomBytes(32);
  const x=criarCheckoutFixture({modo,ofertas:[oferta],segredoFixture:segredo,
    novoIdFixture:()=> 'fixture-intencao-conversao-'+(++ordem)});
  const projetar=d=>Object.freeze({fixture:true,
    estado:d?.estado??'nao_iniciada_fixture',valorMenorFixture:oferta.valorMenor,moedaFixture:'XTS',
    acessoSimulado:d?.acessoSimulado??false,contaCriadaReal:false,cobrancaReal:false,acessoPagoReal:false});
  function consultaInterna(){return intencaoId===null?null:x.retornoCliente(titular,intencaoId,++agora);}
  function consultar(){return projetar(consultaInterna());}
  function iniciar(pedido){
    if(!exato(pedido,['confirmacaoExplicita'])||pedido.confirmacaoExplicita!==true)throw TypeError('Pedido de teste inválido');
    const anterior=consultaInterna();
    const proxima=op===0||finais.has(anterior?.estado)?op+1:op;
    const d=x.iniciar(titular,{operacaoId:'fixture-operacao-conversao-'+proxima,
      ofertaId:oferta.ofertaId,versaoOferta:oferta.versaoOferta,termosVersao:oferta.termosVersao,
      confirmacaoExplicita:true},++agora);
    intencaoId=d.intencaoId;op=proxima;
    return projetar(d);
  }
  // Exclusivo do processo de QA (STDIN/Node); não existe rota de webhook
  // ou botão que permita ao browser declarar pagamento/confirmar acesso.
  function eventoSintetico(tipo){
    if(!eventos.has(tipo)||intencaoId===null)throw TypeError('Evento de teste inválido');
    const ocorridoEm=++agora;
    const e={eventoId:'fixture-evento-conversao-'+(++eventosSeq),
      intencaoId,transacaoId:'fixture-transacao-'+intencaoId.slice('fixture-intencao-'.length),
      ofertaId:oferta.ofertaId,versaoOferta:oferta.versaoOferta,valorMenor:oferta.valorMenor,moeda:'XTS',tipo,ocorridoEm};
    const corpo=Buffer.from(JSON.stringify(e)),entregueEm=ocorridoEm;
    x.receberWebhook({corpo,entregueEm,assinatura:createHmac('sha256',segredo)
      .update('prepara-checkout-fixture-v1\n'+entregueEm+'\n').update(corpo).digest('hex')},agora);
    return consultar();
  }
  return Object.freeze({consultar,iniciar,eventoSintetico,resumo:()=>x.resumoFixture()});
}
async function corpo(req){
  if(req.headers['content-type']!=='application/json')throw TypeError('Tipo inválido');
  let n=0;const partes=[];
  for await(const b of req){n+=b.length;if(n>256)throw TypeError('Pedido de teste grande');partes.push(b);}
  const texto=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(partes));
  const pedido=JSON.parse(texto);
  if(JSON.stringify(pedido)!==texto)throw TypeError('Pedido de teste não canônico');
  return pedido;
}

export async function iniciarConversaoGreenFixture(){
  const arquivos=new Map();
  for(const [p,h] of Object.entries(pinos)){
    const b=ler(p);if(blob(b)!==h)throw TypeError('Blob da bancada divergente: '+p);
    if(p.startsWith('prepara/'))arquivos.set('/'+p.slice(8),{bytes:b,tipo:mime(p)});
    if(p==='tests/conversao-green-client.js')arquivos.set('/qa-conversao-controller.js',{bytes:b,tipo:mime(p)});
  }
  arquivos.set('/',arquivos.get('/index.html'));
  arquivos.set('/boot.js',{bytes:Buffer.from("export const montarTreinoFixture=null;\nexport { montarConversaoFixture } from './qa-conversao-controller.js';\n"),tipo:'text/javascript; charset=utf-8'});
  const nucleo=criarNucleoConversaoGreenFixture();
  let url,fechado=false;
  const server=createServer(async(req,res)=>{
    try{
      if(req.method==='GET'){
        const arq=arquivos.get(req.url);
        if(arq){responder(res,200,arq.tipo,arq.bytes);return}
        if(req.url==='/qa/checkout/consultar'){json(res,200,nucleo.consultar());return}
      }
      if(req.method==='POST'&&req.url==='/qa/checkout/iniciar'){
        if(req.headers.origin!==url){json(res,403,{erro:'operacao_de_teste_indisponivel'});return}
        nucleo.iniciar(await corpo(req));
        res.writeHead(204,cabecalhos);res.end();return;
      }
      json(res,404,{erro:'indisponivel'});
    }catch{if(!res.headersSent)json(res,400,{erro:'operacao_de_teste_indisponivel'});else res.end();}
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  url='http://127.0.0.1:'+server.address().port;
  return Object.freeze({url,pinos:Object.keys(pinos).length,
    eventoSintetico:nucleo.eventoSintetico,resumo:nucleo.resumo,
    async fechar(){if(fechado)return;fechado=true;await new Promise((ok,falha)=>server.close(e=>e?falha(e):ok()))}
  });
}
