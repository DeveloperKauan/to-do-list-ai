import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {criarRevisaoFixture,iniciarRevisaoFixture} from './provao-revisao-fixture.mjs';

const modo='fixture_sintetica_sem_recebimento';
const C101='provao-sp-2026-seed2602-serie1-principal-v1-d1-c101';
const semRaw=x=>{
  const s=JSON.stringify(x);
  for(const p of ['SENTINELA','fixture-alias','fixture-asset','sha256','resposta_provisoria',
    'alternativas_json','resolucao','https://','pacote_json','rev-f1c7a00100200304','seloVinculo'])assert.ok(!s.includes(p),p);
};
test('fixture usa o DTO real em modo sintético, sem alegar cobertura recebida nem liberar conteúdo',()=>{
  const r=criarRevisaoFixture();
  assert.deepEqual(r.resumo,{modo,referenciasConsulta:2107,cadernosProjetados:2,posicoesNominaisProjetadas:96,
    reservasForaIndice:1,candidatasPrivadas:6,reservasReferenciadas:89,referenciasSemProjecao:2012,
    completas:0,aptas:0,liberadas:0,pontuaveis:0,publicadas:0});
  const a=r.buscar({filtros:{estado:['candidata_privada_retida'],edicao:['2023','2026']}});
  assert.equal(a.total,6);assert.equal(a.itens.length,6);semRaw(a);
  const f=r.previsualizar(C101+'-q01');assert.equal(f.ficha.id,C101+'-q01');
  assert.equal(f.ficha.vinculosMidiaDeclarados,1);assert.equal(f.ficha.treinoAtivo,false);semRaw(f);
  const outro=a.itens.find(x=>x.edicao===2023);assert.equal(outro.codigoCaderno,'011');
  assert.equal(r.previsualizar(outro.cadernoId+'-q48').estado,'indisponivel');
  const b=r.buscar({filtros:{cadernoId:[C101]}}),c=r.buscar({filtros:{cadernoId:[C101]},cursor:b.proximo});
  assert.equal(b.total,48);assert.equal(b.itens.length,12);assert.equal(c.itens[0].numero,13);
  assert.equal(new Set([...b.itens,...c.itens].map(x=>x.id)).size,24);
  assert.equal(r.previsualizar(C101+'-q04').ficha.estado,'reserva_privada');
  const sem=r.buscar({filtros:{estado:['consulta_sem_projecao']}}).itens[0];
  assert.equal(sem.vinculosMidiaDeclarados,null);assert.equal(sem.conteudoDisponivel,false);semRaw(sem);
});
test('HTTP somente da fixture: allowlist GET, entrada pública não importa revisão, sem dados privados',async()=>{
  const f=await iniciarRevisaoFixture();
  try{
    const html=await fetch(f.url);assert.equal(html.status,200);assert.match(await html.text(),/Bancada sintética/);
    assert.match(html.headers.get('cache-control'),/no-store/);
    for(const path of ['/review.js','/review.css','/style.css','/assets/miolo.svg']){
      const r=await fetch(f.url+path);assert.equal(r.status,200,path);await r.arrayBuffer();
    }
    for(const path of ['/app.js','/prepara/acervo-provao.json','/pesquisa/provao-consulta-privada.mjs','/fixture/db']){
      const r=await fetch(f.url+path);assert.equal(r.status,404,path);await r.arrayBuffer();
    }
    const a=await fetch(f.url+'/fixture/buscar?edicao=2023&edicao=2026&estado=candidata_privada_retida&cursor=0');
    const dto=await a.json();assert.equal(a.status,200);assert.equal(dto.total,6);semRaw(dto);
    const b=await fetch(f.url+'/fixture/ficha?id='+encodeURIComponent(C101+'-q02'));
    const item=await b.json();assert.equal(item.ficha.id,C101+'-q02');assert.equal(item.ficha.respostaDisponivel,false);semRaw(item);
    for(const q of ['?resposta=A','?modo=recebimento_privado_declarado','?cursor=0&cursor=1','?cursor=-1','?codigoAssunto=lp.compreensao-textual','?estadoEtiqueta=retida']){
      const r=await fetch(f.url+'/fixture/buscar'+q);assert.equal(r.status,400);await r.arrayBuffer();
    }
    const m=await fetch(f.url+'/fixture/buscar',{method:'POST'});assert.equal(m.status,405);await m.arrayBuffer();
    for(const path of ['../prepara/app.js','../prepara/index.html']){
      const x=readFileSync(new URL(path,import.meta.url),'utf8');
      assert.ok(!x.includes('provao-revisao-fixture')&&!x.includes('/fixture/buscar'));
    }
  }finally{await f.fechar();}
});

