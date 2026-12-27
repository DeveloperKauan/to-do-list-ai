import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { criarConsultaBancoPrivado, criarHandlerBancoPrivado } from '../servidor/banco-privado-local.mjs';
import { fixture } from './banco-privado-imagens-fixture.mjs';

const A='RESPOSTA_MODELO_AUTORAL_GO',P='GABARITO_PUBLICADO_FINALIDADE_NAO_CONFIRMADA';
const fonte='a'.repeat(64), outrafonte='b'.repeat(64);
const validA='MODELO_AUTORAL_NAO_OFICIAL';
const validP='DEFINITIVIDADE_NAO_CONFIRMADA';
const call=(c,params)=>c(new URLSearchParams(params));
const detail=(c,id)=>call(c,{acao:'detalhe',id});
const solution=(c,id,alinea)=>call(c,{acao:'resolucao',id,...(alinea?{alinea}:{})});
function banco(){
 const d=fixture();
 d.exec("CREATE TABLE fontes(questao_id TEXT NOT NULL,snapshot_sha256 TEXT NOT NULL,slot TEXT,registro_id TEXT,papel TEXT,autoridade_json TEXT,referencia_json TEXT);"+
 "CREATE TABLE respostas(questao_id TEXT NOT NULL,tipo TEXT NOT NULL,letra TEXT NOT NULL,representacao TEXT NOT NULL,fonte_sha256 TEXT NOT NULL,opcoes_sha256 TEXT,autoridade_json TEXT NOT NULL,publicado INTEGER,treino INTEGER,pontuavel INTEGER,PRIMARY KEY(questao_id,tipo)) STRICT;");
 const put=d.prepare("INSERT INTO questoes VALUES(?,'p',?,NULL,'Matemática','Teste',NULL,'HOLD',?,'PROMPT SINTÉTICO',NULL,NULL,NULL,?,NULL,0,0,0,0)");
 put.run('q5',5,'CONDICIONAL_HOLD','Condição');
 put.run('q6',6,'TEXTO_PRIVADO_HOLD_DECLARADO','Resolução textual');
 put.run('q7',7,'FATUAL_HOLD','Explicação sem resposta');
 put.run('q8',8,'FATUAL_HOLD',null);
 put.run('q9',9,'FATUAL_HOLD','Explicação nova');
 put.run('q10',10,'FATUAL_HOLD','Explicação');
 put.run('q11',11,'TEXTO_PRIVADO_HOLD_DECLARADO','Explicação');
 put.run('q12',12,'FATUAL_HOLD','Explicação');
 put.run('q13',13,'PEDAGOGIA_HOLD_SEM_ENUNCIADO',null);
 put.run('q14',14,'FATUAL_HOLD',null);
 put.run('q15',15,'ANULADA_HOLD',null);
 put.run('q16',16,'PEDAGOGIA_HOLD_SEM_ENUNCIADO',null);
 put.run('q17',17,'PEDAGOGIA_HOLD_SEM_ENUNCIADO',null);
 const adicionarOpcoes=d.prepare('INSERT INTO alternativas VALUES(?,?,?)');
 // Os caracteres não ASCII e a pontuação entram INALTERADOS no digest,
 // mesmo se o leitor sanitizar referências para a renderização.
 for(const id of ['q1','q5','q6','q7','q8','q9','q10','q11','q12','q14']){
  adicionarOpcoes.run(id,'B','área de 4π cm²\nopção fictícia');
  adicionarOpcoes.run(id,'A','3/2 — https://exemplo.invalid/valor');
 }
 function optDigest(id){
  const opts=d.prepare('SELECT rotulo,texto FROM alternativas WHERE questao_id=? ORDER BY rotulo').all(id).map(o=>({rotulo:o.rotulo,texto:o.texto}));
  return createHash('sha256').update(JSON.stringify(opts),'utf8').digest('hex');
 }
 const resp=d.prepare("INSERT INTO respostas VALUES(?,?,?,?,?,?,'AUTORIDADE_PRIVADA_SENTINELA',?,?,?)");
 const src=d.prepare("INSERT INTO fontes VALUES(?,?,'slot','ref','autoria','SENTINELA_FONTE','https://private.invalid/x')");
 for(const id of ['q1','q5','q7','q8','q9','q10','q12','q14'])src.run(id,fonte);
 resp.run('q1',A,'B','FATUAL_HOLD',fonte,optDigest('q1'),0,0,0);
 resp.run('q1',P,'A','PEDAGOGIA_HOLD_SEM_ENUNCIADO',outrafonte,null,0,0,0); // histórica, não cabe no modelo atual
 resp.run('q2',P,'D','PEDAGOGIA_HOLD_SEM_ENUNCIADO',outrafonte,null,0,0,0); // sem opções de origem
 resp.run('q3',P,'B','META_HOLD',outrafonte,null,0,0,0);
 resp.run('q4',P,'C','VISUAL_HOLD',outrafonte,null,0,0,0);
 resp.run('q5',A,'B','CONDICIONAL_HOLD',fonte,optDigest('q5'),0,0,0);
 resp.run('q6',P,'A','TEXTO_PRIVADO_HOLD_DECLARADO',outrafonte,null,0,0,0);
 resp.run('q7',A,'B','FATUAL_HOLD',fonte,'0'.repeat(64),0,0,0); // hash de opções incorreto
 resp.run('q8',A,'A','FATUAL_HOLD',fonte,optDigest('q8'),0,0,0); // só resposta, sem solução textual/visual
 resp.run('q9',P,'B','PEDAGOGIA_HOLD_SEM_ENUNCIADO',outrafonte,null,0,0,0); // representação antiga
 resp.run('q10',A,'B','FATUAL_HOLD',fonte,optDigest('q10'),0,0,1); // gate não zero
 resp.run('q11',P,'C','TEXTO_PRIVADO_HOLD_DECLARADO',outrafonte,null,0,0,0); // letra não existe na lista
 resp.run('q12',A,'B','FATUAL_HOLD',outrafonte,optDigest('q12'),0,0,0); // fonte não está vinculada ao pai
 resp.run('q13',P,'E','PEDAGOGIA_HOLD_SEM_ENUNCIADO',outrafonte,null,0,0,0); // só letra documental
 resp.run('q14',A,'B','FATUAL_HOLD',fonte,optDigest('q14'),0,0,0);
 d.prepare("UPDATE alternativas SET texto='Alteração da opção original' WHERE questao_id='q14' AND rotulo='B'").run(); // alteração posterior
 resp.run('q15',P,'A','ANULADA_HOLD',outrafonte,null,0,0,0);
 resp.run('q16',P,'C','PEDAGOGIA_HOLD_SEM_ENUNCIADO',outrafonte,null,0,0,0);
 resp.run('q17',P,'B','PEDAGOGIA_HOLD_SEM_ENUNCIADO',outrafonte,null,0,0,0);
 d.prepare('UPDATE respostas SET autoridade_json=? WHERE questao_id=?').run(JSON.stringify({validade:'PRELIMINAR_NAO_DEFINITIVA',segredo:'AUTORIDADE_PRIVADA_SENTINELA'}),'q16');
 d.prepare('UPDATE respostas SET autoridade_json=? WHERE questao_id=?').run(JSON.stringify({validade:'DEFINITIVO_INVENTADO',caminho:'/workspace/privado'}),'q17');
 return d;
}

