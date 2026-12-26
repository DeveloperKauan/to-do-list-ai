import {DurableObject} from 'cloudflare:workers';
import {criarOperacoesTentativas} from './tentativas-operacoes.mjs';
import {canonical} from './schema-canonico.mjs';

const MODE='prepara-qa-account-ledger-v2';
const CHALLENGE_MS=60_000;
const GRANT_CAP=8;
const PENDING_CAP=12;
const REF=/^qa1-[a-f0-9]{64}$/;
const HASH=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const TTL_SECONDS=900;
const deny=()=>({status:403});
const no=()=>({status:404});
const unavailable=()=>({status:503});
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export const digestGrant=async r=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(r)));
const exigir=ok=>{if(!ok)throw Error('authority unavailable');};
const isRef=s=>typeof s==='string'&&REF.test(s);
const isHash=s=>typeof s==='string'&&HASH.test(s);
const isUuid=s=>typeof s==='string'&&UUID.test(s);
const modeDDL="CREATE TABLE prepara_qa_authority (mode TEXT PRIMARY KEY CHECK(mode='prepara-qa-account-ledger-v2'), owner TEXT NOT NULL UNIQUE CHECK(length(owner)=68 AND substr(owner,1,4)='qa1-' AND substr(owner,5) NOT GLOB '*[^0-9a-f]*'), key_tag TEXT NOT NULL CHECK(length(key_tag)=64 AND key_tag NOT GLOB '*[^0-9a-f]*')) STRICT";
const grantDDL="CREATE TABLE prepara_qa_grant (hash TEXT PRIMARY KEY CHECK(length(hash)=64 AND hash NOT GLOB '*[^0-9a-f]*'), expires INTEGER NOT NULL CHECK(expires>=1), revoked INTEGER NOT NULL CHECK(revoked IN (0,1))) STRICT";
const bootstrapDDL="CREATE TABLE prepara_qa_bootstrap (ticket TEXT PRIMARY KEY CHECK(length(ticket)=64 AND ticket NOT GLOB '*[^0-9a-f]*'), grant_hash TEXT NOT NULL UNIQUE CHECK(length(grant_hash)=64 AND grant_hash NOT GLOB '*[^0-9a-f]*'), challenge_hash TEXT NOT NULL CHECK(length(challenge_hash)=64 AND challenge_hash NOT GLOB '*[^0-9a-f]*'), expires INTEGER NOT NULL CHECK(expires>=1), used INTEGER NOT NULL CHECK(used IN (0,1))) STRICT";
const metaExpected=Object.freeze([...canonical,
 {type:'table',name:'prepara_qa_authority',tbl_name:'prepara_qa_authority',sql:modeDDL},
 {type:'table',name:'prepara_qa_grant',tbl_name:'prepara_qa_grant',sql:grantDDL},
 {type:'table',name:'prepara_qa_bootstrap',tbl_name:'prepara_qa_bootstrap',sql:bootstrapDDL}]);
