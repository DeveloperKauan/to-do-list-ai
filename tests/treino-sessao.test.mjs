// Autoridade real de SQLite, somente fixtures sintéticas. Nenhuma rota ou conta.
// node --test tests/treino-sessao.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {Worker} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import {abrirTentativas,abrirTentativasEfemeras,abrirTentativasComTreino,abrirTentativasComTreinoEfemeras} from '../servidor/tentativas.mjs';

const dono='fixture-dono-a',outro='fixture-dono-b',lote='fixture-lote';
const A={prova:'FIXTURE',edicao:2026,trilha:{disciplina:'Matemática',assunto:'Exemplo sintético',habilidade:'Exemplo sintético'},segundos:1500};
const B={...A,prova:'FIXTURE-B',segundos:2400};
const ordem=[{id:'fixture-q1',versao:'v1',ocorrencia:'oc1',segundos:360},
 {id:'fixture-q2',versao:'v1',ocorrencia:'oc2',segundos:420},
 {id:'fixture-q3',versao:'v1',ocorrencia:'oc3',segundos:300}];
const zero={respondidas:0,puladas:0,acertos:0,erros:0,semCorrecao:0};
const avaliador=(digest,acertou,agora)=>anterior=>{
 if(anterior.digest!==null){
   if(anterior.digest!==digest)throw new Error('Compromisso sintético diferente');
   return null;
 }
 const estado=acertou===null?'pendente':'oficial';
 return {digest,correcao:{estado,acertou,explicacao:null},
   evento:{id:anterior.item,versao:anterior.versao,ocorrencia:anterior.ocorrencia,
     tentativaId:anterior.recibo,acertou,correcao:estado},agora};
};
const conferirVisao=(r,cursor,restante,resumo)=>{
 assert.equal(r.cursor,cursor);assert.equal(r.segundosRestantes,restante);assert.deepEqual(r.resumo,resumo);
 assert.equal(r.estado,cursor===r.total?'concluido':'ativo');
 assert.ok(!Object.hasOwn(r,'ordem')&&!Object.hasOwn(r,'dono'));
};

test('fábrica legada mantém a interface e a tentativa avulsa',()=>{
 const db=abrirTentativasEfemeras();
 try{
  assert.deepEqual(Object.keys(db),['emitir','olhar','responder','limparAntes','fechar']);
  const r=db.emitir(dono,'avulsa',lote,ordem[0],100);
  assert.equal(db.emitir(dono,'avulsa',lote,ordem[0],101).recibo,r.recibo);
  const final=db.responder(dono,r.recibo,avaliador('compromisso-avulso',true,110));
  assert.equal(JSON.parse(final.resultado).acertou,true);
  assert.deepEqual(db.responder(dono,r.recibo,avaliador('compromisso-avulso',true,120)),final);
  assert.equal(db.limparAntes(101),1);assert.equal(db.olhar(dono,r.recibo),undefined);
 }finally{db.fechar()}
});

