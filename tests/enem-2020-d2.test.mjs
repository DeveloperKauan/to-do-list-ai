import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2020D2Azul} from '../bases/enem/2020-regular-d2-c7/index.mjs';

test('2020 D2: edição diferente do ano de aplicação, 44 por área, sem anuladas', () => {
  const itens = carregarEnem2020D2Azul();
  assert.deepEqual(itens.map(x=>Number(x.numero)),
    Array.from({length:90},(_,i)=>91+i).filter(n=>n!==135 && n!==157));
  assert.equal(itens.filter(x=>x.trilhas[0].disciplina==='Matemática').length,44);
  assert.ok(itens.every(x=>x.edicao===2020 && x.anoAplicacao===2021 && x.correcao==='pendente' && !('gabarito' in x)));
});
