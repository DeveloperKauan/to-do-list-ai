import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {proporAdocaoConvidadoFixture as propor} from '../motor/adocao-convidado-fixture.mjs';
import {schemaAdocaoFixture,criarAdocaoSqliteFixture} from './adocao-convidado-sqlite-fixture.mjs';
import {DIAS_PLANO} from '../prepara/plano-semanal.js';
const u=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const fonteFixture={revisao:'demo-ficticia-v1',ids:['fx-1','fx-2']};
const vazio=()=>({revisao:0,plano:null,marcacoes:[],adocoes:[]});
const pedido=(n=1,revisaoEsperada=0,item='fx-1')=>({
  operacaoId:u(n),revisaoEsperada,
  plano:{versao:1,objetivo:'ENEM',semana:DIAS_PLANO.map(dia=>({dia,minutos:0}))},
  marcacoes:[{historicoId:u(100+n),itemId:item,demoRevisao:fonteFixture.revisao}]
});
const negar={estado:'indisponivel',registroAdocao:null};

function bancada(t){
  const db=new DatabaseSync(':memory:');
  db.exec(schemaAdocaoFixture);
  const ic=db.prepare('INSERT INTO qa_adocao_contas VALUES (?,0,?)');
  for(const titular of ['fx-A','fx-B']) ic.run(titular,JSON.stringify(vazio()));
  // Sentinelas de não interferência, não substituem o writer real.
  db.exec("CREATE TABLE tentativas(sentinela TEXT); INSERT INTO tentativas VALUES ('fixture avulsa');"+
    "CREATE TABLE treino_sessoes(sentinela TEXT); INSERT INTO treino_sessoes VALUES ('fixture sessão');"+
    "CREATE TABLE treino_etapas(sentinela TEXT); INSERT INTO treino_etapas VALUES ('fixture etapa');");
  const sentinelas=()=>['tentativas','treino_sessoes','treino_etapas'].map(n=>
    [n,db.prepare('SELECT sql FROM sqlite_master WHERE type=\'table\' AND name=?').get(n).sql,
      db.prepare('SELECT hex(sentinela) FROM '+n).all()]);
  const antesSentinelas=sentinelas();
  t.after(()=>{try{assert.deepEqual(sentinelas(),antesSentinelas);}finally{db.close();}});
  const inserir=db.prepare('INSERT INTO qa_adocao_contextos VALUES (?,?,?,1)');
  const provas=new WeakMap();
  const criarCtx=(n,titular,geracao=1)=>{
    const contexto=Object.freeze({});
    inserir.run(u(n),titular,geracao);
    provas.set(contexto,{titular,contexto:u(n),geracao});
    return contexto;
  };
  const a=criarCtx(301,'fx-A'),a2=criarCtx(302,'fx-A'),b=criarCtx(303,'fx-B');
  const controles={vezes:0,resolver:(ctx)=>provas.get(ctx)};
  const montar=()=>criarAdocaoSqliteFixture({db,fonteFixture,resolverProvaFixture(ctx){
    controles.vezes++;
    return controles.resolver(ctx,controles.vezes);
  }});
  const adapter=montar();
  const ler=(titular='fx-A')=>JSON.parse(db.prepare('SELECT snapshot FROM qa_adocao_contas WHERE titular=?').get(titular).snapshot);
  const estado=id=>db.prepare('SELECT estado,revisao_confirmada FROM qa_adocao_concessoes WHERE id=?').get(id);
  const gravado=()=>JSON.stringify(['qa_adocao_contas','qa_adocao_concessoes'].map(n=>
    db.prepare('SELECT * FROM '+n+' ORDER BY 1').all()));
  // Só o emissor interno da fixture sela a concessão da origem. Não é HTTP.
  const selar=(p,id=u(201),titular='fx-A')=>{
    const r=propor({fonteFixture,contaConfirmada:ler(titular),origemAutorizada:id,pedido:p});
    assert.equal(r.estado,'proposta');
    const a=r.proposta.adocoes.at(-1);
    db.prepare("INSERT INTO qa_adocao_concessoes VALUES (?,?,?,?,'pendente',NULL)")
      .run(id,titular,p.operacaoId,a.preimagemSha256);
    return id;
  };
  const adotar=(p,ctx=a,id=u(201),ad=adapter)=>ad.adotar({contextoInterno:ctx,concessaoId:id,pedido:p});
  return {db,adapter,a,a2,b,provas,criarCtx,controles,montar,ler,estado,gravado,selar,adotar};
}

