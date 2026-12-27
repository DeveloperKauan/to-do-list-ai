// Separately packaged QA-only private backend; no public assets or production route.
import {authorizeQA} from './access.mjs';
import {digestGrant,context,material,challengePair,credentialHeaders} from './bootstrap.mjs';
import {PreparaQAAccountLedgerV2} from './ledger-qa.mjs';
export {PreparaQAAccountLedgerV2};
const COOKIE='__Host-prepara-qa-grant';
const cookieRegex=/^[a-f0-9]{64}$/;
const CLEAR_COOKIE=COOKIE+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict';
const common={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
function reply(status,body,extra={}){
 return body?Response.json(body,{status,headers:{...common,...extra}}):
  new Response(null,{status,headers:{...common,...extra}});
}
function cookie(r){
 const raw=r.headers.get('cookie');
 if(raw===null)return {valid:true,value:null};
 if(raw.length>16384||raw.includes(','))return {valid:false};
 const matches=[];
 for(const part of raw.split(';')){
  const item=part.trim(),eq=item.indexOf('=');
  const key=eq===-1?item:item.slice(0,eq);
  if(key.trim()!==COOKIE)continue;
  // Whitespace inside a target cookie name, a bare target, or duplicates
  // are ambiguous, not evidence of absence.
  if(key!==COOKIE||eq===-1)return {valid:false};
  matches.push(item.slice(eq+1));
 }
 if(!matches.length)return {valid:true,value:null};
 if(matches.length!==1)return {valid:false};
 const value=matches[0];
 return cookieRegex.test(value)?{valid:true,value}:{valid:false};
}
function parse(r){
 const u=new URL(r.url);
 if(r.method!=='POST'||u.search||u.hash||r.headers.get('X-Prepara-Check')!=='qa-progress-v2')return null;
 const kind=u.pathname.startsWith('/_qa/conta/')?u.pathname.slice('/_qa/conta/'.length):'';
 const train=r.headers.get('X-Prepara-Train'),p=r.headers.get('X-Prepara-Position'),receipt=r.headers.get('X-Prepara-Receipt');
 if(['challenge','admit','revoke','forget-browser','current','start','resume','progress/save','progress/resume','progress/complete','progress/history','progress/import'].includes(kind)&&train===null&&p===null&&receipt===null)return {kind,train:null,position:null,receipt:null};
 if(['skip','open'].includes(kind)&&train&&(p==='0'||p==='1')&&(kind==='skip'?receipt!==null:receipt===null))
  return {kind,train,position:Number(p),receipt};
 return null;
}
async function readSave(r,limit=1024){
 if(!r.body||r.headers.get('Content-Type')!=='application/json')return null;
 const bytes=new Uint8Array(limit),reader=r.body.getReader();
 let n=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(value.length>bytes.length-n){await reader.cancel();return null;}
   bytes.set(value,n);n+=value.length;
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));
 }catch{return null;}finally{reader.releaseLock();}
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
 const adoption=cmd.kind==='progress/import';
 const write=adoption||cmd.kind==='progress/save'||cmd.kind==='progress/complete';
 if(!write&&!await empty(r))return reply(400);
 const boot=cmd.kind==='challenge'||cmd.kind==='admit';
 const forget=cmd.kind==='forget-browser';
 const current=cmd.kind==='current';
 const parsed=forget?null:cookie(r);
 if(!forget&&(!parsed.valid||(!boot&&!current&&!parsed.value)))return reply(403);
 if(!boot&&!adoption&&credentialHeaders.some(n=>r.headers.has(n)))return reply(404);
 try{
  const cfg=await context(auth.accountRef,env);if(!cfg)return reply(503);
  // Explicit local cleanup; never query or revoke a grant. Not global logout.
  if(forget)return reply(204,null,{'Set-Cookie':CLEAR_COOKIE});
  const ns=env.ACCOUNT_QA_LEDGER_V2;
  if(!ns)return reply(503);
  // No grant was presented in THIS authenticated, correctly configured request.
  // Do not initialize or probe the DO, infer global absence or renew a grant.
  if(current&&!parsed.value)return reply(200,{status:'sem_concessao_corrente'});
  const hash=parsed.value?await digestGrant(parsed.value):null;
  let proof=null;
  if(boot){
   proof=await material(r,cfg,auth.accountRef,cmd.kind==='admit');
   if(!proof)return reply(403);
  }
  const stub=ns.get(ns.idFromName(auth.accountRef));
  if(cmd.kind.startsWith('progress/')){
   const input=write?await readSave(r,adoption?256*1024:1024):null;
   if(write&&!input)return reply(400);
   if(adoption){
    if(input.consentimento!==true)return reply(403);
    proof=await material(r,cfg,auth.accountRef,true,input);
    if(!proof||proof.hash!==hash)return reply(403);
   }
   const result=await stub.progress(auth.accountRef,cfg.tag,hash,auth.expires,cmd.kind,input,proof?.challengeHash);
   if(result.status===200&&result.body)return reply(200,result.body);
   return reply([400,403,409].includes(result.status)?result.status:503);
  }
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
  if(result.status===204)return reply(204,null,result.clear?{'Set-Cookie':CLEAR_COOKIE}:{});
  if(result.status===200&&result.body)return reply(200,result.body);
  return reply([403,404,503].includes(result.status)?result.status:503);
 }catch{return reply(503);}
}};
