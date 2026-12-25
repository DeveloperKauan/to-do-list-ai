// Bancada loopback exclusivamente sintética: UI green real + leituras P0 reais.
// Não abre conta, serviço, armazenamento ou endpoint de produção. Nenhum
// cookie, token, identidade ou geração é entregue ao browser.
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
import {criarLeitorRedacaoP0Fixture} from '../motor/redacao-p0-leitura.mjs';
const raiz=new URL('../',import.meta.url),ler=p=>readFileSync(new URL(p,raiz));
const pinos=Object.freeze({
 'prepara/index.html':'ad21a8d2a3c1cded047ce1dd22483d53d62db0e4',
 'prepara/app.js':'7c38bea4aff9cc1f3570a9e30568e773f46a6cd4',
 'prepara/boot.js':'f05c0b5425dcd0ac9143e308ca019baa3b87f263',
 'prepara/demo.js':'270eeb5abbdc553359a6ff9236cb6c050ea14c9b',
 'prepara/state.js':'d9a90a527ff160f53cc8691760c9fa43dc0226f8',
 'prepara/workspace.js':'7775be6a9a994fa189e8e3b9f1163d5c77fccb49',
 'prepara/practice.js':'487f0143232a56548e362fac04d9f9aafe1d6178',
 'prepara/report.js':'865c0124b595f04d4562ecd1b51f8b2ba87d5313',
 'prepara/ui.js':'a5c6bd8804369c7abb26a05a2a902757689d02a7',
 'prepara/plano-ui.js':'0dbcc8df9ab1abe3281ed77736d4614c16b2e29e',
 'prepara/plano-semanal.js':'c202010c59e5236187b6025cd7f358aa455ef891',
 'prepara/style.css':'cb53b8e3dc29d5cc8e65eb9cd2369fba44f2c9ab',
 'prepara/motion.css':'760310c5d91869688d1575f3f56dd251ba0da1ff',
 'prepara/acervo.css':'2fa4a507f5db870b2566a9bed9298d54ed6db3c2',
 'prepara/assets/icons.svg':'4f4512786f5181b8fe878b7dec35f3afe96a9955',
 'prepara/assets/miolo.svg':'29915671b97766ad84fe1593225945b4a3ab9876',
 'prepara/assets/studio.svg':'46ea17da6ee6af6822c21f9a5c0e93a8e7fdd2ba',
 'prepara/assets/inter.woff2':'58255ad0e6248b24619ed9b4cd37a2643f2020e1',
 'prepara/assets/plus-jakarta-sans.woff2':'133a785937f8333448efcc836946983a320f0c8a',
 'servidor/redacao-p0-local.mjs':'df550b0b481c8bac42410c96ed5ac6a3beeaa67c',
 'motor/redacao-p0-leitura.mjs':'318bbf195e8c22d53dbfba111b175e437066cc07',
 'servidor/fixtures-redacao/folha-sintetica.pdf':'81967f1934b6035b9d5b695ff67d850ddf1697ca',
 'servidor/fixtures-redacao/folha-sintetica.png':'8fe5231987288f4c9f6121797896434de3b8e2a9'
});
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':
  p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
