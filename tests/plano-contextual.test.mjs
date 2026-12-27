import test from 'node:test';
import assert from 'node:assert/strict';
import {home,contextoPlano} from '../prepara/ui.js';
import {dashboard} from '../prepara/workspace.js';
import {state,fresh,diagnostic} from '../prepara/state.js';
import {lerPlano,validarPlanoSemanal,DIAS_PLANO,CHAVE_PLANO_SEMANAL,OBJETIVOS_PLANO} from '../prepara/plano-semanal.js';

const plano=(objetivo,minutos)=>validarPlanoSemanal({versao:1,objetivo,semana:DIAS_PLANO.map(dia=>({dia,minutos}))});
const leitura=(p)=>lerPlano({getItem(k){assert.equal(k,CHAVE_PLANO_SEMANAL);return JSON.stringify(p);},setItem(){throw Error('não gravar');}});
const bloco=(html)=>html.match(/<div class="row" data-contexto-plano[^>]*>[\s\S]*?<\/div>/)?.[0]??'';

test('somente objetivo local existente; consulta mapeada por exame exato, zero não significa ausência',()=>{
  for(const objetivo of OBJETIVOS_PLANO){
    const p=leitura(plano(objetivo,0)),html=contextoPlano(p);
    assert.ok(html.includes('Objetivo local: '+objetivo));
    assert.ok(html.includes('0 min planejados por semana'));
    assert.ok(html.includes('O plano não muda os oito exemplos'));
    const destinos=[...html.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(destinos,objetivo==='ENEM'?['questoes']:objetivo==='Provão Paulista'?['questoes/provao']:[]);
    assert.equal(bloco(home(false,false,false,[],p)),html);
    assert.ok(home(false,false,false,[],p).includes('href="#diagnostico">Experimentar agora'));
  }
});

test('plano ausente ou leitura inconclusiva não vira objetivo/consulta nem inicia atividade',()=>{
  const ausente=lerPlano({getItem:()=>null});
  const invalido=lerPlano({getItem:()=>'{invalido'});
  assert.equal(contextoPlano(ausente,true),'');
  assert.equal(contextoPlano(invalido),'');
  const aviso=contextoPlano(invalido,true);
  assert.ok(aviso.includes('Não foi possível ler o plano'));
  assert.ok(aviso.includes('href="#planejar"'));
  assert.ok(!aviso.includes('Objetivo local:')&&!aviso.includes('href="#questoes'));
  assert.equal(bloco(home(false,false,false,[],invalido)),'');
  Object.assign(state,fresh());
  assert.equal(bloco(dashboard(false,ausente)),'');
  assert.equal(bloco(dashboard(false,invalido)),aviso);
});

test('editar preferência mantém o primeiro rascunho e ação principal; troca só consulta secundária',()=>{
  Object.assign(state,fresh());
  state.drafts['exam:'+diagnostic[0].id]={choice:1,hint:true};
  const antes=JSON.stringify(state);
  const a=leitura(plano('Provão Paulista',25)),b=leitura(plano('ENEM',40));
  const original=dashboard(false,a),nova=dashboard(false,b);
  assert.ok(bloco(original).includes('href="#questoes/provao"'));
  assert.ok(bloco(nova).includes('href="#questoes"')&&!bloco(nova).includes('href="#questoes/provao"'));
  for(const html of [original,nova,home(true,true,true,[],b)])assert.ok(html.includes('href="#diagnostico">Retomar primeira questão'));
  const foco=original.slice(original.indexOf('<section class="focus'),original.indexOf('<aside class="stack">'));
  assert.equal(foco,nova.slice(nova.indexOf('<section class="focus'),nova.indexOf('<aside class="stack">')));
  assert.equal(JSON.stringify(state),antes);
});
