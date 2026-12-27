import test from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {criarJornadaConvidada} from '../../motor/jornada-convidado.mjs';
import {bancoConvidadoFixture} from '../banco-convidado-fixture.mjs';
import {criarSincronizacaoJornadaFixture,esquemaSincronizacaoFixture}
  from '../../servidor/sincronizacao-jornada-fixture.mjs';

function dispositivo(banco) {
  const local = new Map();
  let revisao = 1;
  const armazenamento = {
    getItem:k=>local.get(k) ?? null,
    setItem(k,v) { local.set(k,v); revisao++; }
  };
  const jornada = criarJornadaConvidada({banco,armazenamento});
  return {jornada, foto() {
    const copia = new Map(local);
    return {revisao,armazenamento:{getItem:k=>copia.get(k) ?? null,setItem:()=>assert.fail('escrita local')}};
  }};
}

test('sincronização de jornada no D1 local',async t=>{
  let egress = 0;
  const opts = convertV4MiniflareOptions({name:'prepara-sync-qa',modules:true,
    script:'export default {fetch(){return new Response(null,{status:404})}}',
    compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,
    d1Databases:{QA_D1:'fixture-sync-qa'},outboundService:()=>{egress++;return new Response(null,{status:503});}});
  const mf = new Miniflare({...opts,telemetry:{enabled:false}});
  t.after(async()=>{await mf.dispose();assert.equal(egress,0);});
  await mf.ready;
  const db = await mf.getD1Database('QA_D1');
  for (const sql of esquemaSincronizacaoFixture) await db.prepare(sql).run();
  const banco = {...bancoConvidadoFixture};
  const um = dispositivo(banco), dois = dispositivo(banco), outro = dispositivo(banco);
  const provas = new Map(), fontes = new Map();
  async function sessao(contexto,titular,origem,aparelho) {
    await db.prepare('INSERT OR IGNORE INTO qa_jornada_origem(origem,titular) VALUES (?,?)')
      .bind(origem,titular).run();
    await db.prepare('INSERT INTO qa_jornada_sessao VALUES (?,?,?,1,unixepoch()+900,0)')
      .bind(contexto,titular,origem).run();
    const token = Symbol();
    provas.set(token,{contexto,titular,origem,geracao:1});
    fontes.set(token,()=>({titular,origem,consentimento:true,...aparelho.foto()}));
    return token;
  }
  const a = await sessao('fx-a','fx-conta','fx-um',um);
  const b = await sessao('fx-b','fx-conta','fx-dois',dois);
  const c = await sessao('fx-c','fx-outra','fx-tres',outro);
  const criar = () => criarSincronizacaoJornadaFixture({db,banco,
    resolverProvaFixture:ctx=>provas.get(ctx),origemConfirmadaFixture:ctx=>fontes.get(ctx)()});
  const s = criar();
  const [item] = um.jornada.buscar('horta');
  function responder(jornada,escolha) {
    const {tentativa} = jornada.iniciar(item.ref).progresso;
    jornada.selecionar(tentativa,escolha);
    jornada.confirmar(tentativa);
  }

  await t.test('pausa assistida, retransmissão concorrente, confirmação e histórico em outro aparelho',async()=>{
    const {tentativa} = um.jornada.iniciar(item.ref).progresso;
    um.jornada.pedirDica(tentativa);
    um.jornada.selecionar(tentativa,'E');
    um.jornada.pausar(tentativa);
    const foto = fontes.get(a)();
    const [x,y] = await Promise.all([s.sincronizar(a),criar().sincronizar(a)]);
    assert.deepEqual(x,y);
    const r = await s.consultar(b);
    assert.equal(r.rascunhos.length,1);
    assert.equal(r.rascunhos[0].escolha,'E');
    assert.equal(r.rascunhos[0].dica,true);
    assert.equal(r.historico.length,0);
    um.jornada.retomar();
    um.jornada.confirmar(tentativa);
    const confirmado = await s.sincronizar(a);
    assert.deepEqual(await criar().sincronizar(a),confirmado);
    const atual = fontes.get(a);
    fontes.set(a,()=>foto);
    await assert.rejects(s.sincronizar(a));
    fontes.set(a,atual);
    const historico = await criar().consultar(b);
    assert.equal(historico.rascunhos.length,0);
    assert.equal(historico.historico.length,1);
    assert.equal(historico.historico[0].dica,true);
    assert.equal(historico.proveniencia,'convidado_nao_verificado');
    assert.doesNotMatch(JSON.stringify(historico),/dominio|acertou|score|gabarito|enunciado|resolucao|contexto|titular/);
    assert.equal(um.jornada.historico().length,1);
    assert.equal(dois.jornada.historico().length,0);
  });

  await t.test('pausa no primeiro aparelho, retomada e conclusão na conta sem duplicar a origem',async()=>{
    const primeiro = dispositivo(banco), segundo = dispositivo(banco);
    const inicial = await sessao('fx-inicial','fx-par','fx-primeiro',primeiro);
    const outra = await sessao('fx-outra-aba','fx-par','fx-segundo',segundo);
    const j = primeiro.jornada;
    const {questao,progresso} = j.iniciar(item.ref);
    const t = progresso.tentativa;
    j.pedirDica(t);
    j.selecionar(t,'E');
    j.pausar(t);
    const recibo = await s.sincronizar(inicial);
    const [pendente] = (await criar().consultar(outra)).rascunhos;
    await assert.rejects(s.retomar(c,pendente));
    const aberta = await s.retomar(outra,pendente);
    assert.deepEqual(aberta.questao,questao);
    assert.deepEqual(aberta.progresso,{...progresso,escolha:'E',dica:true});
    assert.equal(segundo.jornada.retomar(),null);
    await s.sair(outra);
    await assert.rejects(aberta.confirmar());
    await assert.rejects(s.retomar(outra,pendente));
    assert.equal((await s.consultar(inicial)).historico.length,0);

    const nova = await sessao('fx-reentrada','fx-par','fx-segundo',segundo);
    const volta = await criar().retomar(nova,pendente);
    const atrasada = await s.retomar(inicial,pendente);
    await assert.rejects(volta.confirmar('F'));
    const {evento,resolucao} = await volta.confirmar();
    assert.deepEqual(evento,aberta.progresso);
    assert.match(resolucao,/5 grupos de 9/);
    await assert.rejects(atrasada.confirmar('B'));
    await assert.rejects(s.retomar(nova,pendente));
    // A foto antiga continua no aparelho de origem. Reenviá-la não reabre
    // a resposta na conta, nem a copia para a instalação que a concluiu.
    assert.deepEqual(await s.sincronizar(inicial),recibo);
    await s.sincronizar(nova);
    const final = await criar().consultar(nova);
    assert.deepEqual(await s.consultar(inicial),final);
    assert.deepEqual(final.rascunhos,[]);
    assert.deepEqual(final.historico,[pendente]);
    assert.deepEqual(segundo.jornada.historico(),[]);
    assert.doesNotMatch(JSON.stringify(final),/resolucao|acertou|dominio|score/);
  });

  await t.test('mesma tentativa local em dois dispositivos não colide nem atravessa contas',async()=>{
    responder(dois.jornada,'D');
    await s.sincronizar(b);
    const {historico} = await s.consultar(a);
    assert.deepEqual(historico.map(x=>x.tentativa),[1,1]);
    assert.deepEqual(historico.map(x=>x.escolha).sort(),['D','E']);
    assert.equal((await s.consultar(c)).historico.length,0);
    await assert.rejects(s.consultar(Symbol()));
    const origem = fontes.get(c);
    fontes.set(c,fontes.get(a));
    await assert.rejects(s.sincronizar(c));
    fontes.set(c,()=>({...origem(),consentimento:false}));
    await assert.rejects(s.sincronizar(c));
    assert.equal((await s.consultar(c)).historico.length,0);
    fontes.set(c,origem);
    responder(outro.jornada,'B');
    await s.sincronizar(c);
    assert.deepEqual((await s.consultar(c)).historico.map(x=>x.escolha),['B']);
    assert.deepEqual((await s.consultar(b)).historico,historico);
  });

  await t.test('conflito de identidade local não substitui histórico e HOLD fecha leitura',async()=>{
    const antes = await s.consultar(b), dispositivoNovo = dispositivo(banco);
    responder(dispositivoNovo.jornada,'C');
    const original = fontes.get(b);
    fontes.set(b,()=>({...original(),...dispositivoNovo.foto(),revisao:90}));
    await assert.rejects(s.sincronizar(b));
    fontes.set(b,original);
    assert.deepEqual(await s.consultar(b),antes);
    banco.listar = ()=>bancoConvidadoFixture.listar().map(f=>({...f,estado:'HOLD'}));
    assert.equal((await s.consultar(b)).historico.length,0);
    banco.listar = bancoConvidadoFixture.listar;
    assert.deepEqual(await s.consultar(b),antes);
  });

  await t.test('logout por sessão, renovação na mesma origem e revogação externa',async()=>{
    await s.sair(a);
    await assert.rejects(s.sincronizar(a));
    await assert.rejects(s.consultar(a));
    const nova = await sessao('fx-nova','fx-conta','fx-um',um);
    await criar().sincronizar(nova);
    assert.equal((await s.consultar(b)).historico.length,2);
    await db.prepare("UPDATE qa_jornada_sessao SET revogada=1 WHERE contexto='fx-nova'").run();
    await assert.rejects(s.consultar(nova));
    await assert.rejects(s.sincronizar(nova));
    assert.equal((await s.consultar(b)).historico.length,2);
  });

  await t.test('janela local cheia não apaga respostas já migradas',async()=>{
    for(let i=0;i<160;i++) responder(dois.jornada,'A');
    assert.equal(dois.jornada.historico().length,160);
    await s.sincronizar(b);
    await s.sincronizar(b);
    const {historico} = await s.consultar(b);
    assert.equal(historico.length,162);
    assert.equal(historico.filter(x=>x.dica).length,1);
    assert.equal(historico.filter(x=>x.escolha==='D').length,1);
  });
});
