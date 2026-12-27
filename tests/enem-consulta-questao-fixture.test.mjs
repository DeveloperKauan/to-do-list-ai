import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {criarConsultaEnemV9Fixture} from '../motor/enem-consulta-questao-fixture.mjs';
const modo='somente-fixture-consulta-enem-v9';
const F='fixture-';
const ID=Object.freeze({en:F+'q001-en',es:F+'q001-es',texto:F+'q006-comum',recorte:F+'q007-comum',
  figura:F+'q008-comum',reserva:F+'q009-comum',excl:F+'q010-comum',qa0:F+'q011-comum',
  fonte:F+'q012-comum',malformada:F+'q013-comum',referencia:F+'q014-comum',semContexto:F+'q015-comum',ctxInvalido:F+'q016-comum',d2:F+'q091-comum'});
const shared=F+'ctx-compartilhado',solo=F+'ctx-individual',ctxBad=F+'ctx-caderno-divergente',fig=F+'asset-figura',crop=F+'asset-recorte';
const sentinel='RAW-BLOB-SENTINELA-NAO-PROJETAR',keySentinel='NAO-PROJETAR-PATH-PRIVADO';
function banco(t,{marca=true,foraFixture=false,anomalia=null}={}){
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  db.exec(`PRAGMA foreign_keys=ON;
  CREATE TABLE caderno(id TEXT PRIMARY KEY,edicao INTEGER NOT NULL,ano_aplicacao INTEGER NOT NULL,dia INTEGER NOT NULL CHECK(dia IN(1,2)),
    caderno INTEGER NOT NULL,cor TEXT NOT NULL CHECK(cor='Azul'),aplicacao TEXT NOT NULL CHECK(aplicacao='regular'),
    nominal INTEGER NOT NULL,catalogadas INTEGER NOT NULL,excluidas INTEGER NOT NULL,CHECK(nominal=catalogadas+excluidas),UNIQUE(edicao,dia));
  CREATE TABLE fonte(id TEXT PRIMARY KEY,caderno_id TEXT NOT NULL REFERENCES caderno(id),papel TEXT NOT NULL CHECK(papel IN('prova','gabarito')),
    arquivo TEXT NOT NULL,sha256 TEXT NOT NULL CHECK(length(sha256)=64),sha256_primario_esperado TEXT NOT NULL CHECK(length(sha256_primario_esperado)=64),
    bytes INTEGER NOT NULL,paginas INTEGER NOT NULL,byte_exato INTEGER NOT NULL CHECK(byte_exato IN(0,1)),origem TEXT NOT NULL,url_primaria TEXT NOT NULL,
    CHECK(byte_exato=(sha256=sha256_primario_esperado)),UNIQUE(caderno_id,papel));
  CREATE TABLE nominal(id TEXT PRIMARY KEY,caderno_id TEXT NOT NULL REFERENCES caderno(id),posicao INTEGER NOT NULL,
    idioma TEXT NOT NULL CHECK(idioma IN('en','es','comum')),pagina_pdf INTEGER,disciplina TEXT,assunto TEXT,habilidade_catalogo TEXT,
    estado TEXT NOT NULL CHECK(estado IN('consultavel','exclusao_catalogo')),UNIQUE(caderno_id,posicao,idioma),CHECK((estado='consultavel')=(pagina_pdf IS NOT NULL)));
  CREATE TABLE questao(nominal_id TEXT PRIMARY KEY REFERENCES nominal(id),prova_fonte TEXT NOT NULL REFERENCES fonte(id),
    folha_fonte TEXT NOT NULL REFERENCES fonte(id),tipo TEXT NOT NULL CHECK(tipo IN('texto_completo','texto_e_figura','recorte_integral')),
    enunciado TEXT,alternativas_json TEXT,como_comecar TEXT NOT NULL,dicas_json TEXT NOT NULL,resolucao TEXT NOT NULL,erro_comum TEXT NOT NULL,
    assunto_sugerido TEXT NOT NULL,gabarito_concordante TEXT NOT NULL CHECK(gabarito_concordante IN('A','B','C','D','E')),
    qa_independente INTEGER NOT NULL CHECK(qa_independente IN(0,1)),qa_humana INTEGER NOT NULL DEFAULT 0 CHECK(qa_humana=0),
    folha_definitiva INTEGER NOT NULL DEFAULT 0 CHECK(folha_definitiva=0),treino_ativo INTEGER NOT NULL DEFAULT 0 CHECK(treino_ativo=0),
    pontuavel INTEGER NOT NULL DEFAULT 0 CHECK(pontuavel=0),publicado INTEGER NOT NULL DEFAULT 0 CHECK(publicado=0),
    CHECK((enunciado IS NULL)=(alternativas_json IS NULL)));
  CREATE TABLE imagem(nominal_id TEXT NOT NULL REFERENCES questao(nominal_id),asset_id TEXT NOT NULL,tipo TEXT NOT NULL
    CHECK(tipo IN('figura','recorte_integral')),pagina_pdf INTEGER NOT NULL,bbox_json TEXT NOT NULL,sha256 TEXT NOT NULL CHECK(length(sha256)=64),
    alt TEXT,conteudo BLOB NOT NULL,PRIMARY KEY(nominal_id,asset_id));
  CREATE TABLE contexto(id TEXT PRIMARY KEY,fonte_id TEXT NOT NULL REFERENCES fonte(id),pagina_pdf INTEGER NOT NULL,bbox_json TEXT NOT NULL,
    sha256 TEXT NOT NULL UNIQUE CHECK(length(sha256)=64),credito TEXT NOT NULL,conteudo BLOB NOT NULL);
  CREATE TABLE contexto_questao(contexto_id TEXT NOT NULL REFERENCES contexto(id),nominal_id TEXT NOT NULL REFERENCES questao(nominal_id),
    PRIMARY KEY(contexto_id,nominal_id));
  CREATE TABLE reserva(nominal_id TEXT PRIMARY KEY REFERENCES nominal(id),motivo TEXT NOT NULL);
  CREATE TABLE metadado(chave TEXT PRIMARY KEY,valor TEXT NOT NULL);`);
  const insert=(tabela,vals)=>db.prepare('INSERT INTO '+tabela+' VALUES('+vals.map(()=>'?').join(',')+')').run(...vals);
  if(marca)insert('metadado',['modo_consulta_fixture',modo]);
  insert('caderno',[F+'d1',2025,2025,1,1,'Azul','regular',13,12,1]);
  insert('caderno',[F+'d2',2025,2025,2,7,'Azul','regular',1,1,0]);
  for(const d of ['d1','d2'])for(const papel of ['prova','gabarito'])insert('fonte',
    [F+d+'-'+papel,F+d,papel,keySentinel,'a'.repeat(64),'a'.repeat(64),100,30,1,'fixture',keySentinel]);
  const n=(id,pos,idioma='comum',disciplina='Matemática',assunto='Proporção',habilidade='H-fixture',estado='consultavel',d='d1')=>
    insert('nominal',[id,F+d,pos,idioma,estado==='consultavel'?3:null,disciplina,assunto,habilidade,estado]);
  n(ID.en,1,'en','Linguagens','Leitura','H-leitura');n(ID.es,1,'es','Linguagens','Leitura','H-leitura');
  n(ID.texto,6);n(ID.recorte,7);n(ID.figura,8,'comum','Natureza','Gráfico','H-grafico');
  n(ID.reserva,9);n(ID.excl,10,'comum','Matemática',null,null,'exclusao_catalogo');
  n(ID.qa0,11);n(ID.fonte,12);n(ID.malformada,13);n(ID.referencia,14);n(ID.semContexto,15);n(ID.ctxInvalido,16);
  n(ID.d2,91,'comum','Matemática','Proporção','H-fixture','consultavel','d2');
  if(foraFixture)n('externo-nao-fixture',17);
  const ops='ABCDE'.split('').map((id,i)=>({id,texto:'Opção inventada '+(i+1)}));
  const q=(id,tipo='texto_completo',qa=1,prova='d1',alt=ops,ass='Razão')=>insert('questao',[
    id,F+prova+'-prova',F+prova+'-gabarito',tipo,
    tipo==='recorte_integral'?null:'Enunciado inteiramente sintético '+id,
    tipo==='recorte_integral'?null:JSON.stringify(alt),
    'Comece pelo dado conhecido.','["Dica sintética inicial.","Dica sintética posterior."]',
    'Resolução sintética, somente quando solicitada.','Erro comum sintético.',ass,'D',qa,0,0,0,0,0]);
  q(ID.en,'texto_completo',1,'d1',ops,'Leitura');q(ID.es,'texto_completo',1,'d1',ops,'Leitura');
  q(ID.texto);q(ID.recorte,'recorte_integral');q(ID.figura,'texto_e_figura',1,'d1',ops,'Interpretação');
  q(ID.qa0,'texto_completo',0);q(ID.fonte,'texto_completo',1,'d2');
  q(ID.malformada,'texto_completo',1,'d1',ops.slice(0,4));q(ID.semContexto);q(ID.ctxInvalido);q(ID.d2,'texto_completo',1,'d2');
  insert('reserva',[ID.reserva,'motivo privado sintético']);
  insert('contexto',[shared,F+'d1-prova',3,'[]','b'.repeat(64),'Crédito inteiramente sintético',Buffer.from(sentinel)]);
  insert('contexto',[solo,F+'d1-prova',4,'[]','c'.repeat(64),'Crédito individual sintético',Buffer.from(sentinel)]);
  for(const id of [ID.texto,ID.recorte,ID.semContexto])insert('contexto_questao',[shared,id]);
  insert('contexto_questao',[solo,ID.figura]);
  insert('contexto',[ctxBad,F+'d2-prova',3,'[]','f'.repeat(64),'Crédito divergente sintético',Buffer.from(sentinel)]);
  insert('contexto_questao',[ctxBad,ID.ctxInvalido]);
  insert('imagem',[ID.figura,fig,'figura',3,'[]','d'.repeat(64),'Gráfico de duas barras sintéticas',Buffer.from(sentinel)]);
  insert('imagem',[ID.recorte,crop,'recorte_integral',3,'[]','e'.repeat(64),null,Buffer.from(sentinel)]);
  // ID de asset pode repetir em outro nominal: vínculo é composto, não global.
  insert('imagem',[ID.semContexto,fig,'recorte_integral',3,'[]','f'.repeat(64),null,Buffer.from(sentinel)]);
  // Apenas no banco sintético, antes de query_only: contraprovas que o
  // schema SQL aceita mas a identidade editorial ENEM deve recusar.
  if(anomalia==='caderno_d1_7')db.prepare('UPDATE caderno SET caderno=7 WHERE id=?').run(F+'d1');
  if(anomalia==='idioma_q6_en')db.prepare('UPDATE nominal SET idioma=? WHERE id=?').run('en',ID.texto);
  if(anomalia==='posicao_d1_91')db.prepare('UPDATE nominal SET posicao=91 WHERE id=?').run(ID.texto);
  if(anomalia==='idioma_d2_es')db.prepare('UPDATE nominal SET idioma=? WHERE id=?').run('es',ID.d2);
  if(anomalia==='ano_2025_2026')db.exec('UPDATE caderno SET ano_aplicacao=2026');
  if(anomalia==='ano_2020_correto')db.exec('UPDATE caderno SET edicao=2020,ano_aplicacao=2021');
  if(anomalia==='ano_2020_incorreto')db.exec('UPDATE caderno SET edicao=2020,ano_aplicacao=2020');
  if(anomalia==='duplicada'||anomalia==='equivalente_nfc'){
    const repetidas=structuredClone(ops);
    repetidas[4].texto=anomalia==='duplicada'?ops[0].texto:ops[0].texto.normalize('NFD');
    db.prepare('UPDATE questao SET alternativas_json=? WHERE nominal_id=?').run(JSON.stringify(repetidas),ID.figura);
  }
  db.exec('PRAGMA query_only=ON');
  return db;
}
function montar(t,opts={}){
  const db=banco(t,opts),sql=[];
  const grants=new Map();
  const g=(id,{direitos=true,revisao=true,acessibilidade=true,visual=false,apoio=true,contextos=[],midias=[]}={})=>
    ({nominalId:id,direitosFixture:direitos,revisaoFixture:revisao,acessibilidadeFixture:acessibilidade,
      visualFixture:visual,apoioFixture:apoio,contextos,midias});
  grants.set(ID.en,g(ID.en));grants.set(ID.es,g(ID.es,{direitos:false}));
  grants.set(ID.texto,g(ID.texto,{contextos:[shared]}));
  grants.set(ID.recorte,g(ID.recorte,{acessibilidade:false,visual:true,contextos:[shared],midias:[crop]}));
  grants.set(ID.figura,g(ID.figura,{apoio:false,contextos:[solo],midias:[fig]}));
  grants.set(ID.semContexto,g(ID.semContexto));grants.set(ID.ctxInvalido,g(ID.ctxInvalido,{contextos:[ctxBad]})); // falta vínculo explícito ao contexto
  for(const id of [ID.reserva,ID.excl,ID.qa0,ID.fonte,ID.malformada,ID.referencia,ID.d2])grants.set(id,g(id));
  const ativos={contextos:[{id:shared,texto:'Contexto compartilhado inventado.'},{id:solo,texto:'Contexto individual inventado.'},{id:ctxBad,texto:'Contexto de outro caderno inventado.'}],
    midias:[{nominalId:ID.figura,id:fig,representacao:{tipo:'grafico_barras_fixture',titulo:'Gráfico inventado',
      series:[{rotulo:'Grupo um',valor:2},{rotulo:'Grupo dois',valor:4}]}},
      {nominalId:ID.recorte,id:crop,representacao:{tipo:'recorte_visual_fixture',titulo:'Recorte inventado',
        linhas:['Apenas uma placa de teste.','Não é uma questão transcrita.']}}]};
  const preparar=s=>{
    // Prova explícita: nenhuma consulta usa chave, bruto, código de
    // coordenadas, digest, URL ou caminho privado, mesmo na fixture.
    assert.match(s.trim(),/^SELECT\b/i);
    assert.doesNotMatch(s,/\b(?:gabarito_concordante|conteudo|arquivo|sha256|sha256_primario_esperado|bbox_json|url_primaria)\b/i);
    sql.push(s);return db.prepare(s);
  };
  const criar=()=>criarConsultaEnemV9Fixture({modo,preparar,autorizacaoAtual:id=>grants.get(id),ativos});
  return {criar,grants,g,sql,preparar,db,ativos};
}
const semBruto=x=>{
  const s=JSON.stringify(x);
  assert.ok(!s.includes(sentinel)&&!s.includes(keySentinel));
  for(const k of ['gabarito_concordante','respostaIndice','sha256','conteudo','arquivo','bbox_json','url_primaria'])
    assert.equal(s.includes('"'+k+'"'),false,k);
};
const gates=x=>{for(const k of ['direitosVerificados','qaHumanaVerificada','acessibilidadeIntegralVerificada','folhaDefinitiva','treinoAtivo','pontuavel','publicado'])assert.equal(x[k],false,k);};

