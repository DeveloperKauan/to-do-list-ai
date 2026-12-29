import * as S from './estudos.js';
import { h, botao, icone, titulo, vazio, barra, chip, ficha, corMateria, nomesMaterias } from './kit.js';
import { icon, link } from './ui.js';
import { FORMULAS, LEITURAS } from './catalogo.js';
import { mudou, avisar, redesenhar } from './telas-base.js';

function materias() {
  const e = S.espaco;
  return `${titulo('Matérias', 'Cores, prioridade e frentes de cada matéria.', botao('materia-nova', 'Nova matéria', { i: 'plus', estilo: 'primary' }))}
  ${e.materias.length ? `<div class="grid">${e.materias.map((m) => {
    const p = S.progressoMateria(m);
    const semana = S.semana();
    const min = e.sessoes.filter((s) => s.materia === m.nome && semana.includes(s.data)).reduce((n, s) => n + s.min, 0);
    return `<article class="panel materia" style="--materia:${corMateria(m.matiz)}"><div class="card-topo"><h2>${h(m.nome)}</h2>${icone('materia-editar', 'pencil', 'Editar ' + m.nome, m.id)}</div>
    <p class="fine">${m.frentes.map((f) => h(f.nome)).join(' · ') || 'Sem frentes'}</p>
    ${barra(p.feitos, p.total, 'Conteúdos de ' + m.nome, m.matiz)}
    <div class="between"><span class="fine">${p.feitos}/${p.total} conteúdos · ${S.duracao(min)} na semana</span>${botao('foco', 'Focar', { i: 'play', estilo: 'plain', arg: m.nome })}</div></article>`;
  }).join('')}</div>` : vazio('Nenhuma matéria ainda.')}`;
}
function editarMateria(id) {
  const e = S.espaco;
  const m = e.materias.find((x) => x.id === id);
  ficha(m ? 'Editar matéria' : 'Nova matéria', [
    { nome: 'nome', rotulo: 'Nome', valor: m?.nome, obrigatorio: true, max: 60 },
    { nome: 'frentes', rotulo: 'Frentes, separadas por vírgula', valor: m?.frentes.map((f) => f.nome).join(', ') },
    { nome: 'peso', rotulo: 'Prioridade no cronograma', tipo: 'select', opcoes: [[1, 'Baixa'], [2, 'Média'], [3, 'Alta']], valor: m?.peso ?? 2 },
    { nome: 'matiz', rotulo: 'Cor', tipo: 'select', opcoes: [[215, 'Azul'], [265, 'Roxo'], [335, 'Rosa'], [15, 'Vermelho'], [30, 'Laranja'], [50, 'Amarelo'], [120, 'Verde'], [170, 'Turquesa'], ...(m ? [[m.matiz, 'Manter a atual']] : [])], valor: m?.matiz ?? 215 },
  ], (v) => {
    if (e.materias.some((x) => x !== m && x.nome.toLowerCase() === v.nome.toLowerCase())) return avisar('Já existe uma matéria com esse nome.');
    const nomes = [...new Set(v.frentes.split(',').map((x) => x.trim()).filter(Boolean))];
    // Frentes com conteúdo nunca somem ao editar a lista.
    const frentes = [
      ...nomes.map((n) => m?.frentes.find((f) => f.nome === n) || { nome: n, topicos: [] }),
      ...(m?.frentes.filter((f) => !nomes.includes(f.nome) && f.topicos.length) || []),
    ];
    const novo = { nome: v.nome, frentes, peso: Number(v.peso), matiz: Number(v.matiz) };
    if (m) {
      for (const colecao of [e.tarefas, e.sessoes, e.blocos, e.erros, e.cursos])
        for (const x of colecao) if (x.materia === m.nome) x.materia = v.nome;
      Object.assign(m, novo);
    } else e.materias.push({ id: S.uid(), ...novo });
    mudou();
  }, { extra: m ? botao('materia-excluir', 'Excluir matéria', { i: 'trash-2', estilo: 'plain', arg: m.id }) : '' });
}

