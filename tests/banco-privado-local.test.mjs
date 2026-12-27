import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync,chmodSync,rmSync,readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { criarConsultaBancoPrivado,criarHandlerBancoPrivado,iniciarBancoPrivado } from '../servidor/banco-privado-local.mjs';

function fixture(caminho=':memory:'){
 const db=new DatabaseSync(caminho);
 db.exec("CREATE TABLE provas(id TEXT PRIMARY KEY,exame TEXT,edicao INTEGER,ano_aplicacao INTEGER,data_aplicacao TEXT,fase INTEGER,dia INTEGER,variante TEXT,area TEXT,grupo TEXT,nominal_caderno INTEGER);"+
 "CREATE TABLE questoes(id TEXT PRIMARY KEY,prova_id TEXT,posicao INTEGER,idioma TEXT,disciplina TEXT,tema TEXT,habilidade TEXT,estado_origem TEXT,tipo_representacao TEXT,autoridade_json TEXT,prompt TEXT,como_comecar TEXT,dica1 TEXT,dica2 TEXT,solucao TEXT,erro_comum TEXT,observacao TEXT,contexto_json TEXT,complemento_json TEXT,estado_direitos TEXT,literalidade TEXT,publicado INTEGER,treino INTEGER,pontuavel INTEGER,qa_liberacao INTEGER);"+
 "CREATE TABLE alternativas(questao_id TEXT,rotulo TEXT,texto TEXT); CREATE TABLE alineas(id TEXT PRIMARY KEY,questao_id TEXT,rotulo TEXT,prompt TEXT,como_comecar TEXT,dica1 TEXT,dica2 TEXT,solucao TEXT,erro_comum TEXT,criterios_json TEXT,autoridade_json TEXT,complemento_json TEXT,observacao TEXT);"+
 "CREATE TABLE fontes(chave TEXT); INSERT INTO fontes VALUES('FONTE_PRIVADA_SENTINELA');"+
 "CREATE VIEW v_questoes AS SELECT q.*,p.exame,p.edicao,p.ano_aplicacao,p.data_aplicacao,p.fase,p.dia,p.variante,p.area,p.grupo,p.nominal_caderno FROM questoes q JOIN provas p ON p.id=q.prova_id;");
 db.exec("INSERT INTO provas VALUES('u-f1','UNICAMP',2027,2026,NULL,1,1,'QY',NULL,NULL,3),('u-f2','UNICAMP',2027,2026,NULL,2,2,'CET',NULL,NULL,2),('e-d1','ENEM',2026,2026,NULL,NULL,1,'AZUL',NULL,NULL,26)");
 const put=db.prepare("INSERT INTO questoes(id,prova_id,posicao,disciplina,tema,estado_origem,tipo_representacao,prompt,como_comecar,dica1,dica2,solucao,erro_comum,autoridade_json,observacao,contexto_json,complemento_json,estado_direitos,literalidade,publicado,treino,pontuavel,qa_liberacao) VALUES(?,?,?,'Matemática',?,'HOLD',?,?,?,?,?,?,?,'AUTORIDADE_PRIVADA_SENTINELA','OBS_PRIVADA_SENTINELA','CONTEXTO_PRIVADO_SENTINELA','COMP_PRIVADO_SENTINELA','NAO_CONFIRMADO','NAO_ATESTADA_OU_TRANSFERIDA',0,0,0,0)");
 put.run('u1','u-f1',1,'Razão','FATUAL_HOLD','Exemplo fictício com <b>texto</b>.','Divida as quantidades.','Dica ilustrativa 1','Dica ilustrativa 2','SOLUÇÃO FICTÍCIA A https://example.invalid/fonte','Erro A');
 put.run('u2','u-f1',2,'Documental','META_HOLD','RESERVA NÃO MOSTRAR',null,null,null,'SEGREDO RESERVA',null);
 put.run('u3','u-f1',3,'Condicionado','CONDICIONAL_HOLD',null,'Raciocínio condicionado',null,null,'SOLUÇÃO CONDICIONAL',null);
 put.run('u4','u-f2',1,'Álgebra','PEDAGOGIA_HOLD_SEM_ENUNCIADO',null,'Apoio F2',null,null,null,null);
 put.run('u5','u-f2',2,'Visual','VISUAL_HOLD',null,null,null,null,null,null);
 for(let i=1;i<=26;i++)put.run('e'+i,'e-d1',i,'Razão',i===1?'PEDAGOGIA_HOLD_SEM_ENUNCIADO':'META_HOLD',null,i===1?'Começo Enem':null,null,null,i===1?'SOLUÇÃO ENEM':null,null);
 db.exec("INSERT INTO alternativas VALUES('u1','A','8'),('u1','B','9'),('u3','A','NÃO MOSTRAR OPÇÃO');"+
 "INSERT INTO alineas VALUES('u4-a','u4','a',NULL,'Apoio a','Dica a',NULL,'SOLUÇÃO A ALÍNEA','Erro alínea','CRITÉRIO PRIVADO SENTINELA','AUTORIDADE FILHO','COMP FILHO','OBS FILHO'),('u4-b','u4','b','Descreva o modelo',NULL,NULL,NULL,'SOLUÇÃO B ALÍNEA',NULL,NULL,NULL,NULL,NULL)");
 return db;
}
const parametros=o=>new URLSearchParams(o);
const chamar=(c,o)=>c(parametros(o));
const semPrivado=o=>assert.doesNotMatch(JSON.stringify(o),/FONTE_PRIVADA_SENTINELA|AUTORIDADE_PRIVADA_SENTINELA|OBS_PRIVADA_SENTINELA|CONTEXTO_PRIVADO_SENTINELA|COMP_PRIVADO_SENTINELA|CRITÉRIO PRIVADO|AUTORIDADE FILHO|COMP FILHO|OBS FILHO|example\.invalid|SEGREDO RESERVA|NÃO MOSTRAR OPÇÃO/);

