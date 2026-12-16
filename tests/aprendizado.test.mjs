import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnosticar} from '../motor/aprendizado.mjs';

// Dados sintéticos. Não são alunos, questões reais nem uma estimativa de desempenho.
const grafico = 'mat.funcao.ler-grafico';
const equacao = 'mat.funcao.montar-equacao';
const instante = horas => new Date(Date.UTC(2026, 0, 1) + horas * 3_600_000).toISOString();
function item(id, hora, acertou, dados = {}) {
  return {tentativaId: 't-' + id, id, versao: 'v1', ocorrencia: id + '-azul', em: instante(hora),
    classificacao: 'revisada', habilidade: grafico, correcao: 'oficial', acertou,
    ambiente: 'treino', dica: false, chute: false, ...dados};
}
const foco = (lista, horas = 24) => diagnosticar(lista, {agora: instante(horas), habilidades:[grafico]})[0];
const treino = [item('a',0,false), item('b',1,true), item('c',2,true)];
const prova = item('d',74,true,{ambiente:'simulado', dificuldadeItem:'média'});

test('sem atividade, um erro ou dois acertos não bastam para diagnosticar', () => {
  for (const lista of [[], treino.slice(0,1), treino.slice(1)]) {
    const r = foco(lista);
    assert.equal(r.estado, 'dados_insuficientes');
    assert.equal(r.taxa, null);
    assert.equal(r.independentes, lista.length);
    assert.equal(r.modelo, 'independencia-v1');
  }
  assert.equal(foco([treino[0]]).acao,'explicar');
});

test('dica, chute e repetição não se tornam acertos independentes nem erros', () => {
  const eventos = [
    item('a',0,true,{dica:true}), item('b',1,true,{chute:true}),
    item('c',2,false,{dica:true,chute:true}),
    item('a',3,true,{tentativaId:'outra',ocorrencia:'rosa-2',versao:'v2'}),
    item('d',4,true)
  ];
  const r = foco(eventos);
  assert.deepEqual([r.assistidas,r.comDica,r.acertosComDica,r.chutes,r.acertosEmChutes],[3,2,1,2,1]);
  assert.deepEqual([r.repetidas,r.acertos,r.independentes,r.taxa],[1,1,1,null]);
});

test('sem correção, sem classificação revista ou assistência desconhecida: não pontuar', () => {
  const eventos = [
    item('a',0,false,{correcao:'anulada'}), item('b',1,false,{correcao:'pendente'}),
    item('c',2,null), item('d',3,true,{chute:undefined}), item('e',4,true,{dica:null}),
    item('f',5,true,{classificacao:'sugerida'}), item('g',6,true,{habilidade:null}),
    item('f',7,true,{tentativaId:'t-f2'})
  ];
  const r = foco(eventos);
  assert.deepEqual([r.inaptas,r.repetidas,r.independentes,r.taxa],[5,1,0,null]);
  assert.deepEqual(diagnosticar([eventos[5]],{agora:instante(8)}),[]);
});

test('reenvio é idempotente, conflito é erro e o histórico não é modificado', () => {
  const duplicada = Object.freeze({...treino[0]});
  const entrada = Object.freeze([treino[2],duplicada,...treino]);
  assert.deepEqual(foco(entrada),foco(treino));
  assert.throws(() => foco([...treino,{...duplicada,acertou:true}]),/conflitante/);
  assert.throws(() => foco([item('x',0,true,{id:' '})]),/Identificação/);
  assert.throws(() => foco([item('x',0,true,{em:'2026-02-30T00:00:00Z'})]),/UTC/);
  assert.throws(() => diagnosticar([],{agora:'2026-01-01'}),/UTC/);
});

test('transferência imediata e retenção diferem: mínimo de 72h, avaliação, outra questão e sem ajuda', () => {
  assert.equal(foco(treino).acao,'agendar');
  assert.equal(foco(treino,74).acao,'revisar');
  for (const alteracao of [
    {em:instante(73.999)}, {ambiente:'treino'}, {ambiente:undefined},
    {id:'a'}, {dica:true}, {chute:true}
  ]) {
    assert.equal(foco([...treino,{...prova,...alteracao}],75).retencao.testes,0);
  }
  const r = foco([...treino,prova],75);
  assert.equal(r.estado,'retencao_observada');
  assert.equal(r.ultimaIndependente.dificuldadeItem,'média');
  assert.deepEqual(r.retencao,{testes:1,acertos:1,ultimaEm:instante(74),ultimoAcerto:true});
  const erro = foco([...treino,{...prova,acertou:false}],75);
  assert.equal(erro.retencao.testes,1);
  assert.equal(erro.retencao.acertos,0);
  assert.equal(erro.acao,'explicar');
});

test('retomar o mesmo item reinicia o intervalo, praticar outra habilidade não', () => {
  const repeticao = item('c',70,true,{tentativaId:'c-2'});
  assert.equal(foco([...treino,repeticao,prova],75).retencao.testes,0);
  const outra = item('e',70,false,{habilidade:equacao});
  assert.equal(foco([...treino,outra,prova],75).retencao.testes,1);
  assert.equal(foco([treino[0],prova],75).retencao.testes,0);
});

test('recência de 30 dias não transforma exposição antiga em item inédito', () => {
  const eventos = [...treino,item('a',730,true,{tentativaId:'nova'})];
  const r = foco(eventos,731);
  assert.deepEqual([r.independentes,r.repetidas,r.taxa],[0,1,null]);
  assert.equal(foco(treino,720).independentes,3);
});

test('corte temporal: comparar regra e suavização na mesma amostra futura, sem usar a resposta', () => {
  const aula = [
    ...treino,
    ...[false,false,true].map((a,i) => item('e'+i, i, a, {habilidade:equacao})),
    item('x',1,true,{habilidade:'outra'})
  ];
  const futuros = [
    prova,
    item('g',74,false,{habilidade:equacao,ambiente:'avaliacao'}),
    item('h',74,true,{habilidade:'outra',ambiente:'avaliacao'})
  ];
  const congelar = historico => diagnosticar(historico, {agora:instante(74)});
  const antes = congelar([...futuros,...aula]);
  assert.deepEqual(antes,congelar(aula));
  assert.deepEqual(antes,congelar([...aula,...futuros.map(t => ({...t,acertou:!t.acertou}))]));
  const depois = diagnosticar([...aula,...futuros],{agora:instante(75)});
  const cobertos = antes.filter(r => r.taxa !== null);
  assert.equal(cobertos.length,2);
  assert.equal(antes.length,3);
  function brier(prever) {
    return cobertos.reduce((s,r) => {
      const posterior = depois.find(p => p.habilidade === r.habilidade);
      assert.equal(posterior.retencao.testes,1);
      return s + (prever(r) - Number(posterior.retencao.ultimoAcerto)) ** 2;
    },0) / cobertos.length;
  }
  assert.ok(Math.abs(brier(r => r.taxa) - 1/9) < 1e-12);
  assert.ok(Math.abs(brier(r => (r.acertos+1)/(r.independentes+2)) - 0.16) < 1e-12);
});

test('a saída não devolve respostas, identificadores, motivos pessoais ou texto privado', () => {
  const t = item('privado',0,true,{gabarito:'PRIVADO',resposta:'PRIVADO',dificuldade:'PRIVADO'});
  assert.doesNotMatch(JSON.stringify(foco([t])),/privado|gabarito|resposta|tentativaId|ocorrencia/i);
});
