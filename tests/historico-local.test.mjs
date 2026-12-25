import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { questions } from '../prepara/demo.js';
import { state, fresh, record, tentativaHistorica, REVISAO_DEMO } from '../prepara/state.js';

const q = questions['porcentagem-1'];
const limpar = () => Object.assign(state, fresh());
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('pin do conteúdo autoral deve corresponder ao blob real do demo', () => {
  const bytes = readFileSync(new URL('../prepara/demo.js', import.meta.url));
  const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
  assert.equal(REVISAO_DEMO, blob, 'Se demo.js mudar, atualizar a revisão sem migrar tentativas antigas');
});

test('duas respostas do mesmo exemplo e timestamp têm IDs distintos e resolução somente leitura', () => {
  limpar();
  const relogio = Date.now;
  let a,b;
  try {
    Date.now = () => 1000;
    a = record(q,1,false,false);
    b = record(q,0,true,false);
  } finally { Date.now = relogio; }
  assert.equal(a.time,b.time);
  assert.equal(a.id,b.id);
  assert.match(a.historicoId,uuid);
  assert.match(b.historicoId,uuid);
  assert.notEqual(a.historicoId,b.historicoId);
  assert.equal(a.demoRevisao,REVISAO_DEMO);
  assert.equal(b.demoRevisao,REVISAO_DEMO);
  assert.equal(state.answers.length,2);
  assert.deepEqual(state.run,[]);
  assert.equal(state.pending,null);
  const antes = JSON.stringify(state);
  assert.equal(tentativaHistorica(a.historicoId),a);
  assert.equal(tentativaHistorica(b.historicoId),b);
  assert.equal(tentativaHistorica('sem-id'),null);
  assert.equal(JSON.stringify(state),antes);
});

test('legado sem pin, revisão diferente e UUID duplicado falham fechados sem migração', () => {
  limpar();
  const a = record(q,1,false,false), b = record(q,0,false,false);
  const idA=a.historicoId,idB=b.historicoId;
  delete a.demoRevisao;
  b.demoRevisao='outra-revisao';
  const c=record(q,1,false,false);
  state.answers.push({...c,choice:0});
  const antes=JSON.stringify(state);
  assert.equal(tentativaHistorica(idA),null);
  assert.equal(tentativaHistorica(idB),null);
  assert.equal(tentativaHistorica(c.historicoId),null);
  assert.equal(tentativaHistorica(undefined),null);
  assert.equal(JSON.stringify(state),antes);
});

test('reset e nova resposta do mesmo exemplo no mesmo horário não reutilizam locator', () => {
  limpar();
  const relogio=Date.now;
  let a,b;
  try {
    Date.now=()=>1234;
    a=record(q,1,false,false);
    limpar();
    assert.equal(tentativaHistorica(a.historicoId),null);
    b=record(q,1,false,false);
  } finally { Date.now=relogio; }
  assert.notEqual(a.historicoId,b.historicoId);
  assert.equal(a.time,b.time);
  assert.equal(a.choice,b.choice);
  assert.equal(tentativaHistorica(a.historicoId),null);
  assert.equal(tentativaHistorica(b.historicoId),b);
});

test('rodada autoral usa a mesma ocorrência já gravada, sem segundo evento', () => {
  limpar();
  const a=record(q,1,false,true);
  state.pending=a;
  assert.equal(state.answers[0],a);
  assert.equal(state.run[0],a);
  const antes=JSON.stringify(state);
  assert.equal(tentativaHistorica(a.historicoId),a);
  assert.equal(JSON.stringify(state),antes);
});

test('falta ou colisão do gerador não impede resposta, mas não fabrica identidade histórica', () => {
  limpar();
  const descritor=Object.getOwnPropertyDescriptor(globalThis,'crypto');
  const id='12345678-1234-4234-8234-123456789abc';
  try {
    Object.defineProperty(globalThis,'crypto',{configurable:true,value:{randomUUID:()=>id}});
    const a=record(q,1,false,false), b=record(q,0,false,false);
    assert.equal(a.historicoId,id);
    assert.equal(Object.hasOwn(b,'historicoId'),false);
    assert.equal(Object.hasOwn(b,'demoRevisao'),false);
    assert.equal(tentativaHistorica(id),a);
    Object.defineProperty(globalThis,'crypto',{configurable:true,value:{}});
    const c=record(q,1,false,false);
    assert.equal(Object.hasOwn(c,'historicoId'),false);
    assert.equal(state.answers.length,3);
  } finally {
    if(descritor)Object.defineProperty(globalThis,'crypto',descritor);
    else delete globalThis.crypto;
  }
});
