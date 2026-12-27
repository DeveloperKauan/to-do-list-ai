
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,generateKeyPairSync,createHash,createHmac,sign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm,readdir,readFile} from 'node:fs/promises';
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
test('local: leitura corrente fenced e saída vinculada, sem mutação de outros titulares',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'prepara-current-qa-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const out=await build({entryPoints:[fileURLToPath(new URL('../worker/index.mjs',import.meta.url))],bundle:true,format:'esm',platform:'browser',write:false,external:['cloudflare:workers']});
 const script=out.outputFiles[0].text;assert.doesNotMatch(script,/from\s+['"]node:/);
 const ta1=await token(a,{identity_nonce:'a1'}),ta2=await token(a,{identity_nonce:'a2'}),tb=await token(b),tc=await token(c);
 const d1=device(),d2=device(),dB=device();
 let egress=0,calls=0,credentialForward=0;
 function start(config=bindings,withD1=true,dbName='prepara-qa-progresso'){
  return new Miniflare({...convertV4MiniflareOptions({name:'prepara-qa-bootstrap-local',modules:true,script,compatibilityDate:'2026-12-17',
   host:'127.0.0.1',port:0,cf:false,bindings:config,d1Databases:withD1?{QA_D1:dbName}:{},
   durableObjects:{ACCOUNT_QA_LEDGER_V2:{className:'PreparaQAAccountLedgerV2',useSQLite:true}},
   outboundService:r=>{
    if(r.url!==certs||r.method!=='GET'){egress++;return new Response(null,{status:503});}
    if(r.headers.get('Authorization')||r.headers.get('Cookie')||r.headers.get('Cf-Access-Jwt-Assertion'))credentialForward++;
    calls++;return Response.json({keys:[jwk]});
   }}),telemetry:{enabled:false},resourcePersistencePath:dir});
 }
 let mf=start();
 async function req(kind,tok,cookie=null,extra={},body){
  const headers={Origin:origin,'X-Prepara-Check':'qa-progress-v2',...extra};
  if(tok)headers['Cf-Access-Jwt-Assertion']=tok;if(cookie)headers.Cookie=cookie;
  return mf.dispatchFetch(origin+'/_qa/conta/'+kind,{method:'POST',headers,body});
 }
 async function expected(kind,tok,cookie,extra,status,wantCookie=false,payload){
  const r=await req(kind,tok,cookie,extra,payload);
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
 async function enroll(tok,d,cookie=null){const q=await challenge(tok,d,cookie);d.challenge=q;return expected('admit',tok,cookie,proofHeaders(d,q),204,true);}
 const tr=(train,position,receipt)=>({'X-Prepara-Train':train,'X-Prepara-Position':String(position),...(receipt?{'X-Prepara-Receipt':receipt}:{})});


 // Resolve synthetic DO backing files after dispose, without logging anything.
 const accountRef=s=>'qa1-'+createHmac('sha256',Buffer.from(bindings.PARTITION_KEY,'hex'))
   .update(JSON.stringify(['prepara:cloudflare-access:qa:v1',issuer,s])).digest('hex');
 const absent={status:'sem_concessao_corrente'},valid={status:'admissao_confirmada'};
 const tables=['prepara_qa_authority','prepara_qa_bootstrap','prepara_qa_grant','treino_sessoes','treino_etapas','tentativas'];
 const unknown=cookieName+'='+randomBytes(32).toString('hex');
 async function snapshot(){
  const result=new Map();
  let entries;
  try{entries=await readdir(join(dir,'do'),{recursive:true});}catch(e){if(e.code==='ENOENT')return result;throw e;}
  for(const e of entries.filter(x=>/[a-f0-9]{64}\.sqlite$/.test(x))){
   const path=join(dir,'do',e),db=new DatabaseSync(path,{readOnly:true});
   try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='prepara_qa_authority'").get())continue;
    const owner=db.prepare('SELECT owner FROM prepara_qa_authority').get().owner;
    result.set(owner,{path,data:Object.fromEntries(tables.map(t=>[t,db.prepare('SELECT * FROM '+t+' ORDER BY 1,2').all()]))});
   }finally{db.close();}
  }
  return result;
 }
 function unchanged(before,after){assert.equal(before.size,after.size);for(const [id,v] of before)assert.ok(JSON.stringify(v.data)===JSON.stringify(after.get(id)?.data));}
 async function malformed(raw){await expected('current',ta1,raw,{},403);}
 async function current(tok,grant,wanted){assert.deepEqual(await expected('current',tok,grant,{},200),wanted);}
 try{
  await expected('current',null,null,{},403);await expected('current',tc,null,{},403);
  await expected('current',ta1,null,{Origin:'https://wrong.invalid'},403);
  await expected('current',ta1,null,{'X-Prepara-Check':'wrong'},404);
  await expected('current',ta1,null,bootHeaders(d1),404);
  await expected('current',ta1,null,{'X-Prepara-Receipt':'target'},404);
  for(const [url,method,body,status] of [
   [origin+'/_qa/conta/current?x=1','POST',undefined,404],
   [origin+'/_qa/conta/current','GET',undefined,404],
   [origin+'/_qa/conta/current','POST','unexpected',400],
   [origin+'/_qa/conta/forget-browser','GET',undefined,404],
   [origin+'/_qa/conta/forget-browser','POST','unexpected',400]
  ]){
   const q=await mf.dispatchFetch(url,{method,headers:{Origin:origin,'X-Prepara-Check':'qa-progress-v2','Cf-Access-Jwt-Assertion':ta1},...(body===undefined?{}:{body})});
   assert.equal(q.status,status);assert.equal(q.headers.get('Set-Cookie'),null);assert.equal(await q.text(),'');
  }
  // No grant presented; absence is strictly a statement about this request.
  await current(ta1,null,absent);await current(tb,'other-cookie=value',absent);
  await malformed(cookieName+'=wrong');await malformed(cookieName);await malformed(cookieName+' =broken');
  await malformed(cookieName+'=x,other=1');
  await expected('current',ta1,unknown,{},403); // unknown never means absent
  await mf.dispose();mf=null;assert.equal((await snapshot()).size,0); // no authority initialized
  mf=start({...bindings,QA_BOOTSTRAP_KEY:''});await expected('current',ta1,null,{},503);
  await mf.dispose();mf=start();
  const ga=(await enroll(ta1,d1)).cookie,ga2=(await enroll(ta2,d2)).cookie,gb=(await enroll(tb,dB)).cookie;
  await mf.dispose();mf=null;const initial=await snapshot();assert.equal(initial.size,2);mf=start();
  const read=(tok,c,status=200,headers={})=>expected('progress/resume',tok,c,headers,status);
  const save=(tok,c,data,status=200)=>expected('progress/save',tok,c,
    {'Content-Type':'application/json'},status,false,JSON.stringify(data));
  const complete=(tok,c,data,status=200)=>expected('progress/complete',tok,c,
    {'Content-Type':'application/json'},status,false,JSON.stringify(data));
  const history=(tok,c,status=200)=>expected('progress/history',tok,c,{},status);
  const emptyLog={proveniencia:'convidado_nao_verificado',historico:[]};
  const blank={revisao:0,rascunho:null};
  const rascunho={ref:{id:'qa-item-1',versao:'v1',ocorrencia:'qa-oc-1'},tentativa:1,
    versaoLote:'qa-canonical-v2',perfilAlternativas:'A-E',escolha:'E',dica:true};
  const first={revisao:0,rascunho},saved={revisao:1,rascunho};
  await read(ta1,ga,503); // No schema. Do not silently return a new blank account.
  const db=await mf.getD1Database('QA_D1');
  await db.prepare(await readFile(new URL('../migrations/0001_progresso.sql',import.meta.url),'utf8')).run();
  await history(ta1,ga,503);
  // Preserve a pre-migration bookmark without assuming which device created it.
  const prior={revisao:1,rascunho:{...rascunho,escolha:null}};
  await db.prepare('INSERT INTO prepara_qa_progresso(owner,revision,draft) VALUES(?,1,?)')
    .bind(accountRef(b),JSON.stringify(prior.rascunho)).run();
  const migration=await readFile(new URL('../migrations/0002_historico.sql',import.meta.url),'utf8');
  await db.batch(migration.trim().split(/;\s*\n/).map(q=>db.prepare(q)));
  await mf.dispose();mf=start({...bindings,ACCESS_AUD:''});
  await history(ta1,ga,503);await complete(ta1,ga,saved,503);
  await read(ta1,ga,503);await save(ta1,ga,first,503);
  await mf.dispose();mf=start(bindings,false);
  await read(ta1,ga,503);await save(ta1,ga,first,503);
  await mf.dispose();mf=start();
  await read(null,ga,403,{'Cf-Access-Authenticated-User-Email':'qa@example.invalid'});
  await read(tc,ga,403);await read(ta1,ga,403,{Origin:'https://other.invalid'});
  await read(ta1,null,403);await read(await token(a,{aud:[randomBytes(32).toString('hex')]}),ga,403);
  await read(await token(a,{exp:1}),ga,403);
  const [head,claims,sig]=ta1.split('.');
  await read([head,claims,(sig[0]==='A'?'B':'A')+sig.slice(1)].join('.'),ga,403);
  await save(ta1,ga,{...first,owner:'ignored'},400);
  await save(ta1,ga,{...first,rascunho:{...rascunho,perfilAlternativas:'A-D'}},400);
  await save(ta1,ga,{...first,rascunho:{...rascunho,dominio:true}},400);
  await save(ta1,ga,{text:'x'.repeat(1024)},400);
  assert.deepEqual(await read(ta1,ga),blank);
  assert.deepEqual(await save(ta1,ga,first),saved);
  assert.deepEqual(await save(ta1,ga,first),saved);
  await mf.dispose();mf=start();
  assert.deepEqual(await read(ta2,ga2),saved);
  await read(tb,ga,403);await save(tb,ga,saved,403);
  assert.deepEqual(await read(tb,gb),prior);
  await save(ta2,ga2,{...saved,rascunho:{...rascunho,dica:false}},409);
  const next={...rascunho,escolha:'C'},second={revisao:2,rascunho:next};
  assert.deepEqual(await save(ta2,ga2,{revisao:1,rascunho:next}),second);
  await save(ta1,ga,saved,409);assert.deepEqual(await read(ta1,ga),second);
  await history(null,ga,403);await history(tb,ga,403);await complete(tb,ga,second,403);
  await complete(tb,gb,second,409);await complete(ta1,ga,saved,409);
  await complete(ta2,ga2,{...second,origem:'client'},400);
  await complete(ta2,ga2,{...second,rascunho:{...next,escolha:null}},400);
  await complete(ta2,ga2,{...second,rascunho:{...next,dica:false}},409);
  await complete(ta2,ga2,{...second,rascunho},409);
  assert.deepEqual(await history(ta1,ga),emptyLog);
  const closed={revisao:3,rascunho:null},one={...emptyLog,historico:[{revisao:3,...next}]};
  assert.deepEqual(await complete(ta2,ga2,second),closed);
  await mf.dispose();mf=start();
  assert.deepEqual(await read(ta1,ga),closed);
  assert.deepEqual(await complete(ta1,ga,second),closed);
  assert.deepEqual(await history(ta1,ga),one);assert.deepEqual(await history(ta2,ga2),one);
  assert.deepEqual(await history(tb,gb),emptyLog);
  // The creating grant owns number 1 even after a save and completion from A2.
  await save(ta1,ga,{revisao:3,rascunho:next},409);
  const other={...rascunho,ref:{id:'qa-item-2',versao:'v1',ocorrencia:'qa-oc-2'}};
  await save(ta1,ga,{revisao:3,rascunho:other},409);
  const fresh=await save(ta2,ga2,{revisao:3,rascunho:other});
  await complete(ta1,ga,second,409);assert.deepEqual(await read(ta1,ga),fresh);
  const final={revisao:5,rascunho:null},both={...one,historico:[{revisao:5,...other},...one.historico]};
  assert.deepEqual(await Promise.all([complete(ta1,ga,fresh),complete(ta2,ga2,fresh)]),[final,final]);
  assert.deepEqual(await history(ta2,ga2),both);
  // Reuse the admitting device proof for consent to one exact V3 snapshot.
  function consent(d,input,q=d.challenge){
   const bytes=Buffer.from(JSON.stringify(['prepara-qa-bootstrap:import:v3',d.id,d.pk,input,q]));
   return {...bootHeaders(d),'X-Prepara-Challenge':q,
    'X-Prepara-Proof':sign('sha256',bytes,{key:d.sk,dsaEncoding:'ieee-p1363'}).toString('base64url')};
  }
  const send=(tok,c,p,status=200,h=consent(d1,p))=>expected('progress/import',tok,c,
    {'Content-Type':'application/json',...h},status,false,JSON.stringify(p));
  const old={...next,dica:false},done={...other,tentativa:2},pending={...rascunho,tentativa:3};
  const p={consentimento:true,revisao:5,progresso:{v:3,sequencia:3,rascunhos:[pending],historico:[old,done]}};
  const change=fields=>({...p,progresso:{...p.progresso,...fields}});
  await send(ta1,ga,{...p,consentimento:false},403);
  await send(ta1,ga,{...p,titular:'client'},400);
  await send(ta1,ga,p,403,{});await send(ta1,ga,p,403,proofHeaders(d1,d1.challenge));
  await send(ta1,ga,p,403,consent(d1,p,d2.challenge));
  await send(ta1,ga,change({historico:[]}),403,consent(d1,p));
  await send(ta2,ga2,p,403);await send(tb,gb,p,403);await send(tb,ga,p,403);
  await send(ta1,ga,change({historico:[done,done]}),400);
  await send(ta1,ga,change({historico:[done,rascunho]}),409);
  await send(ta1,ga,{...p,revisao:4},409);
  assert.deepEqual(await history(ta1,ga),both);assert.deepEqual(await read(ta1,ga),final);
  const migrated={revisao:6,rascunho:pending};
  const merged={...both,historico:[{revisao:6,...done},...both.historico]};
  assert.deepEqual(await send(ta1,ga,p),migrated);
  assert.deepEqual(await send(ta1,ga,p),migrated);
  assert.deepEqual(await history(ta2,ga2),merged);assert.deepEqual(await read(ta2,ga2),migrated);
  const another={...done,tentativa:4};
  await send(ta1,ga,{...change({sequencia:4,rascunhos:[another],historico:[]}),revisao:6},409);
  const finished={revisao:7,rascunho:null};
  assert.deepEqual(await complete(ta2,ga2,migrated),finished);
  const log={...merged,historico:[{revisao:7,...pending},...merged.historico]};
  assert.deepEqual(await send(ta1,ga,p),finished);
  assert.deepEqual(await history(ta1,ga),log);assert.deepEqual(await history(tb,gb),emptyLog);
  // First adoption on an empty D1 with the same verified sessions.
  await mf.dispose();mf=start(bindings,true,'prepara-qa-fresh');
  const emptyDb=await mf.getD1Database('QA_D1');
  await emptyDb.prepare(await readFile(new URL('../migrations/0001_progresso.sql',import.meta.url),'utf8')).run();
  await emptyDb.batch(migration.trim().split(/;\s*\n/).map(q=>emptyDb.prepare(q)));
  const pause={...change({historico:[]}),revisao:0};
  assert.deepEqual(await send(ta1,ga,pause),{revisao:1,rascunho:pending});
  const add={...change({rascunhos:[]}),revisao:1};
  const kept={revisao:3,rascunho:pending};
  assert.deepEqual(await send(ta1,ga,add),kept);assert.deepEqual(await read(ta2,ga2),kept);
  assert.deepEqual(await history(ta2,ga2),{...emptyLog,historico:[{revisao:3,...done},{revisao:2,...old}]});
  assert.deepEqual(await history(tb,gb),emptyLog);
  await mf.dispose();mf=start();
  await current(ta1,ga,valid);await current(ta2,ga2,valid);await current(tb,gb,valid);
  await current(ta1,null,absent);await current(tb,null,absent); // NOT global logout: old grants still valid.
  await current(ta1,'other-cookie=1; '+ga,valid);
  await malformed(ga+'; '+ga2);await expected('current',ta1,gb,{},403);await expected('current',tb,ga,{},403);
  await expected('current',ta1,unknown,{},403);
  // Forget is local cleanup ONLY. Deliberate cross-owner cookie presented
  // in B's browser receives same clear header, but no A or B grant mutation.
  for(const c of [null,ga,gb,cookieName+'=x',ga+'; '+gb,cookieName+'=x,other=1'])await expected('forget-browser',tb,c,{},204);
  await expected('forget-browser',null,ga,{},403);
  await expected('forget-browser',tb,ga,{Origin:'https://wrong.invalid'},403);
  await expected('forget-browser',tb,ga,bootHeaders(dB),404);
  await current(ta1,ga,valid);await current(tb,gb,valid);
  await expected('revoke',tb,ga,{},403);await expected('revoke',ta1,unknown,{},403);
  await mf.dispose();mf=null;unchanged(initial,await snapshot());mf=start();
  // Admission readback does not depend on existence nor integrity of training.
  const at=(await expected('start',ta1,ga,{},200)).train;
  const r=(await expected('open',ta1,ga,tr(at,0),200)).receipt;
  await current(ta1,ga,valid);await mf.dispose();mf=null;
  const state=await snapshot();const A=state.get(accountRef(a)),B=state.get(accountRef(b));assert.ok(A&&B);
  const edit=(path,fn)=>{const db=new DatabaseSync(path);try{fn(db);}finally{db.close();}};
  edit(A.path,db=>assert.equal(db.prepare('UPDATE tentativas SET evento=? WHERE recibo=?').run('{}',r).changes,1));
  const corrupted=await snapshot();mf=start();await current(ta1,ga,valid);await current(ta2,ga2,valid);
  await expected('resume',ta1,ga,{},503);await current(tb,gb,valid);
  await mf.dispose();mf=null;unchanged(corrupted,await snapshot());mf=start();
  // The first revoke committed; client retains the original cookie because the
  // response was deliberately discarded. Retry only proves same owner+grant.
  const lost=await req('revoke',ta1,ga);assert.equal(lost.status,204);await lost.body?.cancel();
  await read(ta1,ga,403);await save(ta1,ga,second,403);await send(ta1,ga,p,403);
  await history(ta1,ga,403);await complete(ta1,ga,fresh,403);
  assert.deepEqual(await history(ta2,ga2),log);assert.deepEqual(await history(tb,gb),emptyLog);
  assert.deepEqual(await read(ta2,ga2),finished);assert.deepEqual(await read(tb,gb),prior);
  const own=await save(tb,gb,{revisao:1,rascunho});
  assert.deepEqual(await complete(tb,gb,own),closed);
  await save(tb,gb,{revisao:3,rascunho},409);
  assert.deepEqual(await history(tb,gb),{...emptyLog,historico:[{revisao:3,...rascunho}]});
  assert.deepEqual(await history(ta2,ga2),log);
  await expected('revoke',ta1,ga,{},204);await expected('revoke',ta2,ga,{},204);
  await expected('revoke',tb,ga,{},403);await expected('current',ta1,ga,{},403);
  await current(ta1,null,absent);await current(ta2,ga2,valid);await current(tb,gb,valid);
  await mf.dispose();mf=null;
  const after=await snapshot();
  assert.equal(after.get(accountRef(a)).data.prepara_qa_grant.find(x=>x.hash===digestCookie(ga)).revoked,1);
  assert.equal(after.get(accountRef(a)).data.prepara_qa_grant.find(x=>x.hash===digestCookie(ga2)).revoked,0);
  assert.ok(JSON.stringify(after.get(accountRef(b)).data)===JSON.stringify(initial.get(accountRef(b)).data));
  // Both an expired revoked and expired unrevoked grant are injected on test
  // storage. Acknowledgement of an old revoke does not reassign anything.
  edit(A.path,db=>assert.equal(db.prepare('UPDATE prepara_qa_grant SET expires=1 WHERE hash=?').run(digestCookie(ga)).changes,1));
  edit(B.path,db=>assert.equal(db.prepare('UPDATE prepara_qa_grant SET expires=1 WHERE hash=?').run(digestCookie(gb)).changes,1));
  const before=await snapshot();mf=start();await read(tb,gb,403);
  await expected('revoke',ta1,ga,{},204);await expected('current',ta1,ga,{},403);
  await expected('revoke',tb,gb,{},403);await expected('current',tb,gb,{},403);
  await expected('forget-browser',tb,gb,{},204);
  await current(tb,null,absent);await current(ta2,ga2,valid);
  await mf.dispose();mf=null;unchanged(before,await snapshot());
  assert.equal(egress,0);assert.equal(credentialForward,0);assert.ok(calls>=4);
 }finally{if(mf)await mf.dispose();}
});
