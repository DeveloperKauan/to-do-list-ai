import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const unesp = JSON.parse(readFileSync(new URL('../bases/unesp/consulta-2027-f1-imprensa.json', import.meta.url)));
const unicamp = JSON.parse(readFileSync(new URL('../bases/unicamp/consulta-2027-f1-q-y.json', import.meta.url)));

const camposDocumentais = [
  'edicao_ingresso', 'fontes', 'nota', 'observado_no_caderno',
  'prova', 'recorte', 'schema', 'somente_consulta_documental', 'titulo',
];

function confereFicha(ficha, prova, observado, fontes) {
  assert.deepEqual(Object.keys(ficha).sort(), camposDocumentais);
  assert.equal(ficha.schema, 'prepara.inventario-caderno-documental.v1');
  assert.equal(ficha.prova, prova);
  assert.equal(ficha.edicao_ingresso, '2027');
  assert.equal(ficha.somente_consulta_documental, true);
  assert.deepEqual(ficha.observado_no_caderno, observado);
  assert.deepEqual(ficha.fontes, [
    { papel: 'indice_oficial', url: fontes[0] },
    { papel: 'caderno_oficial', url: fontes[1] },
  ]);
  assert.match(ficha.nota, /não habilita exercícios nem correção/);
  for (const campo of ['titulo', 'recorte', 'nota']) {
    assert.equal(typeof ficha[campo], 'string');
    assert.ok(!ficha[campo].includes('://'));
  }
}

test('Unicamp conta Q e Y uma vez, sem outros cadernos ou dados de correção', () => {
  confereFicha(unicamp, 'unicamp', {
    fase: 1,
    data_aplicacao: '2026-10-18',
    versao_publicada: 'Q e Y',
    paginas_pdf: 25,
    posicoes_numeradas: 72,
  }, [
    'https://www.comvest.unicamp.br/ingresso-2027/vestibular-2027/',
    'https://www.comvest.unicamp.br/vest2027/F1/F1_2027_Q_Y.pdf',
  ]);
});

test('Unesp identifica somente o caderno de imprensa e suas 90 posições', () => {
  confereFicha(unesp, 'unesp', {
    fase: 1,
    data_aplicacao: '2026-11-22',
    versao_publicada: 'Divulgação à imprensa',
    posicoes_numeradas: 90,
  }, [
    'https://www.vunesp.com.br/VNSP2514',
    'https://documento.vunesp.com.br/documento/stream/ODA3NTIxNQ%3d%3d',
  ]);
});

test('a allowlist não aceita uma troca de versão, novos links ou campos de exercício', () => {
  const esperado = unicamp.observado_no_caderno;
  const fontes = unicamp.fontes.map(f => f.url);
  const verifica = entrada => confereFicha(entrada, 'unicamp', esperado, fontes);
  const adulteradas = [
    { ...unicamp, observado_no_caderno: { ...esperado, versao_publicada: 'T e X' } },
    { ...unicamp, observado_no_caderno: { ...esperado, posicoes_numeradas: 144 } },
    { ...unicamp, observado_no_caderno: { ...esperado, aliases: ['R'] } },
    { ...unicamp, fontes: [...unicamp.fontes, { papel: 'assertiva_extra', url: fontes[1] }] },
    { ...unicamp, fontes: [unicamp.fontes[0], { ...unicamp.fontes[1], url: fontes[1].replace('Q_Y', 'R_Z') }] },
    { ...unicamp, somente_consulta_documental: false },
    { ...unicamp, exercicios: [] },
  ];
  assert.doesNotThrow(() => verifica(unicamp));
  for (const entrada of adulteradas) assert.throws(() => verifica(entrada), { name: 'AssertionError' });
});
