// QA only. Separate stable HMAC key, domain-separated from the identity partition.
// The browser bootstrap key is an ephemeral P-256 keypair; only its public SPKI
// crosses the network. This function never returns the grant in a JSON DTO.
const HEX=/^[a-f0-9]{64}$/;
const B64=/^[A-Za-z0-9_-]+$/;
const bytes=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const enc=new TextEncoder();
export const isHex=s=>typeof s==='string'&&s.length===64&&HEX.test(s);
const sha=async x=>hex(await crypto.subtle.digest('SHA-256',enc.encode(x)));
export const digestGrant=sha;
function b64Encode(x){return btoa(String.fromCharCode(...new Uint8Array(x))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');}
function b64Bytes(s,len){
 if(typeof s!=='string'||s.length>180||!B64.test(s))return null;
 try{
  const bin=atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-(s.length%4))%4));
  const u=Uint8Array.from(bin,x=>x.charCodeAt(0));
  return (!len||u.length===len)&&b64Encode(u)===s?u:null;
 }catch{return null;}
}
async function deriveKey(env){
 if(!isHex(env.QA_BOOTSTRAP_KEY)||env.QA_BOOTSTRAP_KEY===env.PARTITION_KEY)return null;
 return crypto.subtle.importKey('raw',bytes(env.QA_BOOTSTRAP_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
}
const mac=async(key,input)=>hex(await crypto.subtle.sign('HMAC',key,enc.encode(JSON.stringify(input))));
export async function context(ref,env){
 const key=await deriveKey(env);
 if(!key)return null;
 return {key,tag:await mac(key,['prepara-qa-bootstrap:key-tag:v2',ref])};
}
const requiredProofFields=['X-Prepara-Bootstrap-Id','X-Prepara-Bootstrap-Key'];
export const credentialHeaders=Object.freeze([...requiredProofFields,'X-Prepara-Challenge','X-Prepara-Proof']);
export async function material(req,ctx,ref,wantsProof,adoption){
 try{
  const id=req.headers.get(requiredProofFields[0]),pub=req.headers.get(requiredProofFields[1]);
  const challenge=req.headers.get('X-Prepara-Challenge'),sig=req.headers.get('X-Prepara-Proof');
  if(!isHex(id)||!pub||wantsProof!== (challenge!==null&&sig!==null)||
     (!wantsProof&&(challenge!==null||sig!==null)))return null;
  const data=b64Bytes(pub,91);if(!data)return null;
  const pk=await crypto.subtle.importKey('spki',data,{name:'ECDSA',namedCurve:'P-256'},true,['verify']);
  if(b64Encode(await crypto.subtle.exportKey('spki',pk))!==pub)return null;
  const suite=adoption===undefined?['prepara-qa-bootstrap:proof:v2',id,pub]:
    ['prepara-qa-bootstrap:import:v3',id,pub,adoption];
  if(wantsProof){
   const signature=b64Bytes(sig,64);if(!isHex(challenge)||!signature)return null;
   // Signature proves possession of the key for THIS challenge; consumed
   // state, owner and expiry are independently checked inside the DO.
   if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pk,signature,
    enc.encode(JSON.stringify([...suite,challenge]))))return null;
  }
  const ticket=await mac(ctx.key,['prepara-qa-bootstrap:ticket:v2',ref,id,pub]);
  const raw=await mac(ctx.key,['prepara-qa-bootstrap:grant:v2',ref,ticket]);
  return {ticket,raw,hash:await sha(raw),challengeHash:wantsProof?await sha(challenge):null};
 }catch{return null;}
}
export async function challengePair(){
 const raw=hex(crypto.getRandomValues(new Uint8Array(32)));
 return {raw,hash:await sha(raw)};
}
