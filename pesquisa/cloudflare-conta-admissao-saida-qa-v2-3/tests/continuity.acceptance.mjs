
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,generateKeyPairSync,createHash,createHmac,sign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {SignJWT} from 'jose';
const tl=createRequire(process.env.PREPARA_QA_TOOLCHAIN?resolve(process.env.PREPARA_QA_TOOLCHAIN):new URL('../package.json',import.meta.url));
const {build}=tl('esbuild'),{Miniflare,convertV4MiniflareOptions}=tl('miniflare');
const origin='https://prepara-qa.invalid',team='prepara-synthetic-example',issuer='https://'+team+'.cloudflareaccess.com',certs=issuer+'/cdn-cgi/access/certs';
const a=randomUUID(),b=randomUUID(),c=randomUUID(),aud=randomBytes(32).toString('hex'),kid=randomBytes(32).toString('hex');
const bindings={ACCOUNT_ENV:'prepara-qa-privada-v1',QA_ORIGIN:origin,ACCESS_TEAM:team,ACCESS_AUD:aud,
 PARTITION_KEY:randomBytes(32).toString('hex'),QA_BOOTSTRAP_KEY:randomBytes(32).toString('hex'),QA_SUBJECTS:a+','+b};
const rsa=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...rsa.publicKey.export({format:'jwk'}),kid,alg:'RS256',use:'sig'};
const cookieName='__Host-prepara-qa-grant';
const sha=x=>createHash('sha256').update(x).digest('hex');
const token=async(s,extra={})=>{
 const now=Math.floor(Date.now()/1000);
 return new SignJWT({iss:issuer,aud:[aud],sub:s,type:'app',iat:now,nbf:now,exp:now+1800,email:'qa@example.invalid',...extra})
  .setProtectedHeader({alg:'RS256',typ:'JWT',kid}).sign(rsa.privateKey);
};
const device=()=>{
 const key=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 return {id:randomBytes(32).toString('hex'),pk:key.publicKey.export({type:'spki',format:'der'}).toString('base64url'),sk:key.privateKey};
};
const bootHeaders=d=>({'X-Prepara-Bootstrap-Id':d.id,'X-Prepara-Bootstrap-Key':d.pk});
function proofHeaders(d,challenge,signer=d){
 const payload=Buffer.from(JSON.stringify(['prepara-qa-bootstrap:proof:v2',d.id,d.pk,challenge]));
 return {...bootHeaders(d),'X-Prepara-Challenge':challenge,
  'X-Prepara-Proof':sign('sha256',payload,{key:signer.sk,dsaEncoding:'ieee-p1363'}).toString('base64url')};
}
const rawCookie=x=>x.slice(cookieName.length+1);
const digestCookie=x=>sha(rawCookie(x));
test('local: continuidade sem mutação, conclusão 2/2, resposta tardia e restart',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'prepara-continuidade-qa-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const out=await build({entryPoints:[fileURLToPath(new URL('../worker/index.mjs',import.meta.url))],bundle:true,format:'esm',platform:'browser',write:false,external:['cloudflare:workers']});
 const script=out.outputFiles[0].text;assert.doesNotMatch(script,/from\s+['"]node:/);
 const ta1=await token(a,{identity_nonce:'a1'}),ta2=await token(a,{identity_nonce:'a2'}),tb=await token(b),tc=await token(c);
 const d1=device(),d2=device(),dB=device();
 let egress=0,calls=0,credentialForward=0;
 function start(config=bindings){
  return new Miniflare({...convertV4MiniflareOptions({name:'prepara-qa-bootstrap-local',modules:true,script,compatibilityDate:'2026-12-17',
   host:'127.0.0.1',port:0,cf:false,bindings:config,
   durableObjects:{ACCOUNT_QA_LEDGER_V2:{className:'PreparaQAAccountLedgerV2',useSQLite:true}},
   outboundService:r=>{
    if(r.url!==certs||r.method!=='GET'){egress++;return new Response(null,{status:503});}
    if(r.headers.get('Authorization')||r.headers.get('Cookie')||r.headers.get('Cf-Access-Jwt-Assertion'))credentialForward++;
    calls++;return Response.json({keys:[jwk]});
   }}),telemetry:{enabled:false},resourcePersistencePath:dir});
 }
 let mf=start();
 async function req(kind,tok,cookie=null,extra={}){
  const headers={Origin:origin,'X-Prepara-Check':'qa-progress-v2',...extra};
  if(tok)headers['Cf-Access-Jwt-Assertion']=tok;if(cookie)headers.Cookie=cookie;
  return mf.dispatchFetch(origin+'/_qa/conta/'+kind,{method:'POST',headers});
 }
 async function expected(kind,tok,cookie,extra,status,wantCookie=false){
  const r=await req(kind,tok,cookie,extra);
  assert.equal(r.status,status,kind);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
  const h=r.headers.get('Set-Cookie');
  if(wantCookie){assert.ok(/^__Host-prepara-qa-grant=[a-f0-9]{64}; Path=\/; Max-Age=[1-9][0-9]{0,2}; Secure; HttpOnly; SameSite=Strict$/.test(h));}
  else if(kind==='revoke'&&status===204)assert.equal(h,cookieName+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict');
  else assert.equal(h,null);
  const body=await r.text();
  if(status===200){
   const json=JSON.parse(body);assert.doesNotMatch(body,/qa1-[a-f0-9]{64}|qa@example\.invalid|__Host-prepara-qa-grant|ticket|key_tag/);
   return json;
  }
  assert.equal(body,'');
  return wantCookie?{cookie:h.split(';')[0],maxAge:Number(h.match(/Max-Age=(\d+);/)[1])}:null;
 }
 async function challenge(tok,d,cookie=null){const q=await expected('challenge',tok,cookie,bootHeaders(d),200);assert.ok(/^[a-f0-9]{64}$/.test(q.challenge));assert.deepEqual(Object.keys(q),['challenge']);return q.challenge;}
 async function enroll(tok,d,cookie=null){const q=await challenge(tok,d,cookie);return expected('admit',tok,cookie,proofHeaders(d,q),204,true);}
 const tr=(train,position,receipt)=>({'X-Prepara-Train':train,'X-Prepara-Position':String(position),...(receipt?{'X-Prepara-Receipt':receipt}:{})});
 // Test-only projection contract. This is NOT a frontend; it demonstrates
 // how a consumer must ignore a late reply from an older generation and
 // refuse regression for a train already observed as completed.
 let generation=0,projected=null;
 const nextGeneration=()=>++generation;
 function readback(g,v){
  if(g!==generation)return false;
  if(v.status==='sem_treino'){
   if(Object.keys(v).length!==1||projected?.train)return false;
  }else{
   const s=v.summary,int=z=>Number.isSafeInteger(z)&&z>=0;
   if(!['ativo','concluido'].includes(v.status)||v.total!==2||!int(v.position)||v.position>2||
      !s||!['respondidas','puladas','acertos','erros','semCorrecao'].every(k=>int(s[k]))||
      s.respondidas+s.puladas!==v.position||s.acertos+s.erros+s.semCorrecao!==s.respondidas||
      (v.status==='ativo'?v.position===2:v.position!==2||v.currentReceipt!==null))return false;
   if(projected?.train===v.train&&(v.position<projected.position||(projected.status==='concluido'&&v.status!=='concluido')))return false;
  }
  projected=v;return true;
 }
 const ref=s=>'qa1-'+createHmac('sha256',Buffer.from(bindings.PARTITION_KEY,'hex'))
   .update(JSON.stringify(['prepara:cloudflare-access:qa:v1',issuer,s])).digest('hex');
 // Inspect only disposable local storage after Miniflare dispose. A stable
 // serialization of table rows is used for no-write proof; never log rows.
 async function snapshot(){
  const result=new Map();
  for(const e of (await readdir(join(dir,'do'),{recursive:true})).filter(x=>/[a-f0-9]{64}\.sqlite$/.test(x))){
   const path=join(dir,'do',e),db=new DatabaseSync(path,{readOnly:true});
   try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='prepara_qa_authority'").get())continue;
    const x=db.prepare('SELECT owner FROM prepara_qa_authority').get();
    const tables=['prepara_qa_authority','prepara_qa_bootstrap','prepara_qa_grant','treino_sessoes','treino_etapas','tentativas'];
    result.set(x.owner,{path,data:Object.fromEntries(tables.map(t=>[t,db.prepare('SELECT * FROM '+t+' ORDER BY 1,2').all()]))});
   }finally{db.close();}
  }
  return result;
 }
 function unchanged(before,after){
  assert.equal(before.size,after.size);
  for(const [id,v] of before)assert.ok(JSON.stringify(v.data)===JSON.stringify(after.get(id)?.data));
 }
 const summary=(puladas)=>({respondidas:0,puladas,acertos:0,erros:0,semCorrecao:0});
 try{
  const a1=(await enroll(ta1,d1)).cookie,a2=(await enroll(ta2,d2)).cookie,b1=(await enroll(tb,dB)).cookie;
  await mf.dispose();mf=null;
  const initial=await snapshot();assert.equal(initial.size,2);
  for(const v of initial.values())for(const k of ['treino_sessoes','treino_etapas','tentativas'])assert.equal(v.data[k].length,0);
  mf=start();
  for(const [tok,cookie] of [[ta1,a1],[ta2,a2],[tb,b1]]){
   assert.deepEqual(await expected('resume',tok,cookie,{},200),{status:'sem_treino'});
  }
  assert.deepEqual(await expected('resume',ta1,a1,{},200),{status:'sem_treino'}); // reload, no pointer.
  await expected('resume',tb,a1,{},403);
  await expected('resume',ta1,null,{},403);
  await expected('absent-route',ta1,a1,{},404);
  await mf.dispose();mf=null;unchanged(initial,await snapshot());mf=start();
  // An explicit initial gesture; discarded response, next device discovers the existing session by READ.
  const lostStart=await req('start',ta1,a1);assert.equal(lostStart.status,200);await lostStart.body?.cancel();
  const v0=await expected('resume',ta2,a2,{},200);const at=v0.train;
  assert.equal(v0.status,'ativo');assert.equal(v0.position,0);assert.equal(v0.currentReceipt,null);assert.deepEqual(v0.summary,summary(0));
  const repeatStart=await expected('start',ta1,a1,{},200);
  assert.equal(repeatStart.train,at);assert.equal(repeatStart.transition,'repetida');assert.equal(repeatStart.position,0);
  assert.ok(readback(nextGeneration(),v0));
  const first=await expected('open',ta1,a1,tr(at,0),200);
  const p0=await expected('skip',ta1,a1,tr(at,0,first.receipt),200);
  assert.equal(p0.position,1);assert.deepEqual(p0.summary,summary(1));
  const v1=await expected('resume',ta2,a2,{},200);
  assert.equal(v1.train,at);assert.equal(v1.status,'ativo');assert.equal(v1.position,1);assert.deepEqual(v1.summary,summary(1));
  const second=await expected('open',ta2,a2,tr(at,1),200);
  assert.equal(second.position,1);assert.ok(second.receipt!==first.receipt);
  // A 1/2 resume response was generated before final mutation, but withheld
  // from the consumer until after the canonical 2/2 readback.
  const gLate=nextGeneration(),late=await req('resume',ta2,a2);assert.equal(late.status,200);
  const gComplete=nextGeneration();
  const discarded=await req('skip',ta1,a1,tr(at,1,second.receipt));assert.equal(discarded.status,200);await discarded.body?.cancel();
  const final=await expected('resume',ta2,a2,{},200);
  assert.equal(final.train,at);assert.equal(final.status,'concluido');assert.equal(final.position,2);assert.equal(final.total,2);
  assert.equal(final.currentReceipt,null);assert.deepEqual(final.summary,summary(2));assert.ok(readback(gComplete,final));
  const lateView=await late.json();assert.equal(lateView.status,'ativo');assert.equal(lateView.position,1);
  assert.equal(readback(gLate,lateView),false);assert.equal(projected.status,'concluido');
  assert.equal(readback(gComplete,lateView),false);assert.equal(projected.position,2); // same generation regression also rejected.
  const bad={...final,summary:{...final.summary,erros:1}};assert.equal(readback(gComplete,bad),false);
  // B still has a genuinely empty ledger; no A's data or guessed "missing" from forbidden requests.
  assert.deepEqual(await expected('resume',tb,b1,{},200),{status:'sem_treino'});
  await expected('open',tb,b1,tr(at,1),404);await expected('resume',tb,a2,{},403);
  await mf.dispose();mf=null;
  const completed=await snapshot();
  const ap=completed.get(ref(a)),bp=completed.get(ref(b));
  assert.equal(ap.data.treino_sessoes.length,1);assert.equal(ap.data.treino_sessoes[0].treino,at);
  assert.equal(ap.data.treino_sessoes[0].estado,'concluido');assert.equal(ap.data.treino_sessoes[0].cursor,2);
  assert.equal(ap.data.treino_etapas.length,2);assert.ok(ap.data.treino_etapas.every(x=>x.terminal==='pulo'));
  assert.equal(ap.data.tentativas.length,2);assert.ok(ap.data.tentativas.every(x=>x.digest===null&&x.resultado===null&&x.evento===null));
  assert.equal(bp.data.treino_sessoes.length,0);
  // Reload and genuine Workerd restart, no local train ID supplied.
  mf=start();
  const resumed=await expected('resume',ta1,a1,{},200);assert.deepEqual(resumed,final);
  assert.deepEqual(await expected('resume',ta2,a2,{},200),final);
  const outputs=await Promise.all([expected('start',ta1,a1,{},200),expected('start',ta2,a2,{},200)]);
  for(const v of outputs){assert.equal(v.train,at);assert.equal(v.status,'concluido');assert.equal(v.transition,'repetida');assert.equal(v.position,2);assert.equal(v.currentReceipt,null);}
  const terminal=await expected('skip',ta2,a2,tr(at,1,second.receipt),200);
  assert.equal(terminal.position,2);assert.equal(terminal.transition,'repetida');assert.deepEqual(terminal.summary,summary(2));
  assert.deepEqual(await expected('resume',ta1,a1,{},200),final);
  assert.deepEqual(await expected('resume',tb,b1,{},200),{status:'sem_treino'});
  await mf.dispose();mf=null;unchanged(completed,await snapshot()); // no changes to any of six tables.
  mf=start();
  await expected('revoke',ta1,a1,{},204);await expected('resume',ta1,a1,{},403);
  assert.deepEqual(await expected('resume',ta2,a2,{},200),final);
  await mf.dispose();mf=null;
  // Deliberately corrupt only the disposable QA copy after dispose by changing
  // fixed operation to an unsupported one; never call a debug/admin route.
  // Canonical session exists but no longer matches known fixed operation; do
  // not offer a new start or infer no session.
  const db=new DatabaseSync(ap.path);try{
   assert.equal(db.prepare('UPDATE treino_sessoes SET operacao=? WHERE treino=?').run('unsupported-fixture-operation',at).changes,1);
  }finally{db.close();}
  const corrupted=await snapshot();
  mf=start();
  await expected('resume',ta2,a2,{},503);
  assert.deepEqual(await expected('resume',tb,b1,{},200),{status:'sem_treino'});
  await mf.dispose();mf=null;unchanged(corrupted,await snapshot());
  assert.equal(egress,0);assert.equal(credentialForward,0);assert.ok(calls>=4);
 }finally{if(mf)await mf.dispose();}
});