test('omissão preserva os seis JSON byte a byte da versão pré-tags',()=>{
  const r=criarRevisaoFixture(),h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const outputs={resumo:r.resumo,lista:r.buscar(),filtrada:r.buscar({filtros:{cadernoId:[C101]},cursor:12}),
    candidata:r.previsualizar(C101+'-q01'),reserva:r.previsualizar(C101+'-q04'),ausente:r.previsualizar('nao-existe')};
  const pin={"resumo":"5c00ab8ff85147fcadbc1915b29b52f0a293f87861a08b07d159b6b605fe318c","lista":"0ded3d0ddca89b05bf800a359797c3f1308ef95d8a3ccf14f45ae27335412af8","filtrada":"58afc98cd361acc0b00320eac6992196e441990ba9ab49ec63997c270ff8e15a","candidata":"fe2c38a37625878ce94d797e9643139fbce1c62803bf608b8ecce256fbf0aeb5","reserva":"2267f108990434a99dd4aea47ed595ef8c8a3d8c204b8138ac221360b5666cbe","ausente":"fc94cf1ef1b53f8b734a68b85eda1b94465eedb9cc2152ef3a4105f9717ee63b"};
  assert.deepEqual(Object.fromEntries(Object.entries(outputs).map(([k,v])=>[k,h(v)])),pin);
  assert.throws(()=>criarRevisaoFixture('recebimento_privado_declarado'));
  assert.throws(()=>r.buscar({filtros:{codigoAssunto:['lp.compreensao-textual']}}));
  assert.equal(Object.hasOwn(r.resumo,'etiquetas'),false);
});
test('opt-in sintético integra etiquetas por disciplina e ID sem confundir índice, estados ou contagens',()=>{
  const r=criarRevisaoFixture(true),e=r.resumo.etiquetas;
  assert.equal(e.modo,'fixture_sintetica_sem_efeito');
  assert.deepEqual([e.registrosManifesto,e.registrosCandidatas,e.registrosForaCandidatas,e.vinculosAssuntoCandidatas],[7,5,2,5]);
  assert.deepEqual([e.candidatasPendentes,e.candidatasRevisaoDeclarada,e.candidatasRetidas,e.candidatasSemRegistro],[3,1,1,1]);
  assert.deepEqual([e.revisoesVerificadas,e.qaHumanaVerificada,e.publicaveis,e.pontuaveis],[0,0,0,0]);
  const q={codigoAssunto:['lp.compreensao-textual','lp.generos-discursivos']},a=r.buscar({filtros:q});
  assert.equal(a.total,2);assert.equal(new Set(a.itens.map(f=>f.id)).size,2);
  assert.equal(r.buscar({filtros:{...q,edicao:['2026']}}).total,1);
  assert.deepEqual(a.facetas.codigoAssunto.find(f=>f.valor==='lp.compreensao-textual'),{
    valor:'lp.compreensao-textual',rotulo:'Compreensão textual',total:2});
  const p=r.previsualizar(C101+'-q01').ficha,d=r.previsualizar(C101+'-q02').ficha;
  assert.equal(p.assunto,'Tirinha');assert.equal(p.etiquetas.assuntos.length,2);
  assert.equal(d.etiquetas.estado,'revisao_editorial_declarada');assert.equal(d.etiquetas.revisaoEditorialDeclarada,true);
  assert.equal(d.etiquetas.revisaoVerificada,false);assert.equal(d.etiquetas.publicavel,false);
  const antiga=a.itens.find(f=>f.edicao===2023);assert.equal(antiga.assunto,null);assert.equal(antiga.habilidade,null);
  assert.equal(antiga.etiquetas.assuntos[0].codigo,'lp.compreensao-textual');
  const rs=r.previsualizar(antiga.cadernoId+'-q04').ficha;assert.equal(rs.estado,'reserva_privada');
  assert.equal(rs.etiquetas.estado,'nao_aplicada_neste_recorte');assert.deepEqual(rs.etiquetas.assuntos,[]);
  assert.equal(r.buscar({filtros:{...q,estado:['reserva_privada']}}).total,0);
  const fora=r.buscar({filtros:{estado:['consulta_sem_projecao']}}).itens[0];
  assert.equal(fora.etiquetas.estado,'nao_aplicada_neste_recorte');assert.deepEqual(fora.etiquetas.assuntos,[]);
  semRaw({e,a,p,d,rs,fora});
});
test('HTTP opt-in imutável na inicialização, não selecionado por parâmetro do navegador',async()=>{
  const f=await iniciarRevisaoFixture(true);
  try{
    const a=await fetch(f.url+'/fixture/buscar?codigoAssunto=lp.compreensao-textual&codigoAssunto=lp.generos-discursivos&edicao=2026');
    assert.equal(a.status,200);const j=await a.json();assert.equal(j.total,1);semRaw(j);
    const b=await fetch(f.url+'/fixture/buscar?estadoEtiqueta=revisao_editorial_declarada');
    assert.equal((await b.json()).total,1);
    for(const q of ['?comEtiquetas=false','?modo=recebimento_privado_declarado','?codigoAssunto=texto%20livre','?codigoAssunto=lp.compreensao-textual&codigoAssunto=lp.compreensao-textual']){
      const r=await fetch(f.url+'/fixture/buscar'+q);assert.equal(r.status,400);await r.arrayBuffer();
    }
  }finally{await f.fechar();}
});
