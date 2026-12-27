import test from 'node:test';
import assert from 'node:assert/strict';
import {iniciarRedacaoGreenJornadaFixture,projetarTransacaoFixture} from './redacao-green-jornada-fixture.mjs';
import {validarTransacaoRedacaoFixture} from './redacao-green-jornada-client.js';
const recibo='11111111-1111-4111-8111-111111111111';
const confirmar=(estado,dados={})=>({situacao:estado.endsWith('_inconclusivo')||estado.endsWith('_inconclusiva')?'inconclusiva':'ok',dados:{estado,...dados}});
test('projeção fechada de transação: confirmação é prova booleana, não recibo cru',()=>{
  const selecionada=projetarTransacaoFixture(confirmar('selecionada',{formato:'pdf'}),3);
  assert.deepEqual(selecionada,{fixture:true,ciclo:3,estado:'selecionada',formato:'pdf',reciboConfirmado:false,retiradaConfirmada:false});
  const recebida=projetarTransacaoFixture(confirmar('envio_confirmado',{formato:'pdf',recibo}),4);
  assert.equal(validarTransacaoRedacaoFixture(recebida),recebida);assert.equal(recebida.reciboConfirmado,true);
  assert.ok(!JSON.stringify(recebida).includes(recibo));
  const ocupada=projetarTransacaoFixture(confirmar('envio_confirmado',{formato:'pdf',recibo}),4,{ocupada:true});
  assert.deepEqual(ocupada,{fixture:true,ciclo:4,estado:'ocupada',formato:null,reciboConfirmado:false,retiradaConfirmada:false});
  const indisponivel=projetarTransacaoFixture(confirmar('envio_confirmado',{formato:'pdf',recibo}),4,{ativo:false});
  assert.equal(indisponivel.estado,'indisponivel');assert.equal(indisponivel.reciboConfirmado,false);
  const retirada=projetarTransacaoFixture(confirmar('removida_no_registro_ativo',{comprovante:recibo}),5);
  assert.equal(retirada.reciboConfirmado,false);assert.equal(retirada.retiradaConfirmada,true);
  assert.ok(!JSON.stringify(retirada).includes(recibo));
  for(const p of [{...recebida,recibo},{...selecionada,reciboConfirmado:true},{...retirada,formato:'pdf'},
    {...recebida,estado:'pago'},{...recebida,ciclo:0}])assert.throws(()=>validarTransacaoRedacaoFixture(p));
  assert.throws(()=>projetarTransacaoFixture(confirmar('envio_confirmado',{formato:'pdf',recibo:'inventado'}),4));
  assert.throws(()=>projetarTransacaoFixture(confirmar('selecionada',{formato:'pdf',texto:'SENTINELA'}),3));
});
async function montar(t){
  const lab=await iniciarRedacaoGreenJornadaFixture();t.after(()=>lab.fechar());
  const get=async rota=>{const r=await fetch(lab.url+rota);assert.equal(r.status,200);return r.json()};
  const transacao=()=>get('/qa/redacao/transacao');
  const post=(ciclo,acao,extra={},origem=lab.url)=>fetch(lab.url+'/qa/redacao/transacao',{
    method:'POST',headers:{'Content-Type':'application/json',Origin:origem},body:JSON.stringify({ciclo,acao,...extra})});
  async function agir(ciclo,acao){const r=await post(ciclo,acao);assert.equal(r.status,204);assert.equal(await r.text(),'');return transacao();}
  return {lab,get,transacao,post,agir};
}
test('HTTP loopback: seleção/cancelamento não entregam; envio único, readback e retirada sem expor recibo',async t=>{
  const {lab,get,transacao,post,agir}=await montar(t);
  assert.equal(lab.pinos,27);
  assert.equal((await fetch(lab.url+'/')).status,200);
  assert.ok((await(await fetch(lab.url+'/boot.js')).text()).includes('qa-redacao-jornada-controller'));
  for(const p of ['/servidor/redacao-p0-local.mjs','/api/redacao/sessao','/exemplos-redacao/folha-sintetica.pdf']){
    assert.equal((await fetch(lab.url+p)).status,404);
  }
  const inicial=await transacao();assert.equal(inicial.estado,'sem_selecao');
  const s=await agir(inicial.ciclo,'selecionar_pdf');assert.equal(s.estado,'selecionada');
  assert.equal(s.reciboConfirmado,false);
  assert.deepEqual((await get('/qa/redacao/resumo')).dados,{redacao:{estado:'sem_envio'}});
  const cancelado=await agir(s.ciclo,'cancelar_selecao');assert.equal(cancelado.estado,'sem_selecao');
  const foto=await agir(cancelado.ciclo,'selecionar_foto');assert.equal(foto.formato,'foto');
  assert.equal((await post(s.ciclo,'enviar')).status,409);assert.equal((await transacao()).estado,'selecionada');
  // Duas ativações com a mesma revisão não geram dois envios.
  const tentativas=await Promise.all([post(foto.ciclo,'enviar'),post(foto.ciclo,'enviar')]);
  assert.deepEqual(tentativas.map(r=>r.status).sort(),[204,409]);for(const r of tentativas)await r.arrayBuffer();
  const prova=lab.estadoTransacaoFixture();assert.equal(prova.dados.estado,'envio_confirmado');
  const recebido=await transacao();validarTransacaoRedacaoFixture(recebido);
  assert.equal(recebido.reciboConfirmado,true);assert.ok(!JSON.stringify(recebido).includes(prova.dados.recibo));
  assert.deepEqual(await transacao(),recebido);assert.deepEqual(lab.estadoTransacaoFixture(),prova);
  assert.deepEqual((await get('/qa/redacao/resumo')).dados,{redacao:{estado:'aguardando_revisao'}});
  assert.deepEqual((await get('/qa/redacao/devolutiva')).dados,{estado:'aguardando_revisao'});
  const retirado=await agir(recebido.ciclo,'retirar');assert.equal(retirado.retiradaConfirmada,true);
  assert.equal(retirado.estado,'removida_no_registro_ativo');
  const comprovante=lab.estadoTransacaoFixture().dados.comprovante;
  assert.ok(!JSON.stringify(retirado).includes(comprovante));
  assert.deepEqual((await get('/qa/redacao/resumo')).dados,{redacao:{estado:'sem_envio'}});
  assert.deepEqual(await transacao(),retirado);
});
test('ciclo antigo/perfil trocado e pedido externo/extra não selecionam nem enviam',async t=>{
  const {lab,get,transacao,post,agir}=await montar(t),a=await transacao();
  const ext=await post(a.ciclo,'selecionar_pdf',{},'http://exemplo.invalid');assert.equal(ext.status,403);
  const extra=await post(a.ciclo,'selecionar_pdf',{bytes:'SENTINELA'});assert.equal(extra.status,400);
  const formato=await post(a.ciclo,'selecionar_outro');assert.equal(formato.status,400);
  assert.deepEqual(await transacao(),a);
  const selecionado=await agir(a.ciclo,'selecionar_pdf');
  await lab.trocarPerfil('alunoB');const b=await transacao();
  assert.equal(b.estado,'sem_selecao');assert.ok(b.ciclo>selecionado.ciclo);
  const stale=await post(selecionado.ciclo,'enviar');assert.equal(stale.status,409);
  assert.deepEqual(await transacao(),b);
  assert.deepEqual((await get('/qa/redacao/resumo')).dados,{redacao:{estado:'sem_envio'}});
  await lab.trocarPerfil(null);const n=await transacao();assert.equal(n.estado,'indisponivel');
  assert.equal((await post(n.ciclo,'selecionar_pdf')).status,409);
});
