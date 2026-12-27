export const $ = (selector) => document.querySelector(selector);
export const safe = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
export const icon = (name) =>
  `<svg aria-hidden="true" class="ico"><use href="assets/icons.svg#${name}"></use></svg>`;
export const mascot = '<img alt="" class="face" src="assets/miolo.svg">';
const brand = `<a class="brand" href="#inicio">${mascot}Prepara</a>`;
export const link = (url, title, i = 'arrow-right', style = 'primary') =>
  `<a class="btn ${style}" href="#${url}">${title}${i ? icon(i) : ''}</a>`;
export const action = (name, title, i = '', style = 'soft') =>
  `<button type="button" class="btn ${style}" data-act="${name}">${title}${i ? icon(i) : ''}</button>`;
export const tutorButton = () => action('tutor', 'Perguntar ao Miolo', 'sparkles', 'outline');
export const kicker = (title, i = 'sparkles') => `<div class="kicker">${icon(i)} ${title}</div>`;
const links = [
  ['painel', 'Painel', 'house'],
  ['planejar', 'Planejar', 'list-checks'],
  ['questoes', 'Questões', 'layers'],
  ['redacao', 'Redação', 'notebook-pen'],
  ['progresso', 'Progresso', 'chart-no-axes-column'],
];
export function frame(page) {
  const landing = page === 'inicio';
  document.body.classList.toggle('landing', landing);
  $('header').innerHTML = `<div class="wrap bar">${brand}
 ${
   landing
     ? `<nav id="menu"><a href="#metodo">Como funciona</a><a href="#exemplos">Treinar</a><a href="#questoes">Consultar provas</a><a href="#redacao">Redação</a></nav>
 <div class="row">${link('painel', 'Meu painel', 'arrow-up-right', 'outline small')}<button class="menu" aria-label="Menu" aria-controls="menu" aria-expanded="false" data-act="menu">${icon('menu')}</button></div>`
     : `<nav aria-label="Cursinho">${links.map(([url, title, i]) => `<a ${page === url ? 'aria-current="page"' : ''} href="#${url}">${icon(i)}${title}</a>`).join('')}</nav>${action('tutor', 'Miolo', 'sparkles', 'mint small')}`
 }</div>`;
  $('footer').innerHTML =
    `<div class="wrap foot">${brand}<span>Prévia do cursinho · Conteúdo de demonstração</span><div>${landing ? '<a href="#exemplos">Treinar</a><a href="#questoes">Consultar provas</a>' : '<a href="#aulas">Aulas</a><a href="#questoes">Questões</a>'}<a href="#progresso">Meus dados</a></div></div>`;
}
// Um link exato quando há um único rascunho. Vários: escolha explícita,
// em ordem de catálogo; não escolher automaticamente ou alterar o filtro.
export function retomarPraticas(praticas = [], secundaria = false) {
  if (!praticas.length) return '';
  const abrir = p => link('questao/' + encodeURIComponent(p.id), 'Retomar exemplo · ' + safe(p.titulo),
    'arrow-right', secundaria || praticas.length > 1 ? 'outline' : 'primary');
  return `<div data-praticas-em-andamento>
    ${praticas.length === 1
      ? `<p class="fine">Prática em andamento · ainda não conferida.</p><div class="row">${abrir(praticas[0])}</div>`
      : `<details><summary>Escolher entre ${praticas.length} práticas em andamento</summary>
        <p class="fine">Estas práticas ainda não foram conferidas.</p><div class="stack">${praticas.map(abrir).join('')}</div></details>`}
    </div>`;
}
// A leitura vem de lerPlano, que já valida o enum e os sete dias.
// A consulta documental é uma ação separada, nunca uma oferta de treino
// ou inferência de edição/edital. Não há fallback para outro exame.
export function contextoPlano(leitura, mostrarInconclusivo = false) {
  if (!leitura || leitura.estado === 'ausente') return '';
  if (leitura.estado !== 'valido') return mostrarInconclusivo ?
    `<div class="row" data-contexto-plano role="group" aria-label="Preferência semanal local"><small>Não foi possível ler o plano neste navegador.</small>${link('planejar', 'Conferir plano', 'list-checks', 'plain small')}</div>` : '';
  const { objetivo, semana } = leitura.plano;
  const minutos = semana.reduce((n, d) => n + d.minutos, 0);
  const h = Math.floor(minutos / 60), m = minutos % 60;
  const tempo = h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min';
  const consulta = objetivo === 'ENEM' ? ['questoes', 'Consultar referências do Enem'] :
    objetivo === 'Provão Paulista' ? ['questoes/provao', 'Consultar referências do Provão Paulista'] : null;
  return `<div class="row" data-contexto-plano role="group" aria-label="Preferência semanal local">
    <small><b>Objetivo local: ${safe(objetivo)}</b> · ${safe(tempo)} planejados por semana.<br>O plano não muda os oito exemplos da demonstração.${consulta ? ' Consulta oficial separada, sem correção.' : objetivo === 'Vestibulares' ? '' : ' Ainda não há consulta deste objetivo nesta prévia.'}</small>
    ${consulta ? link(consulta[0], consulta[1], 'arrow-right', 'plain small') : ''}
  </div>`;
}
export function home(resume, firstDraft = false, rodadaEmCurso = false, praticas = [], leituraPlano = null) {
  const rodadaPrioritaria = firstDraft || rodadaEmCurso;
  const blocoPraticas = retomarPraticas(praticas, rodadaPrioritaria);
  const estiloPrincipal = !rodadaPrioritaria && praticas.length ? 'outline' : 'primary';
  return `<div class="wrap hero">
 <div class="copy">
 ${kicker('Cursinho para o vestibular', 'graduation-cap')}
 <h1>Descubra onde<br><em>focar</em> agora.</h1>
 <p>Questões de exemplo, correção comentada e pistas do Miolo para descobrir o que vale revisar.</p>
 ${rodadaPrioritaria ? '' : blocoPraticas}
 <div class="row">${firstDraft ? link('diagnostico', 'Retomar primeira questão') : rodadaEmCurso ? link('diagnostico', 'Retomar rodada de exemplos') : resume ? link('painel', 'Continuar estudando', 'arrow-right', estiloPrincipal) : link('diagnostico', 'Experimentar agora', 'arrow-right', estiloPrincipal)}${link('exemplos', 'Treinar por assunto', 'layers', 'plain')}${link('planejar', 'Planejar minha semana', 'list-checks', 'plain')}</div>
 ${rodadaPrioritaria ? blocoPraticas : ''}
 ${contextoPlano(leituraPlano)}
 <div class="fine">${icon('clock')} Prévia interativa · 8 questões de exemplo · Sem cadastro</div>
 </div>
 <div class="illustration" aria-hidden="true"><img src="assets/studio.svg" alt=""><img class="miolo" src="assets/miolo.svg" alt=""><span class="sticker">${icon('sparkles')} Oi, sou o Miolo!</span></div>
 </div>
 <div class="strip"><div class="wrap features">
 ${[
   ['Consultar provas oficiais', 'layers'],
   ['Questões de exemplo', 'calculator'],
   ['Rodada de demonstração', 'target'],
 ]
   .map(
     ([t, i]) =>
       `<a href="#${i === 'layers' ? 'questoes' : i === 'target' ? 'diagnostico' : 'exemplos'}">${icon(i)}${t}</a>`,
   )
   .join('')}</div></div>
 <section class="wrap method" id="metodo">
 <div>${kicker('Como funciona', 'compass')}<h2>O erro vira <em>pista.</em></h2>
 <p>A mesma questão pode mostrar dificuldades diferentes. Teste aqui e veja como sua escolha muda a explicação.</p>
 <ol><li>Responda uma questão de exemplo por disciplina.</li><li>Entenda o raciocínio de cada resposta.</li><li>Escolha outro exemplo para praticar.</li></ol>
 ${link('diagnostico', 'Experimentar a rodada')}</div>
 <article class="panel demo">${kicker('Experimente · Matemática', 'calculator')}<h3>Um livro de R$ 80 está com 25% de desconto. Quanto você paga?</h3>
 <div class="row">${['20', '55', '60', '100'].map((n) => action('demo-' + n, 'R$ ' + n, '', 'outline')).join('')}</div>
 <div class="talk">${mascot}<div aria-live="polite" id="explain">Escolha um valor e eu mostro o raciocínio.</div></div>
 </article></section>
 <section class="deep"><div class="wrap"><div>${kicker('Aqui dentro', 'sparkles')}<h2>Um cursinho no seu ritmo.</h2></div>
 <div class="grid">${[
   [
     'exemplos',
     'calculator',
     'Treine por assunto',
     'Escolha uma questão de exemplo e entenda sua resposta.',
   ],
   [
     'questoes',
     'layers',
     'Consulte as provas do Enem e do Provão',
     'Localize referências por edição, caderno ou tema e abra o PDF oficial na página certa.',
   ],
   [
     'redacao',
     'notebook-pen',
     'Destrave a redação',
     'Pratique a argumentação e receba sugestões para revisar seu texto.',
   ],
 ]
   .map(
     ([url, i, t, d]) =>
       `<a class="tile" href="#${url}"><span class="square">${icon(i)}</span><h3>${t}</h3><p>${d}</p>${icon('arrow-up-right')}</a>`,
   )
   .join('')}</div></div></section>
 <section class="wrap end">${mascot}<h2>Por onde começar?</h2><p>Experimente a rodada de oito questões de exemplo.</p>${link('diagnostico', 'Começar grátis')}</section>`;
}
