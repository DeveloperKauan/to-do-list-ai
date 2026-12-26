// SQLite real, exclusivamente fixtures sintéticas. Sem rota, conta ou PII.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,openSync,closeSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {abrirTentativasEfemeras,abrirTentativasComTreino,abrirTentativasComTreinoEfemeras} from '../servidor/tentativas.mjs';
import {motivosPulo} from '../motor/evidencia-sessao.mjs';

const dono='fixture-dono-a',outro='fixture-dono-b',lote='fixture-lote';
const motivo='nao-estudei-conteudo';
const plano={prova:'FIXTURE',edicao:2026,trilha:{disciplina:'Fixture',assunto:'Fixture',habilidade:'Fixture'},segundos:600};
const ordem=[{id:'fixture-q1',versao:'v1',ocorrencia:'fixture-occ1',segundos:120},
  {id:'fixture-q2',versao:'v1',ocorrencia:'fixture-occ2',segundos:150}];
const iniciar=(db,d=dono,op='inicio-fixture',itens=ordem,em=100)=>db.iniciarTreino(d,op,lote,plano,itens,em).treino.treinoId;
const abrir=(db,id,pos=0,op='abrir-fixture',em=110,d=dono)=>db.abrirAtividadeTreino(d,id,pos,op,em).recibo;
const pular=(db,id,recibo,pos=0,op='pular-fixture',em=120,d=dono)=>db.terminarAtividadeTreino(d,id,pos,recibo,op,'pulo',em);
const avaliar=(digest,agora)=>row=>row.digest===null?{digest,agora,
  correcao:{estado:'oficial',acertou:true,explicacao:null},
  evento:{tentativaId:row.recibo,id:row.item,versao:row.versao,ocorrencia:row.ocorrencia,correcao:'oficial',acertou:true}}:null;
function mem(fn){
 const db=abrirTentativasComTreinoEfemeras();
 try{return fn(db)}finally{db.fechar()}
}
const semEtapa={situacao:'indisponivel'};
const semRegistro={situacao:'sem_registro_de_motivo'};

test('memória: capacidade exclusiva nova opt-in e enum compatível com ponte',()=>{
 const a=abrirTentativasEfemeras();
 try{
  assert.deepEqual(Object.keys(a),['emitir','olhar','responder','limparAntes','fechar']);
  assert.equal(typeof a.registrarMotivoPuloTreino,'undefined');
  assert.equal(typeof a.consultarMotivoPuloTreino,'undefined');
 }finally{a.fechar()}
 mem(db=>{
  assert.equal(typeof db.registrarMotivoPuloTreino,'function');
  assert.equal(typeof db.consultarMotivoPuloTreino,'function');
  assert.deepEqual(motivosPulo,[motivo]);
 });
});

test('memória: primeiro confirmar pulo; ausência de motivo nunca é sinalização null',()=>mem(db=>{
 const id=iniciar(db),recibo=abrir(db,id);
 assert.deepEqual(db.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,111),semEtapa);
 assert.deepEqual(db.consultarMotivoPuloTreino(dono,id,0,recibo),semEtapa);
 const antes=db.consultarTreino(dono,id);
 assert.equal(antes.cursor,0);
 const r=pular(db,id,recibo);assert.equal(r.situacao,'confirmada');
 assert.deepEqual(db.consultarMotivoPuloTreino(dono,id,0,recibo),semRegistro);
 assert.ok(!Object.hasOwn(db.consultarMotivoPuloTreino(dono,id,0,recibo),'motivo'));
 assert.deepEqual(r.treino.resumo,{respondidas:0,puladas:1,acertos:0,erros:0,semCorrecao:0});
 assert.equal(r.treino.segundosRestantes,plano.segundos);
 assert.equal(r.treino.cursor,1);
}));