function cursos() {
  const e = S.espaco;
  return `${titulo('Cursos', 'Reúna suas videoaulas, apostilas e cursos, e marque até onde chegou.', botao('curso-novo', 'Adicionar curso', { i: 'plus', estilo: 'primary' }))}
  ${e.cursos.length ? `<div class="grid">${e.cursos.map((c) => `<article class="panel"><div class="card-topo"><h2>${h(c.nome)}</h2>${icone('curso-editar', 'pencil', 'Editar ' + c.nome, c.id)}</div>${chip(c.materia)}
  <p class="numero">${Math.min(c.feitas, c.aulas)} <small>de ${c.aulas} aulas</small></p>${barra(c.feitas, c.aulas, 'Aulas assistidas de ' + c.nome)}
  <div class="row">${c.feitas < c.aulas ? botao('curso-mais', 'Concluir aula', { i: 'check', estilo: 'outline', arg: c.id }) : '<span class="tag acerto">Concluído</span>'}${c.url ? `<a class="btn plain" href="${h(c.url)}" target="_blank" rel="noopener noreferrer">Abrir ${icon('arrow-up-right')}</a>` : ''}</div></article>`).join('')}</div>` : vazio('Adicione um curso com o link para retomar de onde parou.')}
  <section class="panel"><h2>Aulas do Prepara</h2><p>Explicações curtas com exemplo resolvido e uma questão no final. São exemplos de demonstração.</p>${link('aulas', 'Abrir aulas', 'arrow-right', 'outline')}</section>`;
}
function editarCurso(id) {
  const e = S.espaco;
  const c = e.cursos.find((x) => x.id === id);
  ficha(c ? 'Editar curso' : 'Novo curso', [
    { nome: 'nome', rotulo: 'Nome do curso', valor: c?.nome, obrigatorio: true, max: 100 },
    { nome: 'url', rotulo: 'Link (opcional, com https://)', tipo: 'url', valor: c?.url, max: 500 },
    { nome: 'materia', rotulo: 'Matéria', tipo: 'select', opcoes: [['', 'Sem matéria'], ...nomesMaterias()], valor: c?.materia },
    { nome: 'aulas', rotulo: 'Total de aulas', tipo: 'number', min: 1, max: 2000, valor: c?.aulas ?? 10, obrigatorio: true },
    { nome: 'feitas', rotulo: 'Aulas já assistidas', tipo: 'number', min: 0, max: 2000, valor: c?.feitas ?? 0, obrigatorio: true },
  ], (v) => {
    const novo = { ...v, url: S.urlSegura(v.url), aulas: Number(v.aulas), feitas: Math.min(Number(v.feitas), Number(v.aulas)) };
    if (c) Object.assign(c, novo);
    else e.cursos.push({ id: S.uid(), ...novo });
    mudou();
  }, { extra: c ? botao('curso-excluir', 'Excluir curso', { i: 'trash-2', estilo: 'plain', arg: c.id }) : '' });
}

