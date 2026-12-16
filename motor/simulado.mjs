// Servidor local. Não recebe alternativas, não pontua e não persiste respostas.
import {createHash} from 'node:crypto';

const texto = s => typeof s === 'string' && !!s.trim();
const liberada = r => r.publicado === true && r.permissao === 'metadados';
const positivo = n => Number.isSafeInteger(n) && n > 0;
const normal = s => s.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();
const ordenar = (a,b) => a.ordem < b.ordem ? -1 : a.ordem > b.ordem ? 1 : 0;
const sorteio = (...partes) => createHash('sha256').update(JSON.stringify(partes)).digest('hex');

function exigir(ok, aviso) {
  if (!ok) throw new TypeError(aviso);
}

function bloqueios(registros, anuladas) {
  exigir(Array.isArray(registros) && Array.isArray(anuladas) && anuladas.every(texto),
    'Informe o lote completo e os IDs canônicos anulados');
  const ids = new Set(anuladas);
  // Até uma variante oculta ou fora da consulta invalida o conteúdo inteiro.
  for (const r of registros) if (r.correcao === 'anulada') ids.add(r.id);
  return ids;
}

function apta(r, modo) {
  if (!positivo(r.segundos) || r.segundos > 86400 || r.classificacao !== 'revisada') return false;
  if (r.tipo === 'objetiva') return r.correcao === 'oficial' && r.resolucao === 'revisada';
  if (modo !== 'treino') return false;
  if (r.tipo === 'discursiva') return r.versaoRubrica === 'discursiva-1';
  return ['redacao','redação'].includes(r.tipo) && r.genero === 'dissertativo-argumentativo' &&
    r.versaoRubrica === 'argumentativa-1';
}

function gruposPorHabilidade(distribuicao, quantidade) {
  exigir(Array.isArray(distribuicao), 'Informe uma lista de habilidades');
  if (!distribuicao.length) return new Map([[null, {habilidade:null, quantidade, opcoes:[]}]]);
  const grupos = new Map();
  let soma = 0;
  for (const {habilidade, quantidade:n} of distribuicao) {
    exigir(texto(habilidade) && positivo(n) && !grupos.has(normal(habilidade)),
      'Use habilidades distintas com quantidades positivas');
    grupos.set(normal(habilidade), {habilidade, quantidade:n, opcoes:[]});
    soma += n;
  }
  exigir(soma === quantidade, 'A distribuição precisa somar o total de questões');
  return grupos;
}

