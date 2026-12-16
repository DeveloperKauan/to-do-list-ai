import {test} from 'node:test';
import assert from 'node:assert/strict';
import m from '../bases/provao/2023-vunesp-seed2303/manifesto.json' with {type:'json'};

test('96 links primários em 12 grupos separados, sem publicar questões ou validar gabarito definitivo',()=>{
  assert.equal(m.lotes.length,12);
  assert.equal(m.sincronizaApp,false);
  assert.deepEqual(new Set(m.lotes.map(l=>l.aplicacao)),new Set(['principal','segunda']));
  assert.equal(new Set(m.lotes.map(l=>[l.aplicacao,l.serie,l.dia].join('/'))).size,12);
  const urls = [];
  for(const l of m.lotes) {
    assert.ok([1,2,3].includes(l.serie) && [1,2].includes(l.dia));
    assert.equal(l.definitivoConfirmado,false);
    for(const valores of [l.cadernos,l.gabaritos]) {
      assert.deepEqual(valores.map(r=>r.versao),[1,2,3,4]);
      for(const r of valores) {
        assert.match(r.url,/^https:\/\/documento\.vunesp\.com\.br\/documento\/stream\/[\w%]+$/);
        assert.match(r.publicadoEm,/^2023-\d{2}-\d{2}$/);
        assert.ok(Object.keys(r).every(k=>['versao','url','publicadoEm','sha256'].includes(k)));
        urls.push(r.url);
      }
    }
  }
  assert.equal(urls.length,m.documentosListados);
  assert.equal(new Set(urls).size,96);
  const piloto=m.lotes.filter(l=>l.status==='par-v1-conferido');
  assert.equal(piloto.length, m.paresConferidos);
  assert.deepEqual(piloto.map(l=>[l.aplicacao,l.serie,l.dia,l.codigoConfirmadoV1,l.posicoesConfirmadasV1]),[
    ['principal',3,1,'017',48],['principal',3,2,'018',42]]);
  assert.equal(m.lotes.flatMap(l=>[...l.cadernos,...l.gabaritos]).filter(r=>r.sha256).length,4);
});
