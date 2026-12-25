import test from 'node:test';
import assert from 'node:assert/strict';
import { bank, questions } from '../prepara/demo.js';
import { state, fresh, diagnostic, record } from '../prepara/state.js';
import { praticasEmAndamento, dashboard, catalog, matches, filters } from '../prepara/workspace.js';
import { home, retomarPraticas } from '../prepara/ui.js';

const P = 'porcentagem-1', F = 'funcao-1';
const limpar = () => {
  Object.assign(state, fresh());
  Object.assign(filters, { subject: '', status: '', search: '', page: 'exemplos' });
};
const ids = () => praticasEmAndamento().map(p => p.id);
const bloco = 'data-praticas-em-andamento';
const href = id => 'href="#questao/' + id + '"';
const pos = (s, t) => { const n = s.indexOf(t); assert.notEqual(n, -1, t); return n; };
const cartao = id => matches(true).split('<article class="panel exercise">').find(c => c.includes(href(id)));

test('rascunho vazio, posição inválida, outro ID/rodada ou ajuda incoerente não sinalizam retomada', () => {
  limpar();
  state.drafts = {
    'practice:porcentagem-1': {},
    'practice:funcao-1': { choice: 20, hint: true },
    'practice:chance-1': { showHint: true },
    'practice:velocidade-1': { choice: '1' },
    'practice:energia-1': { hint: 'true' },
    'practice:concentracao-1': [],
    'practice:desconhecido': { choice: 1 },
    ['exam:' + diagnostic[0].id]: { choice: 1 },
  };
  const antes = JSON.stringify(state);
  assert.deepEqual(ids(), []);
  assert.equal(retomarPraticas(praticasEmAndamento()), '');
  assert.equal(JSON.stringify(state), antes);
});

test('escolha válida ou ajuda real, mesmo ocultada, sem mesclar com resposta/rodada', () => {
  limpar();
  state.drafts['practice:' + F] = { hint: true, showHint: false };
  state.drafts['practice:' + P] = { choice: 1 };
  state.drafts['exam:' + diagnostic[0].id] = { choice: 2 };
  const antes = JSON.stringify(state);
  assert.deepEqual(ids(), [P, F]); // ordem do catálogo, não inserção
  const html = retomarPraticas(praticasEmAndamento());
  assert.match(html, /<details><summary>Escolher entre 2 práticas em andamento/);
  assert.ok(html.includes(href(P)) && html.includes(href(F)));
  assert.equal(JSON.stringify(state), antes);
  assert.deepEqual(state.answers, []);
  assert.deepEqual(state.run, []);
});

test('todos os exemplos conhecidos têm retomada exata, sem duplicar ou escolher mais recente', () => {
  limpar();
  for (const q of [...bank].reverse()) state.drafts['practice:' + q.id] = { choice: q.choices.length - 1 };
  const antes = JSON.stringify(state);
  assert.deepEqual(ids(), bank.map(q => q.id));
  const html = retomarPraticas(praticasEmAndamento());
  for (const q of bank) assert.equal(html.split(href(q.id)).length, 2);
  assert.equal(JSON.stringify(state), antes);
});

test('entrada e painel dão contexto sem substituir rodada ativa, nem reiniciar a concluída', () => {
  limpar();
  state.drafts['practice:' + P] = { choice: 1, hint: true };
  const praticas = praticasEmAndamento();
  const antes = JSON.stringify(state);
  let html = home(false, false, false, praticas);
  assert.ok(pos(html,bloco) < pos(html,'Experimentar agora'));
  assert.ok(html.includes(href(P)));
  html = dashboard();
  assert.ok(pos(html,bloco) < pos(html,'Experimente a rodada.'));
  assert.equal(JSON.stringify(state), antes);
  state.drafts['exam:' + diagnostic[0].id] = { choice: 2 };
  html = home(false,true,true,praticas);
  assert.ok(pos(html,'Retomar primeira questão') < pos(html,bloco));
  html = dashboard();
  assert.ok(pos(html,'Retome de onde parou.') < pos(html,bloco));
  delete state.drafts['exam:' + diagnostic[0].id];
  state.run = diagnostic.map(q => ({id:q.id,choice:0,hint:false,time:1}));
  state.answers = [...state.run];
  const completo = JSON.stringify(state);
  assert.ok(dashboard().includes(bloco));
  assert.ok(home(true,false,false,praticas).includes(href(P)));
  assert.equal(JSON.stringify(state),completo);
});

test('catálogo mantém filtro e Retomar prevalece sobre Refazer apenas no rascunho atual', () => {
  limpar();
  const q=questions[P];
  record(q,1,false,false);
  state.drafts['practice:' + P] = { choice: 2 };
  assert.ok(cartao(P).includes('<strong>Retomar '));
  const foco = () => dashboard().split('<section class="focus panel">')[1].split('</section>')[0];
  assert.ok(foco().includes('href="#questao/' + P + '">Retomar exemplo'));
  assert.ok(foco().includes('prática deste exemplo ainda não conferida'));
  assert.ok(!foco().includes('Refazer exemplo'));
  filters.status = 'Resolvidas';
  assert.ok(cartao(P).includes('<strong>Retomar '));
  assert.equal(filters.status, 'Resolvidas');
  filters.status = 'Não resolvidas';
  assert.equal(cartao(P), undefined);
  filters.status = '';
  const antes = JSON.stringify(state);
  assert.ok(catalog(true).includes('<strong>Retomar '));
  assert.equal(JSON.stringify(state), antes);
  delete state.drafts['practice:' + P]; // o gesto explícito Conferir usa essa remoção
  assert.ok(cartao(P).includes('<strong>Refazer '));
  assert.ok(foco().includes('href="#questao/' + P + '">Refazer exemplo'));
  assert.ok(!foco().includes('prática deste exemplo ainda não conferida'));
  assert.deepEqual(ids(), []);
  assert.equal(state.answers.length,1);
});
