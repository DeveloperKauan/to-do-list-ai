import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { abrirIndiceProvao } from '../prepara/acervo-provao-indice.js';
import { projetarAcervoProvao } from '../pesquisa/gerar-acervo-provao.mjs';

const anos = [2023,2024,2025,2026];
const fontes = anos.map(y => JSON.parse(readFileSync(new URL('../bases/provao-paulista/' + y + '-v1-consulta.json', import.meta.url), 'utf8')));
const bytes = readFileSync(new URL('../prepara/acervo-provao.json', import.meta.url),'utf8');
const bruto = JSON.parse(bytes);
const indice = abrirIndiceProvao(bruto);
const edicao = (x, ano) => x.edicoes.find(e=>e.edicao===ano);
const caderno = (x, ano, codigo) => edicao(x,ano).cadernos.find(c=>c.codigo===codigo);
const rejeitar = mudar => {
  const copia = structuredClone(bruto);
  mudar(copia);
  assert.throws(()=>abrirIndiceProvao(copia),/Acervo Provão incompatível/);
};

test('projeção e manifesto reproduzíveis do índice documental V1', () => {
  assert.equal(JSON.stringify(projetarAcervoProvao(fontes))+'\n',bytes);
  const sha = createHash('sha256').update(bytes).digest('hex');
  assert.equal(readFileSync(new URL('../pesquisa/acervo-provao.sha256',import.meta.url),'utf8'),sha+'  prepara/acervo-provao.json\n');
  execFileSync(process.execPath,[new URL('../pesquisa/gerar-acervo-provao.mjs',import.meta.url).pathname,'--check']);
});

test('total, recortes por edição e série e IDs próprios sem deduplicação de número', () => {
  assert.deepEqual(indice.edicoes,anos);
  assert.equal(indice.totalCadernos,47);
  assert.equal(indice.itens.length,2107);
  assert.equal(new Set(indice.itens.map(r=>r.id)).size,2107);
  for (const [y,n,c] of [[2023,539,12],[2024,540,12],[2025,536,12],[2026,492,11]]) {
    assert.equal(indice.itens.filter(r=>r.edicao===y).length,n);
    assert.equal(edicao(bruto,y).cadernos.length,c);
  }
  assert.deepEqual([1,2,3].map(s=>indice.itens.filter(r=>r.serie===s).length),[719,670,718]);
  assert.equal(indice.itens.filter(r=>r.codigo==='101' && r.numero===1).length,3);
});

test('cada ocorrência preserva seu caderno, página e link oficial em join 1:1', () => {
  const index = new Map(indice.itens.map(r=>[r.id,r]));
  for (const f of fontes) for (const r of f.referencias) {
    const i=index.get(r.id), c=f.cadernos[r.caderno_id];
    assert.ok(i);
    assert.deepEqual([i.edicao,i.cadernoId,i.serie,i.dia,i.aplicacao,i.versao,i.codigo,i.numero,i.pagina,i.url,i.fonte],[
      f.edicao,r.caderno_id,c.serie,c.dia,c.aplicacao,c.versao,c.codigo,r.posicao_publica,r.pagina_fisica,
      c.prova+'#page='+r.pagina_fisica,f.fonte_indice
    ]);
    assert.equal(i.disciplina,r.rotulos_sugeridos.disciplina);
  }
  const a = caderno(bruto,2023,'009'), b=caderno(bruto,2023,'011');
  assert.ok(a.id.includes('primeira-v1-d1-c009') && a.aplicacao==='principal');
  assert.ok(b.id.includes('segunda-v1-d1-c011') && b.aplicacao==='reaplicacao');
  assert.ok(caderno(bruto,2024,'111').id.includes('extra-v1-d1-c111'));
});

test('idioma só se documentado; assunto e habilidade ausentes nas três primeiras edições', () => {
  for (const f of fontes) {
    const itens = indice.itens.filter(x=>x.edicao===f.edicao);
    const esperados = new Map(f.referencias.map(r=>[r.id,r]));
    for(const x of itens) {
      const o=esperados.get(x.id);
      assert.equal(x.idiomaDocumentado,o.idioma_documentado);
      assert.equal(x.idioma,o.idioma_documentado==='en' ? 'Inglês' : '');
      if(f.edicao===2026) {
        assert.equal(x.assunto,o.rotulos_sugeridos.assunto);
        assert.equal(x.habilidade,o.rotulos_sugeridos.habilidade);
      } else {
        assert.ok(!Object.hasOwn(x,'assunto') && !Object.hasOwn(x,'habilidade'));
      }
    }
  }
  assert.deepEqual(anos.map(y=>indice.itens.filter(r=>r.edicao===y&&r.idiomaDocumentado==='en').length),[24,36,36,30]);
  assert.equal(indice.itens.filter(r=>r.idiomaDocumentado===null).length,1981);
});

test('cinco exclusões por ocorrência e C201/000 somente em quarentena 2026', () => {
  for (const [ano,codigo,numero] of [[2023,'011',48],[2025,'251',5],[2025,'251',34],[2025,'301',42],[2025,'301',47]]) {
    assert.ok(!indice.itens.some(i=>i.edicao===ano&&i.codigo===codigo&&i.numero===numero));
  }
  assert.ok(!indice.itens.some(i=>i.edicao===2026&&['201','000'].includes(i.codigo)));
  for (const ano of [2024,2025]) assert.equal(indice.itens.filter(i=>i.edicao===ano&&i.codigo==='201').length,48);
});

