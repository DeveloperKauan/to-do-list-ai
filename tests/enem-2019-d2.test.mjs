import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2019D2Azul} from '../bases/enem/2019-regular-d2-c7/index.mjs';

test('2019 D2: 90 posições regulares completas e 45 referências de Matemática', () => {
  const itens = carregarEnem2019D2Azul();
  assert.deepEqual(itens.map(x=>Number(x.numero)),Array.from({length:90},(_,i)=>91+i));
  assert.equal(itens.filter(x=>x.trilhas[0].disciplina==='Matemática').length,45);
  assert.ok(itens.every(x=>x.anoAplicacao===2019 && x.edicao===2019 && x.correcao==='pendente' &&
    !('gabarito' in x) && x.url.startsWith('https://download.inep.gov.br/educacao_basica/enem/provas/2019/')));
});
