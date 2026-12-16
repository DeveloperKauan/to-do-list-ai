import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2018D2Azul} from '../bases/enem/2018-regular-d2-c7/index.mjs';

test('2018 D2: 89 referências, excluída a anulada azul 163', () => {
  const itens = carregarEnem2018D2Azul();
  assert.deepEqual(itens.map(x=>Number(x.numero)),
    Array.from({length:90},(_,i)=>91+i).filter(n=>n!==163));
  assert.equal(itens.filter(x=>x.trilhas[0].disciplina==='Matemática').length,44);
  assert.ok(itens.every(x=>x.edicao===2018 && x.correcao==='pendente' && !('gabarito' in x)));
});
