// Worker descartável, não entrypoint da aplicação.
import {executarCenariosAccessFixture} from './cenarios-access-fixture.mjs';
const url='https://prepara-runtime-fixture.invalid/__qa/autoridade-jose';
export default {async fetch(r){
 if(r.url!==url||r.method!=='POST') return new Response(null,{status:404});
 // Workerd/Miniflare pode transportar um POST sem conteúdo como stream vazio.
 const len=r.headers.get('content-length');
 if(len!==null&&len!=='0') return new Response(null,{status:404});
 if(r.body){
   const leitor=r.body.getReader();
   try{
     while(true){
       const parte=await leitor.read();
       if(parte.done)break;
       if(parte.value?.byteLength){await leitor.cancel();return new Response(null,{status:404});}
     }
   }finally{leitor.releaseLock();}
 }
 return Response.json(await executarCenariosAccessFixture(),{headers:{'Cache-Control':'no-store'}});
}};
