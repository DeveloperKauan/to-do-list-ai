import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {criarCheckoutFixture} from '../servidor/checkout-fixture.mjs';

// Só dados fixture, sem pessoa, provedor ou moeda real.
const modo='fixture_sintetica_sem_provedor',t1='fixture-titular-a',t2='fixture-titular-b';
const segredo=Buffer.alloc(32,19),inicio=1_000_000,limite=inicio+20*60*1000;
const oferta={ofertaId:'fixture-oferta-a',versaoOferta:'fixture-versao-a',
  termosVersao:'fixture-termos-a',valorMenor:1234,moeda:'XTS'};
const ofertaB={...oferta,ofertaId:'fixture-oferta-b',versaoOferta:'fixture-versao-b'};
const pedido=(op='a',o=oferta)=>({operacaoId:'fixture-operacao-'+op,
  ofertaId:o.ofertaId,versaoOferta:o.versaoOferta,termosVersao:o.termosVersao,confirmacaoExplicita:true});
function fixture(ofertas=[oferta,ofertaB],novoId=null) {
  let n=0; const x=criarCheckoutFixture({modo,ofertas,segredoFixture:segredo,
    novoIdFixture:novoId??(()=> 'fixture-intencao-'+(++n))});
  return {x,geradas:()=>n};
}
function gates(o) {
  for(const k of ['contaCriadaReal','cobrancaReal','acessoPagoReal'])
    if(Object.hasOwn(o,k))assert.equal(o[k],false,k);
  for(const k of ['contasReais','cobrancasReais','acessosPagosReais'])
    if(Object.hasOwn(o,k))assert.equal(o[k],0,k);
  assert.ok(Object.isFrozen(o));
  const s=JSON.stringify(o);
  for(const k of ['titular','transacaoId','segredo','assinatura','corpo','contato','cpf','cartao'])
    assert.ok(!s.includes(k),k);
}
const invalid=(f,c='checkout_fixture')=>assert.throws(f,new RegExp(c));
const ev=(r,i='1',tipo='pago_fixture',em=inicio+100)=>({
  eventoId:'fixture-evento-'+i,intencaoId:r.intencaoId,
  transacaoId:'fixture-transacao-'+r.intencaoId.slice('fixture-intencao-'.length),
  ofertaId:r.ofertaId,versaoOferta:r.versaoOferta,valorMenor:r.valorMenorFixture,moeda:'XTS',tipo,ocorridoEm:em
});
function assinar(e,entregueEm=e.ocorridoEm??inicio+100,raw=null) {
  const corpo=raw??Buffer.from(JSON.stringify(e));
  return {corpo,entregueEm,assinatura:createHmac('sha256',segredo)
    .update('prepara-checkout-fixture-v1\n'+entregueEm+'\n').update(corpo).digest('hex')};
}
const enviar=(x,e,entregue=e.ocorridoEm,ms=entregue)=>x.receberWebhook(assinar(e,entregue),ms);

