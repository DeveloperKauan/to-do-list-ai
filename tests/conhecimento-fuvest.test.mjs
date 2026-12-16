import test from 'node:test';
import assert from 'node:assert/strict';
import d from '../bases/conhecimento/fuvest/2027/edital.json' with {type:'json'};

const f=Object.fromEntries(d.fatos.map(x=>[x.id,x]));
test('cada afirmação da Fuvest é datada e aponta para fonte oficial lida',()=>{
  assert.equal(d.edicao,2027);
  assert.equal(d.anoIngresso,2027);
  assert.equal(d.anoAplicacao,2026);
  assert.equal(Object.keys(f).length,d.fatos.length);
  for(const x of d.fatos) {
    assert.ok(x.resumo.trim().length>20 && x.fontes.length);
    assert.ok(x.fontes.every(id=>d.fontes[id]?.estado==='consultado'));
    for(const campo of ['inicio','fim','data']) if(x[campo]) assert.equal(new Date(x[campo]).toISOString().slice(0,10),x[campo]);
    if(x.inicio && x.fim) assert.ok(x.inicio<=x.fim);
  }
  for(const x of Object.values(d.fontes)) {
    const u=new URL(x.url);
    assert.equal(u.protocol,'https:');
    assert.ok(['fuvest.br','www.fuvest.br'].includes(u.hostname));
  }
});
test('2027 preserva o formato e não converte um retrato em vaga, matrícula ou resultado',()=>{
  assert.equal(f.inscricao.temporalidade,'encerrado-na-data-da-checagem');
  assert.equal(f['isencao-reducao'].fim,'2026-07-10');
  assert.equal(f['primeira-chamada'].data,'2027-01-26');
  assert.equal(f['primeira-chamada'].temporalidade,'previsto-na-data-da-checagem');
  assert.equal(f['vagas-normativas'].vagas,8147);
  assert.deepEqual(d.divergencias[0].observacoes.map(x=>x.valor),[106165,106169]);
  assert.equal(f['f1'].objetivas,80);
  assert.equal(f['f2-dia1'].discursivas,10);
  assert.equal(f['f2-dia2'].discursivas,12);
  assert.deepEqual(f['vagas-musica-eca'].modalidades,{AC:25,EP:15,PPI:10});
  assert.notEqual(f['inscritos-retrato-outubro'].inscritos,f['inscritos-retrato-outubro'].concorrentesVaga);
});
