// Separately packaged QA-only private backend; no public assets or production route.
import {authorizeQA} from './access.mjs';
import {digestGrant,context,material,challengePair,credentialHeaders} from './bootstrap.mjs';
import {PreparaQAAccountLedgerV2} from './ledger-qa.mjs';
export {PreparaQAAccountLedgerV2};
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
 if(r.method!=='POST'||u.search||u.hash||r.headers.get('X-Prepara-Check')!=='qa-progress-v2')return null;
 const kind=u.pathname.startsWith('/_qa/conta/')?u.pathname.slice('/_qa/conta/'.length):'';
 const train=r.headers.get('X-Prepara-Train'),p=r.headers.get('X-Prepara-Position'),receipt=r.headers.get('X-Prepara-Receipt');
 if(['challenge','admit','revoke','start','resume'].includes(kind)&&train===null&&p===null&&receipt===null)return {kind,train:null,position:null,receipt:null};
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
 const parsed=cookie(r);const boot=cmd.kind==='challenge'||cmd.kind==='admit';
 if(!parsed.valid||(!boot&&!parsed.value))return reply(403);
 if(!boot&&credentialHeaders.some(n=>r.headers.has(n)))return reply(404);
 try{
  const cfg=await context(auth.accountRef,env);if(!cfg)return reply(503);
  const hash=parsed.value?await digestGrant(parsed.value):null;
  const ns=env.ACCOUNT_QA_LEDGER_V2;
  if(!ns)return reply(503);
  let proof=null;
  if(boot){
   proof=await material(r,cfg,auth.accountRef,cmd.kind==='admit');
   if(!proof)return reply(403);
  }
  const stub=ns.get(ns.idFromName(auth.accountRef));
  if(cmd.kind==='challenge'){
   const c=await challengePair();
   const result=await stub.prepare(auth.accountRef,cfg.tag,proof.ticket,proof.hash,hash,c.hash);
   return result.status===204?reply(200,{challenge:c.raw}):reply(result.status===403?403:503);
  }
  if(cmd.kind==='admit'){
   const result=await stub.admit(auth.accountRef,cfg.tag,proof.ticket,proof.hash,hash,proof.challengeHash);
   if(result.status!==204)return reply(result.status===403?403:503);
   if(!Number.isSafeInteger(result.maxAge)||result.maxAge<1||result.maxAge>900)return reply(503);
   const cookie=COOKIE+'='+proof.raw+'; Path=/; Max-Age='+result.maxAge+'; Secure; HttpOnly; SameSite=Strict';
   return reply(204,null,{'Set-Cookie':cookie});
  }
  const result=await stub.execute(auth.accountRef,cfg.tag,hash,cmd);
  if(result.status===204)return reply(204,null,result.clear?{'Set-Cookie':COOKIE+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict'}:{});
  if(result.status===200&&result.body)return reply(200,result.body);
  return reply([403,404,503].includes(result.status)?result.status:503);
 }catch{return reply(503);}
}};