test('memória: motivo set-once no mesmo recibo, idempotente, sem efeito em leitores ou terminal',()=>mem(db=>{
 const id=iniciar(db),recibo=abrir(db,id);pular(db,id,recibo);
 const vista=db.consultarTreino(dono,id),retomada=db.consultarRetomadaTreino(dono,id),term=db.consultarTerminalTreino(dono,id,0,recibo);
 const esperado={terminal:{posicao:0,recibo,tipo:'pulo',item:{id:ordem[0].id,versao:ordem[0].versao,ocorrencia:ordem[0].ocorrencia}},terminou:120,motivo};
 assert.deepEqual(db.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,121),{situacao:'registrada',...esperado});
 assert.deepEqual(db.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,122),{situacao:'repetida',...esperado});
 assert.deepEqual(db.consultarMotivoPuloTreino(dono,id,0,recibo),{situacao:'confirmado',...esperado});
 assert.deepEqual(db.consultarTreino(dono,id),vista);
 assert.deepEqual(db.consultarRetomadaTreino(dono,id),retomada);
 assert.deepEqual(db.consultarTerminalTreino(dono,id,0,recibo),term);
 assert.equal(db.olhar(dono,recibo),null);
 const rr=pular(db,id,recibo,0,'pular-fixture',123);
 assert.equal(rr.situacao,'repetida');assert.deepEqual(rr.treino,vista);
 assert.equal(db.consultarMotivoPuloTreino(dono,id,0,recibo).terminou,120);
}));

test('memória: dono, treino, posição e recibo exatos, nem avulso nem terminal pendente',()=>mem(db=>{
 const id=iniciar(db),recibo=abrir(db,id);pular(db,id,recibo);
 const recAvulso=db.emitir(dono,'avulsa-fixture',lote,ordem[0],130).recibo;
 const outroId=iniciar(db,outro,'outro-inicio',ordem,130);
 const outroRec=abrir(db,outroId,0,'outro-abrir',131,outro);
 for(const args of [[outro,id,0,recibo],[dono,outroId,0,recibo],[dono,id,1,recibo],
   [dono,id,0,recAvulso],[dono,id,0,outroRec],[dono,id,0,'recibo-inexistente']]){
  assert.deepEqual(db.registrarMotivoPuloTreino(...args,motivo,140),semEtapa);
  assert.deepEqual(db.consultarMotivoPuloTreino(...args),semEtapa);
 }
 assert.deepEqual(db.registrarMotivoPuloTreino(outro,outroId,0,outroRec,motivo,140),semEtapa);
 assert.deepEqual(db.consultarMotivoPuloTreino(dono,id,0,recibo),semRegistro);
 assert.equal(db.consultarTreino(dono,id).resumo.puladas,1);
}));

test('memória: motivo não enum, ausência e relógio anterior não escrevem',()=>mem(db=>{
 const id=iniciar(db),recibo=abrir(db,id);pular(db,id,recibo);
 const antes=db.consultarTreino(dono,id);
 for(const m of [null,undefined,'',false,'outro-motivo','NAO-ESTUDEI-CONTEUDO'])
  assert.throws(()=>db.registrarMotivoPuloTreino(dono,id,0,recibo,m,121),/Contrato interno/);
 assert.throws(()=>db.registrarMotivoPuloTreino(dono,id,0,'',motivo,121),/Contrato interno/);
 assert.throws(()=>db.registrarMotivoPuloTreino(dono,id,-1,recibo,motivo,121),/Contrato interno/);
 assert.throws(()=>db.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,NaN),/Contrato interno/);
 assert.deepEqual(db.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,119),{situacao:'conflito'});
 assert.deepEqual(db.consultarMotivoPuloTreino(dono,id,0,recibo),semRegistro);
 assert.deepEqual(db.consultarTreino(dono,id),antes);
 assert.equal(db.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,120).situacao,'registrada');
}));

