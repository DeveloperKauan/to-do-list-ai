import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {DIAS_PLANO} from '../prepara/plano-semanal.js';
import {iniciarPlanoTreinoGreenFixture} from './plano-treino-green-fixture.mjs';
const modo='somente-fixture-plano-treino-v1',repo=fileURLToPath(new URL('../',import.meta.url));
const pref=(objetivo,minutos)=>({versao:1,objetivo,semana:DIAS_PLANO.map(dia=>({dia,minutos}))});
const A=pref('ENEM',25),B=pref('Provão Paulista',40);
const escolha=(prova,minutos,dia='seg')=>({prova,minutos,dia});
const foto=(preferencia,escolha)=>({preferencia,escolha});
const zero={treinos:0,etapas:0,terminais:0,tentativas:0};
const nenhum={fixture:true,situacao:'sem_ativa',treino:null,atividade:null,ultimoTerminal:null};
async function portaLivre(){
  const s=createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;
  await new Promise((ok,erro)=>s.close(e=>e?erro(e):ok()));return p;
}
async function bancada(t,opts={}){
  let ms=1000;
  const l=await iniciarPlanoTreinoGreenFixture({modo,repo,porta:await portaLivre(),agora:()=>++ms,...opts});t.after(()=>l.fechar());
  async function pedir(r,b={},perfil=0,status=200){
    const h={Origin:l.url,'Content-Type':'application/json'};
    if(perfil!==null)h.Authorization='Bearer '+l.credencialDeTeste(perfil);
    const v=await fetch(l.url+'/v1/local/treino/'+r,{method:'POST',headers:h,body:JSON.stringify(b)});
    assert.equal(v.status,status);return v.json();
  }
  return {l,pedir};
}
const confirmar=(pedir,p,preferencia,perfil=0)=>pedir('iniciar-proposta',{propostaId:p.propostaId,operacao:randomUUID(),preferencia},perfil);
test('Plano real; foto conferida, congelamento, pulo/motivo/retomada; novo objetivo só após sessão anterior',async t=>{
  const {l,pedir}=await bancada(t);
  assert.deepEqual(await pedir('retomar'),nenhum);
  assert.equal((await pedir('propor-bloco',foto(pref('ENEM',0),escolha('ENEM',25)))).motivo,'sem_tempo_planejado');
  assert.equal((await pedir('propor-bloco',foto(A,escolha('Provão Paulista',25)))).motivo,'objetivo_divergente');
  let proposta=await pedir('propor-bloco',foto(A,escolha('ENEM',25)));
  assert.deepEqual(Object.keys(proposta).sort(),['estimativaSegundos','fixture','minutos','propostaId','prova','quantidade','situacao']);
  assert.equal(proposta.quantidade,2);assert.equal(proposta.estimativaSegundos,720);
  assert.deepEqual(await confirmar(pedir,proposta,A,1),{fixture:true,situacao:'reconfirmar'});
  assert.deepEqual(await confirmar(pedir,proposta,B),{fixture:true,situacao:'reconfirmar'});
  assert.deepEqual(l.contagensDeTeste(),zero);
  proposta=await pedir('propor-bloco',foto(A,escolha('ENEM',25)));
  assert.deepEqual(await confirmar(pedir,proposta,A),{fixture:true,situacao:'pronta'});
  let v=await pedir('retomar');const id=v.treino.treinoId;
  assert.equal(v.treino.plano.prova,'ENEM');assert.equal(v.treino.plano.segundos,1500);assert.equal(v.treino.total,2);
  assert.equal(v.atividade,null);assert.equal(v.treino.cursor,0);
  assert.deepEqual(l.contagensDeTeste(),{...zero,treinos:1});
  v=await pedir('abrir',{treinoId:id,posicao:0,operacao:randomUUID()});assert.equal(v.atividade.id,'fixture-plano-1');
  const ref={treinoId:id,posicao:0,recibo:v.atividade.recibo};
  v=await pedir('terminar',{...ref,operacao:randomUUID(),tipo:'pulo'});assert.equal(v.treino.cursor,1);
  assert.deepEqual(v.treino.resumo,{respondidas:0,puladas:1,acertos:0,erros:0,semCorrecao:0});
  assert.equal(v.treino.segundosRestantes,1500);
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo:'nao-estudei-conteudo'}),{fixture:true,situacao:'registrada',motivo:'nao-estudei-conteudo'});
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref),{fixture:true,situacao:'confirmado',motivo:'nao-estudei-conteudo'});
  const antes=l.contagensDeTeste();
  assert.deepEqual(await pedir('propor-bloco',foto(B,escolha('Provão Paulista',40))),{fixture:true,situacao:'treino_ativo'});
  const ret=await pedir('retomar');assert.equal(ret.treino.treinoId,id);assert.equal(ret.treino.cursor,1);assert.equal(ret.treino.plano.prova,'ENEM');
  assert.equal(ret.ultimoTerminal.recibo,ref.recibo);assert.equal(ret.atividade,null);
  assert.deepEqual(l.contagensDeTeste(),antes);
  v=await pedir('abrir',{treinoId:id,posicao:1,operacao:randomUUID()});assert.equal(v.atividade.id,'fixture-plano-2');
  v=await pedir('terminar',{treinoId:id,posicao:1,recibo:v.atividade.recibo,operacao:randomUUID(),tipo:'resposta',alternativa:'C',chute:false});
  assert.equal(v.treino.estado,'concluido');assert.deepEqual(v.treino.resumo,{respondidas:1,puladas:1,acertos:1,erros:0,semCorrecao:0});
  const fim=v.treino;
  assert.deepEqual(await pedir('retomar'),nenhum);
  assert.equal((await pedir('propor-bloco',foto(A,escolha('ENEM',25)))).motivo,'sem_atividade_elegivel');
  proposta=await pedir('propor-bloco',foto(B,escolha('Provão Paulista',40)));assert.equal(proposta.quantidade,1);
  assert.deepEqual(await confirmar(pedir,proposta,B),{fixture:true,situacao:'pronta'});
  v=await pedir('retomar');assert.notEqual(v.treino.treinoId,id);assert.equal(v.treino.plano.prova,'Provão Paulista');assert.equal(v.treino.plano.segundos,2400);
  assert.deepEqual((await pedir('retomar',{treinoId:id})).treino,fim);
  assert.deepEqual(await pedir('retomar',{},1),nenhum);
  assert.equal((await pedir('propor-bloco',foto(A,escolha('ENEM',25)),1)).quantidade,2);
  assert.deepEqual(l.contagensDeTeste(),{treinos:2,etapas:2,terminais:2,tentativas:2});
});
test('política muda após proposta ou após congelamento: não substituir ordem nem abrir atividade',async t=>{
  let negar=null;const {l,pedir}=await bancada(t,{autorizarFixture:r=>r.id!==negar});
  const anterior=await pedir('propor-bloco',foto(A,escolha('ENEM',25)));assert.equal(anterior.quantidade,2);
  negar='fixture-plano-1';
  assert.deepEqual(await confirmar(pedir,anterior,A),{fixture:true,situacao:'reconfirmar'});assert.deepEqual(l.contagensDeTeste(),zero);
  const nova=await pedir('propor-bloco',foto(A,escolha('ENEM',25)));assert.equal(nova.quantidade,1);
  assert.deepEqual(await confirmar(pedir,nova,A),{fixture:true,situacao:'pronta'});
  const v=await pedir('retomar');const antes=l.contagensDeTeste();
  negar='fixture-plano-2';
  await pedir('abrir',{treinoId:v.treino.treinoId,posicao:0,operacao:randomUUID()},0,409);
  assert.deepEqual(l.contagensDeTeste(),antes);
  negar=null;
  const aberta=await pedir('abrir',{treinoId:v.treino.treinoId,posicao:0,operacao:randomUUID()});
  assert.equal(aberta.atividade.id,'fixture-plano-2'); // ordem original; não ressuscitar plano-1
});
test('modo opt-in e corpos fechados: nunca iniciar plano legado na bancada planejada',async t=>{
  await assert.rejects(iniciarPlanoTreinoGreenFixture({modo:'producao'}));
  const {l,pedir}=await bancada(t);
  await pedir('iniciar',{operacao:randomUUID(),plano:'A'},0,409);
  await pedir('propor-bloco',{...foto(A,escolha('ENEM',25)),titular:'alheio'},0,400);
  await pedir('propor-bloco',foto(A,escolha('ENEM',25)),null,401);
  assert.deepEqual(l.contagensDeTeste(),zero);
  const p=await pedir('propor-bloco',foto(A,escolha('ENEM',25)));
  await pedir('iniciar-proposta',{propostaId:p.propostaId,operacao:randomUUID(),preferencia:A,ordem:[]},0,400);
  assert.deepEqual(l.contagensDeTeste(),zero);
});
