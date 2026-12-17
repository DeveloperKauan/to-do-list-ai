import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const p=new URL('../bases/provao-paulista/',import.meta.url);
const cur=JSON.parse(readFileSync(new URL('2023-v1-consulta.json',p),'utf8'));
const refs=new Map(cur.referencias.map(r=>[r.id,r]));
test('12 pares oficiais de V1 geram 539 posições de consulta de 540 físicas',()=>{
 assert.equal(cur.edicao,2023); assert.equal(cur.edital,'SEED2303');
 assert.equal(cur.ingresso_do_edital,null);
 assert.equal(cur.estado,'consulta_documental'); assert.equal(cur.referencias.length,539); assert.equal(refs.size,539);
 assert.equal(Object.keys(cur.cadernos).length,12);
 for(const [id,d] of Object.entries(cur.cadernos)){
  assert.ok(id.startsWith('provao-sp-2023-seed2303-') && d.prova.startsWith('https://documento.vunesp.com.br/documento/stream/'));
  assert.ok(d.fonte_gabarito_publicado_sem_confirmacao_final.startsWith('https://documento.vunesp.com.br/documento/stream/'));
  assert.equal(d.correcao_habilitada,false); assert.equal(d.ingresso_desta_serie_documentado,null);
  assert.equal(d.aplicacao,id.includes("-primeira-")?"principal":"reaplicacao");
  const items=cur.referencias.filter(r=>r.caderno_id===id), held=cur.posicoes_excluidas.filter(r=>r.caderno_id===id);
  assert.equal(items.length,d.referencias_documentais);
  assert.deepEqual([...items,...held].map(r=>r.posicao_publica).sort((a,b)=>a-b),Array.from({length:d.posicoes_fisicas},(_,i)=>i+1));
 }
 assert.equal(Object.values(cur.cadernos).filter(d=>d.aplicacao==='reaplicacao').length,6);
});
test('cautela 011 Q48 fica sinalizada, não vira anulação nem se propaga',()=>{
 const id='provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011';
 assert.deepEqual(cur.posicoes_excluidas,[{caderno_id:id,posicao_publica:48,motivo_documental:'cautela_editorial_analito_divergente_nao_anulacao'}]);
 assert.match(cur.aviso,/não por anulação oficial/);
 assert.ok(!refs.has(id+'-q48'));
 assert.ok(refs.has('provao-sp-2023-seed2303-serie1-primeira-v1-d1-c009-q48'));
 assert.ok(refs.has('provao-sp-2023-seed2303-serie2-segunda-v1-d1-c015-q48'));
});
test('datas verificadas de publicação não se atribuem à aplicação',()=>{
 const c=cur.cadernos['provao-sp-2023-seed2303-serie3-primeira-v1-d1-c017'];
 assert.deepEqual([c.data_prevista_no_edital,c.publicacao_do_caderno_no_indice,c.publicacao_da_chave_no_indice,c.rotulo_literal_na_chave],
  [null,'2023-11-30','2023-12-08','2023-11-28']);
 assert.ok(Object.values(cur.cadernos).every(d=>d.data_prevista_no_edital===null));
});
test('28 grupos, 78 vínculos e nenhum conteúdo ou resposta no catálogo',()=>{
 const groups=Object.entries(cur.grupos_contexto);
 assert.equal(groups.length,28);
 let count=0;
 for(const [id,g] of groups){
  assert.ok(cur.cadernos[g.caderno_id]);
  for(const child of g.referencias_ids){
   const r=refs.get(child); assert.ok(r && r.caderno_id===g.caderno_id && r.grupos_contexto_ids.includes(id)); count++;
  }
 }
 assert.equal(count,78);
 assert.equal(cur.referencias.reduce((acc,r)=>acc+r.grupos_contexto_ids.length,0),78);
 assert.ok(cur.referencias.every(r=>r.grupos_contexto_ids.every(g=>cur.grupos_contexto[g].referencias_ids.includes(r.id))));
 for(const r of cur.referencias){
  assert.deepEqual(Object.keys(r).sort(),['caderno_id','grupos_contexto_ids','id','idioma_documentado','pagina_fisica','posicao_publica','rotulos_sugeridos']);
  assert.deepEqual(Object.keys(r.rotulos_sugeridos),['disciplina']);
 }
});