test('metadados/identidades: EN/ES separados, tags OR por campo AND entre campos; nenhum corpus bruto',t=>{
  const {criar,sql}=montar(t);const a=criar(),r=a.buscar();
  assert.equal(r.total,14);gates(r);semBruto(r);
  assert.deepEqual(r.itens.filter(i=>i.posicao===1).map(i=>i.idioma),['en','es']);
  assert.deepEqual(a.buscar({filtros:{idioma:['en']}}).itens.map(i=>i.id),[ID.en]);
  assert.deepEqual(a.buscar({filtros:{idioma:['es']}}).itens.map(i=>i.id),[ID.es]);
  const selecionado=a.buscar({filtros:{disciplina:['Linguagens','Natureza'],assunto:['Leitura'],idioma:['en','es']}});
  assert.deepEqual(selecionado.itens.map(i=>i.id),[ID.en,ID.es]);
  assert.equal(a.buscar({filtros:{assuntoSugerido:['Interpretação']}}).itens[0].id,ID.figura);
  const p=a.buscar({limite:2,cursor:0});assert.equal(p.proximo,2);assert.equal(p.itens.length,2);
  assert.equal(a.buscar({limite:2,cursor:2}).itens.length,2);
  assert.equal(r.itens.find(x=>x.id===ID.reserva).estado,'reserva_privada');
  assert.equal(r.itens.find(x=>x.id===ID.excl).estado,'exclusao_catalogo');
  assert.equal(r.itens.find(x=>x.id===ID.referencia).estado,'referencia_sem_montagem');
  assert.throws(()=>a.buscar({filtros:{gabarito:['D']}}));
  assert.throws(()=>a.buscar({filtros:{idioma:['fr']}}));
  assert.throws(()=>a.buscar({filtros:null}));
  assert.equal(sql.some(s=>s.includes('SELECT enunciado')||s.includes('SELECT dicas_json')),false);
});

