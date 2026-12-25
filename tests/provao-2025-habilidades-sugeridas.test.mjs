import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { abrirIndiceProvao } from '../prepara/acervo-provao-indice.js';
import { sugestaoHabilidadeProvao2025 } from '../prepara/provao-2025-habilidades-sugeridas.js';

const origens = [
  [2,'bases/provao-paulista/2025-v1-matematica-serie2-tags-sugeridas.json','ade9362a33353becdc20c04d50a7386569d341f1'],
  [3,'bases/provao-paulista/2025-v1-matematica-serie3-tags-sugeridas.json','e485c6b8d2d16c91efdec5c989a49551797a3983'],
];
const retidos = new Set([1,4,7,8].map(n=>'provao-sp-2025-seed2503-serie3-principal-v1-d2-c351-q'+String(n).padStart(2,'0')));
const docs = origens.map(([serie,path,blob])=>{
  const buffer=readFileSync(new URL('../'+path,import.meta.url));
  const gitBlob=createHash('sha1').update('blob '+buffer.length+'\0').update(buffer).digest('hex');
  assert.equal(gitBlob,blob);
  return {serie,path,blob,gitBlob,doc:JSON.parse(buffer)};
});
const bytes=readFileSync(new URL('../prepara/acervo-provao.json',import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),'f6a063b03b68e2dcffd0832ae7c9be4e380c7d711d103a8ee8947580fa8eefcd');
const indice=abrirIndiceProvao(JSON.parse(bytes));
const referencias=new Map(indice.itens.map(r=>[r.id,r]));
const esperado = new Map();
for(const {serie,path,blob,doc} of docs) {
  assert.equal(doc.serie,serie);assert.equal(doc.dia,2);assert.equal(doc.versao,1);
  assert.equal(doc.disciplina,'Matemática');assert.equal(doc.edicao,2025);
  assert.equal(doc.base_consulta,'2025-v1-consulta.json');
  assert.equal(doc.base_consulta_revisao,'5cf0e83d9e5b4b9ba03ffce65c3238201e8d1037');
  assert.equal(doc.correcao_habilitada,false);
  assert.equal(doc.estado,'consulta_documental_com_sugestoes_editoriais_sem_validacao_docente');
  const labels=new Map(doc.habilidades_sugeridas.map(h=>[h.id,h.rotulo]));
  for(const x of doc.referencias) {
    if(retidos.has(x.referencia_id))continue;
    assert.ok(!esperado.has(x.referencia_id)&&labels.has(x.habilidade_sugerida_id));
    esperado.set(x.referencia_id,{
      referenciaId:x.referencia_id,habilidadeSugeridaId:x.habilidade_sugerida_id,
      rotulo:labels.get(x.habilidade_sugerida_id),qualidadeEditorial:'sugerida_com_apoio_IA_sem_validacao_docente',
      estado:'consulta_documental_sugestao_nao_aplicada',
      origemArquivo:path,origemBlob:blob,baseConsultaRevisao:doc.base_consulta_revisao,
    });
  }
}

test('13 vínculos textuais e 10 rótulos, derivados dos dois blobs de origem',()=>{
  assert.deepEqual(docs.map(x=>x.doc.referencias.length),[8,9]);
  assert.equal(esperado.size,13);
  assert.equal(new Set([...esperado.values()].map(x=>x.habilidadeSugeridaId)).size,10);
  assert.equal(new Set([...esperado.values()].map(x=>x.rotulo)).size,10);
  for(const [id,e] of esperado) {
    const r=referencias.get(id);
    assert.ok(r&&r.edicao===2025&&r.disciplina==='Matemática'&&r.estado==='consulta_documental');
    const s=sugestaoHabilidadeProvao2025(r);
    assert.deepEqual(s,e);assert.ok(Object.isFrozen(s));
    assert.ok(Object.values(s).every(v=>typeof v==='string'));
    assert.ok(!Object.hasOwn(s,'assunto')&&!Object.hasOwn(s,'habilidade')&&
      !Object.hasOwn(s,'correcao')&&!Object.hasOwn(s,'pontuavel')&&!Object.hasOwn(s,'ativo'));
  }
});

test('quatro posições retidas permanecem consultáveis, sem sugestão e sem alias',()=>{
  for(const id of retidos) {
    const r=referencias.get(id); assert.ok(r);
    assert.ok(!esperado.has(id));assert.equal(sugestaoHabilidadeProvao2025(r),null);
  }
  assert.equal(sugestaoHabilidadeProvao2025(null),null);
  assert.equal(sugestaoHabilidadeProvao2025([...esperado.keys()][0]),null);
});

test('todas as 2.107 referências ficam iguais; somente 13 retornam lookup, 2026 intacta',()=>{
  const antes=JSON.stringify(indice);
  const resultados=indice.itens.map(r=>({r,s:sugestaoHabilidadeProvao2025(r)}));
  assert.equal(resultados.filter(x=>x.s!==null).length,13);
  for(const {r,s} of resultados) {
    assert.equal(s!==null,esperado.has(r.id));
    if(r.edicao!==2026) assert.ok(!Object.hasOwn(r,'assunto')&&!Object.hasOwn(r,'habilidade'));
    if(r.edicao===2026) assert.ok(typeof r.assunto==='string'&&typeof r.habilidade==='string'&&s===null);
  }
  assert.equal(resultados.filter(x=>x.r.edicao===2025&&x.s===null).length,523);
  assert.equal(resultados.filter(x=>x.r.edicao===2026).length,492);
  assert.equal(indice.itens.length,2107);assert.equal(indice.totalCadernos,47);
  assert.equal(JSON.stringify(indice),antes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'f6a063b03b68e2dcffd0832ae7c9be4e380c7d711d103a8ee8947580fa8eefcd');
});

test('lookup só no DTO de referência consultiva coerente, não por número/tema isolado',()=>{
  const r=referencias.get([...esperado.keys()][0]);
  assert.ok(sugestaoHabilidadeProvao2025(Object.freeze({...r})));
  for(const delta of [
    {prova:'ENEM'},{edicao:2026},{dia:1},{versao:2},{disciplina:'Física'},
    {estado:'pratica'},{classificacao:'revisada'},{serie:1},{aplicacao:'extra'},{codigo:'261'},
    {numero:3},{cadernoId:'provao-sp-outra'},{id:'2025-2'},{assunto:'inventado'},{habilidade:null},
  ]) assert.equal(sugestaoHabilidadeProvao2025({...r,...delta}),null);
  assert.equal(sugestaoHabilidadeProvao2025({id:r.id,numero:r.numero}),null);
});
