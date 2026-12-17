import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const url=new URL('../bases/provao-paulista/',import.meta.url);
const read=nome=>JSON.parse(readFileSync(new URL(nome,url),'utf8'));
const base=read('2026-v1-consulta.json');
const s=read('2026-v1-matematica-serie1-tags-sugeridas.json');
const index=new Map(base.referencias.map(x=>[x.id,x]));
test('24 sugestões da 1ª série reconciliam com referências já consultáveis',()=>{
 assert.deepEqual([s.edicao,s.serie,s.dia,s.versao],[2026,1,2,1]);
 assert.deepEqual(s.cobertura,{posicoes_documentais_revisadas:36,com_filtro_sugerido:24,sem_folha_publicada:12,habilidades_sugeridas:13});
 assert.equal(s.referencias.length,24);
 assert.equal(new Set(s.referencias.map(x=>x.referencia_id)).size,24);
 const tags=new Set(s.habilidades_sugeridas.map(x=>x.id));
 assert.equal(tags.size,13);
 for(const t of s.referencias){
  const item=index.get(t.referencia_id);
  assert.ok(item && tags.has(t.habilidade_sugerida_id));
  const c=base.cadernos[item.caderno_id];
  assert.deepEqual([c.serie,c.dia,c.versao,c.correcao_habilitada],[1,2,1,false]);
  assert.equal(c.aplicacao,{'151':'principal','161':'extra'}[c.codigo]);
  assert.equal(item.rotulos_sugeridos.disciplina,'Matemática');
  assert.ok(item.posicao_publica>=1 && item.posicao_publica<=18);
 }
});
test('11 folhas usam pares; extremo, desigualdade e ramos vazios não se confundem',()=>{
 const tally=new Map();
 for(const t of s.referencias) tally.set(t.habilidade_sugerida_id, (tally.get(t.habilidade_sugerida_id)||0)+1);
 assert.equal([...tally.values()].filter(n=>n===2).length,11);
 assert.equal([...tally.values()].filter(n=>n===1).length,2);
 const ext=s.referencias.filter(x=>x.habilidade_sugerida_id==='mat.funcoes.quadratica.extremo.v1');
 assert.equal(ext.length,2);
 assert.ok(!s.referencias.some(x=>x.referencia_id.endsWith('c151-q16')||x.referencia_id.endsWith('c161-q04')));
 const ramos=s.referencias.filter(x=>x.habilidade_sugerida_id==='mat.estatistica.ramos-folhas.extremo-observado.v1');
 assert.deepEqual(ramos.map(x=>x.variante_editorial),['maior_valor_com_folha','menor_valor_com_folha']);
});
test('arquivo só aponta para metadados, não resultados ou itens em quarentena',()=>{
 assert.equal(s.base_consulta,'2026-v1-consulta.json');
 assert.equal(s.estado,'consulta_documental_com_sugestoes_editoriais_sem_validacao_docente');
 assert.match(s.aviso,/preliminares/);
 assert.equal(s.correcao_habilitada,false);
 assert.ok(!/https?:\/\/|\.pdf|c201|c000/.test(JSON.stringify(s)));
 for(const x of s.referencias) assert.deepEqual(Object.keys(x).sort(),['habilidade_sugerida_id','referencia_id','variante_editorial']);
 for(const x of s.habilidades_sugeridas) assert.deepEqual(Object.keys(x).sort(),['criterio_de_exclusao','criterio_de_inclusao','id','rotulo']);
});
