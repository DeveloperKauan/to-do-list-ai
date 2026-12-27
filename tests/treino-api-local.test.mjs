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

test('HTTP loopback: retomada sem ponteiro, terminal autorizado e 503 após commit',async()=>{
 let ms=Date.UTC(2026,11,25),usoRevogado=null;
 const usos=[];
 const lab=await iniciarTreinoFixtureLocal({agora:()=>ms++,falharPrimeiraRespostaDepoisDoCommit:true,
  autorizarFixture:r=>{
   usos.push({...r});
   return !(r.id==='fixture-treino-1'&&r.uso===usoRevogado);
  }});
 try{
  const pedir=async(acao,b,perfil=0,status=200)=>{
   const r=await fetch(lab.url+prefixo+acao,{method:'POST',headers:{
    'Content-Type':'application/json','Authorization':'Bearer '+lab.credencialDeTeste(perfil)
   },body:JSON.stringify(b)});
   assert.equal(r.status,status);
   assert.equal(r.headers.get('cache-control'),'no-store');return r.json();
  };
  const vazia={fixture:true,situacao:'sem_ativa',treino:null,atividade:null,ultimoTerminal:null};
  assert.deepEqual(await pedir('retomar',{}),vazia);
  const x=await pedir('iniciar',{operacao:op(),plano:'A'}),id=x.treino.treinoId;
  const pronta=await pedir('retomar',{});
  assert.deepEqual(pronta.treino,x.treino);assert.equal(pronta.atividade,null);
  assert.equal(pronta.ultimoTerminal,null);
  assert.deepEqual(await pedir('retomar',{},1),vazia);
  assert.deepEqual(await pedir('retomar',{treinoId:id},1,404),{erro:'treino_indisponivel'});
  const q1=await pedir('abrir',{treinoId:id,posicao:0,operacao:op()});
  const tc={treinoId:id,posicao:0,recibo:q1.atividade.recibo};
  const aberta=await pedir('retomar',{});
  assert.deepEqual(aberta.atividade,q1.atividade);assert.deepEqual(aberta.treino,q1.treino);
  assert.equal(aberta.ultimoTerminal,null);
  assert.deepEqual(await pedir('terminal',tc,0,404),{erro:'terminal_indisponivel'});
  const resp={...tc,operacao:op(),tipo:'resposta',alternativa:'B',chute:false};
  // Falha de geração/transporte injetada DEPOIS do commit; não socket cortado.
  assert.deepEqual(await pedir('terminar',resp,0,503),{erro:'temporariamente_indisponivel'});
  const retomada=await pedir('retomar',{});
  verificar(retomada,1,3,1200,{...zero,respondidas:1,acertos:1});
  assert.equal(retomada.atividade,null);
  const item={id:q1.atividade.id,versao:q1.atividade.versao,ocorrencia:q1.atividade.ocorrencia};
  const ultimo={posicao:0,recibo:tc.recibo,tipo:'resposta',item};
  assert.deepEqual(retomada.ultimoTerminal,ultimo);
  const terminal={fixture:true,situacao:'terminal_confirmado',
   terminal:{treinoId:id,lote:retomada.treino.lote,...ultimo,correcao:{estado:'oficial',acertou:true}}};
  assert.deepEqual(await pedir('terminal',tc),terminal);
  assert.deepEqual(await pedir('terminal',tc,1,404),{erro:'terminal_indisponivel'});
  assert.deepEqual(await pedir('terminal',{...tc,recibo:op()},0,404),{erro:'terminal_indisponivel'});
  assert.deepEqual(await pedir('terminal',{...tc,posicao:1},0,404),{erro:'terminal_indisponivel'});
  assert.deepEqual(await pedir('retomar',{treinoId:id}),retomada);

  // Retirar só o veredito de resultado no exato trio: nega devolutiva
  // e projeção agregada inteira neste laboratório, inclusive consulta legada.
  usoRevogado='resultado';
  assert.deepEqual(await pedir('terminal',tc,0,409),{erro:'terminal_indisponivel'});
  assert.deepEqual(await pedir('retomar',{},0,409),{erro:'treino_indisponivel'});
  assert.deepEqual(await pedir('consultar',{treinoId:id},0,409),{erro:'treino_indisponivel'});
  assert.deepEqual(await pedir('terminar',resp,0,409),{erro:'treino_indisponivel'});
  assert.deepEqual(await pedir('iniciar',{operacao:op(),plano:'B'},0,409),{erro:'treino_indisponivel'});
  usoRevogado='treino';
  assert.deepEqual(await pedir('terminal',tc,0,409),{erro:'terminal_indisponivel'});
  assert.deepEqual(await pedir('retomar',{},0,409),{erro:'treino_indisponivel'});
  usoRevogado=null;
  assert.ok(usos.some(u=>u.lote===retomada.treino.lote&&u.id===item.id&&u.versao===item.versao&&
   u.ocorrencia===item.ocorrencia&&u.uso==='resultado'));
  assert.deepEqual(await pedir('retomar',{}),retomada);
  assert.deepEqual(await pedir('terminal',tc),terminal);
  // Leitura não reenvia: só o retry explícito prova o mesmo compromisso.
  const re=await pedir('terminar',resp);assert.equal(re.situacao,'repetida');
  assert.deepEqual(re.treino,retomada.treino);
  assert.deepEqual(await pedir('terminar',{...resp,alternativa:'A'},0,409),{erro:'resposta_ja_registrada'});
  const q2=await pedir('abrir',{treinoId:id,posicao:1,operacao:op()});
  const q2ref={treinoId:id,posicao:1,recibo:q2.atividade.recibo};
  assert.deepEqual((await pedir('retomar',{})).atividade,q2.atividade);
  assert.deepEqual(await pedir('terminal',q2ref,0,404),{erro:'terminal_indisponivel'});
  const pulo=await pedir('terminar',{...q2ref,operacao:op(),tipo:'pulo'});
  verificar(pulo,2,3,1200,{...zero,respondidas:1,puladas:1,acertos:1});
  const u=(await pedir('retomar',{})).ultimoTerminal;
  assert.equal(u.tipo,'pulo');assert.equal(u.recibo,q2ref.recibo);
  assert.deepEqual(await pedir('terminal',q2ref),{fixture:true,situacao:'terminal_confirmado',
   terminal:{treinoId:id,lote:retomada.treino.lote,...u,correcao:null}});
  const q3=await pedir('abrir',{treinoId:id,posicao:2,operacao:op()});
  const fim=await pedir('terminar',{treinoId:id,posicao:2,recibo:q3.atividade.recibo,
    operacao:op(),tipo:'resposta',alternativa:'B',chute:false});
  verificar(fim,3,3,840,{...zero,respondidas:2,puladas:1,acertos:1,erros:1});
  assert.deepEqual(await pedir('retomar',{}),vazia);
  assert.deepEqual((await pedir('retomar',{treinoId:id})).treino,fim.treino);
  assert.deepEqual(await pedir('terminal',tc),terminal);
 }finally{await lab.fechar()}
});

