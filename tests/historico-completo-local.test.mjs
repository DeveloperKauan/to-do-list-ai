import test from 'node:test';
import assert from 'node:assert/strict';
import { questions } from '../prepara/demo.js';
import { state, fresh, record, tentativaHistorica } from '../prepara/state.js';
import { progress } from '../prepara/workspace.js';

const q=questions['porcentagem-1'];
const limpar=()=>Object.assign(state,fresh());
const ids=html=>Array.from(html.matchAll(/href="#historico\/([^"]+)"/g),m=>m[1]);
const bloco=html=>html.match(/<details id="historico-anteriores"[^>]*>[\s\S]*?<\/details>/)?.[0];

test('até cinco respostas aparecem sem disclosure, com IDs e ordem existentes',()=>{
  limpar();
  for(let i=0;i<5;i++) record(q,i%4,false,false);
  const antes=JSON.stringify(state),html=progress();
  assert.equal(bloco(html),undefined);
  assert.deepEqual(ids(html),state.answers.map(a=>a.historicoId).reverse());
  assert.equal(JSON.stringify(state),antes);
});

test('mais de cinco: todas ocorrências em ordem de registro, inclusive mesmo horário; retorno só abre grupo anterior exato',()=>{
  limpar();const now=Date.now;try{
    Date.now=()=>1000;
    for(let i=0;i<8;i++) record(q,i%4,i===0,false);
  }finally{Date.now=now}
  state.drafts['practice:'+q.id]={choice:2,hint:true,showHint:false};
  const old=state.answers[0],recent=state.answers[7],antes=JSON.stringify(state);
  const all=state.answers.map(a=>a.historicoId).reverse();
  let html=progress();
  assert.deepEqual(ids(html),all);
  assert.equal(new Set(all).size,8);
  assert.deepEqual(ids(bloco(html)),all.slice(5));
  assert.match(bloco(html),/<summary>Ver 3 respostas anteriores<\/summary>/);
  assert.ok(!/<details[^>]*\bopen\b/.test(bloco(html)));
  html=progress(recent.historicoId);
  assert.ok(!/<details[^>]*\bopen\b/.test(bloco(html)));
  html=progress(old.historicoId);
  assert.ok(/<details[^>]*\bopen\b/.test(bloco(html)));
  assert.deepEqual(ids(bloco(html)),all.slice(5));
  assert.ok(bloco(html).includes('Resposta 1'));
  assert.equal(tentativaHistorica(old.historicoId),old);
  assert.equal(JSON.stringify(state),antes);
});

test('registros antigos sem prova de identidade não viram novos exemplos nem abrem histórico por adivinhação',()=>{
  limpar();
  const velho=record(q,1,false,false),dup=record(q,2,false,false);
  delete velho.demoRevisao;
  state.answers.push({...dup,choice:0});
  for(let i=0;i<5;i++) record(q,i%4,false,false);
  const antes=JSON.stringify(state),html=progress(dup.historicoId);
  const older=bloco(html);
  assert.equal(ids(older).length,0);
  assert.equal((older.match(/Correção histórica indisponível/g)||[]).length,3);
  assert.ok(!/<details[^>]*\bopen\b/.test(older));
  assert.equal(tentativaHistorica(dup.historicoId),null);
  assert.equal(JSON.stringify(state),antes);
});
