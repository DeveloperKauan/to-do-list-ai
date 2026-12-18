import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ficha = JSON.parse(readFileSync(new URL('../bases/uel/consulta-2027-d1-ingles-t1.json', import.meta.url)));

test('UEL Inglês Tipo 1 registra a cobertura documental, sem expor itens ou chave', () => {
  assert.deepEqual(Object.keys(ficha).sort(), [
    'caderno', 'cobertura', 'data_aplicacao', 'edicao_ingresso', 'fontes',
    'nota', 'prova', 'recorte', 'schema', 'somente_consulta_documental', 'titulo',
  ]);
  assert.equal(ficha.schema, 'prepara.inventario-caderno-indexado.v1');
  assert.equal(ficha.prova, 'uel');
  assert.equal(ficha.edicao_ingresso, '2027');
  assert.equal(ficha.data_aplicacao, '2026-10-18');
  assert.equal(ficha.somente_consulta_documental, true);
  assert.deepEqual(ficha.caderno, {
    dia: 1, tipo: 1, idioma: 'Inglês', verificacao: 'listado_no_indice_oficial',
  });
  assert.deepEqual(ficha.cobertura, {
    posicoes_no_gabarito_definitivo: 60,
    origem_da_contagem: 'texto_indexado',
    vinculo_por_posicao_validado: false,
  });
  assert.match(ficha.nota, /arquivo não foi conferido/);
  assert.deepEqual(ficha.fontes, [{
    papel: 'indice_oficial',
    url: 'https://www.cops.uel.br/v2/ProvasGabaritos/DivulgacaoProvasGabaritos1DiaVestibularDefinitivo/Selecao/400/Atividade/21824',
  }]);
});
