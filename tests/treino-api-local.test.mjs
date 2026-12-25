// Fluxo real do laboratório local, sem conta, dados reais ou publicação.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {abrirTentativasComTreinoEfemeras} from '../servidor/tentativas.mjs';
import {criarLaboratorioTreinoFixture,iniciarTreinoFixtureLocal} from './treino-local-fixture.mjs';

const op=()=>randomUUID(),prefixo='/v1/local/treino/';
const zero={respondidas:0,puladas:0,acertos:0,erros:0,semCorrecao:0};
const verificar=(v,cursor,total,segundos,resumo)=>{
 assert.equal(v.fixture,true);assert.equal(v.treino.cursor,cursor);
 assert.equal(v.treino.total,total);assert.equal(v.treino.segundosRestantes,segundos);
 assert.deepEqual(v.treino.resumo,resumo);
 assert.equal(v.treino.estado,cursor===total?'concluido':'ativo');
 assert.ok(!Object.hasOwn(v.treino,'dono')&&!Object.hasOwn(v.treino,'ordem'));
 // Não há chave/explicação/resultado individual no DTO de teste.
 assert.doesNotMatch(JSON.stringify(v),/"(?:gabarito|correta|digest|evento|explicacao|correcao|chute|dica|acertou)"\s*:/u);
};
async function jornada(chamar){
 const pedir=async(acao,b,perfil=0,status=200)=>{
  const r=await chamar(acao,b,perfil);assert.equal(r.status,status,JSON.stringify(r.body));return r.body;
 };
 const iniciar={operacao:op(),plano:'A'};
 const x=await pedir('iniciar',iniciar),id=x.treino.treinoId;
 verificar(x,0,3,1500,zero);assert.equal(x.atividade,null);
 assert.equal(x.treino.atual.recibo,null);
 assert.equal((await pedir('iniciar',iniciar)).situacao,'repetida');
 const trocar={operacao:op(),plano:'B'};
 const vigente=await pedir('iniciar',trocar);
 assert.equal(vigente.situacao,'treino_existente');assert.deepEqual(vigente.treino,x.treino);
 assert.deepEqual(await pedir('consultar',{treinoId:id},1,404),{erro:'treino_indisponivel'});
 const abrir0={treinoId:id,posicao:0,operacao:op()};
 const q1=await pedir('abrir',abrir0);
 verificar(q1,0,3,1500,zero);assert.equal(q1.situacao,'aberta');
 assert.equal(q1.atividade.id,'fixture-treino-1');
 assert.deepEqual(q1.atividade.opcoes.map(o=>o.id),['A','B','C','D']);
 assert.equal(q1.atividade.opcoes.length,4);
 assert.equal(q1.atividade.recibo,q1.treino.atual.recibo);
 assert.deepEqual((await pedir('consultar',{treinoId:id})).atividade,q1.atividade);
 const reaberta=await pedir('abrir',abrir0);assert.equal(reaberta.situacao,'repetida');
 assert.deepEqual(reaberta.atividade,q1.atividade);
 const antes=await pedir('abrir',{treinoId:id,posicao:1,operacao:op()});
 assert.equal(antes.situacao,'conflito');assert.equal(antes.atividade,null);
 assert.deepEqual(antes.treino,q1.treino);
 const resp={treinoId:id,posicao:0,recibo:q1.atividade.recibo,operacao:op(),
   tipo:'resposta',alternativa:'B',chute:false};
 const r1=await pedir('terminar',resp);
 verificar(r1,1,3,1200,{...zero,respondidas:1,acertos:1});
 assert.equal(r1.situacao,'confirmada');assert.equal(r1.atividade,null);
 // Readback sem registrar novamente ou inferir resultado individual.
 assert.deepEqual((await pedir('consultar',{treinoId:id})).treino,r1.treino);
 const rre=await pedir('terminar',resp);
 assert.equal(rre.situacao,'repetida');assert.deepEqual(rre.treino,r1.treino);
 assert.deepEqual(await pedir('terminar',{...resp,alternativa:'A'},0,409),{erro:'resposta_ja_registrada'});
 const anterior=await pedir('abrir',abrir0);
 assert.equal(anterior.situacao,'conflito');assert.equal(anterior.atividade,null);
 assert.deepEqual(anterior.treino,r1.treino);
 const q2=await pedir('abrir',{treinoId:id,posicao:1,operacao:op()});
 assert.equal(q2.atividade.id,'fixture-treino-2');
 const pular={treinoId:id,posicao:1,recibo:q2.atividade.recibo,operacao:op(),tipo:'pulo'};
 await pedir('terminar',{...pular,motivo:'nao-estudei-conteudo'},0,400); // fase futura, sem falsa gravação
 assert.deepEqual((await pedir('consultar',{treinoId:id})).treino,q2.treino);
 const pulo=await pedir('terminar',pular);
 verificar(pulo,2,3,1200,{...zero,respondidas:1,puladas:1,acertos:1});
 assert.equal(pulo.situacao,'confirmada');
 assert.equal((await pedir('terminar',pular)).situacao,'repetida');
 assert.deepEqual((await pedir('consultar',{treinoId:id})).treino,pulo.treino);
 const q3=await pedir('abrir',{treinoId:id,posicao:2,operacao:op()});
 assert.equal(q3.atividade.id,'fixture-treino-3');
 const fim=await pedir('terminar',{treinoId:id,posicao:2,recibo:q3.atividade.recibo,
   operacao:op(),tipo:'resposta',alternativa:'B',chute:false});
 verificar(fim,3,3,840,{...zero,respondidas:2,puladas:1,acertos:1,erros:1});
 assert.equal(fim.atividade,null);assert.equal(fim.treino.atual,null);
 const final=await pedir('consultar',{treinoId:id});
 assert.deepEqual(final.treino,fim.treino);
 // Início explícito: só o treino posterior recebe plano B, sem substituir A.
 const b=await pedir('iniciar',{operacao:op(),plano:'B'});
 verificar(b,0,1,2400,zero);assert.notEqual(b.treino.treinoId,id);
 assert.equal(b.treino.plano.prova,'FIXTURE-B');assert.equal(b.treino.atual.id,'fixture-treino-4');
 assert.deepEqual((await pedir('consultar',{treinoId:id})).treino,fim.treino);
}

