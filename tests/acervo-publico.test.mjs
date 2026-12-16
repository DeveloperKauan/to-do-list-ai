import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {abrirIndice, buscar} from '../prepara/acervo-indice.js';

const url = new URL('../prepara/acervo-enem.json', import.meta.url);
const cadernos = JSON.parse(readFileSync(url, 'utf8'));
const indice = abrirIndice(cadernos);

test('o índice estático é reproduzível e não exporta chave, respostas ou manifesto', () => {
  execFileSync(process.execPath, [new URL('../pesquisa/gerar-acervo.mjs', import.meta.url).pathname,'--check']);
  assert.deepEqual(cadernos.map(c => c.itens.length), [89,89,87,89,95,95,95,95,89,95,89,95,88,95,90,95,89,95,90,95]);
  assert.equal(indice.itens.length, 1839);
  assert.equal(new Set(indice.itens.map(o => o.id)).size, 1839);
  for (const id of ['2023-164','2024-129','2025-123','2025-132','2025-174','2026-159']) {
    assert.ok(!indice.itens.some(o=>o.id===id));
  }
  assert.ok(!/chave|sha256Sequencia|gabarito"|solucao"|resposta"|enunciado"/.test(readFileSync(url, 'utf8')));
});

test('busca real sem acento, filtro por edição, matéria e facetas de habilidade', () => {
  const q = new URLSearchParams({q:'probabilidade',edicao:'2023',disciplina:'Matemática'});
  const p = buscar(indice, q);
  assert.equal(p.total, 3);
  assert.ok(p.itens.every(o=>o.edicao===2023 && o.disciplina==='Matemática'));
  q.set('habilidade', p.itens[0].habilidade.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase());
  assert.equal(buscar(indice, q).total, 1);
  assert.equal(buscar(indice, new URLSearchParams('edicao=2024&edicao=2023&dia=2º+dia')).total, 178);
  assert.equal(buscar(indice, new URLSearchParams('q=busca_sem_resultado')).total, 0);
});

test('paginação preserva critérios e rejeita PDF de outra origem ou caderno incompatível', () => {
  const q = new URLSearchParams({edicao:'2025',dia:'2º dia'});
  const p = buscar(indice, q);
  const prox = buscar(indice, q, p.proximo);
  assert.equal(p.proximo, 12);
  assert.equal(prox.total, 87);
  assert.ok(prox.itens.every(x=>x.edicao===2025 && !p.itens.some(y=>x.id===y.id)));
  for (const prova of [cadernos[0].prova.replace('/enem/', '/inscricao/'),
    cadernos[0].prova.replace('https://','http://'), cadernos[0].prova.replace('download.inep.gov.br','exemplo.com'),
    cadernos[1].prova, cadernos[0].prova+'?gabarito=1']) {
    assert.throws(()=>abrirIndice([{...cadernos[0],prova}]));
  }
});


test('a edição 2026 é filtrável e abre a página correta do caderno oficial', () => {
  const pag = buscar(indice, new URLSearchParams({edicao:'2026',disciplina:'Matemática',q:'probabilidade geometrica'}));
  assert.equal(pag.total,1);
  assert.equal(pag.itens[0].id,'2026-136');
  assert.equal(pag.itens[0].url,'https://download.inep.gov.br/enem/provas_e_gabaritos/2026_PV_impresso_D2_CD7.pdf#page=16');
  assert.equal(buscar(indice,new URLSearchParams({edicao:'2026',disciplina:'Matemática'})).total,44);
});


test('primeiro dia separa idiomas e links de texto-base sem alterar IDs anteriores', () => {
  const filtrar = query => buscar(indice, new URLSearchParams(query));
  assert.equal(filtrar({edicao:'2026'}).total,184);
  assert.equal(filtrar({edicao:'2026',dia:'1º dia'}).total,95);
  assert.equal(filtrar({edicao:'2026',dia:'2º dia'}).total,89);
  assert.deepEqual(filtrar({edicao:'2026',idioma:'ingles'}).itens.map(r=>r.id),[1,2,3,4,5].map(n=>'2026-'+n+'-en'));
  assert.deepEqual(filtrar({edicao:'2026',idioma:'espanhol'}).itens.map(r=>r.id),[1,2,3,4,5].map(n=>'2026-'+n+'-es'));
  assert.deepEqual(indice.itens.filter(r=>r.edicao===2026 && r.numero===1).map(r=>[r.id,r.pagina]),[
    ['2026-1-en',2],['2026-1-es',3],
  ]);
  const comum = indice.itens.find(r=>r.id==='2026-46');
  assert.equal(comum.textoBasePagina,20);
  assert.equal(comum.pagina,21);
  assert.equal(indice.itens.find(r=>r.id==='2026-136').dia,2);
});