test('sessão opt-in congela plano, vincula terminal ao recibo e não confunde pulo com erro',()=>{
 const db=abrirTentativasComTreinoEfemeras();
 try{
  const avulsa=db.emitir(dono,'avulsa-antiga',lote,ordem[0],100);
  assert.ok(avulsa.recibo);
  assert.throws(()=>db.iniciarTreino(dono,'duplicada',lote,A,[ordem[0],ordem[0]],200),/Contrato interno/);
  assert.throws(()=>db.iniciarTreino(dono,'orcamento',lote,{...A,segundos:100},ordem,200),/Contrato interno/);
  const x=db.iniciarTreino(dono,'inicio-A',lote,A,ordem,200);
  assert.equal(x.situacao,'iniciada');const id=x.treino.treinoId;
  conferirVisao(x.treino,0,1500,zero);
  assert.deepEqual(x.treino.plano,A);assert.deepEqual(x.treino.atual,{...ordem[0],recibo:null});
  assert.equal(db.iniciarTreino(dono,'inicio-A',lote,A,ordem,201).treino.treinoId,id);
  assert.equal(db.iniciarTreino(dono,'inicio-A',lote,B,ordem,202).situacao,'conflito');
  assert.equal(db.iniciarTreino(dono,'inicio-B',lote,B,ordem,203).situacao,'treino_existente');
  assert.deepEqual(db.consultarTreino(dono,id),x.treino);
  assert.equal(db.consultarTreino(outro,id),null);
  assert.equal(db.limparAntes(150),1);assert.equal(db.olhar(dono,avulsa.recibo),undefined);

  assert.equal(db.abrirAtividadeTreino(dono,id,1,'adiantada',204).situacao,'conflito');
  const q1=db.abrirAtividadeTreino(dono,id,0,'abrir-1',210);
  assert.equal(q1.situacao,'aberta');assert.equal(q1.treino.atual.recibo,q1.recibo);
  assert.equal(db.abrirAtividadeTreino(dono,id,0,'abrir-1',211).situacao,'repetida');
  assert.equal(db.abrirAtividadeTreino(dono,id,0,'abrir-1-outra',212).recibo,q1.recibo);
  assert.equal(db.olhar(dono,q1.recibo),null);
  assert.throws(()=>db.responder(dono,q1.recibo,avaliador('avulsa',true,213)),/treino vinculada/);
  assert.throws(()=>db.emitir(dono,'abrir-1',lote,ordem[0],214),/treino vinculada/);

  // Falha após escrever a resposta (projeção detecta correção inválida):
  // rollback precisa deixar a etapa aberta, não um recibo final sem avanço.
  const antes=db.consultarTreino(dono,id);
  assert.throws(()=>db.terminarAtividadeTreino(dono,id,0,q1.recibo,'resp-1','resposta',220,
    avaliador('compromisso-invalido','nao-e-booleano',220)),/Treino inconsistente/);
  assert.deepEqual(db.consultarTreino(dono,id),antes);
  assert.throws(()=>db.terminarAtividadeTreino(dono,id,0,q1.recibo,'resp-1','resposta',220,r=>{
    const v=avaliador('compromisso-invalido-2',true,220)(r);
    v.evento.acertou=false;return v;
  }),/Treino inconsistente/);
  assert.deepEqual(db.consultarTreino(dono,id),antes);
  const r1=db.terminarAtividadeTreino(dono,id,0,q1.recibo,'resp-1','resposta',221,
    avaliador('compromisso-q1',true,221));
  assert.equal(r1.situacao,'confirmada');
  conferirVisao(r1.treino,1,1140,{...zero,respondidas:1,acertos:1});
  assert.equal(r1.treino.atual.id,ordem[1].id);assert.equal(r1.treino.atual.recibo,null);
  const repetida=db.terminarAtividadeTreino(dono,id,0,q1.recibo,'resp-1','resposta',222,
    avaliador('compromisso-q1',true,222));
  assert.equal(repetida.situacao,'repetida');assert.deepEqual(repetida.treino,r1.treino);
  assert.throws(()=>db.terminarAtividadeTreino(dono,id,0,q1.recibo,'resp-1','resposta',224,
    avaliador('corpo-diferente',false,224)),/Compromisso sintético diferente/);
  assert.equal(db.terminarAtividadeTreino(dono,id,0,q1.recibo,'pulou-depois','pulo',225).situacao,'conflito');
  assert.deepEqual(db.consultarTreino(dono,id),r1.treino);
  assert.deepEqual(db.consultarTreino(dono,id).plano,A);

  // Voltar não cria etapa; nova abertura e pulo são gesto explícito.
  const q2=db.abrirAtividadeTreino(dono,id,1,'abrir-2',3600000);
  assert.equal(q2.situacao,'aberta');assert.equal(q2.treino.segundosRestantes,1140);
  const pulo=db.terminarAtividadeTreino(dono,id,1,q2.recibo,'pulo-2','pulo',3600001);
  conferirVisao(pulo.treino,2,1140,{...zero,respondidas:1,puladas:1,acertos:1});
  assert.equal(db.terminarAtividadeTreino(dono,id,1,q2.recibo,'pulo-2','pulo',3600002).situacao,'repetida');
  let chamada=false;
  assert.equal(db.terminarAtividadeTreino(dono,id,1,q2.recibo,'resp-2','resposta',3600003,()=>{
    chamada=true;throw new Error('não deveria avaliar');
  }).situacao,'conflito');assert.equal(chamada,false);

  const q3=db.abrirAtividadeTreino(dono,id,2,'abrir-3',3600010);
  const r3=db.terminarAtividadeTreino(dono,id,2,q3.recibo,'resp-3','resposta',3600011,
    avaliador('compromisso-q3',false,3600011));
  conferirVisao(r3.treino,3,840,{...zero,respondidas:2,puladas:1,acertos:1,erros:1});
  assert.equal(r3.treino.atual,null);
  const b=db.iniciarTreino(dono,'inicio-B',lote,B,[ordem[0]],3600012);
  assert.equal(b.situacao,'iniciada');assert.notEqual(b.treino.treinoId,id);
  assert.deepEqual(b.treino.plano,B);conferirVisao(b.treino,0,2400,zero);
  assert.deepEqual(db.consultarTreino(dono,id),r3.treino);
  const qb=db.abrirAtividadeTreino(dono,b.treino.treinoId,0,'abrir-b',3600013);
  const rb=db.terminarAtividadeTreino(dono,b.treino.treinoId,0,qb.recibo,'resp-b','resposta',3600014,
    avaliador('compromisso-b',null,3600014));
  conferirVisao(rb.treino,1,2040,{...zero,respondidas:1,semCorrecao:1});

  assert.throws(()=>db.limparAntes(3600015),/Retenção de treino ainda não configurada/);
  assert.deepEqual(db.consultarTreino(dono,id),r3.treino);
  assert.deepEqual(db.consultarTreino(dono,b.treino.treinoId),rb.treino);
 }finally{db.fechar()}
});

