import * as S from './estudos.js';
import { h, botao, icone, titulo, vazio, barra, chip, ficha, dataCurta, corMateria, nomesMaterias } from './kit.js';
import { icon, link } from './ui.js';
import { state, diagnostic } from './state.js';
import { sugestao } from './workspace.js';
import { FORMULAS } from './catalogo.js';
import { mudou, avisar } from './telas-base.js';

const diasDemo = () => state.answers.map((a) => S.dia(new Date(a.time)));
const cab = (i, t, extra = '') => `<div class="card-topo"><h2>${icon(i)}${t}</h2>${extra}</div>`;

export function linhaTarefa(t, comData = false) {
  const atrasada = !t.feitaEm && t.data < S.dia();
  return `<li class="tarefa ${t.feitaEm ? 'feita' : ''}">
  <label><input type="checkbox" data-muda="tarefa" data-arg="${t.id}" ${t.feitaEm ? 'checked' : ''}><span>${h(t.titulo)}</span></label>
  <span class="meta">${chip(t.materia)}${comData || atrasada ? `<span class="${atrasada ? 'tag rever' : 'fine'}">${atrasada ? 'Atrasada · ' : ''}${dataCurta(t.data)}</span>` : ''}${t.hora ? `<span class="fine">${t.hora}</span>` : ''}</span>
  ${icone('tarefa-editar', 'pencil', 'Editar ' + t.titulo, t.id)}</li>`;
}
export function editarTarefa(id, padrao = {}) {
  const t = S.espaco.tarefas.find((x) => x.id === id);
  ficha(t ? 'Editar tarefa' : 'Nova tarefa', [
    { nome: 'titulo', rotulo: 'O que fazer', valor: t?.titulo, obrigatorio: true, max: 160 },
    { nome: 'materia', rotulo: 'Matéria', tipo: 'select', opcoes: [['', 'Sem matéria'], ...nomesMaterias()], valor: t?.materia },
    { nome: 'data', rotulo: 'Dia', tipo: 'date', valor: t?.data || padrao.data || S.dia(), obrigatorio: true },
    { nome: 'hora', rotulo: 'Horário (opcional)', tipo: 'time', valor: t?.hora },
  ], (v) => {
    if (t) Object.assign(t, v);
    else S.espaco.tarefas.push({ id: S.uid(), feitaEm: '', ...v });
    mudou();
  }, { extra: t ? botao('tarefa-excluir', 'Excluir tarefa', { i: 'trash-2', estilo: 'plain', arg: t.id }) : '' });
}

export function mapa(e, semanas = 12) {
  const extras = diasDemo();
  const hoje = S.dia();
  const inicio = S.somar(hoje, -S.diaSemana(hoje) - 7 * (semanas - 1));
  let celulas = '';
  let dias = 0;
  for (let i = 0; i < semanas * 7; i++) {
    const d = S.somar(inicio, i);
    const a = S.atividade(e, d, extras);
    if (a) dias++;
    const nivel = d > hoje ? 'futuro' : !a ? (e.descanso.includes(i % 7) ? 'folga' : 'n0') : a < 30 ? 'n1' : a < e.metaMin ? 'n2' : 'n3';
    celulas += `<i class="${nivel}${d === hoje ? ' hoje' : ''}" title="${dataCurta(d)}${a ? ' · estudou' : ''}"></i>`;
  }
  return { html: `<div class="mapa" role="img" aria-label="${dias} dias com estudo nas últimas ${semanas} semanas">${celulas}</div>`, dias };
}

export function graficoSemana(e) {
  const dias = S.semana();
  const mins = dias.map((d) => S.minutosNoDia(e, d));
  const teto = Math.max(e.metaMin, ...mins);
  return `<div class="colunas" role="img" aria-label="Minutos estudados por dia nesta semana: ${mins.map((m, i) => S.DIAS[i] + ' ' + m).join(', ')}">
  <span class="meta-linha" style="bottom:calc(20px + ${(e.metaMin / teto) * 76}px)"></span>
  ${mins.map((m, i) => `<div class="${dias[i] === S.dia() ? 'hoje' : ''}"><b style="height:${Math.max(3, (m / teto) * 76)}px"></b><small>${S.DIAS[i]}</small></div>`).join('')}</div>`;
}

