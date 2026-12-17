import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ficha = JSON.parse(readFileSync(new URL('../bases/unb/consulta-2027-2-d1-conhecimentos-ii.json', import.meta.url)));

test('Conhecimentos II registra o caderno, não um banco de questões', () => {
  assert.equal(ficha.schema, 'prepara.inventario-caderno-documental.v1');
  assert.equal(ficha.somente_consulta_documental, true);
  assert.equal(ficha.edicao_ingresso, '2027.2');
  assert.deepEqual(Object.keys(ficha).sort(), [
    'edicao_ingresso', 'fontes', 'nota', 'observado_no_caderno',
    'prova', 'recorte', 'schema', 'somente_consulta_documental', 'titulo',
  ]);
  const observado = ficha.observado_no_caderno;
  assert.equal(observado.paginas_pdf, 11);
  assert.equal(observado.posicoes_numeradas, 100);
  assert.deepEqual(observado.formatos_explicitos, { B: 1, C: 6, D: 1 });
  assert.equal(observado.outras_posicoes_sem_classificacao_neste_inventario, 92);
  assert.match(ficha.nota, /Não há vínculo validado com a chave/);
});

test('Conhecimentos II só aponta para o índice e o caderno oficiais', () => {
  assert.equal(ficha.fontes.length, 2);
  assert.deepEqual(ficha.fontes.map(f => f.papel), ['indice_oficial', 'caderno_oficial']);
  assert.equal(ficha.fontes[0].url, 'https://www.cebraspe.org.br/vestibulares/vestunb_27/');
  assert.match(ficha.fontes[1].url, /^https:\/\/cdn\.cebraspe\.org\.br\/vestibulares\/vestunb_27\/arquivos\/[A-F0-9]{64}\.pdf$/);
});
