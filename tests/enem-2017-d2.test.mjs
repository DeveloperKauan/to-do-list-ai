import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2017D2Azul} from '../bases/enem/2017-regular-d2-c7/index.mjs';

test('2017 D2: 90 referências no azul regular, sem anulações nessa chave', () => {
  const itens = carregarEnem2017D2Azul();
  assert.deepEqual(itens.map(x=>Number(x.numero)), Array.from({length:90},(_,i)=>91+i));
  assert.equal(itens.filter(x=>x.trilhas[0].disciplina==='Matemática').length,45);
  assert.ok(itens.every(x=>x.edicao===2017 && x.correcao==='pendente' && !('gabarito' in x)));
});