test('memória: resposta confirmada jamais recebe motivo de pulo',()=>mem(db=>{
 const id=iniciar(db),recibo=abrir(db,id);
 const x=db.terminarAtividadeTreino(dono,id,0,recibo,'resposta-fixture','resposta',120,avaliar('digest-fixture',120));
 assert.equal(x.situacao,'confirmada');
 const antes=db.consultarTreino(dono,id),terminal=db.consultarTerminalTreino(dono,id,0,recibo);
 assert.deepEqual(db.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,121),semEtapa);
 assert.deepEqual(db.consultarMotivoPuloTreino(dono,id,0,recibo),semEtapa);
 assert.deepEqual(db.consultarTreino(dono,id),antes);
 assert.deepEqual(db.consultarTerminalTreino(dono,id,0,recibo),terminal);
 assert.deepEqual(antes.resumo,{respondidas:1,puladas:0,acertos:1,erros:0,semCorrecao:0});
}));

test('memória: motivo posterior ao avanço continua no pulo anterior, não na atividade atual',()=>mem(db=>{
 const id=iniciar(db),r1=abrir(db,id);pular(db,id,r1);
 const r2=abrir(db,id,1,'abrir-fixture-2',130),antes=db.consultarTreino(dono,id);
 assert.equal(antes.cursor,1);assert.equal(antes.atual.recibo,r2);
 assert.equal(db.registrarMotivoPuloTreino(dono,id,0,r1,motivo,131).situacao,'registrada');
 assert.deepEqual(db.consultarMotivoPuloTreino(dono,id,1,r2),semEtapa);
 assert.deepEqual(db.consultarTreino(dono,id),antes);
 pular(db,id,r2,1,'pular-fixture-2',140);
 const fim=db.consultarTreino(dono,id);
 assert.equal(fim.estado,'concluido');assert.equal(fim.resumo.puladas,2);
 const novo=iniciar(db,dono,'novo-treino-fixture',ordem,150);
 assert.notEqual(novo,id);
 assert.deepEqual(db.registrarMotivoPuloTreino(dono,novo,0,r1,motivo,151),semEtapa);
 assert.equal(db.registrarMotivoPuloTreino(dono,id,1,r2,motivo,152).situacao,'registrada');
 assert.equal(db.consultarMotivoPuloTreino(dono,id,1,r2).terminou,140);
 assert.deepEqual(db.consultarTreino(dono,id),fim);
 assert.equal(db.consultarTreino(dono,novo).cursor,0);
}));

// Os testes abaixo exigem arquivo temporário privado sintético (0600).
// Nenhum deles usa arquivo, sessão ou banco de fora da fixture.
function arquivo(fn){
 const dir=mkdtempSync(join(tmpdir(),'prepara-motivo-fixture-'));
 const caminho=join(dir,'fixture.sqlite');
 try{return fn(caminho)}finally{rmSync(dir,{recursive:true,force:true})}
}
const snap=raw=>({sessoes:raw.prepare('SELECT * FROM treino_sessoes ORDER BY treino').all().map(r=>({...r})),
 etapas:raw.prepare('SELECT * FROM treino_etapas ORDER BY treino,posicao').all().map(r=>({...r})),
 tentativas:raw.prepare('SELECT * FROM tentativas ORDER BY recibo').all().map(r=>({...r}))});

test('arquivo: somente célula do motivo muda, persistência e repetição por outra conexão',()=>arquivo(caminho=>{
 let db=null,outra=null,raw=null;
 try{
  db=abrirTentativasComTreino(caminho);outra=abrirTentativasComTreino(caminho);
  const id=iniciar(db),recibo=abrir(db,id);pular(db,id,recibo);
  const r2=abrir(db,id,1,'abrir-fixture-2',130);
  raw=new DatabaseSync(caminho);
  const antes=snap(raw),t=db.consultarTreino(dono,id);
  assert.equal(antes.etapas.length,2);
  assert.equal(antes.etapas[0].motivo_pulo,null);
  assert.equal(db.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,131).situacao,'registrada');
  const depois=snap(raw),esperado=structuredClone(antes);
  esperado.etapas[0].motivo_pulo=motivo;
  assert.deepEqual(depois,esperado);
  assert.equal(outra.registrarMotivoPuloTreino(dono,id,0,recibo,motivo,132).situacao,'repetida');
  assert.deepEqual(snap(raw),depois);
  assert.deepEqual(outra.consultarTreino(dono,id),t);
  assert.deepEqual(outra.consultarMotivoPuloTreino(dono,id,1,r2),semEtapa);
  raw.close();raw=null;outra.fechar();outra=null;db.fechar();db=null;
  db=abrirTentativasComTreino(caminho);
  assert.equal(db.consultarMotivoPuloTreino(dono,id,0,recibo).motivo,motivo);
  assert.deepEqual(db.consultarTreino(dono,id),t);
 }finally{raw?.close();outra?.fechar();db?.fechar()}
}));

