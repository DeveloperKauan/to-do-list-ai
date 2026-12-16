import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2022D2Azul} from '../bases/enem/2022-regular-d2-c7/index.mjs';

test('2022 D2: 157 fora, 141 presente, sem misturar máscara retrospectiva ou liberar resposta', () => {
  const dados=carregarEnem2022D2Azul();
  const validas=Array.from({length:90},(_,i)=>91+i).filter(n=>n!==157);
  assert.deepEqual(dados.map(r=>Number(r.numero)),validas);
  assert.equal(dados.filter(r=>r.trilhas[0].disciplina==='Matemática').length,44);
  assert.equal(dados.find(r=>r.numero==='141').trilhas[0].assunto,'Probabilidade');
  assert.ok(dados.every(r=>r.caderno==='7 Azul' && r.correcao==='pendente' &&
    r.classificacao==='sugerida' && !('gabarito' in r) && !('solucao' in r)));
});
