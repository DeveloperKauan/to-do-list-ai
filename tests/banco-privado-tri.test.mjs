import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {lerTriDocumentalLocal,lerTriDocumentalD1} from '../servidor/banco-privado-tri.mjs';

// Apenas fixture sintética: números de item e parâmetros abaixo são inventados.
const ITEM='521dd47ec7b48c4166fbfbad8914c6c2109d56f730ddc814cfb9eafa0bc61665';
const DIC='23838168fed95289f697955d3c8ec0334a06ea5997919a48b95d0f54c708f919';
const REV='4012dfca65a683a353d725a36b647bda8f9d62e6';
const ID=(ano,dia,pos,idioma='comum')=>`enem-${ano}-regular-nacional-d${dia}-c${dia===1?1:7}-azul-q${String(pos).padStart(3,'0')}-${idioma}`;
const valid=ID(2023,1,1,'es');
function setup(){
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE questoes(id TEXT PRIMARY KEY,prova_id,edicao,ano_aplicacao,dia,variante,grupo,posicao,idioma,exame,tipo_representacao,publicado,treino,pontuavel,qa_liberacao,prompt);
    CREATE VIEW v_questoes AS SELECT * FROM questoes;
    CREATE TABLE tri_item_parametro_documental(questao_id TEXT PRIMARY KEY,co_item INTEGER UNIQUE,co_prova,co_posicao_inep,tp_lingua_inep,nu_param_a_original,nu_param_b_original,nu_param_c_original,fonte_item_sha256,fonte_dic_sha256,fonte_commit);
    CREATE TABLE tri_item_exclusao_documental(questao_id TEXT PRIMARY KEY,co_item INTEGER UNIQUE);
    CREATE TABLE respostas(questao_id,letra);
    CREATE TABLE fontes(questao_id,secret);`);
  const inserir=(ano,dia,pos,idioma,co_prova,raw,lingua,codigo,tipo='META_HOLD')=>{
    const id=ID(ano,dia,pos,idioma),prova=id.slice(0,id.lastIndexOf('-q'));
    db.prepare('INSERT INTO questoes VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,prova,ano,ano,dia,`C${dia===1?1:7}-Azul`,'regular nacional',pos,idioma,'ENEM',tipo,0,0,0,0,'SENTINELA_PRIVADA');
    db.prepare('INSERT INTO tri_item_parametro_documental VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,codigo,co_prova,raw,lingua,'1.2500','-0.125','0.075',ITEM,DIC,REV);
    db.prepare('INSERT INTO respostas VALUES(?,?)').run(id,'D');
    return id;
  };
  inserir(2023,1,1,'es',1201,6,1,9900001);
  inserir(2023,1,1,'en',1201,1,0,9900002);
  inserir(2023,2,136,'comum',1211,1,null,9900003);
  inserir(2019,2,91,'comum',503,91,null,9900004);
  inserir(2022,1,46,'comum',1055,46,null,9900005);
  inserir(2023,1,7,'comum',1201,12,null,9900006,'FATUAL_HOLD');
  inserir(2023,2,92,'comum',1221,2,null,9900007,'CONDICIONAL_HOLD');
  inserir(2023,2,137,'comum',1211,2,null,9900008,'ANULADA_HOLD');
  return db;
}
const shim=db=>({prepare(sql){
  // Rejeita leitura de conteúdo/chave/mídia e qualquer escrita.
  assert.match(sql,/^SELECT /);
  assert.doesNotMatch(sql,/\b(prompt|respostas|fontes|imagens|solucao|letra|BLOB)\b|SELECT\s+\*/i);
  let args=[];
  return {bind(...x){args=x;return this;},async all(){return {success:true,results:db.prepare(sql).all(...args)}}};
}});
async function par(db,id){
  const local=lerTriDocumentalLocal(db,id),d1=await lerTriDocumentalD1(shim(db),id);
  assert.deepEqual(d1,local);
  return local;
}
test('A/B/C exatos, variantes e idiomas, fonte e DTO limitado',async()=>{
  const db=setup();try{
    for(const [id,area] of [[valid,'LC'],[ID(2023,1,1,'en'),'LC'],[ID(2023,2,136),'MT'],[ID(2019,2,91),'CN'],[ID(2022,1,46),'CH']]){
      const r=await par(db,id);
      assert.equal(r.area,area);
      assert.equal(r.id,id);
      assert.deepEqual(r.parametros_publicados,{a:'1.2500',b:'-0.125',c:'0.075'});
      assert.equal(r.escopo,'OCORRENCIA_OFICIAL_NOMINAL');
      assert.deepEqual(Object.keys(r).sort(),['id','escopo','edicao','area','dia','variante','posicao','idioma','parametros_publicados','fonte','uso'].sort());
      assert.equal(r.fonte.instituicao,'INEP');
      assert.doesNotMatch(JSON.stringify(r),/SENTINELA_PRIVADA|letra|pontuacao|score|percentil|sha256/);
    }
  }finally{db.close();}
});
test('sem fallback para modelo autoral/condicional/anulada, variante, idioma ou ID não atendido',async()=>{
  const db=setup();try{
    for(const id of [ID(2023,1,7),ID(2023,2,92),ID(2023,2,137),ID(2023,1,1),ID(2021,2,136),valid.replace('c1','c2'),valid+'x',"x' OR 1=1 --"]){
      assert.equal(await par(db,id),null);
    }
    await assert.rejects(lerTriDocumentalD1(shim(db),''),{status:400});
    assert.throws(()=>lerTriDocumentalLocal(db,'\u0000'),{status:400});
  }finally{db.close();}
});
test('divergência de identidade, proveniência, exclusão e gates: não há parâmetros',async()=>{
  for(const [sql,args] of [
    ['UPDATE questoes SET variante=? WHERE id=?',['C7-Azul',valid]],
    ['UPDATE questoes SET grupo=? WHERE id=?',['reaplicação',valid]],
    ['UPDATE questoes SET treino=1 WHERE id=?',[valid]],
    ['UPDATE questoes SET publicado=NULL WHERE id=?',[valid]],
    ['UPDATE tri_item_parametro_documental SET tp_lingua_inep=0 WHERE questao_id=?',[valid]],
    ['UPDATE tri_item_parametro_documental SET co_prova=1065 WHERE questao_id=?',[valid]],
    ['UPDATE tri_item_parametro_documental SET fonte_commit=? WHERE questao_id=?',['errado',valid]],
    ['UPDATE tri_item_parametro_documental SET nu_param_a_original=? WHERE questao_id=?',['0',valid]],
    ['UPDATE tri_item_parametro_documental SET nu_param_b_original=? WHERE questao_id=?',['NaN',valid]],
    ['UPDATE tri_item_parametro_documental SET nu_param_c_original=? WHERE questao_id=?',['1.0',valid]],
    ['INSERT INTO tri_item_exclusao_documental VALUES(?,?)',[valid,9900001]],
    ['INSERT INTO tri_item_exclusao_documental VALUES(?,?)',['outro',9900001]]
  ]){
    const db=setup();try{
      db.prepare(sql).run(...args);
      assert.equal(await par(db,valid),null,sql);
    }finally{db.close();}
  }
});
test('geração anterior sem sidecars: null; importação parcial/view: erro explícito',async()=>{
  const db=setup();try{
    db.exec('DROP TABLE tri_item_exclusao_documental');
    assert.throws(()=>lerTriDocumentalLocal(db,valid),{status:409});
    await assert.rejects(lerTriDocumentalD1(shim(db),valid),{status:409});
    db.exec('CREATE VIEW tri_item_exclusao_documental AS SELECT 1');
    await assert.rejects(lerTriDocumentalD1(shim(db),valid),{status:409});
    db.exec('DROP VIEW tri_item_exclusao_documental;DROP TABLE tri_item_parametro_documental');
    assert.equal(await par(db,valid),null);
  }finally{db.close();}
});
