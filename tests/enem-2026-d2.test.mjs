import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2023D2Azul} from '../bases/enem/2023-regular-d2-c7/index.mjs';
import {carregarEnem2024D2Azul} from '../bases/enem/2024-regular-d2-c7/index.mjs';
import {carregarEnem2025D2Azul} from '../bases/enem/2025-regular-d2-c7/index.mjs';
import {carregarEnem2026D2Azul} from '../bases/enem/2026-regular-d2-c7/index.mjs';
import {carregarD2Azul} from '../bases/enem/d2-azul.mjs';
import itens from '../bases/enem/2026-regular-d2-c7/itens.json' with {type:'json'};
import lote from '../bases/enem/2026-regular-d2-c7/manifesto.json' with {type:'json'};

test('Enem 2026 azul 7: 89 válidas, página no original e somente metadados', () => {
  const dados = carregarEnem2026D2Azul();
  assert.deepEqual(dados.map(r=>Number(r.numero)), Array.from({length:90},(_,i)=>91+i).filter(n=>n!==159));
  assert.equal(lote.posicoes,90);
  assert.equal(lote.excluidas,1);
  assert.equal(lote.validas,89);
  const totais = {};
  for (const [i,r] of dados.entries()) {
    assert.deepEqual(Object.keys(itens[i]).sort(), ['assunto','disciplina','habilidade','numero','pagina']);
    assert.equal(r.url, lote.prova.url+'#page='+itens[i].pagina);
    assert.match(r.url, /^https:\/\/download\.inep\.gov\.br\/enem\/provas_e_gabaritos\/2026_PV_impresso_D2_CD7\.pdf#page=\d+$/);
    assert.equal(r.classificacao, 'sugerida');
    assert.equal(r.correcao, 'pendente');
    assert.ok(!('gabarito' in r) && !('solucao' in r) && !('fonteCorrecao' in r));
    const {disciplina} = r.trilhas[0];
    totais[disciplina] = (totais[disciplina] ?? 0) + 1;
  }
  assert.deepEqual(totais, {Química:14, Biologia:16, Física:15, Matemática:44});
});

test('2026: anulação local à edição e ao caderno; quatro habilidades desambiguadas', () => {
  const todos = [carregarEnem2023D2Azul,carregarEnem2024D2Azul,carregarEnem2025D2Azul,carregarEnem2026D2Azul]
    .flatMap(carregar=>carregar());
  for (const campo of ['id','ocorrencia']) assert.equal(new Set(todos.map(r=>r[campo])).size,354);
  assert.deepEqual(todos.filter(r=>r.numero==='159').map(r=>r.edicao),[2023,2024,2025]);
  assert.equal(todos.filter(r=>r.edicao===2026).every(r=>r.caderno==='7 Azul'),true);
  for(const [n,pagina,assunto,habilidade] of [
    [97,4,'Lei de Coulomb',/temporal/],
    [136,16,'Probabilidade geométrica',/razão entre áreas/],
    [153,20,'Reflexão e semelhança',/trajetória do centro/],
    [176,29,'Geometria plana',/margem mínima/]
  ]) {
    const r = itens.find(i=>i.numero===n);
    assert.equal(r.pagina,pagina);
    assert.equal(r.assunto,assunto);
    assert.match(r.habilidade,habilidade);
  }
});

test('2026: falha fechada com registro anulado, página inválida ou chave alterada', () => {
  for(const campo of [{numero:159},{pagina:0},{pagina:32},{habilidade:''},{disciplina:'Matemática'}]) {
    const adulterado = [{...itens[0], ...campo},...itens.slice(1)];
    assert.throws(()=>carregarD2Azul(lote,adulterado,[159]),TypeError);
  }
  const chaveFalsa = Array(90).fill('A');
  chaveFalsa[159-91]='Anulado';
  for(const k of [null,[],Array(90),Array(90).fill('A'),chaveFalsa])
    assert.throws(()=>carregarEnem2026D2Azul(k),TypeError);
});
