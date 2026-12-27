import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID, generateKeyPairSync} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {SignJWT} from 'jose';
// Pass an existing, pinned esbuild/Miniflare toolchain. No installer is run.
const tl=createRequire(process.env.PREPARA_QA_TOOLCHAIN ? resolve(process.env.PREPARA_QA_TOOLCHAIN) : new URL('../package.json',import.meta.url));
const {build}=tl('esbuild'),{Miniflare,convertV4MiniflareOptions}=tl('miniflare');
const pkg=fileURLToPath(new URL('../',import.meta.url));
const origin='https://prepara-qa.invalid',route=origin+'/_qa/conta/presenca';
const team='prepara-synthetic-example',issuer='https://'+team+'.cloudflareaccess.com',certs=issuer+'/cdn-cgi/access/certs';
const a=randomUUID(),b=randomUUID(),c=randomUUID();
const aud=randomBytes(32).toString('hex');
const bindings={ACCOUNT_ENV:'prepara-qa-privada-v1',QA_ORIGIN:origin,ACCESS_TEAM:team,
   ACCESS_AUD:aud,PARTITION_KEY:randomBytes(32).toString('hex'),QA_SUBJECTS:a+','+b};
function key(){const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),kid=randomBytes(32).toString('hex');
return {privateKey,kid,jwk:{...publicKey.export({format:'jwk'}),kid,alg:'RS256',use:'sig'}}}
const k1=key(),k2=key();
const tok=async(k,sub=a,p={})=>{
 const now=Math.floor(Date.now()/1000);
 return new SignJWT({iss:issuer,aud:[aud],sub,type:'app',iat:now,nbf:now,exp:now+300,...p}).setProtectedHeader({alg:'RS256',typ:'JWT',kid:k.kid}).sign(k.privateKey);
};
async function fixture(config=bindings,handler=null,inner=false){
 const common={bundle:true,platform:'browser',format:'esm',write:false,absWorkingDir:pkg};
 const bundle=inner?await build({...common,stdin:{contents:`import {authorizeQA} from './worker/access.mjs';
 export default {async fetch(r,e){const a=await authorizeQA(r,e);return new Response(a.status===204?a.accountRef:'',{status:a.status===204?200:a.status});}}`,resolveDir:pkg,sourcefile:'local-only.mjs'}}):await build({...common,entryPoints:['worker/index.mjs']});
 let gets=0,other=0,keys=[k1.jwk],abnormal=0;
 const mf=new Miniflare({...convertV4MiniflareOptions({name:'test-only',script:bundle.outputFiles[0].text,
  host:'127.0.0.1',port:0,cf:false,compatibilityDate:'2026-12-17',modules:true,bindings:config,
  outboundService:r=>{if(r.url!==certs||r.method!=='GET'){other++;return new Response(null,{status:403});}
   if(r.headers.get('Authorization')||r.headers.get('cookie')||r.headers.get('Cf-Access-Jwt-Assertion'))abnormal++;
   gets++;return handler?handler():Response.json({keys});}}),telemetry:{enabled:false}});
 return {mf,setKeys:x=>{keys=x;},gets:()=>gets, async finish(){await mf.dispose();assert.equal(other,0);assert.equal(abnormal,0);},
  async req(token,extra={}){const {url=route,method='POST',headers={},body}=extra;
    return mf.dispatchFetch(url,{method,headers:{Origin:origin,'X-Prepara-Check':'conta-v1',...(token?{'Cf-Access-Jwt-Assertion':token}:{}),...headers},...(body?{body}:{})});}};
}
async function check(o,t,code,x){const r=await o.req(t,x);assert.equal(r.status,code);assert.equal(await r.text(),'');assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal(r.headers.get('Set-Cookie'),null);}
test('configuração ausente, inválida ou ambígua não inicia resolução de chaves',async()=>{
 for(const cfg of [{},{...bindings,ACCOUNT_ENV:'other'},{...bindings,QA_SUBJECTS:a+','+a},
  {...bindings,ACCESS_TEAM:'example.com'},{...bindings,ACCESS_AUD:'x'},{...bindings,PARTITION_KEY:''}]){
   const o=await fixture(cfg);try{await check(o,await tok(k1),503);assert.equal(o.gets(),0);}finally{await o.finish();}
 }
});
test('operadores, formato de requisição e claims no runtime; nada pessoal na resposta',async()=>{
 const o=await fixture();try{
  const valid=await tok(k1);
  for(const [token,code,x] of [[null,403,{}],[valid,404,{method:'GET'}],[valid,404,{url:route+'?a=1'}],
    [valid,404,{url:origin+'/'}],[valid,404,{headers:{'X-Prepara-Check':'x'}}],[valid,400,{body:'x'}],
    [valid,403,{headers:{Origin:'https://outra.invalid'}}],[valid,403,{url:route.replace('prepara-qa','outro')}]
  ])await check(o,token,code,x);
  assert.equal(o.gets(),0);await check(o,valid,204); await check(o,await tok(k1,b),204);
  for(const [subject,p] of [[c,{}],[a,{type:'org'}],[a,{aud:['wrong']}],[a,{aud:[aud,aud]}],
    [a,{iss:'https://outra.invalid'}],[a,{exp:1}],[a,{common_name:'synthetic'}],[a,{nbf:Math.floor(Date.now()/1000)+600}]]){
    await check(o,await tok(k1,subject,p),403);
  }
  assert.equal(o.gets(),1);
 } finally{await o.finish();}
});
test('após a rotação: durante cooldown fecha para chave nova; depois da janela recarrega o JWKS', {timeout:90000},async()=>{
 const o=await fixture();try{
  await check(o,await tok(k1),204);o.setKeys([k2.jwk]);await check(o,await tok(k2),403);assert.equal(o.gets(),1);
  await new Promise(r=>setTimeout(r,31000));await check(o,await tok(k2),204);assert.equal(o.gets(),2);
  await check(o,await tok(k1),403);assert.equal(o.gets(),2);
 }finally{await o.finish();}
});
test('provedor sem chave/erro não autoriza, sem sessão alternativa',async()=>{
 for(const h of [()=>new Response(null,{status:503}),()=>Response.json({keys:[]})]){
  const o=await fixture(bindings,h);try{await check(o,await tok(k1),403);assert.equal(o.gets(),1);}finally{await o.finish();}
 }
});
test('referência interna estável para A em sessões diferentes e distinta para B',async()=>{
 const o=await fixture(bindings,null,true);try{
  const sample=async(s,p)=>{const r=await o.req(await tok(k1,s,p));assert.equal(r.status,200);return r.text();};
  const r1=await sample(a,{}),r2=await sample(a,{identity_nonce:'b'}),r3=await sample(b,{});
  assert.match(r1,/^qa1-[a-f0-9]{64}$/);assert.equal(r1,r2);assert.notEqual(r1,r3);assert.equal(o.gets(),1);
 }finally{await o.finish();}
});