test('DTO fechado não exporta corpo, gabarito, pontuação, figura, PII nem grupos de contexto', () => {
  const permitidos = new Set(['id','prova','edicao','serie','aplicacao','dia','versao','codigo','cadernoId','caderno',
    'numero','pagina','disciplina','idiomaDocumentado','idioma','assunto','habilidade','url','fonte','classificacao','estado']);
  for (const i of indice.itens) {
    assert.ok(Object.keys(i).every(k=>permitidos.has(k)));
    assert.equal(Object.keys(i).length,i.edicao===2026 ? 21 : 19);
    assert.equal(i.estado,'consulta_documental');
    assert.equal(i.classificacao,'sugerida');
    const nome = new URL(i.url).pathname.split('/').at(-1);
    assert.ok(!/gabarito|folha.*resposta/i.test(decodeURIComponent(nome)));
    assert.match(i.url,/#page=\d+$/);
  }
  assert.ok(!/"(gabarito|chave|resposta|solucao|enunciado|imagem|grupos_contexto_ids|correcao_habilitada)"/i.test(bytes));
});

test('parser rejeita envelope, edições e campos extras', () => {
  rejeitar(x=>{x.schema='outro';});
  rejeitar(x=>{x.edicoes[1]=x.edicoes[0];});
  rejeitar(x=>{x.edicoes.pop();});
  rejeitar(x=>{x.chave='teste';});
  rejeitar(x=>{caderno(x,2026,'101').correcao=true;});
  rejeitar(x=>{caderno(x,2025,'101').itens[0].push('texto');});
  rejeitar(x=>{caderno(x,2026,'101').itens[0].pop();});
  rejeitar(x=>{caderno(x,2024,'101').itens[0][2]='<b>texto</b>';});
});

test('parser rejeita host, ano, variante, URL de outra prova ou folha, query e fragmento', () => {
  rejeitar(x=>{let c=caderno(x,2023,'009'); c.prova=caderno(x,2023,'010').prova;});
  rejeitar(x=>{let c=caderno(x,2024,'101'); c.prova=caderno(x,2025,'101').prova;});
  rejeitar(x=>{let c=caderno(x,2024,'101'); c.prova=c.prova.replace('vncdndev.azureedge.net','example.org');});
  rejeitar(x=>{let c=caderno(x,2025,'101'); c.prova=caderno(x,2025,'151').prova;});
  rejeitar(x=>{let c=caderno(x,2025,'101'); c.prova=c.prova.replace('LT-CNT','Gabarito');});
  rejeitar(x=>{let c=caderno(x,2026,'101'); c.prova=c.prova.replace('_CAD01_','_CAD02_');});
  rejeitar(x=>{let c=caderno(x,2026,'101'); c.prova=c.prova.replace('_PROVA-','_GABARITO-');});
  rejeitar(x=>{let c=caderno(x,2026,'101'); c.prova += '?test=1';});
  rejeitar(x=>{let c=caderno(x,2026,'101'); c.prova += '#page=3';});
  rejeitar(x=>{edicao(x,2023).fonte='https://example.org/';});
  rejeitar(x=>{caderno(x,2024,'101').prova='nao_uma_url';});
  rejeitar(x=>{let c=caderno(x,2024,'101'); c.prova=c.prova.replace('%C2%BA','%XX');});
});

test('parser rejeita duplicata, reinserção preventiva, caderno quarentena e metadado impossível', () => {
  rejeitar(x=>{let c=caderno(x,2024,'101'); c.itens[1]=c.itens[0];});
  rejeitar(x=>{let c=caderno(x,2023,'011'); c.itens.push([48,24,'Química',null]);});
  rejeitar(x=>{let c=caderno(x,2025,'251'); c.itens[4][0]=5;});
  rejeitar(x=>{let c=caderno(x,2026,'211'); c.aplicacao='principal'; c.codigo='201'; c.id=c.id.replace('extra','principal').replace('c211','c201');});
  rejeitar(x=>{let c=caderno(x,2026,'101'); c.codigo='000';});
  rejeitar(x=>{let c=caderno(x,2024,'101'); c.itens[0][1]=c.paginas_pdf+1;});
  rejeitar(x=>{let c=caderno(x,2024,'101'); c.itens[0][3]='pt';});
  rejeitar(x=>{let c=caderno(x,2026,'101'); c.itens[0][4]='';});
  rejeitar(x=>{let c=caderno(x,2023,'009'); c.codigo=9;});
});

test('gerador fail-closed com ID, exclusão, correção ou campo editorial novo na origem', () => {
  const invalidar = mudar => {
    const copia=structuredClone(fontes);
    mudar(copia);
    assert.throws(()=>projetarAcervoProvao(copia),/Fonte documental Provão incompatível|Acervo Provão incompatível/);
  };
  invalidar(x=>{x[0].referencias[0].id='outro';});
  invalidar(x=>{x[0].posicoes_excluidas=[];});
  invalidar(x=>{Object.values(x[0].cadernos)[0].correcao_habilitada=true;});
  invalidar(x=>{x[0].referencias[0].rotulos_sugeridos.resposta='teste';});
  invalidar(x=>{x[3].referencias[0].idioma_documentado='pt';});
});
