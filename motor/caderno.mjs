// Caderno local separado da demonstração e das métricas do modelo.
// O log é a fonte de verdade. Apenas os eventos normalizados vão para o arquivo.
const formato = 'prepara:caderno:1';
const indices = new WeakMap();
const chave = ({id, versao}) => JSON.stringify([id, versao]);
const referencia = ({id, versao, ocorrencia}) => ({id, versao, ocorrencia});
const hora = 3600000;
const limiteEventos = 10000;
const limiteTexto = 10_000_000;
const semNota = ['pendente', 'anulada', 'revisão necessária'];
const orientacoes = {
  conteudo: 'Reveja um exemplo resolvido. Depois, explique a ideia sem consultar a solução.',
  interpretacao: 'Escreva com suas palavras o que a questão pede antes de usar os dados.',
  estrategia: 'Compare o primeiro passo da sua tentativa com o da resolução.',
  calculo: 'Refaça uma operação por linha e confira sinais e unidades.',
  atencao: 'Sublinhe as condições do enunciado e confira se a resposta atende a cada uma.',
  tempo: 'Refaça sem cronômetro e identifique o passo que tomou mais tempo.',
  'nao-sei': 'Localize o primeiro passo que você não conseguiria explicar.',
  outro: 'Compare sua tentativa com um exemplo do mesmo assunto.',
};
export const dificuldades = Object.freeze(Object.keys(orientacoes));

function exigir(ok, erro = 'Evento do caderno inválido') {
  if (!ok) throw new TypeError(erro);
}
function codigo(v) {
  exigir(typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(v));
  return v;
}
function instante(v) {
  exigir(typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(v));
  const data = new Date(v);
  exigir(Number.isFinite(data.getTime()) && data.toISOString() === v.replace(/(:\d\d)Z$/, '$1.000Z'), 'Use uma data UTC válida');
  return data.toISOString();
}
function normalizar(tipo, dados) {
  const {id, versao, em, dificuldade = null} = dados;
  const evento = {tipo, id:codigo(id), versao:codigo(versao), em:instante(em)};
  if (tipo === 'arquivar') return evento;
  if (tipo === 'reagendar') {
    const para = instante(dados.para);
    exigir(para >= evento.em, 'O novo horário já passou');
    return {...evento, para};
  }
  exigir(dificuldade === null || dificuldades.includes(dificuldade));
  const tentativaId = codigo(dados.tentativaId);
  if (tipo === 'motivo') return {...evento, tentativaId, dificuldade};
  exigir(tipo === 'tentativa');
  const {ocorrencia, correcao, acertou, dica, chute, ambiente = null} = dados;
  exigir(ambiente === null || ['treino', 'diagnostico', 'simulado', 'avaliacao'].includes(ambiente));
  exigir(typeof dica === 'boolean' && typeof chute === 'boolean');
  exigir(correcao === 'oficial' ? typeof acertou === 'boolean' && !/^autoral-/i.test(id) :
    semNota.includes(correcao) && acertou === null, 'Correção incompatível');
  exigir(acertou === false || dificuldade === null, 'Motivo só se aplica a erro confirmado');
  return {...evento, tentativaId, ocorrencia:codigo(ocorrencia), correcao, acertou, dica, chute, dificuldade, ambiente};
}

function construir(eventos) {
  exigir(eventos.length <= limiteEventos, 'Limite do caderno local excedido');
  const tentativas = new Map(), revisoes = new Map(), ultimos = new Map(), vistos = new Set();
  for (const e of eventos) {
    const k = chave(e);
    exigir(!ultimos.has(k) || e.em >= ultimos.get(k), 'Evento fora de ordem');
    ultimos.set(k, e.em);
    let r = revisoes.get(k);
    if (e.tipo === 'tentativa') {
      exigir(!tentativas.has(e.tentativaId), 'Tentativa repetida no arquivo');
      tentativas.set(e.tentativaId, e);
      vistos.add(e.id);
      if (e.acertou === null) continue; // Sem nota: não cria, reabre ou adia revisão.
      if (!e.acertou) {
        r = {id:e.id, versao:e.versao, ocorrencia:e.ocorrencia, erros:(r?.erros ?? 0) + 1,
          ultimoErro:e.tentativaId, dificuldade:e.dificuldade, arquivada:false, para:e.em, acao:'rever-erro'};
        revisoes.set(k, r);
      } else if (r && !r.arquivada && e.em >= r.para) {
        // O mesmo conteúdo em outro caderno não comprova transferência.
        const ajuda = e.dica || e.chute;
        r.acao = ajuda ? 'tentar-sem-ajuda' : 'testar-em-outra';
        r.para = instante(new Date(Date.parse(e.em) + (ajuda ? 24 : 72)*hora).toISOString());
      }
      continue;
    }
    exigir(r, 'Não há erro confirmado para esta versão');
    if (e.tipo === 'motivo') {
      exigir(e.tentativaId === r.ultimoErro, 'Selecione o último erro desta revisão');
      r.dificuldade = e.dificuldade;
    } else if (e.tipo === 'arquivar') {
      r.arquivada = true;
      r.para = null;
    } else {
      r.arquivada = false;
      r.para = e.para;
    }
  }
  const caderno = Object.freeze({formato, eventos:Object.freeze(eventos)});
  indices.set(caderno, {revisoes, tentativas, vistos});
  return caderno;
}
function indice(caderno) {
  exigir(indices.has(caderno), 'Crie ou importe o caderno antes de usá-lo');
  return indices.get(caderno);
}
function adicionar(caderno, tipo, dados) {
  const {tentativas} = indice(caderno);
  const e = Object.freeze(normalizar(tipo, dados));
  const anterior = tipo === 'tentativa' ? tentativas.get(e.tentativaId) : caderno.eventos.at(-1);
  if (anterior && JSON.stringify(anterior) === JSON.stringify(e)) return caderno;
  exigir(tipo !== 'tentativa' || !anterior, 'ID de tentativa em conflito');
  return construir([...caderno.eventos, e]);
}