test('SQL direto: filtros, paginação, identidade, consulta sem escrita',()=>{
 const d=fixture();try{
  const c=criarConsultaBancoPrivado(d);
  const l=chamar(c,{acao:'listar'});assert.equal(l.total,31);assert.equal(l.linhas.length,24);assert.equal(l.facetas.exame.length,2);semPrivado(l);
  assert.doesNotMatch(JSON.stringify(l),/SOLUÇÃO|prompt|solucao|dica1/);
  assert.equal(chamar(c,{acao:'listar',offset:'24'}).linhas.length,7);
  assert.equal(chamar(c,{acao:'listar',exame:'UNICAMP',edicao:'2027',fase:'2',variante:'CET'}).total,2);
  assert.equal(chamar(c,{acao:'listar',exame:'UNICAMP',q:'razao'}).total,1);
  assert.equal(chamar(c,{acao:'listar',q:'SOLUÇÃO'}).total,0);
  assert.equal(chamar(c,{acao:'listar',disciplina:"' OR 1=1 --"}).total,0);
  assert.throws(()=>c(new URLSearchParams('acao=listar&exame=ENEM&exame=UNICAMP')),e=>e.status===400);
  assert.throws(()=>chamar(c,{acao:'listar',offset:'-1'}),e=>e.status===400);
  assert.throws(()=>chamar(c,{acao:'listar',sql:'SELECT *'}),e=>e.status===400);
  assert.throws(()=>d.exec("DELETE FROM questoes"),/readonly/i);
 }finally{d.close();}
});

test('detalhe e resolução explícita: alíneas próprias, sem nota/fonte/solução precoce',()=>{
 const d=fixture();try{
  const c=criarConsultaBancoPrivado(d),a=chamar(c,{acao:'detalhe',id:'u1'});
  assert.equal(a.alternativas.length,2);assert.equal(a.resolucao_disponivel,true);assert.match(a.prompt,/<b>texto<\/b>/);
  assert.equal(a.dica2,'Dica ilustrativa 2');assert.doesNotMatch(JSON.stringify(a),/SOLUÇÃO FICTÍCIA|solucao"|erro_comum"/);semPrivado(a);
  const s=chamar(c,{acao:'resolucao',id:'u1'});assert.match(s.solucao,/SOLUÇÃO FICTÍCIA A \[referência omitida\]/);semPrivado(s);
  const m=chamar(c,{acao:'detalhe',id:'u2'});assert.equal(m.prompt,null);assert.equal(m.resolucao_disponivel,false);semPrivado(m);
  assert.throws(()=>chamar(c,{acao:'resolucao',id:'u2'}),e=>e.status===404);
  assert.deepEqual(chamar(c,{acao:'detalhe',id:'u3'}).alternativas,[]);
  const f=chamar(c,{acao:'detalhe',id:'u4'});assert.equal(f.prompt,null);assert.equal(f.alineas.length,2);
  assert.doesNotMatch(JSON.stringify(f),/SOLUÇÃO A ALÍNEA|SOLUÇÃO B ALÍNEA/);semPrivado(f);
  assert.equal(chamar(c,{acao:'resolucao',id:'u4',alinea:'u4-a'}).solucao,'SOLUÇÃO A ALÍNEA');
  assert.throws(()=>chamar(c,{acao:'resolucao',id:'u1',alinea:'u4-a'}),e=>e.status===404);
  assert.throws(()=>chamar(c,{acao:'detalhe',id:'inexistente'}),e=>e.status===404);
 }finally{d.close();}
});