const plan=Object.freeze({prova:'QA sintético',edicao:2026,trilha:Object.freeze({disciplina:'QA',assunto:'QA',habilidade:'QA'}),segundos:600});
const items=Object.freeze([{id:'qa-item-1',versao:'v1',ocorrencia:'qa-oc-1',segundos:100},{id:'qa-item-2',versao:'v1',ocorrencia:'qa-oc-2',segundos:100}].map(Object.freeze));
const op='prepara-qa-v2';
function exact(o,ks){return o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));}
function command(o){
 if(!exact(o,['kind','train','position','receipt']))return false;
 if(['resume','revoke','start'].includes(o.kind))return o.train===null&&o.position===null&&o.receipt===null;
 if(o.kind==='open')return isUuid(o.train)&&(o.position===0||o.position===1)&&o.receipt===null;
 if(o.kind==='skip')return isUuid(o.train)&&(o.position===0||o.position===1)&&isUuid(o.receipt);
 return false;
}
function view(v){
 if(!v)return no();
 return {status:200,body:{train:v.treinoId,position:v.cursor,total:v.total,
   status:v.estado,currentReceipt:v.atual?.recibo??null,summary:v.resumo}};
}
function mutation(v){
 if(v.situacao==='indisponivel')return no();
 const projected=view(v.treino);
 if(projected.status!==200)return projected;
 return {status:200,body:{...projected.body,transition:v.situacao,receipt:v.recibo??null}};
}
export class PreparaQAAccountLedgerV2 extends DurableObject {
 #st;
 constructor(ctx,env){super(ctx,env);this.#st=ctx.storage;}
 async fetch(){return new Response(null,{status:404});}
 #rows(q,...args){return this.#st.sql.exec(q,...args).toArray();}
 #changes(){const [x]=this.#rows('SELECT changes() AS n');exigir(Number.isSafeInteger(x?.n));return x.n;}
 #catalog(){return this.#rows("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' AND type IN ('table','index','view','trigger')");}
 #assertOwner(ref,tag,initialize=false){
  exigir(isRef(ref)&&isHash(tag));
  const now=this.#catalog();
  if(now.length===0){
   if(!initialize)return false; // unauthenticated or unknown grant MUST NOT initialize state.
   for(const x of metaExpected.filter(x=>x.type==='table'))this.#rows(x.sql);
   for(const x of metaExpected.filter(x=>x.type==='index'))this.#rows(x.sql);
   this.#rows('INSERT INTO prepara_qa_authority VALUES (?,?,?)',MODE,ref,tag);exigir(this.#changes()===1);
  }
  const catalog=this.#catalog();
  exigir(catalog.length===metaExpected.length);
  for(const x of metaExpected){const [m,...rest]=catalog.filter(y=>y.name===x.name);exigir(!rest.length&&m?.type===x.type&&m.tbl_name===x.tbl_name&&m.sql===x.sql);}
  const a=this.#rows('SELECT mode,owner,key_tag FROM prepara_qa_authority');
  exigir(a.length===1&&a[0].mode===MODE&&isRef(a[0].owner)&&isHash(a[0].key_tag)&&a[0].key_tag===tag);
  return a[0].owner===ref;
 }
 #grant(hash){
  const g=this.#rows('SELECT g.expires,g.revoked FROM prepara_qa_grant g JOIN prepara_qa_bootstrap b ON b.grant_hash=g.hash WHERE g.hash=?',hash);
  exigir(g.length<=1);
  return g.length===1&&g[0].revoked===0&&g[0].expires>Date.now();
 }
 #core(ref,tag,hash){
  const fenced=fn=>this.#st.transactionSync(()=>{
   exigir(this.#assertOwner(ref,tag)&&this.#grant(hash));
   const result=fn();
   exigir(!result||typeof result.then!=='function');
   return result;
  });
  const preparar=q=>({get:(...a)=>this.#rows(q,...a)[0],all:(...a)=>this.#rows(q,...a),
    run:(...a)=>{this.#rows(q,...a);return {changes:this.#changes()};}});
  const core=criarOperacoesTentativas({preparar,atomico:fenced,leitura:fenced,novoId:()=>crypto.randomUUID(),
   treino:true,motivoPuloDisponivel:true,fechar:()=>{}});
  return Object.freeze({
   start:()=>mutation(core.iniciarTreino(ref,op+'-start','qa-canonical-v2',plan,items,Date.now())),
   resume:()=>view(core.consultarRetomadaTreino(ref)?.treino),
   open:(t,p)=>mutation(core.abrirAtividadeTreino(ref,t,p,op+'-open-'+p,Date.now())),
   skip:(t,p,r)=>mutation(core.terminarAtividadeTreino(ref,t,p,r,op+'-skip-'+p,'pulo',Date.now()))
  });
 }
 // Request a new single-use challenge. Only the issuer-verified Worker RPC
 // can call here; the Worker retains raw challenge and raw grant, not the DO.
 #bootstrap(ticket,hash){
  const x=this.#rows('SELECT ticket,grant_hash,challenge_hash,expires,used FROM prepara_qa_bootstrap WHERE ticket=?',ticket);
  exigir(x.length<=1);
  if(x.length)exigir(x[0].grant_hash===hash);
  return x[0]??null;
 }
 #grantRow(hash){
  const x=this.#rows('SELECT expires,revoked FROM prepara_qa_grant WHERE hash=?',hash);
  exigir(x.length<=1);
  return x[0]??null;
 }
 #live(g){return g?.revoked===0&&g.expires>Date.now();}
 #sameCookie(prior,hash){return prior===null||(prior===hash&&this.#grant(hash));}
 async prepare(ref,tag,ticket,hash,prior,challenge){
  if(!isRef(ref)||![tag,ticket,hash,challenge].every(isHash)||(prior!==null&&!isHash(prior)))return deny();
  try{
   const r=this.#st.transactionSync(()=>{
    if(!this.#assertOwner(ref,tag,prior===null)||!this.#sameCookie(prior,hash))return deny();
    const grant=this.#grantRow(hash);
    const existing=this.#bootstrap(ticket,hash);
    // Existing revoked or expired grant is a tombstone; it NEVER permits reissue.
    if(grant&&(!existing||!this.#live(grant)))return deny();
    if(!grant&&this.#rows('SELECT COUNT(*) AS n FROM prepara_qa_grant')[0].n>=GRANT_CAP)return deny();
    const now=Date.now();
    this.#rows('DELETE FROM prepara_qa_bootstrap WHERE expires<=? AND NOT EXISTS(SELECT 1 FROM prepara_qa_grant g WHERE g.hash=prepara_qa_bootstrap.grant_hash)',now);
    // Independently limit outstanding unissued ticket requests. Expired
    // unissued rows can be pruned; issued rows are never removed/recycled.
    const old=this.#bootstrap(ticket,hash);
    if(!old&&this.#rows('SELECT COUNT(*) AS n FROM prepara_qa_bootstrap b WHERE NOT EXISTS(SELECT 1 FROM prepara_qa_grant g WHERE g.hash=b.grant_hash)')[0].n>=PENDING_CAP)return deny();
    if(old){
     exigir(old.challenge_hash!==challenge);
     this.#rows('UPDATE prepara_qa_bootstrap SET challenge_hash=?,expires=?,used=0 WHERE ticket=? AND grant_hash=?',challenge,now+CHALLENGE_MS,ticket,hash);
    }else this.#rows('INSERT INTO prepara_qa_bootstrap VALUES(?,?,?,?,0)',ticket,hash,challenge,now+CHALLENGE_MS);
    exigir(this.#changes()===1);
    return {status:204};
   });
   await this.#st.sync();
   return r;
  }catch{return unavailable();}
 }
 async admit(ref,tag,ticket,hash,prior,challenge){
  if(!isRef(ref)||![tag,ticket,hash,challenge].every(isHash)||(prior!==null&&!isHash(prior)))return deny();
  try{
   const r=this.#st.transactionSync(()=>{
    // The proof was verified by the Worker. Check the challenge in the
    // exact same synchronous transaction as creation/recovery of the grant.
    if(!this.#assertOwner(ref,tag)||!this.#sameCookie(prior,hash))return deny();
    const now=Date.now();
    const b=this.#bootstrap(ticket,hash);
    if(!b||b.used!==0||b.expires<=now||b.challenge_hash!==challenge)return deny();
    let grant=this.#grantRow(hash);
    if(grant&&!this.#live(grant))return deny();
    if(!grant){
     if(this.#rows('SELECT COUNT(*) AS n FROM prepara_qa_grant')[0].n>=GRANT_CAP)return deny();
     this.#rows('INSERT INTO prepara_qa_grant VALUES(?,?,0)',hash,now+TTL_SECONDS*1000);
     exigir(this.#changes()===1);
     grant=this.#grantRow(hash);
     exigir(this.#live(grant));
    }
    this.#rows('UPDATE prepara_qa_bootstrap SET used=1 WHERE ticket=? AND grant_hash=? AND challenge_hash=? AND used=0',ticket,hash,challenge);
    exigir(this.#changes()===1);
    // Retry for a new challenge recovers the identical grant and its
    // original absolute deadline, not a new lease.
    const maxAge=Math.floor((grant.expires-Date.now())/1000);
    exigir(maxAge>=1&&maxAge<=TTL_SECONDS);
    return {status:204,maxAge};
   });
   await this.#st.sync();return r;
  }catch{return unavailable();}
 }
 async execute(ref,tag,hash,o){
  if(!isRef(ref)||!isHash(tag)||!isHash(hash)||!command(o))return deny();
  try{
   const r=this.#st.transactionSync(()=>{
    if(!this.#assertOwner(ref,tag)||!this.#grant(hash))return deny();
    // Fence and writer share the SAME authority storage and synchronous transaction.
    if(o.kind==='revoke'){
     this.#rows('UPDATE prepara_qa_grant SET revoked=1 WHERE hash=? AND revoked=0',hash);
     exigir(this.#changes()===1&&!this.#grant(hash));
     return {status:204,clear:true};
    }
    const c=this.#core(ref,tag,hash);
    switch(o.kind){
     case 'start':return c.start();
     case 'resume':return c.resume();
     case 'open':return c.open(o.train,o.position);
     case 'skip':return c.skip(o.train,o.position,o.receipt);
    }
    return deny();
   });
   await this.#st.sync();return r;
  }catch{return unavailable();}
 }
}