test('CAS e consumo da concessão no mesmo SQLite; readback e reenvio de outro dispositivo fictício',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p);
  const r=l.adotar(p);
  assert.deepEqual(r,{estado:'confirmada',registroAdocao:{operacaoId:p.operacaoId,revisao:1}});
  assert.deepEqual({...l.estado(id)},{estado:'consumida',revisao_confirmada:1});
  assert.equal(l.controles.vezes,2);
  const bytes=l.gravado();
  const nova=l.montar(); // nova instância da camada, mesma autoridade primária
  assert.deepEqual(l.adotar(p,l.a2,id,nova),{...r,estado:'repetida'});
  assert.equal(l.gravado(),bytes);
  assert.deepEqual(l.ler('fx-B'),vazio());
  assert.deepEqual(l.ler().marcacoes,[{...p.marcacoes[0],proveniencia:'autoral_local_nao_verificada'}]);
  assert.doesNotMatch(JSON.stringify(r),/titular|contexto|sha256|alternativa|recibo/);
});

test('concessão alheia/revogada/inexistente, contexto velho e campos externos são negados sem alterações',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p),bytes=l.gravado();
  assert.deepEqual(l.adotar(p,l.b,id),negar);
  assert.deepEqual(l.adotar(p,l.b,u(999)),negar);
  assert.deepEqual(l.adapter.adotar({contextoInterno:l.a,concessaoId:id,pedido:p,dono:'fx-A'}),negar);
  l.provas.set(l.a,{titular:'fx-A',contexto:u(301),geracao:2});
  assert.deepEqual(l.adotar(p,l.a,id),negar);
  assert.equal(l.gravado(),bytes);
  l.db.prepare("UPDATE qa_adocao_concessoes SET estado='revogada' WHERE id=?").run(id);
  const revogada=l.gravado();
  assert.deepEqual(l.adotar(p,l.a2,id),negar);assert.equal(l.gravado(),revogada);
});

test('a concessão sela a preimagem antes da adoção; mudar plano, id ou operação não consome',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p),antes=l.gravado();
  for(const mudar of [
    q=>q.plano.semana[0].minutos=40,q=>q.marcacoes[0].itemId='fx-2',
    q=>q.operacaoId=u(2),q=>q.marcacoes[0].recibo=u(99)
  ]){
    const q=structuredClone(p);mudar(q);
    assert.deepEqual(l.adotar(q,l.a,id),negar);
    assert.equal(l.gravado(),antes);
  }
  assert.equal(l.adotar(p).estado,'confirmada');
});

test('duas concessões seladas na revisão antiga não sobrescrevem o primeiro commit',t=>{
  const l=bancada(t),p=pedido(),q=pedido(2,0,'fx-2');
  const a=l.selar(p,u(201)),b=l.selar(q,u(202));
  assert.equal(l.adotar(p,l.a,a).estado,'confirmada');
  const antes=l.gravado();
  assert.deepEqual(l.adotar(q,l.a2,b),{estado:'revisao_conflitante',registroAdocao:null});
  assert.equal(l.gravado(),antes);
  assert.deepEqual({...l.estado(b)},{estado:'pendente',revisao_confirmada:null});
  assert.equal(l.ler().marcacoes.length,1);
});

test('falha após UPDATE da conta e antes de consumo reverte os dois; reenvio então confirma',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p),antes=l.gravado();
  l.db.exec("CREATE TRIGGER qa_abortar_consumo BEFORE UPDATE ON qa_adocao_concessoes BEGIN SELECT RAISE(ABORT,'falha-fixture'); END");
  assert.deepEqual(l.adotar(p),negar);
  assert.equal(l.gravado(),antes);
  assert.equal(l.db.isTransaction,false);
  l.db.exec('DROP TRIGGER qa_abortar_consumo');
  assert.equal(l.adotar(p).estado,'confirmada');
  assert.deepEqual({...l.estado(id)},{estado:'consumida',revisao_confirmada:1});
});

