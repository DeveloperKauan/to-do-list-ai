import test from 'node:test';
import assert from 'node:assert/strict';
import {questions} from '../prepara/demo.js';
import {state,fresh,diagnostic,record} from '../prepara/state.js';
import {dashboard} from '../prepara/workspace.js';
const limpar=()=>Object.assign(state,fresh());
const R='data-remember-continuacao',P='data-praticas-em-andamento',F='class="focus panel"';
const unico=h=>assert.equal((h.match(/id="remember"/g)||[]).length,1);
const pos=(h,t)=>{const n=h.indexOf(t);assert.notEqual(n,-1,t);return n};
test('entrada fria mantém a opção voluntária existente no fim; não considera rascunho vazio',()=>{
  limpar();state.drafts['exam:'+diagnostic[0].id]={};
  const antes=JSON.stringify(state),h=dashboard();unico(h);
  assert.ok(!h.includes(R));assert.ok(pos(h,'class="between note"')<pos(h,'id="remember"'));
  assert.equal(JSON.stringify(state),antes);
});
test('rascunho inicial de rodada válido: controle único logo após a retomada, antes das sugestões',()=>{
  limpar();state.drafts['exam:'+diagnostic[0].id]={choice:1};
  const antes=JSON.stringify(state),h=dashboard();unico(h);
  assert.ok(pos(h,'Retomar primeira questão')<pos(h,R));
  assert.ok(pos(h,R)<pos(h,'Outros exemplos para praticar'));
  assert.ok(h.includes('Salvar neste navegador')&&h.includes('só nesta aba'));
  assert.equal(JSON.stringify(state),antes);
});
test('prática livre em curso aproxima a retenção do bloco primário; rodada ativa mantém prioridade',()=>{
  limpar();const q=questions['porcentagem-1'];state.drafts['practice:'+q.id]={choice:1,hint:true,showHint:false};
  let antes=JSON.stringify(state),h=dashboard();unico(h);
  assert.ok(pos(h,P)<pos(h,R)&&pos(h,R)<pos(h,F));
  assert.equal(JSON.stringify(state),antes);
  state.drafts['exam:'+diagnostic[0].id]={choice:2};antes=JSON.stringify(state);
  h=dashboard();unico(h);assert.ok(pos(h,F)<pos(h,R)&&pos(h,R)<pos(h,P));
  assert.equal(JSON.stringify(state),antes);
});
test('rodada concluída não se reinicia; retenção aparece antes do relatório com o registro intacto',()=>{
  limpar();for(const q of diagnostic)record(q,0,false,true);
  const antes=JSON.stringify(state),h=dashboard(true);unico(h);
  assert.ok(pos(h,F)<pos(h,R)&&pos(h,R)<pos(h,'class="panel report"'));
  assert.equal(state.run.length,diagnostic.length);assert.equal(state.answers.length,diagnostic.length);
  assert.equal(JSON.stringify(state),antes);
});
