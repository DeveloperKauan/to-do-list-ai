import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const URLBASE=new URL('../bases/provao-paulista/',import.meta.url);
const read=filename=>JSON.parse(readFileSync(new URL(filename,URLBASE),'utf8'));
const b=read('2025-v1-consulta.json');
const r=new Map(b.referencias.map(x=>[x.id,x]));
const s2=read('2025-v1-matematica-serie2-tags-sugeridas.json');
const s3=read('2025-v1-matematica-serie3-tags-sugeridas.json');
test('só referencia SEED2503 e não ressuscita posição anulada, retida ou fora de Matemática',()=>{
 for(const a of [s2,s3]){
  assert.equal(a.edicao,2025); assert.equal(a.dia,2);
  assert.equal(a.base_consulta,'2025-v1-consulta.json');
  assert.ok(a.referencias.every(x=>x.referencia_id.includes('2025-seed2503')));
  assert.equal(a.referencias.length,new Set(a.referencias.map(x=>x.referencia_id)).size);
  for(const t of a.referencias){
   const q=r.get(t.referencia_id);
   assert.ok(q);
   assert.equal(q.rotulos_sugeridos.disciplina,'Matemática');
   const d=b.cadernos[q.caderno_id];
   assert.deepEqual([d.serie,d.dia,d.versao,d.correcao_habilitada],[a.serie,2,1,false]);
   assert.ok(q.posicao_publica<=18);
   assert.ok(!b.posicoes_excluidas.some(x=>x.caderno_id===q.caderno_id&&x.posicao_publica===q.posicao_publica));
  }
 }
 assert.deepEqual(s2.cobertura,{posicoes_documentais_revisadas:35,com_filtro_sugerido:8,sem_folha_publicada:27,habilidades_sugeridas:5});
 assert.deepEqual(s3.cobertura,{posicoes_documentais_revisadas:36,com_filtro_sugerido:9,sem_folha_publicada:27,habilidades_sugeridas:6});
});
test('correspondência em páginas com números em comum não vira habilidade única, alias ou resposta',()=>{
 const lei=s3.referencias.filter(x=>x.habilidade_sugerida_id==='mat.trigonometria.lei-dos-cossenos.v1');
 assert.equal(lei.length,2);
 assert.notEqual(lei[0].variante_editorial,lei[1].variante_editorial);
 assert.equal(s3.referencias.filter(x=>x.habilidade_sugerida_id==='mat.razoes.percentuais.variacao-relativa.v1').length,2);
 assert.equal(s3.referencias.filter(x=>x.habilidade_sugerida_id==='mat.estatistica.graficos.associar-legenda-setores.v1').length,2);
 assert.ok(s2.referencias.every(x=>!x.referencia_id.endsWith('c251-q05')));
 for(const a of [s2,s3]){
  assert.equal(a.correcao_habilitada,false);
  assert.match(a.aviso,/não confirma versão integral/);
  for(const x of a.referencias)assert.deepEqual(Object.keys(x).sort(),['habilidade_sugerida_id','referencia_id','variante_editorial']);
  assert.ok(!/https?:\/\/|\.pdf|resposta_correta/.test(JSON.stringify(a)));
 }
});