test('estrutura autorizada tem enunciado e cinco opções sem chave, sem puxar apoio por padrão',t=>{
  const {criar,sql}=montar(t),a=criar();
  const r=a.lerQuestao(ID.en);
  assert.equal(r.situacao,'fixture');assert.equal(r.dados.modoConteudo,'estrutura_fixture');
  assert.equal(r.dados.alternativasEstruturadas,true);assert.equal(r.dados.alternativas.length,5);
  assert.deepEqual(r.dados.alternativas.map(x=>x.id),['A','B','C','D','E']);
  for(const o of r.dados.alternativas)assert.deepEqual(Object.keys(o),['id','texto']);
  gates(r.dados);semBruto(r);
  assert.equal(r.dados.respostaDisponivel,false);
  assert.equal(sql.some(s=>s.includes('SELECT como_comecar')||s.includes('SELECT dicas_json')||s.includes('SELECT resolucao')),false);
  assert.deepEqual(a.lerQuestao(ID.es),{situacao:'indisponivel',dados:null});
  assert.deepEqual(a.lerQuestao('enem-2025-q1'),{situacao:'indisponivel',dados:null});
});

test('contexto comum só por nominal autorizado e vínculo exato; revoke sintético nega novas leituras',t=>{
  const {criar,grants,g}=montar(t),a=criar();
  const q=a.lerQuestao(ID.texto);
  assert.deepEqual(q.dados.contextos,[{id:shared}]);
  const c=a.lerContexto(ID.texto,shared);
  assert.equal(c.dados.texto,'Contexto compartilhado inventado.');gates(c.dados);semBruto(c);
  assert.equal(a.lerContexto(ID.recorte,shared).dados.texto,c.dados.texto);
  assert.deepEqual(a.lerContexto(ID.en,shared),{situacao:'indisponivel',dados:null});
  assert.deepEqual(a.lerContexto(ID.semContexto,shared),{situacao:'indisponivel',dados:null});
  assert.deepEqual(a.lerContexto(ID.texto,solo),{situacao:'indisponivel',dados:null});
  assert.deepEqual(a.lerContexto(ID.ctxInvalido,ctxBad),{situacao:'indisponivel',dados:null});
  assert.deepEqual(a.lerQuestao(ID.ctxInvalido),{situacao:'indisponivel',dados:null});
  grants.set(ID.texto,g(ID.texto,{contextos:[shared,solo]})); // grant não pode adicionar vínculo
  assert.deepEqual(a.lerQuestao(ID.texto),{situacao:'indisponivel',dados:null});
  grants.delete(ID.recorte);assert.deepEqual(a.lerContexto(ID.recorte,shared),{situacao:'indisponivel',dados:null});
});

