import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const p=new URL('../bases/provao-paulista/',import.meta.url);
const cur=JSON.parse(readFileSync(new URL('2024-v1-consulta.json',p),'utf8'));
const refs=new Map(cur.referencias.map(r=>[r.id,r]));
test('os 12 V1 de 2024 retêm 540 referências sem tratar essas posições como edição toda',()=>{
 assert.equal(cur.edicao,2024); assert.equal(cur.edital,'SEED2405');
 assert.equal(cur.ingresso_do_edital,null);
 assert.equal(cur.estado,'consulta_documental'); assert.equal(cur.referencias.length,540); assert.equal(refs.size,540);
 assert.equal(Object.keys(cur.cadernos).length,12); assert.equal(cur.posicoes_excluidas.length,0);
 for(const [id,d] of Object.entries(cur.cadernos)){
  assert.ok(id.startsWith('provao-sp-2024-seed2405-') && d.prova.includes('/SEED2405/'));
  assert.ok(d.fonte_gabarito_publicado_sem_confirmacao_final.includes('/SEED2405/'));
  assert.equal(d.correcao_habilitada,false); assert.equal(d.ingresso_desta_serie_documentado,null);
  const items=cur.referencias.filter(r=>r.caderno_id===id);
  assert.equal(items.length,d.referencias_documentais);
  assert.deepEqual(items.map(r=>r.posicao_publica).sort((a,b)=>a-b),Array.from({length:d.posicoes_fisicas},(_,i)=>i+1));
 }
 assert.match(cur.aviso,/não equivale a ausência de anulações definitivas/);
});
test('cronograma de outubro e rótulos literais de novembro não se contaminam',()=>{
 const a=cur.cadernos['provao-sp-2024-seed2405-serie3-principal-v1-d1-c301'];
 const b=cur.cadernos['provao-sp-2024-seed2405-serie3-principal-v1-d2-c351'];
 assert.deepEqual([a.data_prevista_no_edital,a.rotulo_literal_na_chave],['2024-10-30','30.11.2024']);
 assert.deepEqual([b.data_prevista_no_edital,b.rotulo_literal_na_chave],['2024-10-31','31.11.2024']);
 assert.match(cur.nota_de_datas,/literal impossível/);
});
test('40 vínculos colectivos geram 105 arestas sem crianças órfãs ou mistura de provas',()=>{
 const ctx=Object.entries(cur.grupos_contexto);
 assert.equal(ctx.length,40);
 let edges=0;
 for (const [id,g] of ctx) {
  const d=cur.cadernos[g.caderno_id];
  assert.ok(d && g.pagina_fisica_inicio>=1 && g.pagina_fisica_inicio<=d.paginas_pdf);
  for(const i of g.referencias_ids){
   const item=refs.get(i);
   assert.ok(item && item.caderno_id===g.caderno_id && item.grupos_contexto_ids.includes(id)); edges++;
  }
 }
 assert.equal(edges,105);
 assert.equal(cur.referencias.reduce((n,r)=>n+r.grupos_contexto_ids.length,0),105);
 assert.ok(cur.referencias.every(x=>x.grupos_contexto_ids.every(g=>cur.grupos_contexto[g].referencias_ids.includes(x.id))));
});
test('o lote é apenas consulta, sem atribuição oficial de disciplina ou conteúdo',()=>{
 for(const q of cur.referencias){
  assert.deepEqual(Object.keys(q).sort(),['caderno_id','grupos_contexto_ids','id','idioma_documentado','pagina_fisica','posicao_publica','rotulos_sugeridos']);
  assert.deepEqual(Object.keys(q.rotulos_sugeridos),['disciplina']);
  assert.ok(q.idioma_documentado===null || q.idioma_documentado==='en');
 }
 assert.match(cur.aviso,/disciplina sugerido por IA/);
 assert.ok(!/cpf|resposta_correta|enunciado":/i.test(JSON.stringify(cur)));
});