const cabecalhos={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy':'no-referrer'};
function responder(res,status,tipo,bytes){res.writeHead(status,{...cabecalhos,'Content-Type':tipo});res.end(bytes);}
const json=(res,status,b)=>responder(res,status,'application/json; charset=utf-8',JSON.stringify(b));

export async function iniciarRedacaoGreenFixture(){
  const arquivos=new Map();
  for(const [p,h] of Object.entries(pinos)){
    const b=ler(p);if(blob(b)!==h)throw new TypeError('Blob da bancada divergente: '+p);
    if(p.startsWith('prepara/'))arquivos.set('/'+p.slice(8),{bytes:b,tipo:mime(p)});
  }
  arquivos.set('/',arquivos.get('/index.html'));
  arquivos.set('/boot.js',{bytes:Buffer.from("export const montarTreinoFixture=null;\nexport { montarRedacaoFixture } from './qa-redacao-controller.js';\n"),tipo:'text/javascript; charset=utf-8'});
  arquivos.set('/qa-redacao-controller.js',{bytes:ler('tests/redacao-green-client.js'),tipo:'text/javascript; charset=utf-8'});
  const pdf=ler('servidor/fixtures-redacao/folha-sintetica.pdf');
  const p0=await iniciarRedacaoP0Local({modo:'somente-fixture-redacao-p0-v1'});
  let atual=null,server,fechado=false,trocando=false;
  async function pedir(rota,{metodo='GET',cookie=null,tipo=null,corpo=null,operacao=null}={}){
    const headers={};
    if(cookie)headers.Cookie=cookie;
    if(metodo==='POST')headers.Origin=p0.url;
    if(tipo)headers['Content-Type']=tipo;
    if(operacao)headers['X-Operacao']=operacao;
    const r=await fetch(p0.url+'/api/redacao'+rota,{method:metodo,headers,...(corpo===null?{}:{body:corpo}),cache:'no-store'});
    if(!r.ok)throw Error('Operação sintética P0 recusada');
    return {status:r.status,dados:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]??null};
  }
  const post=(rota,cookie,corpo=null)=>pedir(rota,{metodo:'POST',cookie,
    tipo:corpo===null?null:'application/json',corpo:corpo===null?null:JSON.stringify(corpo)});
  async function login(id){
    const r=await post('/sessao',null,{chave:p0.chavesFixture[id]});
    if(!r.cookie||r.dados.perfil!==(id==='revisor'?'revisor':'aluno'))throw Error('Sessão sintética recusada');
    return r.cookie;
  }
  async function trocarPerfil(id){
    if(fechado||trocando||![null,'alunoA','alunoB'].includes(id))throw TypeError('Troca sintética inválida');
    trocando=true;const anterior=atual;atual=null;
    try{
      if(anterior)await post('/sair',anterior.cookie);
      if(id!==null)atual={perfil:'aluno',titular:id,geracao:randomUUID(),cookie:await login(id)};
    }finally{trocando=false;}
  }
  const leitor=criarLeitorRedacaoP0Fixture({modo:'somente-fixture-leitura-redacao-p0-v1',
    contextoAtual:()=>atual?{perfil:atual.perfil,titular:atual.titular,geracao:atual.geracao}:null,
    consultar:async rota=>{
      if(!atual||!['/resumo','/ultima-devolutiva'].includes(rota))throw Error('Leitura indisponível');
      const cookie=atual.cookie;
      return (await pedir(rota,{cookie})).dados;
    }});
  try{
    // Semeadura puramente sintética via rotas existentes. A tem devolutiva,
    // B tem uma entrega pendente. O navegador nunca envia documento nem
    // recebe credencial/recibo da semeadura.
    const a=await login('alunoA'),b=await login('alunoB'),rev=await login('revisor');
    const enviar=cookie=>pedir('/envio',{metodo:'POST',cookie,tipo:'application/pdf',corpo:pdf,operacao:randomUUID()});
    const x=await enviar(a),y=await enviar(b);
    if(x.status!==201||y.status!==201)throw Error('Semeadura sintética incompleta');
    await post('/devolutiva',rev,{recibo:x.dados.recibo,operacao:randomUUID(),criterio:'Coesão',
      comentario:'<em>Comentário sintético A</em> Ligue os argumentos de seu texto de teste.'});
    for(const cookie of [a,b,rev])await post('/sair',cookie);
    await trocarPerfil('alunoA');
    server=createServer(async(req,res)=>{
      if(req.method!=='GET'){json(res,405,{erro:'operacao_indisponivel'});return}
      const arq=arquivos.get(req.url);
      if(arq){responder(res,200,arq.tipo,arq.bytes);return}
      if(req.url==='/qa/redacao/resumo'){json(res,200,await leitor.resumo());return}
      if(req.url==='/qa/redacao/devolutiva'){json(res,200,await leitor.devolutiva());return}
      json(res,404,{erro:'indisponivel'});
    });
    server.listen(0,'127.0.0.1');await once(server,'listening');
  }catch(e){if(server?.listening)await new Promise(ok=>server.close(ok));await p0.fechar();throw e}
  const url='http://127.0.0.1:'+server.address().port;
  return Object.freeze({url,pinos:Object.keys(pinos).length,trocarPerfil,
    async fechar(){
      if(fechado)return;fechado=true;atual=null;
      try{await new Promise((ok,falha)=>server.close(e=>e?falha(e):ok()))}finally{await p0.fechar()}
    }});
}
