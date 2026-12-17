import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const mainPath=new URL('../bases/enem/',import.meta.url);
const terms=JSON.parse(readFileSync(new URL('habilidades-inep-2019-2022-2023-azul-consulta.json',mainPath),'utf8'));
const index=new Map();
const scope=['2019','2022','2023'];
for(const y of scope) for(const [d,c] of [[1,1],[2,7]]){
  const mod=await import(new URL(`${y}-regular-d${d}-c${c}/index.mjs`,mainPath));
  for(const item of mod[`carregarEnem${y}D${d}Azul`]()){
    assert.ok(!index.has(item.id));
    index.set(item.id,item);
  }
}
const getArea=(d,n)=>d===1?(n<=45?'LC':'CH'):(n<=135?'CN':'MT');
const own=new Map(terms.referencias.map(x=>[x.id_ref,x]));
test('anti-join de 541 em 553, só cadernos regulares nacionais e código H por área',()=>{
 assert.equal(index.size,553);
 assert.equal(terms.referencias.length,541); assert.equal(own.size,541);
 assert.equal(Object.keys(terms.fontes_por_area).length,12);
 for(const x of terms.referencias){
  const item=index.get(x.id_ref),f=terms.fontes_por_area[x.fonte_id];
  assert.ok(item && f);
  assert.equal(item.edicao,f.edicao); assert.equal(item.dia,f.dia);
  assert.equal(item.aplicacao,'regular');
  assert.ok(f.fonte_prova.startsWith('https://download.inep.gov.br/'));
  assert.equal(x.fonte_id,`${item.edicao}-${x.area_matriz}`);
  assert.equal(f.caderno,item.dia===1?'C1 Azul impresso':'C7 Azul impresso');
  assert.equal(x.area_matriz,getArea(item.dia,Number(item.numero)));
  assert.equal(x.area_matriz,f.area_matriz);
  assert.match(x.codigo_habilidade,/^H(?:[1-9]|[12][0-9]|30)$/);
  assert.ok(Number.isInteger(f.codigo_prova));
  assert.equal(item.correcao,'pendente');
  assert.equal(item.classificacao,'sugerida');
 }
 assert.equal([...index.keys()].filter(k=>!own.has(k)).length,12);
});
test('posição em LC não cola idiomas e anulações continuam fora; 2022/141 é ausência sem anular',()=>{
 for(const y of scope){
  const en=`enem-${y}-regular-d1-c1-q1-en`, es=`enem-${y}-regular-d1-c1-q1-es`;
  assert.ok(index.has(en)&&index.has(es));
  assert.equal(index.get(en).idioma,'Inglês');
  assert.equal(index.get(es).idioma,'Espanhol');
  assert.notEqual(own.get(en)?.id_ref,own.get(es)?.id_ref);
 }
 for(const k of ['enem-2022-regular-d2-c7-q157','enem-2023-regular-d2-c7-q164']){
  assert.ok(!own.has(k) && !index.has(k));
 }
 assert.ok(index.has('enem-2022-regular-d2-c7-q141'));
 assert.ok(!own.has('enem-2022-regular-d2-c7-q141'));
});
test('suplemento minimizado não exporta tabela de itens, dados de pessoa ou flags de domínio',()=>{
 assert.equal(terms.correcao_habilitada,false);
 assert.equal(terms.diagnostico_habilitado,false);
 assert.equal(terms.estado,'consulta_documental_sem_correcao');
 assert.match(terms.fonte.url,/github.com\/inepoficial\/microEnem/);
 assert.ok(terms.avisos.some(x=>x.includes('não demonstram equivalência de bytes')));
 for(const x of terms.referencias)assert.deepEqual(Object.keys(x).sort(),['area_matriz','codigo_habilidade','fonte_id','id_ref']);
 for(const f of Object.values(terms.fontes_por_area))assert.deepEqual(Object.keys(f).sort(),['area_matriz','caderno','codigo_prova','dia','edicao','fonte_prova']);
 assert.ok(!/co_item|resposta_correta|tx_respostas|cpf|nome_aluno|gabarito":/.test(JSON.stringify(terms).toLowerCase()));
});
