import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2025D1Azul} from '../bases/enem/2025-regular-d1-c1/index.mjs';
import {carregarD1Azul} from '../bases/enem/d1-azul.mjs';
import manifesto from '../bases/enem/2025-regular-d1-c1/manifesto.json' with {type:'json'};
import itens from '../bases/enem/2025-regular-d1-c1/itens.json' with {type:'json'};

test('2025 dia 1: ambas as variantes têm 90 posições e jamais expõem chave', () => {
  const dados = carregarEnem2025D1Azul();
  for (const lingua of ['Inglês','Espanhol']) {
    assert.deepEqual(dados.filter(r=>!r.idioma || r.idioma===lingua).map(r=>Number(r.numero)),
      Array.from({length:90},(_,i)=>i+1));
  }
  assert.equal(new Set(dados.map(r=>r.id)).size,95);
  assert.equal(new Set(dados.map(r=>r.ocorrencia)).size,95);
  assert.ok(dados.every(r=>r.correcao==='pendente' && r.classificacao==='sugerida' && !('gabarito' in r) && !('solucao' in r)));
  assert.deepEqual(dados.filter(r=>r.textoBasePagina===6).map(r=>r.numero),['6','7','8','9','10']);
});

test('falha se a ordem inglês/espanhol mudar, ou se misturar outro caderno ou dia', () => {
  assert.throws(()=>carregarD1Azul({...manifesto,dia:2},itens),TypeError);
  assert.throws(()=>carregarD1Azul({...manifesto,caderno:'7 Azul'},itens),TypeError);
  assert.throws(()=>carregarD1Azul(manifesto,[...itens.slice(5,10),...itens.slice(0,5),...itens.slice(10)]),TypeError);
  assert.throws(()=>carregarD1Azul(manifesto,[{...itens[0],pagina:0},...itens.slice(1)]),TypeError);
});
