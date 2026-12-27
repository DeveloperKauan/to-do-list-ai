import { report } from './report.js';
import { subjects, topics, bank, questions, essayTopic } from './demo.js';
import { state, diagnostic, overview, persistent, correct, tentativaHistorica, escolhaValida, rascunhoObjeto } from './state.js';
import { action, link, icon, mascot, safe, kicker, tutorButton, retomarPraticas, contextoPlano } from './ui.js';
const title = (tag, t, desc, i) => `<div class="intro">${kicker(tag, i)}<h1>${t}</h1><p>${desc}</p></div>`;
const date = (t) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
const square = (i) => `<span class="square">${icon(i)}</span>`;
const tag = (l) => `<span class="tag ${l.stage}">${l.label}</span>`;
const done = () => state.run.length === diagnostic.length;
const stats = () => {
  const attempts = state.answers.length;
  const seen = overview().filter((l) => l.last);
  return `<div class="stats">${[
    [attempts, 'Respostas', 'layers'],
    [seen.filter((l) => l.stage === 'rever').length, 'Para rever', 'rotate-ccw'],
    [state.read.length, 'Aulas lidas', 'book-open'],
  ]
    .map(([n, t, i]) => `<div>${icon(i)}<b>${n}</b>${t}</div>`)
    .join('')}</div>`;
};
const focusList = (list) =>
  list.map((l) => {
    const q = l.sample;
    const acao = praticaEmAndamento(q) ? 'Retomar exemplo' : l.last ? 'Refazer exemplo' : 'Resolver exemplo';
    return `<a class="item" href="#questao/${q.id}" aria-label="${safe(acao + ' · ' + l.title + ' · ' + l.subject + ' · ' + l.label)}">${square(l.icon)}<div><small>${l.subject}</small><strong>${l.title}</strong><small>${acao}</small></div>${tag(l)}${icon('chevron-right')}</a>`;
  }).join('');
