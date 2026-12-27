import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const camposDocumentais = [
  'edicao_ingresso', 'fontes', 'nota', 'observado_no_caderno',
  'prova', 'recorte', 'schema', 'somente_consulta_documental', 'titulo',
];
const sha = s => createHash('sha256').update(s, 'utf8').digest('hex');
const contratos = [
  {
    arquivo: 'consulta-2026-f1-q-x.json',
    pin: 'bce79b91833abb3a371c7b73a96d11c3ef801234ee77776c648b5def093abbfe',
    edicao: '2026',
    observado: { fase: 1, data_aplicacao: '2025-10-26', versao_publicada: 'Q e X', paginas_pdf: 27, posicoes_numeradas: 72 },
    fonte: ['https://www.comvest.unicamp.br/ingresso-2026/vestibular-2026/', 'https://www.comvest.unicamp.br/vest2026/F1/f12026Q_X.pdf'],
  },
  {
    arquivo: 'consulta-2027-f1-q-y.json',
    pin: '247a546af29f341d5361c3e2567e159672a1d30e806fe038925aa6f96bdaa096',
    edicao: '2027',
    observado: { fase: 1, data_aplicacao: '2026-10-18', versao_publicada: 'Q e Y', paginas_pdf: 25, posicoes_numeradas: 72 },
    fonte: ['https://www.comvest.unicamp.br/ingresso-2027/vestibular-2027/', 'https://www.comvest.unicamp.br/vest2027/F1/F1_2027_Q_Y.pdf'],
  },
  {
    arquivo: 'consulta-2027-f2-d2-cet.json',
    pin: '6c683bbaa14c30c000e3085fa4bdfbf11fb490c27db3ab0b7a483d6bf8574725',
    edicao: '2027',
    observado: { fase: 2, dia: 2, data_aplicacao: '2026-11-30', versao_publicada: 'CET', paginas_pdf: 21, posicoes_numeradas: 18 },
    fonte: ['https://www.comvest.unicamp.br/ingresso-2027/vestibular-2027/', 'https://www.comvest.unicamp.br/vest2027/F2/provas/2027F2CE.pdf'],
  },
];
function confereFicha(ficha, contrato) {
  assert.deepEqual(Object.keys(ficha).sort(), camposDocumentais);
  assert.equal(ficha.schema, 'prepara.inventario-caderno-documental.v1');
  assert.equal(ficha.prova, 'unicamp');
  assert.equal(ficha.edicao_ingresso, contrato.edicao);
  assert.equal(ficha.somente_consulta_documental, true);
  assert.deepEqual(ficha.observado_no_caderno, contrato.observado);
  assert.deepEqual(ficha.fontes, [
    { papel: 'indice_oficial', url: contrato.fonte[0] },
    { papel: 'caderno_oficial', url: contrato.fonte[1] },
  ]);
  assert.match(ficha.nota, /não habilita exercícios nem correção/);
  for (const campo of ['titulo', 'recorte', 'nota']) {
    assert.equal(typeof ficha[campo], 'string');
    assert.ok(ficha[campo].length > 0 && !ficha[campo].includes('://'));
  }
  assert.equal(Number(ficha.edicao_ingresso) - Number(ficha.observado_no_caderno.data_aplicacao.slice(0, 4)), 1);
  if (ficha.observado_no_caderno.fase === 2) {
    assert.match(ficha.nota, /questões-pai/);
    assert.match(ficha.nota, /sem somar alíneas/);
    assert.match(ficha.nota, /não representa toda a segunda fase/);
    assert.match(ficha.nota, /não uma equivalência de variantes/);
  }
}
const arquivos = new Map(contratos.map(c => [
  c.arquivo,
  readFileSync(new URL('../bases/unicamp/' + c.arquivo, import.meta.url), 'utf8'),
]));
const fichas = new Map([...arquivos].map(([a, s]) => [a, JSON.parse(s)]));
for (const c of contratos) test(c.arquivo + ': contrato documental fechado e bytes íntegros', () => {
  assert.equal(sha(arquivos.get(c.arquivo)), c.pin);
  confereFicha(fichas.get(c.arquivo), c);
});

function projetaPosicoes(f) {
  const o = f.observado_no_caderno;
  return Array.from({ length: o.posicoes_numeradas }, (_, p) =>
    JSON.stringify([f.prova, f.edicao_ingresso, o.fase, o.dia ?? null, o.data_aplicacao, o.versao_publicada, p + 1]));
}
test('três cadernos distintos, posição por documento e não por variante ou alínea', () => {
  const porCaderno = [...fichas.values()].map(projetaPosicoes);
  assert.deepEqual(porCaderno.map(r => r.length), [72, 72, 18]);
  assert.equal(new Set(porCaderno.flat()).size, 162);
  // Esta é uma cardinalidade do inventário de três documentos, não o total integral de qualquer fase/edição.
  assert.equal(porCaderno[2].length, 18);
  assert.equal(porCaderno[2].filter(s => JSON.parse(s).at(-1) === 18).length, 1);
});
test('mutações de edição, data, par, dia, contagem, URL e permissão são recusadas', () => {
  for (const c of contratos) {
    const b = fichas.get(c.arquivo), o = b.observado_no_caderno;
    const entradas = [
      { ...b, edicao_ingresso: '2099' },
      { ...b, somente_consulta_documental: false },
      { ...b, exercicios: [] },
      { ...b, observado_no_caderno: { ...o, data_aplicacao: c.edicao + '-01-01' } },
      { ...b, observado_no_caderno: { ...o, fase: o.fase === 1 ? 2 : 1 } },
      { ...b, observado_no_caderno: { ...o, dia: 1 } },
      { ...b, observado_no_caderno: { ...o, versao_publicada: 'T e X' } },
      { ...b, observado_no_caderno: { ...o, paginas_pdf: o.paginas_pdf + 1 } },
      { ...b, observado_no_caderno: { ...o, posicoes_numeradas: o.posicoes_numeradas * 2 } },
      { ...b, observado_no_caderno: { ...o, aliases: ['outra'] } },
      { ...b, fontes: [{ papel: 'indice_oficial', url: c.fonte[0] }, { papel: 'caderno_oficial', url: 'https://example.invalid/prova.pdf' }] },
      { ...b, fontes: [...b.fontes, { papel: 'chave', url: 'https://example.invalid/folha.pdf' }] },
    ];
    for (const x of entradas) assert.throws(() => confereFicha(x, c), { name: 'AssertionError' });
  }
  const c = contratos[2], b = fichas.get(c.arquivo), { dia, ...semDia } = b.observado_no_caderno;
  assert.throws(() => confereFicha({ ...b, observado_no_caderno: semDia }, c), { name: 'AssertionError' });
  assert.throws(() => confereFicha({ ...b, observado_no_caderno: { ...b.observado_no_caderno, posicoes_numeradas: 38 } }, c), { name: 'AssertionError' });
});
