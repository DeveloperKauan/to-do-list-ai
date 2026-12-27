import {DurableObject} from 'cloudflare:workers';
import {criarOperacoesTentativas} from './tentativas-operacoes.mjs';
import {canonical} from './schema-canonico.mjs';

const MODE='prepara-qa-account-ledger-v1';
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
const modeDDL="CREATE TABLE prepara_qa_authority (mode TEXT PRIMARY KEY CHECK(mode='prepara-qa-account-ledger-v1'), owner TEXT NOT NULL UNIQUE CHECK(length(owner)=68 AND substr(owner,1,4)='qa1-' AND substr(owner,5) NOT GLOB '*[^0-9a-f]*')) STRICT";
const grantDDL="CREATE TABLE prepara_qa_grant (hash TEXT PRIMARY KEY CHECK(length(hash)=64 AND hash NOT GLOB '*[^0-9a-f]*'), expires INTEGER NOT NULL CHECK(expires>=1), revoked INTEGER NOT NULL CHECK(revoked IN (0,1))) STRICT";
const metaExpected=Object.freeze([...canonical,
 {type:'table',name:'prepara_qa_authority',tbl_name:'prepara_qa_authority',sql:modeDDL},
 {type:'table',name:'prepara_qa_grant',tbl_name:'prepara_qa_grant',sql:grantDDL}]);
const plan=Object.freeze({prova:'QA sintético',edicao:2026,trilha:Object.freeze({disciplina:'QA',assunto:'QA',habilidade:'QA'}),segundos:600});
const items=Object.freeze([{id:'qa-item-1',versao:'v1',ocorrencia:'qa-oc-1',segundos:100},{id:'qa-item-2',versao:'v1',ocorrencia:'qa-oc-2',segundos:100}].map(Object.freeze));
const op='prepara-qa-v1';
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
export class PreparaQAAccountLedger extends DurableObject {
 #st;
 constructor(ctx,env){super(ctx,env);this.#st=ctx.storage;}
 async fetch(){return new Response(null,{status:404});}
 #rows(q,...args){return this.#st.sql.exec(q,...args).toArray();}
 #changes(){const [x]=this.#rows('SELECT changes() AS n');exigir(Number.isSafeInteger(x?.n));return x.n;}
 #catalog(){return this.#rows("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' AND type IN ('table','index','view','trigger')");}
 #assertOwner(ref,initialize=false){
  exigir(isRef(ref));
  const now=this.#catalog();
  if(now.length===0){
   if(!initialize)return false; // unauthenticated or unknown grant MUST NOT initialize state.
   for(const x of metaExpected.filter(x=>x.type==='table'))this.#rows(x.sql);
   for(const x of metaExpected.filter(x=>x.type==='index'))this.#rows(x.sql);
   this.#rows('INSERT INTO prepara_qa_authority VALUES (?,?)',MODE,ref);exigir(this.#changes()===1);
  }
  const catalog=this.#catalog();
  exigir(catalog.length===metaExpected.length);
  for(const x of metaExpected){const [m,...rest]=catalog.filter(y=>y.name===x.name);exigir(!rest.length&&m?.type===x.type&&m.tbl_name===x.tbl_name&&m.sql===x.sql);}
  const a=this.#rows('SELECT mode,owner FROM prepara_qa_authority');
  exigir(a.length===1&&a[0].mode===MODE&&isRef(a[0].owner));
  return a[0].owner===ref;
 }
 #grant(hash){
  const g=this.#rows('SELECT expires,revoked FROM prepara_qa_grant WHERE hash=?',hash);
  exigir(g.length<=1);
  return g.length===1&&g[0].revoked===0&&g[0].expires>Date.now();
 }
 #core(ref,hash){
  const fenced=fn=>this.#st.transactionSync(()=>{
   exigir(this.#assertOwner(ref)&&this.#grant(hash));
   const result=fn();
   exigir(!result||typeof result.then!=='function');
   return result;
  });
  const preparar=q=>({get:(...a)=>this.#rows(q,...a)[0],all:(...a)=>this.#rows(q,...a),
    run:(...a)=>{this.#rows(q,...a);return {changes:this.#changes()};}});
  const core=criarOperacoesTentativas({preparar,atomico:fenced,leitura:fenced,novoId:()=>crypto.randomUUID(),
   treino:true,motivoPuloDisponivel:true,fechar:()=>{}});
  return Object.freeze({
   start:()=>mutation(core.iniciarTreino(ref,op+'-start','qa-canonical-v1',plan,items,Date.now())),
   resume:()=>view(core.consultarRetomadaTreino(ref)?.treino),
   open:(t,p)=>mutation(core.abrirAtividadeTreino(ref,t,p,op+'-open-'+p,Date.now())),
   skip:(t,p,r)=>mutation(core.terminarAtividadeTreino(ref,t,p,r,op+'-skip-'+p,'pulo',Date.now()))
  });
 }
 // Admission only on an explicitly authenticated/allowlisted identity. No raw
 // cookie from RPC input is accepted; only current digest, or null for a new device.
 async admit(ref,prior){
  if(!isRef(ref)||(prior!==null&&!isHash(prior)))return deny();
  try{
   const raw=hex(crypto.getRandomValues(new Uint8Array(32))),hash=await digestGrant(raw);
   const r=this.#st.transactionSync(()=>{
    if(!this.#assertOwner(ref,prior===null))return deny();
    if(prior!==null)return this.#grant(prior)?{status:204}:deny();
    // QA has a strict total issuance cap: no recycling, migration or deletion.
    if(this.#rows('SELECT COUNT(*) AS n FROM prepara_qa_grant')[0].n>=8)return deny();
    this.#rows('INSERT INTO prepara_qa_grant VALUES(?,?,0)',hash,Date.now()+TTL_SECONDS*1000);
    exigir(this.#changes()===1&&this.#grant(hash));
    return {status:204,grant:raw};
   });
   await this.#st.sync();return r;
  }catch{return unavailable();}
 }
 async execute(ref,hash,o){
  if(!isRef(ref)||!isHash(hash)||!command(o))return deny();
  try{
   const r=this.#st.transactionSync(()=>{
    if(!this.#assertOwner(ref)||!this.#grant(hash))return deny();
    // Fence and writer share the SAME authority storage and synchronous transaction.
    if(o.kind==='revoke'){
     this.#rows('UPDATE prepara_qa_grant SET revoked=1 WHERE hash=? AND revoked=0',hash);
     exigir(this.#changes()===1&&!this.#grant(hash));
     return {status:204,clear:true};
    }
    const c=this.#core(ref,hash);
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
