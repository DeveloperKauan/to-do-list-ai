// Triagem de metadados de uma bancada privada. Não ingere o conteúdo, não
// cria exercícios, referências de sessão, recibos ou autorizações.
// Entrada esperada: JSON já decodificado por uma operação editorial privada.
import {selarArtefatoEditorial} from './conteudo.mjs';

const slug = x => typeof x === 'string' && /^[a-z0-9][a-z0-9._-]{0,71}$/.test(x);
const autoral = x => slug(x) && x.startsWith('autoral-') && x.length > 8;
const positivo = x => Number.isSafeInteger(x) && x > 0;
const hash = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const gates = ['direitos_confirmados','custodia_binaria_oficial','literalidade_oficial',
  'qa_humana','integracao','pontuacao','publicacao','treino_ativo'];
const estadosQa = ['pendente','bancada_sem_alteracao','bancada_propostas_na_leitura',
  'bancada_propostas_separadas'];
const camposRascunho = ['id','versao','referenciaPedagogica','sha256LeituraPrivada',
  'qaBancada','figuraAutoral','gates'];
function exigir(ok) {
  if (!ok) throw new TypeError('Descritor de rascunho autoral inválido.');
}
function campos(x, nomes) {
  exigir(x && Object.getPrototypeOf(x) === Object.prototype);
  const chaves = Reflect.ownKeys(x);
  exigir(chaves.length === nomes.length && nomes.every(k => {
    const d = Object.getOwnPropertyDescriptor(x,k);
    return d && d.enumerable && Object.hasOwn(d,'value');
  }));
}
function lista(x) {
  exigir(Array.isArray(x) && Object.getPrototypeOf(x) === Array.prototype && x.length >= 1 && x.length <= 500 &&
    Reflect.ownKeys(x).length === x.length + 1);
  for (let i = 0; i < x.length; i++) {
    const d = Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d && d.enumerable && Object.hasOwn(d,'value'));
  }
}
function localizador(x) {
  if (x === null) return null;
  campos(x,['idCatalogo','posicao','pagina']);
  exigir(slug(x.idCatalogo) && !x.idCatalogo.startsWith('autoral-') &&
    positivo(x.posicao) && positivo(x.pagina));
  // Indica somente uma referência de planejamento. Não é escopo curricular,
  // identidade canônica do exercício, prova da fonte ou vínculo de correção.
  return {idCatalogo:x.idCatalogo,posicao:x.posicao,pagina:x.pagina};
}

export function inspecionarLoteRascunhosAutorais(lote) {
  campos(lote,['versaoEsquema','loteId','rascunhos']);
  exigir(lote.versaoEsquema === 1 && slug(lote.loteId) &&
    lote.loteId.startsWith('rascunhos-') && lote.loteId.length > 10);
  lista(lote.rascunhos);
  const ids = new Set(), hashes = new Set();
  const qa = Object.fromEntries(estadosQa.map(k => [k,0]));
  const descritores = [];
  let figurasDeclaradas = 0, referenciasPedagogicas = 0;
  for (const r of lote.rascunhos) {
    campos(r,camposRascunho);
    exigir(autoral(r.id) && positivo(r.versao) && !ids.has(r.id) &&
      hash(r.sha256LeituraPrivada) && !hashes.has(r.sha256LeituraPrivada) &&
      estadosQa.includes(r.qaBancada) && typeof r.figuraAutoral === 'boolean');
    campos(r.gates,gates);
    exigir(gates.every(k => r.gates[k] === false));
    const referenciaPedagogica = localizador(r.referenciaPedagogica);
    ids.add(r.id);
    hashes.add(r.sha256LeituraPrivada);
    qa[r.qaBancada]++;
    figurasDeclaradas += Number(r.figuraAutoral);
    referenciasPedagogicas += Number(referenciaPedagogica !== null);
    descritores.push({id:r.id,versao:r.versao,referenciaPedagogica,
      sha256LeituraPrivada:r.sha256LeituraPrivada,qaBancada:r.qaBancada,
      figuraAutoral:r.figuraAutoral,gates:Object.fromEntries(gates.map(k => [k,false]))});
  }
  // Uma versão por ID e um hash de artefato por item neste lote. Não verifica
  // histórico de outros lotes, custódia binária ou autoria do conteúdo.
  descritores.sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const tipo = 'descritor-rascunho-autoral-v1';
  const sha256Descritor = selarArtefatoEditorial({tipo,versaoEsquema:1,
    loteId:lote.loteId,descritores});
  // Selo de METADADOS, em domínio separado do selo de um exercício.
  // Não entregar os descritores, a leitura privada ou qualquer DTO de ensino.
  return Object.freeze({estado:'quarentena_editorial',tipo,loteId:lote.loteId,
    quantidade:descritores.length,sha256Descritor,
    qaBancada:Object.freeze(qa),figurasDeclaradas,referenciasPedagogicas,
    liberados:0,pontuaveis:0,publicados:0});
}