export const criarCaderno = () => construir([]);
export const registrarTentativa = (caderno, dados) => adicionar(caderno, 'tentativa', dados);
export const relatarDificuldade = (caderno, dados) => adicionar(caderno, 'motivo', dados);
export const arquivar = (caderno, dados) => adicionar(caderno, 'arquivar', dados);
export const reagendar = (caderno, dados) => adicionar(caderno, 'reagendar', dados);

export function listarRevisoes(caderno, {arquivadas = false, dificuldade} = {}) {
  exigir(typeof arquivadas === 'boolean');
  exigir(dificuldade == null || dificuldades.includes(dificuldade));
  return [...indice(caderno).revisoes.values()]
    .filter(r => r.arquivada === arquivadas && (dificuldade === undefined || r.dificuldade === dificuldade))
    .sort((a,b) => a.para === b.para ? chave(a).localeCompare(chave(b), 'pt-BR') : a.para < b.para ? -1 : 1)
    .map(r => ({...r}));
}

// O catálogo opcional é uma lista de ocorrências públicas já validadas, não de respostas.
export function proximoEstudo(caderno, agora, ocorrencias) {
  const quando = instante(agora);
  const {vistos} = indice(caderno);
  const elegiveis = ocorrencias?.filter(o => o.correcao === 'oficial' && o.tipo === 'objetiva');
  // Preservar o agrupamento do histórico por item e versão, mas localizar a variante exata.
  const chaveOcorrencia = o => JSON.stringify(referencia(o));
  const porOcorrencia = new Map(elegiveis?.map(o => [chaveOcorrencia(o), o]));
  for (const r of listarRevisoes(caderno)) {
    const origem = porOcorrencia.get(chaveOcorrencia(r));
    if (elegiveis && (!origem || chave(origem) !== chave(r))) continue; // Não redirecionar para versão diferente ou anulada.
    if (r.para > quando) return {estado:'agendada', para:r.para};
    const trilha = origem?.classificacao === 'revisada' ? origem.trilhas[0] : null;
    const outra = trilha && elegiveis.find(o => !vistos.has(o.id) && o.classificacao === 'revisada' &&
      ['disciplina','assunto','habilidade'].every(k => o.trilhas[0]?.[k] === trilha[k]));
    const orientacao = {
      'rever-erro': orientacoes[r.dificuldade] ?? orientacoes['nao-sei'],
      'tentar-sem-ajuda': 'Tente sem consultar dicas ou a resposta.',
      'testar-em-outra': outra ? 'Teste a mesma ideia em outra questão, sem dicas.'
        : 'Não encontrei outra questão revisada nesta seleção.',
    }[r.acao];
    return {estado:'agora', origem:referencia(r), dificuldade:r.dificuldade, acao:r.acao, orientacao,
      habilidade:trilha?.habilidade ?? null, outra:outra ? referencia(outra) : null};
  }
  return null;
}

export function exportarCaderno(caderno) {
  indice(caderno);
  return JSON.stringify(caderno);
}
export function importarCaderno(texto) {
  exigir(typeof texto === 'string' && texto.length <= limiteTexto, 'Arquivo inválido ou muito grande');
  const salvo = JSON.parse(texto);
  exigir(salvo?.formato === formato && Array.isArray(salvo.eventos) &&
    salvo.eventos.length <= limiteEventos && Object.keys(salvo).length === 2, 'Formato incompatível');
  return construir(salvo.eventos.map(e => {
    const valido = normalizar(e.tipo, e);
    exigir(Object.keys(e).length === Object.keys(valido).length &&
      Object.keys(valido).every(k => Object.hasOwn(e, k)), 'Campos inesperados no arquivo');
    return Object.freeze(valido);
  }));
}