test('figura com alt e representação inventada, não BLOB; componente não transfere por ID repetido',t=>{
  const {criar,grants,g}=montar(t),a=criar();
  const q=a.lerQuestao(ID.figura);
  assert.equal(q.dados.alternativas.length,5);
  assert.deepEqual(q.dados.contextos,[{id:solo}]);
  assert.deepEqual(q.dados.midias,[{id:fig,tipo:'figura',alt:'Gráfico de duas barras sintéticas'}]);
  const r=a.lerImagem(ID.figura,fig);
  assert.equal(r.dados.representacao.tipo,'grafico_barras_fixture');
  assert.equal(r.dados.representacao.series.length,2);semBruto(r);gates(r.dados);
  assert.deepEqual(a.lerImagem(ID.semContexto,fig),{situacao:'indisponivel',dados:null});
  assert.deepEqual(a.lerImagem(ID.figura,crop),{situacao:'indisponivel',dados:null});
  grants.set(ID.figura,g(ID.figura,{contextos:[solo],midias:[]}));
  assert.deepEqual(a.lerQuestao(ID.figura),{situacao:'indisponivel',dados:null});
});

test('recorte visual autorizado não inventa enunciado, opções, OCR, alternativa selecionável nem acessibilidade',t=>{
  const {criar,sql}=montar(t),a=criar();
  const q=a.lerQuestao(ID.recorte);
  assert.equal(q.dados.modoConteudo,'recorte_visual_fixture');
  assert.equal(q.dados.enunciado,null);assert.equal(q.dados.alternativas,null);
  assert.equal(q.dados.alternativasEstruturadas,false);assert.equal(q.dados.respostaDisponivel,false);
  gates(q.dados);semBruto(q);
  assert.equal(sql.some(s=>s.includes('SELECT enunciado')),false);
  const i=a.lerImagem(ID.recorte,crop);
  assert.equal(i.dados.representacao.tipo,'recorte_visual_fixture');
  assert.equal(i.dados.alt,null);gates(i.dados);semBruto(i);
  assert.deepEqual(a.lerImagem(ID.recorte,fig),{situacao:'indisponivel',dados:null});
});

