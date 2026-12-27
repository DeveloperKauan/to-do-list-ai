// Composição de autoridades SOMENTE em workerd local, sem entrypoint real.
import {DurableObject} from 'cloudflare:workers';
import {abrirTentativasDOFixture,MODO_DO_FIXTURE,MODO_DO_COMPOSICAO_FIXTURE} from '../../servidor/tentativas-do-fixture.mjs';
import {criarVerificadorAccessFixture,perfilFixture as perfil} from './autoridade-access-fixture.mjs';

const MODO='somente-qa-jose-grant-do-v1';
const REF=/^qa-[a-f0-9]{64}$/u,HASH=/^[a-f0-9]{64}$/u;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const SLOTS=Object.freeze({'fixture-a1':'a','fixture-a2':'a','fixture-b1':'b'});
const DONOS=Object.freeze({a:'fixture-aluno-a',b:'fixture-aluno-b'});
const ACOES=new Set(['admitir','iniciar','retomar','consultar','abrir','pular','revogar','revogar-falha-fixture']);
const COM_ALVO=new Set(['consultar','abrir','pular']);
const plano=Object.freeze({prova:'Fixture autoral',edicao:2025,trilha:Object.freeze({disciplina:'Fixture',assunto:'Fixture',habilidade:'Fixture'}),segundos:600});
const ordem=Object.freeze([{id:'fixture-q1',versao:'v1',ocorrencia:'fixture-oc1',segundos:100},{id:'fixture-q2',versao:'v1',ocorrencia:'fixture-oc2',segundos:120}].map(Object.freeze));
const negado=Object.freeze({estado:'negado_fixture'});
const inconclusivo=Object.freeze({estado:'inconclusivo_fixture'});
const indisponivel=Object.freeze({estado:'indisponivel_fixture'});
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const hashGrant=async raw=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))));
const exigir=x=>{if(!x)throw Error('composição fixture incompatível');};
const campos=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const refValida=x=>typeof x==='string'&&REF.test(x);
const hashValido=x=>typeof x==='string'&&HASH.test(x);
const inteiro=x=>Number.isSafeInteger(x)&&x>=0;
function config(env){
 const c=env.QA_CONFIG;
 exigir(campos(c,['modo','agora','chavesPublicas','hmac'])&&c.modo===MODO&&
  inteiro(c.agora)&&c.agora>=1800000000&&c.agora<=1800000300&&
  Array.isArray(c.hmac)&&c.hmac.length===32&&c.hmac.every(x=>inteiro(x)&&x<=255)&&Array.isArray(c.chavesPublicas));
 return c;
}
function estadoConcessoes(grants,devices){
 exigir(Array.isArray(grants)&&grants.length<=3&&Array.isArray(devices)&&devices.length===3);
 const s={a:null,b:null,grants},slots=new Set(),hashes=new Set();
 for(const g of grants){
  exigir(campos(g,['slot','ref','hash','expira','revogada'])&&Object.hasOwn(SLOTS,g.slot)&&
   refValida(g.ref)&&hashValido(g.hash)&&inteiro(g.expira)&&g.expira>=1&&
   (g.revogada===0||g.revogada===1)&&!slots.has(g.slot)&&!hashes.has(g.hash));
  const lado=SLOTS[g.slot];exigir(s[lado]===null||s[lado]===g.ref);s[lado]=g.ref;
  slots.add(g.slot);hashes.add(g.hash);
 }
 exigir(s.a===null||s.b===null||s.a!==s.b);
 for(const [slot,lado] of Object.entries(SLOTS)){
  const d=devices.find(x=>x.dispositivo===slot),g=grants.find(x=>x.slot===slot);
  exigir(d&&d.dono===DONOS[lado]&&d.geracao===1&&d.vigente===(g?.revogada===1?0:1));
 }
 return s;
}
function prova(g){return Object.freeze({dispositivo:g.slot,dono:DONOS[SLOTS[g.slot]],geracao:1});}
function leitura(v){
 if(!v)return indisponivel;
 return {estado:'leitura_fixture',treinoId:v.treino.treinoId,cursor:v.treino.cursor,
  situacao:v.treino.estado,reciboAtual:v.treino.atual?.recibo??null,resumo:v.treino.resumo};
}
function mutacao(v){
 if(v.situacao==='indisponivel')return indisponivel;
 return {estado:'mutacao_fixture',situacao:v.situacao,treinoId:v.treino?.treinoId??null,
  cursor:v.treino?.cursor??null,recibo:v.recibo??null,resumo:v.treino?.resumo??null};
}