test('preflight da gravação rejeita distorção silenciosa do snapshot e do selo',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p),antes=l.gravado();
  l.db.exec("CREATE TRIGGER qa_mudar_snapshot AFTER UPDATE ON qa_adocao_contas BEGIN UPDATE qa_adocao_contas SET snapshot=json_set(snapshot,'$.extra',1) WHERE titular=NEW.titular; END");
  assert.deepEqual(l.adotar(p,l.a,id),negar);assert.equal(l.gravado(),antes);
  l.db.exec('DROP TRIGGER qa_mudar_snapshot');
  l.db.exec("CREATE TRIGGER qa_mudar_selo AFTER UPDATE ON qa_adocao_concessoes BEGIN UPDATE qa_adocao_concessoes SET preimagem_sha256=printf('%064d',0) WHERE id=NEW.id; END");
  assert.deepEqual(l.adotar(p,l.a,id),negar);assert.equal(l.gravado(),antes);
  l.db.exec('DROP TRIGGER qa_mudar_selo');
  assert.equal(l.adotar(p).estado,'confirmada');
});

test('falha de autoridade depois do commit não afirma rollback; readback posterior recupera',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p);
  l.controles.resolver=(ctx,n)=>{if(n===2) throw Error('readback indisponível');return l.provas.get(ctx);};
  assert.deepEqual(l.adotar(p),negar);
  assert.equal(l.ler().revisao,1);
  assert.deepEqual({...l.estado(id)},{estado:'consumida',revisao_confirmada:1});
  const bytes=l.gravado();
  l.controles.resolver=ctx=>l.provas.get(ctx);
  assert.deepEqual(l.adotar(p,l.a2,id),{estado:'repetida',registroAdocao:{operacaoId:p.operacaoId,revisao:1}});
  assert.equal(l.gravado(),bytes);
});

test('remapeamento para outro titular depois do COMMIT não entrega confirmação',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p);
  l.controles.resolver=(ctx,n)=>n===2?l.provas.get(l.b):l.provas.get(ctx);
  assert.deepEqual(l.adotar(p,l.a,id),negar);
  assert.equal(l.ler().revisao,1);assert.deepEqual(l.ler('fx-B'),vazio());
  l.controles.resolver=ctx=>l.provas.get(ctx);
  l.db.prepare('UPDATE qa_adocao_contextos SET vigente=0 WHERE contexto=?').run(u(301));
  const antes=l.gravado();
  assert.deepEqual(l.adotar(p,l.a,id),negar);
  assert.deepEqual(l.adotar(p,l.b,id),negar);
  assert.equal(l.adotar(p,l.a2,id).estado,'repetida');
  assert.equal(l.gravado(),antes);
});

test('reenvio após outro commit legítimo retorna revisão original sem sobrescrever a atual',t=>{
  const l=bancada(t),p=pedido(),a=l.selar(p);
  assert.equal(l.adotar(p,l.a,a).estado,'confirmada');
  const q=pedido(2,1,'fx-2'),b=l.selar(q,u(202));
  assert.equal(l.adotar(q,l.a2,b).estado,'confirmada');
  const antes=l.gravado();
  assert.deepEqual(l.adotar(p,l.a,a),{estado:'repetida',registroAdocao:{operacaoId:p.operacaoId,revisao:1}});
  assert.equal(l.ler().revisao,2);assert.equal(l.gravado(),antes);
});

test('conexão alheia e transação externa não são adotadas nem encerradas pelo adapter',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p),antes=l.gravado();
  l.db.exec('BEGIN');
  assert.deepEqual(l.adotar(p,l.a,id),negar);
  assert.equal(l.db.isTransaction,true);
  assert.throws(()=>l.montar(),TypeError);
  l.db.exec('ROLLBACK');
  assert.equal(l.gravado(),antes);
  l.db.exec("ATTACH DATABASE ':memory:' AS extra");
  assert.throws(()=>l.montar(),TypeError);
  l.db.exec('DETACH DATABASE extra');
  assert.equal(l.adotar(p).estado,'confirmada');
});