test('apoio separado por comando explícito e grant próprio; nenhuma letra/chave crua',t=>{
  const {criar,sql}=montar(t),a=criar();
  const inicial=sql.length;
  assert.deepEqual(a.lerApoio(ID.figura,'resolucao'),{situacao:'indisponivel',dados:null});
  assert.equal(sql.slice(inicial).some(s=>s.includes('SELECT resolucao')),false);
  const primeiro=a.lerApoio(ID.texto,'como_comecar');
  assert.equal(primeiro.dados.texto,'Comece pelo dado conhecido.');
  const dica=a.lerApoio(ID.texto,'dica_1');
  assert.equal(dica.dados.texto,'Dica sintética inicial.');
  assert.equal(JSON.stringify(dica).includes('posterior'),false);
  assert.equal(a.lerApoio(ID.texto,'dica_2').dados.texto,'Dica sintética posterior.');
  const completa=a.lerApoio(ID.texto,'resolucao');
  assert.equal(completa.dados.texto,'Resolução sintética, somente quando solicitada.');
  assert.equal(completa.dados.erroComum,'Erro comum sintético.');
  for(const r of [primeiro,dica,completa]){gates(r.dados);semBruto(r);}
  assert.deepEqual(a.lerApoio(ID.texto,'gabarito'),{situacao:'indisponivel',dados:null});
});

