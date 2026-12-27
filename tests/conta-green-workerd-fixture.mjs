// Bancada de navegador local, com Worker/D1 reais e duas chaves de teste
// distintas do produto. Não há Access hospedado, conta real nem segredo no JS.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {createHash,generateKeyPairSync,randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname,isAbsolute,join} from 'node:path';

const MODO='somente-qa-conta-green-workerd';
const origin='https://prepara-qa.invalid',team='prepara-synthetic-example',issuer='https://'+team+'.cloudflareaccess.com',certs=issuer+'/cdn-cgi/access/certs';
const PIN={
 'worker/index.mjs':'4737ffc4800908308410b995b4f591a32649b281',
 'worker/ledger-qa.mjs':'2abdd11634dc214f833641ffb6216f131d0c13a0',
 'worker/bootstrap.mjs':'SHA256:d211c0ed19c5c0ca6ed3d3963b42c9de27606db579745382b1ee87b50cbb4d7f'
};
const gitBlob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const conferir=ok=>{if(!ok)throw Error('Bancada Workerd indisponível');};
const ASSETS=['index.html','app.js','boot.js','demo.js','state.js','workspace.js','practice.js','report.js','ui.js','plano-semanal.js','plano-ui.js','acervo.js','acervo-indice.js','acervo-provao-indice.js','acervo-enem.json','acervo-provao.json','style.css','motion.css','acervo.css','assets/icons.svg','assets/miolo.svg','assets/studio.svg','assets/inter.woff2','assets/plus-jakarta-sans.woff2'];
const MODULOS=['motor/jornada-convidado.mjs','motor/progresso-convidado.mjs','tests/banco-convidado-fixture.mjs','tests/jornada-convidado-green-client.mjs','tests/conta-green-sync-transport.mjs','tests/conta-green-sync-controller.mjs','tests/conta-green-client.mjs','pesquisa/cloudflare-conta-transicao-fixture/controller-v2.mjs'];
const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':/\.m?js$/.test(p)?'text/javascript; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.json')?'application/json; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex,nofollow','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
const ROTAS=new Set(['current','challenge','admit','revoke','forget-browser','progress/resume','progress/save','progress/complete','progress/history','progress/import']);
const PROVA=['x-prepara-bootstrap-id','x-prepara-bootstrap-key','x-prepara-challenge','x-prepara-proof'];
function assets(repo){
 const m=new Map(ASSETS.map(p=>['/'+p,{data:readFileSync(resolve(repo,'prepara',p)),mime:mime(p)}]));
 for(const p of MODULOS)m.set('/'+p,{data:readFileSync(resolve(repo,p)),mime:mime(p)});
 m.set('/',m.get('/index.html'));
 m.set('/boot.js',{data:Buffer.from("export const montarTreinoFixture=null;\nexport { montarJornadaConvidadaFixture } from './tests/jornada-convidado-green-client.mjs';\nexport { montarContaQa } from './tests/conta-green-client.mjs';\n"),mime:mime('boot.js')});
 return m;
}
export async function iniciarContaGreenWorkerd({repo,workerRoot,toolchain,modo}){
 conferir(modo===MODO&&isAbsolute(repo)&&isAbsolute(workerRoot)&&isAbsolute(toolchain));
 for(const [p,sha] of Object.entries(PIN)){
  const dados=readFileSync(resolve(workerRoot,p));
  conferir(sha.startsWith('SHA256:')?createHash('sha256').update(dados).digest('hex')===sha.slice(7):gitBlob(dados)===sha);
 }
 const a=assets(repo),tl=createRequire(toolchain),{build}=tl('esbuild'),{Miniflare,convertV4MiniflareOptions}=tl('miniflare'),{SignJWT}=tl('jose');
 const out=await build({entryPoints:[resolve(workerRoot,'worker/index.mjs')],bundle:true,format:'esm',platform:'browser',write:false,
  external:['cloudflare:workers'],nodePaths:[resolve(dirname(toolchain),'node_modules')]});
 const script=out.outputFiles[0].text;
 const uidA=randomUUID(),uidB=randomUUID(),aud=randomBytes(32).toString('hex'),kid=randomBytes(32).toString('hex');
 const rsa=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...rsa.publicKey.export({format:'jwk'}),kid,alg:'RS256',use:'sig'};
 const now=Math.floor(Date.now()/1000);
 // Autoridade fixa, sintética, do operador do teste. A identidade não entra pela URL nem formulário.
 const token=await new SignJWT({iss:issuer,aud:[aud],sub:uidA,type:'app',iat:now,nbf:now,exp:now+1800})
  .setProtectedHeader({alg:'RS256',typ:'JWT',kid}).sign(rsa.privateKey);
 const bindings={ACCOUNT_ENV:'prepara-qa-privada-v1',QA_ORIGIN:origin,ACCESS_TEAM:team,ACCESS_AUD:aud,
  PARTITION_KEY:randomBytes(32).toString('hex'),QA_BOOTSTRAP_KEY:randomBytes(32).toString('hex'),QA_SUBJECTS:uidA+','+uidB};
 const dir=await mkdtemp(join(tmpdir(),'prepara-conta-green-'));
 let mf,server;const chamadas=[];let egress=0;
 try{
  mf=new Miniflare({...convertV4MiniflareOptions({name:'prepara-qa-green-local',modules:true,script,compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,bindings,
   d1Databases:{QA_D1:'prepara-qa-green'},durableObjects:{ACCOUNT_QA_LEDGER_V2:{className:'PreparaQAAccountLedgerV2',useSQLite:true}},
   outboundService:r=>{if(r.url===certs&&r.method==='GET'&&!r.headers.has('Cookie')&&!r.headers.has('Authorization')&&!r.headers.has('Cf-Access-Jwt-Assertion'))return Response.json({keys:[jwk]});egress++;return new Response(null,{status:503});}
  }),telemetry:{enabled:false},resourcePersistencePath:dir});
  const db=await mf.getD1Database('QA_D1');
  await db.prepare(readFileSync(resolve(workerRoot,'migrations/0001_progresso.sql'),'utf8')).run();
  await db.batch(readFileSync(resolve(workerRoot,'migrations/0002_historico.sql'),'utf8').trim().split(/;\s*\n/).map(q=>db.prepare(q)));
  server=createServer({maxHeaderSize:16384,requestTimeout:20000,headersTimeout:10000},async(req,res)=>{
   const host='127.0.0.1:'+server.address().port,local='http://'+host;
   const enviar=(status,data)=>{res.writeHead(status,headers);res.end(data);};
   try{
    if(req.headersDistinct.host?.length!==1||req.headers.host!==host||req.headers.authorization||req.headers['cf-access-jwt-assertion'])return enviar(403);
    if(req.url?.startsWith('/_qa/conta/')){
     const rota=req.url.slice('/_qa/conta/'.length);
     if(req.method!=='POST'||!ROTAS.has(rota)||req.headers.origin!==local||req.headers['x-prepara-check']!=='qa-progress-v2')return enviar(403);
     // A ponte existe somente neste loopback de QA; a prova e o cookie são
     // processados pelo Worker real. Não redireciona nem reescreve Set-Cookie.
     const h={Origin:origin,'X-Prepara-Check':'qa-progress-v2','Cf-Access-Jwt-Assertion':token};
     for(const p of ['cookie','content-type',...PROVA])if(req.headers[p]!==undefined)h[p]=req.headers[p];
     let n=0;const partes=[];
     for await(const b of req){n+=b.length;if(n>256*1024)return enviar(400);partes.push(b);}
     const r=await mf.dispatchFetch(origin+'/_qa/conta/'+rota,{method:'POST',headers:h,body:n?Buffer.concat(partes):undefined});
     chamadas.push({rota,status:r.status}); const rh={...headers};
     for(const k of ['Content-Type','Set-Cookie'])if(r.headers.has(k))rh[k]=r.headers.get(k);
     res.writeHead(r.status,rh);res.end(Buffer.from(await r.arrayBuffer()));return;
    }
    const v=(req.method==='GET'||req.method==='HEAD')?a.get(req.url):null;
    if(!v)return enviar(404);
    res.writeHead(200,{...headers,'Content-Type':v.mime});res.end(req.method==='HEAD'?undefined:v.data);
   }catch{if(!res.headersSent)enviar(503);else res.end();}
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
 }catch(e){if(server?.listening)server.close();await mf?.dispose();await rm(dir,{recursive:true,force:true});throw e;}
 let fechado=false;
 return {url:'http://127.0.0.1:'+server.address().port+'/#painel',diagnostico:()=>({chamadas:structuredClone(chamadas),egress}),
  async fechar(){if(fechado)return;fechado=true;const stop=new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));server.closeAllConnections();try{await stop;}finally{await mf.dispose();await rm(dir,{recursive:true,force:true});}}};
}
