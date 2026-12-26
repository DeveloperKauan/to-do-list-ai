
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
test('local: guarda de integridade completa em leitura e escrita sob corrupção de ledger',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'prepara-integridade-qa-'));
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

 const ref=s=>'qa1-'+createHmac('sha256',Buffer.from(bindings.PARTITION_KEY,'hex'))
    .update(JSON.stringify(['prepara:cloudflare-access:qa:v1',issuer,s])).digest('hex');
 const tables=['prepara_qa_authority','prepara_qa_bootstrap','prepara_qa_grant','treino_sessoes','treino_etapas','tentativas'];
 async function snapshot(){
  const rows=new Map();
  for(const e of (await readdir(join(dir,'do'),{recursive:true})).filter(x=>/[a-f0-9]{64}\.sqlite$/.test(x))){
   const path=join(dir,'do',e),db=new DatabaseSync(path,{readOnly:true});
   try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='prepara_qa_authority'").get())continue;
    const owner=db.prepare('SELECT owner FROM prepara_qa_authority').get().owner;
    rows.set(owner,{path,data:Object.fromEntries(tables.map(t=>[t,db.prepare('SELECT * FROM '+t+' ORDER BY 1,2').all()]))});
   }finally{db.close();}
  }
  return rows;
 }
 function unchanged(before,after){
  assert.equal(before.size,after.size);
  for(const [id,v] of before)assert.ok(JSON.stringify(v.data)===JSON.stringify(after.get(id)?.data));
 }
 function edit(file,edit){
  const db=new DatabaseSync(file);
  try{db.exec('BEGIN');edit(db);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}finally{db.close();}
 }
 // Undo test corruption in scratch ONLY; no deployment/repair functionality.
 function reset(v){edit(v.path,db=>{
  for(const t of ['tentativas','treino_etapas','treino_sessoes'])db.exec('DELETE FROM '+t);
  for(const t of ['treino_sessoes','treino_etapas','tentativas'])for(const row of v.data[t]){
   const k=Object.keys(row);db.prepare('INSERT INTO '+t+'('+k.join(',')+') VALUES ('+k.map(()=>'?').join(',')+')').run(...k.map(x=>row[x]));
  }
 });}
 try{
  const a1=(await enroll(ta1,d1)).cookie,a2=(await enroll(ta2,d2)).cookie,b1=(await enroll(tb,dB)).cookie;
  const at=(await expected('start',ta1,a1,{},200)).train;
  const aReceipt1=(await expected('open',ta1,a1,tr(at,0),200)).receipt;
  await expected('skip',ta1,a1,tr(at,0,aReceipt1),200);
  const aReceipt2=(await expected('open',ta2,a2,tr(at,1),200)).receipt;
  await expected('skip',ta2,a2,tr(at,1,aReceipt2),200);
  assert.equal((await expected('resume',ta1,a1,{},200)).status,'concluido');
  const bt=(await expected('start',tb,b1,{},200)).train;
  const bReceipt=(await expected('open',tb,b1,tr(bt,0),200)).receipt;
  await mf.dispose();mf=null;const healthy=await snapshot();
  const A=healthy.get(ref(a)),B=healthy.get(ref(b));
  const aAttempt=A.data.tentativas.find(t=>t.recibo===aReceipt1);
  const aTrain=A.data.treino_sessoes[0];
  const updateAttempt=(col,value)=>db=>{assert.equal(db.prepare('UPDATE tentativas SET '+col+'=? WHERE recibo=?').run(value,aReceipt1).changes,1);};
  const updateTrain=(col,value)=>db=>{assert.equal(db.prepare('UPDATE treino_sessoes SET '+col+'=? WHERE treino=?').run(value,at).changes,1);};
  const updateStage=(col,value)=>db=>{assert.equal(db.prepare('UPDATE treino_etapas SET '+col+'=? WHERE recibo=?').run(value,aReceipt1).changes,1);};
  const cases=[
   ['pulo-evento',updateAttempt('evento','{}')],
   ['pulo-resultado',updateAttempt('resultado','{}')],
   ['pulo-respondida',updateAttempt('respondida',1)],
   ['pulo-digest',updateAttempt('digest','invalid-fixture')],
   ['owner-tentativa',updateAttempt('dono',ref(b))],
   ['item-versao',updateAttempt('versao','invalid-fixture')],
   ['item-ocorrencia',updateAttempt('ocorrencia','invalid-fixture')],
   ['lote-coerente-mas-invalido',db=>{db.prepare('UPDATE treino_sessoes SET lote=?').run('different-fixture');db.prepare('UPDATE tentativas SET lote=?').run('different-fixture');}],
   ['operacao-abertura-coerente-mas-invalida',db=>{updateAttempt('operacao','unexpected-open')(db);updateStage('operacao_abertura','unexpected-open')(db);}],
   ['operacao-terminal',updateStage('operacao_terminal','wrong-terminal')],
   ['hora-terminal',updateStage('terminou',0)],
   ['motivo-sem-rota-QA',updateStage('motivo_pulo','nao-estudei-conteudo')],
   ['plano-forjado',updateTrain('plano',JSON.stringify({...JSON.parse(aTrain.plano),segundos:999}))],
   ['ordem-forjada',db=>{const ord=JSON.parse(aTrain.ordem);ord[1].segundos++;updateTrain('ordem',JSON.stringify(ord))(db);}],
   ['owner-sessao',updateTrain('dono',ref(b))],
   ['operacao-inicio',updateTrain('operacao','unsupported-operation')],
   ['tentativa-orfã',db=>{const row={...aAttempt,recibo:randomUUID(),operacao:'orphan-fixture'};const k=Object.keys(row);db.prepare('INSERT INTO tentativas('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')').run(...k.map(x=>row[x]));}],
   ['sessao-extra',db=>{const row={...aTrain,treino:randomUUID(),operacao:'different-fixture'};const k=Object.keys(row);db.prepare('INSERT INTO treino_sessoes('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')').run(...k.map(x=>row[x]));}],
   ['tentativa-ausente',db=>assert.equal(db.prepare('DELETE FROM tentativas WHERE recibo=?').run(aReceipt1).changes,1)],
   ['sessao-ausente-com-orfãos',db=>assert.equal(db.prepare('DELETE FROM treino_sessoes WHERE treino=?').run(at).changes,1)]
  ];
  for(const [name,tamper] of cases){
   edit(A.path,tamper);
   const corrupted=await snapshot();
   mf=start();
   await expected('resume',ta1,a1,{},503);
   await expected('start',ta2,a2,{},503);
   await expected('open',ta2,a2,tr(at,0),503);
   await expected('skip',ta2,a2,tr(at,0,aReceipt1),503);
   assert.equal((await expected('resume',tb,b1,{},200)).train,bt);
   await mf.dispose();mf=null;unchanged(corrupted,await snapshot());
   reset(A);
   unchanged(healthy,await snapshot());
  }
  // A currently open stage is not allowed to carry any of the four fields
  // either. B now contains an open training activity; A stays healthy.
  for(const [column,value] of [['digest','x'],['resultado','{}'],['evento','{}'],['respondida',1]]){
   edit(B.path,db=>assert.equal(db.prepare('UPDATE tentativas SET '+column+'=? WHERE recibo=?').run(value,bReceipt).changes,1));
   const corrupted=await snapshot();mf=start();
   await expected('resume',tb,b1,{},503);
   await expected('start',tb,b1,{},503);
   await expected('open',tb,b1,tr(bt,0),503);
   await expected('skip',tb,b1,tr(bt,0,bReceipt),503);
   assert.equal((await expected('resume',ta2,a2,{},200)).position,2);
   await mf.dispose();mf=null;unchanged(corrupted,await snapshot());reset(B);unchanged(healthy,await snapshot());
  }
  // Corruption does not disable device security action: revoke does not run
  // the training writer and must still work on its own grant.
  edit(A.path,updateAttempt('evento','{}'));mf=start();
  await expected('revoke',ta1,a1,{},204);
  await expected('resume',ta1,a1,{},403);
  await expected('resume',ta2,a2,{},503);
  assert.equal((await expected('resume',tb,b1,{},200)).position,0);
  assert.equal(egress,0);assert.equal(credentialForward,0);assert.ok(calls>=20);
 }finally{if(mf)await mf.dispose();}
});
