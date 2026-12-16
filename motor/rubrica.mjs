// Somente no servidor local. O registro vem da curadoria, nunca do corpo do POST.
// A aplicação deve confirmar autorização e titularidade antes de receber cada texto.

const rubricas = {
  argumentativa: {
    versao: 'argumentativa-1',
    criterios: [
      {id: 'tese', posicao: 0,
        pergunta: 'Qual posição sobre o problema você defende aqui?',
        acao: 'Escreva em uma frase o que defende e por quê.'},
      {id: 'evidencia', posicao: 1,
        pergunta: 'Qual exemplo sustenta sua posição? Como ele ajuda a defendê-la?',
        acao: 'Depois do exemplo, explique a relação dele com a tese.'},
      {id: 'coesao', posicao: 1,
        pergunta: 'Como esta ideia se liga à anterior: explica, contrasta ou conclui?',
        acao: 'Reescreva a passagem entre as duas ideias deixando clara essa relação.'}
    ]
  },
  discursiva: {
    versao: 'discursiva-1',
    criterios: [
      {id: 'resposta', posicao: -1,
        pergunta: 'Qual parte responde diretamente ao comando da questão?',
        acao: 'Explicite o resultado pedido e, se couber, a unidade.'},
      {id: 'justificativa', posicao: 0,
        pergunta: 'Que dado, operação ou argumento sustenta esse resultado?',
        acao: 'Mostre a passagem entre o dado usado e sua conclusão.'}
    ]
  }
};

function exigir(condicao, mensagem) {
  if (!condicao) throw new TypeError(mensagem);
}

// Offsets de textarea em UTF-16, fim exclusivo. A saída nunca copia o texto.
function paragrafos(texto) {
  const partes = [];
  for (const {index, 0: linha} of texto.matchAll(/[^\r\n]+/gu)) {
    const inicio = index + linha.length - linha.trimStart().length;
    if (linha.trim()) partes.push({inicio, fim: inicio + linha.trim().length});
  }
  return partes;
}

function validarMarcacoes(texto, criterios, marcacoes) {
  exigir(Array.isArray(marcacoes) && marcacoes.length <= criterios.length, 'Marcações inválidas');
  const porId = new Map();
  if (!marcacoes.length) return porId;
  const segmentos = new Intl.Segmenter('pt-BR').segment(texto);
  const limite = i => Number.isInteger(i) && i >= 0 &&
    (i === texto.length || segmentos.containing(i)?.index === i);
  for (const {criterio, inicio, trecho, estado} of marcacoes) {
    exigir(criterios.some(c => c.id === criterio) && !porId.has(criterio), 'Critério inválido ou repetido');
    exigir(['rever', 'localizei'].includes(estado), 'Autoavaliação inválida');
    exigir(typeof trecho === 'string' && trecho.trim() && limite(inicio) &&
      limite(inicio + trecho.length) && texto.startsWith(trecho, inicio), 'Selecione de novo o trecho no texto atual');
    porId.set(criterio, {estado, faixa: {inicio, fim: inicio + trecho.length}});
  }
  return porId;
}

// Só sinalizar fatos observáveis, não inferir se a tese ou o raciocínio está certo.
const normal = s => s.normalize('NFC').trim().replace(/\s+/gu, ' ');
function observar(criterio, texto, partes) {
  const ler = ({inicio, fim}) => texto.slice(inicio, fim);
  if (criterio === 'tese' && ler(partes[0]).endsWith('?'))
    return 'O primeiro parágrafo termina em pergunta. Onde você dá a sua resposta?';
  if (criterio === 'coesao' && partes.length > 1 && normal(ler(partes[0])) === normal(ler(partes[1])))
    return 'Os dois primeiros parágrafos se repetem. O que o segundo poderia acrescentar?';
  if (criterio === 'justificativa' && /^[+−-]?\d+(?:[.,/]\d+)?%?[.]?$/u.test(texto.trim()))
    return 'Você escreveu só o valor. O comando pede também o raciocínio?';
  return null;
}

export function criarOficina({criarCatalogo}) {
  exigir(typeof criarCatalogo === 'function', 'Informe uma fonte de itens validada');
  function revisarTexto(registro, tentativa) {
    exigir(tentativa.autorizado === true, 'Autorize a leitura desta versão do texto');
    const {id, ocorrencia, versao, tipo, correcao} = registro;
    exigir(criarCatalogo([registro]).buscar().total === 1 &&
      ['id','ocorrencia','versao'].every(k => registro[k] === tentativa[k]), 'Item incompatível');
    exigir(correcao !== 'anulada', 'Item anulado');
    const rubrica = tipo === 'discursiva' ? rubricas.discursiva :
      (['redação','redacao'].includes(tipo) && registro.genero === 'dissertativo-argumentativo' ?
        rubricas.argumentativa : null);
    exigir(rubrica && tentativa.versaoRubrica === rubrica.versao, 'Rubrica ou gênero incompatível');

    const {texto, marcacoes = []} = tentativa;
    exigir(typeof texto === 'string' && texto.length <= 20000 && texto.isWellFormed() && texto.trim(),
      'Escreva uma resposta de até 20 mil caracteres');
    const partes = paragrafos(texto);
    const marcas = validarMarcacoes(texto, rubrica.criterios, marcacoes);
    const comentarios = rubrica.criterios.map(({id, pergunta, acao, posicao}) => {
      const marca = marcas.get(id);
      return {criterio: id, pergunta, acao, observacao: marca ? null : observar(id, texto, partes),
        origem: marca ? 'autoavaliacao' : 'roteiro',
        estado: marca?.estado ?? 'a_conferir',
        faixa: marca?.faixa ?? partes.at(posicao) ?? null};
    });
    const foco = comentarios.find(c => c.estado === 'rever') ??
      comentarios.find(c => c.observacao) ?? comentarios.find(c => c.estado === 'a_conferir');
    return {id, ocorrencia, versao, versaoRubrica: rubrica.versao,
      espelhoOficial: correcao === 'oficial' && registro.espelhoVerificado === true &&
        typeof registro.fonteCorrecao === 'string' ?
        {url: new URL(registro.fonteCorrecao).href} : null,
      origem: 'orientacao_pedagogica', acertou: null, comentarios,
      objetivo: foco ? {criterio: foco.criterio, acao: foco.acao, faixa: foco.faixa} : null};
  }

  // Compara duas cópias privadas, sem confiar em estados anteriores enviados pelo cliente.
  // Mudar um trecho não comprova avanço nem gera evidência para o modelo de domínio.
  function acompanharReescrita(registro, anterior, atual) {
    const {objetivo} = revisarTexto(registro, anterior);
    const revisao = revisarTexto(registro, atual);
    if (!objetivo) return {revisao, retomada: null};
    const {criterio, faixa} = objetivo;
    const novo = revisao.comentarios.find(c => c.criterio === criterio);
    const igual = normal(anterior.texto) === normal(atual.texto);
    const preservado = faixa && normal(atual.texto).includes(
      normal(anterior.texto.slice(faixa.inicio, faixa.fim)));
    const estado = igual ? 'sem_alteracao' :
      novo.origem !== 'autoavaliacao' ? 'localize_o_trecho' :
      preservado ? 'trecho_original_presente' : 'conferir_reescrita';
    return {revisao, retomada: {criterio, estado, pergunta: novo.pergunta, antes: faixa,
      depois: novo.origem === 'autoavaliacao' ? novo.faixa : null}};
  }

  return {revisarTexto, acompanharReescrita};
}
