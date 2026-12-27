// Jornada textual de bancada, sem I/O de rede ou correção. A fonte injetada é
// responsável pelas aprovações vigentes. O armazenamento só guarda progresso.
import {criarProgressoConvidado, migrarProgressoV22} from './progresso-convidado.mjs';

const codigo = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(x);
const texto = x => typeof x === 'string' && x.trim() !== '';
const mesma = (a,b) => a?.id === b.id && a.versao === b.versao && a.ocorrencia === b.ocorrencia;
const exigir = ok => { if (!ok) throw new TypeError('Etapa indisponível'); };

function referencia(r) {
  exigir(r && Reflect.ownKeys(r).length === 3 &&
    ['id','versao','ocorrencia'].every(k => codigo(Object.getOwnPropertyDescriptor(r,k)?.value)) &&
    r.id.startsWith('fixture-'));
  return {id:r.id, versao:r.versao, ocorrencia:r.ocorrencia};
}

export function criarJornadaConvidada({banco, armazenamento, jornadaV22}) {
  exigir(banco?.modo === 'somente-fixture-jornada-convidado');
  let ativa = null;

  function fichas() {
    const lista = banco.listar();
    const vistas = new Set();
    return lista.map(f => {
      const ref = referencia(f.ref), chave = JSON.stringify(ref);
      exigir(!vistas.has(chave) && texto(f.titulo));
      vistas.add(chave);
      return {ref, titulo:f.titulo, estado:f.estado};
    });
  }

  function decisao(f) {
    if (f?.estado !== 'aprovada_fixture') return null;
    const a = banco.autorizar({...f.ref});
    if (!mesma(a,f.ref) || a.autorizada !== true || a.completa !== true || a.revisada !== true ||
        !codigo(a.versaoLote) || !codigo(a.prova) || !['A-D','A-E'].includes(a.perfilAlternativas) ||
        (/^enem$/i.test(a.prova) && a.perfilAlternativas !== 'A-E')) return null;
    return {...f.ref, autorizada:true, completa:true, prova:a.prova,
      versaoLote:a.versaoLote, perfilAlternativas:a.perfilAlternativas};
  }

  const autorizar = ref => decisao(fichas().find(f => mesma(f.ref, ref)));
  const progresso = criarProgressoConvidado({armazenamento, autorizar});
  const resumo = (f,a) => ({ref:f.ref, titulo:f.titulo, somenteConsulta:!a});
  const normal = s => s.normalize('NFC').trim().toLowerCase();

  function buscar(termo = '') {
    exigir(typeof termo === 'string');
    const filtro = normal(termo);
    return fichas().filter(f => normal(f.titulo).includes(filtro)).map(f => resumo(f,decisao(f)));
  }

  function material(entrada) {
    const ref = referencia(entrada);
    const f = fichas().find(x => mesma(x.ref,ref));
    exigir(f);
    const a = decisao(f);
    if (!a) return {questao:resumo(f,null), a:null};
    const q = banco.lerQuestao({...ref},a.versaoLote);
    const letras = a.perfilAlternativas === 'A-E' ? 'ABCDE' : 'ABCD';
    exigir(mesma(q?.ref,ref) && q.versaoLote === a.versaoLote && q.tipo === 'texto' &&
      texto(q.enunciado) && Array.isArray(q.opcoes) && q.opcoes.length === letras.length);
    const opcoes = Array.from(q.opcoes,(o,i) => {
      exigir(o?.id === letras[i] && texto(o.texto));
      return {id:o.id, texto:o.texto};
    });
    exigir(new Set(opcoes.map(o => o.texto.trim().normalize('NFC'))).size === letras.length);
    return {a, questao:{...resumo(f,a), versaoLote:a.versaoLote, perfilAlternativas:a.perfilAlternativas,
      enunciado:q.enunciado, opcoes}};
  }

  // Uma única aprovação para o material e o rascunho de cada abertura.
  function abrir(ref, anterior) {
    const {questao:q,a} = material(ref);
    exigir(a);
    if (anterior) exigir(anterior.versaoLote === q.versaoLote &&
      anterior.perfilAlternativas === q.perfilAlternativas);
    const operacao = criarProgressoConvidado({armazenamento,autorizar:r => mesma(r,q.ref) ? a : null});
    const x = anterior ? operacao.retomar(q.ref) : operacao.iniciar(q.ref);
    exigir(x && (!anterior || anterior.tentativa === x.tentativa));
    ativa = x;
    return {questao:q, progresso:structuredClone(x)};
  }

  function atual(tentativa) {
    exigir(ativa && ativa.tentativa === tentativa);
    const x = progresso.retomar(ativa.ref);
    exigir(x && x.tentativa === tentativa && x.versaoLote === ativa.versaoLote &&
      x.perfilAlternativas === ativa.perfilAlternativas && x.escolha === ativa.escolha && x.dica === ativa.dica);
    return x;
  }

  function apoio(x,etapa) {
    const a = banco.lerApoio({...x.ref},x.versaoLote,etapa);
    exigir(mesma(a?.ref,x.ref) && a.versaoLote === x.versaoLote && a.etapa === etapa && texto(a.texto));
    return a.texto;
  }

  return Object.freeze({
    buscar, detalhe:ref => material(ref).questao,
    iniciar: ref => abrir(ref,null),
    pedirDica(tentativa) {
      const x = atual(tentativa);
      const dica = apoio(x,'dica_1');
      ativa = progresso.pedirDica(x.ref,tentativa);
      return {dica, progresso:structuredClone(ativa)};
    },
    selecionar(tentativa,letra) {
      const x = atual(tentativa);
      ativa = progresso.selecionar(x.ref,tentativa,letra);
      return structuredClone(ativa);
    },
    pausar(tentativa) {
      const x = atual(tentativa);
      ativa = null; // A escolha e o uso da dica já foram persistidos pela #28.
      return {ref:x.ref,tentativa};
    },
    retomar(ref) {
      const x = progresso.retomar(ref === undefined ? undefined : referencia(ref));
      return x ? abrir(x.ref,x) : null;
    },
    confirmar(tentativa) {
      const x = atual(tentativa);
      exigir(x.escolha !== null);
      const evento = progresso.responder(x.ref,tentativa,x.escolha);
      ativa = null;
      // Uma falha editorial depois da gravação não solicita uma segunda resposta.
      // O histórico local nunca é usado como permissão para buscar a resolução.
      let resolucao = null;
      try {
        const a = autorizar(x.ref);
        if (a?.versaoLote === x.versaoLote && a.perfilAlternativas === x.perfilAlternativas)
          resolucao = apoio(x,'resolucao');
      } catch { /* resposta já salva */ }
      return {evento,resolucao};
    },
    historico: () => progresso.historico(),
    legado: () => jornadaV22 ? migrarProgressoV22(jornadaV22) : null
  });
}
