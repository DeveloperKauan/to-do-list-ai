import test from 'node:test';
import assert from 'node:assert/strict';
import {dados, fonte} from './fonte-ficticia.mjs';
import {proximoPasso} from '../motor/sessao.mjs';
const {criarCatalogo, avaliar} = fonte;

// Lote sintético: os dois primeiros cadernos contêm a mesma questão.
const registros = [dados[0], dados[1], dados[0], dados[0], dados[0]].map((o, i) => ({
  ...o, ...(i < 2 ? {} : {id:'f' + i, ocorrencia:'azul-' + i}),
  classificacao:'revisada', revisorClassificacao:'teste'
}));
const itens = criarCatalogo(registros).buscar().itens.map((item, i) => ({
  ...item, segundos:[180, 240, 120, 150][i]
}));
const data = s => new Date(Date.UTC(2026, 0, 1) + s * 1000).toISOString();
const intervalo = 72 * 3600;
const base = {prova:'ENEM', trilha:dados[0].trilhas[0], itens,
  segundosRestantes:1500, agora:data(0)};
const explicacao = {tentativaId:'t1', revisada:true, segundos:45,
  texto:'Antes de calcular, confira a escala. Cada marca no eixo vale uma unidade?'};
function tentativa(i, s, extras = {}) {
  const {id, ocorrencia, versao} = itens[i - 1].ocorrencias[0];
  return {id, ocorrencia, versao, tentativaId:'t' + i, em:data(s),
    acertou:true, correcao:'oficial', dica:false, chute:false, ambiente:'treino', ...extras};
}
const erro = tentativa(1, 0, {acertou:false});
const leitura = {...erro, explicacaoEm:data(45)};
const aplicacao = tentativa(2, 300);
const decisao = (tentativas, s, opcoes) =>
  proximoPasso({...base, tentativas, agora:data(s), ...opcoes});

test('sondagem, erro corrigido, explicação, transferência e revisão independente no limite de 72 h', () => {
  const primeira = proximoPasso({...base, explicacao});
  assert.deepEqual(primeira, {acao:'questao', etapa:'sondagem', ambiente:'diagnostico',
    id:'f1', ocorrencia:'azul-1', versao:'v1', segundos:180});
  const avaliacao = avaliar(registros[0], {...primeira, resposta:'A'});
  assert.equal(avaliacao.acertou, erro.acertou);
  assert.equal(avaliacao.estado, erro.correcao);
  const apoio = decisao([erro], 0, {explicacao});
  assert.deepEqual(apoio, {acao:'explicar', tentativaId:'t1', texto:explicacao.texto, segundos:45});
  const treino = decisao([leitura], 45, {explicacao});
  assert.deepEqual(treino, {acao:'questao', etapa:'transferencia', ambiente:'treino',
    id:'f2', ocorrencia:'azul-2', versao:'v1', segundos:240});
  assert.doesNotMatch(JSON.stringify(treino), /gabarito|texto|PRIVADA|solucao|explicacao/);
  const ts = [leitura, aplicacao];
  const dia = 300 + intervalo;
  assert.deepEqual(decisao(ts, dia - 1), {acao:'aguardar', etapa:'revisao', aPartirDe:data(dia)});
  assert.deepEqual(decisao(ts, dia), {acao:'questao', etapa:'revisao', ambiente:'avaliacao',
    id:'f3', ocorrencia:'azul-3', versao:'v1', segundos:120});
  for (const ambiente of ['avaliacao', 'simulado']) {
    const posterior = tentativa(3, dia, {ambiente});
    assert.deepEqual(decisao([...ts, posterior], dia), {acao:'concluir',
      motivo:'acerto_posterior_sem_ajuda', anterior:'t2', posterior:'t3'});
    const falhou = {...posterior, acertou:false};
    assert.equal(decisao([...ts, falhou], dia, {explicacao:{...explicacao, tentativaId:'t3'}}).acao, 'explicar');
  }
});

test('sem tempo, informa o mínimo; se outra inédita cabe, escolhe sem exceder o orçamento', () => {
  assert.deepEqual(decisao([erro], 10, {explicacao, segundosRestantes:44}),
    {acao:'pausar', etapa:'explicacao', segundosNecessarios:45});
  assert.equal(decisao([erro], 10, {explicacao, segundosRestantes:45}).acao, 'explicar');
  for (const segundosRestantes of [0, 119]) {
    assert.deepEqual(decisao([leitura], 45, {segundosRestantes}),
      {acao:'pausar', etapa:'transferencia', segundosNecessarios:120});
  }
  assert.equal(decisao([leitura], 45, {segundosRestantes:120}).id, 'f3');
});

test('não preencher lacuna com explicação não revista/de outra tentativa ou questão já vista', () => {
  for (const apoio of [undefined, {...explicacao, revisada:false}, {...explicacao, tentativaId:'t2'}]) {
    assert.deepEqual(decisao([erro], 0, {explicacao:apoio}),
      {acao:'trocar_foco', etapa:'explicacao', motivo:'sem_explicacao_revisada'});
  }
  assert.deepEqual(decisao([leitura], 45, {vistosAntes:['f2','f3','f4']}),
    {acao:'trocar_foco', etapa:'transferencia', motivo:'sem_questao_elegivel'});
  assert.equal(decisao([leitura, tentativa(2, 20)], 45).id, 'f3');
  assert.equal(decisao([erro, tentativa(2, 20)], 45, {explicacao}).acao, 'explicar');
});