// Regressões de validação do contrato opt-in. A prova em arquivo também
// compara todas as linhas entre a falha e o retry, não só o cursor.
function regressaoOrdem(db,foto=()=>null){
 const antes=foto();
 const invalidas=[Array(1),[ordem[0],,ordem[1]],[ordem[0],undefined],[null]];
 for(const invalida of invalidas){
  assert.throws(()=>db.iniciarTreino(dono,'ordem-retry',lote,A,invalida,200),/Contrato interno de treino inválido/);
  assert.deepEqual(foto(),antes);
 }
 const x=db.iniciarTreino(dono,'ordem-retry',lote,A,[ordem[0]],201);
 assert.equal(x.situacao,'iniciada');
 assert.deepEqual(x.treino.atual,{...ordem[0],recibo:null});
 conferirVisao(x.treino,0,1500,zero);
 const t=db.abrirAtividadeTreino(dono,x.treino.treinoId,0,'abertura-retry',202);
 assert.equal(t.situacao,'aberta');
 assert.equal(t.treino.atual.recibo,t.recibo);
 const antesOutra=foto();
 assert.throws(()=>db.iniciarTreino(outro,'ordem-outra-invalida',lote,A,Array(2),203),/Contrato interno de treino inválido/);
 assert.deepEqual(foto(),antesOutra);
 const y=db.iniciarTreino(outro,'ordem-outra-valida',lote,A,ordem,204);
 assert.equal(y.situacao,'iniciada');assert.equal(y.treino.total,3);
 assert.deepEqual(y.treino.atual,{...ordem[0],recibo:null});
 assert.deepEqual(db.consultarTreino(dono,x.treino.treinoId),t.treino);
 return {x:t.treino,y:y.treino};
}
function regressaoCorrecao(db,foto=()=>null){
 const x=db.iniciarTreino(dono,'estados-inicio',lote,A,ordem,200).treino;
 const id=x.treinoId,q1=db.abrirAtividadeTreino(dono,id,0,'estados-abertura-0',210);
 const antes=db.consultarTreino(dono,id),linhas=foto();
 let reciboOriginal;
 for(const [estado,acertou] of [
  ['pendente',false],['pendente',true],['revisão necessária',false],['revisão necessária',true],
  ['oficial',null],['editorial',true],['anulada',null],['desconhecido',null]
 ]){
  assert.throws(()=>db.terminarAtividadeTreino(dono,id,0,q1.recibo,'estados-resposta-0','resposta',220,r=>{
   if(!reciboOriginal)reciboOriginal={...r};
   assert.deepEqual({...r},reciboOriginal);
   const v=avaliador('compromisso-invalido',acertou,220)(r);
   // Evento e correção concordam entre si; a semântica é inválida.
   v.correcao.estado=estado;v.evento.correcao=estado;return v;
  }),/Treino inconsistente/);
  assert.deepEqual(db.consultarTreino(dono,id),antes);
  assert.deepEqual(foto(),linhas);
 }
 assert.equal(reciboOriginal.digest,null);assert.equal(reciboOriginal.resultado,null);
 assert.equal(reciboOriginal.evento,null);assert.equal(reciboOriginal.respondida,null);
 const r1=db.terminarAtividadeTreino(dono,id,0,q1.recibo,'estados-resposta-0','resposta',221,r=>{
  assert.deepEqual({...r},reciboOriginal);
  return avaliador('compromisso-pendente',null,221)(r);
 });
 assert.equal(r1.situacao,'confirmada');
 conferirVisao(r1.treino,1,1140,{...zero,respondidas:1,semCorrecao:1});
 const repetida=db.terminarAtividadeTreino(dono,id,0,q1.recibo,'estados-resposta-0','resposta',222,
   avaliador('compromisso-pendente',null,222));
 assert.equal(repetida.situacao,'repetida');assert.deepEqual(repetida.treino,r1.treino);
 const q2=db.abrirAtividadeTreino(dono,id,1,'estados-abertura-1',230);
 const r2=db.terminarAtividadeTreino(dono,id,1,q2.recibo,'estados-resposta-1','resposta',240,r=>{
  const v=avaliador('compromisso-revisao',null,240)(r);
  v.correcao.estado='revisão necessária';v.evento.correcao=v.correcao.estado;return v;
 });
 conferirVisao(r2.treino,2,720,{...zero,respondidas:2,semCorrecao:2});
 const q3=db.abrirAtividadeTreino(dono,id,2,'estados-abertura-2',250);
 const r3=db.terminarAtividadeTreino(dono,id,2,q3.recibo,'estados-resposta-2','resposta',260,
   avaliador('compromisso-oficial',false,260));
 conferirVisao(r3.treino,3,420,{...zero,respondidas:3,semCorrecao:2,erros:1});
 return r3.treino;
}
test('ordem esparsa ou elemento vazio não reserva sessão nem operação',()=>{
 const db=abrirTentativasComTreinoEfemeras();
 try{regressaoOrdem(db)}finally{db.fechar()}
});
test('estado de correção canônico: rollback integral sem converter pendência em erro',()=>{
 const db=abrirTentativasComTreinoEfemeras();
 try{regressaoCorrecao(db)}finally{db.fechar()}
});

