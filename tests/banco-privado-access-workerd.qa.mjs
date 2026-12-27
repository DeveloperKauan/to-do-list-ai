// Test-only Worker Access + grant + D1 real local. Nenhuma credencial/conta real.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomBytes,generateKeyPairSync,createHash,sign} from 'node:crypto';
import {fixture,png} from './banco-privado-imagens-fixture.mjs';

const worker=fileURLToPath(new URL('../pesquisa/cloudflare-conta-admissao-saida-qa-v2-3/worker/index.mjs',import.meta.url));
const origin='https://prepara-qa.invalid',team='prepara-synthetic-example',issuer='https://'+team+'.cloudflareaccess.com';
const certs=issuer+'/cdn-cgi/access/certs',route='/_qa/conta/banco';
const tipo='RESPOSTA_MODELO_AUTORAL_GO',src='a'.repeat(64);
test('Access QA + concessão existente + D1 editorial separado, positivo e 403', {skip:!process.env.PREPARA_D1_TOOLCHAIN},async()=>{
 const toolchain=resolve(process.env.PREPARA_D1_TOOLCHAIN),tl=createRequire(toolchain);
 const {build}=tl('esbuild'),{Miniflare,convertV4MiniflareOptions}=tl('miniflare'),{SignJWT}=tl('jose');
 const b=await build({entryPoints:[worker],bundle:true,format:'esm',platform:'browser',write:false,external:['cloudflare:workers'],nodePaths:[resolve(dirname(toolchain),'node_modules')]});
 const script=b.outputFiles[0].text;
 const subA=randomUUID(),subB=randomUUID(),subC=randomUUID(),aud=randomBytes(32).toString('hex'),kid=randomBytes(32).toString('hex');
 const bindings={ACCOUNT_ENV:'prepara-qa-privada-v1',QA_ORIGIN:origin,ACCESS_TEAM:team,ACCESS_AUD:aud,
  PARTITION_KEY:randomBytes(32).toString('hex'),QA_BOOTSTRAP_KEY:randomBytes(32).toString('hex'),QA_SUBJECTS:subA+','+subB,
  QA_BANCO_MODO:'consulta-editorial-qa-privada'};
 const rsa=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...rsa.publicKey.export({format:'jwk'}),kid,alg:'RS256',use:'sig'};
 const token=async sub=>{
  const now=Math.floor(Date.now()/1000);
  return new SignJWT({iss:issuer,aud:[aud],sub,type:'app',iat:now,nbf:now,exp:now+1800}).setProtectedHeader({alg:'RS256',typ:'JWT',kid}).sign(rsa.privateKey);
 };
 const [ta,tb,tc]=await Promise.all([token(subA),token(subB),token(subC)]);
 const device=()=>{
  const key=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  return {id:randomBytes(32).toString('hex'),pk:key.publicKey.export({type:'spki',format:'der'}).toString('base64url'),sk:key.privateKey};
 };
 const bootHeaders=d=>({'X-Prepara-Bootstrap-Id':d.id,'X-Prepara-Bootstrap-Key':d.pk});
 let egress=0,credentialForward=0;
 function start(config){
  return new Miniflare({...convertV4MiniflareOptions({name:'prepara-banco-access-sintetico',modules:true,script,compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,bindings:config,
   d1Databases:{QA_D1:'progress-synthetic-only',QA_BANCO_D1:'editorial-synthetic-only'},
   durableObjects:{ACCOUNT_QA_LEDGER_V2:{className:'PreparaQAAccountLedgerV2',useSQLite:true}},
   outboundService:r=>{
    if(r.url!==certs||r.method!=='GET'){egress++;return new Response(null,{status:503});}
    if(r.headers.get('Authorization')||r.headers.get('Cookie')||r.headers.get('Cf-Access-Jwt-Assertion'))credentialForward++;
    return Response.json({keys:[jwk]});
   }}),telemetry:{enabled:false}});
 }
 let mf;
 function req(path,tok,grant,extra={},opt={}){
  const headers={Origin:origin,'X-Prepara-Check':'qa-progress-v2',...extra};
  if(tok)headers['Cf-Access-Jwt-Assertion']=tok;if(grant)headers.Cookie=grant;
  return mf.dispatchFetch(origin+path,{method:'POST',headers,...opt});
 }
 async function expect(path,tok,grant,status,extra={},opt={}){
  const r=await req(path,tok,grant,extra,opt);assert.equal(r.status,status,path);
  assert.equal(r.headers.get('Cache-Control'),'private, no-store');
  const body=await r.text();
  if(status===200){
   assert.doesNotMatch(body,/qa1-[a-f0-9]{64}|__Host-prepara-qa-grant|SENTINELA|fonte_sha256|opcoes_sha256|pontuavel/);
   assert.equal(r.headers.get('Set-Cookie'),null);
   return JSON.parse(body);
  }
  return {cookie:r.headers.get('Set-Cookie')};
 }
 async function enroll(tok){
  const d=device(),q=await expect('/_qa/conta/challenge',tok,null,200,bootHeaders(d));
  const signature=sign('sha256',Buffer.from(JSON.stringify(['prepara-qa-bootstrap:proof:v2',d.id,d.pk,q.challenge])),{key:d.sk,dsaEncoding:'ieee-p1363'}).toString('base64url');
  const r=await expect('/_qa/conta/admit',tok,null,204,{...bootHeaders(d),'X-Prepara-Challenge':q.challenge,'X-Prepara-Proof':signature});
  assert.match(r.cookie,/^__Host-prepara-qa-grant=[0-9a-f]{64};/);return r.cookie.split(';')[0];
 }
 const listar=route+'?acao=listar',detalhe=route+'?acao=detalhe&id=q1',resolucao=route+'?acao=resolucao&id=q1';
 try{
  mf=start({...bindings,QA_BANCO_MODO:''});await expect(listar,ta,null,404);await mf.dispose();
  mf=start(bindings);
  await expect(listar,null,null,403);await expect(listar,ta,null,403);await expect(listar,tc,null,403);
  const ga=await enroll(ta),gb=await enroll(tb);
  // Sem corpo ou leitura fora das duas concessões. Nenhuma alternativa para URL,
  // cabeçalho de identidade, progress DB, rota de mídia ou resposta antecipada.
  await expect(listar,tb,ga,403);await expect(listar,tc,ga,403);
  await expect(listar,ta,ga,403,{Origin:'https://other.invalid'});
  await expect(listar,ta,ga+',x=1',403);
  await expect(listar,ta,ga,404,{'Sec-Fetch-Site':'cross-site'});
  await expect(listar,ta,ga,404,{'X-Prepara-Train':'synthetic'});
  await expect(listar,ta,ga,404,{'X-Prepara-Proof':'x'});
  await expect(listar,ta,ga,404,{}, {method:'GET'});
  await expect(listar,ta,ga,400,{}, {body:'x'});
  const progress=await mf.getD1Database('QA_D1'),db=await mf.getD1Database('QA_BANCO_D1');
  await progress.prepare("CREATE TABLE progresso_sentinela(valor TEXT)").run();
  await progress.prepare("INSERT INTO progresso_sentinela VALUES('SENTINELA_PROGRESSO')").run();
  // Um banco editorial ainda não importado falha fechado; não cai no progresso.
  await expect(listar,ta,ga,503);
  const d=fixture();
  try{
   d.exec("CREATE TABLE fontes(questao_id TEXT,snapshot_sha256 TEXT); CREATE TABLE respostas(questao_id TEXT,tipo TEXT,letra TEXT,representacao TEXT,fonte_sha256 TEXT,opcoes_sha256 TEXT,autoridade_json TEXT,publicado INTEGER,treino INTEGER,pontuavel INTEGER);");
   d.prepare("INSERT INTO fontes VALUES(?,?)").run('q1',src);
   d.exec("INSERT INTO alternativas VALUES('q1','A','Oito'),('q1','B','Nove')");
   const ops=d.prepare("SELECT rotulo,texto FROM alternativas WHERE questao_id='q1' ORDER BY rotulo").all();
   const digest=createHash('sha256').update(JSON.stringify(ops)).digest('hex');
   d.prepare("INSERT INTO respostas VALUES(?,?,?,?,?,?,'SENTINELA_AUTORIDADE',0,0,0)").run('q1',tipo,'B','FATUAL_HOLD',src,digest);
   const schema=d.prepare("SELECT name,sql,type FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all();
   await db.batch(schema.map(x=>db.prepare(x.sql)));
   for(const {name,type} of schema){
    if(type!=='table')continue;
    const rows=d.prepare('SELECT * FROM '+name).all(); // exclusivamente fixture inventada
    if(rows.length)await db.batch(rows.map(row=>db.prepare('INSERT INTO '+name+' VALUES('+Object.keys(row).map(()=>'?').join(',')+')').bind(...Object.values(row))));
   }
  }finally{d.close();}
  const before=await db.prepare('SELECT COUNT(*) n FROM questoes').first();
  assert.equal(before.n,4);
  const lista=await expect(listar,ta,ga,200);assert.equal(lista.total,4);assert.equal(lista.linhas.length,4);
  const ficha=await expect(detalhe,ta,ga,200);
  assert.doesNotMatch(JSON.stringify(ficha),/"letra"|"resposta"|"solucao"|Solução fictícia/);
  assert.equal(ficha.resolucao_disponivel,true);assert.deepEqual(ficha.imagens.map(i=>i.id),['i-enun','i-fig-a']);
  assert.doesNotMatch(JSON.stringify(ficha.imagens),/dados|sha256|SENTINELA|fonte\.invalid/);
  const img=route+'?acao=imagem&id=q1&imagem=i-enun&escopo=enunciado';
  await expect(img,ta,null,403);
  await expect(img,tb,ga,403);
  for(const path of [img,img.replace('i-enun','i-fig-a')+'&alinea=q1-a']){
   const r=await req(path,ta,ga);assert.equal(r.status,200);
   assert.equal(r.headers.get('content-type'),'image/png');assert.equal(r.headers.get('cache-control'),'private, no-store');
   assert.equal(r.headers.get('x-content-type-options'),'nosniff');
   assert.equal(r.headers.get('cross-origin-resource-policy'),'same-origin');assert.match(r.headers.get('content-security-policy'),/sandbox/);
   assert.deepEqual(Buffer.from(await r.arrayBuffer()),png);
  }
  await expect(img.replace('i-enun','i-fig-a'),ta,ga,404);
  await expect(img.replace('id=q1','id=q2'),ta,ga,404);
  await expect(img.replace('i-enun','i-sol-pai'),ta,ga,404);
  await expect(img.replace('id=q1','id=q2').replace('i-enun','i-bad-hash'),ta,ga,404);
  const r=await expect(resolucao,ta,ga,200);
  assert.deepEqual(r.resposta,{tipo,letra:'B',validade:'MODELO_AUTORAL_NAO_OFICIAL'});
  assert.deepEqual(r.imagens,[]);
  await expect(route+'?acao=imagem&id=q1',ta,ga,400);
  await expect(route+'?acao=resolucao&id=q3',ta,ga,404);
  await expect(route+'?acao=resolucao&id=q1&alinea=q2-a',ta,ga,404);
  await expect(route+'?acao=listar&acao=resolucao',ta,ga,400);
  assert.deepEqual(await expect(detalhe,tb,gb,200),ficha); // editorial shared, not progress or account.
  assert.deepEqual(await expect('/_qa/conta/current',ta,ga,200),{status:'admissao_confirmada'});
  await expect('/_qa/conta/revoke',ta,ga,204);
  await expect(listar,ta,ga,403);await expect(resolucao,ta,ga,403);await expect(img,ta,ga,403);
  await expect(listar,tb,gb,200);assert.deepEqual(await expect('/_qa/conta/current',tb,gb,200),{status:'admissao_confirmada'});
  assert.deepEqual(await db.prepare('SELECT COUNT(*) n FROM questoes').first(),before);
  assert.equal(await progress.prepare('SELECT valor FROM progresso_sentinela').first('valor'),'SENTINELA_PROGRESSO');
  assert.equal(egress,0);assert.equal(credentialForward,0);
 }finally{await mf?.dispose();}
});
