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
// Cinco áreas; o que pertence a cada uma aparece em abas no topo da página.
const secoes = [
  ['painel', 'Hoje', 'house', []],
  ['planejamento', 'Planejar', 'calendar', [['planejamento', 'Semana'], ['cronograma', 'Cronograma'], ['tempo', 'Tempo de estudo']]],
  ['materias', 'Estudar', 'book-open', [['materias', 'Matérias'], ['checklist', 'Conteúdos'], ['cursos', 'Cursos'], ['formulas', 'Fórmulas'], ['leituras', 'Leituras']]],
  ['simulados', 'Praticar', 'pencil', [['simulados', 'Simulados'], ['questoes', 'Questões'], ['redacao', 'Redação'], ['cobrados', 'Mais cobrados']]],
  ['revisoes', 'Revisar', 'rotate-ccw', [['revisoes', 'Cartões'], ['caderno', 'Caderno de erros'], ['progresso', 'Progresso']]],
];
export function frame(page, { nome = '' } = {}) {
  const landing = page === 'inicio';
  document.body.classList.toggle('landing', landing);
  document.body.classList.toggle('app', !landing);
  // O primeiro acesso é um passo a passo sem menu, para não dispersar.
  document.body.classList.toggle('entrada', page === 'comecar');
  if (landing)
    $('header').innerHTML = `<div class="wrap bar">${brand}
 <nav id="menu"><a href="#metodo">Como funciona</a><a href="#exemplos">Treinar</a><a href="#questoes">Consultar provas</a><a href="#redacao">Redação</a></nav>
 <div class="row">${link('painel', 'Meu painel', 'arrow-up-right', 'outline small')}<button class="menu" aria-label="Menu" aria-controls="menu" aria-expanded="false" data-act="menu">${icon('menu')}</button></div></div>`;
  else {
    const atual = secoes.find(([url, , , abas]) => url === page || abas.some(([u]) => u === page));
    const abas = atual?.[3] || [];
    $('header').innerHTML = `<div class="lateral">${brand}
 <nav aria-label="Cursinho">${secoes.map((s) => `<a ${s === atual ? 'aria-current="page"' : ''} href="#${s[0]}">${icon(s[2])}<span>${s[1]}</span></a>`).join('')}</nav>
 <div class="pe">${action('tutor', 'Miolo', 'sparkles', 'mint small')}<a class="eu" ${page === 'ajustes' ? 'aria-current="page"' : ''} href="#ajustes" aria-label="Perfil e ajustes">${icon('user')}<span>${safe(nome || 'Perfil e ajustes')}</span></a></div></div>
 ${abas.length ? `<nav class="subnav" aria-label="Seção">${abas.map(([u, t]) => `<a ${u === page ? 'aria-current="page"' : ''} href="#${u}">${t}</a>`).join('')}</nav>` : ''}`;
  }
  $('footer').innerHTML =
    `<div class="wrap foot">${brand}<span>Prévia do cursinho · Seus registros ficam neste navegador</span><div>${landing ? '<a href="#exemplos">Treinar</a><a href="#questoes">Consultar provas</a>' : '<a href="#aulas">Aulas</a><a href="#exemplos">Exemplos</a>'}<a href="#${landing ? 'progresso' : 'ajustes'}">Meus dados</a></div></div>`;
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
export function home(resume, firstDraft = false, rodadaEmCurso = false, praticas = []) {
  const rodadaPrioritaria = firstDraft || rodadaEmCurso;
  const blocoPraticas = retomarPraticas(praticas, rodadaPrioritaria);
  const estiloPrincipal = !rodadaPrioritaria && (praticas.length || !resume) ? 'outline' : 'primary';
  return `<div class="wrap hero">
 <div class="copy">
 ${kicker('Cursinho para o vestibular', 'graduation-cap')}
 <h1>Descubra onde<br><em>focar</em> agora.</h1>
 <p>Seu plano da semana, revisões no dia certo, simulados e correção comentada em um só lugar.</p>
 ${rodadaPrioritaria ? '' : blocoPraticas}
 <div class="row">${rodadaPrioritaria || resume || praticas.length ? '' : link('comecar', 'Montar meu plano')}${firstDraft ? link('diagnostico', 'Retomar primeira questão') : rodadaEmCurso ? link('diagnostico', 'Retomar rodada de exemplos') : resume ? link('painel', 'Continuar estudando', 'arrow-right', estiloPrincipal) : link('diagnostico', 'Experimentar agora', 'arrow-right', estiloPrincipal)}${link('exemplos', 'Treinar por assunto', 'layers', 'plain')}${link('planejar', 'Planejar minha semana', 'list-checks', 'plain')}</div>
 ${rodadaPrioritaria ? blocoPraticas : ''}
 <div class="fine">${icon('clock')} Sem cadastro · Para vestibular, certificação ou estudo livre</div>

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
 <section class="deep" id="recursos"><div class="wrap"><div>${kicker('Aqui dentro', 'sparkles')}<h2>Tudo o que o seu estudo pede.</h2></div>
 ${[
   ['Organizar', [['painel', 'Hoje', 'O que estudar agora, em uma tela só.', 'house'], ['cronograma', 'Cronograma', 'Gerado pelas suas matérias e editável.', 'layout-grid'], ['checklist', 'Checklist', 'Conteúdos por matéria e frente.', 'list-checks'], ['tempo', 'Tempo de estudo', 'Cronômetro, meta e sequência.', 'timer']]],
   ['Praticar e revisar', [['revisoes', 'Revisões', 'Cartões com repetição espaçada.', 'rotate-ccw'], ['caderno', 'Caderno de erros', 'O que errou e por quê.', 'book-marked'], ['simulados', 'Simulados', 'Com cronômetro e histórico.', 'target'], ['redacao', 'Redação', 'Temas, versões e autoavaliação.', 'notebook-pen']]],
   ['Consultar', [['questoes', 'Provas oficiais', 'Enem e Provão Paulista por edição e tema.', 'layers'], ['cobrados', 'Mais cobrados', 'Contagem das questões do Enem no acervo.', 'chart-no-axes-column'], ['formulas', 'Fórmulas', 'Consulta rápida que vira cartão.', 'ruler'], ['leituras', 'Leituras', 'Obras da FUVEST e sua estante.', 'book-open']]],
 ]
   .map(
     ([g, l]) => `<h3 class="grupo">${g}</h3><div class="recursos">${l.map(([url, t, d, i]) => `<a class="tile" href="#${url}">${icon(i)}<b>${t}</b><p>${d}</p></a>`).join('')}</div>`,
   )
   .join('')}</div></section>
 <section class="wrap end">${mascot}<h2>Por onde começar?</h2><p>Experimente a rodada de oito questões de exemplo.</p>${link('diagnostico', 'Começar grátis')}</section>`;
}
