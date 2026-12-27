import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,readdirSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {validarMetadadosV3,lerManifestoV3,reconciliarCobertura,projetarCoberturaV3}
  from '../pesquisa/consulta-documental-cobertura/projetar.mjs';
import {abrirCobertura,carregarCobertura} from '../pesquisa/consulta-documental-cobertura/consulta.mjs';
import {abrirConsulta} from '../pesquisa/consulta-documental-estatica/consulta.mjs';
import {consultaDocumentalComposta} from '../servidor/consulta-documental-composta.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const source=readFileSync(new URL('../pesquisa/unicamp-cobertura/f2-2018-2027-revisao-v3.json',import.meta.url));
const manifest=JSON.parse(source);
const coortes=lerManifestoV3(source);
const {fonte,registros,versaoLote:lote}=consultaDocumentalComposta();
const {itens,proximo}=fonte.criarCatalogo(registros).buscar({limite:100});
const original=Buffer.from(JSON.stringify({lote,itens}));
const dados=await projetarCoberturaV3(),bytes=Buffer.from(JSON.stringify(dados));
const leitor=await abrirCobertura(bytes);
const {buscarCobertura}=leitor;
const zero={liberadas:0,treino_ativo:0,pontuaveis:0,publicadas:0};
const n=pagina=>[pagina.totais.coortes,pagina.totais.nominais,pagina.totais.alineas,
  pagina.totais.referencias_documentais,pagina.totais.nominais_sem_referencia_documental];
const refs=pagina=>pagina.itens.flatMap(g=>g.ocorrencias);
const f2=rows=>rows.find(g=>g.ocorrencias[0].prova==='Unicamp'&&g.ocorrencias[0].fase===2);

test('manifesto V3 pino exato, dez coortes, fonte anterior e adulterações recusadas',async()=>{
  assert.equal(sha(source),'b0a13c9c0dd7e9ef433b6f135bec66db1ff05fb12233c2de23dd6629ec1de4eb');
  assert.deepEqual(coortes,validarMetadadosV3(manifest));
  assert.equal(coortes.length,10);
  assert.equal(new Set(coortes.map(c=>[c.edicao,c.fase,c.dia,c.caderno].join(':'))).size,10);
  assert.equal(coortes.reduce((s,c)=>s+c.nominais,0),198);
  const v2=readFileSync(new URL('../pesquisa/unicamp-cobertura/f2-2018-2027-revisao-v2.json',import.meta.url));
  assert.throws(()=>lerManifestoV3(v2),/manifesto_v3_incompativel/);
  const mut=Buffer.from(source);mut[100]^=1;
  assert.throws(()=>lerManifestoV3(mut),/manifesto_v3_incompativel/);
  assert.throws(()=>lerManifestoV3(source.subarray(1)),/manifesto_v3_incompativel/);
  await assert.rejects(projetarCoberturaV3('outro-arquivo'),/metadados_incompativeis/);
});