test('reserva, exclusão, referência, QA ausente, fonte divergente e alternativas incompletas não viram corpo',t=>{
  const {criar,sql}=montar(t),a=criar();
  for(const id of [ID.reserva,ID.excl,ID.referencia,ID.qa0,ID.fonte]){
    const antes=sql.length;assert.deepEqual(a.lerQuestao(id),{situacao:'indisponivel',dados:null});
    assert.equal(sql.slice(antes).some(s=>s.includes('SELECT enunciado')),false,id);
  }
  assert.deepEqual(a.lerQuestao(ID.malformada),{situacao:'indisponivel',dados:null});
  const antesApoio=sql.length;assert.deepEqual(a.lerApoio(ID.malformada,'resolucao'),{situacao:'indisponivel',dados:null});
  assert.equal(sql.slice(antesApoio).some(s=>s.includes('SELECT resolucao')),false);
  assert.equal(a.buscar().itens.find(i=>i.id===ID.qa0).qaIndependenteDeclarada,false);
});

test('fixture é explicitamente distinta de banco real: modo e marca inválidos recusam antes de metadados de prova',t=>{
  const {criar,sql,preparar,ativos}=montar(t,{marca:false});
  assert.throws(criar,/sintética inválida/);assert.equal(sql.length,1);
  assert.match(sql[0],/metadado/);
  assert.throws(()=>criarConsultaEnemV9Fixture({modo:'producao',preparar,autorizacaoAtual:()=>null,ativos}));
  assert.equal(sql.length,1);
});
test('IDs não fixture recusados após verificação agregada, não ler enunciado/chave',t=>{
  const {criar,sql}=montar(t,{foraFixture:true});
  assert.throws(criar,/sintética inválida/);assert.equal(sql.length,2);assert.match(sql[1],/naoFixture/);
});

