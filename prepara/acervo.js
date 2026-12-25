import { icon, mascot } from './ui.js';
import { abrirIndice, buscar, campos as filtros } from './acervo-indice.js';

const el = (tag, classe = '', texto = '') => {
  const no = document.createElement(tag);
  no.className = classe;
  no.textContent = texto;
  return no;
};
function botao(texto, acao, classe = 'plain') {
  const b = el('button', 'btn ' + classe, texto);
  b.type = 'button';
  b.addEventListener('click', acao);
  return b;
}
function focar(no) {
  if (!no.matches('input, button, a[href], select')) no.tabIndex = -1;
  no.focus({ preventScroll: true });
  no.scrollIntoView({ block: 'nearest' });
}
const titulo = o => 'Enem ' + o.edicao + ' · Questão ' + o.numero + (o.idioma ? ' · ' + o.idioma : '');
function refinamento(chave, opcoes, valores) {
  const grupo = el('fieldset');
  grupo.dataset.motion = 'filter';
  grupo.append(el('legend', '', filtros[chave]));
  const lista = new Map(opcoes.map(f => [String(f.valor), f.total]));
  for (const v of valores) if (!lista.has(v)) lista.set(v, 0);
  const multiplo = chave === 'edicao';
  const controle = el(multiplo ? 'div' : 'select', multiplo ? 'recortes' : '');
  if (!multiplo) {
    controle.name = chave;
    controle.setAttribute('aria-label', filtros[chave]);
    controle.add(new Option('Qualquer', ''));
  }
  for (const [v, n] of lista) {
    const rotulo = v + ' (' + n + ')';
    if (multiplo) {
      const label = el('label'), check = el('input');
      Object.assign(check, { type: 'checkbox', name: chave, value: v, checked: valores.includes(v) });
      label.append(check, el('span', '', rotulo));
      controle.append(label);
    } else {
      controle.add(new Option(rotulo, v, false, valores.includes(v)));
    }
  }
  grupo.append(controle);
  return grupo;
}

function formulario(facetas, consulta, pesquisar) {
  const form = el('form', 'consulta panel');
  // HTML constante e ícones do projeto. Todo valor do catálogo é inserido como texto.
  form.innerHTML = '<div class="linhaBusca"><label class="search">' + icon('search') +
    '<input type="search" aria-label="Buscar referências" name="q" maxlength="200" autocomplete="off" ' +
    'placeholder="Assunto ou habilidade"></label><button class="btn primary">Buscar</button></div>';
  form.elements.q.value = consulta.get('q') || '';
  const resumo = el('details'), extras = el('div', 'refinar');
  for (const k of Object.keys(filtros)) {
    const opcoes = facetas[k] ?? [];
    if (!opcoes.length && !consulta.has(k)) continue;
    extras.append(refinamento(k, opcoes, consulta.getAll(k)));
  }
  const n = Object.keys(filtros).filter(k => consulta.has(k)).length;
  const acoes = el('div', 'between');
  acoes.append(el('button', 'btn soft small', 'Aplicar filtros'),
    botao('Limpar filtros', () => pesquisar(new URLSearchParams()), 'plain small'));
  resumo.append(el('summary', '', 'Filtrar referências' + (n ? ' (' + n + ')' : '')), extras, acoes);
  form.append(resumo);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (v.trim()) params.append(k, v.trim());
    pesquisar(params);
  });
  return form;
}

function resultado(o, abrir) {
  const card = el('article', 'panel ficha');
  const n = el('span', 'numero', 'Q' + o.numero);
  const rotulo = el('div');
  rotulo.append(el('small', '', 'Enem ' + o.edicao + ' · ' + o.dia + 'º dia' + (o.idioma ? ' · ' + o.idioma : '')), el('h3', '', o.assunto));
  const topo = el('div', 'row');
  topo.append(n, rotulo);
  const acao = el('a', 'btn plain small', 'Ver referência');
  acao.href = '#questoes/' + o.id;
  acao.setAttribute('aria-label', 'Ver referência · ' + titulo(o));
  acao.addEventListener('click', e => {
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) abrir(o);
  });
  acao.insertAdjacentHTML('beforeend', icon('arrow-right'));
  const base = el('div', 'between');
  base.append(el('small', '', o.disciplina + ' · Só consulta'), acao);
  card.append(topo, el('p', '', o.habilidade), base);
  return card;
}