// Abrir a primeira questão cria um draft vazio; só uma escolha ou ajuda real indica retomada.
export function hasFirstDiagnosticDraft() {
  if (state.run.length || state.pending) return false;
  const q = diagnostic[0];
  const draft = state.drafts['exam:' + q.id];
  return !!draft && (draft.hint === true || escolhaValida(q, draft.choice));
}
// Somente rascunhos de prática livre em exemplos conhecidos. Abrir uma
// questão cria {}, não sinaliza retomada. A ajuda continua registrada ao ocultá-la.
export function praticaEmAndamento(q) {
  const chave = 'practice:' + q.id;
  if (!Object.hasOwn(state.drafts, chave)) return false;
  const d = state.drafts[chave];
  if (!rascunhoObjeto(d)) return false;
  const temEscolha = escolhaValida(q, d.choice);
  if (d.choice != null && !temEscolha) return false;
  if (d.hint !== undefined && typeof d.hint !== 'boolean') return false;
  if (d.showHint !== undefined && typeof d.showHint !== 'boolean') return false;
  if (d.showHint === true && d.hint !== true) return false;
  return d.hint === true || temEscolha;
}
export function praticasEmAndamento() {
  // Ordem estável do catálogo, nunca uma suposição sobre a mais recente.
  return bank.filter(praticaEmAndamento).map(q => ({ id: q.id, titulo: topics[q.topic].title }));
}
export function dashboard(result = false, leituraPlano = null) {
  const list = overview();
  const main = list[0];
  const firstDraft = hasFirstDiagnosticDraft();
  const started = state.run.length > 0 || firstDraft;
  const any = state.answers.length > 0;
  const rodadaEmCurso = !!state.pending || (!done() && started);
  const praticas = result ? [] : praticasEmAndamento();
  const blocoPraticas = praticas.length ? `<section class="panel" aria-label="Práticas em andamento">${retomarPraticas(praticas, rodadaEmCurso)}</section>` : '';
  // O mesmo controle local, antes enterrado no fim do painel, fica ao
  // lado da retomada real; não cria conta, persistência ou progresso.
  const guardarPerto = started || any || praticas.length > 0;
  const praticaPrimeiro = !rodadaEmCurso && praticas.length > 0;
  const retencao = () => `<div data-remember-continuacao>${remember()}</div>`;
  const showDiagnostic = (!done() && (started || !any)) || (!result && !!state.pending);
  const n = state.run.filter(correct).length;
  const reviewAll = main.stage === 'acerto';
  const practiceRoute = reviewAll ? 'exemplos' : 'questao/' + main.sample.id;
  const retomarSugestao = !reviewAll && praticaEmAndamento(main.sample);
  const practiceLabel = reviewAll ? 'Escolher exemplo para rever' : retomarSugestao ? 'Retomar exemplo' : main.stage === 'novo' ? 'Resolver exemplo' : 'Refazer exemplo';
  const practiceReason = retomarSugestao ? 'Você tem uma prática deste exemplo ainda não conferida. Retome de onde parou.' : {
    novo: 'Você ainda não respondeu este exemplo.',
    rever: 'Sua última resposta a este exemplo ficou para rever. Você pode tentar outra vez.',
    dica: 'A última tentativa teve acerto e uma dica registrada. Você pode tentar de novo.',
    acerto: 'Os exemplos desta prévia já foram acertados na última tentativa. Escolha um para rever.',
  }[main.stage];
  return `<div class="between lead"><div>${kicker(result ? 'Rodada de exemplo' : 'Meu cursinho', 'graduation-cap')}<h1>${result ? 'Você acertou ' + n + ' de ' + diagnostic.length + ' exemplos.' : 'Bora estudar?'}</h1></div>
 ${result ? link('painel', 'Meu painel', 'arrow-up-right', 'outline small') : link('planejar', 'Planejar minha semana', 'list-checks', 'outline small')}</div>
 ${result ? '' : contextoPlano(leituraPlano, true)}
 <div class="layout">
 <div class="stack">
 ${rodadaEmCurso ? '' : blocoPraticas}
 ${guardarPerto && praticaPrimeiro ? retencao() : ''}
 <section class="focus panel">
 <div>${kicker(showDiagnostic ? (started ? 'Em andamento' : 'Comece aqui') : 'Sugestão de prática', 'target')}
 <h2>${showDiagnostic ? (started ? 'Retome de onde parou.' : 'Experimente a rodada.') : reviewAll ? 'Escolha o que rever.' : main.title}</h2>
 <p>${showDiagnostic ? (state.pending ? 'Sua correção está aberta. Continue para ver o próximo passo.' : firstDraft ? 'Sua primeira questão está em andamento. Nenhuma resposta da rodada foi conferida ainda.' : started ? state.run.length + ' de ' + diagnostic.length + ' exemplos respondidos. Seu próximo assunto é ' + topics[diagnostic[state.run.length].topic].title + '.' : 'Responda um exemplo por disciplina e acompanhe as correções.') : practiceReason}</p>
 ${showDiagnostic ? '' : '<p class="fine">A sugestão considera exemplos ainda não respondidos e a última resposta dos demais, inclusive fora da rodada. Não mede domínio.</p>'}
 ${showDiagnostic ? link('diagnostico', firstDraft ? 'Retomar primeira questão' : started ? 'Continuar diagnóstico' : 'Fazer diagnóstico') : link(practiceRoute, practiceLabel)}</div>${mascot}</section>
 ${guardarPerto && !praticaPrimeiro ? retencao() : ''}
 ${rodadaEmCurso ? blocoPraticas : ''}
 ${
   result
     ? report()
     : `<section class="panel"><div class="between"><h3>${any ? 'Por onde seguir' : 'Outros exemplos para praticar'}</h3>${link('exemplos', 'Ver todos os exemplos', 'arrow-right', 'plain small')}</div>
 ${focusList(list.filter((l) => showDiagnostic || l !== main).slice(0, 3))}</section>`
 }
 </div>
 <aside class="stack">
 <section class="panel">${kicker('Seu ritmo', 'chart-no-axes-column')}${stats()}${done() && !result ? link('resultado', 'Resultado da rodada', 'chart-no-axes-column', 'soft full') : ''}${link('progresso', 'Ver meu progresso', 'arrow-right', 'outline full')}</section>
 <section class="panel peach">${kicker('Miolo · Tutor de IA', 'sparkles')}<h3>Ficou com dúvida?</h3><p>${any ? 'Explore a sugestão de ' + main.title + ' com o Miolo.' : 'Veja como usar o cursinho e tirar dúvidas durante a prática.'}</p>${tutorButton()}</section>
 </aside>
 </div>
 <div class="between note"><span>Prévia · Nas sugestões, aparecem primeiro os exemplos errados e depois os acertados com dica.</span>
 ${result ? action('restart', 'Refazer diagnóstico', 'rotate-ccw', 'plain') : link(done() ? 'resultado' : 'diagnostico', done() ? 'Ver diagnóstico' : 'Ir ao diagnóstico', 'arrow-right', 'plain')}</div>
 ${guardarPerto ? '' : remember()}`;
}
export const filters = { subject: '', status: '', search: '' };
const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export function catalog(exercises) {
  const options = exercises
    ? ['Salvas', 'Para rever', 'Não resolvidas', 'Resolvidas']
    : ['Para rever', 'Lidas', 'Não lidas'];
  return `${exercises ? title('Demonstração', 'Questões de exemplo', 'Teste a prática com correção na prévia. Para questões reais, consulte o acervo.', 'layers') : title('Cursinho', 'Aulas', 'Escolha uma dúvida para começar. Cada aula termina com uma questão comentada.', 'book-open')}
 ${exercises ? link('questoes', 'Ver questões de vestibular', 'arrow-right', 'plain small') : ''}
 <div class="filters"><label class="search">${icon('search')}<input id="search" aria-label="Buscar conteúdo" placeholder="Buscar assunto ou disciplina" type="search" value="${safe(filters.search)}"></label>
 ${[
   ['subject', subjects, 'Todas as disciplinas'],
   ['status', options, exercises ? 'Todas as questões' : 'Todas as aulas'],
 ]
   .map(
     ([key, items, all]) =>
       `<select id="${key}" aria-label="${all}"><option value="">${all}</option>${items.map((x) => `<option ${x === filters[key] ? 'selected' : ''}>${x}</option>`).join('')}</select>`,
   )
   .join('')}</div>
 <div id="results">${matches(exercises)}</div>`;
}
export const bookmark = (q) =>
  `<button type="button" class="save" aria-label="Salvar questão" data-act="save-${q.id}" aria-pressed="${state.bookmarks.includes(q.id)}">${icon('bookmark')}</button>`;
