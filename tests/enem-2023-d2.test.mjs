import test from 'node:test';
import assert from 'node:assert/strict';
import {carregarEnem2023D2Azul} from '../bases/enem/2023-regular-d2-c7/index.mjs';
import itens from '../bases/enem/2023-regular-d2-c7/itens.json' with {type:'json'};
import lote from '../bases/enem/2023-regular-d2-c7/manifesto.json' with {type:'json'};

test('caderno real: 89 posições válidas, páginas do Inep e etiquetas disponíveis', () => {
  const registros = carregarEnem2023D2Azul();
  const esperado = Array.from({length:90}, (_,i)=>91+i).filter(n=>n!==164);
  assert.deepEqual(registros.map(r=>Number(r.numero)), esperado);
  assert.equal(new Set(registros.map(r=>r.id)).size, 89);
  assert.equal(new Set(registros.map(r=>r.ocorrencia)).size, 89);
  const totais = {};
  for (const [i,r] of registros.entries()) {
    const item = itens[i], [tag] = r.trilhas;
    assert.deepEqual(Object.keys(item).sort(), ['assunto','disciplina','habilidade','numero','pagina']);
    assert.equal(r.url, lote.prova.url+'#page='+item.pagina);
    assert.match(r.url, /^https:\/\/download\.inep\.gov\.br\/enem\/provas_e_gabaritos\/2023_PV_impresso_D2_CD7\.pdf#page=\d+$/);
    assert.equal(r.classificacao, 'sugerida');
    assert.equal(r.correcao, 'pendente');
    assert.ok(tag.assunto.trim() && tag.habilidade.trim());
    assert.ok(!('gabarito' in r) && !('solucao' in r) && !('fonteCorrecao' in r));
    totais[tag.disciplina] = (totais[tag.disciplina] ?? 0) + 1;
  }
  assert.deepEqual(totais, {Biologia:16, Física:15, Química:14, Matemática:44});
  assert.equal(itens.find(item=>item.numero===115).assunto, 'Biorremediação');
  assert.match(itens.find(item=>item.numero===140).habilidade, /média, mediana e moda/);
});

test('não ativa pontuação com chave incompleta ou divergente', () => {
  const alterada = Array(90).fill('A');
  alterada[164-91] = 'Anulado';
  for (const chave of [null,[],Array(89),Array(90),Array(90).fill('A'),alterada])
    assert.throws(()=>carregarEnem2023D2Azul(chave), TypeError);
});
