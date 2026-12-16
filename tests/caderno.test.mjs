import test from 'node:test';
import assert from 'node:assert/strict';
import {dados, fonte} from './fonte-ficticia.mjs';
import {
  criarCaderno, registrarTentativa, relatarDificuldade, arquivar, reagendar,
  listarRevisoes, proximoEstudo, exportarCaderno, importarCaderno,
} from '../motor/caderno.mjs';
const {criarCatalogo, avaliar} = fonte;

// Fixtures sintéticas: azul-1 e rosa-5 têm o mesmo ID canônico e chaves diferentes.
const [azul, rosa, discursiva, anulada] = dados;
const hoje = '2026-02-01T12:00:00.000Z';
const amanha = '2026-02-02T12:00:00.000Z';
const depois = '2026-02-04T12:00:00.000Z';
const original = {id:azul.id, versao:azul.versao};
function resposta(registro, tentativaId, extras = {}) {
  const {id, versao, ocorrencia} = registro;
  const {estado:correcao, acertou} = avaliar(registro, {id, versao, ocorrencia, resposta:'B'});
  return {id, versao, ocorrencia, tentativaId, correcao, acertou, em:hoje, dica:false, chute:false, ...extras};
}
const erro = resposta(rosa, 'e1', {dificuldade:'interpretacao', ambiente:'diagnostico'});
const base = registrarTentativa(criarCaderno(), erro);

test('só o erro oficial cria revisão; pendente, anulada e discursiva não contam nem reabrem', () => {
  let c = criarCaderno();
  for (const item of [azul, discursiva, anulada, {...discursiva, correcao:'oficial'}]) {
    c = registrarTentativa(c, resposta(item, 't' + c.eventos.length));
  }
  assert.deepEqual(c.eventos.map(e => e.acertou), [true, null, null, null]);
  assert.deepEqual(listarRevisoes(c), []);
  assert.equal(proximoEstudo(c, hoje), null);
  const fechado = arquivar(base, {...original, em:hoje});
  const retido = registrarTentativa(fechado, resposta({...rosa, correcao:'pendente'}, 'e2'));
  assert.equal(proximoEstudo(retido, amanha), null);
  assert.equal(listarRevisoes(retido, {arquivadas:true})[0].erros, 1);
  assert.throws(() => registrarTentativa(c, {...erro, correcao:'anulada'}));
  assert.throws(() => registrarTentativa(c, {...erro, acertou:null}));
});

test('outra cor não duplica o conteúdo, outra versão conserva histórico próprio', () => {
  const c = registrarTentativa(base, resposta(azul, 'e2'));
  assert.equal(listarRevisoes(c).length, 1);
  assert.equal(listarRevisoes(c)[0].erros, 1);
  assert.deepEqual(proximoEstudo(c, hoje), {estado:'agendada', para:depois});
  assert.equal(proximoEstudo(c, depois).acao, 'testar-em-outra');
  const novo = registrarTentativa(c, resposta({...rosa, versao:'v2'}, 'e3'));
  assert.equal(proximoEstudo(novo, hoje).origem.versao, 'v2');
  assert.equal(listarRevisoes(novo).length, 2);
  assert.equal(listarRevisoes(base)[0].para, hoje);
});

test('repetição com dica ou chute antecipa revisão e nunca declara domínio', () => {
  for (const detalhe of [{dica:true}, {chute:true}]) {
    const c = registrarTentativa(base, resposta(azul, 'e2', detalhe));
    assert.deepEqual(proximoEstudo(c, hoje), {estado:'agendada', para:amanha});
    assert.equal(proximoEstudo(c, amanha).acao, 'tentar-sem-ajuda');
  }
  assert.throws(() => registrarTentativa(base, resposta(azul, 'x', {chute:undefined})));
});

test('motivo é autodeclarado, editável e filtrável, sem texto livre ou inferência', () => {
  const motivo = {...original, em:hoje, tentativaId:'e1', dificuldade:'calculo'};
  const c = relatarDificuldade(base, motivo);
  assert.equal(c.eventos[0].dificuldade, 'interpretacao');
  assert.equal(listarRevisoes(c, {dificuldade:'calculo'}).length, 1);
  assert.equal(listarRevisoes(c, {dificuldade:'tempo'}).length, 0);
  assert.equal(proximoEstudo(c, hoje).dificuldade, 'calculo');
  assert.match(proximoEstudo(c, hoje).orientacao, /operação/);
  assert.throws(() => relatarDificuldade(c, {...motivo, tentativaId:'outra'}));
  assert.throws(() => relatarDificuldade(c, {...motivo, dificuldade:'texto livre'}));
  const sem = relatarDificuldade(c, {...motivo, dificuldade:null});
  assert.equal(listarRevisoes(sem, {dificuldade:null}).length, 1);
});