test('modelo autoral e letra publicada aparecem exclusivamente pela resolução, sem autoridade interna nem impacto de imagens',()=>{
 const d=banco();try{
  const c=criarConsultaBancoPrivado(d);
  assert.doesNotMatch(JSON.stringify(call(c,{acao:'listar'})),/"resposta"|"letra"|AUTORIDADE_PRIVADA|fonte_sha256|opcoes_sha256/);
  const q=detail(c,'q1');assert.equal(q.resolucao_disponivel,true);assert.equal(q.imagens.length,2);
  assert.doesNotMatch(JSON.stringify(q),/"resposta"|"letra"|AUTORIDADE_PRIVADA|fonte_sha256|opcoes_sha256/);
  const s=solution(c,'q1');assert.deepEqual(s.resposta,{tipo:A,letra:'B',validade:validA});
  assert.deepEqual(s.imagens.map(x=>x.id),['i-sol-pai']);
  assert.equal(solution(c,'q1','q1-a').resposta,null);assert.equal(solution(c,'q1','q1-b').resposta,null);
  assert.deepEqual(solution(c,'q2').resposta,{tipo:P,letra:'D',validade:validP});
  assert.deepEqual(solution(c,'q6').resposta,{tipo:P,letra:'A',validade:validP});
  assert.equal(detail(c,'q8').resolucao_disponivel,true);assert.equal(solution(c,'q8').solucao,null);
  assert.deepEqual(solution(c,'q8').resposta,{tipo:A,letra:'A',validade:validA});
  assert.equal(detail(c,'q13').resolucao_disponivel,true);
  assert.deepEqual(solution(c,'q13').resposta,{tipo:P,letra:'E',validade:validP});
  const preliminar=solution(c,'q16');assert.deepEqual(preliminar.resposta,{tipo:P,letra:'C',validade:'PRELIMINAR_NAO_DEFINITIVA'});
  assert.doesNotMatch(JSON.stringify(preliminar),/AUTORIDADE_PRIVADA_SENTINELA/);
  const outra=solution(c,'q17');assert.deepEqual(outra.resposta,{tipo:P,letra:'B',validade:validP});
  assert.doesNotMatch(JSON.stringify(outra),/DEFINITIVO_INVENTADO|workspace/);
  for(const id of ['q5','q7','q9','q10','q11','q12'])assert.equal(solution(c,id).resposta,null,id);
  assert.equal(detail(c,'q14').resolucao_disponivel,false);
  assert.throws(()=>solution(c,'q14'),e=>e.status===404);
  for(const id of ['q3','q4','q15']){assert.equal(detail(c,id).resolucao_disponivel,false);assert.throws(()=>solution(c,id),e=>e.status===404);}
  assert.doesNotMatch(JSON.stringify(s),/AUTORIDADE_PRIVADA_SENTINELA|SENTINELA_FONTE|private\.invalid|fonte_sha256|opcoes_sha256|['"]pontuavel['"]|['"]score['"]/);
  assert.throws(()=>d.exec('DELETE FROM respostas'),/readonly/i);
 }finally{d.close();}
});

test('HTTP exige consulta local e o gesto resolução; nenhuma ação independente para buscar a letra',()=>{
 const d=banco();try{
  const c=criarConsultaBancoPrivado(d),host='127.0.0.1:40000',h=criarHandlerBancoPrivado({consulta:c,arquivos:new Map(),host});
  function request(o,opt={}){
   let status,body;const headers={host,'x-prepara-consulta':'1',...opt.headers};
   h({method:opt.method??'GET',url:'/api/banco-privado?'+new URLSearchParams(o),headers,headersDistinct:{host:[headers.host],...(headers.origin?{origin:[headers.origin]}:{})}},{setHeader(){},writeHead(n){status=n;},end(v){body=v;}});
   return {status,body};
  }
  const r=request({acao:'resolucao',id:'q8'});assert.equal(r.status,200);assert.deepEqual(JSON.parse(r.body).resposta,{tipo:A,letra:'A',validade:validA});
  assert.equal(request({acao:'resposta',id:'q8'}).status,400);assert.equal(request({acao:'resolucao',id:'q8',fonte:'qualquer'}).status,400);
  assert.equal(request({acao:'resolucao',id:'q8'},{headers:{'x-prepara-consulta':'0'}}).status,403);
  assert.equal(request({acao:'resolucao',id:'q8'},{headers:{origin:'https://evil.invalid'}}).status,400);
  assert.equal(request({acao:'resolucao',id:'q8'},{method:'POST'}).status,405);
  assert.doesNotMatch(request({acao:'detalhe',id:'q8'}).body,/"resposta"|"letra"/);
 }finally{d.close();}
});

test('legado sem respostas mantém resolução e entrega resposta nula quando revelada',()=>{
 const d=fixture();try{
  const c=criarConsultaBancoPrivado(d);assert.equal(detail(c,'q1').resolucao_disponivel,true);assert.equal(solution(c,'q1').resposta,null);
 }finally{d.close();}
});
