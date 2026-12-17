import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const url = new URL('../bases/provao-paulista/', import.meta.url);
const read = nome => JSON.parse(readFileSync(new URL(nome,url),'utf8'));
const b=read('2026-v1-consulta.json');
const s=read('2026-v1-matematica-serie2-tags-sugeridas.json');
const r=new Map(b.referencias.map(x=>[x.id,x]));

test('onze associações em seis folhas, só V1 251 e 261 da segunda série',()=>{
 const tags=new Set(s.habilidades_sugeridas.map(x=>x.id));
 assert.equal(tags.size,6);
 assert.equal(s.referencias.length,11);
 assert.equal(new Set(s.referencias.map(x=>x.referencia_id)).size,11);
 assert.deepEqual([s.edicao,s.serie,s.dia,s.versao],[2026,2,2,1]);
 for(const x of s.referencias) {
  const item=r.get(x.referencia_id);
  assert.ok(item && tags.has(x.habilidade_sugerida_id));
  const doc=b.cadernos[item.caderno_id];
  assert.deepEqual([doc.serie,doc.dia,doc.versao,doc.correcao_habilitada],[2,2,1,false]);
  assert.equal(doc.aplicacao, {'251':'principal','261':'extra'}[doc.codigo]);
  assert.equal(item.rotulos_sugeridos.disciplina,'Matemática');
  assert.ok(item.posicao_publica>=1 && item.posicao_publica<=18);
 }
 assert.deepEqual(s.cobertura,{posicoes_documentais_revisadas:36,com_filtro_sugerido:11,sem_folha_publicada:25,habilidades_sugeridas:6});
});
test('sugestões não confundem aumento absoluto, porcentagem aninhada e projeção',()=>{
 const tally=Object.create(null);
 for(const x of s.referencias) tally[x.habilidade_sugerida_id]=(tally[x.habilidade_sugerida_id]||0)+1;
 assert.equal(tally['mat.estatistica.graficos.variacao-absoluta-extremos.v1'],2);
 assert.equal(tally['mat.razoes.percentuais.partes-aninhadas.v1'],1);
 assert.equal(tally['mat.funcoes.afim.extrapolar-dois-pontos-temporais.v1'],2);
 assert.equal(tally['mat.razoes.percentuais.variacao-relativa.v1'],undefined);
 assert.ok(!s.referencias.some(x=>x.referencia_id.endsWith('c261-q15')));
});
test('metadado aditivo não transporta gabarito, prova em PDF, respostas, edição anterior ou quarentena',()=>{
 assert.equal(s.base_consulta,'2026-v1-consulta.json');
 assert.equal(s.estado,'consulta_documental_com_sugestoes_editoriais_sem_validacao_docente');
 assert.match(s.aviso,/preliminares/);
 assert.equal(s.correcao_habilitada,false);
 assert.ok(!/https?:\/\/|\.pdf/.test(JSON.stringify(s)));
 assert.ok(!s.referencias.some(x=>/2025|c201|c000/.test(x.referencia_id)));
 for(const x of s.referencias) assert.deepEqual(Object.keys(x).sort(),['habilidade_sugerida_id','referencia_id','variante_editorial']);
 for(const t of s.habilidades_sugeridas) assert.deepEqual(Object.keys(t).sort(),['criterio_de_exclusao','criterio_de_inclusao','id','rotulo']);
});
