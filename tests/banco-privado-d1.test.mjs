import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {criarConsultaBancoPrivado} from '../servidor/banco-privado-local.mjs';
import {criarConsultaBancoPrivadoD1} from '../servidor/banco-privado-d1.mjs';
import {fixture} from './banco-privado-imagens-fixture.mjs';

const A='RESPOSTA_MODELO_AUTORAL_GO',P='GABARITO_PUBLICADO_FINALIDADE_NAO_CONFIRMADA',src='a'.repeat(64);
const consulta=(c,p)=>c(new URLSearchParams(p));
function banco(comResposta=true){
 const d=fixture({comImagens:false});
 d.exec("INSERT INTO provas VALUES('en','ENEM',2027,2027,NULL,NULL,1,'AZUL',NULL,NULL,26),('fv','FUVEST',2027,2026,NULL,1,1,'V1',NULL,NULL,1)");
 const put=d.prepare("INSERT INTO questoes VALUES(?,?,?,NULL,?,?,NULL,'HOLD',?,'PROMPT SINTÉTICO',NULL,NULL,NULL,?,NULL,0,0,0,0)");
 put.run('e1','en',1,'Arte','Expressão','FATUAL_HOLD','Solução A');
 put.run('e2','en',2,'Artes','Expressão','TEXTO_PRIVADO_HOLD_DECLARADO','Solução B');
 put.run('e3','en',3,'Matemática','Estati\u0301stica','FATUAL_HOLD',null);
 put.run('e4','en',4,'Matemática','Probabilidade','PEDAGOGIA_HOLD_SEM_ENUNCIADO',null);
 put.run('e5','en',5,'Matemática','Reserva','ANULADA_HOLD','SEGREDO_RESERVA');
 put.run('e6','en',6,'Matemática','Condição','CONDICIONAL_HOLD','Explicação');
 put.run('e7','en',7,'Matemática','Teste','FATUAL_HOLD','Explicação');
 put.run('f1','fv',1,'Arte','Expressão','META_HOLD',null);
 for(let i=8;i<=26;i++)put.run('e'+i,'en',i,'Matemática','Razão','META_HOLD',null);
 const add=d.prepare('INSERT INTO alternativas VALUES(?,?,?)');
 for(const id of ['q1','e1','e2','e3','e4','e6','e7']){
  add.run(id,'A','3/2 — https://privado.invalid/x');
  add.run(id,'B','área de 2π cm²\ntexto inventado');
 }
 if(!comResposta)return d;
 d.exec("CREATE TABLE fontes(questao_id TEXT NOT NULL,snapshot_sha256 TEXT NOT NULL,referencia_json TEXT); CREATE TABLE respostas(questao_id TEXT NOT NULL,tipo TEXT NOT NULL,letra TEXT NOT NULL,representacao TEXT NOT NULL,fonte_sha256 TEXT NOT NULL,opcoes_sha256 TEXT,autoridade_json TEXT NOT NULL,publicado INTEGER,treino INTEGER,pontuavel INTEGER,PRIMARY KEY(questao_id,tipo)) STRICT");
 const resp=d.prepare("INSERT INTO respostas VALUES(?,?,?,?,?,?,?,0,0,?)");
 const digest=id=>createHash('sha256').update(JSON.stringify(d.prepare('SELECT rotulo,texto FROM alternativas WHERE questao_id=? ORDER BY rotulo').all(id))).digest('hex');
 for(const id of ['q1','e1','e3','e6','e7'])d.prepare("INSERT INTO fontes VALUES(?,?,'SENTINELA_FONTE')").run(id,src);
 const auth='{"validade":"PRELIMINAR_NAO_DEFINITIVA","segredo":"SENTINELA_INTERNA"}';
 resp.run('q1',A,'B','FATUAL_HOLD',src,digest('q1'),'{}',0);
 resp.run('q1',P,'A','PEDAGOGIA_HOLD_SEM_ENUNCIADO',src,null,'{}',0);
 resp.run('e1',A,'B','FATUAL_HOLD',src,digest('e1'),'{}',0);
 resp.run('e2',P,'A','TEXTO_PRIVADO_HOLD_DECLARADO',src,null,auth,0);
 resp.run('e3',A,'A','FATUAL_HOLD',src,digest('e3'),'{}',0);
 resp.run('e4',P,'B','PEDAGOGIA_HOLD_SEM_ENUNCIADO',src,null,'{"validade":"DEFINITIVO_INVENTADO"}',0);
 resp.run('e5',P,'A','ANULADA_HOLD',src,null,'{}',0);
 resp.run('e6',A,'B','CONDICIONAL_HOLD',src,digest('e6'),'{}',0);
 resp.run('e7',A,'B','FATUAL_HOLD',src,digest('e7'),'{}',0);
 d.prepare("UPDATE alternativas SET texto='opção alterada' WHERE questao_id='e7' AND rotulo='B'").run();
 return d;
}
const listas=[{}, {offset:'24'}, {exame:'ENEM',q:'ESTATÍSTICA'}, {q:'razao',offset:'2'},
 {exame:'ENEM',disciplina:'Arte'}, {disciplina:'Artes'}, {exame:'FUVEST',disciplina:'Arte'},
 {q:'Artes'}, {edicao:'2027',dia:'1',variante:'AZUL'}, {q:'SOLUÇÃO A'},{disciplina:"' OR 1=1"}].map(x=>({acao:'listar',...x}));
