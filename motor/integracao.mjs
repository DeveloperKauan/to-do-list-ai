// Servidor. Uma foto do lote inteiro, nunca o subconjunto de uma busca.
// Após retificação, trocar o lote antes de aceitar a próxima tentativa.
import {criarSimulador} from './simulado.mjs';
import {diagnosticar} from './aprendizado.mjs';
import {criarCaderno, registrarTentativa} from './caderno.mjs';
import {criarOficina} from './rubrica.mjs';

const chave = ({id, versao, ocorrencia}) => JSON.stringify([id, versao, ocorrencia]);
const editorial = r => r.correcao==='editorial' || r.fonte?.tipo==='autoral' ||
  (typeof r.origem==='string' && r.origem.toLowerCase()==='autoral') ||
  [r.id,r.ocorrencia].some(x=>typeof x==='string' && /^autoral-/i.test(x));

export function prepararLote(registros, fonte) {
  if (typeof fonte?.criarCatalogo !== 'function' || typeof fonte.avaliar !== 'function')
    throw new TypeError('Informe uma fonte privada de itens e correções');
  const {criarCatalogo, avaliar} = fonte;
  const {revisarTexto, acompanharReescrita} = criarOficina(fonte);
  const {montarSimulado, permissoesDoItem} = criarSimulador(fonte);
  const copia = structuredClone(registros);
  if (copia.some(editorial)) throw new TypeError('Acervo autoral precisa de curadoria separada');
  const anuladas = new Set(copia.filter(r => r.correcao === 'anulada').map(r => r.id));
  const ativos = copia.filter(r => !anuladas.has(r.id));
  const {buscar} = criarCatalogo(ativos);
  const privados = new Map(ativos
    .filter(r => r.publicado === true && r.permissao === 'metadados')
    .map(r => [chave(r), r]));
  const liberados = new Map(), itens = [];
  // Recuperar a lista positiva do próprio catálogo: uma ocorrência anulada,
  // mesmo privada ou fora dos filtros, já vetou o ID todo neste ponto.
  let cursor = 0;
  do {
    const pagina = buscar({cursor, limite:100});
    if (pagina.proximo !== null && (!Number.isSafeInteger(pagina.proximo) ||
        pagina.proximo <= cursor || pagina.proximo > ativos.length))
      throw new TypeError('Cursor incompatível com a fonte');
    for (const grupo of pagina.itens) {
      const tempos = grupo.ocorrencias.map(o => {
        const r = privados.get(chave(o));
        if (!r || grupo.id !== o.id || liberados.has(chave(o)))
          throw new TypeError('Ocorrência incompatível com a fonte');
        liberados.set(chave(o), r);
        return r.segundos;
      });
      const segundos = tempos.every(v => Number.isSafeInteger(v) && v > 0)
        ? Math.max(...tempos) : null;
      itens.push({...grupo, segundos});
    }
    cursor = pagina.proximo;
  } while (cursor !== null);

  function registro(ref) {
    const r = liberados.get(chave(ref));
    if (!r) throw new TypeError('Questão ou versão indisponível');
    return r;
  }

  // A tentativa é um recibo autenticado do servidor, não o corpo de um POST.
  // Não enviar o evento privado junto com a correção.
  function corrigir(tentativa, resposta, contexto) {
    // Simulado sempre exige a rodada do servidor. Avaliação avulsa da
    // sequência é uma única questão, distinta do simulado cronometrado.
    if (contexto != null || tentativa.ambiente === 'simulado') {
      const {rodada, encerrado} = contexto ?? {};
      const ambiente = rodada?.modo === 'treino' ? 'treino' : 'simulado';
      if (!rodada || tentativa.ambiente !== ambiente ||
          !permissoesDoItem(rodada, tentativa, {registros:copia, encerrado, tentativa}).corrigir) {
        throw new TypeError('Correção indisponível nesta rodada');
      }
    }
    const r = registro(tentativa);
    if (r.tipo !== 'objetiva') throw new TypeError('Use a oficina de escrita');
    const {id, versao, ocorrencia, classificacao, trilhas} = r;
    const {tentativaId, em, ambiente, dica, chute, dificuldade} = tentativa;
    // A própria ocorrência autoriza a fonte e limita o tipo de resultado.
    // Um adaptador não pode promover um rascunho nem dar feedback sem revisão.
    let correcao;
    if (['pendente','revisão necessária'].includes(r.correcao)) {
      correcao={estado:r.correcao,acertou:null,explicacao:null};
    } else {
      if (r.correcao!=='oficial') throw new TypeError('Correção indisponível nesta ocorrência');
      const retorno = avaliar(r,{id, versao, ocorrencia, resposta});
      if (retorno?.estado!=='oficial' || typeof retorno.acertou!=='boolean')
        throw new TypeError('Resultado incompatível com o gabarito oficial da ocorrência');
      correcao={estado:'oficial',acertou:retorno.acertou,
        explicacao:r.resolucao==='revisada' && typeof retorno.explicacao==='string'
          ? retorno.explicacao : null};
    }
    const [e] = registrarTentativa(criarCaderno(), {
      tentativaId, id, versao, ocorrencia, em, ambiente, dica, chute, dificuldade,
      correcao:correcao.estado, acertou:correcao.acertou
    }).eventos;
    // Uma questão interdisciplinar ainda pode ser corrigida, mas não isola a causa.
    const habilidade = classificacao === 'revisada' && trilhas.length === 1
      ? trilhas[0].habilidade : null;
    return {correcao, evento:{...e, classificacao, habilidade, dificuldadeItem:r.dificuldade ?? null}};
  }

  return {
    buscar, corrigir,
    // Aplicar vetos vigentes sem substituir as classificações históricas por futuras.
    diagnosticar: (eventos, opcoes) => diagnosticar(eventos.filter(e => !anuladas.has(e.id)), opcoes),
    simulado: opcoes => montarSimulado(copia, opcoes),
    disponivelNoSimulado: (rodada, ref) =>
      permissoesDoItem(rodada, ref, {registros:copia, encerrado:false}).exibir && liberados.has(chave(ref)),
    itensDaSessao: () => structuredClone(itens),
    orientarTexto: t => revisarTexto(registro(t), t),
    orientarReescrita: (antes, depois) => acompanharReescrita(registro(depois), antes, depois)
  };
}
