import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync,constants} from 'node:sqlite';
import {criarConsultaPrivadaProvaoSQLite} from '../pesquisa/provao-consulta-privada-sqlite.mjs';
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {selarArtefatoEditorial} from '../motor/conteudo.mjs';
import {pinoVocabularioTagsProvaoV1} from '../pesquisa/provao-tags-privadas.mjs';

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

const math=indicePublico.edicoes.find(e=>e.edicao===2025).cadernos.find(c=>c.codigo==='151');
const mathRef=abrirIndiceProvao(indicePublico).itens.filter(r=>r.cadernoId===math.id);
function fixtureTags(modoTags='fixture_sintetica_sem_efeito'){
  const ref=n=>{
    const r=mathRef.find(x=>x.numero===n);
    assert.equal(r.disciplina,'Matemática');
    return {id:r.id,cadernoId:r.cadernoId,numero:r.numero,paginaPdf:r.pagina,
      disciplina:r.disciplina,idiomaDocumentado:r.idiomaDocumentado};
  };
  const row=(n,codigos)=>({referencia:ref(n),codigos,estado:'sugerida_pendente',motivoRetencao:null,revisao:null});
  const m={schema:'prepara.tags-provao-privadas/2',modo:modoTags,estado:'quarentena',
    indiceSha256:selarArtefatoEditorial(indicePublico),vocabulario:{...pinoVocabularioTagsProvaoV1},versaoLote:1,
    vinculos:[row(1,['mat.geometria-medidas','mat.algebra-funcoes']),row(2,['mat.geometria-medidas']),
      row(3,['mat.geometria-medidas'])]}; // Q3 é reserva da fixture SQLite
  const r=m.vinculos[1],registro='rev-123456789abcdef0',tipo='editorial_declarada_sem_verificacao';
  r.estado='revisao_editorial_declarada';
  r.revisao={registro,tipo,seloVinculo:selarArtefatoEditorial({
    schema:'prepara.vinculo-assunto-provao/2',modo:m.modo,indiceSha256:m.indiceSha256,
    vocabulario:m.vocabulario,versaoLote:m.versaoLote,referencia:r.referencia,
    codigos:[...r.codigos].sort(),revisao:{registro,tipo}})};
  return m;
}
const abrirTags=(db,manifestoTags,m=modo)=>criarConsultaPrivadaProvaoSQLite({
  db,indicePublico,modo:m,versaoRecebimento,manifestoTags});
test('opt-in V2 na mesma leitura SQLite: etiquetas controladas, reserva preservada, nenhum SQL extra ou payload',()=>{
  const db=fixture(),m=fixtureTags();
  try{
    db.exec('PRAGMA query_only=ON');
    const auditor=leiturasPermitidas(db);
    const original=abrir(db),antes=auditor();
    const x=abrirTags(db,m),depois=auditor();
    assert.equal(depois.denied,0);
    assert.equal(depois.reads-antes.reads,antes.reads);
    assert.equal(depois.lengthCalls-antes.lengthCalls,antes.lengthCalls);
    assert.equal(db.isTransaction,false);
    const {etiquetas,...base}=x.resumo;
    assert.deepEqual(base,original.resumo);
    assert.equal(etiquetas.registrosManifesto,3);assert.equal(etiquetas.registrosCandidatas,2);
    assert.equal(etiquetas.candidatasPendentes,1);assert.equal(etiquetas.candidatasRevisaoDeclarada,1);
    assert.equal(etiquetas.candidatasSemRegistro,92);assert.equal(etiquetas.registrosForaCandidatas,1);
    assert.equal(etiquetas.vinculosAssuntoCandidatas,3);
    for(const k of ['revisoesVerificadas','qaHumanaVerificada','publicaveis','pontuaveis']) assert.equal(etiquetas[k],0);
    const a=x.previsualizar(qid(math.id,1)).ficha,b=x.previsualizar(qid(math.id,2)).ficha,
      reserva=x.previsualizar(qid(math.id,3)).ficha;
    assert.equal(a.etiquetas.estado,'sugerida_pendente');
    assert.equal(b.etiquetas.estado,'revisao_editorial_declarada');
    assert.equal(b.etiquetas.revisaoVerificada,false);
    assert.equal(a.assunto,null);assert.equal(a.habilidade,null);
    assert.equal(reserva.estado,'reserva_privada');
    assert.equal(reserva.etiquetas.estado,'nao_aplicada_neste_recorte');
    assert.deepEqual(reserva.etiquetas.assuntos,[]);
    assert.ok([a,b,reserva].every(f=>gates.every(k=>f[k]===false)&&!f.etiquetas.pontuavel&&!f.etiquetas.publicavel));
    const s=x.buscar({filtros:{codigoAssunto:['mat.geometria-medidas','mat.algebra-funcoes']}});
    assert.deepEqual(s.itens.map(f=>f.id),[a.id,b.id]);
    assert.equal(s.total,2);assert.equal(s.facetas.codigoAssunto.find(f=>f.valor==='mat.algebra-funcoes').total,1);
    assert.equal(x.buscar({filtros:{estado:['reserva_privada']}}).total,2013);
    assert.equal(x.buscar({termo:'SENTINELA TAG'}).total,0);
    const out=JSON.stringify({resumo:x.resumo,a,b,reserva,busca:s});
    for(const secreto of ['SENTINELA','rev-123456789abcdef0','seloVinculo','indiceSha256','sha256',
      m.vinculos[1].revisao.seloVinculo,pinoVocabularioTagsProvaoV1.sha256,'resposta_provisoria','https:'])
      assert.ok(!out.includes(secreto),secreto);
    assert.equal(Object.hasOwn(original.resumo,'etiquetas'),false);
    assert.equal(Object.hasOwn(original.previsualizar(a.id).ficha,'etiquetas'),false);
    assert.equal(Object.hasOwn(original.buscar().facetas,'codigoAssunto'),false);
    m.vinculos[0].codigos.length=0;db.close();
    assert.deepEqual(x.buscar({filtros:{codigoAssunto:['mat.geometria-medidas','mat.algebra-funcoes']}}),s);
  }finally{if(db.isOpen)db.close();}
});