// A única classe privada do cenário. O namespace fica no harness local.
// A tabela de concessão pertence ao MESMO SQLite/DO que o ledger/fence canônico.
// Nenhum SQL/insert/owner arbitrário é aceito no RPC.
export class PreparaComposicaoAutoridadeFixtureDO extends DurableObject {
 #st;#lab;#agora;
 constructor(ctx,env){
  super(ctx,env);this.#st=ctx.storage;this.#agora=config(env).agora;
  // Modo e DDL próprios. O adapter recusa outro schema em vez de migrar.
  this.#lab=abrirTentativasDOFixture({modo:MODO_DO_COMPOSICAO_FIXTURE,storage:this.#st});
  this.#st.transactionSync(()=>this.#ler());
 }
 async fetch(){return new Response(null,{status:404});}
 #rows(q,...a){return this.#st.sql.exec(q,...a).toArray();}
 #mudouUma(){exigir(this.#rows('SELECT changes() AS n')[0]?.n===1);}
 #ler(){
  return estadoConcessoes(
   this.#rows('SELECT dispositivo AS slot,titular_ref AS ref,hash,expira,revogada FROM prepara_do_fixture_concessoes'),
   this.#rows('SELECT dispositivo,dono,geracao,vigente FROM prepara_do_fixture_dispositivos'));
 }
 // Emissão explícita da concessão; somente RPC a partir do Worker já
 // verificado. Três slots descartáveis, alocação interna jamais do cliente.
 async admitir(ref){
  if(!refValida(ref))return negado;
  const raw=hex(crypto.getRandomValues(new Uint8Array(32))),hash=await hashGrant(raw);
  const r=this.#st.transactionSync(()=>{
   const s=this.#ler();let lado=['a','b'].find(x=>s[x]===ref);
   if(!lado)lado=['a','b'].find(x=>s[x]===null);
   if(!lado)return negado;
   const slot=Object.keys(SLOTS).find(k=>SLOTS[k]===lado&&!s.grants.some(g=>g.slot===k));
   if(!slot||s.grants.some(g=>g.hash===hash))return negado;
   const expira=this.#agora+60;
   this.#rows('INSERT INTO prepara_do_fixture_concessoes(hash,titular_ref,dispositivo,expira,revogada) VALUES(?,?,?,?,0)',hash,ref,slot,expira);
   this.#mudouUma();this.#ler();
   // Retorno do segredo bruto ocorre só uma vez à fixture chamadora.
   return {estado:'admitida_fixture',concessao:raw,expira};
  });
  await this.#lab.sincronizar();return r;
 }
 async executar(ref,hash,acao,alvo){
  if(!refValida(ref)||!hashValido(hash)||!ACOES.has(acao)||acao==='admitir'||
   (COM_ALVO.has(acao)?typeof alvo!=='string'||!UUID.test(alvo):alvo!==null))return negado;
  let r;
  try{
   r=this.#st.transactionSync(()=>{
    // Revalidar hash, subject, validade, revogação na mesma transação em
    // que o adapter aplica seu fence SQL. Nenhum await entre check e core.
    const s=this.#ler(),g=s.grants.find(x=>x.hash===hash&&x.ref===ref);
    if(!g||g.revogada===1||g.expira<=this.#agora)return negado;
    const p=prova(g),core=this.#lab.comDispositivo(p);
    if(acao==='revogar'||acao==='revogar-falha-fixture'){
     exigir(this.#lab.revogarDispositivo(p)==='revogada_fixture');
     this.#rows('UPDATE prepara_do_fixture_concessoes SET revogada=1 WHERE hash=? AND titular_ref=? AND revogada=0',hash,ref);
     this.#mudouUma();this.#ler();
     // Contraprova sintética: rollback da concessão e fence juntos.
     if(acao==='revogar-falha-fixture')throw Error('rollback-concessao-fixture');
     return {estado:'revogada_fixture'};
    }
    const t=1000000;
    switch(acao){
     case 'iniciar':return mutacao(core.iniciarTreino('fixture-composicao-inicio','fixture-lote',plano,ordem,t));
     case 'retomar':return leitura(core.consultarRetomadaTreino());
     case 'consultar':return leitura(core.consultarRetomadaTreino(alvo));
     case 'abrir':return mutacao(core.abrirAtividadeTreino(alvo,0,'fixture-composicao-abertura',t+1));
     case 'pular':{
      const v=core.consultarRetomadaTreino(alvo);
      if(!v||v.treino.cursor!==0||!v.treino.atual?.recibo)return indisponivel;
      return mutacao(core.terminarAtividadeTreino(alvo,0,v.treino.atual.recibo,'fixture-composicao-pulo','pulo',t+2));
     }
     default:return negado;
    }
   });
   await this.#lab.sincronizar();return r;
  }catch(e){
   // Nunca divulgar SQL, erros internos ou identidade. O escritor canônico
   // usa o fence de dispositivo também na própria transação aninhada.
   return e?.message==='sessao_fixture_indisponivel'?negado:inconclusivo;
  }
 }
}

