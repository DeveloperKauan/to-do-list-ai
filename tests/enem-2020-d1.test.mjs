import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2020D1Azul} from '../bases/enem/2020-regular-d1-c1/index.mjs';

test('2020 D1: 90 posições por opção de idioma e páginas do azul originais', () => {
  const dados=carregarEnem2020D1Azul();
  assert.equal(dados.length,95);
  for(const lingua of ['Inglês','Espanhol']) {
    assert.deepEqual(dados.filter(r=>!r.idioma || r.idioma===lingua).map(r=>Number(r.numero)),
      Array.from({length:90},(_,i)=>i+1));
  }
  assert.equal(new Set(dados.map(r=>r.id)).size,95);
  assert.ok(dados.every(r=>r.edicao===2020 && r.anoAplicacao===2021));
  assert.ok(dados.every(r=>r.correcao==='pendente' && !('gabarito' in r)));
  assert.equal(dados.find(r=>r.id.endsWith('q5-en')).url.split('#')[1],'page=3');
  assert.equal(dados.find(r=>r.id.endsWith('q5-es')).url.split('#')[1],'page=5');
});
