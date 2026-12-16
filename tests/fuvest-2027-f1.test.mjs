import {test} from 'node:test';
import assert from 'node:assert/strict';
import meta from '../bases/fuvest/2027-regular-f1-v1/manifesto.json' with {type:'json'};
import linhas from '../bases/fuvest/2027-regular-f1-v1/itens.json' with {type:'json'};
import {carregarFuvest2027F1V1} from '../bases/fuvest/2027-regular-f1-v1/index.mjs';

test('Fuvest 2027 regular V1: 79 metadados válidos, aliases de versões excluídos',()=>{
  const numeros = Array.from({length:80},(_,i)=>i+1).filter(x=>x!==23);
  const itens = carregarFuvest2027F1V1();
  assert.deepEqual(itens.map(x=>Number(x.numero)),numeros);
  assert.deepEqual(meta.exclusao,{V1:23,V2:3,V3:66,V4:45});
  assert.equal(new Set(itens.map(x=>x.id)).size,79);
  assert.ok(itens.every(x=>x.edicao===2027 && x.anoAplicacao===2026 &&
    x.caderno==='V1' && x.fase===1 && x.resolucao==='pendente' && x.correcao==='pendente' &&
    x.classificacao==='sugerida' && x.permissao==='metadados' && x.publicado===false &&
    x.url===meta.prova.url && !/\b(gabarito|enunciado|resposta)\b/.test(Object.keys(x).join(','))));
});
test('Fuvest recusa questão anulada, texto e campos fora do contrato',()=>{
  assert.throws(()=>carregarFuvest2027F1V1([...linhas.slice(0,22),{...linhas[22],numero:23},...linhas.slice(23)]),/Cobertura/);
  assert.throws(()=>carregarFuvest2027F1V1([{...linhas[0],enunciado:'conteúdo não permitido'},...linhas.slice(1)]),/formato/);
  assert.throws(()=>carregarFuvest2027F1V1([{...linhas[0],gabarito:'A'},...linhas.slice(1)]),/formato/);
  assert.throws(()=>carregarFuvest2027F1V1(linhas.slice(1)),/Cobertura/);
});
