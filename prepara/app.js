import { questions, topics } from './demo.js';
import { state, fresh, save, load, persistent, diagnostic, record, overview, tentativaHistorica, escolhaValida, rascunhoObjeto } from './state.js';
import { $, safe, frame, home, action } from './ui.js';
import { dashboard, hasFirstDiagnosticDraft, praticasEmAndamento, catalog, matches, lesson, progress, writing, words, filters } from './workspace.js';
import { practice, tutorContent } from './practice.js';
import { lerPlano } from './plano-semanal.js';
import * as boot from './boot.js';
const { montarTreinoFixture } = boot;

const main = $('main');
const dialog = $('#tutor');
let page, context, options, toastTimer, acervo;
let redacaoFixture = null, conversaoFixture = null, jornadaConvidadaFixture = null, bancoPrivado = null, contaQa = null;
const has = (dict, key) => Object.hasOwn(dict, key);
function toast(text) {
  clearTimeout(toastTimer);
  $('#toast').textContent = text;
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 3200);
}
function persist(remember = persistent) {
  if (!save(remember)) toast('Não foi possível salvar. Mantenha a página aberta.');
}
function go(route) {
  if (location.hash === '#' + route) render();
  else location.hash = route;
}
function questionContext(exam, id) {
  const saved = exam ? state.pending : null;
  const q = exam ? diagnostic[state.run.length - (saved ? 1 : 0)] : questions[id];
  const key = (exam ? 'exam:' : 'practice:') + q.id;
  const guardado = state.drafts[key];
  // Leitura não substitui rascunhos legados nem materializa um novo vazio.
  const draft = rascunhoObjeto(guardado) ? guardado : {};
  return { exam, q, l: topics[q.topic], key, draft, attempt: saved };
}
// Só o gesto explícito de escolher ou pedir ajuda materializa o rascunho.
// Formatos antigos inválidos não fornecem escolha ou evidência de ajuda.
function prepararRascunho() {
  if (!rascunhoObjeto(context.draft)) context.draft = {};
  state.drafts[context.key] = context.draft;
  return context.draft;
}
function radioMarcado(form) {
  if (!form || form !== $('#answer')) return null;
  const marcados = form.querySelectorAll('input[type="radio"][name="choice"]:checked');
  const radio = marcados.length === 1 ? marcados[0] : null;
  return radio instanceof HTMLInputElement && radio.form === form && radio.checked ? radio : null;
}
function valorMarcado(radio, q) {
  if (!radio) return null;
  const escolha = Number(radio.value);
  return String(escolha) === radio.value && escolhaValida(q, escolha) ? escolha : null;
}
// O plano é uma preferência separada. Relê na entrada, sem tocar
// no progresso, sem inferir edição ou substituir as questões da demo.
function lerPreferenciaLocal() {
  let storage = null;
  try { storage = window.localStorage; } catch {}
  return lerPlano(storage);
}
function etapaDaRodada() {
  if (state.pending || hasFirstDiagnosticDraft() || (state.run.length > 0 && state.run.length < diagnostic.length))
    return 'em-andamento';
  return state.run.length === diagnostic.length ? 'concluida' : 'nao-iniciada';
}
function render() {
  acervo?.sair();
  redacaoFixture?.sair();
  conversaoFixture?.sair();
  jornadaConvidadaFixture?.sair();
  bancoPrivado?.sair();
  contaQa?.sair();
  const [route, id, ...subrota] = location.hash.slice(1).split('/');
  const consultaPrivada = bancoPrivado && route === 'questoes' && id === 'banco' && !subrota.length;
  const retornoHistorico = page === 'historico' && route === 'progresso' ? context.attempt?.historicoId : null;

  if (dialog.open) dialog.close();
  context = {};
  const titles = {
    inicio: 'Cursinho para o vestibular',
    painel: 'Meu painel',
    planejar: 'Meu plano semanal',
    aulas: 'Aulas',
    aula: 'Aula',
    questoes: consultaPrivada ? 'Banco de questões · Consulta privada' : id === 'provao' ? 'Referências do Provão Paulista' : 'Referências do Enem',
    exemplos: 'Questões da demonstração',
    questao: 'Prática',
    diagnostico: 'Diagnóstico',
    resultado: 'Resultado',
    progresso: 'Progresso',
    historico: 'Histórico de respostas',
    redacao: 'Redação',
  };
  // Rota exclusivamente da bancada opt-in; o boot estático não a conhece.
  if (jornadaConvidadaFixture && route === 'pratica-convidado' && !subrota.length && (id === undefined || id === 'historico'))
    titles[route] = 'Prática de convidado · Bancada';
  page = has(titles, route) ? route : 'inicio';
  if (page === 'diagnostico' && state.run.length === diagnostic.length && !state.pending) page = 'resultado';
  if (page === 'resultado' && state.run.length !== diagnostic.length) page = 'painel';
  if (page === 'aula' && !has(topics, id)) page = 'aulas';
  if (page === 'questao' && !has(questions, id)) page = 'exemplos';
  if (page === 'aula') context.l = topics[id];
  if (['painel', 'resultado', 'progresso'].includes(page) && state.answers.length) {
    const priority = overview()[0];
    context = {
      l: topics[priority.id],
      q: priority.last ? priority.sample : null,
      attempt: priority.last,
      recommendation: true,
    };
  }
  if (page === 'redacao') context.writing = true;
  if (['questao', 'diagnostico'].includes(page)) context = questionContext(page === 'diagnostico', id);
  if (page === 'historico' && !subrota.length) {
    const attempt = tentativaHistorica(id);
    if (attempt) context = { q: questions[attempt.id], exam: false, attempt, historico: true };
  }
  if (['aulas', 'exemplos'].includes(page) && filters.page !== page)
    Object.assign(filters, { subject: '', status: '', search: '', page });
  const content = {
    inicio: () => {
      const etapa = etapaDaRodada();
      return home(state.answers.length || state.read.length || etapa === 'concluida',
        hasFirstDiagnosticDraft(), etapa === 'em-andamento', praticasEmAndamento(), lerPreferenciaLocal());
    },
    painel: () => dashboard(false, lerPreferenciaLocal()),
    resultado: () => dashboard(true),
    aulas: () => catalog(false),
    exemplos: () => catalog(true),
    aula: () => lesson(context.l),
    questao: () => practice(context),
    diagnostico: () => practice(context),
    progresso: () => progress(retornoHistorico),
    historico: () => context.attempt ? practice(context) : '<div class="narrow"><h1>Tentativa indisponível</h1><p role="alert">Este registro não está disponível nesta versão da demonstração. Nenhuma nova tentativa foi registrada.</p><a class="btn outline" href="#progresso">Voltar ao histórico</a></div>',
    redacao: writing,
  };
  document.title = (page === 'aula' ? context.l.title : titles[page]) + ' · Prepara';
  frame(page === 'pratica-convidado' && id === 'historico' ? 'progresso' :
    ({ aula: 'aulas', diagnostico: 'painel', resultado: 'painel', historico: 'progresso', 'pratica-convidado': 'questoes' }[page] || page));
  if (page === 'pratica-convidado') {
    $('header [data-act="tutor"]')?.remove();
    $('footer span').textContent = 'Bancada convidado · Questões fictícias · Sem nota';
    main.innerHTML = '<div class="wrap workspace"></div>';
    jornadaConvidadaFixture.montar({ raiz: main.firstElementChild, historico: id === 'historico' });
    return;
  }
  if (page === 'historico') {
    $('header [data-act="tutor"]')?.remove();
    $('footer span').textContent = 'Histórico de exemplos · Só leitura';
  }
  if (page === 'planejar') {
    $('header [data-act="tutor"]')?.remove();
    $('footer span').textContent = 'Plano semanal · Preferência local';
    main.innerHTML = '<div class="wrap workspace planejar"><p role="status">Abrindo plano semanal…</p></div>';
    const cont = main.firstElementChild;
    const objetivoLegado = state.goal;
    const etapa = etapaDaRodada();
    const rodadaEmCurso = etapa === 'em-andamento', rodadaConcluida = etapa === 'concluida';
    const praticas = praticasEmAndamento();
    const teveAtividade = state.answers.length > 0;
    main.focus({ preventScroll: true });
    import('./plano-ui.js').then(({ montarPlanejar }) => {
      if (cont.isConnected) {
        montarPlanejar(cont, { objetivoLegado, rodadaEmCurso, rodadaConcluida, praticas });
        // Só a bancada de conversão, depois de uma resposta da demonstração.
        // Não transfere preferências, respostas ou identidade ao checkout.
        if (conversaoFixture && teveAtividade) conversaoFixture.montar({ raiz: cont });
      }
    }).catch(() => {
      if (cont.isConnected) {
        cont.innerHTML = '<h1>Plano indisponível</h1><p role="alert">Não foi possível abrir o plano semanal. Recarregue ou volte ao painel.</p><a class="btn outline" href="#painel">Voltar ao painel</a>';
        main.focus();
      }
    });
    return;
  }
  if (page === 'questoes') {
    $('header [data-act="tutor"]')?.remove();
    $('footer span').textContent = titles.questoes + ' · Só consulta';
    main.innerHTML = '<div class="wrap workspace acervo"><p role="status">Abrindo acervo…</p></div>';
    const cont = main.firstElementChild;
    main.focus({ preventScroll: true });
    if (consultaPrivada) {
      bancoPrivado.montar(cont);
      return;
    }
    if (bancoPrivado) main.insertAdjacentHTML('afterbegin', '<div class="wrap"><a class="btn outline small" href="#questoes/banco">Consultar banco privado</a></div>');
    if (acervo) acervo.abrir(cont, id, subrota);
    else import('./acervo.js').then(({ criarAcervo }) => {
      if (cont.isConnected) (acervo ||= criarAcervo()).abrir(cont, id, subrota);
    }).catch(() => {
      if (cont.isConnected) {
        cont.innerHTML = '<h1>Acervo indisponível</h1><p role="alert">Recarregue esta página para abrir as referências.</p>';
        main.focus();
      }
    });
    return;
  }
  main.innerHTML =
    page === 'inicio' ? content[page]() : `<div class="wrap workspace">${content[page]()}</div>`;
  if (redacaoFixture && (page === 'painel' || page === 'redacao')) redacaoFixture.montar({ pagina: page, raiz: main });
  if (contaQa && page === 'painel') contaQa.montarEntrada({ raiz: main });
  if (jornadaConvidadaFixture && ['inicio', 'painel', 'exemplos', 'progresso'].includes(page))
    jornadaConvidadaFixture.montarEntrada({ pagina: page, raiz: main });
  if (page === 'historico') {
    const h = main.querySelector('h1');
    h.tabIndex = -1;
    window.scrollTo(0, 0);
    h.focus({ preventScroll: true });
    return;
  }
  if (page === 'progresso' && retornoHistorico) {
    const alvo = [...main.querySelectorAll('a[href]')].find(a => a.getAttribute('href') === '#historico/' + retornoHistorico);
    if (alvo) {
      alvo.focus({ preventScroll: true });
      alvo.scrollIntoView({ block: 'nearest' });
      return;
    }
  }
  if (route === 'metodo') {
    const secao = $('#metodo');
    const titulo = secao.querySelector('h2');
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
    secao.scrollIntoView();
    return;
  }
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function showPractice() {
  main.querySelector('.workspace').innerHTML = practice(context);
  if (context.attempt) {
    const feedback = $('.feedback');
    feedback.focus({ preventScroll: true });
    feedback.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  } else {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
function revealPrompt(index) {
  if (context.q && !context.attempt && context.draft) {
    prepararRascunho().hint = true;
    persist();
  }
  const [prompt, answer] = options[index];
  $('#chat').insertAdjacentHTML(
    'beforeend',
    `<div class="bubble mine">${safe(prompt)}</div><div class="bubble">${safe(answer)}</div>`,
  );
  $('.dialogBody').scrollTop = $('.dialogBody').scrollHeight;
}
function refresh() {
  $('#results').innerHTML = matches(page === 'exemplos');
}
function toggle(list, x) {
  if (list.includes(x)) list.splice(list.indexOf(x), 1);
  else list.push(x);
}
// Uma única inicialização por documento. O boot estático é nulo; só a
// bancada de teste fornece uma montagem alternativa no mesmo entrypoint.
function iniciarDemonstracao() {
document.addEventListener('input', ({ target: t }) => {
  if (t.id === 'search') {
    filters.search = t.value;
    refresh();
    return;
  }
  if (t.id === 'notes') state.notes[context.l.id] = t.value;
  else if (t.id === 'essay') {
    state.essay = t.value;
    $('#count').textContent = words();
  } else return;
  persist();
});
document.addEventListener('change', ({ target: t }) => {
  if (['subject', 'status'].includes(t.id)) {
    filters[t.id] = t.value;
    refresh();
    return;
  }
  if (t.id === 'remember') {
    persist(t.checked);
    t.checked = persistent;
    t.nextElementSibling.querySelector('small').textContent = persistent
      ? 'Seu progresso e seus textos ficam neste aparelho.'
      : 'O progresso e os textos da demonstração ficam só nesta aba.';
    return;
  }
  if (t.id === 'goal') state.goal = t.value;
  else if (t.name === 'choice') {
    const form = $('#answer'), radio = radioMarcado(form);
    const escolha = valorMarcado(radio, context.q);
    if (context.attempt || !context.draft || radio !== t || escolha === null) return;
    prepararRascunho().choice = escolha;
    form.querySelector('button.primary').disabled = false;
  } else if (t.hasAttribute('data-check')) toggle(state.checks, Number(t.dataset.check));
  else return;
  persist();
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'answer') return;
  e.preventDefault();
  const { q, attempt, draft, key, exam } = context;
  if (attempt || !rascunhoObjeto(draft) || state.drafts[key] !== draft ||
    !escolhaValida(q, draft.choice) || valorMarcado(radioMarcado(e.target), q) !== draft.choice) return;
  context.attempt = record(q, draft.choice, !!draft.hint, exam);
  if (exam) state.pending = context.attempt;
  delete state.drafts[key];
  persist();
  showPractice();
});
dialog.addEventListener('click', (event) => {
  if (event.target === dialog && event.clientX < dialog.getBoundingClientRect().left) dialog.close();
});
document.addEventListener('click', (event) => {
  const b = event.target.closest('[data-act]');
  if ($('#menu.open') && b?.dataset.act !== 'menu') {
    $('#menu').classList.remove('open');
    $('.menu').setAttribute('aria-expanded', 'false');
  }
  if (event.target.closest('.skip')) {
    event.preventDefault();
    main.focus();
    main.scrollIntoView();
    return;
  }
  if (!b) return;
  const [name, ...args] = b.dataset.act.split('-');
  const arg = args.join('-');
  switch (name) {
    case 'menu': {
      const menu = $('#menu');
      const aberto = menu.classList.toggle('open');
      b.setAttribute('aria-expanded', String(aberto));
      // O nav precede o botão no DOM. Ao abrir por teclado (ou AT),
      // entrar na lista de links; clique de ponteiro não desloca o foco.
      if (aberto && event.detail === 0) menu.querySelector('a[href]')?.focus();
      return;
    }
    case 'demo':
      document
        .querySelectorAll('.demo button')
        .forEach((el) => el.setAttribute('aria-pressed', String(el === b)));
      $('#explain').textContent = {
        20: 'R$ 20 é a economia. Agora tire esse valor dos R$ 80.',
        55: 'Você tirou R$ 25. A taxa é 25%, ou seja, um quarto de R$ 80.',
        60: 'Acertou! Um quarto de R$ 80 é R$ 20. Tirando o desconto, você paga R$ 60.',
        100: 'Você somou R$ 20. Como é um desconto, o preço precisa diminuir.',
      }[arg];
      return;
    case 'tutor':
    case 'starthelp': {
      if (name === 'starthelp' && (!context.q || context.attempt || !context.draft)) return;
      const content = tutorContent(context);
      options = content.options;
      dialog.innerHTML = content.html;
      dialog.showModal();
      if (name === 'starthelp') revealPrompt(0);
      return;
    }
    case 'close':
      dialog.close();
      return;
    case 'prompt':
      revealPrompt(Number(arg));
      return;
    case 'clear':
      Object.assign(filters, { search: '', status: '', subject: '' });
      render();
      return;
    case 'save':
      toggle(state.bookmarks, arg);
      b.setAttribute('aria-pressed', String(state.bookmarks.includes(arg)));
      if (filters.status === 'Salvas' && page === 'exemplos') refresh();
      toast(state.bookmarks.includes(arg) ? 'Questão salva' : 'Removida das salvas');
      break;
    case 'hint': {
      const hint = $('#hint');
      hint.hidden = !hint.hidden;
      const draft = prepararRascunho();
      draft.hint = true;
      draft.showHint = !hint.hidden;
      b.firstChild.textContent = hint.hidden ? 'Ver dica' : 'Ocultar dica';
      break;
    }
    case 'next':
      state.pending = null;
      persist();
      if (state.run.length === diagnostic.length) go('resultado');
      else {
        context = questionContext(true);
        showPractice();
      }
      return;
    case 'read':
      toggle(state.read, context.l.id);
      b.firstChild.textContent = state.read.includes(context.l.id) ? 'Lida · Desmarcar' : 'Marcar como lida';
      toast(state.read.includes(context.l.id) ? 'Aula concluída' : 'Aula desmarcada');
      break;
    case 'download': {
      if (!state.essay.trim()) {
        toast('Escreva algo antes de baixar.');
        $('#essay').focus();
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([state.essay], { type: 'text/plain;charset=utf-8' }));
      a.download = 'redacao-prepara.txt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    }
    case 'restart':
      state.pending = null;
      state.run = [];
      persist();
      go('diagnostico');
      return;
    case 'reset':
      dialog.innerHTML = `<h2 id="tutor-title">Apagar progresso da demonstração?</h2><p>Isso apaga suas respostas, questões salvas, anotações e redação da demonstração neste navegador. O plano semanal é uma preferência separada e não será apagado.</p>${action('close', 'Cancelar')}${action('confirm', 'Apagar progresso', 'trash-2', 'outline')}`;
      dialog.showModal();
      return;
    case 'confirm':
      Object.assign(state, fresh());
      persist(false);
      dialog.close();
      render();
      toast('Prévia reiniciada.');
      return;
  }
  persist();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#menu.open')) {
    $('.menu').click();
    $('.menu').focus();
  }
});
load();
window.addEventListener('hashchange', render);
render();
}
if (montarTreinoFixture === null) {
  // O boot estático e os boots antigos não exportam esse hook. A montagem
  // de Redação existe somente na bancada; não muda o estado da demonstração.
  if (boot.montarRedacaoFixture !== undefined && boot.montarRedacaoFixture !== null) {
    if (typeof boot.montarRedacaoFixture !== 'function') throw new TypeError('Fixture de Redação inválida');
    redacaoFixture = boot.montarRedacaoFixture();
    if (!redacaoFixture || typeof redacaoFixture.montar !== 'function' || typeof redacaoFixture.sair !== 'function')
      throw new TypeError('Fixture de Redação inválida');
  }
  // O site estático não fornece esta opção nem conhece o checkout fixture.
  if (boot.montarConversaoFixture !== undefined && boot.montarConversaoFixture !== null) {
    if (typeof boot.montarConversaoFixture !== 'function') throw new TypeError('Fixture de conversão inválida');
    conversaoFixture = boot.montarConversaoFixture();
    if (!conversaoFixture || typeof conversaoFixture.montar !== 'function' || typeof conversaoFixture.sair !== 'function')
      throw new TypeError('Fixture de conversão inválida');
  }
  // Só o launcher de QA fornece a fonte sintética de convidado.
  if (boot.montarJornadaConvidadaFixture !== undefined && boot.montarJornadaConvidadaFixture !== null) {
    if (typeof boot.montarJornadaConvidadaFixture !== 'function') throw new TypeError('Fixture de convidado inválida');
    jornadaConvidadaFixture = boot.montarJornadaConvidadaFixture();
    if (!jornadaConvidadaFixture || ['montar', 'montarEntrada', 'sair'].some(k => typeof jornadaConvidadaFixture[k] !== 'function'))
      throw new TypeError('Fixture de convidado inválida');
  }
  // O banco SQLite é servido somente pela entrada local explícita.
  if (boot.montarBancoPrivado !== undefined && boot.montarBancoPrivado !== null) {
    if (typeof boot.montarBancoPrivado !== 'function') throw new TypeError('Consulta privada inválida');
    bancoPrivado = boot.montarBancoPrivado();
    if (!bancoPrivado || ['montar', 'sair'].some(k => typeof bancoPrivado[k] !== 'function'))
      throw new TypeError('Consulta privada inválida');
  }
  // Só a bancada privada Workerd fornece este ponto de conta de teste.
  if (boot.montarContaQa !== undefined && boot.montarContaQa !== null) {
    if (typeof boot.montarContaQa !== 'function') throw new TypeError('Conta QA inválida');
    contaQa = boot.montarContaQa();
    if (!contaQa || ['montarEntrada', 'sair'].some(k => typeof contaQa[k] !== 'function')) throw new TypeError('Conta QA inválida');
  }
  iniciarDemonstracao();
}
else if (typeof montarTreinoFixture === 'function') montarTreinoFixture();
else throw new TypeError('Inicialização inválida');
