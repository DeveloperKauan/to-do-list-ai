// Boundary for private QA only, independent from the immutable device grant.
// Env variables are fixed by the operator; no identity parameter comes from the visitor.
import {createRemoteJWKSet, jwtVerify} from 'jose';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hex64=/^[a-f0-9]{64}$/;
const deny=Object.freeze({status:403});
const closed=Object.freeze({status:503});
const outHex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
const strongHex=s=>typeof s==='string' && s.length===64 && hex64.test(s);
const hdrValid=h=>h.alg==='RS256'&&h.typ==='JWT'&&strongHex(h.kid)&&Object.keys(h).every(k=>['alg','typ','kid'].includes(k));

function config(env) {
  if (env?.ACCOUNT_ENV!=='prepara-qa-privada-v1' || typeof env.ACCESS_TEAM!=='string' ||
      !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(env.ACCESS_TEAM) ||
      !strongHex(env.ACCESS_AUD) || !strongHex(env.PARTITION_KEY) || !env.QA_SUBJECTS) return null;
  const subjects=typeof env.QA_SUBJECTS==='string'?env.QA_SUBJECTS.split(','):[];
  if(subjects.length!==2 || new Set(subjects).size!==2 || !subjects.every(s=>s.length===36&&uuid.test(s)))return null;
  if(typeof env.QA_ORIGIN!=='string')return null;
  let origin;
  try{origin=new URL(env.QA_ORIGIN);}catch{return null;}
  if(origin.protocol!=='https:'||origin.origin!==env.QA_ORIGIN||origin.port||
     !origin.hostname.includes('.')||origin.username||origin.password)return null;
  return {issuer:'https://'+env.ACCESS_TEAM+'.cloudflareaccess.com',audience:env.ACCESS_AUD,
          origin:origin.origin,subjects:new Set(subjects)};
}

// Per-isolate public-key cache, never keyed by token/cookie; no user results cached.
// Keep at most one config; tenant change invalidates previous public-key resolver.
let current;
function keyResolver(issuer){
  if (!current||current.issuer!==issuer) current={issuer,keys:createRemoteJWKSet(
    new URL('/cdn-cgi/access/certs',issuer),{timeoutDuration:3000,cooldownDuration:30000,cacheMaxAge:300000})};
  return current.keys;
}

export async function authorizeQA(request,env) {
  const cfg=config(env);
  if(!cfg)return closed;
  const u=new URL(request.url);
  if(u.origin!==cfg.origin || request.headers.get('Origin')!==cfg.origin)return deny;
  const token=request.headers.get('Cf-Access-Jwt-Assertion');
  if(typeof token!=='string'||token.length>8192||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))return deny;
  try {
    const resolver=keyResolver(cfg.issuer);
    const {payload:p}=await jwtVerify(token,async(h,t)=>{
      if(!hdrValid(h))throw Error();
      return resolver(h,t);
    },{algorithms:['RS256'],typ:'JWT',issuer:cfg.issuer,audience:cfg.audience,
       requiredClaims:['iss','aud','exp','iat','nbf','sub','type'],clockTolerance:0,maxTokenAge:'24h'});
    const now=Math.floor(Date.now()/1000);
    if(p.type!=='app'||!cfg.subjects.has(p.sub)||!Array.isArray(p.aud)||p.aud.length!==1||
       p.aud[0]!==cfg.audience||['common_name','service_token_id','service_token_status'].some(k=>Object.hasOwn(p,k))||
       ![p.iat,p.nbf,p.exp].every(Number.isSafeInteger)||p.iat>now||p.nbf>now||p.exp<=now||
       p.exp<=p.iat||p.exp<=p.nbf)return deny;
    const bytes=Uint8Array.from(env.PARTITION_KEY.match(/../g),x=>parseInt(x,16));
    const key=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const input=new TextEncoder().encode(JSON.stringify(['prepara:cloudflare-access:qa:v1',cfg.issuer,p.sub]));
    const id=outHex(await crypto.subtle.sign('HMAC',key,input));
    return {status:204,accountRef:'qa1-'+id,expires:Math.min(p.exp,p.iat+86400)*1000}; // Server-internal. Never include in network DTO.
  } catch {
    // Do not expose tokens, provider errors or subjects. An upstream JWKS failure also denies.
    return deny;
  }
}