test('mesmo dono e referência, mas lote não vigente: não projetar retomada ou terminal',()=>{
 const db=abrirTentativasComTreinoEfemeras();
 const dono='fixture-perfil-lote-antigo',trilha={disciplina:'Matemática',assunto:'Operações de exemplo',habilidade:'Calcular'};
 try{
  const lab=criarLaboratorioTreinoFixture({tentativas:db,chavePrivada:randomBytes(32)});
  const x=db.iniciarTreino(dono,op(),'fixture-lote-antigo',{prova:'FIXTURE-A',edicao:2026,trilha,segundos:1500},
   [{id:'fixture-treino-1',versao:'v1',ocorrencia:'fixture-treino-1-oc',segundos:300}],100);
  const treinoId=x.treino.treinoId,q=db.abrirAtividadeTreino(dono,treinoId,0,op(),110);
  db.terminarAtividadeTreino(dono,treinoId,0,q.recibo,op(),'resposta',120,r=>({
   digest:'compromisso-sintetico',agora:120,correcao:{estado:'oficial',acertou:true,explicacao:null},
   evento:{id:r.item,versao:r.versao,ocorrencia:r.ocorrencia,tentativaId:r.recibo,acertou:true,correcao:'oficial'}
  }));
  const antes=db.consultarRetomadaTreino(dono,treinoId);
  assert.throws(()=>lab.agir(prefixo+'retomar',dono,{treinoId},130),/treino_indisponivel/);
  assert.throws(()=>lab.agir(prefixo+'terminal',dono,{treinoId,posicao:0,recibo:q.recibo},130),/terminal_indisponivel/);
  assert.deepEqual(db.consultarRetomadaTreino(dono,treinoId),antes);
 }finally{db.fechar()}
});
