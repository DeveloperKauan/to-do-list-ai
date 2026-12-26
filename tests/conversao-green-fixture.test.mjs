import test from 'node:test';
import assert from 'node:assert/strict';
import {criarNucleoConversaoGreenFixture,iniciarConversaoGreenFixture} from './conversao-green-fixture.mjs';
import {validarSituacaoFixture} from './conversao-green-client.js';
const pedido={confirmacaoExplicita:true};
const gates=d=>{
  assert.equal(d.contaCriadaReal,false);assert.equal(d.cobrancaReal,false);assert.equal(d.acessoPagoReal,false);
  assert.equal(d.moedaFixture,'XTS');assert.equal(d.valorMenorFixture,1234);
  assert.equal(validarSituacaoFixture(d),d);
  assert.deepEqual(Object.keys(d).sort(),['fixture','estado','valorMenorFixture','moedaFixture','acessoSimulado','contaCriadaReal','cobrancaReal','acessoPagoReal'].sort());
};
test('ler não cria intenção; confirmação explícita cria uma; repetição e refresh não duplicam',()=>{
  const n=criarNucleoConversaoGreenFixture();
  const a=n.consultar();gates(a);assert.equal(a.estado,'nao_iniciada_fixture');
  for(const p of [null,{}, {confirmacaoExplicita:false},{...pedido,estado:'confirmado_fixture'},{...pedido,valorMenor:1}])
    assert.throws(()=>n.iniciar(p),/Pedido de teste/);
  assert.equal(n.resumo().intencoes,0);
  assert.throws(()=>n.eventoSintetico('pago_fixture'),/Evento de teste/);
  const primeira=n.iniciar(pedido);gates(primeira);assert.equal(primeira.estado,'pendente_fixture');
  assert.equal(primeira.acessoSimulado,false);
  assert.deepEqual(n.iniciar({...pedido}),primeira);assert.deepEqual(n.consultar(),primeira);
  assert.equal(n.resumo().intencoes,1);assert.equal(n.resumo().eventosUnicos,0);
});
test('somente autoridade sintética confirma; revogação não pode ser ressuscitada',()=>{
  const n=criarNucleoConversaoGreenFixture();n.iniciar(pedido);
  const confirmado=n.eventoSintetico('pago_fixture');gates(confirmado);
  assert.equal(confirmado.estado,'confirmado_fixture');assert.equal(confirmado.acessoSimulado,true);
  assert.deepEqual(n.iniciar(pedido),confirmado);assert.deepEqual(n.consultar(),confirmado);
  const revogado=n.eventoSintetico('estorno_fixture');gates(revogado);assert.equal(revogado.estado,'revogado_fixture');
  assert.deepEqual(n.eventoSintetico('pago_fixture'),revogado);
  assert.equal(n.resumo().intencoes,1);assert.equal(n.resumo().acessosPagosReais,0);
  assert.equal(n.resumo().contasReais,0);assert.equal(n.resumo().cobrancasReais,0);
});
test('falha não reinicia ao consultar; só gesto novo explícito abre outra intenção',()=>{
  const n=criarNucleoConversaoGreenFixture();n.iniciar(pedido);
  const falhou=n.eventoSintetico('falha_fixture');gates(falhou);assert.equal(falhou.estado,'falhou_fixture');
  assert.deepEqual(n.consultar(),falhou);assert.equal(n.resumo().intencoes,1);
  const nova=n.iniciar(pedido);gates(nova);assert.equal(nova.estado,'pendente_fixture');
  assert.equal(n.resumo().intencoes,2);assert.deepEqual(n.iniciar(pedido),nova);assert.equal(n.resumo().intencoes,2);
});
test('cliente recusa DTOs com gate real, estados inventados, acesso incongruente, preço real ou campos extras',()=>{
  const n=criarNucleoConversaoGreenFixture(),d=n.consultar();
  for(const c of [
    {...d,contaCriadaReal:true},{...d,cobrancaReal:true},{...d,acessoPagoReal:true},
    {...d,acessoSimulado:true},{...d,estado:'confirmado_fixture'},
    {...d,estado:'pago'},{...d,moedaFixture:'BRL'},{...d,valorMenorFixture:0},
    {...d,comentario:'SENTINELA'},[],null
  ]) assert.throws(()=>validarSituacaoFixture(c),/incompatível/);
});
test('HTTP loopback usa blobs exatos, somente dois endpoints de teste, sem autoridade no corpo/rota',async()=>{
  const lab=await iniciarConversaoGreenFixture();
  try{
    assert.equal(lab.pinos,21);
    const get=async()=>{const r=await fetch(lab.url+'/qa/checkout/consultar');assert.equal(r.status,200);return r.json()};
    const post=(p,origem=lab.url,rota='/qa/checkout/iniciar')=>fetch(lab.url+rota,{method:'POST',
      headers:{Origin:origem,'Content-Type':'application/json'},body:JSON.stringify(p)});
    assert.equal((await fetch(lab.url+'/')).status,200);
    assert.ok((await (await fetch(lab.url+'/boot.js')).text()).includes('montarConversaoFixture'));
    assert.equal((await fetch(lab.url+'/servidor/checkout-fixture.mjs')).status,404);
    assert.equal((await get()).estado,'nao_iniciada_fixture');
    assert.equal((await post(pedido,'http://exemplo.invalid')).status,403);
    assert.equal((await post({...pedido,estado:'confirmado_fixture'})).status,400);
    assert.equal((await post(pedido,lab.url,'/qa/checkout/evento')).status,404);
    assert.equal(lab.resumo().intencoes,0);
    const r=await post(pedido);assert.equal(r.status,204);assert.equal(await r.text(),'');
    assert.equal((await post(pedido)).status,204);assert.equal(lab.resumo().intencoes,1);
    const p=await get();gates(p);assert.equal(p.estado,'pendente_fixture');
    lab.eventoSintetico('pago_fixture');
    const c=await get();gates(c);assert.equal(c.estado,'confirmado_fixture');
    assert.equal(lab.resumo().eventosUnicos,1);
  }finally{await lab.fechar()}
});
