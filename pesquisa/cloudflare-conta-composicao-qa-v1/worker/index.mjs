// Separately packaged QA-only private backend; no public assets or production route.
import {authorizeQA} from './access.mjs';
import {digestGrant,TTL_SECONDS,PreparaQAAccountLedger} from './ledger-qa.mjs';
export {PreparaQAAccountLedger};
const COOKIE='__Host-prepara-qa-grant';
const cookieRegex=/^[a-f0-9]{64}$/;
const common={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
function reply(status,body,extra={}){
 return body?Response.json(body,{status,headers:{...common,...extra}}):
  new Response(null,{status,headers:{...common,...extra}});
}
function cookie(r){
 const raw=r.headers.get('cookie');
 if(raw===null)return {valid:true,value:null};
 if(raw.length>16384)return {valid:false};
 const matches=raw.split(';').map(x=>x.trim()).filter(x=>x===COOKIE||x.startsWith(COOKIE+'='));
 if(!matches.length)return {valid:true,value:null};
 if(matches.length!==1)return {valid:false};
 const value=matches[0].slice(COOKIE.length+1);
 return cookieRegex.test(value)?{valid:true,value}:{valid:false};
}
function parse(r){
 const u=new URL(r.url);
 if(r.method!=='POST'||u.search||u.hash||r.headers.get('X-Prepara-Check')!=='qa-progress-v1')return null;
 const kind=u.pathname.startsWith('/_qa/conta/')?u.pathname.slice('/_qa/conta/'.length):'';
 const train=r.headers.get('X-Prepara-Train'),p=r.headers.get('X-Prepara-Position'),receipt=r.headers.get('X-Prepara-Receipt');
 if(['admit','revoke','start','resume'].includes(kind)&&train===null&&p===null&&receipt===null)return {kind,train:null,position:null,receipt:null};
 if(['skip','open'].includes(kind)&&train&&(p==='0'||p==='1')&&(kind==='skip'?receipt!==null:receipt===null))
  return {kind,train,position:Number(p),receipt};
 return null;
}
async function empty(r){
 if(r.body===null)return true;
 const reader=r.body.getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)return true;if(value?.byteLength){await reader.cancel();return false;}}}
 catch{return false;}finally{reader.releaseLock();}
}
export default {async fetch(r,env){
 const cmd=parse(r);if(!cmd)return reply(404);
 const auth=await authorizeQA(r,env);if(auth.status!==204)return reply(auth.status);
 if(!await empty(r))return reply(400);
 const parsed=cookie(r);if(!parsed.valid||(cmd.kind!=='admit'&&!parsed.value))return reply(403);
 try{
  const hash=parsed.value?await digestGrant(parsed.value):null;
  const ns=env.ACCOUNT_QA_LEDGER;
  if(!ns)return reply(503);
  const stub=ns.get(ns.idFromName(auth.accountRef)); // derive exclusively from verified issuer+subject.
  const result=cmd.kind==='admit'?await stub.admit(auth.accountRef,hash):await stub.execute(auth.accountRef,hash,cmd);
  if(result.status===204){
   const c=result.grant?COOKIE+'='+result.grant+'; Path=/; Max-Age='+TTL_SECONDS+'; Secure; HttpOnly; SameSite=Strict':
    result.clear?COOKIE+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict':null;
   return reply(204,null,c?{'Set-Cookie':c}:{});
  }
  if(result.status===200 && result.body)return reply(200,result.body);
  return reply([403,404,503].includes(result.status)?result.status:503);
 }catch{return reply(503);}
}};
