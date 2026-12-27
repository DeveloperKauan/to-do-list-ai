import test from 'node:test';
import assert from 'node:assert/strict';
import { bank, topics } from '../prepara/demo.js';
import { state, fresh, record, diagnostic } from '../prepara/state.js';
import { safe } from '../prepara/ui.js';
import { tutorContent } from '../prepara/practice.js';

const limpar=()=>Object.assign(state,fresh());
function recomendar(q,attempt=null) {
  return tutorContent({q:attempt?q:null,l:topics[q.topic],attempt,recommendation:true});
}
function alvo(r,q,rotulo) {
  assert.ok(r.html.includes('href="#questao/'+q.id+'">'+rotulo+' · '+safe(topics[q.topic].title)));
  assert.ok(!r.html.includes('href="#aula/')&&!r.html.includes('href="#questoes'));
  assert.ok(r.options.some(([l])=>l==='Relembrar o assunto'));
}

test('cada assunto existente do Miolo abre a prática autoral, não aula/consulta, sem iniciar nada',()=>{
  limpar(); const antes=JSON.stringify(state);
  for(const q of bank) alvo(recomendar(q),q,'Resolver exemplo');
  assert.equal(bank.length,13);
  assert.equal(JSON.stringify(state),antes);
});

test('refazer/retomar mantém tentativa anterior, rascunho válido, rodada e ajuda sem gravar',()=>{
  limpar();
  const q=diagnostic[0],a=record(q,(q.correct+1)%q.choices.length,false,true);
  state.pending=a;state.goal='ENEM';
  for(const [draft,esperado] of [
    [undefined,'Refazer exemplo'],
    [{choice:0},'Retomar exemplo'],
    [{hint:true,showHint:false},'Retomar exemplo'],
    [{choice:1,hint:true,showHint:true},'Retomar exemplo'],
    [{choice:99,hint:true},'Refazer exemplo'],
    [{showHint:true,hint:false},'Refazer exemplo'],
    ['legacy','Refazer exemplo'],
  ]){
    if(draft===undefined)delete state.drafts['practice:'+q.id];else state.drafts['practice:'+q.id]=draft;
    const antes=JSON.stringify(state),r=recomendar(q,a);
    alvo(r,q,esperado);
    assert.ok(r.options.some(([l,t])=>l==='Minha resposta'&&t.includes(q.choices[a.choice].reason)));
    assert.equal(state.pending,a);assert.equal(state.run.length,1);assert.equal(state.answers.length,1);
    assert.equal(JSON.stringify(state),antes);
  }
});

test('guia indica o catálogo de exemplos e filtro existente; tutor de atividade/Redação continua contextual',()=>{
  limpar();
  const antes=JSON.stringify(state),geral=tutorContent({});
  assert.ok(geral.options.some(([l,t])=>l==='Como retomar um erro?'&&t.includes('Ver todos os exemplos')&&t.includes('Questões de exemplo')&&t.includes('“Para rever”')));
  assert.ok(geral.options.some(([l,t])=>l==='Como tirar dúvidas?'&&t.includes('questão de exemplo')&&!t.includes('aula')));
  assert.ok(geral.html.includes('href="#diagnostico">Abrir rodada de exemplos'));
  const q=diagnostic[0],l=topics[q.topic],questao=tutorContent({q,l});
  assert.deepEqual(questao.options,[['Como começar?',q.start],['Pedir dica',q.hint]]);
  assert.ok(!questao.html.includes('href="#questao/')&&!questao.html.includes('href="#aula/'));
  const escrita=tutorContent({writing:true});
  assert.ok(escrita.options.some(([l])=>l==='Fortalecer meu argumento'));
  assert.ok(!escrita.html.includes('href="#questao/')&&!escrita.html.includes('href="#diagnostico'));
  assert.equal(JSON.stringify(state),antes);
});
