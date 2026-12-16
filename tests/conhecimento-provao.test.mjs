import test from 'node:test';
import assert from 'node:assert/strict';
import dados from '../bases/conhecimento/provao/2026/edital.json' with {type:'json'};

const f=Object.fromEntries(dados.fatos.map(x=>[x.id,x]));
test('fatos do Provão indicam fontes oficiais e não inventam gabarito definitivo',()=>{
  assert.equal(dados.edicao,2026);
  assert.equal(dados.anoIngresso,2027);
  assert.equal(Object.keys(f).length,dados.fatos.length);
  for(const x of dados.fatos) {
    assert.ok(x.fontes.length&&x.fontes.every(k=>dados.fontes[k]));
    assert.ok(x.fontes.some(k=>dados.fontes[k].estado==='consultado'));
    for(const campo of ['inicio','fim','data','prazoRecursoFim','resultadoFinalPrevisto']) {
      if(x[campo]) assert.equal(new Date(x[campo]).toISOString().slice(0,10),x[campo]);
    }
    if(x.inicio&&x.fim) assert.ok(x.inicio<=x.fim);
  }
  for(const x of Object.values(dados.fontes)){
    const u=new URL(x.url);
    assert.equal(u.protocol,'https:');
    assert.ok(['documento.vunesp.com.br','www.vunesp.com.br','provaopaulistaseriado.vunesp.com.br','www.agenciasp.sp.gov.br','stcdndev.blob.core.windows.net','doe.sp.gov.br'].includes(u.hostname));
    if(x.sha256) assert.match(x.sha256,/^[0-9a-f]{64}$/);
  }
  assert.equal(f['resultados-recursos-iii'].definitivaConfirmada,false);
  assert.equal(f['resultados-recursos-iii'].temporalidade,'previsto-sem-publicacao-verificada');
  assert.equal(f['chave-inicial-iii'].data,'2026-12-07');
});
test('edição 2026 separa etapa, grupo, semestre, populações e escala',()=>{
  assert.deepEqual(f.formato.objetivasPorDia,[48,42]);
  assert.deepEqual(f.formato.disciplinaAusente,{I:'Sociologia',II:'Filosofia'});
  assert.equal(f['chamadas-1'].semestreIngresso,'2027/1');
  assert.equal(f['escolhas-e-chamadas-2'].semestreIngresso,'2027/2');
  assert.equal(f['escolhas-e-chamadas-2'].mesEscolhaPrevisto,'2027-03');
  assert.deepEqual(f['regular-conclusao-2026'].pesosPercentuais,{I:25,II:25,III:30,redacao:20});
  assert.deepEqual(f['eja-conclusao-2026'].pesosPercentuais,{I:null,II:null,III:80,redacao:20});
  assert.deepEqual(f.grupos.grupos,['A','B','C']);
  assert.equal(Object.values(f['vagas-normativas'].vagasEditalPorInstituicao).reduce((a,b)=>a+b,0),15819);
  assert.notEqual(dados.fontes['ret-anexos'].publicadoEm,dados.fontes['ret-anexos'].listadoEm);
});