export function matches(exercises) {
  const list = overview().filter((l) => {
    const read = state.read.includes(l.id);
    return (
      (!filters.subject || filters.subject === l.subject) &&
      (!filters.status ||
        {
          Salvas: state.bookmarks.includes(l.sample.id),
          'Para rever': l.stage === 'rever',
          'Não resolvidas': !l.last,
          Resolvidas: !!l.last,
          Lidas: read,
          'Não lidas': !read,
        }[filters.status]) &&
      norm([l.subject, l.title, l.lead, exercises ? l.sample.text : ''].join(' ')).includes(
        norm(filters.search.trim()),
      )
    );
  });
  return `<p class="fine" role="status">${list.length} ${list.length === 1 ? 'exemplo' : 'exemplos'} · Prévia do cursinho</p>${list.length ? `<div class="${exercises ? 'stack' : 'grid'}">${list.map((l) => (exercises ? `<article class="panel exercise"><a href="#questao/${l.sample.id}"><div class="row"><b>${l.subject} · ${l.title}</b>${tag(l)}</div><p>${l.sample.text}</p><strong>${praticaEmAndamento(l.sample) ? 'Retomar' : l.last ? 'Refazer' : 'Resolver'} ${icon('arrow-right')}</strong></a>${bookmark(l.sample)}</article>` : `<a href="#aula/${l.id}" class="tile"><div class="between">${square(l.icon)}${state.read.includes(l.id) ? '<span class="tag acerto">Lida</span>' : tag(l)}</div><small>${l.subject}</small><h3>${l.title}</h3><p>${l.lead}</p>${icon('arrow-right')}</a>`)).join('')}</div>` : `<div class="empty">${mascot}<h3>Nada por aqui ainda.</h3>${action('clear', 'Limpar filtros', 'rotate-ccw')}</div>`}`;
}
export function lesson(l) {
  const q = bank.find((q) => q.topic === l.id);
  const read = state.read.includes(l.id);
  return `${link('aulas', 'Todas as aulas', 'arrow-left', 'back plain')}
 <div class="layout"><article class="panel reader">${kicker(l.subject, l.icon)}<h1>${l.title}</h1>
 <h3>${l.lead}</h3><p>${l.body}</p>
 <div class="formula">${l.rule}</div>
 <h3>Exemplo resolvido</h3><p>${l.example}</p>
 <div class="talk">${mascot}<div><b>De olho na prova</b><br>${l.trap}</div></div>
 <div class="row">${link('questao/' + q.id, 'Praticar agora')}${action('read', read ? 'Lida · Desmarcar' : 'Marcar como lida', 'check', 'plain')}</div></article>
 <aside class="stack">
 <section class="panel peach">${kicker('Miolo · Prévia', 'sparkles')}<h3>Quer outro jeito de entender?</h3>${tutorButton()}</section>
 <section class="panel"><label for="notes"><strong>Minhas anotações</strong></label><textarea id="notes" rows="6" maxlength="3000" placeholder="Explique com suas palavras…">${safe(state.notes[l.id] || '')}</textarea><small>${persistent ? 'Neste navegador' : 'Nesta aba'} · <a href="#progresso">Meus dados</a></small></section>
 </aside></div>`;
}
export const remember = () =>
  `<label class="remember"><input id="remember" type="checkbox" ${persistent ? 'checked' : ''}><span><b>Salvar neste navegador</b><small>${persistent ? 'Seu progresso e seus textos ficam neste aparelho. Desmarque para manter só nesta aba.' : 'Por enquanto, o progresso e os textos da demonstração ficam só nesta aba. Ative em um aparelho pessoal para voltar depois.'}</small></span></label>`;