test('arquivo manual não apaga; reagendar e errar de novo reabrem sem perder tentativas', () => {
  const fechado = arquivar(base, {...original, em:hoje});
  assert.equal(proximoEstudo(fechado, amanha), null);
  const marcado = reagendar(fechado, {...original, em:hoje, para:depois});
  const antecipado = registrarTentativa(marcado, resposta(azul, 'e2', {em:amanha}));
  assert.deepEqual(proximoEstudo(antecipado, amanha), {estado:'agendada', para:depois});
  const aberto = registrarTentativa(fechado, resposta(rosa, 'e3', {em:amanha}));
  const copia = importarCaderno(exportarCaderno(aberto));
  assert.equal(copia.eventos.length, 3);
  assert.equal(listarRevisoes(copia)[0].erros, 2);
  assert.equal(proximoEstudo(copia, amanha).acao, 'rever-erro');
  assert.equal(listarRevisoes(copia)[0].dificuldade, null);
  assert.throws(() => arquivar(base, {...original, versao:'v0', em:hoje}));
  assert.throws(() => reagendar(base, {...original, em:amanha, para:hoje}));
});

test('fila respeita prazos e desempata sem depender da ordem de chegada', () => {
  const c = registrarTentativa(base, resposta({...rosa, id:'a2', ocorrencia:'a-2'}, 'e2'));
  assert.equal(proximoEstudo(c, hoje).origem.id, 'a2');
  const reagendado = reagendar(c, {id:'a2', versao:'v1', em:hoje, para:amanha});
  assert.equal(proximoEstudo(reagendado, hoje).origem.id, 'f1');
  assert.equal(proximoEstudo(reagendado, hoje, []), null);
});

test('outra questão: trilha principal revisada, ID inédito, sem divulgar respostas', () => {
  const revisada = item => ({...item, classificacao:'revisada', revisorClassificacao:'editor'});
  const nova = {...revisada(rosa), id:'nova', ocorrencia:'nova-2'};
  const catalogo = criarCatalogo([
    revisada(azul), revisada(rosa), {...nova, id:'outra', ocorrencia:'outra-1', correcao:'anulada'},
    {...nova, id:'outra-2', ocorrencia:'outra-2', trilhas:discursiva.trilhas}, nova,
  ]).buscar().itens.flatMap(i => i.ocorrencias);
  const sugestao = proximoEstudo(base, hoje, catalogo);
  assert.equal(sugestao.habilidade, 'Interpretar gráficos');
  assert.deepEqual(sugestao.outra, {id:'nova', versao:'v1', ocorrencia:'nova-2'});
  assert.doesNotMatch(JSON.stringify(sugestao), /gabarito|solucao|resposta|revisor|PRIVADA/);
  assert.equal(proximoEstudo(base, hoje, [rosa, nova]).outra, null);
  assert.equal(proximoEstudo(base, hoje, [{...rosa, versao:'v2'}]), null);
  assert.equal(proximoEstudo(base, hoje, [{...rosa, correcao:'anulada'}]), null);
  const repetida = registrarTentativa(base, resposta({...nova, versao:'v0'}, 'e2', {acertou:true}));
  assert.equal(proximoEstudo(repetida, hoje, catalogo).outra, null);
});

test('reenvio idempotente mesmo após outras ações, sem sobrescrever correção ou agendamento', () => {
  const c = reagendar(base, {...original, em:amanha, para:depois});
  assert.equal(registrarTentativa(c, {...erro, em:'2026-02-01T12:00:00Z'}), c);
  assert.throws(() => registrarTentativa(c, {...erro, acertou:true, dificuldade:null}), /conflito/);
  assert.throws(() => registrarTentativa(c, {...erro, tentativaId:'e2'}), /ordem/);
  assert.throws(() => registrarTentativa(c, {...erro, em:'2026-02-31T12:00:00Z'}));
});

test('exportação permitida por campo, sem perfil, chave, resposta, texto ou sessão', () => {
  const c = registrarTentativa(criarCaderno(), {...erro, nome:'NOME', email:'x@example.org',
    explicacao:'PRIVADA', resposta:'C', token:'SESSAO', gabarito:'B', habilidade:'texto-alheio'});
  assert.deepEqual(c, base);
  assert.doesNotMatch(exportarCaderno(c), /NOME|@|PRIVADA|resposta|SESSAO|gabarito|texto-alheio/);
  assert.throws(() => registrarTentativa(c, {...erro, tentativaId:'teste@example.org'}));
  assert.throws(() => registrarTentativa(c, {...erro, ambiente:'texto livre'}));
  assert.throws(() => { c.eventos[0].acertou = true; });
  listarRevisoes(c)[0].erros = 30;
  assert.equal(listarRevisoes(c)[0].erros, 1);
});

test('importação atômica: recusa formato, campos, repetições e ações inválidas', () => {
  const c = reagendar(base, {...original, em:hoje, para:amanha});
  const texto = exportarCaderno(c);
  const [e, r] = c.eventos;
  for (const adulterado of [
    { ...c, formato:'outro' }, {...c, telefone:'x'}, {...c, eventos:[{...e, token:'x'}]},
    {...c, eventos:[e, e]}, {...c, eventos:[r]}, {...c, eventos:[{...e, tipo:'inventado'}]},
    {...c, eventos:[e, {...r, para:'amanhã'}]}, {...c, eventos:[{...e, dica:null}]},
  ]) assert.throws(() => importarCaderno(JSON.stringify(adulterado)));
  assert.throws(() => importarCaderno(texto.slice(1)));
  assert.equal(exportarCaderno(importarCaderno(texto)), texto);
  assert.equal(exportarCaderno(c), texto);
});
