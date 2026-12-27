import test from 'node:test';
import assert from 'node:assert/strict';
import { bank, questions, topics } from '../prepara/demo.js';
import { state, fresh, diagnostic, record, overview } from '../prepara/state.js';
import { dashboard, progress } from '../prepara/workspace.js';

const P='porcentagem-1', F='funcao-1';
const limpar=()=>Object.assign(state, fresh());
const linhas=html=>Array.from(html.matchAll(/<a class="item" href="#questao\/([^"]+)" aria-label="([^"]+)">/g),
  m=>({id:m[1],rotulo:m[2]}));
const acao=(id,label)=>({id,rotulo:label+' · '+topics[questions[id].topic].title+' · '+topics[questions[id].topic].subject+' · '+overview().find(l=>l.sample.id===id).label});

test('painel dá caminhos para os exemplos reais da demo, não aulas, sem iniciar sessão',()=>{
  limpar();
  const antes=JSON.stringify(state),html=dashboard(),rows=linhas(html);
  assert.equal(rows.length,3);
  assert.equal(new Set(rows.map(r=>r.id)).size,3);
  assert.ok(rows.every(r=>bank.some(q=>q.id===r.id)&&r.rotulo===acao(r.id,'Resolver exemplo').rotulo));
  assert.ok(html.includes('href="#exemplos">Ver todos os exemplos'));
  assert.ok(!html.includes('href="#aula/')&&!html.includes('Conheça as aulas'));
  assert.equal(JSON.stringify(state),antes);
});

test('Evolução distingue rascunho não conferido de refazer um assunto praticado; notas legadas preservadas',()=>{
  limpar();
  const p=questions[P],f=questions[F];
  record(p,(p.correct+1)%p.choices.length,false,false);
  record(f,f.correct,false,false);
  state.drafts['practice:'+P]={choice:1,hint:true,showHint:false};
  state.notes[p.topic]='Anotação sintética';
  const antes=JSON.stringify(state),html=progress(),rows=linhas(html);
  assert.deepEqual(rows,[acao(P,'Retomar exemplo'),acao(F,'Refazer exemplo')]);
  assert.ok(html.includes('Assuntos praticados'));
  assert.ok(html.includes('href="#aula/'+p.topic+'"><div><b>'));
  assert.equal(JSON.stringify(state),antes);
  state.drafts['practice:'+P]={choice:99,hint:true};
  assert.deepEqual(linhas(progress()),[acao(P,'Refazer exemplo'),acao(F,'Refazer exemplo')]);
  assert.equal(state.drafts['practice:'+P].choice,99);
});

test('rodada ativa continua primária e distinta da prática; lista aponta ao ID exato sem gravar',()=>{
  limpar();
  const first=diagnostic[0],a=record(first,(first.correct+1)%first.choices.length,false,true);
  state.pending=a;
  state.drafts['practice:'+first.id]={choice:0};
  const antes=JSON.stringify(state),html=dashboard();
  assert.ok(html.indexOf('Sua correção está aberta')<html.indexOf('Por onde seguir'));
  assert.ok(linhas(html).some(r=>r.id===first.id&&r.rotulo===acao(first.id,'Retomar exemplo').rotulo));
  assert.ok(linhas(progress()).some(r=>r.id===first.id&&r.rotulo===acao(first.id,'Retomar exemplo').rotulo));
  assert.deepEqual(state.run,[a]);
  assert.equal(state.pending,a);
  assert.equal(JSON.stringify(state),antes);
});