const cards = {
  estudo(e) {
    const hoje = S.diaSemana(S.dia());
    const blocos = e.blocos.filter((b) => b.dia === hoje);
    const nomes = [...new Set(blocos.map((b) => b.materia))];
    if (!blocos.length) return null;
    return ['larga destaque', `${cab('target', 'Estudo de hoje', blocos.length ? `<span class="fine">${blocos.length} ${blocos.length === 1 ? 'bloco' : 'blocos'} · ${S.duracao(blocos.reduce((n, b) => n + b.min, 0))}</span>` : '')}
    <p class="grande">${nomes.map(h).join(', ')}</p>
    <div class="row">${blocos.map((b) => `<button type="button" class="chip" data-do="foco" data-arg="${h(b.materia)}"><i style="background:${corMateria(e.materias.find((m) => m.nome === b.materia)?.matiz ?? 160)}"></i>${h(b.materia)} · ${b.min} min</button>`).join('')}</div>
    <div class="row">${botao('foco', 'Iniciar foco', { i: 'play', estilo: 'primary', arg: nomes[0] || '' })}${link('cronograma', 'Ver cronograma', '', 'outline')}</div>`];
  },
  tempo(e) {
    const hoje = S.minutosNoDia(e, S.dia());
    const semana = S.semana().reduce((n, d) => n + S.minutosNoDia(e, d), 0);
    return ['', `${cab('timer', 'Tempo de estudo', `<span class="fine">${hoje >= e.metaMin ? 'Meta batida' : 'Faltam ' + S.duracao(e.metaMin - hoje)}</span>`)}
    <p class="numero">${S.duracao(hoje)} <small>de ${S.duracao(e.metaMin)}</small></p>${graficoSemana(e)}
    <div class="between"><span class="fine">${S.duracao(semana)} na semana</span>${link('tempo', 'Cronômetro', 'arrow-right', 'plain small')}</div>`];
  },
  tarefas(e) {
    const hoje = S.dia();
    const lista = e.tarefas.filter((t) => (t.data <= hoje && !t.feitaEm) || t.data === hoje || t.feitaEm === hoje)
      .sort((a, b) => !!a.feitaEm - !!b.feitaEm || (a.data + a.hora).localeCompare(b.data + b.hora));
    const feitas = lista.filter((t) => t.feitaEm).length;
    return ['larga', `${cab('list-checks', 'Tarefas de hoje', `<span class="row"><span class="fine">${feitas} de ${lista.length}</span>${icone('tarefa-nova', 'plus', 'Nova tarefa')}</span>`)}
    ${barra(feitas, lista.length, 'Tarefas concluídas')}
    ${lista.length ? `<ul class="lista">${lista.map((t) => linhaTarefa(t)).join('')}</ul>` : '<p class="fine">Nenhuma tarefa para hoje.</p>'}
    <form data-form="tarefa-rapida" class="linha-add"><label class="sr" for="rapida">Adicionar tarefa para hoje</label><input id="rapida" name="titulo" placeholder="Adicionar tarefa para hoje" maxlength="160" required><button class="btn soft small">Adicionar</button></form>`];
  },
  revisoes(e) {
    const v = S.vencidos(e);
    const por = S.agrupar(v, (c) => c.baralho).slice(0, 3);
    return ['', `${cab('rotate-ccw', 'Revisões', '<span class="fine">Hoje</span>')}
    <p class="numero">${v.length} <small>${v.length === 1 ? 'cartão para revisar' : 'cartões para revisar'}</small></p>
    ${por.map(([n, l]) => `<div class="par"><span>${h(n)}</span><b>${l.length}</b></div>`).join('')}
    ${link('revisoes', v.length ? 'Revisar agora' : e.cartoes.length ? 'Ver baralhos' : 'Criar cartões', 'arrow-right', 'outline full')}`];
  },
  demo() {
    const completa = state.run.length === diagnostic.length && !state.pending;
    return ['nu', sugestao().html + (completa ? link('resultado', 'Resultado da rodada', 'chart-no-axes-column', 'soft full') : '')];
  },
  consistencia(e) {
    const { html, dias } = mapa(e);
    const n = S.sequencia(e, S.dia(), diasDemo());
    return ['', `${cab('flame', 'Consistência', '<span class="fine">12 semanas</span>')}
    <p class="numero">${n} <small>${n === 1 ? 'dia seguido' : 'dias seguidos'} · ${dias} com estudo</small></p>${html}`];
  },
  checklist(e) {
    const l = e.materias.map((m) => ({ m, ...S.progressoMateria(m) })).filter((x) => x.total);
    const f = l.reduce((n, x) => n + x.feitos, 0);
    const t = l.reduce((n, x) => n + x.total, 0);
    return ['', `${cab('check', 'Checklist de conteúdos', `<span class="fine">${t ? Math.round((f / t) * 100) : 0}%</span>`)}
    ${l.slice(0, 4).map((x) => `<div class="par"><span>${h(x.m.nome)}</span><span class="fine">${x.feitos}/${x.total}</span></div>${barra(x.feitos, x.total, x.m.nome, x.m.matiz)}`).join('') || '<p class="fine">Cadastre matérias com conteúdos para acompanhar aqui.</p>'}
    ${link('checklist', 'Abrir checklist', 'arrow-right', 'plain small')}`];
  },
  prova(e) {
    const n = e.dataProva ? S.diasAte(e.dataProva) : null;
    return ['', `${cab('calendar', 'Próxima prova', icone('prova', 'pencil', 'Definir data da prova'))}
    ${n === null || n < 0 ? `<p class="fine">Sem data definida.</p>${botao('prova', 'Definir data da prova', { estilo: 'outline' })}`
      : `<p class="numero">${n} <small>${n === 1 ? 'dia' : 'dias'}</small></p><p><b>${h(e.nomeProva || 'Prova')}</b><br><span class="fine">${S.data(e.dataProva).toLocaleDateString('pt-BR', { dateStyle: 'long' })}</span></p>`}`];
  },
  formula() {
    const todas = Object.entries(FORMULAS).flatMap(([m, l]) => l.map((f) => [m, ...f]));
    const [m, nome, f, nota] = todas[Math.floor(S.data(S.dia()) / 864e5) % todas.length];
    return ['', `${cab('ruler', 'Fórmula do dia', `<span class="fine">${m}</span>`)}<p><b>${nome}</b></p><p class="formula">${h(f)}</p><p class="fine">${h(nota)}</p>${link('formulas', 'Ver todas', 'arrow-right', 'plain small')}`];
  },
  acoes(e) {
    const itens = [['revisoes', 'rotate-ccw', 'Revisar'], ['simulados', 'target', 'Simulado'], ['redacao', 'notebook-pen', 'Redação'], ['caderno', 'book-marked', 'Erros'], ['leituras', 'book-open', 'Leituras'], ['questoes', 'layers', 'Provas']];
    return ['', `${cab('sparkles', 'Ações rápidas')}<div class="atalhos">${itens.map(([u, i, t]) => `<a href="#${u}">${icon(i)}${t}</a>`).join('')}</div>`];
  },
};

