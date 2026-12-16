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
  ['aulas', 'Aulas', 'book-open'],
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
     ? `<nav id="menu"><a href="#metodo">Como funciona</a><a href="#aulas">Aulas</a><a href="#questoes">Questões</a><a href="#redacao">Redação</a></nav>
 <div class="row">${link('painel', 'Meu painel', 'arrow-up-right', 'outline small')}<button class="menu" aria-label="Menu" aria-controls="menu" aria-expanded="false" data-act="menu">${icon('menu')}</button></div>`
     : `<nav aria-label="Cursinho">${links.map(([url, title, i]) => `<a ${page === url ? 'aria-current="page"' : ''} href="#${url}">${icon(i)}${title}</a>`).join('')}</nav>${action('tutor', 'Miolo', 'sparkles', 'mint small')}`
 }</div>`;
  $('footer').innerHTML =
    `<div class="wrap foot">${brand}<span>Prévia do cursinho · Conteúdo de demonstração</span><div><a href="#aulas">Aulas</a><a href="#questoes">Questões</a><a href="#progresso">Meus dados</a></div></div>`;
}
export function home(resume) {
  return `<div class="wrap hero">
 <div class="copy">
 ${kicker('Cursinho para o vestibular', 'graduation-cap')}
 <h1>Descubra onde<br><em>focar</em> agora.</h1>
 <p>Descubra o que revisar com questões comentadas. Teste a prévia do Miolo, seu tutor de IA, e vá direto à aula que pode ajudar.</p>
 <div class="row">${resume ? link('painel', 'Continuar estudando') : link('diagnostico', 'Fazer diagnóstico grátis')}${link('aulas', 'Explorar aulas', 'book-open', 'plain')}</div>
 <div class="fine">${icon('clock')} Prévia interativa · 8 perguntas · Sem cadastro</div>
 </div>
 <div class="illustration" aria-hidden="true"><img src="assets/studio.svg" alt=""><img class="miolo" src="assets/miolo.svg" alt=""><span class="sticker">${icon('sparkles')} Oi, sou o Miolo!</span></div>
 </div>
 <div class="strip"><div class="wrap features">
 ${[
   ['Questões de vestibular', 'layers'],
   ['Aulas rápidas', 'book-open'],
   ['Diagnóstico por habilidade', 'target'],
 ]
   .map(
     ([t, i]) =>
       `<a href="#${i === 'layers' ? 'questoes' : i === 'target' ? 'diagnostico' : 'aulas'}">${icon(i)}${t}</a>`,
   )
   .join('')}</div></div>
 <section class="wrap method" id="metodo">
 <div>${kicker('Como funciona', 'compass')}<h2>O erro vira <em>pista.</em></h2>
 <p>A mesma questão pode mostrar dificuldades diferentes. Teste aqui e veja como sua escolha muda a explicação.</p>
 <ol><li>Responda uma questão por disciplina.</li><li>Veja quais assuntos pedem mais atenção.</li><li>Estude com um exemplo e teste de novo.</li></ol>
 ${link('diagnostico', 'Descobrir meu foco')}</div>
 <article class="panel demo">${kicker('Experimente · Matemática', 'calculator')}<h3>Um livro de R$ 80 está com 25% de desconto. Quanto você paga?</h3>
 <div class="row">${['20', '55', '60', '100'].map((n) => action('demo-' + n, 'R$ ' + n, '', 'outline')).join('')}</div>
 <div class="talk">${mascot}<div aria-live="polite" id="explain">Escolha um valor e eu mostro o raciocínio.</div></div>
 </article></section>
 <section class="deep"><div class="wrap"><div>${kicker('Aqui dentro', 'sparkles')}<h2>Um cursinho no seu ritmo.</h2></div>
 <div class="grid">${[
   [
     'aulas',
     'book-open',
     'Vá direto à dúvida',
     'Aulas curtas com exemplos resolvidos e as pegadinhas de cada assunto.',
   ],
   [
     'questoes',
     'layers',
     'Encontre questões do Enem',
     'Filtre por ano, assunto ou habilidade e abra o caderno oficial na página certa.',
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
 <section class="wrap end">${mascot}<h2>Por onde começar?</h2><p>Em oito questões, você já tem uma primeira direção.</p>${link('diagnostico', 'Começar grátis')}</section>`;
}