test('cor diferente, ajuda, chute ou sinais incompletos não comprovam transferência', () => {
  for (const t of [tentativa(1, 50, {ocorrencia:'rosa-5', tentativaId:'repetida'}),
    {...aplicacao, dica:true}, {...aplicacao, chute:true}, {...aplicacao, dica:null},
    {...aplicacao, chute:undefined}]) {
    assert.equal(decisao([leitura, t], 300).etapa, 'transferencia');
  }
});

test('a última exposição reinicia o intervalo; treino e ajuda não são acerto posterior independente', () => {
  const dia = intervalo + 300;
  for (const t of [tentativa(1, dia, {ocorrencia:'rosa-5', tentativaId:'repetida', ambiente:'simulado'}),
    tentativa(3, dia, {ambiente:'avaliacao', dica:true}), tentativa(3, dia, {ambiente:'avaliacao', chute:true}),
    tentativa(3, dia), tentativa(3, dia, {ambiente:null}), tentativa(3, dia, {correcao:'pendente'})]) {
    assert.deepEqual(decisao([leitura, aplicacao, t], dia),
      {acao:'aguardar', etapa:'revisao', aPartirDe:data(dia + intervalo)});
  }
});

test('anulação até em outra cor exclui o ID da sondagem, do treino e da revisão', () => {
  const conflitante = structuredClone(itens[0]);
  conflitante.ocorrencias[1].correcao = 'anulada';
  const recorte = {itens:[conflitante, itens[1], itens[2]]};
  assert.equal(decisao([], 0, recorte).id, 'f2');
  const errada = tentativa(2, 0, {acertou:false, explicacaoEm:data(45)});
  assert.equal(decisao([errada], 45, recorte).id, 'f3');
  assert.equal(decisao([aplicacao], 300 + intervalo, recorte).id, 'f3');
  assert.equal(decisao([erro], 0, {...recorte, explicacao}).etapa, 'sondagem');
  assert.equal(decisao([], 0, {itens:[conflitante]}).motivo, 'sem_questao_elegivel');
});

test('não misturar provas, assuntos ou habilidades, nem escolher item pendente ou ambíguo', () => {
  const trilha = base.trilha;
  for (const alteracao of [
    {prova:'Fuvest'}, {tipo:'discursiva'}, {correcao:'pendente'}, {correcao:'anulada'},
    {resolucao:'pendente'}, {classificacao:'sugerida'}, {trilhas:[{...trilha, assunto:'Geometria'}]},
    {trilhas:[{...trilha, habilidade:'Usar a escala'}]}, {trilhas:[trilha, {...trilha, habilidade:'Outra'}]}
  ]) {
    const item = {...itens[1], ocorrencias:[{...itens[1].ocorrencias[0], ...alteracao}]};
    assert.equal(decisao([], 0, {itens:[item]}).motivo, 'sem_questao_elegivel');
  }
  assert.equal(decisao([], 0, {itens:[{...itens[1], segundos:null}]}).motivo, 'sem_questao_elegivel');
});

test('tentativa inválida para pontuação não vira erro, mas impede redistribuir a questão', () => {
  for (const campos of [{versao:'v0'}, {ocorrencia:'outra'}, {correcao:'anulada'},
    {classificacao:'sugerida'}, {acertou:null}]) {
    const passo = decisao([{...erro, ...campos}], 0, {explicacao});
    assert.equal(passo.etapa, 'sondagem');
    assert.equal(passo.id, 'f2');
  }
});

test('repetir a consulta não muda a sessão; entradas futuras, duplicadas ou inconsistentes falham', () => {
  const entrada = {...base, tentativas:[leitura], agora:data(45), vistosAntes:['f2']};
  const copia = structuredClone(entrada);
  assert.deepEqual(proximoPasso(entrada), proximoPasso(entrada));
  assert.deepEqual(entrada, copia);
  for (const caso of [{agora:'2026-02-30T10:00:00Z'}, {segundosRestantes:-1}, {intervaloHoras:0},
    {tentativas:[leitura, leitura]}, {tentativas:[aplicacao]}, {tentativas:[leitura, tentativa(2,-1)]},
    {tentativas:[{...erro, explicacaoEm:data(-1)}]}]) {
    assert.throws(() => proximoPasso({...entrada, ...caso}), TypeError);
  }
});

test('esgotado o acervo, não prometer revisão. Outro foco exige uma nova escolha explícita', () => {
  const outra = {...base.trilha, habilidade:'Montar a equação'};
  const itensMistos = [itens[0], itens[1], {...itens[2],
    ocorrencias:[{...itens[2].ocorrencias[0], trilhas:[outra]}]}];
  assert.deepEqual(decisao([leitura, aplicacao], 300, {itens:itensMistos}),
    {acao:'trocar_foco', etapa:'revisao', motivo:'sem_questao_elegivel'});
  const proximo = decisao([leitura, aplicacao], 300, {itens:itensMistos, trilha:outra});
  assert.equal(proximo.etapa, 'sondagem');
  assert.equal(proximo.id, 'f3');
});
