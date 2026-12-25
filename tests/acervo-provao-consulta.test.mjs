import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { abrirIndiceProvao } from '../prepara/acervo-provao-indice.js';
import { prepararBuscaProvao } from '../prepara/acervo.js';
import { buscar } from '../prepara/acervo-indice.js';

const bytes = readFileSync(new URL('../prepara/acervo-provao.json', import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'), '28c530ec88b8a955ff023682f65750b8d446bbe6f5ef716c2f1085891a30852b');
const original = abrirIndiceProvao(JSON.parse(bytes));
const indice = prepararBuscaProvao(original);
const campos = Object.fromEntries(['edicao','serie','aplicacao','dia','caderno','disciplina','idioma','assunto','habilidade'].map(k => [k,k]));
const query = (qs = {}, cursor = 0) => buscar(indice, new URLSearchParams(qs), cursor, campos);
const ref = (x) => original.itens.find(o => o.id === x);
const c009 = 'provao-sp-2023-seed2303-serie1-primeira-v1-d1-c009';
const c251 = 'provao-sp-2025-seed2503-serie2-principal-v1-d2-c251';
const c261 = 'provao-sp-2025-seed2503-serie2-extra-v1-d2-c261';

test('projeção de busca não altera DTO, id ou link físico', () => {
  assert.equal(indice.itens.length, 2107);
  assert.equal(indice.totalCadernos, 47);
  for (let i=0;i<original.itens.length;i++) {
    const { termos, campos: filtros, ...o } = indice.itens[i];
    assert.deepEqual(o, original.itens[i]);
    assert.equal(typeof termos, 'string');
    assert.deepEqual(Object.keys(filtros), Object.keys(campos));
    assert.equal(Object.hasOwn(original.itens[i], 'termos'), false);
  }
});

test('facetas por edição, AND dos campos, ordem e paginação', () => {
  const all = query();
  assert.equal(all.total, 2107);
  assert.deepEqual(all.facetas.edicao.map(x=>[x.valor,x.total]),
    [['2026',492],['2025',536],['2024',540],['2023',539]]);
  const filtro = {edicao:'2023',serie:'1ª série',aplicacao:'Principal',dia:'1º dia',caderno:'V1 · Cód. 009'};
  const a = query(filtro), b = query(filtro,12);
  assert.equal(a.total,48);
  assert.equal(a.proximo,12);
  assert.equal(b.itens[0].id,c009+'-q13');
  assert.equal(a.itens[0].id,c009+'-q01');
  assert.equal(query({...filtro, q:'Q07 C009'}).itens[0].id,c009+'-q07');
  assert.equal(query({...filtro, q:'Q07 C009'}).total,1);
  assert.equal(query({...filtro, q:'sem_resultado_zz99'}).total,0);
  assert.equal(buscar(indice,new URLSearchParams([['edicao','2023'],['edicao','2024']]),0,campos).total,1079);
});

test('variante e aplicação disjuntas, sem substituição de caderno ou edição', () => {
  const contexto = {edicao:'2025',serie:'2ª série',dia:'2º dia',disciplina:'Matemática'};
  const a = query({...contexto,aplicacao:'Principal',caderno:'V1 · Cód. 251'});
  const b = query({...contexto,aplicacao:'Extra',caderno:'V1 · Cód. 261'});
  assert.equal(a.total,17); assert.equal(b.total,18);
  assert.ok(a.itens.every(x=>x.id.startsWith(c251+'-')));
  assert.ok(b.itens.every(x=>x.id.startsWith(c261+'-')));
  assert.equal(query({edicao:'2026',serie:'2ª série',aplicacao:'Principal',dia:'1º dia'}).total,0);
  assert.equal(query({edicao:'2026',caderno:'V1 · Cód. 201'}).total,0);
});

test('idioma não documentado não vira idioma e 2023–25 não inventam assunto/habilidade', () => {
  const filtro = {edicao:'2023',serie:'1ª série',caderno:'V1 · Cód. 009'};
  const a=query(filtro);
  assert.deepEqual(a.facetas.assunto,[]); assert.deepEqual(a.facetas.habilidade,[]);
  assert.deepEqual(a.facetas.idioma,[{valor:'Inglês',total:4}]);
  assert.equal(query({...filtro,idioma:'Inglês'}).total,4);
  assert.equal(query({...filtro,idioma:'Espanhol'}).total,0);
  assert.equal(query({...filtro,idioma:'Português'}).total,0);
  assert.equal(query({edicao:'2025',assunto:'Tirinha'}).total,0);
  assert.equal(ref(c009+'-q07').idiomaDocumentado,null);
  assert.equal(Object.hasOwn(ref(c009+'-q07'),'assunto'),false);
  assert.ok(original.itens.some(x=>x.edicao===2026&&x.assunto&&x.habilidade));
});

test('páginas físicas e posições reais permanecem independentes', () => {
  assert.equal(ref(c009+'-q07').pagina,5);
  assert.equal(ref(c009+'-q08').pagina,6);
  assert.equal(ref(c009+'-q07').url,'https://documento.vunesp.com.br/documento/stream/NTYxMjkwNw%3d%3d#page=5');
  assert.equal(ref(c009+'-q08').url,'https://documento.vunesp.com.br/documento/stream/NTYxMjkwNw%3d%3d#page=6');
  assert.equal(ref(c251+'-q05'),undefined);
  assert.equal(ref(c251+'-q34'),undefined);
});
