import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {iniciarGreenFechamentoFixture,projetarFechamentoFixture} from './treino-green-fechamento-fixture.mjs';
const modo='somente-fixture-green-fechamento-v1',repo=fileURLToPath(new URL('../',import.meta.url));
const id='00000000-0000-4000-8000-000000000001';
const fim={fixture:true,situacao:'consultada',atividade:null,treino:{treinoId:id,lote:'fixture-treino-local-v1',
  estado:'concluido',atual:null,total:2,cursor:2,resumo:{respondidas:1,puladas:1,acertos:1,erros:0,semCorrecao:0}},
  ultimoTerminal:{posicao:1,tipo:'pulo',recibo:'SENTINELA',item:{id:'SENTINELA'}}};
test('DTO fechamento apenas resumo coerente, sem recibo, IDs, evento ou alternativa',()=>{
  const d=projetarFechamentoFixture(fim,id);
  assert.deepEqual(d,{fixture:true,situacao:'encerrado',total:2,respondidas:1,puladas:1,acertos:1,erros:0,semCorrecao:0});
  for(const alterar of [x=>x.treino.estado='ativo',x=>x.treino.cursor=1,x=>x.treino.resumo.acertos=2,
    x=>x.treino.resumo.puladas=0,x=>x.ultimoTerminal.posicao=0,x=>x.atividade={},x=>x.treino.lote='outro'])
    {const v=structuredClone(fim);alterar(v);assert.throws(()=>projetarFechamentoFixture(v,id))}
  assert.throws(()=>projetarFechamentoFixture(fim,randomUUID()));
});
// Guard puro do cliente servido em URL de fixture, sem montar DOM/base.
const guardFonte=readFileSync(new URL('./treino-green-fechamento-client.js',import.meta.url),'utf8')
  .replace("import {montarTreinoFixture as montarBase} from './qa-treino-controller.js';","const montarBase=()=>{throw TypeError('Não montar neste teste puro')};");
const {validarFechamento,validarPrioridades}=await import('data:text/javascript,'+encodeURIComponent(guardFonte));
test('guard cliente recusa campos extra, situação desconhecida e somas incoerentes',()=>{
  const d=projetarFechamentoFixture(fim,id);assert.deepEqual(validarFechamento(d),d);
  for(const q of [{...d,recibo:'SENTINELA'},{...d,puladas:0},{...d,acertos:2},{fixture:true,situacao:'sem_encerrado',total:0},{fixture:true,situacao:'inventada'}])
    assert.throws(()=>validarFechamento(q));
  assert.deepEqual(validarFechamento({fixture:true,situacao:'ambiguo'}),{fixture:true,situacao:'ambiguo'});
});

async function portaLivre(){
  const s=createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;
  await new Promise((ok,erro)=>s.close(e=>e?erro(e):ok()));return p;
}
async function bancada(t,opts={}){
  let agora=1000;
  const l=await iniciarGreenFechamentoFixture({modo,repo,porta:await portaLivre(),agora:()=>++agora,...opts});
  t.after(()=>l.fechar());
  async function pedir(r,b={},perfil=0,status=200){
    const h={Origin:l.url,'Content-Type':'application/json'};
    if(perfil!==null)h.Authorization='Bearer '+l.credencialDeTeste(perfil);
    const v=await fetch(l.url+'/v1/local/treino/'+r,{method:'POST',headers:h,body:JSON.stringify(b)});
    assert.equal(v.status,status);return v.json();
  }
  return {l,pedir};
}
async function iniciar(pedir,plano,perfil=0){
  const r=await pedir('iniciar',{plano,operacao:randomUUID()},perfil);assert.equal(r.situacao,'iniciada');return r.treino;
}
async function etapa(pedir,t,tipo,alternativa,perfil=0){
  const r=await pedir('abrir',{treinoId:t.treinoId,posicao:t.cursor,operacao:randomUUID()},perfil);
  assert.equal(r.situacao,'aberta');
  const corpo={treinoId:t.treinoId,posicao:t.cursor,recibo:r.atividade.recibo,operacao:randomUUID(),tipo};
  if(tipo==='resposta')Object.assign(corpo,{alternativa,chute:false});
  const v=await pedir('terminar',corpo,perfil);assert.equal(v.situacao,'confirmada');return v.treino;
}
const sem={fixture:true,situacao:'sem_encerrado'};
const pulada={fixture:true,situacao:'encerrado',total:1,respondidas:0,puladas:1,acertos:0,erros:0,semCorrecao:0};
test('SQLite arquivo: nenhum, último confirmado, novo ativo não substitui encerrado, autorização e isolamento',async t=>{
  let vigente=true;
  const {l,pedir}=await bancada(t,{autorizarFixture:()=>vigente});
  assert.deepEqual(await pedir('ultimo-encerrado'),sem);
  let a=await iniciar(pedir,'B');assert.deepEqual(await pedir('ultimo-encerrado'),sem);
  a=await etapa(pedir,a,'pulo');
  assert.equal(a.estado,'concluido');
  const antes=l.contagensDeTeste();
  assert.deepEqual(await pedir('ultimo-encerrado'),pulada);
  assert.deepEqual(await pedir('ultimo-encerrado',{},1),sem);
  assert.equal((await pedir('retomar')).situacao,'sem_ativa');
  assert.equal((await pedir('retomar',{treinoId:a.treinoId})).treino.estado,'concluido');
  await pedir('ultimo-encerrado',{treinoId:a.treinoId},0,400);
  await pedir('ultimo-encerrado',{},null,401);
  assert.deepEqual(l.contagensDeTeste(),antes);
  let n=await iniciar(pedir,'A');const ativo=l.contagensDeTeste();
  assert.deepEqual(await pedir('ultimo-encerrado'),pulada);
  assert.equal((await pedir('retomar')).treino.treinoId,n.treinoId);
  assert.deepEqual(l.contagensDeTeste(),ativo);
  n=await etapa(pedir,n,'resposta','B');n=await etapa(pedir,n,'resposta','A');n=await etapa(pedir,n,'pulo');
  assert.equal(n.estado,'concluido');
  const final=l.contagensDeTeste();
  assert.deepEqual(await pedir('ultimo-encerrado'),{fixture:true,situacao:'encerrado',total:3,respondidas:2,puladas:1,acertos:1,erros:1,semCorrecao:0});
  assert.deepEqual(await pedir('ultimo-encerrado',{},1),sem);
  vigente=false;
  assert.deepEqual(await pedir('ultimo-encerrado'),{fixture:true,situacao:'indisponivel'});
  assert.deepEqual(l.contagensDeTeste(),final);
});
test('dois últimos terminais com o mesmo horário: não desempatar arbitrariamente por UUID',async t=>{
  const {l,pedir}=await bancada(t,{agora:()=>1000});
  for(let i=0;i<2;i++){let a=await iniciar(pedir,'B');a=await etapa(pedir,a,'pulo');assert.equal(a.estado,'concluido')}
  const antes=l.contagensDeTeste();
  assert.deepEqual(await pedir('ultimo-encerrado'),{fixture:true,situacao:'ambiguo'});
  assert.deepEqual(await pedir('ultimo-encerrado',{},1),sem);
  assert.equal((await pedir('retomar')).situacao,'sem_ativa');
  assert.deepEqual(l.contagensDeTeste(),antes);
});