test('contrato local: motor real + writer opt-in em RAM, sem outro ledger',async()=>{
 const db=abrirTentativasComTreinoEfemeras();
 try{
  const lab=criarLaboratorioTreinoFixture({tentativas:db,chavePrivada:randomBytes(32)});
  let ms=Date.UTC(2026,11,25);
  await jornada(async(acao,b,perfil)=>{
   try{return {status:200,body:lab.agir(prefixo+acao,'fixture-perfil-'+perfil,b,ms++)}}
   catch(e){if(lab.erro(e))return {status:e.status,body:{erro:e.message}};throw e}
  });
 }finally{db.fechar()}
});

test('HTTP loopback: jornada de treino e leitura sem cliente persistir correção',async()=>{
 let ms=Date.UTC(2026,11,25);
 const lab=await iniciarTreinoFixtureLocal({agora:()=>ms++});
 try{
  const chama=async(acao,b,perfil=0)=>{
   const r=await fetch(lab.url+prefixo+acao,{method:'POST',headers:{
     'Content-Type':'application/json','Authorization':'Bearer '+lab.credencialDeTeste(perfil)
   },body:JSON.stringify(b)});
   assert.equal(r.headers.get('cache-control'),'no-store');
   return {status:r.status,body:await r.json()};
  };
  await jornada(chama);
  // O endpoint de catálogo existente não anuncia as fixtures como acervo.
  const catalogo=await fetch(lab.url+'/v1/catalog');
  assert.equal(catalogo.status,200);assert.equal((await catalogo.json()).total,0);
  const avulsa=await fetch(lab.url+'/v1/tentativas',{method:'POST',headers:{
   'Content-Type':'application/json','Authorization':'Bearer '+lab.credencialDeTeste(0)
  },body:JSON.stringify({operacao:op(),id:'fixture-treino-1',versao:'v1',ocorrencia:'fixture-treino-1-oc'})});
  assert.equal(avulsa.status,404);
 }finally{await lab.fechar()}
});
