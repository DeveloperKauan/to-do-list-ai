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
  assert.deepEqual(cadernos.map(c => c.itens.length), [89,89,87,89]);
  assert.equal(indice.itens.length, 354);
  assert.equal(new Set(indice.itens.map(o => o.id)).size, 354);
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