export function criarSimulador({criarCatalogo}) {
  exigir(typeof criarCatalogo === 'function', 'Informe uma fonte de itens validada');
  // Sem cotas, qualquer trilha atende à busca. Com cotas, todos os filtros precisam
  // bater na trilha principal: uma habilidade auxiliar não sustenta evidência própria.
  function preencher(grupos, registros, {termo, filtros, semente, modo}) {
    const comCotas = !grupos.has(null);
    const porOcorrencia = new Map();
    const primaria = new Map();
    const porId = new Map();
    for (const r of registros) {
      if (!liberada(r)) continue;
      exigir(!porOcorrencia.has(r.ocorrencia), 'Ocorrência duplicada no lote');
      if (r.classificacao === 'revisada') {
        const chave = normal(r.trilhas[0].habilidade);
        if (!primaria.has(r.id)) primaria.set(r.id, chave);
        if (primaria.get(r.id) !== chave) primaria.set(r.id, null);
      }
      porOcorrencia.set(r.ocorrencia, r);
      if (!porId.has(r.id)) porId.set(r.id,[]);
      porId.get(r.id).push(comCotas ? {...r, trilhas:r.trilhas.slice(0,1)} : r);
    }
    // Buscar cada ID apenas uma vez, sem refazer as facetas do acervo por página.
    // As variantes sempre caem no mesmo bloco. Validar a consulta até com lote vazio.
    const lotes = [...porId.values()];
    for (let i=0; i<Math.max(1,lotes.length); i+=100) {
      const bloco = lotes.slice(i,i+100).flat();
      const pagina = criarCatalogo(bloco).buscar({termo, filtros, limite:100});
      for (const {id, ocorrencias} of pagina.itens) {
        if (!primaria.get(id)) continue; // principal incerta entre cadernos
        const grupo = grupos.get(comCotas ? primaria.get(id) : null);
        if (!grupo) continue;
        // Uma vaga por ID; só concorrem variantes que passaram em todos os filtros.
        const candidatas = ocorrencias.map(o => porOcorrencia.get(o.ocorrencia))
          .filter(r => apta(r,modo))
          .map(r => ({r, ordem:sorteio(semente,id,r.ocorrencia)}))
          .sort((a,b) => a.r.segundos - b.r.segundos || ordenar(a,b));
        if (candidatas.length) grupo.opcoes.push({r:candidatas[0].r, ordem:sorteio(semente,id)});
      }
    }
  }

  function referencia({id, versao, ocorrencia, numero, prova, edicao, anoAplicacao, caderno,
    tipo, fase, dia, serie, idioma, aplicacao, segundos, versaoRubrica}) {
    return {id, versao, ocorrencia, numero, prova, edicao, anoAplicacao, caderno, tipo,
      fase:fase ?? null, dia:dia ?? null, serie:serie ?? null, idioma:idioma ?? null,
      aplicacao:aplicacao ?? null, segundos, versaoRubrica:tipo === 'objetiva' ? null : versaoRubrica};
  }

  function montarSimulado(registros, {
    modo, quantidade, segundos, vistosAntes, anuladas = [], distribuicao = [],
    termo = '', filtros = {}, semente = 'simulado-1', ...extras
  }) {
    exigir(!Object.keys(extras).length && ['treino','avaliacao'].includes(modo),
      'Modo ou opção de simulado inválida');
    exigir(positivo(quantidade) && quantidade <= 300 && positivo(segundos) && segundos <= 86400,
      'Use de 1 a 300 questões e de 1 a 86400 segundos');
    exigir(texto(semente) && Array.isArray(vistosAntes) && vistosAntes.every(texto),
      'Informe a semente e o histórico de IDs, mesmo se vazio');
    exigir(filtros && typeof filtros === 'object' && !Array.isArray(filtros), 'Filtros inválidos');
    const excluidas = bloqueios(registros, anuladas);
    for (const id of vistosAntes) excluidas.add(id);
    const grupos = gruposPorHabilidade(distribuicao, quantidade);
    preencher(grupos, registros.filter(r => !excluidas.has(r.id)), {termo, filtros, semente, modo});

    const faltas = [];
    let minimo = 0;
    for (const {habilidade, quantidade:n, opcoes} of grupos.values()) {
      if (opcoes.length < n) faltas.push({habilidade, faltam:n-opcoes.length});
      opcoes.sort((a,b) => a.r.segundos - b.r.segundos || ordenar(a,b));
      for (const {r} of opcoes.slice(0,n)) minimo += r.segundos;
    }
    if (faltas.length) return {estado:'indisponivel', motivo:'acervo_insuficiente', faltas};
    if (minimo > segundos) return {estado:'indisponivel', motivo:'tempo_insuficiente', segundosMinimos:minimo};

    let folga = segundos - minimo;
    const escolhidas = [];
    for (const {quantidade:n, opcoes} of grupos.values()) {
      const fila = [...opcoes].sort(ordenar);
      for (let restam=n; restam>0; restam--) {
        // A reserva cobre os k itens mais curtos do grupo. Um sorteado mais
        // longo desloca o k-ésimo e só pode consumir a folga dessa diferença.
        const limite = opcoes[restam-1].r.segundos;
        const i = fila.findIndex(x => x.r.segundos <= limite + folga);
        const [item] = fila.splice(i,1);
        folga -= Math.max(0, item.r.segundos - limite);
        opcoes.splice(opcoes.indexOf(item),1);
        escolhidas.push(item);
      }
    }
    const itens = escolhidas.sort(ordenar).map(({r}) => referencia(r));
    return {estado:'pronto', modo, permiteDicas:modo === 'treino',
      liberarCorrecao:modo === 'treino' ? 'apos_tentativa' : 'ao_encerrar',
      segundos, segundosEstimados:segundos-folga, itens};
  }

  // Revalidar no lote ativo antes da exibição e da devolutiva. Rodada, tentativa
  // e encerramento vêm do servidor após conferir a titularidade, não do navegador.
  function permissoesDoItem(rodada, referenciaItem, {
    registros, anuladas = [], encerrado, tentativa = null
  }) {
    const negar = {exibir:false, dica:false, corrigir:false};
    if (rodada.estado !== 'pronto' || !['treino','avaliacao'].includes(rodada.modo) ||
        typeof encerrado !== 'boolean') return negar;
    const confere = r => ['id','versao','ocorrencia'].every(k => r[k] === referenciaItem[k]);
    const item = rodada.itens.find(confere);
    if (!item || bloqueios(registros,anuladas).has(item.id)) return negar;
    const atuais = registros.filter(r => r.id === item.id);
    const ativo = atuais.find(r => liberada(r) && confere(r));
    if (!ativo ||
        ativo.tipo !== item.tipo || !apta(ativo,rodada.modo) ||
        referencia(ativo).versaoRubrica !== item.versaoRubrica ||
        !criarCatalogo(atuais).buscar().total) return negar;
    const treino = rodada.modo === 'treino';
    const respondeu = tentativa !== null && confere(tentativa) && texto(tentativa.tentativaId) &&
      (item.versaoRubrica === null || tentativa.versaoRubrica === item.versaoRubrica);
    return {exibir:true, dica:treino && !encerrado && tentativa === null,
      corrigir:respondeu && (treino || encerrado)};
  }

  return {montarSimulado, permissoesDoItem};
}
