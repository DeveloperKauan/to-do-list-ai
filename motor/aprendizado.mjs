// Servidor. Uma chamada por aluno, sobre eventos imutáveis e autorizados.
// Nenhum gabarito ou identificador pessoal é necessário para calcular o foco.
const DIA = 86_400_000;
const JANELA = 30 * DIA;
const INTERVALO = 3 * DIA;
const MINIMO = 3;
const MODELO = 'independencia-v1';
const texto = x => typeof x === 'string' && x.length > 0 && x === x.trim();

function instante(iso) {
  const ms = Date.parse(iso);
  if (!texto(iso) || !Number.isFinite(ms) ||
      new Date(ms).toISOString() !== iso.replace(/(T\d\d:\d\d:\d\d)Z$/, '$1.000Z')) {
    throw new TypeError('Use um instante ISO em UTC');
  }
  return ms;
}

// Um reenvio idêntico não é uma segunda exposição. Nunca resolver um conflito
// escolhendo silenciosamente a melhor (ou a última) resposta.
function ordenar(tentativas, corte) {
  const eventos = new Map();
  for (const t of tentativas) {
    const ms = instante(t.em);
    if (ms >= corte) continue;
    const {tentativaId, id, versao, ocorrencia, habilidade, classificacao,
      correcao, acertou, dica, chute, ambiente, dificuldadeItem, exposicaoInedita} = t;
    if (![tentativaId, id, versao, ocorrencia].every(texto)) {
      throw new TypeError('Identificação da tentativa incompleta');
    }
    if (exposicaoInedita!==undefined && typeof exposicaoInedita!=='boolean')
      throw new TypeError('Indique a exposição conforme o registro do servidor.');
    const evento = {tentativaId, id, versao, ocorrencia, ms, habilidade, classificacao,
      correcao, acertou, dica, chute, ambiente, dificuldadeItem, exposicaoInedita};
    const anterior = eventos.get(tentativaId);
    if (anterior && Object.keys(evento).some(k => anterior[k] !== evento[k])) {
      throw new TypeError('Tentativa conflitante');
    }
    eventos.set(tentativaId, evento);
  }
  return [...eventos.values()].sort((a,b) => a.ms - b.ms ||
    (a.tentativaId < b.tentativaId ? -1 : 1));
}

function iniciar(habilidade) {
  return {habilidade, modelo: MODELO, repetidas: 0, inaptas: 0, assistidas: 0,
    comDica: 0, acertosComDica: 0, chutes: 0, acertosEmChutes: 0,
    independentes: 0, acertos: 0, ultimaIndependente: null,
    retencao: {testes: 0, acertos: 0, ultimaEm: null, ultimoAcerto: null}};
}

function observar(r, t, repetida) {
  const anterior = r.ultimaExposicao;
  r.ultimaExposicao = t.ms;
  if (repetida) {
    r.repetidas++;
    return;
  }
  if (t.correcao !== 'oficial' || /^autoral-/i.test(t.id) ||
      ![t.acertou, t.dica, t.chute].every(x => typeof x === 'boolean')) {
    r.inaptas++;
    return;
  }
  if (t.dica || t.chute) {
    r.assistidas++;
    r.comDica += Number(t.dica);
    r.acertosComDica += Number(t.dica && t.acertou);
    r.chutes += Number(t.chute);
    r.acertosEmChutes += Number(t.chute && t.acertou);
    return;
  }
  const em = new Date(t.ms).toISOString();
  const ambiente = ['diagnostico', 'treino', 'simulado', 'avaliacao'].includes(t.ambiente)
    ? t.ambiente : null;
  const reteste = ['simulado', 'avaliacao'].includes(ambiente) &&
    r.ultimaIndependente?.acertou === true && t.ms - anterior >= INTERVALO;
  if (reteste) {
    r.retencao.testes++;
    r.retencao.acertos += Number(t.acertou);
    r.retencao.ultimaEm = em;
    r.retencao.ultimoAcerto = t.acertou;
  }
  r.independentes++;
  r.acertos += Number(t.acertou);
  r.ultimaIndependente = {em, acertou: t.acertou, ambiente, reteste,
    dificuldadeItem: texto(t.dificuldadeItem) ? t.dificuldadeItem : null};
}

function concluir(r, corte) {
  const {ultimaExposicao, ...resultado} = r;
  const ultima = r.ultimaIndependente;
  const taxa = r.independentes < MINIMO ? null : r.acertos / r.independentes;
  const foco = (estado, acao, motivo) => ({...resultado, taxa, estado, acao, motivo});

  if (taxa === null) {
    if (ultima?.acertou === false) {
      return foco('dados_insuficientes', 'explicar', 'Veja a explicação e tente outra questão. Ainda é cedo para avaliar.');
    }
    return foco('dados_insuficientes', 'sondar', 'Vamos testar com uma questão nova e sem ajuda.');
  }
  if (!ultima.acertou) {
    return foco('em_pratica', 'explicar', 'Reveja o passo em que errou e tente outro exemplo sem dica.');
  }
  if (taxa < 2/3) {
    return foco('em_pratica', 'transferir', 'Você acertou a última. Tente aplicar a ideia em outro contexto.');
  }
  if (ultima.reteste) {
    return foco('retencao_observada', 'avancar', 'Você acertou uma questão nova sem ajuda, mesmo dias depois.');
  }
  if (corte - ultimaExposicao >= INTERVALO) {
    return foco('verificar_depois', 'revisar', 'Já se passaram três dias. Tente uma questão nova sem dica.');
  }
  return foco('verificar_depois', 'agendar', 'Volte em alguns dias para testar a mesma ideia sem ajuda.');
}

// Janela semiaberta [agora − 30 dias, agora). O histórico integral continua
// necessário para reconhecer questões vistas antes da janela.
export function diagnosticar(tentativas, {agora, habilidades = []}) {
  const corte = instante(agora);
  if (!Array.isArray(habilidades) || !habilidades.every(texto)) throw new TypeError('Habilidade inválida');
  const resultados = new Map(habilidades.map(h => [h, iniciar(h)]));
  const vistos = new Set();
  for (const t of ordenar(tentativas, corte)) {
    const repetida = vistos.has(t.id) || t.exposicaoInedita===false;
    vistos.add(t.id);
    if (t.ms < corte - JANELA || t.classificacao !== 'revisada' || !texto(t.habilidade)) continue;
    if (!resultados.has(t.habilidade)) resultados.set(t.habilidade, iniciar(t.habilidade));
    observar(resultados.get(t.habilidade), t, repetida);
  }
  return [...resultados.values()].map(r => concluir(r, corte));
}