test('schema fechado: contagem, autoridade e identidade por linha recusam repin estrutural falso',()=>{
  const cases=[
    m=>{m.schema='prepara.cobertura.unicamp.f2.metadata/2';},
    m=>{m.coortes[1]=structuredClone(m.coortes[0]);},
    m=>{m.coortes[0].fase=1;},
    m=>{m.coortes[0].dia=3;},
    m=>{m.coortes[0].caderno='CET';},
    m=>{m.coortes[5].aplicacao='2023-12-12';},
    m=>{m.coortes[0].nominais=null;},
    m=>{m.coortes[0].factual_qa_hold++;m.coortes[1].factual_qa_hold--;},
    m=>{m.coortes[0].reservas=-1;},
    m=>{m.coortes[5].pais_factual_por_disciplina['Física']=0;},
    m=>{m.coortes[7].visual_hold=null;},
    m=>{m.coortes[7].alineas_qa_escopo++;},
    m=>{m.coortes[7].nominais+=m.coortes[7].alineas_qa_escopo;},
    m=>{m.totals.nominais=254;},
    m=>{m.totals.treino_ativo=1;},
    m=>{m.controles.publicado=null;},
    m=>{m.controles.liberadas=-1;},
    m=>{m.particoes.staging_fisico_qa_hold_2022_2024_v1={nominais:62};},
    m=>{m.particoes.staging_fisico_qa_hold_2018_2021_v1.reservas++;},
    m=>{m.estoque_fisico_qa_restrita.snapshots_ativos=4;},
    m=>{m.estoque_fisico_qa_restrita.sha_staging_2022_24=m.estoque_fisico_qa_restrita.sha_v4;},
    m=>{m.fingerprint_nominal_sha256='0'.repeat(64);},
    m=>{m.delta_v3.nominais=4;},
    m=>{m.coortes[0].fonte='https://example.invalid/nao-projetar';},
    m=>{m.publicacao=true;}
  ];
  for(const [i,mutar] of cases.entries()){
    const m=structuredClone(manifest);mutar(m);
    assert.throws(()=>validarMetadadosV3(m),/metadados_incompativeis/,String(i));
    assert.throws(()=>lerManifestoV3(Buffer.from(JSON.stringify(m))),/manifesto_v3_incompativel/,String(i));
  }
});

test('catálogo atual não transforma cobertura em ocorrências: 56 subset e 142 não projetadas',async()=>{
  assert.equal(proximo,null);assert.equal(itens.length,72);assert.equal(registros.length,4146);
  assert.equal(sha(original),'778e658e3b2da4d1b8f025ebd9b77a4a6467943b90c17f4a5dd5cd359d4c1df4');
  const {buscar}=await abrirConsulta(original);
  assert.deepEqual([buscar().total,refs(buscar()).length],[72,4146]);
  assert.deepEqual([buscar('prova=Unicamp').total,refs(buscar('prova=Unicamp')).length],[5,200]);
  assert.deepEqual([buscar('prova=Unicamp&fase=1').total,refs(buscar('prova=Unicamp&fase=1')).length],[2,144]);
  const pub=buscar('prova=Unicamp&fase=2&dia=2');
  assert.deepEqual([pub.total,refs(pub).length],[3,56]);
  assert.ok(refs(pub).every(r=>fonte.autorizarTentativa(r)===null));
  assert.throws(()=>fonte.avaliar(),/Somente consulta documental/);
  assert.deepEqual(dados,reconciliarCobertura(coortes,itens));
  const unicas=new Set(dados.coortes.map(c=>[c.edicao,c.fase,c.dia,c.caderno].join(':')));
  assert.equal(unicas.size,10);
  assert.deepEqual(dados.coortes.filter(c=>c.referencias_documentais>0).map(c=>[c.edicao,c.caderno,c.referencias_documentais]),
    [[2025,'CET',20],[2026,'CBS',18],[2027,'CET',18]]);
  assert.deepEqual(dados.coortes.filter(c=>c.nominais_sem_referencia_documental>0).map(c=>c.edicao),[2018,2019,2020,2021,2022,2023,2024]);
  assert.deepEqual(n(buscarCobertura()),[10,198,130,56,142]);
  assert.equal(buscar('prova=Unicamp&fase=2&edicao=2023').total,0);
  assert.equal(buscarCobertura('prova=Unicamp&fase=2&edicao=2023').totais.nominais,20);
});