// Duas conexões reais em workers e arquivo efêmero; sem HTTP, contas ou rede.
// A ordem de aquisição da transação não é presumida.
const script = String.raw`
const { parentPort, workerData } = require('node:worker_threads');
(async()=>{
 const mod=await import(workerData.moduleURL);
 const db=mod.abrirTentativasComTreino(workerData.file);
 parentPort.postMessage('pronto');
 parentPort.once('message',()=>{
  try{
   const x=workerData; let r;
   if(x.acao==='abrir')r=db.abrirAtividadeTreino(x.dono,x.treino,x.posicao,x.operacao,x.agora);
   else{
    const avaliar=x.tipo==='resposta' ? anterior=>{
     if(anterior.digest!==null){
      if(anterior.digest!==x.digest)throw new Error('Compromisso sintético diferente');
      return null;
     }
     const estado=x.acertou===null?'pendente':'oficial';
     return {digest:x.digest,correcao:{estado,acertou:x.acertou,explicacao:null},
       evento:{id:anterior.item,versao:anterior.versao,ocorrencia:anterior.ocorrencia,
         tentativaId:anterior.recibo,acertou:x.acertou,correcao:estado},agora:x.agora};
    } : undefined;
    r=db.terminarAtividadeTreino(x.dono,x.treino,x.posicao,x.recibo,x.operacao,x.tipo,x.agora,avaliar);
   }
   db.fechar();parentPort.postMessage({ok:true,retorno:r});
  }catch(e){db.fechar();parentPort.postMessage({ok:false,erro:e.message})}
 });
})().catch(e=>parentPort.postMessage({ok:false,erro:e.message}));
`;
async function emPar(file,base,a,b){
 const moduleURL=new URL('../servidor/tentativas.mjs',import.meta.url).href;
 const ws=[a,b].map(x=>new Worker(script,{eval:true,workerData:{file,moduleURL,...base,...x}}));
 try{
  const prontos=await Promise.all(ws.map(w=>once(w,'message')));
  assert.deepEqual(prontos.map(x=>x[0]),['pronto','pronto']);
  const espera=ws.map(w=>once(w,'message'));
  for(const w of ws)w.postMessage('iniciar');
  const rs=(await Promise.all(espera)).map(x=>x[0]);
  assert.ok(rs.every(r=>r.ok),JSON.stringify(rs));return rs.map(r=>r.retorno);
 }finally{await Promise.all(ws.map(w=>w.terminate()))}
}
test('arquivo SQLite: retomada e disputa de terminais em duas conexões locais',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'prepara-treino-qa-')),file=join(dir,'fixture.sqlite');
 let db;
 try{
  db=abrirTentativas(file);
  const anterior=db.emitir(dono,'historico-avulso',lote,ordem[2],50);
  const historico=db.responder(dono,anterior.recibo,avaliador('compromisso-historico',true,60));
  db.fechar();db=null;
  db=abrirTentativasComTreino(file);
  assert.deepEqual(db.olhar(dono,anterior.recibo),historico);
  const r=db.iniciarTreino(dono,'inicio-arquivo',lote,A,ordem.slice(0,2),100);
  const treino=r.treino.treinoId;db.fechar();db=null;
  assert.throws(()=>abrirTentativas(file),/fábrica opt-in/);
  const base={dono,treino};
  const ab=await emPar(file,base,{acao:'abrir',posicao:0,operacao:'abrir-0',agora:110},
    {acao:'abrir',posicao:0,operacao:'abrir-0',agora:110});
  assert.deepEqual(ab.map(x=>x.situacao).sort(),['aberta','repetida']);
  assert.equal(ab[0].recibo,ab[1].recibo);
  const primeira=ab[0].recibo;
  const resposta={acao:'terminar',posicao:0,recibo:primeira,operacao:'r0',tipo:'resposta',
    digest:'compromisso-par',acertou:true,agora:120};
  const rr=await emPar(file,base,resposta,resposta);
  assert.deepEqual(rr.map(x=>x.situacao).sort(),['confirmada','repetida']);
  db=abrirTentativasComTreino(file);
  conferirVisao(db.consultarTreino(dono,treino),1,1140,{...zero,respondidas:1,acertos:1});
  const segunda=db.abrirAtividadeTreino(dono,treino,1,'abrir-1',130).recibo;
  db.fechar();db=null;
  const disputa=await emPar(file,{...base,acao:'terminar',posicao:1,recibo:segunda,agora:140},
    {operacao:'p1',tipo:'pulo'},{operacao:'r1',tipo:'resposta',digest:'compromisso-2',acertou:false});
  assert.deepEqual(disputa.map(x=>x.situacao).sort(),['confirmada','conflito']);
  const pulo=disputa[0].situacao==='confirmada';
  db=abrirTentativasComTreino(file);
  const fim=db.consultarTreino(dono,treino);
  assert.deepEqual(db.olhar(dono,anterior.recibo),historico);
  conferirVisao(fim,2,pulo?1140:720,pulo?{...zero,respondidas:1,acertos:1,puladas:1}:
    {...zero,respondidas:2,acertos:1,erros:1});
  db.fechar();db=null;
  const raw=new DatabaseSync(file,{readOnly:true});
  try{
   assert.equal(raw.prepare('SELECT count(*) AS n FROM tentativas').get().n,3);
   assert.equal(raw.prepare('SELECT count(*) AS n FROM treino_etapas').get().n,2);
   assert.equal(raw.prepare('SELECT count(*) AS n FROM tentativas WHERE digest IS NOT NULL').get().n,fim.resumo.respondidas+1);
   assert.equal(raw.prepare("SELECT count(*) AS n FROM treino_etapas WHERE terminal='pulo'").get().n,fim.resumo.puladas);
  }finally{raw.close()}
 }finally{if(db)db.fechar();rmSync(dir,{recursive:true,force:true})}
});

