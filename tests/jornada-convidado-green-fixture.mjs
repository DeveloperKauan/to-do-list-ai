// Launcher exclusivo de desenvolvimento/QA. Nenhuma API, identidade,
// conteúdo privativo, banco real ou endpoint do aluno.
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
const MODO='somente-fixture-jornada-convidado-green-v1';
const PINS=Object.freeze({
  "prepara/index.html": "cd2bb670522956c04531a588f36a3ed93e7759c0",
  "prepara/app.js": "7dbce0b07ff435ec40ef7c93f16ecab94a476769",
  "prepara/boot.js": "f05c0b5425dcd0ac9143e308ca019baa3b87f263",
  "prepara/demo.js": "270eeb5abbdc553359a6ff9236cb6c050ea14c9b",
  "prepara/state.js": "d9a90a527ff160f53cc8691760c9fa43dc0226f8",
  "prepara/workspace.js": "1d8cbf8f8d39ad03f761520d53381159e1e6c826",
  "prepara/practice.js": "1d3de35cea80db450d026b57cb4ad315d52aead3",
  "prepara/report.js": "865c0124b595f04d4562ecd1b51f8b2ba87d5313",
  "prepara/ui.js": "722df532a470943d7f5b81ec54415a15574917fa",
  "prepara/plano-semanal.js": "c202010c59e5236187b6025cd7f358aa455ef891",
  "prepara/plano-ui.js": "bc73fa15e8c3275f67b3135014feb2ab9f5d8a7c",
  "prepara/acervo.js": "ad0764c0295924ef32e0d272d76d81efd53f1245",
  "prepara/acervo-indice.js": "feb3c3743760761d4b84127562c5062e472bfb51",
  "prepara/acervo-provao-indice.js": "545df2f59011b229d24c784e9d48e4501c020528",
  "prepara/acervo-enem.json": "54d3d88eab8453d20face15a48d0ad14be6df72a",
  "prepara/acervo-provao.json": "002e044b5f9f948c1d937aca0e123e80229a8438",
  "prepara/style.css": "ed23f97868a6206b6fe8abe0e40c5ed30ba88c1f",
  "prepara/motion.css": "760310c5d91869688d1575f3f56dd251ba0da1ff",
  "prepara/acervo.css": "2fa4a507f5db870b2566a9bed9298d54ed6db3c2",
  "prepara/assets/icons.svg": "4f4512786f5181b8fe878b7dec35f3afe96a9955",
  "prepara/assets/miolo.svg": "29915671b97766ad84fe1593225945b4a3ab9876",
  "prepara/assets/studio.svg": "46ea17da6ee6af6822c21f9a5c0e93a8e7fdd2ba",
  "prepara/assets/inter.woff2": "58255ad0e6248b24619ed9b4cd37a2643f2020e1",
  "prepara/assets/plus-jakarta-sans.woff2": "133a785937f8333448efcc836946983a320f0c8a",
  "motor/jornada-convidado.mjs": "2e4651ff3829afcbcd4531ff0552d0d239a65cd3",
  "motor/progresso-convidado.mjs": "7363b8a2152d9c3ca54ddcf1900e4d03bc5f0a37",
  "tests/banco-convidado-fixture.mjs": "22d36b18daadedb037e07a9f77abf42e05ecda80",
  "tests/jornada-convidado-green-client.mjs": "50f79ff23e31f30af3831f71606ba85ba176ba28"
});
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':/\.m?js$/.test(p)?'text/javascript; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.json')?'application/json; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
const exigir=ok=>{if(!ok)throw TypeError('Bancada convidado indisponível');};
const CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
function assets(repo){
  exigir(typeof repo==='string'&&isAbsolute(repo));
  const mapa=new Map();
  for(const [p,sha] of Object.entries(PINS)){
    const dados=readFileSync(resolve(repo,p));exigir(blob(dados)===sha);
    mapa.set('/'+(p.startsWith('prepara/')?p.slice(8):p),{dados,mime:mime(p)});
  }
  mapa.set('/',mapa.get('/index.html'));
  mapa.set('/boot.js',{dados:Buffer.from("export const montarTreinoFixture=null;\nexport { montarJornadaConvidadaFixture } from './tests/jornada-convidado-green-client.mjs';\n"),mime:mime('boot.js')});
  return mapa;
}
export async function iniciarJornadaConvidadaGreenFixture({repo,porta,modo}){
  exigir(modo===MODO&&Number.isSafeInteger(porta)&&porta>=1024&&porta<=65535);
  const mapa=assets(repo),host='127.0.0.1:'+porta,url='http://'+host;
  const server=createServer((req,res)=>{
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex,nofollow','Content-Security-Policy':CSP,'Referrer-Policy':'no-referrer'};
    if(req.headers.host!==host){res.writeHead(400,headers);res.end();return;}
    const a=req.method==='GET'||req.method==='HEAD'?mapa.get(req.url):null;
    if(!a){res.writeHead(404,headers);res.end();return;}
    res.writeHead(200,{...headers,'Content-Type':a.mime});res.end(req.method==='HEAD'?undefined:a.dados);
  });
  try{server.listen(porta,'127.0.0.1');await once(server,'listening');}
  catch(e){if(server.listening)server.close();throw e;}
  let fechado=false;
  return Object.freeze({url,pinos:Object.keys(PINS).length,async fechar(){if(fechado)return;fechado=true;await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));}});
}
