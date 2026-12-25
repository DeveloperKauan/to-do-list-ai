import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {criarRevisaoFixture,iniciarRevisaoFixture} from './provao-revisao-fixture.mjs';

const modo='fixture_sintetica_sem_recebimento';
const C101='provao-sp-2026-seed2602-serie1-principal-v1-d1-c101';
const semRaw=x=>{
  const s=JSON.stringify(x);
  for(const p of ['SENTINELA','fixture-alias','fixture-asset','sha256','resposta_provisoria',
    'alternativas_json','resolucao','https://','pacote_json'])assert.ok(!s.includes(p),p);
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
    for(const q of ['?resposta=A','?modo=recebimento_privado_declarado','?cursor=0&cursor=1','?cursor=-1']){
      const r=await fetch(f.url+'/fixture/buscar'+q);assert.equal(r.status,400);await r.arrayBuffer();
    }
    const m=await fetch(f.url+'/fixture/buscar',{method:'POST'});assert.equal(m.status,405);await m.arrayBuffer();
    for(const path of ['../prepara/app.js','../prepara/index.html']){
      const x=readFileSync(new URL(path,import.meta.url),'utf8');
      assert.ok(!x.includes('provao-revisao-fixture')&&!x.includes('/fixture/buscar'));
    }
  }finally{await f.fechar();}
});