test('arquivo SQLite: validação e rollback mantêm linhas intactas, reabertura preserva estado',()=>{
 const dir=mkdtempSync(join(tmpdir(),'prepara-treino-validacao-qa-'));
 try{
 for(const [caso,regressao] of [['ordem',regressaoOrdem],['correcao',regressaoCorrecao]]){
  const file=join(dir,caso+'.sqlite');
  let db,raw;
  try{
   db=abrirTentativasComTreino(file);raw=new DatabaseSync(file,{readOnly:true});
   const foto=()=>({
    sessoes:raw.prepare('SELECT * FROM treino_sessoes ORDER BY treino').all(),
    etapas:raw.prepare('SELECT * FROM treino_etapas ORDER BY treino,posicao').all(),
    tentativas:raw.prepare('SELECT * FROM tentativas ORDER BY recibo').all()
   });
   assert.deepEqual(foto(),{sessoes:[],etapas:[],tentativas:[]});
   const r=regressao(db,foto),imagem=foto();
   if(caso==='ordem'){
    assert.equal(imagem.sessoes.length,2);assert.equal(imagem.etapas.length,1);
    assert.equal(imagem.tentativas.length,1);assert.equal(imagem.tentativas[0].digest,null);
   }else{
    assert.equal(imagem.sessoes.length,1);assert.equal(imagem.etapas.length,3);
    assert.equal(imagem.tentativas.filter(t=>t.digest!==null).length,3);
   }
   db.fechar();db=abrirTentativasComTreino(file);
   assert.deepEqual(foto(),imagem);
   if(caso==='ordem'){
    assert.deepEqual(db.consultarTreino(dono,r.x.treinoId),r.x);
    assert.deepEqual(db.consultarTreino(outro,r.y.treinoId),r.y);
   }else assert.deepEqual(db.consultarTreino(dono,r.treinoId),r);
  }finally{if(raw)raw.close();if(db)db.fechar()}
 }
 }finally{rmSync(dir,{recursive:true,force:true})}
});
