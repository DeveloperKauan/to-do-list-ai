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
// One untrusted guest draft. Never used by the attempt ledger or for content admission.
const code=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(x);
function draft(x){
 if(!exact(x,['ref','tentativa','versaoLote','perfilAlternativas','escolha','dica'])||
    !exact(x.ref,['id','versao','ocorrencia'])||!Object.values(x.ref).every(code)||
    !Number.isSafeInteger(x.tentativa)||x.tentativa<1||!code(x.versaoLote)||typeof x.dica!=='boolean')return null;
 const {ref:{id,versao,ocorrencia},tentativa,versaoLote,perfilAlternativas,escolha,dica}=x;
 const letters=perfilAlternativas==='A-D'?'ABCD':perfilAlternativas==='A-E'?'ABCDE':'';
 if(!letters||!(escolha===null||typeof escolha==='string'&&escolha.length===1&&letters.includes(escolha)))return null;
 return {ref:{id,versao,ocorrencia},tentativa,versaoLote,perfilAlternativas,escolha,dica};
}
// The signed V3 snapshot is study data, never evidence of a correct answer.
function guest(input){
 if(!exact(input,['consentimento','revisao','progresso'])||input.consentimento!==true||
    !Number.isSafeInteger(input.revisao)||input.revisao<0)return null;
 const p=input.progresso;
 if(!exact(p,['v','sequencia','rascunhos','historico'])||p.v!==3||
    !Number.isSafeInteger(p.sequencia)||p.sequencia<1||
    ![p.historico,p.rascunhos].every(a=>Array.isArray(a)&&a.length<=160))return null;
 const seen=new Set(),items=[];
 for(const list of [p.historico,p.rascunhos])for(const entry of list){
  const x=draft(entry),done=list===p.historico;
  if(!x||x.tentativa>p.sequencia||seen.has(x.tentativa)||done&&x.escolha===null)return null;
  seen.add(x.tentativa);
  items.push({x,done});
 }
 return items.length?items:null;
}
const matches=(a,b)=>a.versaoLote===b.versaoLote&&a.perfilAlternativas===b.perfilAlternativas&&
 JSON.stringify(a.ref)===JSON.stringify(b.ref);