test('arquivo: CHECK impede enum inválido ou atribuição a terminal resposta/aberto',()=>arquivo(caminho=>{
 let db=null,raw=null;
 try{
  db=abrirTentativasComTreino(caminho);
  const id=iniciar(db),r1=abrir(db,id);
  db.terminarAtividadeTreino(dono,id,0,r1,'resposta-fixture','resposta',120,avaliar('digest-fixture',120));
  const r2=abrir(db,id,1,'abrir-fixture-2',130);
  raw=new DatabaseSync(caminho);
  const antes=snap(raw);
  const atualizar=raw.prepare('UPDATE treino_etapas SET motivo_pulo=? WHERE recibo=?');
  assert.throws(()=>atualizar.run(motivo,r1),/CHECK constraint failed/);
  assert.throws(()=>atualizar.run(motivo,r2),/CHECK constraint failed/);
  assert.deepEqual(snap(raw),antes);
  pular(db,id,r2,1,'pular-fixture-2',140);
  assert.throws(()=>atualizar.run('motivo-livre',r2),/CHECK constraint failed/);
  assert.equal(db.registrarMotivoPuloTreino(dono,id,1,r2,motivo,141).situacao,'registrada');
 }finally{raw?.close();db?.fechar()}
}));

// Esquema opt-in anterior, sem a coluna de motivo. Apenas fixture isolada.
const tabelaLegada=`CREATE TABLE treino_etapas (
 treino TEXT NOT NULL, posicao INTEGER NOT NULL, recibo TEXT NOT NULL UNIQUE,
 operacao_abertura TEXT NOT NULL, terminal TEXT, operacao_terminal TEXT,
 terminou INTEGER,
 PRIMARY KEY (treino, posicao), UNIQUE (treino, operacao_terminal),
 CHECK (posicao >= 0),
 CHECK ((terminal IS NULL AND operacao_terminal IS NULL AND terminou IS NULL)
        OR (terminal IN ('resposta','pulo') AND operacao_terminal IS NOT NULL
            AND terminou IS NOT NULL))
) STRICT;`;
test('arquivo: tabela legada sem motivo não sofre ALTER, mantém interface e pulo ao reabrir',()=>arquivo(caminho=>{
 let raw=null,db=null;
 try{
  closeSync(openSync(caminho,'wx',0o600));
  raw=new DatabaseSync(caminho);raw.exec(tabelaLegada);
  const colunas=raw.prepare("PRAGMA table_info('treino_etapas')").all();
  const ddl=raw.prepare("SELECT sql FROM sqlite_master WHERE name='treino_etapas'").get().sql;
  raw.close();raw=null;
  db=abrirTentativasComTreino(caminho);
  assert.equal(typeof db.registrarMotivoPuloTreino,'undefined');
  assert.equal(typeof db.consultarMotivoPuloTreino,'undefined');
  const id=iniciar(db),recibo=abrir(db,id);const p=pular(db,id,recibo);
  const t=db.consultarTerminalTreino(dono,id,0,recibo);
  assert.equal(t.tipo,'pulo');assert.equal(t.correcao,null);
  db.fechar();db=null;
  raw=new DatabaseSync(caminho);
  assert.deepEqual(raw.prepare("PRAGMA table_info('treino_etapas')").all(),colunas);
  assert.equal(raw.prepare("SELECT sql FROM sqlite_master WHERE name='treino_etapas'").get().sql,ddl);
  raw.close();raw=null;
  db=abrirTentativasComTreino(caminho);
  assert.equal(typeof db.consultarMotivoPuloTreino,'undefined');
  assert.deepEqual(db.consultarTreino(dono,id),p.treino);
  assert.deepEqual(db.consultarTerminalTreino(dono,id,0,recibo),t);
 }finally{raw?.close();db?.fechar()}
}));