// "Mais cobrados" sai das referências do próprio acervo; nada é estimado.
let cobranca = null;
let area = '';
export function contar(edicoes, itens) {
  const m = new Map();
  for (const e of edicoes)
    for (const item of itens(e)) {
      const [disciplina, assunto] = [item[2], item[3]];
      if (!disciplina) continue;
      if (!m.has(disciplina)) m.set(disciplina, { n: 0, assuntos: new Map() });
      const d = m.get(disciplina);
      d.n++;
      if (assunto && assunto.length > 3) d.assuntos.set(assunto, (d.assuntos.get(assunto) || 0) + 1);
    }
  return [...m].map(([nome, d]) => ({ nome, n: d.n, assuntos: [...d.assuntos].sort((a, b) => b[1] - a[1]).slice(0, 6) })).sort((a, b) => b.n - a.n);
}
async function carregarCobranca() {
  cobranca = 'carregando';
  try {
    const enem = await (await fetch(new URL('./acervo-enem.json', import.meta.url))).json();
    cobranca = { areas: contar(enem, (e) => e.itens), anos: enem.map((e) => e.edicao).sort(), total: enem.reduce((n, e) => n + e.itens.length, 0) };
  } catch {
    cobranca = 'erro';
  }
  redesenhar('cobrados');
}
function cobrados() {
  if (!cobranca) carregarCobranca();
  const topo = titulo('Mais cobrados', 'O que aparece nas questões do Enem catalogadas no Prepara.');
  if (cobranca === 'carregando') return topo + '<p role="status">Contando as questões…</p>';
  if (cobranca === 'erro') return topo + vazio('Não foi possível abrir o acervo.', botao('cobrados-tentar', 'Tentar de novo'));
  const { areas, anos, total } = cobranca;
  const a = areas.find((x) => x.nome === area);
  return `${topo}<p class="nota">${total} questões com disciplina identificada, edições ${anos[0]} a ${anos.at(-1)}. Cobertura parcial do acervo: não é previsão do que vai cair.</p>
  <div class="layout"><section class="panel"><h2>Por disciplina</h2>${areas.map((x, i) => `<button type="button" class="ranking" data-do="area" data-arg="${h(x.nome)}" aria-pressed="${x.nome === area}"><span>${i + 1}</span><b>${h(x.nome)}</b><small>${x.n} · ${((x.n / total) * 100).toFixed(1).replace('.', ',')}%</small>${barra(x.n, areas[0].n, x.nome)}</button>`).join('')}</section>
  <section class="panel"><h2>${a ? h(a.nome) : 'Assuntos'}</h2>${a ? a.assuntos.map(([n, q]) => `<div class="par"><span>${h(n)}</span><b>${q}</b></div>`).join('') || '<p class="fine">Sem assuntos identificados.</p>' : '<p class="fine">Escolha uma disciplina para ver os assuntos mais frequentes.</p>'}${link('questoes', 'Abrir as questões no acervo', 'arrow-right', 'outline full')}</section></div>`;
}

let buscaFormula = '';
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function listaFormulas(busca = '') {
  const b = semAcento(busca.trim());
  const grupos = Object.entries(FORMULAS).map(([m, l]) => [m, l.filter((f) => semAcento(m + ' ' + f.join(' ')).includes(b))]).filter(([, l]) => l.length);
  return grupos.map(([m, l]) => `<h2>${m}</h2><div class="grid">${l.map(([n, f, nota]) => `<article class="panel"><h3>${n}</h3><p class="formula">${h(f)}</p><p class="fine">${h(nota)}</p>${botao('formula-cartao', 'Virar cartão', { i: 'plus', estilo: 'plain', arg: n })}</article>`).join('')}</div>`).join('') || vazio('Nenhuma fórmula encontrada.');
}
const formulas = () => `${titulo('Fórmulas', 'Consulta rápida. Transforme em cartão o que você sempre esquece.')}
  <label class="search">${icon('search')}<input type="search" data-busca="formulas" value="${h(buscaFormula)}" placeholder="Buscar fórmula" aria-label="Buscar fórmula"></label>
  <div id="formulas">${listaFormulas(buscaFormula)}</div>`;

function leituras() {
  const e = S.espaco;
  return `${titulo('Leituras', 'Obras literárias e livros, com a página em que você parou.', botao('leitura-nova', 'Adicionar livro', { i: 'plus', estilo: 'primary' }))}
  ${e.modo === 'vestibular' ? `<div class="row">${Object.keys(LEITURAS).map((n) => botao('lista-obras', 'Adicionar obras da ' + n, { estilo: 'outline small', arg: n })).join('')}<a class="btn plain small" href="https://www.fuvest.br/?p=43527" target="_blank" rel="noopener noreferrer">Lista oficial da FUVEST ${icon('arrow-up-right')}</a></div>` : ''}
  ${e.leituras.length ? `<div class="grid">${e.leituras.map((l) => `<article class="panel livro ${l.lido ? 'lido' : ''}"><div class="card-topo"><h2>${h(l.titulo)}</h2>${icone('leitura-editar', 'pencil', 'Editar ' + l.titulo, l.id)}</div><p class="fine">${h(l.autor)}</p>
  ${l.lido ? '<span class="tag acerto">Lido</span>' : l.paginas ? `<p class="fine">Página ${l.pagina} de ${l.paginas}</p>${barra(l.pagina, l.paginas, 'Leitura de ' + l.titulo)}` : '<p class="fine">Informe o total de páginas para acompanhar.</p>'}
  <div class="row">${botao('leitura-editar', 'Atualizar página', { estilo: 'outline small', arg: l.id })}${botao('leitura-lida', l.lido ? 'Marcar como não lido' : 'Terminei', { estilo: 'plain', arg: l.id })}</div></article>`).join('')}</div>` : vazio('Sua estante está vazia.')}`;
}
function editarLeitura(id) {
  const e = S.espaco;
  const l = e.leituras.find((x) => x.id === id);
  ficha(l ? 'Atualizar leitura' : 'Novo livro', [
    { nome: 'titulo', rotulo: 'Título', valor: l?.titulo, obrigatorio: true, max: 120 },
    { nome: 'autor', rotulo: 'Autoria', valor: l?.autor, max: 120 },
    { nome: 'pagina', rotulo: 'Página atual', tipo: 'number', min: 0, valor: l?.pagina ?? 0 },
    { nome: 'paginas', rotulo: 'Total de páginas da sua edição', tipo: 'number', min: 0, valor: l?.paginas ?? 0 },
  ], (v) => {
    const paginas = Number(v.paginas) || 0;
    const novo = { ...v, paginas, pagina: paginas ? Math.min(Number(v.pagina) || 0, paginas) : Number(v.pagina) || 0 };
    if (l) Object.assign(l, novo);
    else e.leituras.push({ id: S.uid(), lido: false, ...novo });
    mudou();
  }, { extra: l ? botao('leitura-excluir', 'Remover da estante', { i: 'trash-2', estilo: 'plain', arg: l.id }) : '' });
}