test('o parser público rejeita idioma fora da posição, duplicatas e texto-base impossível', () => {
  for (const adulteracao of [
    [1,2,'Inglês','Vocabulário','Inferir sentido','es',null],
    [1,2,'Inglês','Vocabulário','Inferir sentido','en',2],
    [6,5,'Arte','Dança','Interpretar movimentos','en',null],
  ]) {
    assert.throws(()=>abrirIndice([{...cadernos[4],itens:[adulteracao]}]));
  }
  assert.throws(()=>abrirIndice([cadernos[4],cadernos[4]]));
});


test('2025 dia 1 não confunde números ou recortes com 2026 e com o dia 2', () => {
  const filtrar = params => buscar(indice, new URLSearchParams(params));
  assert.equal(filtrar({edicao:'2025',dia:'1º dia'}).total,95);
  assert.equal(filtrar({edicao:'2025',dia:'2º dia'}).total,87);
  assert.equal(filtrar({idioma:"Inglês"}).total,50);
  assert.deepEqual(filtrar({edicao:'2025',idioma:'Espanhol'}).itens.map(x=>x.pagina),[4,4,4,5,5]);
  assert.deepEqual(filtrar({edicao:'2025',idioma:'Inglês'}).itens.map(x=>x.pagina),[2,2,2,3,3]);
  const r = indice.itens.find(x=>x.id==='2025-6');
  assert.equal(r.textoBasePagina,6);
  assert.equal(r.pagina,7);
  assert.equal(indice.itens.some(x=>x.id==='2025-174'),false);
});


test('2024 dia 1 preserva os dois idiomas e a anulação do segundo dia continua excluída', () => {
  const filtrar = x=>buscar(indice,new URLSearchParams(x));
  assert.equal(filtrar({edicao:'2024'}).total,184);
  assert.equal(filtrar({edicao:'2024',dia:'1º dia'}).total,95);
  assert.equal(filtrar({edicao:'2024',dia:'2º dia'}).total,89);
  assert.deepEqual(filtrar({edicao:'2024',idioma:'Espanhol'}).itens.map(x=>x.pagina),[3,4,4,4,4]);
  assert.deepEqual(filtrar({edicao:'2024',idioma:'Inglês'}).itens.map(x=>x.pagina),[2,2,2,3,3]);
  assert.equal(indice.itens.some(x=>x.id==='2024-129'),false);
  assert.equal(indice.itens.find(x=>x.id==='2024-1-es').url,
    'https://download.inep.gov.br/enem/provas_e_gabaritos/2024_PV_impresso_D1_CD1.pdf#page=3');
});


test('2023 dia 1 separa idiomas e não recoloca a anulada do dia 2', () => {
  const f = x=>buscar(indice,new URLSearchParams(x));
  assert.equal(f({edicao:'2023'}).total,184);
  assert.equal(f({edicao:'2023',dia:'1º dia'}).total,95);
  assert.equal(f({edicao:'2023',dia:'2º dia'}).total,89);
  assert.deepEqual(f({edicao:'2023',idioma:'Espanhol'}).itens.map(x=>x.pagina),[4,4,5,5,5]);
  assert.deepEqual(f({edicao:'2023',idioma:'Inglês'}).itens.map(x=>x.pagina),[2,2,2,3,3]);
  assert.equal(indice.itens.some(x=>x.id==='2023-164'),false);
});


test('2022 D2: a 141 do azul permanece consultável, a 157 anulada não entra', () => {
  const total = buscar(indice,new URLSearchParams({edicao:'2022',dia:'2º dia'})).total;
  assert.equal(total,89);
  assert.equal(indice.itens.find(x=>x.id==='2022-141').url,
    'https://download.inep.gov.br/enem/provas_e_gabaritos/2022_PV_impresso_D2_CD7.pdf#page=18');
  assert.equal(indice.itens.some(x=>x.id==='2022-157'),false);
});

