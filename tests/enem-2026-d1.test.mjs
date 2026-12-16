import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2026D1Azul} from '../bases/enem/2026-regular-d1-c1/index.mjs';
import manifesto from '../bases/enem/2026-regular-d1-c1/manifesto.json' with {type:'json'};

test('2026 dia 1: 95 referências, mas somente 90 posições por idioma escolhido', () => {
  const dados = carregarEnem2026D1Azul();
  for(const lingua of ['Inglês','Espanhol']) {
    const selecao = dados.filter(r=>!r.idioma || r.idioma===lingua);
    assert.deepEqual(selecao.map(r=>Number(r.numero)),Array.from({length:90},(_,i)=>i+1));
  }
  assert.equal(new Set(dados.map(r=>r.id)).size,95);
  assert.equal(new Set(dados.map(r=>r.ocorrencia)).size,95);
  assert.equal(manifesto.posicoesPorParticipante,90);
  for (const r of dados) {
    assert.equal(r.dia,1);
    assert.equal(r.correcao,'pendente');
    assert.equal(r.classificacao,'sugerida');
    assert.ok(!('gabarito' in r) && !('solucao' in r) && !('fonteCorrecao' in r));
    assert.match(r.url,/2026_PV_impresso_D1_CD1\.pdf#page=\d+$/);
  }
  assert.deepEqual(dados.filter(r=>r.textoBasePagina===6).map(r=>r.numero),['9','10','11','12','13']);
  assert.deepEqual(dados.filter(r=>r.textoBasePagina===20).map(r=>r.numero),['46','47','48','49','50']);
});
