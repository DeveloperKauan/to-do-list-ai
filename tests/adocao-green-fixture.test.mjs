import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bank} from '../prepara/demo.js';
import {state,REVISAO_DEMO} from '../prepara/state.js';
import {DIAS_PLANO} from '../prepara/plano-semanal.js';
// O módulo original é servido na raiz HTTP para compartilhar o MESMO state.js
// do app. O ensaio Node usa os bytes exatos e resolve esses dois imports.
const cliente=readFileSync(new URL('./adocao-green-client.js',import.meta.url),'utf8')
  .replace("'./state.js'",JSON.stringify(new URL('../prepara/state.js',import.meta.url).href))
  .replace("'./plano-semanal.js'",JSON.stringify(new URL('../prepara/plano-semanal.js',import.meta.url).href));
const {fotoLocal,validarResumoAdocao}=await import('data:text/javascript,'+encodeURIComponent(cliente));
import {criarNucleoAdocaoGreenFixture,iniciarAdocaoGreenFixture} from './adocao-green-fixture.mjs';
const modo='somente-fixture-adocao-green-v1';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const plano={versao:1,objetivo:'ENEM',semana:DIAS_PLANO.map(dia=>({dia,minutos:25}))};
const item=bank[0].id;
const marca=n=>({historicoId:uid(n),itemId:item,demoRevisao:REVISAO_DEMO});
const pedido=()=>({confirmacaoExplicita:true,plano:structuredClone(plano),marcacoes:[marca(1)]});
const zero={concessoes:0,consumidas:0,revisoes:0};
const uma={concessoes:1,consumidas:1,revisoes:1};
test('projeção da visita: nenhuma resposta, dica, texto, rascunho, tempo ou legado; nulos/duplicados não são marcados',()=>{
  const antes=state.answers,old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>JSON.stringify(plano)}});
    const a=(id,rev=REVISAO_DEMO)=>({historicoId:id,demoRevisao:rev,id:item,choice:0,hint:true,time:100});
    state.answers=[a(uid(1)),a(uid(2)),a(uid(2)),a(uid(3),'antiga'),a(undefined),{...a(uid(4)),choice:99}];
    const bruto=JSON.stringify(state);
    assert.deepEqual(fotoLocal(),{plano,marcacoes:[marca(1)]});
    assert.equal(JSON.stringify(state),bruto);
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(){throw Error('storage indisponível')}}});
    assert.equal(fotoLocal(),null);
  }finally{state.answers=antes;if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage}
});
test('CAS real, consentimento, replay e consulta sem nova escrita, A2 mesma autoridade e B isolado',t=>{
  const l=criarNucleoAdocaoGreenFixture({modo});t.after(()=>l.fechar());
  const antes=l.consulta('origem');assert.equal(antes.situacao,'sem_copia');assert.deepEqual(l.contagens(),zero);
  for(const [c,p] of [['origem',{...pedido(),confirmacaoExplicita:false}],['origem',{...pedido(),titular:'fx-B'}],
      ['origem',{...pedido(),marcacoes:[{...marca(1),choice:0}]}],['outro',pedido()],['segundo',pedido()]])
    assert.throws(()=>l.confirmar(c,p));
  assert.deepEqual(l.contagens(),zero);
  l.confirmar('origem',pedido());
  assert.deepEqual(l.consulta('origem'),{fixture:true,situacao:'confirmada',quantidade:1,objetivo:'ENEM',minutosSemana:175});
  assert.deepEqual(l.consulta('segundo'),{fixture:true,situacao:'apenas_resumo',quantidade:1,objetivo:'ENEM',minutosSemana:175});
  assert.deepEqual(l.consulta('outro'),{fixture:true,situacao:'apenas_resumo',quantidade:0,objetivo:null,minutosSemana:null});
  assert.deepEqual(l.contagens(),uma);l.confirmar('origem',pedido());assert.deepEqual(l.contagens(),uma);
  const alterado=pedido();alterado.plano.semana[0].minutos=26;
  assert.throws(()=>l.confirmar('origem',alterado));assert.deepEqual(l.contagens(),uma);
  assert.throws(()=>validarResumoAdocao({...l.consulta('origem'),operacao:'SENTINELA'}));
  l.revogarOrigem();assert.throws(()=>l.consulta('origem'));assert.throws(()=>l.confirmar('origem',pedido()));
  assert.equal(l.consulta('segundo').quantidade,1);assert.equal(l.consulta('outro').quantidade,0);
  assert.deepEqual(l.contagens(),uma);
});
test('conflito do plano mantém destino/visitante sem consumir a concessão',t=>{
  const l=criarNucleoAdocaoGreenFixture({modo,contaEmConflito:true});t.after(()=>l.fechar());
  const p=pedido(),bruto=JSON.stringify(p),antes=l.consulta('segundo');l.confirmar('origem',p);
  assert.deepEqual(l.consulta('segundo'),antes);assert.equal(JSON.stringify(p),bruto);
  assert.deepEqual(l.consulta('origem'),{fixture:true,situacao:'conflito',quantidade:0,objetivo:'Fuvest',minutosSemana:280});
  assert.deepEqual(l.contagens(),{concessoes:1,consumidas:0,revisoes:0});
  l.confirmar('origem',p);assert.deepEqual(l.contagens(),{concessoes:1,consumidas:0,revisoes:0});
  assert.equal(l.consulta('outro').objetivo,null);
});
test('HTTP fixture opt-in: três loopbacks, leitura fixa e mutação só origem com confirmação',async t=>{
  await assert.rejects(iniciarAdocaoGreenFixture({modo:'producao'}));
  const lab=await iniciarAdocaoGreenFixture({modo});t.after(()=>lab.fechar());
  const {origem,segundo,outro}=lab.urls;
  const consultar=async u=>{const r=await fetch(u+'/qa/adocao/situacao');assert.equal(r.status,200);return r.json()};
  const confirmar=(u,origin,p)=>fetch(u+'/qa/adocao/confirmar',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(p)});
  assert.equal((await fetch(origem+'/')).status,200);
  assert.equal((await fetch(outro+'/')).status,404);
  assert.equal((await fetch(origem+'/tests/adocao-green-fixture.mjs')).status,404);
  assert.equal((await consultar(origem)).situacao,'sem_copia');
  for(const [u,o,p,status] of [[origem,segundo,pedido(),403],[segundo,segundo,pedido(),404],
     [origem,origem,{...pedido(),confirmacaoExplicita:false},400]]){
    const r=await confirmar(u,o,p);assert.equal(r.status,status);await r.text();
  }
  assert.deepEqual(lab.contagens(),zero);
  const r=await confirmar(origem,origem,pedido());assert.equal(r.status,204);await r.text();
  assert.equal((await consultar(origem)).situacao,'confirmada');
  assert.equal((await consultar(segundo)).quantidade,1);assert.equal((await consultar(outro)).quantidade,0);
  assert.deepEqual(lab.contagens(),uma);lab.revogarOrigem();
  assert.equal((await fetch(origem+'/qa/adocao/situacao')).status,400);
  assert.equal((await consultar(segundo)).quantidade,1);assert.deepEqual(lab.contagens(),uma);
});