test('grant falso, Proxy ou forma ambígua não libera fixture',t=>{
  const {criar,grants,g}=montar(t),a=criar();
  grants.set(ID.texto,g(ID.texto,{revisao:false,contextos:[shared]}));
  assert.deepEqual(a.lerQuestao(ID.texto),{situacao:'indisponivel',dados:null});
  grants.set(ID.texto,g(ID.texto,{acessibilidade:false,contextos:[shared]}));
  assert.deepEqual(a.lerQuestao(ID.texto),{situacao:'indisponivel',dados:null});
  let acessos=0;grants.set(ID.texto,new Proxy(g(ID.texto,{contextos:[shared]}),{get(t,k,r){acessos++;return Reflect.get(t,k,r);}}));
  assert.deepEqual(a.lerQuestao(ID.texto),{situacao:'indisponivel',dados:null});assert.equal(acessos,0);
  grants.set(ID.recorte,g(ID.recorte,{visual:false,contextos:[shared],midias:[crop]}));
  assert.deepEqual(a.lerQuestao(ID.recorte),{situacao:'indisponivel',dados:null});
});

test('identidade regular azul exige C1/D1, C7/D2, posições/idiomas próprios e ano de aplicação 2020/2021',t=>{
  for(const anomalia of ['caderno_d1_7','idioma_q6_en','posicao_d1_91','idioma_d2_es','ano_2025_2026','ano_2020_incorreto']){
    const {criar,sql}=montar(t,{anomalia});
    assert.throws(criar,/sintética inválida/,anomalia);
    assert.equal(sql.some(s=>s.includes('SELECT enunciado')),false,anomalia);
  }
  const {criar}=montar(t,{anomalia:'ano_2020_correto'}),a=criar();
  assert.ok(a.buscar().itens.every(x=>x.edicao===2020&&x.anoAplicacao===2021));
  assert.throws(()=>a.buscar({filtros:{caderno:[6]}}));
});

test('alternativas equivalentes fecham detalhe e apoios sem apagar a referência documental',t=>{
  for(const anomalia of ['duplicada','equivalente_nfc']){
    const {criar,grants,g,sql}=montar(t,{anomalia});
    grants.set(ID.figura,g(ID.figura,{contextos:[solo],midias:[fig]}));
    const a=criar();
    assert.ok(a.buscar().itens.some(i=>i.id===ID.figura));
    assert.equal(a.lerQuestao(ID.texto).situacao,'fixture');
    const inicio=sql.length;
    const negado={situacao:'indisponivel',dados:null};
    assert.deepEqual(a.lerQuestao(ID.figura),negado);
    assert.deepEqual(a.lerContexto(ID.figura,solo),negado);
    assert.deepEqual(a.lerImagem(ID.figura,fig),negado);
    for(const etapa of ['como_comecar','dica_1','dica_2','resolucao'])
      assert.deepEqual(a.lerApoio(ID.figura,etapa),negado);
    assert.equal(sql.slice(inicio).some(s=>/SELECT (como_comecar|dicas_json|resolucao)/.test(s)),false);
  }
});
