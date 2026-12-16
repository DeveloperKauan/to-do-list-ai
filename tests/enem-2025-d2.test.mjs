import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2023D2Azul} from '../bases/enem/2023-regular-d2-c7/index.mjs';
import {carregarEnem2025D2Azul} from '../bases/enem/2025-regular-d2-c7/index.mjs';
import {carregarEnem2024D2Azul} from '../bases/enem/2024-regular-d2-c7/index.mjs';
import {carregarD2Azul} from '../bases/enem/d2-azul.mjs';
import itens from '../bases/enem/2025-regular-d2-c7/itens.json' with {type:'json'};
import lote from '../bases/enem/2025-regular-d2-c7/manifesto.json' with {type:'json'};

test('2025 azul 7: todas as válidas e somente metadados antes de corrigir', () => {
  const dados = carregarEnem2025D2Azul();
  const esperado = Array.from({length:90}, (_,i)=>91+i).filter(n=>![123,132,174].includes(n));
  assert.deepEqual(dados.map(r=>Number(r.numero)), esperado);
  const totais = {};
  for (const [i,r] of dados.entries()) {
    assert.deepEqual(Object.keys(itens[i]).sort(), ['assunto','disciplina','habilidade','numero','pagina']);
    assert.equal(r.url, lote.prova.url+'#page='+itens[i].pagina);
    assert.match(r.url, /^https:\/\/download\.inep\.gov\.br\/enem\/provas_e_gabaritos\/2025_PV_impresso_D2_CD7\.pdf#page=\d+$/);
    assert.equal(r.classificacao, 'sugerida');
    assert.equal(r.correcao, 'pendente');
    assert.ok(!('gabarito' in r) && !('solucao' in r) && !('fonteCorrecao' in r));
    const {disciplina} = r.trilhas[0];
    totais[disciplina] = (totais[disciplina] ?? 0) + 1;
  }
  assert.deepEqual(totais, {Biologia:15, Física:13, Química:15, Matemática:44});
  assert.equal(itens.find(t=>t.numero===129).assunto, 'Parasitologia');
  assert.match(itens.find(t=>t.numero===142).habilidade, /mediana/);
});

test('2025: nenhuma das três anulações por cor afeta as edições anteriores', () => {
  const todos = [...carregarEnem2023D2Azul(), ...carregarEnem2024D2Azul(), ...carregarEnem2025D2Azul()];
  for (const campo of ['id','ocorrencia']) assert.equal(new Set(todos.map(r=>r[campo])).size,265);
  const edicoes = n=>todos.filter(r=>Number(r.numero)===n).map(r=>r.edicao);
  for(const n of [123,132,174]) assert.deepEqual(edicoes(n),[2023,2024]);
  assert.deepEqual(edicoes(129),[2023,2025]);
  assert.deepEqual(edicoes(164),[2024,2025]);
});

test('rejeita adulteração de número, lacunas, rótulo vazio ou chave inválida', () => {
  for(const campo of [{numero:123},{pagina:0},{pagina:32},{habilidade:''},{disciplina:'Matemática'}]) {
    const fora = [{...itens[0], ...campo},...itens.slice(1)];
    assert.throws(()=>carregarD2Azul(lote,fora,[123,132,174]),TypeError);
  }
  const alterada = Array(90).fill('A');
  for(const n of [123,132,174]) alterada[n-91]='Anulado';
  for(const k of [null,[],Array(90),Array(90).fill('A'),alterada])
    assert.throws(()=>carregarEnem2025D2Azul(k),TypeError);
});
