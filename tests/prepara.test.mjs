import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { topics, subjects } from '../prepara/demo.js';
import { fresh, state, record, save, load, overview, diagnostic } from '../prepara/state.js';
import { report } from '../prepara/report.js';
import { matches, filters, progress, writing, dashboard } from '../prepara/workspace.js';
import { practice, tutorContent } from '../prepara/practice.js';

beforeEach(() => {
  Object.assign(state, fresh());
  Object.assign(filters, { subject: '', status: '', search: '' });
});
test('os exemplos cobrem uma rodada e o painel indica o erro antes de um acerto com dica', () => {
  assert.deepEqual(
    diagnostic.map((q) => topics[q.topic].subject),
    subjects,
  );
  const [a, b] = diagnostic;
  record(a, a.correct, true, true);
  record(b, (b.correct + 1) % b.choices.length, false, true);
  assert.equal(overview()[0].id, b.topic);
  record(b, b.correct, false, false);
  assert.equal(overview()[0].id, a.topic);
  assert.ok(matches(true).includes('Sem dica'));
});
test('a tentativa em aberto não revela a correção nem no tutor', () => {
  const q = diagnostic[0];
  const context = { exam: true, draft: {}, q, l: topics[q.topic] };
  assert.ok(!practice(context).includes(q.solution));
  assert.ok(!JSON.stringify(tutorContent(context)).includes(q.solution));
  context.attempt = record(q, q.correct, false, true);
  assert.ok(practice(context).includes(q.solution));
  assert.ok(JSON.stringify(tutorContent(context)).includes(q.solution));
});
test('refazer uma questão mantém o resultado do diagnóstico original', () => {
  for (const q of diagnostic) record(q, q.correct, false, true);
  const q = diagnostic[1];
  record(q, (q.correct + 1) % q.choices.length, false, false);
  assert.ok(dashboard(true).includes('Você acertou 8 de 8'));
  assert.equal(report().match(/<details>/g).length, 8);
  assert.equal(overview()[0].stage, 'rever');
});
test('busca sem acento combinada com favoritos e erros', () => {
  const q = diagnostic[0];
  filters.status = 'Salvas';
  filters.search = 'matematica';
  assert.ok(!matches(true).includes(q.text));
  state.bookmarks.push(q.id);
  assert.ok(matches(true).includes(q.text));
  filters.status = 'Para rever';
  assert.ok(!matches(true).includes(q.text));
  record(q, (q.correct + 1) % 4, false, false);
  assert.ok(matches(true).includes(q.text));
});
test('rascunhos e anotações são renderizados como texto', () => {
  const text = '</textarea><img src=x onerror="alert(1)">';
  state.notes[diagnostic[0].topic] = text;
  state.essay = text;
  assert.ok(!progress().includes(text));
  assert.ok(!writing().includes(text));
});
test('a troca de armazenamento preserva a rodada e remove a cópia antiga', () => {
  function storage() {
    const data = new Map();
    return {
      setItem: (k, v) => data.set(k, v),
      getItem: (k) => data.get(k),
      removeItem: (k) => data.delete(k),
      count: () => data.size,
    };
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage(), configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: storage(), configurable: true });
  const q = diagnostic[0];
  state.pending = record(q, q.correct, false, true);
  assert.ok(save(false));
  assert.equal(localStorage.count(), 0);
  assert.ok(save(true));
  assert.equal(sessionStorage.count(), 0);
  Object.assign(state, fresh());
  load();
  assert.equal(state.pending.id, q.id);
  assert.ok(save(false));
  assert.equal(localStorage.count(), 0);
});
