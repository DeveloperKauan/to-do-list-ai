import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from '../cloudflare/node_modules/esbuild/lib/main.js';
import {Miniflare,convertV4MiniflareOptions} from '../cloudflare/node_modules/miniflare/dist/src/index.js';
test('workerd real: mesma prova JOSE, chaves descartáveis, zero egress',async()=>{
 const b=await build({entryPoints:[fileURLToPath(new URL('./access-worker-fixture.mjs',import.meta.url))],
   bundle:true,format:'esm',platform:'browser',write:false});
 assert.equal(b.outputFiles.length,1);
 const script=b.outputFiles[0].text;assert.doesNotMatch(script,/from\s+["']node:/);
 let egress=0;
 const opts=convertV4MiniflareOptions({name:'prepara-access-jose-fixture-local',modules:true,script,
   compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,
   outboundService:()=>{egress++;return new Response(null,{status:503});}});
 const mf=new Miniflare({...opts,telemetry:{enabled:false}});
 try{
   const r=await mf.dispatchFetch('https://prepara-runtime-fixture.invalid/__qa/autoridade-jose',{method:'POST'});
   const body=await r.text(); assert.equal(r.status,200,body);
   assert.deepEqual(JSON.parse(body),{estado:'fixture_local',controles:56});
   assert.equal(r.headers.get('Cache-Control'),'no-store');
   const neg=await mf.dispatchFetch('https://prepara-runtime-fixture.invalid/__qa/autoridade-jose',{method:'POST',body:'{}'});
   assert.equal(neg.status,404); await neg.arrayBuffer();
   const wrong=await mf.dispatchFetch('https://prepara-runtime-fixture.invalid/outro');
   assert.equal(wrong.status,404);await wrong.arrayBuffer();
   assert.equal(egress,0);
 }finally{await mf.dispose();}
});
