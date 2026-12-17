import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const dados = new URL('../bases/provao-paulista/', import.meta.url);
const base = JSON.parse(readFileSync(new URL('2026-v1-consulta.json', dados), 'utf8'));
const lote = JSON.parse(readFileSync(new URL('2026-v1-matematica-serie3-tags-sugeridas.json', dados), 'utf8'));
const porId = new Map(base.referencias.map(r => [r.id, r]));
const tags = new Set(lote.habilidades_sugeridas.map(t => t.id));
const joined = lote.referencias.map(r => ({...r, source: porId.get(r.referencia_id)}));

test('suplemento aditivo reconcilia com 15 IDs conhecidos, 9 folhas e aplicações separadas', () => {
  assert.equal(lote.base_consulta, '2026-v1-consulta.json');
  assert.deepEqual([lote.edicao, lote.serie, lote.dia, lote.versao], [2026, 3, 2, 1]);
  assert.equal(joined.length, 15);
  assert.equal(new Set(joined.map(r=>r.referencia_id)).size, 15);
  assert.equal(tags.size, 9);
  assert.equal(new Set(joined.map(r=>r.habilidade_sugerida_id)).size, tags.size);
  assert.ok(joined.every(r => r.source && tags.has(r.habilidade_sugerida_id)));
  for (const r of joined) {
    const c = base.cadernos[r.source.caderno_id];
    assert.deepEqual([c.serie,c.dia,c.versao,r.source.rotulos_sugeridos.disciplina], [3,2,1,'Matemática']);
    assert.ok(r.source.posicao_publica>=1 && r.source.posicao_publica<=18);
    assert.ok(r.source.pagina_fisica>=3);
    assert.ok(['351','361'].includes(c.codigo));
    assert.equal(c.aplicacao,c.codigo==='351'?'principal':'extra');
    assert.equal(c.correcao_habilitada,false);
  }
  assert.equal(joined.filter(r=>base.cadernos[r.source.caderno_id].codigo==='351').length, 6);
  assert.equal(joined.filter(r=>base.cadernos[r.source.caderno_id].codigo==='361').length, 9);
});
test('reuso encontra duas variantes da habilidade; posição ambígua não é promovida', () => {
  const achou=joined.filter(r=>r.habilidade_sugerida_id==='mat.estatistica.media-ponderada-comparar.v1');
  assert.deepEqual(achou.map(r=>r.variante_editorial),['pesos_por_frequencia','pesos_por_criterio']);
  assert.ok(!joined.some(r=>r.referencia_id.endsWith('c351-q04')));
  assert.ok(!joined.some(r=>r.referencia_id.endsWith('c351-q12')));
  assert.equal(lote.cobertura.sem_folha_publicada,21);
});
test('consulta continua sem exercício, habilidade oficial, chaves ou arquivo de prova no suplemento', () => {
  assert.equal(base.estado,'consulta_documental');
  assert.equal(lote.estado,'consulta_documental_com_sugestoes_editoriais_sem_validacao_docente');
  assert.equal(lote.correcao_habilitada,false);
  assert.match(lote.aviso,/preliminares/);
  assert.ok(joined.every(r=>!/-c(?:201|000)-/.test(r.referencia_id)));
  assert.deepEqual(Object.keys(lote).sort(), [
    'aviso','base_consulta','base_consulta_revisao','cobertura','correcao_habilitada','dia','disciplina','edicao',
    'estado','habilidades_sugeridas','prova','referencias','schema','serie','versao'
  ].sort());
  for (const r of lote.referencias) assert.deepEqual(Object.keys(r).sort(),['habilidade_sugerida_id','referencia_id','variante_editorial']);
  for (const t of lote.habilidades_sugeridas) assert.deepEqual(Object.keys(t).sort(),['criterio_de_exclusao','criterio_de_inclusao','id','rotulo']);
  assert.ok(!/https?:\/\/|\.pdf/.test(JSON.stringify(lote.referencias)));
});
