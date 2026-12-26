// Isolated metadata-only probe. No progress, device grant or production routes.
import {authorizeQA} from './access.mjs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const empty=status=>new Response(null,{status,headers});
export default {async fetch(req,env) {
  const u=new URL(req.url);
  if(u.pathname!=='/_qa/conta/presenca'||u.search||u.hash||req.method!=='POST'||
     req.headers.get('X-Prepara-Check')!=='conta-v1')return empty(404);
  if(req.body!==null) {
    const r=req.body.getReader();
    try{for(;;){const {done,value}=await r.read(); if(done)break;if(value?.byteLength){await r.cancel();return empty(400);}}}
    catch{return empty(400);}finally{r.releaseLock();}
  }
  const {status}=await authorizeQA(req,env);
  return empty(status); // No token, reference, grant, email, cookie or body returned.
}};