test('2022 D1: filtros separam idioma e dia sem alterar a exclusão do D2', () => {
  const f = p => buscar(indice,new URLSearchParams({edicao:'2022',...p}));
  assert.equal(f({}).total,184);
  assert.equal(f({dia:'1º dia'}).total,95);
  assert.equal(f({dia:'2º dia'}).total,89);
  assert.deepEqual(f({idioma:'Espanhol'}).itens.map(x=>x.pagina),[3,4,4,4,5]);
  assert.deepEqual(f({idioma:'Inglês'}).itens.map(x=>x.pagina),[2,2,2,3,3]);
  const i=indice.itens.find(x=>x.id==='2022-46');
  assert.equal(i.url,'https://download.inep.gov.br/enem/provas_e_gabaritos/2022_PV_impresso_D1_CD1.pdf#page=21');
  assert.ok(indice.itens.every(x=>x.id!=='2022-157'));
});

test('2021 D2 preserva as posições válidas e exclui só a posição anulada do azul', () => {
  const f = p => buscar(indice,new URLSearchParams({edicao:'2021',...p}));
  assert.equal(f({dia:'2º dia'}).total,89);
  assert.ok(indice.itens.every(x=>x.id!=='2021-138'));
  for(const n of [155,157,178]) assert.ok(indice.itens.some(x=>x.id==='2021-'+n));
  assert.equal(f({q:'coeficiente de variacao'}).itens[0].url,
    'https://download.inep.gov.br/enem/provas_e_gabaritos/2021_PV_impresso_D2_CD7.pdf#page=20');
});

test('2021 D1: filtros separam idioma e dia sem alterar a exclusão do D2', () => {
  const f = p => buscar(indice,new URLSearchParams({edicao:'2021',...p}));
  assert.equal(f({}).total,184);
  assert.equal(f({dia:'1º dia'}).total,95);
  assert.equal(f({dia:'2º dia'}).total,89);
  assert.deepEqual(f({idioma:'Espanhol'}).itens.map(x=>x.pagina),[4,4,5,5,5]);
  assert.deepEqual(f({idioma:'Inglês'}).itens.map(x=>x.pagina),[2,2,3,3,3]);
  const i=indice.itens.find(x=>x.id==='2021-46');
  assert.equal(i.url,'https://download.inep.gov.br/enem/provas_e_gabaritos/2021_PV_impresso_D1_CD1.pdf#page=22');
  assert.ok(indice.itens.every(x=>x.id!=='2021-138'));
});

test('edição 2020 aplicada em 2021: o filtro não a mistura com a edição 2021', () => {
  const f = p => buscar(indice,new URLSearchParams(p));
  assert.equal(f({edicao:'2020'}).total,183);
  assert.equal(f({edicao:'2020',dia:'2º dia'}).total,88);
  assert.equal(f({edicao:'2020',dia:'1º dia'}).total,95);
  for(const [l,pgs] of [['Inglês',[2,2,3,3,3]],['Espanhol',[4,4,5,5,5]]]) {
    const r=f({edicao:'2020',idioma:l}).itens;
    assert.ok(r.every(o=>o.anoAplicacao===2021 && o.edicao===2020));
    assert.deepEqual(r.map(o=>o.pagina),pgs);
  }
  assert.equal(f({edicao:'2021'}).total,184);
  assert.ok(f({edicao:'2020'}).itens.every(x=>x.edicao===2020 && x.anoAplicacao===2021));
  assert.equal(indice.itens.find(x=>x.id==='2020-178').url,'https://download.inep.gov.br/enem/provas_e_gabaritos/2020_PV_impresso_D2_CD7.pdf#page=31');
  for(const n of [135,157]) assert.ok(indice.itens.every(x=>x.id!=='2020-'+n));
  for(const n of [94,114,129,141,143,156]) assert.ok(indice.itens.some(x=>x.id==='2020-'+n));
  const c2020=cadernos.find(c=>c.edicao===2020 && c.prova.includes('_D1_'));
  for(const anoAplicacao of [2019,2020,'2021',2023]) {
    assert.throws(()=>abrirIndice([{...c2020,anoAplicacao}]),/Acervo incompatível/);
  }
});