test('conflito não entrega estado de uma conta se contexto mudou antes do retorno',t=>{
  const l=bancada(t),p=pedido(),q=pedido(2,0,'fx-2');
  const a=l.selar(p,u(201)),b=l.selar(q,u(202));
  assert.equal(l.adotar(p,l.a,a).estado,'confirmada');
  const antes=l.gravado(),falha=l.controles.vezes+2;
  l.controles.resolver=(ctx,n)=>n===falha?l.provas.get(l.b):l.provas.get(ctx);
  assert.deepEqual(l.adotar(q,l.a2,b),negar);
  assert.equal(l.gravado(),antes);
});

test('consulta primária usa nomes main explícitos: nenhuma tabela TEMP sombreia a autoridade',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p);
  l.db.exec("CREATE TEMP TABLE qa_adocao_contas(titular,revisao,snapshot); INSERT INTO temp.qa_adocao_contas VALUES ('fx-A',999,'{}');");
  l.db.exec("CREATE TEMP TABLE qa_adocao_contextos(contexto,titular,geracao,vigente);");
  l.db.exec("CREATE TEMP TABLE qa_adocao_concessoes(id,titular,operacao,preimagem_sha256,estado,revisao_confirmada);");
  assert.equal(l.adotar(p).estado,'confirmada');
  assert.equal(l.db.prepare("SELECT revisao FROM main.qa_adocao_contas WHERE titular='fx-A'").get().revisao,1);
  assert.equal(l.db.prepare("SELECT revisao FROM temp.qa_adocao_contas WHERE titular='fx-A'").get().revisao,999);
  assert.equal(l.db.prepare("SELECT estado FROM main.qa_adocao_concessoes WHERE id=?").get(id).estado,'consumida');
  l.db.exec('DROP TABLE temp.qa_adocao_contas; DROP TABLE temp.qa_adocao_contextos; DROP TABLE temp.qa_adocao_concessoes');
});

test('concessão selada nunca expõe sem_dados/conflito se a preimagem mudou',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p),antes=l.gravado();
  const vazioAlterado=structuredClone(p);vazioAlterado.plano=null;vazioAlterado.marcacoes=[];
  assert.deepEqual(l.adotar(vazioAlterado,l.a,id),negar);
  assert.equal(l.gravado(),antes);
  const q=pedido(2,0,'fx-2'),b=l.selar(q,u(202));
  assert.equal(l.adotar(p,l.a,id).estado,'confirmada');
  const bytes=l.gravado();
  const divergente=structuredClone(q);divergente.plano.objetivo='Fuvest';
  assert.deepEqual(l.adotar(divergente,l.a2,b),negar);
  assert.equal(l.gravado(),bytes);
  assert.deepEqual(l.adotar(q,l.a2,b),{estado:'revisao_conflitante',registroAdocao:null});
  assert.equal(l.gravado(),bytes);
});

test('contexto revogado, remapeado ou rotacionado DENTRO da txn reverte conta e consumo',t=>{
  const l=bancada(t),p=pedido(),id=l.selar(p),antes=l.gravado();
  const contexto=()=>({...l.db.prepare('SELECT titular,geracao,vigente FROM qa_adocao_contextos WHERE contexto=?').get(u(301))});
  const pre=contexto();
  for(const [evento,alteracao] of [
    ['qa_adocao_contas','vigente=0'],
    ['qa_adocao_concessoes','geracao=2'],
    ['qa_adocao_concessoes',"titular='fx-B'"]
  ]){
    l.db.exec("CREATE TRIGGER qa_mudar_contexto AFTER UPDATE ON "+evento+
      " BEGIN UPDATE qa_adocao_contextos SET "+alteracao+" WHERE contexto='"+u(301)+"'; END");
    assert.deepEqual(l.adotar(p,l.a,id),negar);
    assert.equal(l.gravado(),antes);assert.deepEqual(contexto(),pre);
    assert.equal(l.db.isTransaction,false);
    l.db.exec('DROP TRIGGER qa_mudar_contexto');
  }
  assert.equal(l.adotar(p,l.a,id).estado,'confirmada');
});