test('sem oferta/configuração real, modo produção e moeda real recusados; sem criação de conta',()=>{
  for(const m of [
    c=>c.modo='producao',
    c=>c.ofertas=[{...oferta,moeda:'BRL'}],
    c=>c.ofertas=[{...oferta,valorMenor:0}],
    c=>c.ofertas=[oferta,oferta],
    c=>c.segredoFixture=Buffer.alloc(8),
    c=>c.provedor='fixture-inesperado'
  ]) {const c={modo,ofertas:[oferta],segredoFixture:segredo,novoIdFixture:()=> 'fixture-intencao-1'};m(c);
      invalid(()=>criarCheckoutFixture(c));}
  const {x}=fixture([]);invalid(()=>x.iniciar(t1,pedido(),inicio),'oferta_indisponivel');
  assert.equal(x.resumoFixture().intencoes,0);gates(x.resumoFixture());
});
test('visitante, titular do corpo, preço externo, PII e confirmação falsa não disparam intenção',()=>{
  const {x,geradas}=fixture();
  invalid(()=>x.iniciar(null,pedido(),inicio),'indisponivel');
  for(const m of [
    b=>b.titular=t2,b=>b.valorMenor=1,b=>b.moeda='BRL',b=>b.cpf='fixture-invalido',
    b=>b.confirmacaoExplicita=false,b=>b.versaoOferta='fixture-versao-desatualizada',
    b=>b.termosVersao='fixture-termos-antigo',b=>Object.defineProperty(b,'oculto',{value:true})
  ]) {const b=pedido();m(b);invalid(()=>x.iniciar(t1,b,inicio));}
  assert.equal(geradas(),0);assert.equal(x.resumoFixture().intencoes,0);gates(x.resumoFixture());
});
test('intenção só após principal fixture e aceite explícito; preço vindo da configuração sintética XTS',()=>{
  const {x}=fixture();const r=x.iniciar(t1,pedido(),inicio);
  assert.equal(r.estado,'pendente_fixture');assert.equal(r.valorMenorFixture,1234);
  assert.equal(r.moedaFixture,'XTS');assert.equal(r.acessoSimulado,false);
  assert.equal(x.resumoFixture().eventosUnicos,0);gates(r);
});
test('repetição por titular e operação idempotente; mudança conflita sem nova intenção',()=>{
  const {x,geradas}=fixture();const b=pedido(),r=x.iniciar(t1,b,inicio);
  assert.deepEqual(x.iniciar(t1,{...b},inicio+1),r);
  invalid(()=>x.iniciar(t1,pedido('a',ofertaB),inicio+2),'operacao_em_uso');
  assert.equal(geradas(),1);assert.equal(x.resumoFixture().intencoes,1);gates(x.resumoFixture());
});
test('double-click com operação diferente reutiliza tentativa, inclusive vencida, sem nova cobrança',()=>{
  const {x,geradas}=fixture();const r=x.iniciar(t1,pedido('a'),inicio);
  assert.equal(x.iniciar(t1,pedido('b'),inicio+50).intencaoId,r.intencaoId);
  const v=x.iniciar(t1,pedido('c'),limite+1);
  assert.equal(v.intencaoId,r.intencaoId);assert.equal(v.estado,'pendente_limite_fixture');
  assert.equal(geradas(),1);assert.equal(x.resumoFixture().intencoes,1);gates(v);
});
test('titulares isolados; repetir operação em outro titular não lê nem reutiliza a primeira',()=>{
  const {x}=fixture();const a=x.iniciar(t1,pedido(),inicio),b=x.iniciar(t2,pedido(),inicio);
  assert.notEqual(a.intencaoId,b.intencaoId);
  invalid(()=>x.consultar(t2,a.intencaoId,inicio),'indisponivel');
  invalid(()=>x.retornoCliente(t1,b.intencaoId,inicio),'indisponivel');
  gates(x.consultar(t1,a.intencaoId,inicio));
});
test('retorno do navegador é leitura, não confirmação; status informado por cliente não concede acesso',()=>{
  const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio);
  const a=x.resumoFixture();
  const o=x.retornoCliente(t1,r.intencaoId,inicio+3,{status:'pago'});
  assert.equal(o.estado,'pendente_fixture');assert.equal(o.acessoSimulado,false);
  assert.deepEqual(x.resumoFixture(),a);gates(o);
});
test('webhook autenticamente sintético e vínculo exato concedem somente estado simulado, retries deduplicados',()=>{
  const {x,geradas}=fixture(),r=x.iniciar(t1,pedido(),inicio),e=ev(r);
  const a=enviar(x,e);assert.equal(a.repetidoFixture,false);gates(a);
  const b=enviar(x,e,inicio+101);assert.equal(b.repetidoFixture,true);gates(b);
  const v=x.consultar(t1,r.intencaoId,inicio+102);assert.equal(v.estado,'confirmado_fixture');
  assert.equal(v.acessoSimulado,true);gates(v);
  assert.equal(x.resumoFixture().eventosUnicos,1);assert.equal(x.resumoFixture().confirmadasFixture,1);
  assert.equal(x.iniciar(t1,pedido('outra'),inicio+103).intencaoId,r.intencaoId);assert.equal(geradas(),1);
});
test('mesmo evento ID com conteúdo diferente é conflito, sem segunda concessão',()=>{
  const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio);enviar(x,ev(r));
  const e=ev(r,'1','estorno_fixture',inicio+101);
  invalid(()=>enviar(x,e),'evento_em_conflito');
  assert.equal(x.consultar(t1,r.intencaoId,inicio+102).estado,'confirmado_fixture');
  assert.equal(x.resumoFixture().eventosUnicos,1);gates(x.resumoFixture());
});
test('assinatura forjada, entrega futura/fora da janela e corpo grande são recusados sem estado',()=>{
  const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio),e=ev(r);
  const s=assinar(e);s.assinatura='0'.repeat(64);
  invalid(()=>x.receberWebhook(s,inicio+100),'webhook_invalido');
  invalid(()=>x.receberWebhook(assinar(e,inicio+200),inicio+100),'webhook_invalido');
  invalid(()=>x.receberWebhook(assinar(e,inicio+100),inicio+100+5*60*1000+1),'webhook_invalido');
  invalid(()=>x.receberWebhook(assinar(e,inicio+100,Buffer.alloc(2049)),inicio+100),'webhook_invalido');
  assert.equal(x.resumoFixture().eventosUnicos,0);gates(x.resumoFixture());
});
test('webhook válido mas preço, moeda, oferta, revisão, transação ou tempo não conferem: sem efeito',()=>{
  const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio);
  for(const m of [
    e=>e.valorMenor=1,e=>e.moeda='BRL',e=>e.transacaoId='fixture-transacao-alheia',
    e=>e.intencaoId='fixture-intencao-alheia',e=>e.ofertaId='fixture-oferta-b',
    e=>e.versaoOferta='fixture-versao-b',e=>e.ocorridoEm=inicio-1
  ]) {const e=ev(r);m(e);invalid(()=>enviar(x,e));}
  assert.equal(x.resumoFixture().eventosUnicos,0);assert.equal(x.consultar(t1,r.intencaoId,inicio).acessoSimulado,false);
});
test('corpo bruto com chaves duplicadas, campos extras, forma não canônica ou UTF-8 inválido não entra',()=>{
  const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio),e=ev(r);
  let txt=JSON.stringify(e);
  for(const raw of [Buffer.from(txt.slice(0,-1)+',"tipo":"pago_fixture"}'),Buffer.from(' '+txt),
    Buffer.from(JSON.stringify({...e,cliente:'fixture-privado'})),Buffer.from([0xff,0xfe])])
    invalid(()=>x.receberWebhook(assinar(e,e.ocorridoEm,raw),e.ocorridoEm));
  assert.equal(x.resumoFixture().eventosUnicos,0);
});
test('estorno/contestação revoga acesso e um sucesso atrasado nunca ressuscita',()=>{
  for(const tipo of ['estorno_fixture','contestacao_fixture']){
    const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio);
    enviar(x,ev(r,'p','pago_fixture',inicio+100));
    enviar(x,ev(r,'r',tipo,inicio+200));
    enviar(x,ev(r,'p2','pago_fixture',inicio+300));
    let o=x.consultar(t1,r.intencaoId,inicio+301);
    assert.equal(o.estado,'revogado_fixture');assert.equal(o.acessoSimulado,false);gates(o);
    assert.equal(x.resumoFixture().confirmadasFixture,0);assert.equal(x.resumoFixture().revogadasFixture,1);
  }
});
test('estorno recebido antes da captura e fora de ordem não resulta em concessão',()=>{
  const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio);
  enviar(x,ev(r,'r','estorno_fixture',inicio+200));
  enviar(x,ev(r,'p','pago_fixture',inicio+100),inicio+300);
  const o=x.consultar(t1,r.intencaoId,inicio+301);
  assert.equal(o.estado,'revogado_fixture');assert.equal(o.acessoSimulado,false);gates(o);
});
test('falha/cancelamento e captura contraditórias, em ambas ordens, exigem conciliação',()=>{
  for(const segundo of ['falha_fixture','cancelado_fixture'])for(const inverso of [false,true]){
    const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio);
    const a=ev(r,'p','pago_fixture',inicio+200),b=ev(r,'f',segundo,inicio+100);
    for(const e of (inverso?[a,b]:[b,a]))enviar(x,e,inicio+300);
    const o=x.consultar(t1,r.intencaoId,inicio+301);
    assert.equal(o.estado,'revisao_necessaria_fixture');assert.equal(o.acessoSimulado,false);gates(o);
  }
});
test('captura tardia no limite da sessão não concede acesso nem dispara outro pagamento',()=>{
  const {x,geradas}=fixture(),r=x.iniciar(t1,pedido(),inicio);
  enviar(x,ev(r,'late','pago_fixture',limite));
  const o=x.consultar(t1,r.intencaoId,limite+1);assert.equal(o.estado,'revisao_necessaria_fixture');
  assert.equal(o.acessoSimulado,false);invalid(()=>x.iniciar(t1,pedido('b'),limite+2),'conciliacao_pendente');
  assert.equal(x.iniciar(t1,pedido(),limite+2).intencaoId,r.intencaoId);
  assert.equal(geradas(),1);gates(o);
});
test('falha/cancelamento confirmado permite novo gesto explícito; operação antiga não vira novo checkout',()=>{
  for(const tipo of ['falha_fixture','cancelado_fixture']){
    const {x,geradas}=fixture(),r=x.iniciar(t1,pedido('a'),inicio);
    enviar(x,ev(r,'f',tipo,inicio+100));
    const antigo=x.iniciar(t1,pedido('a'),inicio+101);assert.equal(antigo.intencaoId,r.intencaoId);
    const b=x.iniciar(t1,pedido('b'),inicio+102);assert.notEqual(b.intencaoId,r.intencaoId);
    assert.equal(geradas(),2);gates(b);
    enviar(x,ev(r,'tardio','pago_fixture',inicio+103));
    assert.equal(x.consultar(t1,r.intencaoId,inicio+104).estado,'revisao_necessaria_fixture');
    enviar(x,ev(b,'novo','pago_fixture',inicio+105));
    assert.equal(x.resumoFixture().confirmadasFixture,1);gates(x.resumoFixture());
  }
});
test('IDs de eventos distintos com mesmo sucesso não multiplicam direito simulado',()=>{
  const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio);
  enviar(x,ev(r,'p1','pago_fixture',inicio+100));
  enviar(x,ev(r,'p2','pago_fixture',inicio+101));
  assert.equal(x.resumoFixture().eventosUnicos,2);assert.equal(x.resumoFixture().confirmadasFixture,1);gates(x.resumoFixture());
});
test('gerador de intenção duplicado falha sem gravar nova operação ou revelar titular',()=>{
  const {x}=fixture([oferta],()=> 'fixture-intencao-mesma');
  x.iniciar(t1,pedido(),inicio);
  invalid(()=>x.iniciar(t2,pedido(),inicio));
  assert.equal(x.resumoFixture().intencoes,1);gates(x.resumoFixture());
});
test('retrocesso do relógio não apresenta confirmação futura nem muda intenção',()=>{
  const {x}=fixture(),r=x.iniciar(t1,pedido(),inicio);enviar(x,ev(r));
  invalid(()=>x.consultar(t1,r.intencaoId,inicio+99));
  invalid(()=>x.iniciar(t1,pedido('b'),inicio+99));
  assert.equal(x.resumoFixture().intencoes,1);gates(x.resumoFixture());
});
test('configuração é copiada, armazenamento é efêmero, nenhum token/provedor/PII no DTO',()=>{
  const input={...oferta};const {x}=fixture([input]);input.valorMenor=1;
  const r=x.iniciar(t1,pedido(),inicio);assert.equal(r.valorMenorFixture,1234);gates(r);
  const {x:y}=fixture([oferta]);invalid(()=>y.consultar(t1,r.intencaoId,inicio),'indisponivel');
  assert.equal(y.resumoFixture().intencoes,0);gates(y.resumoFixture());
});
test('conciliação histórica A bloqueia C mesmo após B terminal; retries preservados e B não é cancelada',()=>{
  const {x,geradas}=fixture(),a=x.iniciar(t1,pedido('a'),inicio);
  enviar(x,ev(a,'a-f','falha_fixture',inicio+100));
  const b=x.iniciar(t1,pedido('b'),inicio+101);
  enviar(x,ev(a,'a-p','pago_fixture',inicio+102));
  invalid(()=>x.iniciar(t1,pedido('c'),inicio+103),'conciliacao_pendente');
  assert.equal(x.consultar(t1,b.intencaoId,inicio+103).estado,'pendente_fixture');
  enviar(x,ev(b,'b-f','falha_fixture',inicio+104));
  invalid(()=>x.iniciar(t1,pedido('c'),inicio+105),'conciliacao_pendente');
  assert.equal(x.iniciar(t1,pedido('b'),inicio+106).estado,'falhou_fixture');
  assert.equal(x.iniciar(t1,pedido('a'),inicio+106).estado,'revisao_necessaria_fixture');
  assert.equal(geradas(),2);assert.equal(x.resumoFixture().intencoes,2);
  enviar(x,ev(a,'a-r','estorno_fixture',inicio+107));
  const c=x.iniciar(t1,pedido('c'),inicio+108);
  assert.notEqual(c.intencaoId,b.intencaoId);assert.equal(geradas(),3);gates(c);
});