// Contraprovas em namespaces sintéticos apartados, só binding local do driver.
// Não há rota no Worker para estas operações de catálogo.
export class PreparaComposicaoSchemaFixtureDO extends DurableObject {
 async fetch(r){
  const tipo=new URL(r.url).pathname.slice('/__qa/schema-'.length);
  if(r.url!=='https://prepara-schema-fixture.invalid/__qa/schema-'+tipo||r.method!=='POST'||
   !['original','composicao','extra','kv'].includes(tipo)||!await vazio(r))return new Response(null,{status:404});
  return Response.json(this.#provar(tipo));
 }
 #provar(tipo){
  const st=this.ctx.storage;
  const primeiro=tipo==='original'?MODO_DO_FIXTURE:MODO_DO_COMPOSICAO_FIXTURE;
  const segundo=tipo==='original'?MODO_DO_COMPOSICAO_FIXTURE:tipo==='composicao'?MODO_DO_FIXTURE:MODO_DO_COMPOSICAO_FIXTURE;
  abrirTentativasDOFixture({modo:primeiro,storage:st});
  if(tipo==='extra')st.sql.exec('CREATE TABLE schema_extra_fixture(x INTEGER) STRICT').toArray();
  if(tipo==='kv')st.kv.put('fixture-extra',true);
  const vista=()=>JSON.stringify(st.sql.exec("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' AND type IN ('table','index','view','trigger') ORDER BY name").toArray());
  const antes=vista();
  let recusou=false;try{abrirTentativasDOFixture({modo:segundo,storage:st});}catch(e){recusou=e?.message==='SQLite DO fixture incompatível';}
  const depois=vista();
  return {recusou,inalterado:antes===depois,objetos:JSON.parse(depois).length};
 }
}

const resposta=(body,status)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function vazio(r){
 const len=r.headers.get('content-length');
 if(len!==null&&len!=='0')return false;
 if(r.body){
  const leitor=r.body.getReader();
  try{for(;;){const p=await leitor.read();if(p.done)break;if(p.value?.byteLength){await leitor.cancel();return false;}}}
  finally{leitor.releaseLock();}
 }
 return true;
}
export default {async fetch(r,env){
 // Fixture deliberadamente estreita; sem assets, bindings externos,
 // cookies, identity real, rota de app, upload, body ou cobrança.
 if(r.url!==perfil.origem+perfil.rota||r.method!=='POST'||r.headers.get('Origin')!==perfil.origem)return resposta(negado,404);
 try{
  if(!await vazio(r))return resposta(negado,404);
  const acao=r.headers.get('X-Prepara-Fixture-Acao'),alvo=r.headers.get('X-Prepara-Fixture-Treino');
  if(!ACOES.has(acao)||(COM_ALVO.has(acao)?!alvo||!UUID.test(alvo):alvo!==null))return resposta(negado,404);
  const cfg=config(env);
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(cfg.hmac),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const v=criarVerificadorAccessFixture({chavesPublicas:cfg.chavesPublicas,chaveHmac:key,dataAgora:new Date(cfg.agora*1000)});
  // O Workerd representa POST vazio por stream. Após checagem sem bytes,
  // manter URL/método/headers originais; nenhum claim substituído.
  const auth=await v(new Request(r.url,{method:r.method,headers:r.headers}));
  if(auth.estado!=='autorizado_fixture')return resposta(negado,403);
  const raw=r.headers.get('X-Prepara-Fixture-Concessao');
  if(acao==='admitir'?raw!==null:!hashValido(raw))return resposta(negado,403);
  const ns=env.QA_DO_COMPOSICAO,stub=ns.get(ns.idFromName('prepara-composicao-fixture-v1'));
  // A referência derivada do JWT nunca passa pelo cliente; o raw não
  // cruza a fronteira para executar, apenas seu digest.
  const resultado=acao==='admitir'?await stub.admitir(auth.titularRef):
    await stub.executar(auth.titularRef,await hashGrant(raw),acao,alvo);
  return resposta(resultado,resultado.estado==='negado_fixture'?403:resultado.estado==='inconclusivo_fixture'?503:200);
 }catch{return resposta(inconclusivo,503);}
}};