function referencia(o) {
  const fonte = el('article', 'panel fonte');
  fonte.innerHTML = mascot;
  const abrir = el('a', 'btn primary', 'Abrir caderno oficial');
  Object.assign(abrir, { href: o.url, target: '_blank', rel: 'noopener noreferrer' });
  abrir.insertAdjacentHTML('beforeend', icon('arrow-up-right'));
  const alternativa = el('a', 'btn plain small', 'Ir ao acervo do Inep');
  Object.assign(alternativa, { href: o.fonte, target: '_blank', rel: 'noopener noreferrer' });
  fonte.append(el('b', '', o.dia + 'º dia · ' + o.caderno + ' · Aplicação regular'), el('h2', '', 'Página ' + o.pagina + ' do PDF'),
    el('p', '', 'Procure a questão ' + o.numero + (o.idioma ? ' na opção de ' + o.idioma.toLowerCase() : '') + ' nesta página.'), abrir,
    el('small', '', 'O PDF abre em outra aba.'), alternativa);
  if (o.anoAplicacao !== o.edicao) {
    fonte.append(el('small', '', 'Edição ' + o.edicao + ', aplicada em ' + o.anoAplicacao + '.'));
  }
  if (o.textoBasePagina) {
    const base = el('a', 'btn plain small', 'Ler texto-base · página ' + o.textoBasePagina);
    Object.assign(base, { href: o.url.split('#')[0] + '#page=' + o.textoBasePagina, target: '_blank', rel: 'noopener noreferrer' });
    fonte.append(base);
  }
  return fonte;
}