const detalhes=['q1','q2','q3','q4','e1','e2','e3','e4','e5','e6','e7','f1'].map(id=>({acao:'detalhe',id}));
const solucoes=['q1','e1','e2','e3','e4','e6','e7'].map(id=>({acao:'resolucao',id})).concat({acao:'resolucao',id:'q1',alinea:'q1-b'});
const negativas=[{acao:'detalhe',id:'inexistente'},{acao:'resolucao',id:'e5'},
 {acao:'resolucao',id:'q1',alinea:'q2-a'},{acao:'resposta',id:'q1'},{acao:'imagem',id:'q1'},
 {acao:'listar',offset:'-1'},{acao:'resolucao',id:'q1',fonte:'x'}];

async function verificar(d,call){
 const local=criarConsultaBancoPrivado(d);
 for(const p of [...listas,...detalhes,...solucoes]){
  const r=await call(p);
  assert.deepEqual(r,JSON.parse(JSON.stringify(consulta(local,p))),JSON.stringify(p));
  assert.doesNotMatch(JSON.stringify(r),/SENTINELA|privado\.invalid|SEGREDO_RESERVA|DEFINITIVO_INVENTADO|fonte_sha256|opcoes_sha256|busca_chave|pontuavel/);
  if(p.acao!=='resolucao')assert.doesNotMatch(JSON.stringify(r),/"letra"|"resposta"|"solucao"|"erro_comum"/);
  assert.deepEqual(r.imagens??[],[]);
 }
 for(const p of negativas)await assert.rejects(()=>call(p),e=>[400,404].includes(e.status));
 assert.deepEqual((await call({acao:'resolucao',id:'q1'})).resposta,{tipo:A,letra:'B',validade:'MODELO_AUTORAL_NAO_OFICIAL'});
 assert.deepEqual((await call({acao:'resolucao',id:'e2'})).resposta,{tipo:P,letra:'A',validade:'PRELIMINAR_NAO_DEFINITIVA'});
 assert.deepEqual((await call({acao:'resolucao',id:'e4'})).resposta,{tipo:P,letra:'B',validade:'DEFINITIVIDADE_NAO_CONFIRMADA'});
 assert.equal((await call({acao:'detalhe',id:'e3'})).resolucao_disponivel,true);
 assert.equal((await call({acao:'resolucao',id:'e7'})).resposta,null);
}