test('prioridades só dos terminais reais da mesma sessão: motivo confirmado, chute, revisão e nenhuma nota nova',async t=>{
  let vigente=true;
  const {l,pedir}=await bancada(t,{autorizarFixture:()=>vigente});
  assert.deepEqual(await pedir('prioridades'),{fixture:true,situacao:'sem_sessao'});
  let s=await iniciar(pedir,'A');
  assert.deepEqual(await pedir('prioridades'),{fixture:true,situacao:'sem_eventos'});
  const terminar=async(tipo,alternativa,chute=false)=>{
    const r=await pedir('abrir',{treinoId:s.treinoId,posicao:s.cursor,operacao:randomUUID()});
    const corpo={treinoId:s.treinoId,posicao:s.cursor,recibo:r.atividade.recibo,operacao:randomUUID(),tipo};
    if(tipo==='resposta')Object.assign(corpo,{alternativa,chute});
    s=(await pedir('terminar',corpo)).treino;
    return {treinoId:corpo.treinoId,posicao:corpo.posicao,recibo:corpo.recibo};
  };
  const pulo=await terminar('pulo');
  let d=validarPrioridades(await pedir('prioridades'));
  assert.equal(d.situacao,'confirmada');assert.equal(d.origem,'treino_em_andamento');
  assert.equal(d.prioridades.length,1);assert.equal(d.prioridades[0].sinais.naoEstudei,false);
  assert.equal(d.prioridades[0].sinais.pulo,true);
  await pedir('motivo-pulo',{...pulo,motivo:'nao-estudei-conteudo'});
  const antes=l.contagensDeTeste();
  d=validarPrioridades(await pedir('prioridades'));
  assert.equal(d.prioridades[0].acao,'estudar_conteudo_informado');
  assert.equal(d.prioridades[0].sinais.naoEstudei,true);
  assert.deepEqual(l.contagensDeTeste(),antes);
  await terminar('resposta','C',true);
  d=validarPrioridades(await pedir('prioridades'));
  assert.equal(d.prioridades[0].sinais.assistida,true);assert.equal(d.prioridades[0].sinais.insuficiente,true);
  await terminar('resposta','B');
  assert.equal(s.estado,'concluido');
  const final=l.contagensDeTeste();
  d=validarPrioridades(await pedir('prioridades'));
  assert.equal(d.origem,'ultimo_encerrado');assert.equal(d.prioridades[0].acao,'rever_erro_observado');
  assert.deepEqual(d.prioridades[0].sinais,{naoEstudei:true,assistida:true,insuficiente:true,pulo:true,erroObservado:true,repetida:false});
  assert.deepEqual(Object.keys(d).sort(),['fixture','origem','prioridades','situacao']);
  assert.deepEqual(Object.keys(d.prioridades[0]).sort(),['acao','assunto','disciplina','sinais']);
  assert.throws(()=>validarPrioridades({...d,recibo:'não_expor'}));
  assert.deepEqual(await pedir('prioridades',{},1),{fixture:true,situacao:'sem_sessao'});
  await pedir('prioridades',{treinoId:s.treinoId},0,400);await pedir('prioridades',{},null,401);
  assert.deepEqual(l.contagensDeTeste(),final);
  // A sessão ativa seguinte substitui o recorte encerrado, mas uma
  // questão já vista não se transforma em erro independente.
  s=await iniciar(pedir,'A');assert.deepEqual(await pedir('prioridades'),{fixture:true,situacao:'sem_eventos'});
  await terminar('resposta','A');
  d=validarPrioridades(await pedir('prioridades'));
  assert.equal(d.origem,'treino_em_andamento');assert.equal(d.prioridades[0].sinais.repetida,true);
  assert.equal(d.prioridades[0].sinais.erroObservado,false);
  vigente=false;const agora=l.contagensDeTeste();
  assert.deepEqual(await pedir('prioridades'),{fixture:true,situacao:'indisponivel'});
  assert.deepEqual(l.contagensDeTeste(),agora);
});
