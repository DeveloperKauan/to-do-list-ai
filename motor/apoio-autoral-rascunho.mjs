// Pré-triagem estrutural de apoio autoral PRIVADO. Recebe apenas JSON de
// operação editorial e, opcionalmente, a foto privada do exercício já curado.
// Não lê arquivos, rede ou mídias, não autoriza, projeta ou persiste conteúdo.
import {selarArtefatoEditorial} from './conteudo.mjs';
import {selarExercicioAutoral} from './exercicio-autoral.mjs';

const slug = x => typeof x === 'string' && /^[a-z0-9][a-z0-9._-]{0,71}$/.test(x);
const autoral = x => slug(x) && x.startsWith('autoral-') && x.length > 8;
const positivo = x => Number.isSafeInteger(x) && x > 0;
const hash = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const texto = (x,n) => typeof x === 'string' && x.length > 0 && x.length <= n &&
  x.trim() === x && !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x);
const gates = ['direitos_confirmados','custodia_binaria_oficial','literalidade_oficial',
  'qa_humana','integracao','pontuacao','publicacao','treino_ativo'];
const etapas = ['enunciado','primeiro_passo','dica_1','dica_2','resolucao'];
const tiposRaster = ['image/png','image/jpeg','image/webp'];
const tipo = 'apoio-autoral-rascunho-v1';

function exigir(ok) {
  if (!ok) throw new TypeError('Envelope de apoio autoral inválido.');
}
function campos(x, nomes) {
  exigir(x && Object.getPrototypeOf(x) === Object.prototype);
  exigir(Reflect.ownKeys(x).length === nomes.length && nomes.every(k => {
    const d = Object.getOwnPropertyDescriptor(x,k);
    return d && d.enumerable && Object.hasOwn(d,'value');
  }));
}
function lista(x, min, max) {
  exigir(Array.isArray(x) && Object.getPrototypeOf(x) === Array.prototype &&
    x.length >= min && x.length <= max && Reflect.ownKeys(x).length === x.length + 1);
  for (let i = 0; i < x.length; i++) {
    const d = Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d && d.enumerable && Object.hasOwn(d,'value'));
  }
}
// A foto de exercício precisa ser JSON estável: não executar getters nem
// misturar dados ocultos ao hash. A validação do schema continua no motor.
function fotoJson(x, nivel = 0) {
  exigir(nivel <= 4);
  if (x === null || ['string','number','boolean'].includes(typeof x)) return x;
  if (Array.isArray(x)) {
    lista(x,0,32);
    return x.map((_,i)=>fotoJson(Object.getOwnPropertyDescriptor(x,String(i)).value,nivel+1));
  }
  exigir(x && Object.getPrototypeOf(x) === Object.prototype);
  const chaves = Reflect.ownKeys(x);
  exigir(chaves.length <= 16 && chaves.every(k=>typeof k === 'string'));
  campos(x,chaves);
  return Object.fromEntries(chaves.map(k=>[k,
    fotoJson(Object.getOwnPropertyDescriptor(x,k).value,nivel+1)]));
}
function vinculo(e, exercicio) {
  if (e.seloExercicio === null) {
    exigir(exercicio === null);
    return 'sem_selo_de_exercicio';
  }
  exigir(hash(e.seloExercicio) && exercicio !== null);
  const foto = fotoJson(exercicio);
  let selo;
  try {
    selo = selarExercicioAutoral(foto);
  } catch {
    exigir(false);
  }
  exigir(foto.id === e.identidade.id && foto.versao === e.identidade.versao &&
    selo === e.seloExercicio);
  // Validação do selo da foto recebida, NÃO comprovação de licença, vigência,
  // titularidade, liberação, associação curricular real ou qualidade.
  return 'selo_correspondente_sem_autorizacao';
}

export function inspecionarApoioAutoralRascunho(e, exercicio = null) {
  campos(e,['tipo','identidade','seloExercicio','primeiroPasso','dicas','resolucao','midias','gates']);
  exigir(e.tipo === tipo);
  campos(e.identidade,['id','versao']);
  exigir(autoral(e.identidade.id) && positivo(e.identidade.versao));
  campos(e.gates,gates);
  exigir(gates.every(k => e.gates[k] === false));

  campos(e.primeiroPasso,['texto']);
  exigir(texto(e.primeiroPasso.texto,400));
  lista(e.dicas,2,2);
  for (let i = 0; i < 2; i++) {
    const d = e.dicas[i];
    campos(d,['ordem','texto']);
    exigir(d.ordem === i+1 && texto(d.texto,800));
  }
  exigir(new Set([e.primeiroPasso.texto,...e.dicas.map(d=>d.texto)]).size === 3);
  campos(e.resolucao,['passos']);
  lista(e.resolucao.passos,1,12);
  exigir(e.resolucao.passos.every(p=>texto(p,1600)) &&
    e.resolucao.passos.reduce((n,p)=>n+p.length,0) <= 8000);

  // Limite estrutural local, não política de armazenamento/upload. A etapa
  // declarada não prova que o alt/figura/texto deixam de revelar a resposta.
  lista(e.midias,0,32);
  const ids = new Set(), hashes = new Set();
  const porEtapa = Object.fromEntries(etapas.map(k=>[k,0]));
  for (const m of e.midias) {
    campos(m,['id','etapa','uri','sha256','mime','bytes','alt','credito','licencaDeclarada']);
    exigir(slug(m.id) && !ids.has(m.id) && etapas.includes(m.etapa) &&
      hash(m.sha256) && !hashes.has(m.sha256) &&
      m.uri === 'prepara-asset:sha256:'+m.sha256 &&
      tiposRaster.includes(m.mime) && positivo(m.bytes) &&
      texto(m.alt,400) && texto(m.credito,160) &&
      m.licencaDeclarada === 'propria_pendente_verificacao');
    ids.add(m.id);
    hashes.add(m.sha256);
    porEtapa[m.etapa]++;
  }
  const vinculoExercicio = vinculo(e,exercicio);
  // O tipo separa este selo do exercício e do descritor de triagem. Nenhum
  // selo de rascunho é liberação; não emitir recibo, mesmo se houver vínculo.
  const sha256Rascunho = selarArtefatoEditorial(e);
  // Nunca retornar bloco de apoio, enunciado, alt, crédito, URI, resposta,
  // identidade ativa ou mídia. Semântica tem de ser revisada por humanos.
  return Object.freeze({estado:'quarentena_editorial',tipo,sha256Rascunho,
    vinculoExercicio,quantidadeDicas:e.dicas.length,
    quantidadePassosResolucao:e.resolucao.passos.length,
    midiasDeclaradas:e.midias.length,midiasPorEtapa:Object.freeze(porEtapa),
    liberados:0,pontuaveis:0,publicados:0});
}
