import test from 'node:test';
import assert from 'node:assert/strict';
import {montarPlanejar} from '../prepara/plano-ui.js';
import {DIAS_PLANO,CHAVE_PLANO_SEMANAL} from '../prepara/plano-semanal.js';

// Nós sintéticos somente para exercitar listeners do módulo real em RAM;
// ordem/foco nativos e layout pertencem ao driver Chromium separado.
function bancada(){
  let focado=null,bruto=null,falhar=false;
  const writes=[],nos=new Map();
  class No{
    constructor(){this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.validity={badInput:false};this.listeners=new Map();this.attrs=new Map();}
    get valueAsNumber(){return this.value===''||this.validity.badInput?NaN:Number(this.value);}
    addEventListener(ev,f){this.listeners.set(ev,f);}
    fire(ev){this.listeners.get(ev)?.({target:this,preventDefault(){}});}
    setAttribute(k,v){this.attrs.set(k,v);}
    removeAttribute(k){this.attrs.delete(k);}
    focus(){focado=this;}
  }
  const raiz={innerHTML:'',querySelector(sel){if(!nos.has(sel))nos.set(sel,new No());return nos.get(sel)}};
  const ant=globalThis.window;
  globalThis.window={scrollTo(){},localStorage:{
    getItem(k){assert.equal(k,CHAVE_PLANO_SEMANAL);return bruto;},
    setItem(k,v){assert.equal(k,CHAVE_PLANO_SEMANAL);writes.push(v);if(falhar)throw Error('sintético');bruto=v;}
  }};
  montarPlanejar(raiz,{objetivoLegado:'Vestibulares',rodadaEmCurso:true,rodadaConcluida:false});
  const el=id=>raiz.querySelector('#plano-'+id),form=el('form'),dias=DIAS_PLANO.map(el);
  const atualizar=()=>form.fire('input'),valores=()=>dias.map(d=>d.value);
  return {raiz,el,form,dias,atualizar,valores,writes,get bruto(){return bruto},get focado(){return focado},
    falhar(){falhar=true},normal(){falhar=false},fechar(){globalThis.window=ant;}};
}

test('primeiro plano: um valor + gesto explícito preenche seis vazios, sem gravar',()=>{
  const b=bancada();
  try{
    assert.ok(b.raiz.innerHTML.includes('id="plano-repetir"'));
    const repetir=b.el('repetir');assert.equal(repetir.disabled,true);
    b.el('objetivo').value='ENEM';b.dias[0].value='25';b.atualizar();
    assert.equal(repetir.disabled,false);repetir.fire('click');
    assert.deepEqual(b.valores(),Array(7).fill('25'));
    assert.equal(b.focado,b.dias[1]);assert.equal(repetir.disabled,true);
    assert.equal(b.el('total').textContent,'2 h 55 min');
    assert.equal(b.el('status').textContent,'Alterações ainda não salvas.');
    assert.equal(b.bruto,null);assert.deepEqual(b.writes,[]);
  }finally{b.fechar();}
});
test('não sobrescrever zero/valor escolhido ou edição inválida; segunda inválida e gesto avulso são no-op',()=>{
  const b=bancada();
  try{
    const repetir=b.el('repetir');b.dias[0].value='1.5';b.atualizar();
    assert.equal(repetir.disabled,true);repetir.fire('click');
    assert.deepEqual(b.valores(),['1.5','','','','','','']);
    b.dias[0].value='0';b.dias[1].value='40';b.dias[2].validity.badInput=true;b.dias[4].value='0';b.atualizar();
    assert.equal(repetir.disabled,false);repetir.fire('click');
    assert.deepEqual(b.valores(),['0','40','','0','0','0','0']);
    assert.equal(b.dias[2].validity.badInput,true);
    assert.equal(b.focado,b.dias[3]);assert.equal(repetir.disabled,true);
    assert.deepEqual(b.writes,[]);
  }finally{b.fechar();}
});
test('só submit grava, cancel/releitura preserva valor anterior depois de falha e rascunho preenchido',()=>{
  const b=bancada();
  try{
    b.el('objetivo').value='ENEM';b.dias[0].value='25';b.atualizar();b.el('repetir').fire('click');
    b.dias[6].value='0';b.atualizar();b.form.fire('submit');
    assert.equal(b.writes.length,1);
    const anterior=b.bruto;
    assert.deepEqual(JSON.parse(anterior).semana.map(d=>d.minutos),[25,25,25,25,25,25,0]);
    b.dias[0].value='40';b.dias[1].value='';b.atualizar();b.el('repetir').fire('click');
    assert.deepEqual(b.valores(),['40','40','25','25','25','25','0']);
    assert.equal(b.writes.length,1);
    b.falhar();b.form.fire('submit');
    assert.equal(b.writes.length,2);assert.equal(b.bruto,anterior);
    assert.equal(b.el('status').textContent,'Não foi possível confirmar o plano guardado.');
    assert.equal(b.focado,b.el('cancelar'));assert.deepEqual(b.valores(),['40','40','25','25','25','25','0']);
    b.normal();b.el('cancelar').fire('click');assert.deepEqual(b.valores(),['25','25','25','25','25','25','0']);
    assert.equal(b.writes.length,2);assert.equal(b.el('repetir').disabled,true);
  }finally{b.fechar();}
});
