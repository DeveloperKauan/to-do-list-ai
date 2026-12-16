import test from 'node:test';
import assert from 'node:assert/strict';
import dados from '../bases/conhecimento/enem/2026/edital.json' with {type:'json'};

const dataValida = data => typeof data === 'string' && /^\d{4}-\d\d-\d\d$/.test(data) &&
  new Date(data).toISOString().slice(0,10)===data;
const fatos = Object.fromEntries(dados.fatos.map(f=>[f.id,f]));

test('cada afirmação da edição 2026 tem ao menos uma fonte oficial de conteúdo lido', () => {
  assert.equal(dados.edicao,2026);
  assert.equal(dados.natureza,'exame-nacional');
  assert.ok(dataValida(dados.conferidoEm));
  assert.equal(Object.keys(fatos).length,dados.fatos.length);
  for(const f of Object.values(fatos)){
    assert.ok(f.resumo.length>20 && f.fontes.length);
    assert.ok(f.fontes.every(id=>dados.fontes[id]));
    assert.ok(f.fontes.some(id=>dados.fontes[id].estado==='consultado'));
    for(const campo of ['inicio','fim','data']) if(f[campo]) assert.ok(dataValida(f[campo]));
    if(f.inicio && f.fim) assert.ok(f.inicio<=f.fim);
  }
  for(const s of Object.values(dados.fontes)){
    const u=new URL(s.url);
    assert.equal(u.protocol,'https:');
    assert.ok(['www.gov.br','www.in.gov.br','mecnormas.mec.gov.br'].includes(u.hostname));
    assert.ok(s.localizador && ['consultado','corroborado','referenciado'].includes(s.estado));
  }
});

test('não mistura prazos vigentes, históricos, regras estruturantes ou programas distintos', () => {
  assert.equal(fatos.inscricao.fim,'2026-06-12');
  assert.equal(fatos.taxa.fim,'2026-06-22');
  assert.equal(fatos.taxa.valorCentavos,8500);
  assert.equal(fatos['isencao-ausencia'].fim,'2026-04-30');
  assert.equal(fatos['idioma-inscricao-automatica'].fim,'2026-10-18');
  assert.equal(fatos['inscricao-automatica'].temporalidade,'recorte-da-edicao');
  for(const id of ['inscricao','taxa','pedido-reaplicacao']) assert.equal(fatos[id].temporalidade,'encerrado-na-data-da-checagem');
  assert.equal(fatos['resultado-previsto'].temporalidade,'previsto-na-data-da-checagem');
  assert.equal(fatos['aplicacao-reaplicacao'].temporalidade,'na-data-da-checagem');
  assert.equal(fatos['aplicacao-reaplicacao'].aplicacao,'reaplicacao');
  assert.equal(fatos['cotas-e-acesso'].tipo,'limite');
  assert.equal(fatos['dia-1'].objetivas+fatos['dia-2'].objetivas,180);
  assert.ok(fatos['dia-1'].redacao && !fatos['dia-2'].redacao);
  assert.ok(dados.evolucao.every(x=>x.fontes.every(id=>dados.fontes[id])));
});
