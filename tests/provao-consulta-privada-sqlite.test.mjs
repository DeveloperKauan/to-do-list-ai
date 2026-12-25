import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync,constants} from 'node:sqlite';
import {criarConsultaPrivadaProvaoSQLite} from '../pesquisa/provao-consulta-privada-sqlite.mjs';

const indicePublico=JSON.parse(readFileSync(new URL('../prepara/acervo-provao.json',import.meta.url),'utf8'));
const modo='fixture_sintetica_sem_recebimento',versaoRecebimento=1;
const sha=s=>createHash('sha256').update(s).digest('hex');
const fonteId=(cid,papel)=>'SENTINELA-'+cid+'-'+papel;
const primeira=indicePublico.edicoes[0].cadernos[0];
const qid=(cid,n)=>cid+'-q'+String(n).padStart(2,'0');
const abrir=db=>criarConsultaPrivadaProvaoSQLite({db,indicePublico,modo,versaoRecebimento});
const invalida=/^Consulta privada SQLite inválida\.$/;
function verificarFalha(db){
  assert.throws(()=>abrir(db),{name:'TypeError',message:invalida});
  assert.equal(db.isTransaction,false);
  assert.equal(db.prepare('PRAGMA query_only').get().query_only,1);
}

function fixture(){
  const db=new DatabaseSync(':memory:');
  // DDL com os nomes reais da base privada; fonte NÃO tem caderno_id.
  // Payloads são apenas sentinelas sintéticas, jamais dados de estudantes.
  db.exec(
    'CREATE TABLE fonte(fonte_id TEXT PRIMARY KEY,edicao INTEGER,aplicacao TEXT,serie INTEGER,dia TEXT,papel TEXT,arquivo TEXT,sha256 TEXT,tamanho_bytes INTEGER,paginas INTEGER,custodia_verificada INTEGER);'+
    'CREATE TABLE questao(id TEXT PRIMARY KEY,caderno_id TEXT,posicao INTEGER,pagina_pdf INTEGER,prova_fonte TEXT,folha_fonte TEXT,texto TEXT,alternativas_json TEXT,tipo_conteudo TEXT,assunto_sugerido TEXT,como_comecar TEXT,dicas_json TEXT,resolucao TEXT,erro_comum TEXT,resposta_provisoria TEXT,revisao_status TEXT,folha_definitiva INTEGER,treino_ativo INTEGER,pontuavel INTEGER,publicado INTEGER,pacote_json TEXT);'+
    'CREATE TABLE imagem(questao_id TEXT,asset_id TEXT,tipo TEXT,alt TEXT,sha256 TEXT,bytes BLOB);'+
    'CREATE TABLE reserva(caderno_id TEXT,posicao INTEGER,pagina_pdf INTEGER,motivo TEXT,pacote_json TEXT);'+
    'CREATE TABLE notas_inacessiveis(privado TEXT); INSERT INTO notas_inacessiveis VALUES (\'SENTINELA NOTA NUNCA LER\');');
  const insF=db.prepare('INSERT INTO fonte VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  const insQ=db.prepare('INSERT INTO questao VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const insI=db.prepare('INSERT INTO imagem VALUES(?,?,?,?,?,?)');
  const insR=db.prepare('INSERT INTO reserva VALUES(?,?,?,?,?)');
  for(const e of indicePublico.edicoes)for(const c of e.cadernos){
    const {id:cid}=c,app=c.aplicacao==='principal'?'principal':'reaplicacao',dia=c.dia===1?'ling-nat':'mat-hum';
    for(const papel of ['prova','gabarito']){
      const id=fonteId(cid,papel);
      insF.run(id,e.edicao,app,c.serie,dia,papel,'SENTINELA ARQUIVO',sha(id),38,
        papel==='prova'?(c.paginas_pdf??Math.max(...c.itens.map(i=>i[1]))):1,1);
    }
    const pos=new Map(c.itens.map(i=>[i[0],i[1]]));
    for(let n=1;n<=(c.dia===1?48:42);n++){
      if(n<=2){
        const id=qid(cid,n),tipo=n===1?'texto_conferido':'recorte_integral_texto_auxiliar';
        insQ.run(id,cid,n,pos.get(n),fonteId(cid,'prova'),fonteId(cid,'gabarito'),
          'SENTINELA TEXTO','SENTINELA OPCOES',tipo,'SENTINELA TAG','SENTINELA INICIO',
          'SENTINELA DICAS','SENTINELA SOLUCAO','SENTINELA ERRO','E','privada_pendente',
          0,0,0,0,'SENTINELA PACOTE');
        if(n===2){
          const b=Buffer.from('SENTINELA BLOB');
          insI.run(id,'asset-local','recorte_integral','SENTINELA ALT',sha(b),b);
        }
      }else insR.run(cid,n,pos.get(n)??null,'SENTINELA MOTIVO','SENTINELA PACOTE');
    }
  }
  for(const s of [insF,insQ,insI,insR])s.close();
  return db;
}
function leiturasPermitidas(db){
  const permitidas={
    fonte:new Set(['fonte_id','edicao','aplicacao','serie','dia','papel','sha256','tamanho_bytes','paginas','custodia_verificada']),
    questao:new Set(['id','caderno_id','posicao','pagina_pdf','prova_fonte','folha_fonte','tipo_conteudo','revisao_status','folha_definitiva','treino_ativo','pontuavel','publicado']),
    reserva:new Set(['caderno_id','posicao','pagina_pdf']),
    imagem:new Set(['questao_id','asset_id','tipo','sha256','bytes'])
  };
  let denied=0,reads=0,lengthCalls=0;
  db.setAuthorizer((action,table,col)=>{
    if(action===constants.SQLITE_READ){
      reads++;
      if(!permitidas[table]?.has(col)){denied++;return constants.SQLITE_DENY;}
    }
    if(action===constants.SQLITE_FUNCTION && col==='length') lengthCalls++;
    if([constants.SQLITE_INSERT,constants.SQLITE_UPDATE,constants.SQLITE_DELETE,constants.SQLITE_ATTACH,constants.SQLITE_DETACH].includes(action)){
      denied++;return constants.SQLITE_DENY;
    }
    return constants.SQLITE_OK;
  });
  return ()=>({denied,reads,lengthCalls});
}
const gates=['conteudoDisponivel','respostaDisponivel','estruturaVerificada','apoioVerificado',
  'folhaDefinitiva','direitosVerificados','qaHumana','treinoAtivo','pontuavel','publicado'];

test('DDL real: universo fechado, seleção autorizada sintética, nenhum payload, snapshot idempotente',()=>{
  const db=fixture();
  try{
    // Uma sombra temporária não participa do universo main.
    db.exec('CREATE TEMP TABLE fonte(fonte_id TEXT); INSERT INTO temp.fonte VALUES (\'SENTINELA SOMBRA\'); PRAGMA query_only=ON');
    const auditor=leiturasPermitidas(db);
    const x=abrir(db),y=abrir(db);
    assert.deepEqual(x.resumo,y.resumo);
    assert.deepEqual(x.buscar({}),y.buscar({}));
    assert.deepEqual(x.resumo,{modo,referenciasConsulta:2107,cadernosProjetados:47,
      posicoesNominaisProjetadas:2112,reservasForaIndice:5,candidatasPrivadas:94,
      reservasReferenciadas:2013,referenciasSemProjecao:0,completas:0,aptas:0,
      liberadas:0,pontuaveis:0,publicadas:0});
    const f=x.previsualizar(qid(primeira.id,2)).ficha;
    assert.ok(gates.every(k=>f[k]===false));assert.equal(f.vinculosMidiaDeclarados,1);
    assert.equal(x.previsualizar(qid(primeira.id,1)).ficha.vinculosMidiaDeclarados,0);
    const info=JSON.stringify({resumo:x.resumo,f,busca:x.buscar({})});
    assert.ok(!info.includes('SENTINELA'));assert.ok(!info.includes('fonte-prova'));
    assert.ok(!info.includes('sha256'));assert.ok(!info.includes('resposta_provisoria'));
    assert.equal(auditor().denied,0);assert.ok(auditor().reads>0);assert.ok(auditor().lengthCalls>0);
    assert.equal(db.isTransaction,false);assert.equal(db.prepare('PRAGMA query_only').get().query_only,1);
    // O teste comprova seleção/shape, não custódia ou direito. A conexão
    // não foi fechada, alterada ou retida pelo snapshot.
    db.close();
    assert.equal(x.previsualizar(qid(primeira.id,2)).ficha.vinculosMidiaDeclarados,1);
  }finally{if(db.isOpen)db.close();}
});

test('query_only obrigatório, conexão dedicada, sem path/URL ou claims de autorização/revogação',()=>{
  const db=fixture();
  try{
    assert.throws(()=>abrir(db),{name:'TypeError',message:invalida});
    assert.equal(db.isTransaction,false);
    db.exec('PRAGMA query_only=ON; BEGIN DEFERRED');
    assert.throws(()=>abrir(db),{name:'TypeError',message:invalida});
    assert.equal(db.isTransaction,true); db.exec('ROLLBACK');
    for(const arg of [{db:'arquivo.sqlite',indicePublico,modo,versaoRecebimento},
      {db,indicePublico,modo:'autorizado',versaoRecebimento},
      {db,indicePublico,modo,versaoRecebimento:0},
      {db,indicePublico,modo,versaoRecebimento,autorizado:true},
      {db,indicePublico,modo,versaoRecebimento,revogado:false}]){
      assert.throws(()=>criarConsultaPrivadaProvaoSQLite(arg),{name:'TypeError',message:invalida});
    }
    let calls=0;const a={db,indicePublico,modo,versaoRecebimento};
    Object.defineProperty(a,'versaoRecebimento',{get(){calls++;return 1;},enumerable:true});
    assert.throws(()=>criarConsultaPrivadaProvaoSQLite(a),{name:'TypeError',message:invalida});
    assert.equal(calls,0);
    assert.throws(()=>db.exec('UPDATE questao SET publicado=1'),/readonly/i);
    assert.equal(db.prepare('SELECT count(*) AS n FROM questao WHERE publicado!=0').get().n,0);
    assert.equal(db.isTransaction,false);
  }finally{db.close();}
});

test('fonte duplicada, folha cruzada, hash ambíguo e vínculo errado recusam snapshot',()=>{
  const db=fixture();
  try{
    const seg=indicePublico.edicoes[0].cadernos[1],id=qid(primeira.id,1);
    const casos=[
      ["UPDATE fonte SET serie=2 WHERE fonte_id=?", [fonteId(primeira.id,'prova')]],
      ["UPDATE fonte SET sha256=? WHERE fonte_id=?", [sha(fonteId(seg.id,'prova')),fonteId(primeira.id,'prova')]],
      ["UPDATE questao SET folha_fonte=? WHERE id=?", [fonteId(seg.id,'gabarito'),id]],
      ["UPDATE questao SET prova_fonte=? WHERE id=?", [fonteId(seg.id,'prova'),id]]
    ];
    for(const [sql,p] of casos){
      db.exec('BEGIN');db.prepare(sql).run(...p);db.exec('COMMIT; PRAGMA query_only=ON');
      verificarFalha(db);db.exec('PRAGMA query_only=OFF');
      // Restauração controlada da fixture depois de cada falha.
      db.prepare('UPDATE fonte SET serie=?,sha256=? WHERE fonte_id=?').run(primeira.serie,sha(fonteId(primeira.id,'prova')),fonteId(primeira.id,'prova'));
      db.prepare('UPDATE questao SET prova_fonte=?,folha_fonte=? WHERE id=?').run(fonteId(primeira.id,'prova'),fonteId(primeira.id,'gabarito'),id);
    }
    db.exec('PRAGMA query_only=ON');
    assert.equal(abrir(db).resumo.candidatasPrivadas,94);
  }finally{db.close();}
});

test('partição falha fechada: lacuna, caderno fora do universo, mídia órfã e posição excluída promovida',()=>{
  const db=fixture();
  try{
    const id=qid(primeira.id,1),rPos=3;
    db.prepare('DELETE FROM reserva WHERE caderno_id=? AND posicao=?').run(primeira.id,rPos);
    db.exec('PRAGMA query_only=ON');verificarFalha(db);db.exec('PRAGMA query_only=OFF');
    db.prepare('INSERT INTO reserva VALUES(?,?,?,?,?)').run(primeira.id,rPos,primeira.itens.find(i=>i[0]===rPos)[1],'SENTINELA','SENTINELA');
    db.prepare('UPDATE questao SET caderno_id=? WHERE id=?').run('sentinela-caderno-estranho',id);
    db.exec('PRAGMA query_only=ON');verificarFalha(db);db.exec('PRAGMA query_only=OFF');
    db.prepare('UPDATE questao SET caderno_id=? WHERE id=?').run(primeira.id,id);
    db.prepare('UPDATE imagem SET questao_id=? WHERE questao_id=?').run('sem-candidata',qid(primeira.id,2));
    db.exec('PRAGMA query_only=ON');verificarFalha(db);db.exec('PRAGMA query_only=OFF');
    db.prepare('UPDATE imagem SET questao_id=? WHERE questao_id=?').run(qid(primeira.id,2),'sem-candidata');
    const excl=indicePublico.edicoes[0].cadernos.find(c=>c.codigo==='011');
    assert.ok(excl);
    db.prepare('UPDATE questao SET id=?,posicao=48,pagina_pdf=1 WHERE id=?').run(qid(excl.id,48),qid(excl.id,1));
    db.prepare('UPDATE reserva SET posicao=1,pagina_pdf=? WHERE caderno_id=? AND posicao=48').run(excl.itens[0][1],excl.id);
    db.exec('PRAGMA query_only=ON');verificarFalha(db);
  }finally{db.close();}
});

test('qualquer promoção de gate aborta; falta de uma coluna falha sem detalhe SQL',()=>{
  const db=fixture();
  try{
    const id=qid(primeira.id,1);
    for(const col of ['folha_definitiva','treino_ativo','pontuavel','publicado']){
      db.prepare('UPDATE questao SET '+col+'=1 WHERE id=?').run(id);
      db.exec('PRAGMA query_only=ON');verificarFalha(db);db.exec('PRAGMA query_only=OFF');
      db.prepare('UPDATE questao SET '+col+'=0 WHERE id=?').run(id);
    }
    db.exec('ALTER TABLE fonte RENAME TO fonte_backing; CREATE VIEW fonte AS SELECT * FROM fonte_backing; PRAGMA query_only=ON');
    verificarFalha(db);db.exec('PRAGMA query_only=OFF; DROP VIEW fonte; ALTER TABLE fonte_backing RENAME TO fonte');
    db.exec('ALTER TABLE fonte RENAME COLUMN fonte_id TO fonte_id_errado; PRAGMA query_only=ON');
    verificarFalha(db);
  }finally{db.close();}
});
