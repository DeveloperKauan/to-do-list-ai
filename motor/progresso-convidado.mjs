// Estado local do convidado. Não constitui prova de autoria, acerto ou domínio.
// A autorização síncrona vem do adaptador de material, nunca do armazenamento.
const chave = 'prepara-convidado-v3:questoes';
const limite = 160;
const codigo = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/u.test(x);
const campos = (x, nomes) => x !== null && typeof x === 'object' && !Array.isArray(x) &&
  Reflect.ownKeys(x).length === nomes.length && nomes.every(k =>
    Object.hasOwn(Object.getOwnPropertyDescriptor(x, k) ?? {}, 'value'));
const referencia = r => campos(r, ['id', 'versao', 'ocorrencia']) && [r.id, r.versao, r.ocorrencia].every(codigo);
const mesma = (a, b) => a.id === b.id && a.versao === b.versao && a.ocorrencia === b.ocorrencia;
const perfil = p => p === 'A-D' || p === 'A-E';
const alternativa = (p, x) => typeof x === 'string' && x.length === 1 &&
  (p === 'A-E' ? 'ABCDE' : 'ABCD').includes(x);

function exigir(ok) {
  if (!ok) throw new TypeError('Progresso convidado indisponível');
}

function validar(estado) {
  exigir(campos(estado, ['v', 'sequencia', 'rascunhos', 'historico']) && estado.v === 3 &&
    Number.isSafeInteger(estado.sequencia) && estado.sequencia >= 0);
  const vistos = new Set();
  for (const lista of [estado.rascunhos, estado.historico]) {
    exigir(Array.isArray(lista) && lista.length <= limite);
    for (const x of lista) {
      exigir(campos(x, ['ref', 'tentativa', 'versaoLote', 'perfilAlternativas', 'escolha', 'dica']) &&
        referencia(x.ref) && codigo(x.versaoLote) && perfil(x.perfilAlternativas) && typeof x.dica === 'boolean' &&
        Number.isSafeInteger(x.tentativa) && x.tentativa > 0 && x.tentativa <= estado.sequencia &&
        !vistos.has(x.tentativa) && ((lista === estado.rascunhos && x.escolha === null) ||
          alternativa(x.perfilAlternativas, x.escolha)));
      vistos.add(x.tentativa);
    }
  }
  const abertas = estado.rascunhos.map(({ref:r}) => JSON.stringify([r.id, r.versao, r.ocorrencia]));
  exigir(new Set(abertas).size === abertas.length);
}

// Migração na leitura. PreparaJornada.estudo() valida e sanitiza a V22.
// Preserva o cursor, inclusive pausa e pulo, sem regravar a chave antiga,
// importar automaticamente a V1 ou transformar IDs de demonstração em itens do banco.
export function migrarProgressoV22(jornada) {
  const anterior = jornada.estudo();
  exigir(anterior.disponivel === true && !anterior.invalido && !anterior.legadoInconsistente);
  if (anterior.valor === null) return null;
  const {v, run, events, filters} = anterior.valor;
  exigir(v === 1 && Array.isArray(events) && events.every(e => jornada.eventoValido(e)));
  const indice = run?.selected ?? null;
  exigir(indice === null || (Number.isInteger(indice) && indice >= 0 && indice < 4));
  exigir(run?.phase !== 'feedback' || indice !== null);
  const escolha = indice === null ? null : 'ABCD'[indice];
  return structuredClone({origem:'demo-v22', rodada:run, escolha, historico:events, filtros:filters});
}

export function criarProgressoConvidado({armazenamento, autorizar}) {
  exigir(typeof armazenamento?.getItem === 'function' && typeof armazenamento.setItem === 'function' &&
    typeof autorizar === 'function');

  function vigente(ref) {
    exigir(referencia(ref));
    const a = autorizar({...ref});
    if (!a || a.autorizada !== true || a.completa !== true || !mesma(a, ref) ||
        !codigo(a.versaoLote) || !codigo(a.prova) || !perfil(a.perfilAlternativas) ||
        (/^enem$/i.test(a.prova) && a.perfilAlternativas !== 'A-E')) return null;
    return {versaoLote:a.versaoLote, perfilAlternativas:a.perfilAlternativas};
  }

  function confere(x, a) {
    return a && x.versaoLote === a.versaoLote && x.perfilAlternativas === a.perfilAlternativas;
  }

  function ler() {
    const base = armazenamento.getItem(chave);
    exigir(base === null || (typeof base === 'string' && base.length <= 250000));
    const estado = base === null ? {v:3, sequencia:0, rascunhos:[], historico:[]} : JSON.parse(base);
    validar(estado);
    return {estado, base};
  }

  function salvar({estado, base}) {
    validar(estado);
    // Detecta mudanças já visíveis entre abas. Web Storage não oferece CAS.
    exigir(armazenamento.getItem(chave) === base);
    armazenamento.setItem(chave, JSON.stringify(estado));
  }

  function iniciar(ref) {
    const leitura = ler();
    const p = vigente(ref);
    exigir(p);
    const {rascunhos} = leitura.estado;
    const atual = rascunhos.find(x => mesma(x.ref, ref));
    if (atual) {
      exigir(confere(atual, p));
      return atual;
    }
    const x = {ref:{...ref}, tentativa:++leitura.estado.sequencia, ...p,
      escolha:null, dica:false};
    rascunhos.push(x);
    salvar(leitura);
    return x;
  }

  function alterar(ref, tentativa, acao, letra) {
    const leitura = ler();
    const {rascunhos, historico} = leitura.estado;
    const p = vigente(ref);
    const i = rascunhos.findIndex(x => x.tentativa === tentativa && mesma(x.ref, ref));
    exigir(i >= 0 && confere(rascunhos[i], p));
    const x = rascunhos[i];
    if (acao === 'dica') x.dica = true;
    else {
      exigir(alternativa(x.perfilAlternativas, letra));
      x.escolha = letra;
    }
    rascunhos.splice(i, 1);
    if (acao === 'responder') {
      historico.push(x);
      if (historico.length > limite) historico.shift();
    } else rascunhos.push(x);
    salvar(leitura);
    return x;
  }

  return Object.freeze({
    iniciar,
    selecionar: (ref, tentativa, letra) => alterar(ref, tentativa, 'selecionar', letra),
    pedirDica: (ref, tentativa) => alterar(ref, tentativa, 'dica'),
    responder: (ref, tentativa, letra) => alterar(ref, tentativa, 'responder', letra),
    retomar(ref) {
      if (ref !== undefined) exigir(referencia(ref));
      return ler().estado.rascunhos.findLast(x => (!ref || mesma(ref, x.ref)) &&
        confere(x, vigente(x.ref))) ?? null;
    },
    historico() {
      return ler().estado.historico.filter(x => confere(x, vigente(x.ref)));
    },
    // Fotografia explícita para consentimento; preserva todos os registros,
    // sem invalidar ou transferir material cuja autorização mudou.
    fotografiaImportavel() {
      const {estado}=ler();
      exigir([...estado.rascunhos,...estado.historico].every(x => confere(x,vigente(x.ref))));
      return structuredClone(estado);
    }
  });
}
