import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,createContext} from 'node:vm';
import {criarRevisaoFixture} from './provao-revisao-fixture.mjs';

// Executar somente as funções puras do JavaScript EXATO que será servido
// (antes do transporte/DOM); nenhuma lógica de validação é reimplementada.
const fonte=readFileSync(new URL('./provao-revisao-fixture.js',import.meta.url),'utf8');
const corte='async function json(url)';
assert.equal(fonte.split(corte).length,2);
function guard(comTags){
  const ctx=createContext({});
  new Script(fonte.split(corte)[0]+`
    comEtiquetas=${comTags};campos=comEtiquetas?camposComEtiquetas:camposBase;
    globalThis.guards={validarFicha,validarBusca,validarResumo};
  `).runInContext(ctx);
  return ctx.guards;
}
const C101='provao-sp-2026-seed2602-serie1-principal-v1-d1-c101';
const negar=(g,f)=>assert.throws(()=>g.validarFicha(f),/Fotografia incompatível/);

test('todos os DTO do snapshot fictício preservam o contrato nos dois modos',()=>{
  for(const comTags of [false,true]){
    const r=criarRevisaoFixture(comTags),g=guard(comTags);g.validarResumo(r.resumo);
    let cursor=0,paginas=0;const ids=new Set();
    for(;;){const b=r.buscar({cursor});g.validarBusca(b,cursor);paginas++;
      for(const f of b.itens){assert.ok(!ids.has(f.id));ids.add(f.id)}
      if(b.proximo===null)break;cursor=b.proximo;
    }
    assert.equal(paginas,176);assert.equal(ids.size,2107);
  }
});
test('estado exige tipo e mídia coerentes, distinguindo declaração zero de não projeção',()=>{
  for(const comTags of [false,true]){
    const r=criarRevisaoFixture(comTags),g=guard(comTags);
    const candidata=r.previsualizar(C101+'-q01').ficha,reserva=r.previsualizar(C101+'-q04').ficha,
      sem=r.buscar({filtros:{estado:['consulta_sem_projecao']}}).itens[0];
    [candidata,reserva,sem].forEach(g.validarFicha);
    for(const f of [
      {...candidata,tipoConteudo:null},{...candidata,vinculosMidiaDeclarados:null},
      {...reserva,tipoConteudo:'texto_conferido'},{...reserva,vinculosMidiaDeclarados:null},{...reserva,vinculosMidiaDeclarados:1},
      {...sem,tipoConteudo:'texto_conferido'},{...sem,vinculosMidiaDeclarados:0}
    ])negar(g,f);
  }
});
test('etiqueta e faceta devem ser pares exatos do manifesto artificial, nem texto nem código livre',()=>{
  const r=criarRevisaoFixture(true),g=guard(true),b=r.buscar({}),f=b.itens[0];
  assert.equal(f.id,C101+'-q01');g.validarFicha(f);g.validarBusca(b,0);
  for(const a of [{codigo:'lp.inventado',rotulo:'SENTINELA PRIVADO'},
    {codigo:'lp.compreensao-textual',rotulo:'SENTINELA PRIVADO'},
    {codigo:'bio.ecologia',rotulo:'Ecologia'}]){
    const x={...f,etiquetas:{...f.etiquetas,assuntos:[a]}};
    negar(g,x);
    const z={...b,itens:[x,...b.itens.slice(1)],facetas:{...b.facetas,codigoAssunto:[
      ...b.facetas.codigoAssunto.filter(v=>v.valor!==a.codigo),{valor:a.codigo,rotulo:a.rotulo,total:1}]}};
    assert.throws(()=>g.validarBusca(z,0),/Fotografia incompatível/);
  }
  negar(g,{...f,etiquetas:{...f.etiquetas,publicavel:true}});
  negar(g,{...f,etiquetas:{...f.etiquetas,modo:'projecao_privada_declarada'}});
});
