
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID, randomBytes, generateKeyPairSync, createHmac, createHash} from 'node:crypto';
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
const bindings={ACCOUNT_ENV:'prepara-qa-privada-v1',QA_ORIGIN:origin,ACCESS_TEAM:team,ACCESS_AUD:aud,PARTITION_KEY:randomBytes(32).toString('hex'),QA_SUBJECTS:a+','+b};
const pair=generateKeyPairSync('rsa',{modulusLength:2048});
const alt=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...pair.publicKey.export({format:'jwk'}),kid,alg:'RS256',use:'sig'};
const cookieName='__Host-prepara-qa-grant';
async function token(sub,key=pair.privateKey,other={}){
 const time=Math.floor(Date.now()/1000);
 return new SignJWT({iss:issuer,aud:[aud],sub,type:'app',iat:time,nbf:time,exp:time+1800,email:'identical@example.invalid',...other})
  .setProtectedHeader({alg:'RS256',typ:'JWT',kid}).sign(key);
}
test('identidade remota, concessão em cookie, SQLite DO por titular, replay/revogação/restart',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'prepara-progress-qa-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const bundle=await build({entryPoints:[fileURLToPath(new URL('../worker/index.mjs',import.meta.url))],bundle:true,format:'esm',platform:'browser',write:false,external:['cloudflare:workers']});
 assert.equal(bundle.outputFiles.length,1);
 const script=bundle.outputFiles[0].text;assert.doesNotMatch(script,/from\s+['"]node:/);
 const ta1=await token(a,pair.privateKey,{identity_nonce:'session1'}),ta2=await token(a,pair.privateKey,{identity_nonce:'session2'}),tb=await token(b);
 const wrong=await token(a,alt.privateKey),other=await token(c),wrongAud=await token(a,pair.privateKey,{aud:['invalid']});
 let calls=0,egress=0,creds=0;
 function start(config=bindings){
  return new Miniflare({...convertV4MiniflareOptions({name:'prepara-qa-account-ledger-local',modules:true,script,
   compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,bindings:config,
   durableObjects:{ACCOUNT_QA_LEDGER:{className:'PreparaQAAccountLedger',useSQLite:true}},
   outboundService:r=>{if(r.url!==certs||r.method!=='GET'){egress++;return new Response(null,{status:503});}
    if(r.headers.get('cookie')||r.headers.get('Cf-Access-Jwt-Assertion')||r.headers.get('Authorization'))creds++;
    calls++;return Response.json({keys:[jwk]});}}),resourcePersistencePath:dir,telemetry:{enabled:false}});
 }
 let mf=start({});
 async function request(kind,token,grant=null,opts={}){
  const headers={Origin:origin,'X-Prepara-Check':'qa-progress-v1',...opts.headers};
  if(token!==null)headers['Cf-Access-Jwt-Assertion']=token;
  if(grant!==null)headers.Cookie=grant;
  if(opts.train)headers['X-Prepara-Train']=opts.train;
  if(opts.position!==undefined)headers['X-Prepara-Position']=String(opts.position);
  if(opts.receipt)headers['X-Prepara-Receipt']=opts.receipt;
  return mf.dispatchFetch(opts.url??origin+'/_qa/conta/'+kind,{method:opts.method??'POST',headers,...(opts.body?{body:opts.body}:{})});
 }
 async function check(kind,tok,grant,status,opts={},issued=false){
  const r=await request(kind,tok,grant,opts);
  assert.equal(r.status,status,kind);assert.equal(r.headers.get('cache-control'),'private, no-store');
  const set=r.headers.get('set-cookie');
  if(issued){assert.match(set,/^__Host-prepara-qa-grant=[a-f0-9]{64}; Path=\/; Max-Age=900; Secure; HttpOnly; SameSite=Strict$/);}
  else if(kind==='revoke'&&status===204){assert.equal(set,cookieName+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict');}
  else assert.equal(set,null);
  const body=await r.text();
  if(status!==200){assert.equal(body,'');return issued?set.split(';')[0]:null;}
  assert.doesNotMatch(body,/qa1-[a-f0-9]{64}|identical@example\.invalid|concessao|owner|token/);
  const parsed=JSON.parse(body);
  assert.deepEqual(Object.keys(parsed).sort(),(Object.hasOwn(parsed,'transition')?['currentReceipt','position','receipt','status','summary','total','train','transition']:['currentReceipt','position','status','summary','total','train']).sort());
  return parsed;
 }
 try{
  await check('admit',ta1,null,503);assert.equal(calls,0);await mf.dispose();mf=start();
  await check('admit',null,null,403);
  await check('admit',ta1,null,403,{headers:{Origin:'https://else.invalid'}});
  await check('admit',ta1,null,404,{url:origin+'/_qa/conta/admit?x=1'});
  await check('admit',ta1,null,404,{method:'GET'});
  await check('admit',ta1,null,404,{url:origin+'/'});
  assert.equal(calls,0);
  for(const invalid of [wrong,other,wrongAud])await check('admit',invalid,null,403);
  await check('admit',ta1,null,400,{body:'{"dono":"intruso"}'});
  await check('start',ta1,null,403); // verified identity not enough.
  const a1=await check('admit',ta1,null,204,{},true);
  const a2=await check('admit',ta2,null,204,{},true);
  const b1=await check('admit',tb,null,204,{},true);
  assert.equal(new Set([a1,a2,b1]).size,3);
  await check('admit',ta1,a1,204); // retry with existing valid cookie does not issue another.
  await check('admit',ta1,cookieName+'=abc',403);
  await check('resume',ta1,a1+'; '+a2,403);
  await check('start',tb,a1,403);
  await check('start',ta2,b1,403);
  await check('start',null,a1,403);
  assert.equal(await check('resume',tb,b1,404),null);
  const ax=await check('start',ta1,a1,200,{headers:{'X-Prepara-Owner':'not-trusted'}});
  assert.equal(ax.position,0);assert.deepEqual(ax.summary,{respondidas:0,puladas:0,acertos:0,erros:0,semCorrecao:0});
  const at=ax.train;assert.equal((await check('resume',ta2,a2,200)).train,at);
  const bx=await check('start',tb,b1,200);const bt=bx.train;assert.notEqual(at,bt);
  await check('open',tb,b1,404,{train:at,position:0});await check('open',ta1,a1,404,{train:bt,position:0});
  // The first response is lost after commit. Different session observes the same receipt.
  const lost=await request('open',ta1,a1,{train:at,position:0});assert.equal(lost.status,200);await lost.body.cancel();
  const resumed=await check('resume',ta2,a2,200);assert.ok(resumed.currentReceipt);
  const replay=await check('open',ta2,a2,200,{train:at,position:0});assert.equal(replay.receipt,resumed.currentReceipt);assert.equal(replay.transition,'repetida');
  // Browser cannot forge grant or receipt from another account.
  await check('skip',tb,b1,404,{train:at,position:0,receipt:replay.receipt});
  await check('skip',ta1,a1,200,{train:at,position:0,receipt:randomUUID()}); // canonical conflict, no mutation.
  assert.equal((await check('resume',ta2,a2,200)).position,0);
  await check('revoke',tb,a1,403);
  await check('revoke',ta1,a1,204);
  await check('resume',ta1,a1,403);await check('open',ta1,a1,403,{train:at,position:0});await check('admit',ta1,a1,403);
  const p=await check('skip',ta2,a2,200,{train:at,position:0,receipt:replay.receipt});
  assert.equal(p.position,1);assert.equal(p.summary.puladas,1);assert.equal(p.summary.erros,0);
  const q=await check('skip',ta2,a2,200,{train:at,position:0,receipt:replay.receipt});
  assert.equal(q.position,1);assert.equal(q.summary.puladas,1);assert.equal(q.transition,'repetida');
  assert.equal((await check('resume',tb,b1,200)).position,0);
  // Explicit direct HTTP access to the DO is always denied.
  const ns=await mf.getDurableObjectNamespace('ACCOUNT_QA_LEDGER');
  const stub=ns.get(ns.idFromName('unlinked-qa'));
  const direct=await stub.fetch(origin+'/_qa/conta/resume',{method:'POST'});assert.equal(direct.status,404);await direct.arrayBuffer();
  // Persistent restart on disk, not a process-local Map; do not rotate the HMAC key.
  await mf.dispose();mf=start();
  await check('resume',ta1,a1,403);const ar=await check('resume',ta2,a2,200),br=await check('resume',tb,b1,200);
  assert.equal(ar.train,at);assert.equal(ar.position,1);assert.equal(ar.summary.puladas,1);assert.equal(br.train,bt);assert.equal(br.position,0);

  // Local synthetic storage inspection and deliberate corruption in the harness only.
  // No database edits are exposed by the Worker. Dispose before touching the test files.
  await mf.dispose();mf=null;
  const entries=await readdir(join(dir,'do'),{recursive:true});
  const ownerRef=s=>'qa1-'+createHmac('sha256',Buffer.from(bindings.PARTITION_KEY,'hex'))
     .update(JSON.stringify(['prepara:cloudflare-access:qa:v1',issuer,s])).digest('hex');
  const digestCookie=v=>createHash('sha256').update(v.slice(cookieName.length+1)).digest('hex');
  const files=new Map();
  for(const e of entries.filter(x=>/[a-f0-9]{64}\.sqlite$/.test(x))){
   const path=join(dir,'do',e);
   const db=new DatabaseSync(path);
   try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='prepara_qa_authority'").get())continue;
    const [row]=db.prepare('SELECT mode,owner FROM prepara_qa_authority').all();assert.ok(row?.mode==='prepara-qa-account-ledger-v1');
    files.set(row.owner,path);
   }finally{db.close();}
  }
  assert.equal(files.size,2);const ap=files.get(ownerRef(a)),bp=files.get(ownerRef(b));assert.ok(ap&&bp&&ap!==bp);
  const adb=new DatabaseSync(ap);try{
   const grants=adb.prepare('SELECT hash,revoked FROM prepara_qa_grant').all();
   const observed=new Map(grants.map(x=>[x.hash,x.revoked]));
   assert.equal(grants.length,2);assert.equal(observed.get(digestCookie(a1)),1);assert.equal(observed.get(digestCookie(a2)),0);
   assert.deepEqual(adb.prepare("SELECT COUNT(*) AS n FROM treino_etapas WHERE terminal='pulo'").get().n,1);
   assert.equal(adb.prepare('SELECT COUNT(*) AS n FROM tentativas WHERE digest IS NOT NULL OR resultado IS NOT NULL OR evento IS NOT NULL').get().n,0);
   adb.exec('CREATE TABLE fixture_corruption(x INTEGER) STRICT');
  }finally{adb.close();}
  const bdb=new DatabaseSync(bp);try{
   assert.equal(bdb.prepare('SELECT hash FROM prepara_qa_grant').get().hash,digestCookie(b1));
   assert.equal(bdb.prepare('UPDATE prepara_qa_grant SET expires=1 WHERE hash=?').run(digestCookie(b1)).changes,1);
  }finally{bdb.close();}
  mf=start();await check('resume',ta2,a2,503);await check('open',ta2,a2,503,{train:at,position:1});
  await check('resume',tb,b1,403);await check('open',tb,b1,403,{train:bt,position:0});
  await mf.dispose();mf=null;
  const after=new DatabaseSync(ap);try{
   assert.ok(after.prepare("SELECT 1 FROM sqlite_master WHERE name='fixture_corruption'").get());
   assert.equal(after.prepare('SELECT cursor FROM treino_sessoes').get().cursor,1);
  }finally{after.close();}
  const afterB=new DatabaseSync(bp);try{
   assert.equal(afterB.prepare('SELECT cursor FROM treino_sessoes').get().cursor,0);
   assert.equal(afterB.prepare('SELECT expires FROM prepara_qa_grant').get().expires,1);
  }finally{afterB.close();}
  assert.ok(calls>=2);assert.equal(egress,0);assert.equal(creds,0);
 }finally{if(mf)await mf.dispose();}
});