test('2019: caderno azul regular usa o caminho histórico do Inep, sem aceitar outras aplicações', () => {
  const f = p => buscar(indice,new URLSearchParams(p));
  assert.equal(f({edicao:'2019',dia:'2º dia'}).total,90);
  assert.equal(f({edicao:'2019',dia:'1º dia'}).total,95);
  assert.equal(f({edicao:'2019'}).total,185);
  for(const [idioma,pgs] of [['Inglês',[2,2,2,3,3]],['Espanhol',[3,3,4,4,4]]]) {
    assert.deepEqual(f({edicao:'2019',idioma}).itens.map(o=>o.pagina),pgs);
  }
  assert.ok(indice.itens.find(o=>o.id==='2019-5-es').url.endsWith('/2019_PV_impresso_D1_CD1.pdf#page=4'));
  const i = f({edicao:'2019',q:'probabilidade condicional'}).itens[0];
  assert.equal(i.id,'2019-173');
  assert.equal(i.url,'https://download.inep.gov.br/educacao_basica/enem/provas/2019/2019_PV_impresso_D2_CD7.pdf#page=28');
  const c=cadernos.find(o=>o.edicao===2019);
  assert.throws(()=>abrirIndice([{...c,prova:c.prova.replace('_impresso_', '_reaplicacao_PPL_')}]),/Acervo incompatível/);
});

test('2018 D2 mantém só referências válidas do azul com os links históricos', () => {
  const f=p=>buscar(indice,new URLSearchParams({edicao:'2018',...p}));
  assert.equal(f({dia:'2º dia'}).total,89);
  assert.equal(f({dia:'1º dia'}).total,95);
  assert.ok(indice.itens.every(x=>x.id!=='2018-163'));
  for(const n of [150,170,180]) assert.ok(indice.itens.some(x=>x.id==='2018-'+n));
  assert.equal(indice.itens.find(x=>x.id==='2018-166').url,
    'https://download.inep.gov.br/educacao_basica/enem/provas/2018/2018_PV_impresso_D2_CD7.pdf#page=26');
});

test('2018 D1 mantém as duas línguas alternativas e páginas originais', () => {
  const f=p=>buscar(indice,new URLSearchParams({edicao:'2018',...p}));
  assert.equal(f({}).total,184);
  for(const [idioma,pgs] of [['Inglês',[2,2,2,2,3]],['Espanhol',[3,3,4,4,4]]]) {
    assert.deepEqual(f({idioma, dia:'1º dia'}).itens.map(o=>o.pagina),pgs);
  }
  assert.ok(indice.itens.find(o=>o.id==='2018-4-en').url.endsWith('/2018_PV_impresso_D1_CD1.pdf#page=2'));
  assert.ok(indice.itens.find(o=>o.id==='2018-4-es').url.endsWith('/2018_PV_impresso_D1_CD1.pdf#page=4'));
});

test('2017 D2 distingue caderno regular, não omite a 167 e mantém links históricos', () => {
  const f=p=>buscar(indice,new URLSearchParams({edicao:'2017',...p}));
  assert.equal(f({dia:'2º dia'}).total,90);
  assert.equal(f({dia:'1º dia'}).total,95);
  const i=f({q:'probabilidade total'}).itens[0];
  assert.equal(i.id,'2017-179');
  assert.equal(i.url,'https://download.inep.gov.br/educacao_basica/enem/provas/2017/2017_PV_impresso_D2_CD7.pdf#page=31');
  assert.ok(indice.itens.some(i=>i.id==='2017-167'));
});

test('2017 D1 fecha o recorte de vinte cadernos sem misturar os idiomas', () => {
  const f=p=>buscar(indice,new URLSearchParams({edicao:'2017',...p}));
  assert.equal(f({}).total,185);
  for(const [idioma,pgs] of [['Inglês',[2,2,2,3,3]],['Espanhol',[3,4,4,4,5]]]) {
    assert.deepEqual(f({idioma,dia:'1º dia'}).itens.map(o=>o.pagina),pgs);
  }
  assert.equal(cadernos.length,20);
  for(let edicao=2017;edicao<=2026;edicao++) {
    const lotes=cadernos.filter(c=>c.edicao===edicao);
    assert.equal(lotes.length,2);
    for(const dia of [1,2]) assert.equal(lotes.filter(c=>c.prova.endsWith(dia===1?'D1_CD1.pdf':'D2_CD7.pdf')).length,1);
  }
});