export function lembretes(e) {
  const hoje = S.dia();
  const l = [];
  const v = S.vencidos(e).length;
  if (v) l.push(['revisoes', `${v} ${v === 1 ? 'cartão vence' : 'cartões vencem'} hoje`]);
  const a = e.tarefas.filter((t) => !t.feitaEm && t.data < hoje).length;
  if (a) l.push(['planejamento', `${a} ${a === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}`]);
  if (e.dataProva && S.diasAte(e.dataProva) >= 0 && S.diasAte(e.dataProva) <= 30)
    l.push(['simulados', `Faltam ${S.diasAte(e.dataProva)} dias para ${e.nomeProva || 'a prova'}`]);
  return l;
}

// Uma única recomendação por vez, na ordem do que costuma pesar mais hoje.
export function proximoPasso(e) {
  const hoje = S.dia();
  const vencidos = S.vencidos(e).length;
  const bloco = e.blocos.find((b) => b.dia === S.diaSemana(hoje) &&
    !e.sessoes.some((s) => s.data === hoje && s.materia === b.materia));
  const tarefa = e.tarefas.find((t) => !t.feitaEm && t.data <= hoje);
  if (S.dados.cronometro) return { t: 'Seu foco está em andamento', d: 'Volte ao cronômetro para salvar a sessão.', url: 'tempo', rotulo: 'Abrir cronômetro' };
  if (vencidos) return { t: `Revise ${vencidos} ${vencidos === 1 ? 'cartão' : 'cartões'}`, d: 'Leva poucos minutos e evita esquecer o que você já estudou.', url: 'revisoes', rotulo: 'Revisar agora' };
  if (bloco) return { t: `Estude ${bloco.materia}`, d: `Bloco de ${bloco.min} minutos do seu cronograma.`, acao: 'foco', arg: bloco.materia, rotulo: 'Começar o foco' };
  if (tarefa) return { t: tarefa.titulo, d: tarefa.data < hoje ? 'Tarefa atrasada.' : 'Tarefa de hoje.', acao: 'tarefa-feita', arg: tarefa.id, rotulo: 'Marcar como feita' };
  if (!e.blocos.length) return { t: 'Monte sua semana', d: 'Com um cronograma, o Prepara diz o que estudar em cada dia.', url: 'cronograma', rotulo: 'Montar cronograma' };
  return { t: e.descanso.includes(S.diaSemana(hoje)) ? 'Hoje é dia de descanso' : 'Tudo feito por hoje', d: 'Se quiser seguir, faça um simulado curto ou um foco livre.', url: 'simulados', rotulo: 'Fazer um simulado' };
}
function passo(e) {
  const p = proximoPasso(e);
  const n = e.dataProva ? S.diasAte(e.dataProva) : null;
  return `<section class="proximo" aria-label="Próximo passo"><img alt="" class="face" src="assets/miolo.svg"><div><small>Próximo passo</small><h2>${h(p.t)}</h2><p>${h(p.d)}</p></div>
  ${p.url ? link(p.url, p.rotulo) : botao(p.acao, p.rotulo, { i: p.acao === 'foco' ? 'play' : 'check', estilo: 'primary', arg: p.arg })}</section>
  <div class="row contexto">${botao('prova', n === null || n < 0 ? 'Definir data da prova' : `${n === 0 ? 'É hoje' : 'Faltam ' + n + (n === 1 ? ' dia' : ' dias')} · ${h(e.nomeProva || 'Prova')}`, { i: 'calendar', estilo: 'outline small' })}<span class="chip">${icon('flame')} ${S.sequencia(e, S.dia(), diasDemo())} em sequência</span></div>`;
}