// Shim assíncrono de contrato D1 para execução sem escrita/porta.
function shim(d){
 const sql=[];
 return {sql,prepare(s){
  assert.match(s,/^SELECT /);assert.doesNotMatch(s,/SELECT \*|\bdados\b|FROM imagens/);
  sql.push(s);return {s,args:[],bind(...args){return {s,args};}};
 },async batch(stmts){return stmts.map(({s,args})=>({success:true,results:d.prepare(s).all(...args)}));}};
}
test('D1 async compartilha filtros/DTO e só lê letra quando resolução é explícita',async()=>{
 const d=banco(),db=shim(d),c=criarConsultaBancoPrivadoD1(db);
 try{
  await consulta(c,{acao:'detalhe',id:'q1'});
  assert.ok(db.sql.some(s=>s.includes('SELECT r.opcoes_sha256 FROM respostas')));
  assert.ok(!db.sql.some(s=>s.includes('SELECT r.tipo,r.letra')));
  await verificar(d,p=>consulta(c,p));
  await assert.rejects(()=>c(new URLSearchParams('acao=listar&exame=ENEM&exame=FUVEST')),e=>e.status===400);
  const old=banco(false);try{
   const co=criarConsultaBancoPrivadoD1(shim(old));
   assert.equal((await consulta(co,{acao:'resolucao',id:'q1'})).resposta,null);
   old.exec("UPDATE questoes SET pontuavel=1 WHERE id='q1'");
   await assert.rejects(()=>consulta(co,{acao:'listar'}),e=>e.status===409);
  }finally{old.close();}
 }finally{d.close();}
});

// Bancada local opcional: Worker + D1 reais, exclusivamente a fixture inventada.
// PREPARA_D1_TOOLCHAIN aponta ao package.json local que contém Miniflare/esbuild.
test('Workerd/D1 local: paridade do mesmo módulo, fixture sintética, zero egress',{skip:!process.env.PREPARA_D1_TOOLCHAIN},async()=>{
 const d=banco(),tl=createRequire(process.env.PREPARA_D1_TOOLCHAIN),{build}=tl('esbuild'),{Miniflare,convertV4MiniflareOptions}=tl('miniflare');
 const b=await build({stdin:{contents:`import {criarConsultaBancoPrivadoD1} from './banco-privado-d1.mjs';
 export default {async fetch(r,env){
  const u=new URL(r.url);
  if(r.method!=='GET'||u.pathname!=='/__qa/banco'||r.headers.get('X-Sintetico')!=='1')return new Response(null,{status:404});
  try{return Response.json(await criarConsultaBancoPrivadoD1(env.TEST_DB)(u.searchParams),{headers:{'Cache-Control':'no-store'}});}
  catch(e){return Response.json({erro:'consulta_indisponivel'},{status:[400,404,409].includes(e?.status)?e.status:503,headers:{'Cache-Control':'no-store'}});}
 }};`,resolveDir:fileURLToPath(new URL('../servidor/',import.meta.url))},bundle:true,format:'esm',platform:'browser',write:false});
 let egress=0;
 const mf=new Miniflare({...convertV4MiniflareOptions({name:'prepara-banco-d1-sintetico',modules:true,script:b.outputFiles[0].text,
  compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,d1Databases:{TEST_DB:'prepara-banco-fixture-only'},
  outboundService:()=>{egress++;return new Response(null,{status:503});}}),telemetry:{enabled:false}});
 try{
  const db=await mf.getD1Database('TEST_DB');
  const schema=d.prepare("SELECT name,sql,type FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all();
  await db.batch(schema.map(s=>db.prepare(s.sql)));
  for(const {name,type} of schema){
   if(type!=='table')continue;
   const rows=d.prepare('SELECT * FROM '+name).all(); // somente fixture sintética
   if(rows.length)await db.batch(rows.map(row=>db.prepare('INSERT INTO '+name+' VALUES('+Object.keys(row).map(()=>'?').join(',')+')').bind(...Object.values(row))));
  }
  async function call(p){
   const r=await mf.dispatchFetch('https://prepara-synthetic.invalid/__qa/banco?'+new URLSearchParams(p),{headers:{'X-Sintetico':'1'}});
   assert.equal(r.headers.get('Cache-Control'),'no-store');
   const data=await r.json();if(r.status!==200)throw Object.assign(Error(data.erro),{status:r.status});
   return data;
  }
  await verificar(d,call);
  assert.equal(egress,0);
 }finally{d.close();await mf.dispose();}
});