test('manifesto explícito inválido não vira omissão; rollback próprio, erro sanitizado e ausência preservada',()=>{
  const db=fixture();
  try{
    db.exec('PRAGMA query_only=ON');let chamadas=0;
    const arg={db,indicePublico,modo,versaoRecebimento};
    const getter=Object.defineProperty({...arg},'manifestoTags',{enumerable:true,get(){chamadas++;return fixtureTags()}});
    const hidden=Object.defineProperty({...arg},'manifestoTags',{value:fixtureTags()});
    const antigo=fixtureTags();antigo.schema='prepara.tags-provao-privadas/1';
    const alias=fixtureTags();alias.vinculos[1].revisao.registro='rev-2222222222222222';
    const modoErrado=fixtureTags('projecao_privada_declarada');
    const cruza=fixtureTags();cruza.vinculos[0].referencia.id=qid(math.id,42);
    const raw=fixtureTags();raw.vinculos[0].texto='SENTINELA';
    for(const a of [getter,hidden,{...arg,manifestoTags:undefined},{...arg,manifestoTags:null},
      {...arg,manifestoTags:antigo},{...arg,manifestoTags:alias},{...arg,manifestoTags:modoErrado},
      {...arg,manifestoTags:cruza},{...arg,manifestoTags:raw},{...arg,manifestoTags:fixtureTags(),tags:'SENTINELA'}]){
      assert.throws(()=>criarConsultaPrivadaProvaoSQLite(a),{name:'TypeError',message:invalida});
      assert.equal(db.isTransaction,false);
      assert.equal(db.prepare('PRAGMA query_only').get().query_only,1);
    }
    assert.equal(chamadas,0);
    db.exec('BEGIN DEFERRED');
    assert.throws(()=>abrirTags(db,fixtureTags()),{name:'TypeError',message:invalida});
    assert.equal(db.isTransaction,true);db.exec('ROLLBACK');
    const original=abrir(db);
    assert.equal(original.resumo.candidatasPrivadas,94);
    assert.equal(Object.hasOwn(original.resumo,'etiquetas'),false);
    assert.equal(db.prepare('SELECT count(*) n FROM questao WHERE publicado!=0 OR treino_ativo!=0 OR pontuavel!=0 OR folha_definitiva!=0').get().n,0);
  }finally{db.close();}
});

test('manifesto vazio e modo declarado sintético não inferem tags de assunto_sugerido nem revisão humana',()=>{
  const db=fixture();
  try{
    db.exec('PRAGMA query_only=ON');
    const vazio=fixtureTags();vazio.vinculos=[];
    const x=abrirTags(db,vazio);
    assert.equal(x.resumo.etiquetas.registrosManifesto,0);
    assert.equal(x.resumo.etiquetas.candidatasSemRegistro,94);
    assert.equal(x.previsualizar(qid(math.id,1)).ficha.etiquetas.estado,'sem_registro');
    assert.deepEqual(x.buscar().facetas.codigoAssunto,[]);
    assert.equal(x.buscar({termo:'SENTINELA TAG'}).total,0);
    const m=fixtureTags('projecao_privada_declarada');
    const y=abrirTags(db,m,'recebimento_privado_declarado');
    const f=y.previsualizar(qid(math.id,2)).ficha;
    assert.equal(f.modo,'recebimento_privado_declarado');
    assert.equal(f.etiquetas.modo,'projecao_privada_declarada');
    assert.equal(f.etiquetas.revisaoEditorialDeclarada,true);
    assert.equal(f.etiquetas.revisaoVerificada,false);
    assert.ok(gates.every(k=>f[k]===false));
    assert.equal(db.isTransaction,false);
  }finally{db.close();}
});
