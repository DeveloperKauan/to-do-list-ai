import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {consultarRedacoesDocumentais} from '../pesquisa/consulta-redacao-documental.mjs';

const fonte=JSON.stringify({url:'https://www.gov.br/exemplo',privado:'NAO_RETORNAR'});
const sha='a'.repeat(64);
const estado=(tipo)=>({
  titulo:'TEMA_OFICIAL_VERIFICADO_SEM_COLETANEA',
  resumo:'TEMA_RESUMIDO_FONTE_OFICIAL_SEM_COLETANEA',
  referencia:'REFERENCIA_CADERNO_CUSTODIADA_SEM_TEMA_RECUPERADO'
})[tipo];
function fixture(){
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE propostas_redacao(id TEXT,exame TEXT,edicao INT,ano_aplicacao INT,
    serie INT,fase INT,dia INT,aplicacao TEXT,caderno_id TEXT,proposta INT,data_aplicacao TEXT,
    data_prevista_no_edital TEXT,titulo_exato TEXT,tema_resumo TEXT,formato TEXT,estado TEXT,
    fonte_json TEXT,catalogo_sha256 TEXT,correcao_habilitada INT,pontuacao_habilitada INT,
    treino_habilitado INT,publicado INT,redacao_enviada TEXT,nota INT);
    CREATE TABLE criterios_redacao_consulta(exame TEXT,edicao_referencia INT,fonte TEXT,
    formato TEXT,dimensoes_resumidas_json TEXT,limite TEXT,catalogo_sha256 TEXT,
    correcao_habilitada INT,pontuacao_habilitada INT,publicado INT,aluno TEXT);`);
  const s=db.prepare(`INSERT INTO propostas_redacao VALUES(
    ?,?,?,?,NULL,NULL,1,'fixture',?,1,NULL,NULL,?,?,?,?,?,?,0,0,0,0,'TEXTO_PRIVADO',100)`);
  s.run('en-titulo','ENEM',2026,2026,null,'Tema sintético',null,'dissertativo-argumentativo',estado('titulo'),fonte,sha);
  s.run('uc-resumo','UNICAMP',2026,2025,null,null,'Resumo sintético','carta',estado('resumo'),fonte,sha);
  s.run('pv-ref','PROVAO_PAULISTA',2026,2026,'pv-caderno',null,null,null,estado('referencia'),fonte,sha);
  s.run('en-antigo','ENEM',2025,2025,null,'Tema anterior sintético',null,'dissertativo-argumentativo',estado('titulo'),fonte,sha);
  db.prepare(`INSERT INTO criterios_redacao_consulta VALUES(
    'ENEM',2026,'https://www.gov.br/cartilha','Dissertação',
    '["a","b","c","d","e"]','Informativo',?,0,0,0,'ALUNO_PRIVADO')`).run(sha);
  return db;
}
const d1=(db)=>({prepare(sql){
  const all=async(...p)=>({success:true,results:db.prepare(sql).all(...p)});
  return {all:()=>all(),bind:(...p)=>({all:()=>all(...p)})};
}}); // Shim de interface, não teste de serviço D1 hospedado.

test('três estados, fonte projetada e nenhuma redação ou nota',async()=>{
  const db=fixture();try{
    db.exec('PRAGMA query_only=ON');
    const r=await consultarRedacoesDocumentais(db);
    assert.equal(r.propostas.length,4);assert.equal(r.criteriosInformativos.length,1);
    const by=Object.fromEntries(r.propostas.map(p=>[p.id,p]));
    assert.equal(by['en-titulo'].tipoTema,'titulo_oficial');
    assert.equal(by['uc-resumo'].tipoTema,'resumo');
    assert.equal(by['pv-ref'].tema,'Tema não confirmado');
    assert.equal(by['pv-ref'].cadernoId,'pv-caderno');
    assert.deepEqual(by['en-titulo'].fonte,{url:'https://www.gov.br/exemplo'});
    assert.equal(r.criteriosInformativos[0].somenteInformativo,true);
    const txt=JSON.stringify(r);
    assert.doesNotMatch(txt,/redacao_enviada|TEXTO_PRIVADO|ALUNO_PRIVADO|NAO_RETORNAR|"nota":|fonte_json|catalogo_sha256/);
    assert.equal(db.prepare('PRAGMA query_only').get().query_only,1);
  }finally{db.close();}
});
test('filtros exatos, desconhecido e critérios só na edição própria',async()=>{
  const db=fixture();try{
    assert.deepEqual((await consultarRedacoesDocumentais(db,{exame:'UNICAMP',edicao:2026,formato:'carta'})).propostas.map(x=>x.id),['uc-resumo']);
    assert.deepEqual((await consultarRedacoesDocumentais(db,{formato:null})).propostas.map(x=>x.id),['pv-ref']);
    assert.equal((await consultarRedacoesDocumentais(db,{exame:'ENEM',edicao:2025})).criteriosInformativos.length,0);
    assert.equal((await consultarRedacoesDocumentais(db,{exame:'ENEM',edicao:2026})).criteriosInformativos.length,1);
    assert.equal((await consultarRedacoesDocumentais(db,{formato:"carta' OR 1=1 --"})).propostas.length,0);
    await assert.rejects(consultarRedacoesDocumentais(db,{edicao:'2026'}));
    await assert.rejects(consultarRedacoesDocumentais(db,{texto:'aluno'}));
    let tocou=0;const falso={get exame(){tocou++;return 'ENEM';}};
    await assert.rejects(consultarRedacoesDocumentais(db,falso));assert.equal(tocou,0);
  }finally{db.close();}
});
test('mesma projeção por adapter D1 assíncrono de fixture',async()=>{
  const db=fixture();try{
    assert.deepEqual(await consultarRedacoesDocumentais(d1(db)),await consultarRedacoesDocumentais(db));
    assert.deepEqual(await consultarRedacoesDocumentais(d1(db),{exame:'ENEM',edicao:2026}),await consultarRedacoesDocumentais(db,{exame:'ENEM',edicao:2026}));
  }finally{db.close();}
});
test('recusa gate aberto, forma ambígua e URL privada; erro genérico',async()=>{
  const db=fixture();try{
    db.exec("UPDATE propostas_redacao SET publicado=1 WHERE id='en-titulo'");
    await assert.rejects(consultarRedacoesDocumentais(db),/indisponível/);
    db.exec("UPDATE propostas_redacao SET publicado=0,tema_resumo='inválido' WHERE id='en-titulo'");
    await assert.rejects(consultarRedacoesDocumentais(db),/indisponível/);
    db.exec("UPDATE propostas_redacao SET tema_resumo=NULL WHERE id='en-titulo'");
    db.prepare("UPDATE propostas_redacao SET fonte_json=? WHERE id='en-titulo'").run(JSON.stringify({url:'https://www.gov.br@privado.example/segredo'}));
    await assert.rejects(consultarRedacoesDocumentais(db),e=>e.message==='Consulta de redação documental indisponível.');
  }finally{db.close();}
});