test('reconciliação recusa identidade adulterada, alínea ordinal, alias, grupo/ocorrência duplicada e coorte falsa',()=>{
  const cases=[
    xs=>{f2(xs).ocorrencias[0].edicao=2024;},
    xs=>{f2(xs).ocorrencias[0].fase=1;},
    xs=>{f2(xs).ocorrencias[0].dia=1;},
    xs=>{f2(xs).ocorrencias[0].anoAplicacao=2027;},
    xs=>{f2(xs).ocorrencias[0].caderno='CBS';},
    xs=>{f2(xs).ocorrencias[0].numero='1a';},
    xs=>{f2(xs).ocorrencias[0].numero=f2(xs).ocorrencias[1].numero;},
    xs=>{f2(xs).ocorrencias[0].ocorrencia=f2(xs).ocorrencias[1].ocorrencia;},
    xs=>{f2(xs).ocorrencias[0].ocorrencia='synthetic-new-unique-id';},
    xs=>{f2(xs).ocorrencias[0].tipo='objetiva';},
    xs=>{f2(xs).ocorrencias[0].correcao='oficial';},
    xs=>{f2(xs).ocorrencias.pop();},
    xs=>{xs.push(structuredClone(f2(xs)));},
    xs=>{const g=f2(xs);g.ocorrencias[0].id='grupo_outro';},
    xs=>{const g=f2(xs);g.id='grupo_outro';g.ocorrencias.forEach(r=>r.id=g.id);}
  ];
  for(const [i,mutar] of cases.entries()){
    const x=structuredClone(itens);mutar(x);
    assert.throws(()=>reconciliarCobertura(coortes,x),/catalogo_documental_incompativel/,String(i));
  }
  for(const mutate of [c=>{c[0].url='https://example.invalid';},c=>{c[0]=structuredClone(c[1]);},
    c=>{c[0].factual_qa_hold++;},c=>{c.push(structuredClone(c[0]));}]){
    const c=structuredClone(coortes);mutate(c);
    assert.throws(()=>reconciliarCobertura(c,itens),/catalogo_documental_incompativel/);
  }
});

test('consulta de cobertura separada: filtros, contagens, ano de aplicação, repetidos e paginação',()=>{
  assert.deepEqual(Object.keys(leitor),['buscarCobertura']);
  const cases=[
    ['',10,198,130,56,142],['prova=UNICAMP&fase=2&dia=2',10,198,130,56,142],
    ['prova=ENEM',0,0,0,0,0],['fase=1',0,0,0,0,0],['dia=1',0,0,0,0,0],['dia=3',0,0,0,0,0],
    ['caderno=COMUM',2,36,20,0,36],['caderno=CBS',1,18,14,18,0],
    ['caderno=CET',7,144,96,38,106],['caderno=cet&caderno=CET',7,144,96,38,106],
    ['caderno=CET&caderno=CBS',8,162,110,56,106],['edicao=2023&anoAplicacao=2022',1,20,10,0,20],
    ['edicao=2023&anoAplicacao=2023',0,0,0,0,0],['anoAplicacao=2022',2,42,20,0,42],
    ['edicao=2024&anoAplicacao=2023',1,20,14,0,20],
    ['edicao=2025&anoAplicacao=2024',1,20,24,20,0],['edicao=2026&caderno=CET',0,0,0,0,0],
    ['edicao=2026&caderno=CBS',1,18,14,18,0],['edicao=2027&anoAplicacao=2026',1,18,20,18,0]
  ];
  for(const [q,...expected] of cases){
    const b=buscarCobertura(q);
    assert.deepEqual(n(b),expected,q);assert.deepEqual(b.gates,zero,q);
    assert.equal(b.situacao,expected[0]?'cobertura_no_recorte':'nao_coberto_neste_balanco',q);
    assert.equal(b.proximo,null,q);
  }
  const pags=[0,3,6,9].map(i=>buscarCobertura('limite=3&cursor='+i));
  assert.deepEqual(pags.map(p=>p.proximo),[3,6,9,null]);
  assert.deepEqual(pags.flatMap(p=>p.coortes),buscarCobertura().coortes);
  assert.ok(pags.every(p=>n(p)[0]===10&&n(p)[1]===198));
  const fim=buscarCobertura('cursor=999');
  assert.deepEqual(n(fim),[10,198,130,56,142]);assert.equal(fim.coortes.length,0);assert.equal(fim.proximo,null);
});

