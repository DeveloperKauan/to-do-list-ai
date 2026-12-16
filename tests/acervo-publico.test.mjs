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
  assert.deepEqual(cadernos.map(c => c.itens.length), [89,89,87,89,95]);
  assert.equal(indice.itens.length, 449);
  assert.equal(new Set(indice.itens.map(o => o.id)).size, 449);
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
  assert.equal(buscar(indice, new URLSearchParams('edicao=2024&edicao=2023')).total, 178);
  assert.equal(buscar(indice, new URLSearchParams('q=busca_sem_resultado')).total, 0);
});

test('paginação preserva critérios e rejeita PDF de outra origem ou caderno incompatível', () => {
  const q = new URLSearchParams({edicao:'2025'});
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