export function criarAcervo() {
  let raiz, indice, tarefa, consulta = new URLSearchParams(), cursor = 0, voltarPara,
    abertoDaBusca = false;
  const vistas = new Set();
  const lista = new URL('./acervo-enem.json', import.meta.url);
  function listar() {
    const { itens, total, proximo, facetas } = buscar(indice, consulta, cursor);
    const cab = el('div', 'entreTitulo');
    cab.innerHTML = '<h1>Consultar questões do <em>Enem</em></h1>' + mascot;
    const contexto = el('p', '', 'Enem ' + [...indice.edicoes].reverse().join(', ').replace(/, ([^,]*)$/, ' e $1') +
      '. Cadernos azuis dos 1º e 2º dias da aplicação nacional regular. Só consulta: abra o PDF oficial para ler a questão. Não há resolução nem correção aqui. Inglês e espanhol têm referências separadas; na prova, você escolhe um idioma. Assunto e habilidade são sugestões do Prepara, não da banca.');
    contexto.className = 'acervoContexto';
    const painel = el('div', 'consultaLayout'), respostas = el('section', 'respostas');
    function pesquisar(params) {
      consulta = params;
      cursor = 0;
      voltarPara = null;
      listar();
    }
    painel.append(formulario(facetas, consulta, pesquisar), respostas);
    const contagem = el('h2', '', total === 1 ? '1 referência' : total.toLocaleString('pt-BR') + ' referências');
    contagem.setAttribute('role', 'status');
    const grade = el('div', 'fichas');
    let foco = contagem;
    respostas.append(contagem);
    if (!total) {
      respostas.append(el('p', '', 'Tente outro assunto ou retire um filtro.'),
        botao('Ver todas as referências', () => pesquisar(new URLSearchParams()), 'soft'));
    } else {
      respostas.append(el('small', '', (cursor+1) + '–' + (cursor+itens.length) + ' de ' + total));
    }
    for (const o of itens) {
      const card = resultado(o, () => { voltarPara = o.id; abertoDaBusca = true; });
      if (voltarPara === o.id) foco = card.querySelector('a');
      grade.append(card);
    }
    const acoes = el('div', 'between');
    if (cursor) acoes.append(botao('Anteriores', () => { cursor -= 12; listar(); }, 'outline small'));
    if (proximo !== null) acoes.append(botao('Próximas', () => { cursor = proximo; listar(); }, 'outline small'));
    respostas.append(grade, acoes);
    const outros = el('a', 'btn plain small', 'Treinar com os exemplos da demonstração');
    outros.href = '#exemplos';
    const retorna = !!voltarPara;
    voltarPara = undefined;
    raiz.replaceChildren(cab, contexto, painel, outros);
    if (retorna || consulta.size || cursor) focar(foco);
    else focar(cab.firstElementChild);
  }

  function mostrar(o) {
    vistas.add(o.id);
    const voltarBusca = el('a', 'btn back plain', 'Voltar à busca');
    voltarBusca.href = '#questoes';
    voltarBusca.insertAdjacentHTML('beforeend', icon('arrow-left'));
    voltarBusca.addEventListener('click', e => {
      if (abertoDaBusca && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        history.back();
      }
    });
    const h = el('h1', '', titulo(o));
    const topo = el('div', 'entreTitulo');
    topo.append(h);
    const corpo = el('div', 'treinoLayout'), painel = el('section', 'panel treino');
    painel.append(el('small', '', o.disciplina + ' · ' + o.assunto), el('h2', '', o.habilidade),
      el('small', '', 'Classificação sugerida pelo Prepara'),
      el('p', '', 'Só consulta: o enunciado, as alternativas e as imagens, quando houver, estão no PDF do caderno oficial. Esta ficha não tem dicas, resolução nem correção.'));
    const busca = new URLSearchParams(consulta);
    busca.set('edicao', o.edicao);
    busca.set('disciplina', o.disciplina);
    busca.set('assunto', o.assunto);
    // Não sugerir “mesma habilidade” nem salvar histórico. Este lote só tem etiquetas sugeridas.
    const extra = buscar(indice, busca).itens.find(x => !vistas.has(x.id));
    if (extra) {
      const link = el('a', 'btn soft full', 'Consultar outra referência do assunto');
      link.href = '#questoes/' + extra.id;
      link.addEventListener('click', e => {
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          history.replaceState(null, '', link.href);
          mostrar(extra);
        }
      });
      painel.append(link);
    }
    corpo.append(referencia(o), painel);
    raiz.replaceChildren(voltarBusca, topo, corpo);
    window.scrollTo(0, 0);
    focar(h);
  }

  function montar(id) {
    if (!id) {
      abertoDaBusca = false;
      return listar();
    }
    const item = indice.itens.find(x => x.id === id);
    if (item) return mostrar(item);
    const p = el('p', '', 'Esta referência não está no acervo atual.');
    p.setAttribute('role', 'alert');
    raiz.replaceChildren(el('h1', '', 'Referência indisponível'), p,
      botao('Voltar à busca', () => { location.hash = 'questoes'; }, 'outline'));
    focar(p);
  }

  async function carregar(id) {
    const ctrl = tarefa = new AbortController();
    const msg = el('p', '', 'Abrindo acervo…');
    msg.setAttribute('role', 'status');
    raiz.replaceChildren(msg);
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const res = await fetch(lista, { credentials: 'omit', mode: 'same-origin', referrerPolicy: 'no-referrer',
        redirect: 'error', signal: ctrl.signal });
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) throw new Error();
      const dados = abrirIndice(await res.json());
      if (tarefa === ctrl && raiz) {
        indice = dados;
        montar(id);
      }
    } catch {
      if (tarefa === ctrl && raiz) {
        const erro = el('p', '', 'Confira sua conexão e tente abrir de novo.');
        erro.setAttribute('role', 'alert');
        raiz.replaceChildren(el('h1', '', 'Acervo indisponível'), erro,
          botao('Tentar de novo', () => carregar(id), 'outline'));
        focar(erro);
      }
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    sair() {
      tarefa?.abort();
      tarefa = raiz = null;
    },
    abrir(container, id) {
      raiz = container;
      if (indice) montar(id);
      else carregar(id);
    },
  };
}