const progressOrigin=hash=>digestGrant('prepara:progress:origin:v1:'+hash);
const live="CAST((julianday('now')-2440587.5)*86400000 AS INTEGER) < ?";
async function adopt(db,ref,origin,until,expected,items,row,current){
 const conflict={status:409};
 const {revisao,rascunho}=current.body;
 if(expected>revisao)return conflict;
 const entries=await db.prepare(`SELECT origin,draft FROM prepara_qa_historico
  WHERE owner=? AND attempt IN (SELECT value FROM json_each(?))`)
  .bind(ref,JSON.stringify(items.map(({x})=>x.tentativa))).all();
 exigir(entries.success);
 const previous=new Map();
 for(const item of entries.results){
  const x=draft(JSON.parse(item.draft));exigir(x&&x.escolha!==null);
  if(item.origin===origin)previous.set(x.tentativa,x);
  // A matching number from an untraceable or ambiguous source cannot be adopted.
  else if(item.origin==='legacy'||items.some(i=>i.x.tentativa===x.tentativa&&matches(i.x,x)))return conflict;
 }
 let active=rascunho,source=row?.origin??origin;
 const append=[];
 for(const {x,done} of items){
  const old=previous.get(x.tentativa);
  if(old){
   if(!matches(old,x)||done&&old.escolha!==x.escolha||x.dica&&!old.dica)return conflict;
   continue; // A stale guest pause must never reopen a completed attempt.
  }
  if(active&&active.tentativa===x.tentativa){
   if(source!==origin||!matches(active,x)||
      active.escolha!==null&&x.escolha!==null&&active.escolha!==x.escolha)return conflict;
   x.dica ||= active.dica;
   x.escolha ??= active.escolha;
   active=null;
  }
  if(done)append.push(x);
  else{
   if(active)return conflict; // One cursor. Never silently evict a different draft.
   active=x;source=origin;
  }
 }
 if(!append.length&&JSON.stringify(active)===JSON.stringify(rascunho))return current;
 if(expected!==revisao)return conflict;
 const base=Math.max(1,revisao),revision=append.length?base+append.length:revisao+1;
 // D1 batch rolls back on any constraint error. A stale revision or deadline
 // deliberately fails NOT NULL instead of letting the history insert run alone.
 const cursor=db.prepare(`INSERT INTO prepara_qa_progresso(owner,revision,draft,origin)
  VALUES(?,CASE WHEN COALESCE((SELECT revision FROM prepara_qa_progresso WHERE owner=?),0)=?
  AND `+live+` THEN ? END,?,?) ON CONFLICT(owner) DO UPDATE SET
  revision=excluded.revision,draft=excluded.draft,origin=excluded.origin`)
  .bind(ref,ref,revisao,until,revision,JSON.stringify(active),source);
 const events=db.prepare(`INSERT INTO prepara_qa_historico(owner,origin,attempt,revision,draft)
  SELECT ?,?,json_extract(value,'$.tentativa'),?+key+1,value FROM json_each(?)`)
  .bind(ref,origin,base,JSON.stringify(append));
 const [a,b]=await db.batch([cursor,events]);
 exigir(a.success&&a.meta.changes===1&&b.success&&b.meta.changes===append.length);
 return {status:200,body:{revisao:revision,rascunho:active}};
}
function command(o){
 if(!exact(o,['kind','train','position','receipt']))return false;
 if(['current','resume','revoke','start'].includes(o.kind))return o.train===null&&o.position===null&&o.receipt===null;
 if(o.kind==='open')return isUuid(o.train)&&(o.position===0||o.position===1)&&o.receipt===null;
 if(o.kind==='skip')return isUuid(o.train)&&(o.position===0||o.position===1)&&isUuid(o.receipt);
 return false;
}
function view(v){
 if(!v)return no();
 const n=x=>Number.isSafeInteger(x)&&x>=0;
 const s=v.resumo,receipt=v.atual?.recibo??null;
 exigir(isUuid(v.treinoId)&&v.total===items.length&&n(v.cursor)&&v.cursor<=v.total&&
  exact(s,['respondidas','puladas','acertos','erros','semCorrecao'])&&Object.values(s).every(n)&&
  s.respondidas+s.puladas===v.cursor&&s.acertos+s.erros+s.semCorrecao===s.respondidas&&
  (v.estado==='ativo'&&v.cursor<v.total&&v.atual!==null&&v.atual!==undefined&&(receipt===null||isUuid(receipt))||
   v.estado==='concluido'&&v.cursor===v.total&&v.atual===null&&receipt===null));
 return {status:200,body:{train:v.treinoId,position:v.cursor,total:v.total,
   status:v.estado,currentReceipt:receipt,summary:s}};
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
 #boundGrant(hash){
  const g=this.#rows('SELECT g.expires,g.revoked FROM prepara_qa_grant g JOIN prepara_qa_bootstrap b ON b.grant_hash=g.hash WHERE g.hash=?',hash);
  exigir(g.length<=1);
  if(!g.length)return null;
  exigir(Number.isSafeInteger(g[0].expires)&&g[0].expires>=1&&[0,1].includes(g[0].revoked));
  return g[0];
 }
 #grant(hash){return this.#live(this.#boundGrant(hash));}
 // QA-only integrity guard. The two-item path has exactly one fixed
 // operation/lote per dedicated owner, and exposes only OPEN/SKIP.
 // Bound each query to at most one extra row; unknown/extra rows close the
 // authority rather than being ignored by a canonical owner-filtered view.
 #assertLedger(ref){
  const ss=this.#rows('SELECT * FROM treino_sessoes LIMIT 2');
  const es=this.#rows('SELECT * FROM treino_etapas ORDER BY posicao LIMIT 3');
  const ts=this.#rows('SELECT * FROM tentativas LIMIT 3');
  exigir(ss.length<=1&&es.length<=items.length&&ts.length===es.length);
  if(!ss.length){exigir(es.length===0&&ts.length===0);return;}
  const s=ss[0],n=v=>Number.isSafeInteger(v)&&v>=0;
  exigir(s.dono===ref&&isUuid(s.treino)&&s.operacao===op+'-start'&&s.lote==='qa-canonical-v2'&&
   s.plano===JSON.stringify(plan)&&s.ordem===JSON.stringify(items)&&s.total===items.length&&
   n(s.criada)&&n(s.cursor)&&s.cursor<=s.total&&
   (s.estado==='ativo'&&s.cursor<s.total||s.estado==='concluido'&&s.cursor===s.total));
  // Every completed position has one terminal; only the current active
  // position may have an extra opened (nonterminal) stage.
  exigir(es.length===s.cursor||
    (s.estado==='ativo'&&es.length===s.cursor+1));
  const byReceipt=new Map(ts.map(t=>[t.recibo,t]));
  exigir(byReceipt.size===es.length);
  for(let i=0;i<es.length;i++){
   const e=es[i],q=items[i],t=byReceipt.get(e.recibo);
   exigir(q&&e.treino===s.treino&&e.posicao===i&&isUuid(e.recibo)&&t&&
    t.dono===ref&&t.lote===s.lote&&t.operacao===op+'-open-'+i&&e.operacao_abertura===t.operacao&&
    t.item===q.id&&t.versao===q.versao&&t.ocorrencia===q.ocorrencia&&n(t.aberta)&&t.aberta>=s.criada);
   // No answer route exists in QA. A pulo OR a currently open stage must
   // have ALL four answer/correction/event fields NULL, not just digest.
   exigir(t.digest===null&&t.resultado===null&&t.evento===null&&t.respondida===null);
   exigir(e.motivo_pulo===null&&(i<s.cursor?
    e.terminal==='pulo'&&e.operacao_terminal===op+'-skip-'+i&&n(e.terminou)&&e.terminou>=t.aberta:
    i===s.cursor&&s.estado==='ativo'&&e.terminal===null&&e.operacao_terminal===null&&e.terminou===null));
   byReceipt.delete(e.recibo);
  }
  exigir(byReceipt.size===0);
 }
 #core(ref,tag,hash){
  const fenced=fn=>this.#st.transactionSync(()=>{
   exigir(this.#assertOwner(ref,tag)&&this.#grant(hash));
   this.#assertLedger(ref);
   const result=fn();
   exigir(!result||typeof result.then!=='function');
   this.#assertLedger(ref);
   return result;
  });
  const preparar=q=>({get:(...a)=>this.#rows(q,...a)[0],all:(...a)=>this.#rows(q,...a),
    run:(...a)=>{this.#rows(q,...a);return {changes:this.#changes()};}});
  const core=criarOperacoesTentativas({preparar,atomico:fenced,leitura:fenced,novoId:()=>crypto.randomUUID(),
   treino:true,motivoPuloDisponivel:true,fechar:()=>{}});
  return Object.freeze({
   start:()=>mutation(core.iniciarTreino(ref,op+'-start','qa-canonical-v2',plan,items,Date.now())),
   resume:()=>fenced(()=>{
    // The canonical active lookup alone cannot distinguish no session from
    // a completed fixed operation. Stay in the same authorized DO snapshot
    // and never call start as a discovery/read action.
    const active=core.consultarRetomadaTreino(ref);
    if(active){
     exigir(active.treino?.estado==='ativo');
     return view(active.treino);
    }
    const found=this.#rows('SELECT treino FROM treino_sessoes WHERE dono=? AND operacao=?',ref,op+'-start');
    exigir(found.length<=1);
    if(!found.length){
     // An isolated QA owner with orphan ledger rows or a noncanonical
     // completed operation is inconsistent, not an invitation to restart.
     exigir(['treino_sessoes','treino_etapas','tentativas'].every(t=>
      this.#rows('SELECT 1 FROM '+t+' LIMIT 1').length===0));
     return {status:200,body:{status:'sem_treino'}};
    }
    exigir(isUuid(found[0].treino));
    const complete=core.consultarTreino(ref,found[0].treino);
    exigir(complete?.estado==='concluido'&&complete.treinoId===found[0].treino);
    return view(complete);
   }),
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
 // Serialize with revoke. D1 holds guest progress, never grants or scored attempts.
 async progress(ref,tag,hash,expires,kind,input,challengeHash){
  if(!isRef(ref)||!isHash(tag)||!isHash(hash)||!Number.isSafeInteger(expires))return deny();
  const complete=kind==='progress/complete',write=complete||kind==='progress/save';
  const next=write?draft(input?.rascunho):null;
  const importing=kind==='progress/import',snapshot=importing?guest(input):null;
  if(importing){
   if(!isHash(challengeHash))return deny();
   if(!snapshot)return {status:400};
  }else if(write){
   if(!next||!exact(input,['revisao','rascunho'])||!Number.isSafeInteger(input.revisao)||
      input.revisao<0||complete&&next.escolha===null)return {status:400};
  }else if(input!==null||!['progress/resume','progress/history'].includes(kind))return {status:400};
  return this.ctx.blockConcurrencyWhile(async()=>{
   try{
    const g=this.#st.transactionSync(()=>this.#assertOwner(ref,tag)?this.#boundGrant(hash):null);
    if(!this.#live(g)||expires<=Date.now())return deny();
    let until=Math.min(expires,g.expires);
    if(importing){
     // Only the currently admitted key can consent using its own fresh challenge.
     const [b]=this.#rows('SELECT expires FROM prepara_qa_bootstrap WHERE grant_hash=? AND challenge_hash=? AND used=1',hash,challengeHash);
     if(!b||b.expires<=Date.now())return deny();
     until=Math.min(until,b.expires);
    }
    const db=this.env.QA_D1.withSession('first-primary');
    if(kind==='progress/history'){
     const rows=await db.prepare('SELECT revision,draft FROM prepara_qa_historico WHERE owner=? ORDER BY revision DESC LIMIT 160')
       .bind(ref).all();
     exigir(rows.success);
     const historico=rows.results.map(r=>{
      const x=draft(JSON.parse(r.draft));
      exigir(Number.isSafeInteger(r.revision)&&r.revision>1&&x&&x.escolha!==null);
      return {revisao:r.revision,...x};
     });
     if(Date.now()>=until||!this.#grant(hash))return deny();
     return {status:200,body:{proveniencia:'convidado_nao_verificado',historico}};
    }
    const row=await db.prepare('SELECT revision,draft,origin FROM prepara_qa_progresso WHERE owner=?').bind(ref).first();
    if(Date.now()>=until)return deny();
    const revisao=row?row.revision:0,rascunho=row?draft(JSON.parse(row.draft)):null;
    if(row)exigir(Number.isSafeInteger(revisao)&&revisao>0&&(row.origin==='legacy'||isHash(row.origin))&&
      (rascunho||row.draft==='null'));
    const current={status:200,body:{revisao,rascunho}};
    if(importing){
     const result=await adopt(db,ref,await progressOrigin(hash),until,input.revisao,snapshot,row,current);
     return Date.now()<until&&this.#grant(hash)?result:deny();
    }
    if(!next)return current;
    const json=JSON.stringify(next),same=json===JSON.stringify(rascunho);
    if(complete){
     // A retry may acknowledge the identical terminal event, never a stale edit.
     if(!rascunho&&input.revisao+1===revisao){
      const done=await db.prepare('SELECT draft FROM prepara_qa_historico WHERE owner=? AND revision=?')
        .bind(ref,revisao).first();
      if(Date.now()>=until)return deny();
      if(done?.draft===json)return current;
     }
     if(input.revisao!==revisao||!same)return {status:409};
     // Both statements run in a single D1 transaction. Copy only the stored
     // version, then clear the cursor iff that exact event is now durable.
     const [added,cleared]=await db.batch([
      db.prepare(`INSERT INTO prepara_qa_historico(owner,origin,attempt,revision,draft)
        SELECT owner,origin,?,revision+1,draft FROM prepara_qa_progresso
        WHERE owner=? AND revision=? AND draft=? AND `+live+' ON CONFLICT DO NOTHING')
        .bind(next.tentativa,ref,revisao,json,until),
      db.prepare(`UPDATE prepara_qa_progresso SET draft='null',revision=revision+1
        WHERE owner=? AND revision=? AND draft=? AND EXISTS(
         SELECT 1 FROM prepara_qa_historico WHERE owner=? AND origin=? AND revision=? AND draft=?)`)
        .bind(ref,revisao,json,ref,row.origin,revisao+1,json)
     ]);
     if(Date.now()>=until||!this.#grant(hash))return deny();
     exigir(added.success&&cleared.success&&added.meta.changes===cleared.meta.changes);
     if(added.meta.changes!==1)return {status:409};
     return {status:200,body:{revisao:revisao+1,rascunho:null}};
    }
    if(input.revisao+1===revisao&&same)return current;
    if(input.revisao!==revisao)return {status:409};
    const continuing=rascunho&&rascunho.tentativa===next.tentativa;
    if(continuing&&(!matches(rascunho,next)||rascunho.dica&&!next.dica))return {status:409};
    // Bind once to the initiating grant. A second device keeps the original
    // scope. No client origin, cookie digest or device identifier in the DTO.
    const origin=continuing?row.origin:await progressOrigin(hash);
    const unused="NOT EXISTS(SELECT 1 FROM prepara_qa_historico WHERE owner=? AND origin IN (?,'legacy') AND attempt=?)";
    const stmt=row?
     db.prepare('UPDATE prepara_qa_progresso SET revision=revision+1,draft=?,origin=? WHERE owner=? AND revision=? AND '+live+' AND '+unused)
       .bind(json,origin,ref,revisao,until,ref,origin,next.tentativa):
     db.prepare('INSERT INTO prepara_qa_progresso(owner,revision,draft,origin) SELECT ?,1,?,? WHERE '+live+' AND '+unused+' ON CONFLICT DO NOTHING')
       .bind(ref,json,origin,until,ref,origin,next.tentativa);
    const result=await stmt.run();
    if(Date.now()>=until||!this.#grant(hash))return deny();
    exigir(result.success);
    if(result.meta.changes===0)return {status:409};
    exigir(result.meta.changes===1);
    return {status:200,body:{revisao:revisao+1,rascunho:next}};
   }catch{return unavailable();}
  });
 }
 async execute(ref,tag,hash,o){
  if(!isRef(ref)||!isHash(tag)||!isHash(hash)||!command(o))return deny();
  try{
   const r=this.#st.transactionSync(()=>{
    if(!this.#assertOwner(ref,tag))return deny();
    // Revocation acknowledgement is idempotent ONLY for the exact known
    // grant bound to the verified owner. A foreign, unknown or merely expired
    // (unrevoked) cookie cannot receive confirmation or cause a change.
    if(o.kind==='revoke'){
     const row=this.#boundGrant(hash);
     if(!row)return deny();
     if(row.revoked===1)return {status:204,clear:true};
     if(!this.#live(row))return deny();
     this.#rows('UPDATE prepara_qa_grant SET revoked=1 WHERE hash=? AND revoked=0',hash);
     exigir(this.#changes()===1&&this.#boundGrant(hash)?.revoked===1);
     return {status:204,clear:true};
    }
    // Other operations still require the same live, owner-bound grant within
    // the SAME authority storage and synchronous transaction.
    if(!this.#grant(hash))return deny();
    // Admission readback is independent of the pedagogical ledger. It does not
    // create a session, inspect training, reissue a cookie or extend a grant.
    if(o.kind==='current')return {status:200,body:{status:'admissao_confirmada'}};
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