export function hoje() {
  const e = S.espaco;
  const nome = S.dados.perfil.nome.split(' ')[0];
  const horas = new Date().getHours();
  const saudacao = !nome ? 'Bora estudar?' : (horas < 12 ? 'Bom dia, ' : horas < 18 ? 'Boa tarde, ' : 'Boa noite, ') + h(nome) + '.';
  const descricao = [S.MODOS[e.modo], e.provas.slice(0, 3).map(h).join(', '), new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })].filter(Boolean).join(' · ');
  const avisos = lembretes(e);
  // Antes do primeiro acesso, só o essencial: menos coisa para entender.
  const lista = S.dados.cards.filter((c) => (S.dados.pronto ? !S.dados.ocultos.includes(c) : ['demo', 'tarefas', 'tempo'].includes(c))).map((c) => [c, cards[c](e)]).filter(([, r]) => r);
  return `${titulo(saudacao, descricao, botao('avisos', String(avisos.length || ''), { i: 'bell', estilo: 'outline small', rotulo: `Lembretes: ${avisos.length}` }) + link('planejar', 'Planejar minha semana', 'list-checks', 'outline small') + botao('personalizar', '', { i: 'layout-grid', estilo: 'outline small', rotulo: 'Personalizar o início' }))}
  ${S.dados.pronto ? '' : `<section class="convite"><img alt="" class="face" src="assets/miolo.svg"><div><b>Monte seu espaço em um minuto.</b><p>Diga seu objetivo, suas matérias e seus dias de estudo. Sem cadastro.</p></div>${link('comecar', 'Personalizar meu estudo', 'arrow-right')}</section>`}
  ${S.dados.pronto ? passo(e) : ''}
  <div class="bento">${lista.map(([c, [classe, html]]) => `<section class="${classe.startsWith('nu') ? '' : 'panel '}${classe}" data-card="${c}">${html}</section>`).join('')}</div>
  ${lista.length ? '' : vazio('Todos os cartões estão ocultos.', botao('personalizar', 'Escolher cartões'))}`;
}