test('gates e limite HTTP local: sem fonte, path, acesso cruzado ou mutação',()=>{
 const d=fixture();try{
  const c=criarConsultaBancoPrivado(d), host='127.0.0.1:40000', api='/api/banco-privado?acao=listar';
  const h=criarHandlerBancoPrivado({consulta:c,arquivos:new Map(),host});
  function req(url=api,opt={}){
   let status,body;const headers={host,'x-prepara-consulta':'1',...opt.headers};
   const r={url,method:opt.method||'GET',headers,headersDistinct:{host:[headers.host],...(headers.origin?{origin:[headers.origin]}:{})}};
   h(r,{setHeader(){},writeHead(n){status=n;},end(v){body=v;}});
   return {status,body};
  }
  assert.equal(req().status,200);semPrivado(req().body);
  assert.equal(req(api,{headers:{host:'evil.invalid'}}).status,400);
  assert.equal(req(api,{headers:{origin:'https://evil.invalid'}}).status,400);
  assert.equal(req(api,{headers:{'x-prepara-consulta':'0'}}).status,403);
  assert.equal(req(api,{headers:{'sec-fetch-site':'cross-site'}}).status,403);
  assert.equal(req(api,{headers:{cookie:'x=1'}}).status,400);
  assert.equal(req(api,{method:'POST'}).status,405);
  assert.equal(req('/fontes').status,404);
  assert.equal(req('/banco.sqlite3').status,404);
 }finally{d.close();}
 const ruim=fixture();try{ruim.exec("UPDATE questoes SET pontuavel=1 WHERE id='u1'");assert.throws(()=>criarConsultaBancoPrivado(ruim),e=>e.status===409);}finally{ruim.close();}
});

// O mesmo ponto de entrada usado pelo operador, usando arquivo sintético.
// PREPARA_TESTE_RAM indica somente a bancada sem permissão de escrita/porta.
test('launcher físico e, quando indicado, percurso no Chromium',{skip:process.env.PREPARA_TESTE_RAM==='1'},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'prepara-banco-'));
 let lab,browser;
 try{
  const arquivo=join(dir,'banco.sqlite3'),d=fixture(arquivo);d.close();chmodSync(arquivo,0o600);
  const repo=fileURLToPath(new URL('../',import.meta.url)),antes=readFileSync(arquivo);
  lab=await iniciarBancoPrivado({repo,arquivo,modo:'consulta-editorial-privada'});
  const base=new URL(lab.url).origin;
  const get=(p,opts)=>fetch(base+p,opts);
  const r=await get('/boot.js');assert.match(await r.text(),/montarBancoPrivado/);assert.match(r.headers.get('x-robots-tag'),/noindex,nofollow/);
  assert.equal((await get('/banco.sqlite3')).status,404);
  assert.equal((await get('/api/banco-privado?acao=listar')).status,403);
  const l=await get('/api/banco-privado?acao=listar',{headers:{'X-Prepara-Consulta':'1'}});assert.equal(l.status,200);assert.equal((await l.json()).total,31);
  assert.doesNotMatch(readFileSync(join(repo,'prepara/boot.js'),'utf8'),/montarBancoPrivado/);
  if(process.env.PREPARA_CHROMIUM){
   const {chromium}=createRequire(import.meta.url)('playwright');
   browser=await chromium.launch({executablePath:process.env.PREPARA_CHROMIUM,headless:true,args:['--no-sandbox']});
   const page=await browser.newPage({viewport:{width:390,height:844}});
   const erros=[],externos=[];page.on('pageerror',e=>erros.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/'))externos.push(r.url());});
   await page.goto(lab.url);await page.getByText('31 posições',{exact:false}).waitFor();
   await page.getByRole('button',{name:'Próxima'}).click();await page.getByText('25–31 nesta página',{exact:false}).waitFor();
   await page.getByRole('searchbox',{name:'Buscar questões por metadados'}).fill('razao');
   await page.getByText('Filtros',{exact:true}).click();await page.getByLabel('Exame',{exact:true}).selectOption('UNICAMP');
   await page.getByRole('button',{name:'Aplicar filtros'}).click();await page.getByText('1 posição',{exact:false}).waitFor();
   await page.getByRole('button',{name:'Abrir ficha'}).click();await page.getByRole('heading',{name:'Q1 · Razão'}).waitFor();
   assert.equal(await page.getByText('SOLUÇÃO FICTÍCIA A',{exact:false}).count(),0);
   assert.equal(await page.getByText('Exemplo fictício com <b>texto</b>.',{exact:true}).count(),1);
   await page.getByRole('button',{name:'Mostrar resolução / erro comum'}).click();
   await page.getByText('SOLUÇÃO FICTÍCIA A [referência omitida]',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Voltar aos resultados'}).click();
   assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Abrir ficha');
   assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(erros,[]);assert.deepEqual(externos,[]);
  }
  assert.deepEqual(readFileSync(arquivo),antes);
 }finally{await browser?.close();await lab?.fechar();rmSync(dir,{recursive:true,force:true});}
});
