import test from 'node:test';
import assert from 'node:assert/strict';
import { bank, questions } from '../prepara/demo.js';
import { state, fresh, escolhaValida, rascunhoObjeto, record, diagnostic } from '../prepara/state.js';
import { practice } from '../prepara/practice.js';
import { praticaEmAndamento, praticasEmAndamento } from '../prepara/workspace.js';

const P = 'porcentagem-1', q = questions[P];
const limpar = () => Object.assign(state, fresh());
const marcada = html => (html.match(/value="\d+" checked/g) || []).length;
const bloqueado = html => /<button class="btn primary" disabled>Conferir/.test(html);

test('faixa exata de escolhas em cada exemplo autoral, não coerção de legado', () => {
  for (const item of bank) {
    for (let n = 0; n < item.choices.length; n++) assert.equal(escolhaValida(item,n),true);
    for (const n of [null,undefined,-1,item.choices.length,99,NaN,Infinity,'0',0.5,{},false])
      assert.equal(escolhaValida(item,n),false);
  }
  assert.equal(escolhaValida(undefined,0),false);
});

test('renderer de prática e rodada não marca nem habilita Conferir por escolha inválida', () => {
  limpar();
  for (const [item,exam] of [[q,false],[diagnostic[0],true]]) {
    for (const choice of [99,-1,'1',0.5,undefined,null]) {
      const draft = { choice, hint:true, showHint:false };
      state.drafts[(exam?'exam:':'practice:') + item.id] = draft;
      const antes = JSON.stringify(state);
      const html = practice({q:item,exam,draft});
      assert.equal(marcada(html),0);
      assert.ok(bloqueado(html));
      assert.ok(!html.includes('class="feedback"'));
      assert.equal(JSON.stringify(state),antes);
    }
  }
  assert.deepEqual(state.answers,[]);
  assert.deepEqual(state.run,[]);
});

test('forma de legado primitivo/array não fornece escolha nem ajuda', () => {
  limpar();
  const array = Object.assign([], {choice:0,hint:true,showHint:true});
  for (const draft of ['legacy', 1, false, null, undefined, [], array]) {
    state.drafts['practice:'+P]=draft;
    const antes = JSON.stringify(state);
    assert.equal(rascunhoObjeto(draft),false);
    const html=practice({q,exam:false,draft});
    assert.equal(marcada(html),0);assert.ok(bloqueado(html));
    assert.ok(html.includes('id="hint" role="status" hidden'));
    assert.equal(praticaEmAndamento(q),false);
    assert.equal(JSON.stringify(state),antes);
  }
  assert.equal(rascunhoObjeto({}),true);
  assert.deepEqual(state.answers,[]);
});

test('escolha zero válida e ajuda verdadeira sem escolha preservam os estados legítimos', () => {
  limpar();
  state.drafts['practice:'+P] = { choice:0,hint:false };
  let html=practice({q,exam:false,draft:state.drafts['practice:'+P]});
  assert.equal(marcada(html),1);
  assert.ok(html.includes('value="0" checked'));
  assert.ok(!bloqueado(html));
  assert.ok(praticaEmAndamento(q));
  state.drafts['practice:'+P] = {hint:true,showHint:false};
  html=practice({q,exam:false,draft:state.drafts['practice:'+P]});
  assert.ok(bloqueado(html));assert.equal(marcada(html),0);
  assert.ok(praticaEmAndamento(q)); // a ajuda é retomar, não responder
  assert.deepEqual(state.answers,[]);
});

test('CTA histórico usa a mesma projeção da prática; leitura não migra o legado', () => {
  limpar();
  const attempt=record(q,1,false,false);
  for (const draft of [{choice:99,hint:true},{choice:'1',hint:true},'legacy',[],{},{choice:0,hint:false},{hint:true,showHint:false}]) {
    state.drafts['practice:'+P] = draft;
    const antes = JSON.stringify(state);
    const html = practice({q,exam:false,attempt,historico:true});
    const retoma = praticasEmAndamento().some(p=>p.id===P);
    assert.equal(html.includes('Retomar rascunho do exemplo'),retoma);
    assert.equal(html.includes('Refazer exemplo'),!retoma);
    assert.equal(marcada(html),1);
    assert.ok(html.includes('value="1" checked'));
    assert.ok(html.includes('Correção da resposta anterior: erro'));
    assert.equal(JSON.stringify(state),antes);
  }
  assert.equal(state.answers.length,1);
});
