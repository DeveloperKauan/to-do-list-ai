import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../prepara/estudos.js';

const materia = (nome, peso = 2) => ({ nome, peso, frentes: [] });

test('arquivo estranho é normalizado sem levar marcação para atributos', () => {
  const d = S.normalizar({
    tema: 'x', cor: '"><img>', perfil: { nome: 7, foto: 'javascript:alert(1)' },
    espacos: [{ id: '"><script>', modo: 'outro', tarefas: [{ id: 'a"b', titulo: 'ok', data: 'ontem', hora: '99:99' }], cursos: [{ url: 'javascript:alert(1)' }] }],
  });
  const e = d.espacos[0];
  assert.equal(d.tema, 'auto');
  assert.equal(d.cor, 'mata');
  assert.equal(d.perfil.foto, '');
  assert.match(e.id, /^[\w-]+$/);
  assert.match(e.tarefas[0].id, /^[\w-]+$/);
  assert.equal(e.modo, 'vestibular');
  assert.equal(e.tarefas[0].data, S.dia());
  assert.equal(e.tarefas[0].hora, '');
  assert.equal(e.cursos[0].url, '');
});

test('arquivo ilegível não é sobrescrito', () => {
  let guardado = '{quebrado';
  const storage = { getItem: () => guardado, setItem: (_, v) => (guardado = v) };
  assert.equal(S.carregar(storage), false);
  assert.equal(S.guardar(storage), false);
  assert.equal(guardado, '{quebrado');
});

test('descanso não quebra a sequência; um dia de estudo em branco quebra', () => {
  const e = S.normalizarEspaco({
    descanso: [6],
    sessoes: ['2026-12-28', '2026-12-26', '2026-12-25'].map((data) => ({ data, min: 30 })),
  });
  // 27/12/2026 é domingo (descanso).
  assert.equal(S.sequencia(e, '2026-12-28'), 3);
  assert.equal(S.sequencia(e, '2026-12-29'), 3); // hoje ainda em branco
  assert.equal(S.sequencia(e, '2026-12-30'), 0);
});

test('revisão espaçada afasta o acerto e traz o erro de volta no mesmo dia', () => {
  const c = { intervalo: 0, facilidade: 2.5, vence: '2026-01-01' };
  S.revisar(c, 2, '2026-01-01');
  assert.equal(c.vence, '2026-01-02');
  S.revisar(c, 2, '2026-01-02');
  assert.equal(c.intervalo, 3);
  S.revisar(c, 2, '2026-01-05');
  assert.equal(c.intervalo, 8);
  S.revisar(c, 0, '2026-01-13');
  assert.equal(c.vence, '2026-01-13');
});

test('cronograma respeita dias sem tempo e dá mais blocos à matéria prioritária', () => {
  const blocos = S.gerarCronograma([materia('A', 3), materia('B', 1)], [100, 100, 100, 100, 0, 0, 0]);
  assert.ok(blocos.every((b) => b.dia < 4));
  assert.equal(blocos.length, 8);
  assert.ok(blocos.filter((b) => b.materia === 'A').length > blocos.filter((b) => b.materia === 'B').length);
  assert.deepEqual(S.gerarCronograma([], [100]), []);
});