test('parâmetros fechados e saída sem conteúdo, localizador, fonte privada ou tentativa',()=>{
  for(const q of ['q=texto','variante=CET','origem=Comvest','score=1','modalidade=regular','limite=0',
    'limite=101','cursor=-1','cursor=0&cursor=1','limite=2&limite=3','dia=','fase=+',
    'edicao=20xx','edicao=02025','dia=1#x','caderno=%CC%81','caderno='+'a'.repeat(129),
    'dia=2&'.repeat(51),'prova='+'a'.repeat(2048)])
    assert.throws(()=>buscarCobertura(q),/consulta_cobertura_invalida/,q.slice(0,30));
  assert.throws(()=>buscarCobertura({}),/consulta_cobertura_invalida/);
  const raw=bytes.toString();
  assert.doesNotMatch(raw,/"(?:id|ocorrencia|numero|url|gabarito|enunciado|opcoes|resposta|score|rubrica|fonte|origem|payload|sha_v4|sha_staging_2022_24)"/);
  assert.doesNotMatch(raw,/[a-f0-9]{64}|https?:|libfile_|\/agent_notes\/|\/workspace\//);
  assert.deepEqual(dados.gates,zero);
  const p=buscarCobertura();p.coortes[0].nominais=0;p.gates.liberadas=1;
  assert.equal(buscarCobertura().coortes[0].nominais,18);
  assert.equal(buscarCobertura().gates.liberadas,0);
});

test('pin do leitor recusa catálogo normal, bytes alterados, truncados ou geração misturada',async()=>{
  assert.equal(bytes.length,4086);
  assert.equal(sha(bytes),'010f312b5f06b761acced614966bef47bb97e1397e5c4a7aeb8d4d441c5cae3d');
  await assert.rejects(abrirCobertura(original),/cobertura_incompativel/);
  await assert.rejects(abrirConsulta(bytes),/lote_incompativel/);
  await assert.rejects(abrirCobertura(bytes.subarray(1)),/cobertura_incompativel/);
  const mut=Buffer.from(bytes);mut[50]^=1;
  await assert.rejects(abrirCobertura(mut),/cobertura_incompativel/);
  const copy=Buffer.from(bytes);const dentro=await abrirCobertura(copy);copy[100]^=1;
  assert.deepEqual(n(dentro.buscarCobertura()),[10,198,130,56,142]);
  await assert.rejects(carregarCobertura(),/origem_invalida/);
});

test('build separado somente dois assets novos, destino privado, recusa regravação',async t=>{
  const raiz=mkdtempSync(join(tmpdir(),'prepara-cobertura-'));
  t.after(()=>rmSync(raiz,{recursive:true,force:true}));
  const saida=join(raiz,'cobertura');
  const gerar=fileURLToPath(new URL('../pesquisa/consulta-documental-cobertura/gerar.mjs',import.meta.url));
  const run=()=>execFileSync(process.execPath,[gerar,saida],{env:{},stdio:'pipe'});
  run();assert.deepEqual(readdirSync(saida).sort(),['cobertura.json','consulta.mjs']);
  assert.equal(statSync(saida).mode&0o777,0o700);
  for(const nome of readdirSync(saida))assert.equal(statSync(join(saida,nome)).mode&0o777,0o600);
  assert.deepEqual(readFileSync(join(saida,'cobertura.json')),bytes);
  const m=await import(pathToFileURL(join(saida,'consulta.mjs')));
  assert.deepEqual(Object.keys(m),['abrirCobertura','carregarCobertura']);
  assert.deepEqual((await m.abrirCobertura(bytes)).buscarCobertura('caderno=CET'),buscarCobertura('caderno=CET'));
  assert.throws(run,{status:1});
  assert.deepEqual(readFileSync(join(saida,'cobertura.json')),bytes);
});