function linhaHistorico(a, n) {
  // Um registro antigo, duplicado ou de outra revisão não é uma nova prática
  // disfarçada de histórico; tampouco inferir sua correção pela chave atual.
  if (tentativaHistorica(a.historicoId) !== a)
    return `<div class="item">${icon('clock')}<div><b>Registro de exemplo</b><small>Correção histórica indisponível</small></div><small>${date(a.time)}</small></div>`;
  const titulo = topics[questions[a.id].topic].title, resultado = correct(a) ? 'Acerto' : 'Erro';
  return `<a class="item" href="#historico/${a.historicoId}" aria-label="Ver correção anterior · ${safe(titulo)} · Resposta ${n} · ${resultado}">${icon(correct(a) ? 'circle-check' : 'rotate-ccw')}<div>${safe(titulo)}<small>${resultado} · Resposta ${n}</small></div><small>${date(a.time)}</small></a>`;
}
export function progress(retornoHistorico = null) {
  const list = overview().filter((l) => l.last);
  const count = list.filter((l) => correct(l.last)).length;
  const notes = Object.entries(state.notes).filter(([id, n]) => topics[id] && n.trim());
  // Ordem de registro, não timestamp (duas respostas podem ter a mesma hora).
  const respostas = state.answers.map((a, i) => ({ a, n: i + 1 })).reverse();
  const recentes = respostas.slice(0, 5), anteriores = respostas.slice(5);
  // Um retorno da leitura da tentativa mais antiga deve revelar o link
  // exato antes de o app restaurar o foco. Nenhum estado novo é persistido.
  const voltarAAnterior = retornoHistorico !== null && anteriores.some(({ a }) =>
    a.historicoId === retornoHistorico && tentativaHistorica(retornoHistorico) === a);
  return `${title('Desempenho', 'Seu progresso', 'Veja sua última tentativa em cada assunto e escolha o que retomar.', 'chart-no-axes-column')}
 <div class="layout"><div class="stack"><section class="panel"><h3>Assuntos praticados</h3>
 ${list.length ? `<p>${count} acertos nos ${list.length} assuntos praticados</p><progress value="${count}" max="${list.length}" aria-label="Assuntos com acerto"></progress>${focusList(list)}` : `<div class="empty">${mascot}<p>Responda ao diagnóstico para ver suas primeiras pistas.</p>${link('diagnostico', 'Começar')}</div>`}</section>
 ${notes.length ? `<section class="panel"><h3>Meu caderno</h3>${notes.map(([id, n]) => `<a class="item" href="#aula/${id}"><div><b>${topics[id].title}</b><p>${safe(n)}</p></div>${icon('arrow-up-right')}</a>`).join('')}</section>` : ''}
 </div><aside class="stack"><section class="panel">${kicker('Histórico', 'clock')}${stats()}${recentes.map(({ a, n }) => linhaHistorico(a, n)).join('')}
 ${anteriores.length ? `<details id="historico-anteriores" ${voltarAAnterior ? 'open' : ''}><summary>Ver ${anteriores.length} ${anteriores.length === 1 ? 'resposta anterior' : 'respostas anteriores'}</summary>${anteriores.map(({ a, n }) => linhaHistorico(a, n)).join('')}</details>` : ''}${link('exemplos', 'Abrir questões de exemplo', 'arrow-right', 'plain')}</section>
 <section class="panel"><h3>Meus dados</h3>${remember()}${action('reset', 'Apagar progresso da demonstração', 'trash-2', 'plain')}</section></aside></div>`;
}
export function writing() {
  return `${title('Laboratório de escrita', 'Redação', 'Escreva no seu ritmo e use o roteiro do Miolo para revisar.', 'notebook-pen')}
 <div class="layout"><article class="panel"><label for="essay">${kicker('Tema de prática', 'pencil')}<span class="topic">${essayTopic}</span></label><textarea rows="14" maxlength="6000" id="essay" placeholder="Escreva seu texto aqui…">${safe(state.essay)}</textarea><div class="between"><small id="count">${words()}</small>${action('download', 'Baixar texto', 'download', 'plain')}</div></article>
 <aside class="stack"><section class="panel peach">${kicker('Revisão guiada', 'list-checks')}<h3>Releia seu texto</h3>
 ${['Apresentei minha posição?', 'Expliquei como o exemplo sustenta a ideia?', 'Liguei os parágrafos?', 'Retomei a tese na conclusão?'].map((t, i) => `<label class="check"><input type="checkbox" data-check="${i}" ${state.checks.includes(i) ? 'checked' : ''}>${t}</label>`).join('')}
 ${tutorButton()}</section>${remember()}</aside></div>`;
}
export const words = () =>
  `${state.essay.match(/\S+/g)?.length || 0} palavras · ${state.essay.length}/6000 caracteres`;
