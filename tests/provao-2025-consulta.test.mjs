import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const p=new URL('../bases/provao-paulista/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name,p),'utf8'));
const cur=read('2025-v1-consulta.json');
const next=read('2026-v1-consulta.json');
const refs=new Map(cur.referencias.map(r=>[r.id,r]));
test('2025 consulta contém 536 referências em 12 cadernos sem duplicar posição, nem misturar 2026',()=>{
 assert.equal(cur.edicao,2025); assert.equal(cur.ingresso_do_edital,2026); assert.equal(cur.edital,'SEED2503');
 assert.equal(cur.estado,'consulta_documental');
 assert.equal(cur.referencias.length,536); assert.equal(refs.size,536);
 assert.equal(Object.keys(cur.cadernos).length,12);
 for(const [id,d] of Object.entries(cur.cadernos)){
  assert.ok(id.startsWith('provao-sp-2025-seed2503-'));
  assert.ok(d.prova.includes('/SEED2503/') && d.fonte_gabarito_publicado_sem_confirmacao_final.includes('/SEED2503/'));
  assert.equal(d.correcao_habilitada,false);
  const hits=cur.referencias.filter(r=>r.caderno_id===id);
  const exc=cur.posicoes_excluidas.filter(e=>e.caderno_id===id);
  assert.equal(hits.length,d.referencias_documentais);
  assert.deepEqual([...hits,...exc].map(r=>r.posicao_publica).sort((a,b)=>a-b), Array.from({length:d.posicoes_fisicas},(_,i)=>i+1));
 }
 const id201='provao-sp-2025-seed2503-serie2-principal-v1-d1-c201';
 assert.ok(cur.cadernos[id201] && cur.referencias.some(r=>r.caderno_id===id201));
 assert.ok(!Object.keys(next.cadernos).some(id=>id.endsWith('-c201')));
 assert.equal(cur.cadernos[id201].ingresso_desta_serie_documentado,null);
 assert.notEqual(cur.cadernos[id201].data_prevista_no_edital,cur.cadernos[id201].rotulo_literal_na_chave);
});
test('anulações não se propagam para Extra; exclusão preventiva não vira anulação',()=>{
 const cut=Object.fromEntries(cur.posicoes_excluidas.map(x=>[x.caderno_id.split('-').at(-1)+'-'+x.posicao_publica,x.motivo_documental]));
 assert.deepEqual(cut,{'c251-5':'anulacao_explicita_no_parecer','c251-34':'anulacao_explicita_no_parecer',
  'c301-42':'exclusao_preventiva_efeito_final_nao_explicitado','c301-47':'exclusao_preventiva_parecer_indica_sem_resposta_valida'});
 for(const x of cur.posicoes_excluidas) assert.ok(!cur.referencias.some(r=>r.caderno_id===x.caderno_id && r.posicao_publica===x.posicao_publica));
 assert.ok(refs.has('provao-sp-2025-seed2503-serie2-extra-v1-d2-c261-q05'));
 assert.match(cur.aviso,/não confirma a versão integral pós-recursos/);
});
test('50 textos-base e 133 vínculos fechados, idioma documentado ou ausente',()=>{
 const contexts=Object.entries(cur.grupos_contexto);
 assert.equal(contexts.length,50);
 let edge=0;
 for(const [id,g] of contexts) {
  assert.ok(cur.cadernos[g.caderno_id]);
  assert.ok(g.referencias_ids.length>0);
  for(const qid of g.referencias_ids){
   const q=refs.get(qid);
   assert.ok(q && q.caderno_id===g.caderno_id && q.grupos_contexto_ids.includes(id));
   edge++;
  }
 }
 assert.equal(edge,133);
 const cnt=cur.referencias.reduce((n,r)=>n+r.grupos_contexto_ids.length,0);
 assert.equal(cnt,133);
 assert.ok(cur.referencias.every(r=>r.grupos_contexto_ids.every(id=>cur.grupos_contexto[id].referencias_ids.includes(r.id))));
 assert.ok(cur.referencias.some(r=>r.grupos_contexto_ids.length===2));
 assert.ok(cur.referencias.every(r=>r.idioma_documentado===null || r.idioma_documentado==='en'));
});
test('consulta não contém nota, chave de resposta, conteúdo, identificação ou permissão de pontuar',()=>{
 const keys=['caderno_id','grupos_contexto_ids','id','idioma_documentado','pagina_fisica','posicao_publica','rotulos_sugeridos'];
 for(const r of cur.referencias){
  assert.deepEqual(Object.keys(r).sort(),keys);
  assert.deepEqual(Object.keys(r.rotulos_sugeridos),['disciplina']);
  assert.ok(r.pagina_fisica>0 && r.pagina_fisica<=cur.cadernos[r.caderno_id].paginas_pdf);
 }
 for(const g of Object.values(cur.grupos_contexto)) assert.deepEqual(Object.keys(g).sort(),['caderno_id','pagina_fisica_inicio','referencias_ids']);
 assert.ok(!/Edital%20-%20Recursos|arquivo_nominal|cpf|conteudo_incluido|resposta_correta/i.test(JSON.stringify(cur)));
});