function personalizar() {
  const d = document.querySelector('#ficha');
  d.innerHTML = `<div class="between"><h2 id="ficha-titulo">Personalizar o início</h2><button type="button" class="save" data-do="fechar" aria-label="Fechar">${icon('x')}</button></div>
  <ul class="lista">${S.dados.cards.map((c, i) => `<li class="par"><label class="check"><input type="checkbox" data-muda="card" data-arg="${c}" ${S.dados.ocultos.includes(c) ? '' : 'checked'}>${S.CARDS[c]}</label><span class="row">${i ? botao('card-subir', '↑', { estilo: 'plain', arg: c, rotulo: 'Subir ' + S.CARDS[c] }) : ''}</span></li>`).join('')}</ul>
  ${botao('fechar', 'Concluir', { estilo: 'primary' })}`;
  if (!d.open) d.showModal();
}

export const acoes = {
  'tarefa-feita': (id) => {
    const t = S.espaco.tarefas.find((x) => x.id === id);
    if (t) t.feitaEm = S.dia();
    mudou('Tarefa concluída');
  },
  'tarefa-nova': () => editarTarefa(),
  'tarefa-editar': (id) => editarTarefa(id),
  'tarefa-excluir': (id) => {
    S.espaco.tarefas = S.espaco.tarefas.filter((t) => t.id !== id);
    document.querySelector('#ficha').close();
    mudou('Tarefa excluída');
  },
  prova: () =>
    ficha('Próxima prova', [
      { nome: 'nomeProva', rotulo: 'Nome da prova', valor: S.espaco.nomeProva || S.espaco.provas[0], max: 60 },
      { nome: 'dataProva', rotulo: 'Data (confira no edital)', tipo: 'date', valor: S.espaco.dataProva },
    ], (v) => {
      Object.assign(S.espaco, v);
      mudou();
    }),
  personalizar,
  'card-subir': (c) => {
    const l = S.dados.cards;
    const i = l.indexOf(c);
    if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]];
    mudou();
    personalizar();
  },
  avisos: () => {
    const d = document.querySelector('#ficha');
    const l = lembretes(S.espaco);
    d.innerHTML = `<div class="between"><h2 id="ficha-titulo">Lembretes</h2><button type="button" class="save" data-do="fechar" aria-label="Fechar">${icon('x')}</button></div>
    ${l.length ? `<ul class="lista">${l.map(([u, t]) => `<li><a class="item" href="#${u}">${icon('bell')}<div>${h(t)}</div>${icon('chevron-right')}</a></li>`).join('')}</ul>` : '<p>Nada pendente agora.</p>'}`;
    d.showModal();
  },
};
export const mudancas = {
  tarefa: (id, el) => {
    const t = S.espaco.tarefas.find((x) => x.id === id);
    if (!t) return;
    t.feitaEm = el.checked ? S.dia() : '';
    mudou(el.checked ? 'Tarefa concluída' : '');
  },
  card: (c, el) => {
    S.dados.ocultos = el.checked ? S.dados.ocultos.filter((x) => x !== c) : [...S.dados.ocultos, c];
    mudou();
  },
};
export const envios = {
  'tarefa-rapida': (v) => {
    if (!v.titulo) return;
    S.espaco.tarefas.push({ id: S.uid(), titulo: v.titulo, materia: '', data: S.dia(), hora: '', feitaEm: '' });
    mudou('Tarefa adicionada');
    avisar('Tarefa adicionada');
  },
};
