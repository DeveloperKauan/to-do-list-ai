// Servidor local. Este módulo decide apenas o próximo passo; não pontua nem persiste.
const HORA = 3_600_000;
// Um localizador pode se repetir entre edições. Só o trio identifica a ocorrência.
const chaveOcorrencia = ({id, versao, ocorrencia}) => JSON.stringify([id, versao, ocorrencia]);
const campos = ['disciplina', 'assunto', 'habilidade'];
const texto = v => typeof v === 'string' && !!v.trim();
const positivo = n => Number.isSafeInteger(n) && n > 0;
function exigir(ok, mensagem) {
  if (!ok) throw new TypeError(mensagem);
}

function instante(iso) {
  const ms = Date.parse(iso);
  exigir(texto(iso) && Number.isFinite(ms) &&
    new Date(ms).toISOString() === iso.replace(/(T\d\d:\d\d:\d\d)Z$/, '$1.000Z'),
  'Use uma data UTC válida, com ou sem milissegundos');
  return ms;
}

// Trabalha com um recorte já liberado por criarCatalogo, nunca com o acervo privado.
// A ordem do recorte desempata. Não imputar um erro a uma das várias habilidades.
function selecionar(itens, trilha, prova) {
  const opcoes = new Map(), exposicoes = new Set();
  // Se as variantes discordam, nenhuma delas volta à fila do aluno.
  const anuladas = new Set(itens.filter(i => i.ocorrencias.some(o => o.correcao === 'anulada')).map(i => i.id));
  for (const {id, ocorrencias, segundos} of itens) {
    if (anuladas.has(id)) continue;
    for (const o of ocorrencias) {
      if (o.id !== id || !o.trilhas.some(t => campos.every(k => t[k] === trilha[k]))) continue;
      exposicoes.add(id); // mesmo outra prova pode ter exercitado a habilidade
      if (o.prova !== prova || o.tipo !== 'objetiva' ||
          o.correcao !== 'oficial' || o.resolucao !== 'revisada' ||
          o.classificacao !== 'revisada' || o.trilhas.length !== 1) continue;
      const {ocorrencia, versao} = o;
      opcoes.set(chaveOcorrencia(o), {id, ocorrencia, versao, segundos});
    }
  }
  return {opcoes, exposicoes};
}

function reconstruir(tentativas, {opcoes, exposicoes}, vistos, agora, intervalo) {
  let anterior = -Infinity;
  let passo = {etapa:'sondagem'};
  const ids = new Set();
  for (const t of tentativas) {
    const em = instante(t.em);
    exigir(em >= anterior && em <= agora, 'Tentativa futura ou fora de ordem');
    exigir(texto(t.id) && texto(t.tentativaId) && !ids.has(t.tentativaId),
      'Forneça tentativas identificadas e já deduplicadas');
    anterior = em;
    ids.add(t.tentativaId);

    // Mesmo uma exposição não pontuada exclui todas as demais cores da mesma questão.
    exigir(t.exposicaoInedita===undefined || typeof t.exposicaoInedita==='boolean',
      'Indique a exposição conforme o registro do servidor');
    const repetida = vistos.has(t.id) || t.exposicaoInedita===false;
    vistos.add(t.id);
    const venceu = passo.etapa === 'revisao' && em >= passo.aPartirDe;
    if (passo.etapa === 'revisao' && exposicoes.has(t.id)) {
      passo.aPartirDe = em + intervalo;
    }
    const o = opcoes.get(chaveOcorrencia(t));
    if (!o || o.id !== t.id || o.versao !== t.versao || t.correcao !== 'oficial' ||
        (t.classificacao != null && t.classificacao !== 'revisada') ||
        typeof t.acertou !== 'boolean') continue;
    if (passo.etapa === 'explicacao') continue; // ainda não foi lida
    if (passo.lidaEm > em) continue; // não contar retroativamente como transferência

    if (!t.acertou) {
      if (t.explicacaoEm == null) {
        passo = {etapa:'explicacao', tentativaId:t.tentativaId};
      } else {
        const lidaEm = instante(t.explicacaoEm);
        exigir(lidaEm >= em && lidaEm <= agora, 'Leitura de explicação fora do intervalo');
        passo = {etapa:'transferencia', lidaEm};
      }
      continue;
    }

    // Ausência de registro de ajuda não comprova independência.
    if (repetida || t.dica !== false || t.chute !== false) {
      if (passo.etapa !== 'revisao') passo = {etapa:'transferencia'};
      continue;
    }
    if (venceu && ['simulado','avaliacao'].includes(t.ambiente)) {
      passo = {etapa:'concluida', anterior:passo.tentativaId, posterior:t.tentativaId};
    } else {
      passo = {etapa:'revisao', aPartirDe:em + intervalo, tentativaId:t.tentativaId};
    }
  }
  return passo;
}

const ambientes = {sondagem:'diagnostico', transferencia:'treino', revisao:'avaliacao'};

export function proximoPasso({
  agora, segundosRestantes, prova, trilha, itens,
  tentativas = [], vistosAntes = [], explicacao, intervaloHoras = 72
}) {
  const ms = instante(agora);
  exigir(Number.isSafeInteger(segundosRestantes) && segundosRestantes >= 0,
    'Informe o tempo restante em segundos inteiros');
  exigir(Number.isSafeInteger(intervaloHoras) && intervaloHoras >= 72 &&
    Number.isFinite(new Date(ms + intervaloHoras * HORA).getTime()), 'Intervalo de revisão inválido');
  exigir(texto(prova) && campos.every(k => texto(trilha?.[k])), 'Prova ou trilha incompleta');
  exigir(Array.isArray(vistosAntes) && vistosAntes.every(texto), 'IDs de exposição inválidos');
  const vistos = new Set(vistosAntes);
  const recorte = selecionar(itens, trilha, prova);
  const passo = reconstruir(tentativas, recorte, vistos, ms, intervaloHoras * HORA);
  const {etapa} = passo;
  const pausar = segundosNecessarios => ({acao:'pausar', etapa, segundosNecessarios});
  const trocar = motivo => ({acao:'trocar_foco', etapa, motivo});

  if (etapa === 'concluida') {
    return {acao:'concluir', motivo:'acerto_posterior_sem_ajuda',
      anterior:passo.anterior, posterior:passo.posterior};
  }
  if (etapa === 'explicacao') {
    if (explicacao?.revisada !== true || explicacao.tentativaId !== passo.tentativaId ||
        !texto(explicacao.texto) || !positivo(explicacao.segundos)) {
      return trocar('sem_explicacao_revisada');
    }
    const {tentativaId, texto:conteudo, segundos} = explicacao;
    return segundos <= segundosRestantes
      ? {acao:'explicar', tentativaId, texto:conteudo, segundos} : pausar(segundos);
  }
  let minimo = Infinity;
  for (const {id, ocorrencia, versao, segundos} of recorte.opcoes.values()) {
    if (vistos.has(id) || !positivo(segundos)) continue;
    // Não pedir ao aluno que volte depois se já sabemos que o acervo não basta.
    if (etapa === 'revisao' && ms < passo.aPartirDe) {
      return {acao:'aguardar', etapa, aPartirDe:new Date(passo.aPartirDe).toISOString()};
    }
    if (segundos <= segundosRestantes) {
      return {acao:'questao', etapa, ambiente:ambientes[etapa], id, ocorrencia, versao, segundos};
    }
    minimo = Math.min(minimo, segundos);
  }
  return minimo < Infinity ? pausar(minimo) : trocar('sem_questao_elegivel');
}