test('arquivo: coluna artesanal sem CHECK não habilita capacidade nem migra',()=>arquivo(caminho=>{
 let raw=null,db=null;
 try{
  closeSync(openSync(caminho,'wx',0o600));
  raw=new DatabaseSync(caminho);raw.exec(tabelaLegada);
  raw.exec('ALTER TABLE treino_etapas ADD COLUMN motivo_pulo TEXT');
  const ddl=raw.prepare("SELECT sql FROM sqlite_master WHERE name='treino_etapas'").get().sql;
  raw.close();raw=null;
  db=abrirTentativasComTreino(caminho);
  assert.equal(typeof db.registrarMotivoPuloTreino,'undefined');
  assert.equal(typeof db.consultarMotivoPuloTreino,'undefined');
  const id=iniciar(db),recibo=abrir(db,id);pular(db,id,recibo);
  db.fechar();db=null;
  raw=new DatabaseSync(caminho);
  assert.equal(raw.prepare("SELECT sql FROM sqlite_master WHERE name='treino_etapas'").get().sql,ddl);
  assert.equal(raw.prepare('SELECT motivo_pulo FROM treino_etapas').get().motivo_pulo,null);
 }finally{raw?.close();db?.fechar()}
}));

test('arquivo: texto de CHECK em comentário ou nome citado não habilita motivo',()=>{
 const regra="CHECK (motivo_pulo IS NULL OR (motivo_pulo = 'nao-estudei-conteudo' AND terminal IS NOT NULL AND terminal = 'pulo' AND terminou IS NOT NULL AND operacao_terminal IS NOT NULL))";
 const ddlFalso=[
   tabelaLegada.replace('terminou INTEGER,','terminou INTEGER, motivo_pulo TEXT /* '+regra+' */,'),
   tabelaLegada.replace('terminou INTEGER,','terminou INTEGER, motivo_pulo TEXT, CONSTRAINT "'+regra+'" CHECK (1),')
 ];
 for(const tabela of ddlFalso) arquivo(caminho=>{
  let raw=null,db=null;
  try{
   closeSync(openSync(caminho,'wx',0o600));
   raw=new DatabaseSync(caminho);raw.exec(tabela);
   const ddl=raw.prepare("SELECT sql FROM sqlite_master WHERE name='treino_etapas'").get().sql;
   assert.ok(ddl.includes(regra)); // o predicado textual anterior teria habilitado
   // Contraexemplo apenas nesta fixture: a regra em texto não é o CHECK
   // da coluna. Confirmar que não confere restrição e apagar a linha fictícia.
   raw.prepare(`INSERT INTO treino_etapas(treino,posicao,recibo,operacao_abertura,
     terminal,operacao_terminal,terminou,motivo_pulo) VALUES(?,?,?,?,?,?,?,?)`)
     .run('fixture-raw',0,'fixture-r','fixture-o','resposta','fixture-t',1,'invalido');
   raw.prepare("DELETE FROM treino_etapas WHERE recibo='fixture-r'").run();
   raw.close();raw=null;
   db=abrirTentativasComTreino(caminho);
   assert.equal(typeof db.registrarMotivoPuloTreino,'undefined');
   assert.equal(typeof db.consultarMotivoPuloTreino,'undefined');
   const id=iniciar(db),recibo=abrir(db,id);pular(db,id,recibo);
   assert.equal(db.consultarTerminalTreino(dono,id,0,recibo).tipo,'pulo');
   db.fechar();db=null;
   raw=new DatabaseSync(caminho);
   assert.equal(raw.prepare("SELECT sql FROM sqlite_master WHERE name='treino_etapas'").get().sql,ddl);
  }finally{raw?.close();db?.fechar()}
 });
});