const excluir = (campo, mensagem) => (id) => {
  S.espaco[campo] = S.espaco[campo].filter((x) => x.id !== id);
  document.querySelector('#ficha').close();
  mudou(mensagem);
};
export const telas = {
  materias: ['Matérias', materias],
  cursos: ['Cursos', cursos],
  cobrados: ['Mais cobrados', cobrados],
  formulas: ['Fórmulas', formulas],
  leituras: ['Leituras', leituras],
};
export const acoes = {
  'materia-nova': () => editarMateria(),
  'materia-editar': editarMateria,
  'materia-excluir': excluir('materias', 'Matéria excluída'),
  'curso-novo': () => editarCurso(),
  'curso-editar': editarCurso,
  'curso-excluir': excluir('cursos', 'Curso excluído'),
  'curso-mais': (id) => {
    const c = S.espaco.cursos.find((x) => x.id === id);
    if (c) c.feitas = Math.min(c.aulas, c.feitas + 1);
    mudou('Aula concluída');
  },
  area: (n) => {
    area = n;
    mudou();
  },
  'cobrados-tentar': () => {
    cobranca = null;
    mudou();
  },
  'formula-cartao': (nome) => {
    const [m, f] = Object.entries(FORMULAS).flatMap(([m, l]) => l.map((f) => [m, f])).find(([, f]) => f[0] === nome);
    const baralho = 'Fórmulas · ' + m;
    if (S.espaco.cartoes.some((c) => c.baralho === baralho && c.frente === nome)) return avisar('Essa fórmula já está nas revisões.');
    S.espaco.cartoes.push({ id: S.uid(), baralho, frente: nome, verso: f[1] + (f[2] ? '\n' + f[2] : ''), vence: S.dia(), intervalo: 0, facilidade: 2.5 });
    mudou('Cartão criado nas revisões');
  },
  'leitura-nova': () => editarLeitura(),
  'leitura-editar': editarLeitura,
  'leitura-excluir': excluir('leituras', 'Livro removido'),
  'leitura-lida': (id) => {
    const l = S.espaco.leituras.find((x) => x.id === id);
    if (l) l.lido = !l.lido;
    mudou();
  },
  'lista-obras': (nome) => {
    const tem = new Set(S.espaco.leituras.map((l) => l.titulo));
    const novas = LEITURAS[nome].filter(([t]) => !tem.has(t));
    novas.forEach(([titulo, autor]) => S.espaco.leituras.push({ id: S.uid(), titulo, autor, paginas: 0, pagina: 0, lido: false }));
    mudou(novas.length ? novas.length + ' obras adicionadas' : 'Essas obras já estão na estante.');
  },
};
export const buscas = {
  formulas: (v) => {
    buscaFormula = v;
    document.querySelector('#formulas').innerHTML = listaFormulas(v);
  },
};
