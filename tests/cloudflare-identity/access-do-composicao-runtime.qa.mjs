import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
import {build} from '../cloudflare/node_modules/esbuild/lib/main.js';
import {Miniflare,convertV4MiniflareOptions} from '../cloudflare/node_modules/miniflare/dist/src/index.js';
import {perfilFixture as perfil} from './autoridade-access-fixture.mjs';

const url=perfil.origem+perfil.rota;
const hdrAcao='X-Prepara-Fixture-Acao',hdrGrant='X-Prepara-Fixture-Concessao',hdrAlvo='X-Prepara-Fixture-Treino';
const D1=1800000001;
const negado={estado:'negado_fixture'};
const regexGrant=/^[a-f0-9]{64}$/u;
test('workerd real: JWT verificado + hash de concessão + fence/ledger na mesma SQLite DO',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'prepara-composicao-autoridade-fixture-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const bundle=await build({entryPoints:[fileURLToPath(new URL('./access-do-composicao-worker-fixture.mjs',import.meta.url))],
  bundle:true,format:'esm',platform:'browser',write:false,external:['cloudflare:workers']});
 assert.equal(bundle.outputFiles.length,1);
 const script=bundle.outputFiles[0].text;assert.doesNotMatch(script,/from\s+["']node:/);
 // Apenas chaves efêmeras do cenário. Nunca serializar private RSA ou
 // registrar JWT/concessão/HMAC; um binding sintético em RAM por execução.
 const issuer=await generateKeyPair('RS256',{modulusLength:2048,extractable:false});
 const intruso=await generateKeyPair('RS256',{modulusLength:2048,extractable:false});
 const jwk={...await exportJWK(issuer.publicKey),kid:'fixture-composicao',alg:'RS256',use:'sig'};
 const hmac=Array.from(crypto.getRandomValues(new Uint8Array(32)));
 const base={iss:perfil.emissor,aud:[perfil.audiencia],type:'app',iat:1800000000,nbf:1800000000,exp:1800000300};
 const token=(sub,key=issuer.privateKey,extra={})=>new SignJWT({...base,sub,...extra}).setProtectedHeader({alg:'RS256',kid:jwk.kid,typ:'JWT'}).sign(key);
 const ta1=await token('fixture-aluno-a',issuer.privateKey,{identity_nonce:'fixture-a1'});
 const ta2=await token('fixture-aluno-a',issuer.privateKey,{identity_nonce:'fixture-a2',email:'fixture-a@example.invalid'});
 const tb=await token('fixture-aluno-b',issuer.privateKey,{email:'fixture-a@example.invalid'});
 const falso=await token('fixture-aluno-a',intruso.privateKey);
 const errado=await token('fixture-aluno-a',issuer.privateKey,{aud:['outro-fixture']});
 const emissorErrado=await token('fixture-aluno-a',issuer.privateKey,{iss:'https://outro-emissor.invalid'});
 let egress=0;
 function montar(agora){
  const opts=convertV4MiniflareOptions({name:'prepara-composicao-autoridade-fixture-local',modules:true,script,
    compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,
    bindings:{QA_CONFIG:{modo:'somente-qa-jose-grant-do-v1',agora,chavesPublicas:[jwk],hmac}},
    durableObjects:{QA_DO_COMPOSICAO:{className:'PreparaComposicaoAutoridadeFixtureDO',useSQLite:true},QA_DO_SCHEMA:{className:'PreparaComposicaoSchemaFixtureDO',useSQLite:true}},
    outboundService:()=>{egress++;return new Response(null,{status:503});}});
  return new Miniflare({...opts,resourcePersistencePath:dir,telemetry:{enabled:false}});
 }
 let mf=montar(D1);
 async function requisitar(acao,jwt,grant,alvo=null,extra={}){
  const headers={Origin:perfil.origem,[hdrAcao]:acao,...(extra.headers??{})};
  if(jwt!==null)headers['Cf-Access-Jwt-Assertion']=jwt;
  if(grant!==null)headers[hdrGrant]=grant;
  if(alvo!==null)headers[hdrAlvo]=alvo;
  return mf.dispatchFetch(extra.url??url,{method:extra.method??'POST',headers,...(extra.body===undefined?{}:{body:extra.body})});
 }
 async function json(acao,jwt,grant=null,alvo=null,status=200,extra={}){
  const r=await requisitar(acao,jwt,grant,alvo,extra);
  assert.equal(r.status,status,acao);assert.equal(r.headers.get('Cache-Control'),'no-store');
  const b=await r.json();assert.equal(typeof b.estado,'string');
  if(acao!=='admitir'||status!==200){
   // DTO não recebe identidade, credencial ou hash persistido.
   assert.ok(!Object.keys(b).some(k=>['titularRef','ref','hash','dono','slot','dispositivo','concessao','token'].includes(k)));
   assert.doesNotMatch(JSON.stringify(b),/qa-[a-f0-9]{64}|fixture-aluno-[ab]/u);
  }
  return b;
 }
 async function trocaAlvo(token,grant,id){
  assert.deepEqual(await json('consultar',token,grant,id),{estado:'indisponivel_fixture'});
  assert.deepEqual(await json('abrir',token,grant,id),{estado:'indisponivel_fixture'});
 }
 try{
  const nsSchema=await mf.getDurableObjectNamespace('QA_DO_SCHEMA');
  for(const [modo,objetos] of [['original',7],['composicao',8],['extra',9],['kv',9]]){
   const s=nsSchema.get(nsSchema.idFromName('schema-'+modo));
   const r=await s.fetch('https://prepara-schema-fixture.invalid/__qa/schema-'+modo,{method:'POST'});
   assert.equal(r.status,200);assert.deepEqual(await r.json(),{recusou:true,inalterado:true,objetos});
  }
  assert.deepEqual(await json('admitir',null,null,null,403),negado);
  assert.deepEqual(await json('admitir',falso,null,null,403),negado);
  assert.deepEqual(await json('admitir',errado,null,null,403),negado);
  assert.deepEqual(await json('admitir',emissorErrado,null,null,403),negado);
  assert.deepEqual(await json('admitir',ta1,null,null,404,{body:'{"dono":"fixture-aluno-b"}'}),negado);
  assert.deepEqual(await json('admitir',ta1,null,null,404,{url:url+'?dono=fixture-aluno-b'}),negado);
  assert.deepEqual(await json('admitir',ta1,null,null,404,{headers:{Origin:'https://outro.invalid'}}),negado);
  const a1=await json('admitir',ta1),a2=await json('admitir',ta2),b1=await json('admitir',tb);
  const grants=[a1.concessao,a2.concessao,b1.concessao];
  for(const g of [a1,a2,b1]){
   assert.equal(g.estado,'admitida_fixture');assert.match(g.concessao,regexGrant);
   assert.equal(g.expira,D1+60);assert.deepEqual(Object.keys(g).sort(),['concessao','estado','expira']);
  }
  assert.equal(new Set(grants).size,3);
  assert.deepEqual(await json('admitir',ta1,null,null,403),negado); // não reciclar slot
  const [ga1,ga2,gb1]=grants;
  assert.deepEqual(await json('iniciar',ta1,'0'.repeat(64),null,403),negado); // JWT não basta
  assert.deepEqual(await json('iniciar',null,ga1,null,403),negado); // grant não basta
  assert.deepEqual(await json('iniciar',falso,ga1,null,403),negado);
  assert.deepEqual(await json('iniciar',tb,ga1,null,403),negado); // B não herda A
  assert.deepEqual(await json('iniciar',ta1,gb1,null,403),negado);
  assert.deepEqual(await json('iniciar',ta1,ga1+','+gb1,null,403),negado);
  assert.deepEqual(await json('iniciar',ta1,null,null,403,{headers:{'X-Prepara-Titular':'fixture-aluno-a'}}),negado);

  const inicio=await json('iniciar',ta1,ga1,null,200,{headers:{'X-Prepara-Titular':'fixture-aluno-b','Cf-Access-Authenticated-User-Email':'b@example.invalid'}});
  assert.equal(inicio.situacao,'iniciada');assert.equal(inicio.cursor,0);
  const at=inicio.treinoId;
  assert.equal((await json('retomar',ta2,ga2)).treinoId,at);
  assert.deepEqual(await json('retomar',tb,gb1),{estado:'indisponivel_fixture'});
  assert.deepEqual(await json('revogar',tb,ga1,null,403),negado);
  assert.equal((await json('retomar',ta1,ga1)).treinoId,at);
  await trocaAlvo(tb,gb1,at);
  const bt=await json('iniciar',tb,gb1);
  assert.equal(bt.situacao,'iniciada');assert.notEqual(bt.treinoId,at);assert.equal(bt.cursor,0);
  await trocaAlvo(ta1,ga1,bt.treinoId);

  // Resposta descartada pelo cliente após commit: novo dispositivo da
  // mesma pessoa consulta o recibo e repete o mesmo comando idempotente.
  const perdida=await requisitar('abrir',ta1,ga1,at);
  assert.equal(perdida.status,200);await perdida.body?.cancel();
  const vista=await json('retomar',ta2,ga2);assert.ok(vista.reciboAtual);
  const repetida=await json('abrir',ta2,ga2,at);
  assert.equal(repetida.situacao,'repetida');assert.equal(repetida.recibo,vista.reciboAtual);
  assert.equal((await json('retomar',tb,gb1)).reciboAtual,null);
  // Uma falha após ambos writes de revogação precisa revogar NADA.
  assert.deepEqual(await json('revogar-falha-fixture',ta1,ga1,null,503),{estado:'inconclusivo_fixture'});
  assert.equal((await json('retomar',ta1,ga1)).reciboAtual,vista.reciboAtual);
  assert.equal((await json('abrir',ta1,ga1,at)).recibo,vista.reciboAtual);
  assert.deepEqual(await json('revogar',ta1,ga1),{estado:'revogada_fixture'});
  assert.deepEqual(await json('retomar',ta1,ga1,null,403),negado);
  assert.deepEqual(await json('abrir',ta1,ga1,at,403),negado);
  assert.deepEqual(await json('retomar',ta2,ga1,null,403),negado);
  assert.deepEqual(await json('admitir',ta1,null,null,403),negado); // sem ressurreição de slot
  const pulado=await json('pular',ta2,ga2,at);
  assert.equal(pulado.cursor,1);assert.equal(pulado.resumo.puladas,1);assert.equal(pulado.resumo.erros,0);
  assert.equal((await json('retomar',ta2,ga2)).cursor,1);
  assert.equal((await json('retomar',tb,gb1)).cursor,0);
  // A entrada direta do DO não expõe HTTP, nem métodos auxiliares de
  // inspeção. Somente método de negócio RPC em namespace privado.
  const ns=await mf.getDurableObjectNamespace('QA_DO_COMPOSICAO');
  const stub=ns.get(ns.idFromName('prepara-composicao-fixture-v1'));
  const rr=await stub.fetch(url,{method:'POST'});assert.equal(rr.status,404);await rr.arrayBuffer();

  // Restart físico com o mesmo binding persistente e chaves de QA do test.
  await mf.dispose();mf=montar(D1+5);
  assert.deepEqual(await json('retomar',ta1,ga1,null,403),negado);
  const depoisA=await json('retomar',ta2,ga2),depoisB=await json('retomar',tb,gb1);
  assert.equal(depoisA.treinoId,at);assert.equal(depoisA.cursor,1);assert.equal(depoisA.resumo.puladas,1);
  assert.equal(depoisB.treinoId,bt.treinoId);assert.equal(depoisB.cursor,0);
  // JWT ainda no prazo (exp 300s), concessões expiram em 60s.
  await mf.dispose();mf=montar(D1+60);
  assert.deepEqual(await json('retomar',ta2,ga2,null,403),negado);
  assert.deepEqual(await json('pular',ta2,ga2,at,403),negado);
  assert.deepEqual(await json('retomar',tb,gb1,null,403),negado);
  assert.equal(egress,0);
 }finally{await mf.dispose();}
});
