import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2021D2Azul} from '../bases/enem/2021-regular-d2-c7/index.mjs';

test('2021 D2: 45 de Natureza, 44 de Matemática, sem chave ou ocorrência anulada', () => {
  const itens = carregarEnem2021D2Azul();
  assert.deepEqual(itens.map(x=>Number(x.numero)),
    Array.from({length:90},(_,i)=>91+i).filter(n=>n!==138));
  assert.equal(itens.filter(x=>x.trilhas[0].disciplina==='Matemática').length,44);
  assert.equal(itens.find(x=>x.numero==='146').trilhas[0].assunto,'Coeficiente de variação');
  assert.ok(itens.every(x=>x.correcao==='pendente' && !('gabarito' in x)));
});
