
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
test('local: bootstrap livre de emissão órfã em recuperação, desafio único, cap e continuidade de treino',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'prepara-bootstrap-qa-v2-'));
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
 let mf=start({...bindings,QA_BOOTSTRAP_KEY:''});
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
  else if(['revoke','forget-browser'].includes(kind)&&status===204)assert.equal(h,cookieName+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict');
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
 try{
  await expected('challenge',ta1,null,bootHeaders(d1),503);
  await mf.dispose();mf=start();
  await expected('challenge',null,null,bootHeaders(d1),403);
  await expected('challenge',tc,null,bootHeaders(d1),403);
  await expected('admit',ta1,null,{},403); 
  await expected('challenge',ta1,null,{'X-Prepara-Bootstrap-Id':d1.id,'X-Prepara-Bootstrap-Key':'garbage'},403);
  await expected('resume',ta1,null,{},403);
  const c1=await challenge(ta1,d1);
  const sig1=proofHeaders(d1,c1);
  await expected('admit',ta1,null,proofHeaders(d1,c1,d2),403);
  await expected('admit',tb,null,sig1,403);
  // Response was sent by server but discarded by the client. The tester
  // keeps only a digest and original expiry upper bound for verification.
  const first=await req('admit',ta1,null,sig1);assert.equal(first.status,204);
  const firstHeader=first.headers.get('Set-Cookie');assert.ok(firstHeader);
  const firstDigest=digestCookie(firstHeader.split(';')[0]);const firstAge=Number(firstHeader.match(/Max-Age=(\d+);/)[1]);
  await first.body?.cancel();
  await expected('admit',ta1,null,sig1,403); // exact replay denied after commit
  await mf.dispose();mf=start();
  const recovered=await enroll(ta2,d1);assert.ok(digestCookie(recovered.cookie)===firstDigest);
  assert.ok(recovered.maxAge<=firstAge);
  const a1=recovered.cookie;
  // Rotating pending challenge invalidates previous proof; new valid proof
  // recovers the same grant, independent of the verified Access token nonce.
  const stale=await challenge(ta1,d1);
  const latest=await challenge(ta2,d1);
  await expected('admit',ta1,null,proofHeaders(d1,stale),403);
  const [one,two]=await Promise.all([req('admit',ta1,null,proofHeaders(d1,latest)),req('admit',ta2,null,proofHeaders(d1,latest))]);
  assert.deepEqual([one.status,two.status].sort(),[204,403]);
  for(const r of [one,two]){
   if(r.status===204)assert.ok(digestCookie(r.headers.get('Set-Cookie').split(';')[0])===firstDigest);
   else assert.equal(r.headers.get('Set-Cookie'),null);
   await r.arrayBuffer();
  }
  const a2=(await enroll(ta2,d2)).cookie;
  assert.ok(a1!==a2);
  await expected('challenge',ta2,a2,bootHeaders(d1),403); // no implicit replacement via different device
  await expected('challenge',ta1,a1,bootHeaders(d2),403);
  await expected('challenge',ta1,null,{'X-Prepara-Bootstrap-Id':d1.id,'X-Prepara-Bootstrap-Key':d1.pk,'X-Prepara-Proof':'unexpected'},403);
  const b1=(await enroll(tb,dB)).cookie;
  // Even identical device ID + public key material in both subjects yields
  // different grants; a valid signature for A's challenge cannot be replayed in B.
  const bSame=(await enroll(tb,d1)).cookie;
  assert.ok(bSame!==a1&&bSame!==b1);
  // Explicit browser-local cleanup cannot read/confirm/mutate the other owner.
  await expected('challenge',tb,a1,bootHeaders(dB),403);
  await expected('revoke',tb,a1,{},403);
  for(const prior of [null,a1,b1,cookieName+'=invalid',a1+'; '+b1])
   await expected('forget-browser',tb,prior,{},204);
  await expected('forget-browser',null,a1,{},403);
  await expected('forget-browser',tb,a1,{Origin:'https://else.invalid'},403);
  await expected('forget-browser',tb,a1,bootHeaders(dB),404);
  await expected('forget-browser',tb,a1,{'X-Prepara-Train':'invalid'},404);
  assert.equal((await enroll(tb,dB)).cookie,b1);
  await expected('start',tb,a1,{},403);await expected('start',ta1,bSame,{},403);
  const at=(await expected('start',ta1,a1,{},200)).train;
  assert.equal((await expected('resume',ta2,a2,{},200)).train,at);
  const bt=(await expected('start',tb,b1,{},200)).train;assert.notEqual(bt,at);
  await expected('open',tb,bSame,tr(at,0),404);
  const lost=await req('open',ta1,a1,tr(at,0));assert.equal(lost.status,200);await lost.body?.cancel();
  const resumed=await expected('resume',ta2,a2,{},200);
  const repeated=await expected('open',ta2,a2,tr(at,0),200);
  assert.equal(repeated.transition,'repetida');assert.equal(repeated.receipt,resumed.currentReceipt);
  // Discard initial successful revoke response; old cookie still sent by client.
  const lostRevoke=await req('revoke',ta1,a1,{});
  assert.equal(lostRevoke.status,204);
  assert.equal(lostRevoke.headers.get('Set-Cookie'),cookieName+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict');
  await lostRevoke.body?.cancel();
  await expected('revoke',ta1,a1,{},204);
  await expected('revoke',ta2,a1,{},204);
  await expected('revoke',tb,a1,{},403);
  await expected('revoke',ta1,null,{},403);
  await expected('resume',ta1,a1,{},403);
  // Revoked bootstrap ID cannot be recovered, even with its original key.
  await expected('challenge',ta1,null,bootHeaders(d1),403);
  await expected('admit',ta2,null,sig1,403);
  const skipped=await expected('skip',ta2,a2,tr(at,0,repeated.receipt),200);
  assert.equal(skipped.position,1);assert.equal(skipped.summary.puladas,1);assert.equal(skipped.summary.erros,0);
  assert.equal((await expected('resume',tb,b1,{},200)).position,0);
  // Six new grants after A1/A2 plus all A1 retries. Revocation does not
  // recycle the first slot. Ninth issuance must fail, active recovery still works.
  for(let i=0;i<5;i++)await enroll(ta1,device());
  const lastA=device(),lastB=device();
  const lastCa=await challenge(ta1,lastA),lastCb=await challenge(ta1,lastB);
  const lastResults=await Promise.all([req('admit',ta1,null,proofHeaders(lastA,lastCa)),req('admit',ta1,null,proofHeaders(lastB,lastCb))]);
  assert.deepEqual(lastResults.map(x=>x.status).sort(),[204,403]);
  for(const r of lastResults){assert.equal(Boolean(r.headers.get('Set-Cookie')),r.status===204);await r.arrayBuffer();}
  await expected('challenge',ta1,null,bootHeaders(device()),403);
  const r2=await enroll(ta2,d2);assert.ok(r2.cookie===a2);
  // Independent pending-challenge cap in B; no grant creation.
  const pendingDevice=device(),pendingChallenge=await challenge(tb,pendingDevice);
  for(let i=0;i<11;i++)await challenge(tb,device());
  await expected('challenge',tb,null,bootHeaders(device()),403);
  const rb=await enroll(tb,dB);assert.ok(rb.cookie===b1);
  await mf.dispose();mf=start({...bindings,QA_BOOTSTRAP_KEY:randomBytes(32).toString('hex')});
  await expected('resume',ta2,a2,{},503);await expected('challenge',ta2,null,bootHeaders(d2),503);
  await mf.dispose();mf=start();
  assert.equal((await expected('resume',ta2,a2,{},200)).position,1);
  await expected('resume',ta1,a1,{},403);
  await expected('revoke',ta1,a1,{},204); // known revoked grant, even after physical restart.
  await expected('revoke',tb,a1,{},403);
  // Raw storage only verified on synthetic test files after dispose.
  await mf.dispose();mf=null;
  const refs=s=>'qa1-'+createHmac('sha256',Buffer.from(bindings.PARTITION_KEY,'hex'))
   .update(JSON.stringify(['prepara:cloudflare-access:qa:v1',issuer,s])).digest('hex');
  const files=new Map();
  for(const e of (await readdir(join(dir,'do'),{recursive:true})).filter(x=>/[a-f0-9]{64}\.sqlite$/.test(x))){
   const path=join(dir,'do',e),db=new DatabaseSync(path);
   try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='prepara_qa_authority'").get())continue;
    const x=db.prepare('SELECT mode,owner,key_tag FROM prepara_qa_authority').get();assert.equal(x.mode,'prepara-qa-account-ledger-v2');
    files.set(x.owner,path);
   }finally{db.close();}
  }
  assert.equal(files.size,2);const ap=files.get(refs(a)),bp=files.get(refs(b));assert.ok(ap&&bp&&ap!==bp);
  const adb=new DatabaseSync(ap);
  try{
   const gs=adb.prepare('SELECT hash,expires,revoked FROM prepara_qa_grant').all();
   const map=new Map(gs.map(x=>[x.hash,x]));assert.equal(gs.length,8);assert.equal(map.get(firstDigest).revoked,1);
   assert.equal(map.get(digestCookie(a2)).revoked,0);
   const bs=adb.prepare('SELECT ticket,grant_hash,challenge_hash,expires,used FROM prepara_qa_bootstrap').all();
   assert.equal(bs.length,9);assert.equal(bs.filter(x=>x.used===1&&map.has(x.grant_hash)).length,8);
   assert.equal(bs.filter(x=>x.used===0&&!map.has(x.grant_hash)).length,1);
   assert.ok(gs.every(x=>x.hash!==rawCookie(a1)&&x.hash!==rawCookie(a2)));
   assert.equal(adb.prepare('SELECT COUNT(*) AS n FROM treino_etapas WHERE terminal=\'pulo\'').get().n,1);
   assert.equal(adb.prepare('SELECT COUNT(*) AS n FROM tentativas WHERE digest IS NOT NULL OR resultado IS NOT NULL OR evento IS NOT NULL').get().n,0);
  }finally{adb.close();}
  const bdb=new DatabaseSync(bp);try{
   assert.equal(bdb.prepare('SELECT COUNT(*) AS n FROM prepara_qa_grant').get().n,2);
   assert.equal(bdb.prepare('SELECT COUNT(*) AS n FROM prepara_qa_bootstrap').get().n,14);
   // Synthetic expired pending challenge: purge allowed, no issued grant touched.
   assert.equal(bdb.prepare('UPDATE prepara_qa_bootstrap SET expires=1 WHERE used=0').run().changes,12);
  }finally{bdb.close();}
  mf=start();
  await expected('admit',tb,null,proofHeaders(pendingDevice,pendingChallenge),403);
  const fresh=await enroll(tb,device());assert.ok(fresh.cookie!==b1);
  assert.equal((await expected('resume',tb,b1,{},200)).position,0);
  assert.equal((await expected('resume',ta2,a2,{},200)).position,1);
  assert.equal(egress,0);assert.equal(credentialForward,0);assert.ok(calls>=3);
 }finally{if(mf)await mf.dispose();}
});
