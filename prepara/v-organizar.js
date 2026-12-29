import * as S from './estudos.js';
import { h, botao, icone, titulo, vazio, barra, chip, ficha, dataCurta, corMateria, nomesMaterias, matizDe } from './kit.js';
import { icon, link } from './ui.js';
import { linhaTarefa, mapa, graficoSemana, editarTarefa } from './v-hoje.js';
import { mudou, avisar } from './telas-base.js';

let diaPlano = null;
function planejamento() {
  const e = S.espaco;
  const dias = S.semana();
  diaPlano = dias.includes(diaPlano) ? diaPlano : S.dia();
  const atrasadas = e.tarefas.filter((t) => !t.feitaEm && t.data < dias[0]);
  const doDia = e.tarefas.filter((t) => t.data === diaPlano).sort((a, b) => a.hora.localeCompare(b.hora));
  const depois = e.tarefas.filter((t) => !t.feitaEm && t.data > dias[6]).sort((a, b) => a.data.localeCompare(b.data)).slice(0, 8);
  const blocos = e.blocos.filter((b) => b.dia === S.diaSemana(diaPlano));
  return `${titulo('Planejamento', 'O que fazer em cada dia desta semana.', botao('tarefa-no-dia', 'Nova tarefa', { i: 'plus', estilo: 'primary' }))}
  <div class="semana" role="group" aria-label="Dias da semana">${dias.map((d, i) => {
    const n = e.tarefas.filter((t) => t.data === d && !t.feitaEm).length;
    return `<button type="button" data-do="dia-plano" data-arg="${d}" aria-pressed="${d === diaPlano}"><small>${S.DIAS[i]}</small><b>${S.data(d).getDate()}</b><span>${n || ''}</span></button>`;
  }).join('')}</div>
  <div class="layout"><div class="stack">
    <section class="panel"><div class="card-topo"><h2>${S.data(diaPlano).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</h2></div>
    ${doDia.length ? `<ul class="lista">${doDia.map((t) => linhaTarefa(t)).join('')}</ul>` : '<p class="fine">Nenhuma tarefa neste dia.</p>'}</section>
    ${atrasadas.length ? `<section class="panel"><h2>Atrasadas de semanas anteriores</h2><ul class="lista">${atrasadas.map((t) => linhaTarefa(t)).join('')}</ul></section>` : ''}
    ${depois.length ? `<section class="panel"><h2>Depois desta semana</h2><ul class="lista">${depois.map((t) => linhaTarefa(t, true)).join('')}</ul></section>` : ''}
  </div><aside class="stack">
    <section class="panel"><h2>Blocos do cronograma</h2>${blocos.map((b) => `<div class="par">${chip(b.materia)}<span class="fine">${b.inicio} ${b.min} min</span></div>`).join('') || '<p class="fine">Sem blocos neste dia.</p>'}${link('cronograma', 'Editar cronograma', 'arrow-right', 'outline full')}</section>
    <section class="panel"><h2>Minutos por dia</h2><p>Defina quanto tempo você tem em cada dia. O cronograma usa esses valores.</p>${link('planejar', 'Planejar minha semana', 'list-checks', 'outline full')}</section>
  </aside></div>`;
}

// Usa o plano salvo em "Planejar minha semana"; sem ele, a meta diária e os descansos.
async function minutosDaSemana() {
  // Carregado só quando o aluno pede para gerar, como na tela de planejamento semanal.
  const { lerPlano, DIAS_PLANO } = await import('./plano-semanal.js');
  let plano = null;
  try {
    plano = lerPlano(window.localStorage).plano;
  } catch {}
  return S.DIAS.map((_, i) =>
    plano ? plano.semana.find((d) => d.dia === DIAS_PLANO[i]).minutos : S.espaco.descanso.includes(i) ? 0 : S.espaco.metaMin);
}

function cronograma() {
  const e = S.espaco;
  const total = e.blocos.reduce((n, b) => n + b.min, 0);
  const por = S.agrupar(e.blocos, (b) => b.materia)
    .map(([m, l]) => [m, l.reduce((n, b) => n + b.min, 0)]).sort((a, b) => b[1] - a[1]);
  return `${titulo('Cronograma', 'Sua semana padrão de estudo. Gere um ponto de partida e ajuste à mão.', botao('gerar', 'Gerar automaticamente', { i: 'sparkles', estilo: 'primary' }) + botao('bloco-novo', 'Adicionar bloco', { i: 'plus', estilo: 'outline' }))}
  <div class="grade">${S.DIAS.map((d, i) => {
    const l = e.blocos.filter((b) => b.dia === i).sort((a, b) => a.inicio.localeCompare(b.inicio));
    return `<section class="coluna ${i === S.diaSemana(S.dia()) ? 'hoje' : ''}"><h2>${d}</h2>${l.map((b) =>
      `<button type="button" class="bloco" style="--materia:${corMateria(matizDe(b.materia))}" data-do="bloco-editar" data-arg="${b.id}"><b>${h(b.materia)}</b><span>${b.inicio ? b.inicio + ' · ' : ''}${b.min} min</span></button>`).join('')}
      ${l.length ? '' : `<p class="fine">${e.descanso.includes(i) ? 'Descanso' : 'Livre'}</p>`}
      ${botao('bloco-novo', '+', { estilo: 'plain', arg: i, rotulo: 'Adicionar bloco em ' + d })}</section>`;
  }).join('')}</div>
  ${total ? `<section class="panel"><div class="card-topo"><h2>Carga semanal</h2><span class="fine">${S.duracao(total)}</span></div>${por.map(([m, n]) => `<div class="par"><span>${h(m)}</span><span class="fine">${S.duracao(n)}</span></div>${barra(n, por[0][1], m, matizDe(m))}`).join('')}</section>` : ''}`;
}

function editarBloco(id, diaPadrao) {
  const b = S.espaco.blocos.find((x) => x.id === id);
  if (!S.espaco.materias.length) return avisar('Cadastre uma matéria antes.');
  ficha(b ? 'Editar bloco' : 'Novo bloco', [
    { nome: 'materia', rotulo: 'Matéria', tipo: 'select', opcoes: nomesMaterias(), valor: b?.materia },
    { nome: 'dia', rotulo: 'Dia', tipo: 'select', opcoes: S.DIAS.map((d, i) => [i, d]), valor: b?.dia ?? diaPadrao },
    { nome: 'inicio', rotulo: 'Começa às (opcional)', tipo: 'time', valor: b?.inicio },
    { nome: 'min', rotulo: 'Duração em minutos', tipo: 'number', min: 10, max: 480, valor: b?.min ?? 50, obrigatorio: true },
  ], (v) => {
    const novo = { ...v, dia: Number(v.dia), min: Number(v.min) };
    if (b) Object.assign(b, novo);
    else S.espaco.blocos.push({ id: S.uid(), ...novo });
    mudou();
  }, { extra: b ? botao('bloco-excluir', 'Excluir bloco', { i: 'trash-2', estilo: 'plain', arg: b.id }) : '' });
}

let materiaAberta = null;
function checklist() {
  const e = S.espaco;
  if (!e.materias.length) return titulo('Checklist') + vazio('Cadastre matérias para acompanhar os conteúdos.', link('materias', 'Ir às matérias'));
  const m = e.materias.find((x) => x.id === materiaAberta) || e.materias[0];
  const p = S.progressoMateria(m);
  return `${titulo('Checklist', 'Marque o que você já estudou.', botao('topico-novo', 'Adicionar conteúdo', { i: 'plus', estilo: 'primary', arg: m.id }))}
  <div class="abas" role="group" aria-label="Matérias">${e.materias.map((x) => {
    const px = S.progressoMateria(x);
    return `<button type="button" data-do="aba-materia" data-arg="${x.id}" aria-pressed="${x === m}"><i style="background:${corMateria(x.matiz)}"></i>${h(x.nome)} <small>${px.feitos}/${px.total}</small></button>`;
  }).join('')}</div>
  <section class="panel">${barra(p.feitos, p.total, 'Progresso em ' + m.nome, m.matiz)}
  ${m.frentes.map((f, fi) => `<fieldset class="frente"><legend>${h(f.nome)}</legend>${f.topicos.map((t) =>
    `<div class="par"><label class="check"><input type="checkbox" data-muda="topico" data-arg="${t.id}" ${t.feito ? 'checked' : ''}>${h(t.nome)}</label>${icone('topico-excluir', 'x', 'Remover ' + t.nome, t.id)}</div>`).join('') || '<p class="fine">Nenhum conteúdo nesta frente.</p>'}</fieldset>`).join('') || '<p class="fine">Adicione o primeiro conteúdo.</p>'}
  </section>`;
}

function tempo() {
  const e = S.espaco;
  const c = S.dados.cronometro;
  const { ms, rodando } = S.estadoCronometro(c);
  const recentes = [...e.sessoes].reverse().slice(0, 8);
  const semana = S.semana();
  const por = S.agrupar(e.sessoes.filter((s) => semana.includes(s.data)), (s) => s.materia || 'Sem matéria')
    .map(([m, l]) => [m, l.reduce((n, s) => n + s.min, 0)]).sort((a, b) => b[1] - a[1]);
  return `${titulo('Tempo de estudo', `Meta diária de ${S.duracao(e.metaMin)}.`, botao('meta', 'Mudar meta', { estilo: 'outline' }) + botao('sessao-manual', 'Registrar tempo', { i: 'plus', estilo: 'outline' }))}
  <div class="layout"><div class="stack">
  <section class="panel relogio">
    <p class="relogio-tempo" data-relogio>${relogio(ms, c?.alvo)}</p>
    ${c ? `<p class="fine">${c.materia ? h(c.materia) + ' · ' : ''}${c.alvo ? `Bloco de ${c.alvo} min` : 'Cronômetro livre'}</p>
      <div class="row centro">${botao('foco-pausa', rodando ? 'Pausar' : 'Continuar', { i: rodando ? 'pause' : 'play', estilo: 'primary' })}${botao('foco-salvar', 'Salvar sessão', { i: 'check', estilo: 'outline' })}${botao('foco-descartar', 'Descartar', { estilo: 'plain' })}</div>`
    : `<form data-form="iniciar" class="row centro"><label class="campo"><span>Matéria</span><select name="materia"><option value="">Sem matéria</option>${nomesMaterias().map((n) => `<option>${h(n)}</option>`).join('')}</select></label>
      <label class="campo"><span>Modo</span><select name="alvo"><option value="0">Livre</option><option value="25">Pomodoro 25 min</option><option value="50" selected>Bloco 50 min</option><option value="90">Imersão 90 min</option></select></label>
      <button class="btn primary">${icon('play')} Iniciar</button></form>`}
  </section>
  <section class="panel"><h2>Esta semana</h2>${graficoSemana(e)}${por.map(([m, n]) => `<div class="par"><span>${h(m)}</span><span class="fine">${S.duracao(n)}</span></div>`).join('')}</section>
  </div><aside class="stack">
  <section class="panel"><h2>Consistência</h2>${mapa(e).html}<p class="fine">Dias marcados como descanso não quebram sua sequência.</p></section>
  <section class="panel"><h2>Sessões recentes</h2>${recentes.map((s) => `<div class="par"><span><b>${S.duracao(s.min)}</b><small>${h(s.materia || 'Sem matéria')} · ${dataCurta(s.data)}</small></span>${icone('sessao-excluir', 'trash-2', 'Excluir sessão', s.id)}</div>`).join('') || '<p class="fine">Nenhuma sessão registrada.</p>'}</section>
  </aside></div>`;
}
export function relogio(ms, alvo) {
  const total = alvo ? Math.abs(alvo * 60000 - ms) : ms;
  const s = Math.floor(total / 1000);
  const t = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
  return (alvo && ms > alvo * 60000 ? '+' : '') + t;
}
export function iniciarFoco(materia = '', alvo = 50) {
  if (S.dados.cronometro) return avisar('Já existe uma sessão em andamento.');
  S.dados.cronometro = { inicio: Date.now(), acumulado: 0, materia, alvo: Number(alvo) || 0 };
  mudou();
}

export const telas = {
  planejamento: ['Planejamento', planejamento],
  cronograma: ['Cronograma', cronograma],
  checklist: ['Checklist', checklist],
  tempo: ['Tempo de estudo', tempo],
};
export const acoes = {
  'dia-plano': (d) => {
    diaPlano = d;
    mudou();
  },
  'tarefa-no-dia': () => editarTarefa(null, { data: diaPlano }),
  gerar: () => {
    const e = S.espaco;
    if (!e.materias.length) return avisar('Cadastre uma matéria antes.');
    const gerar = async () => {
      let minutos;
      try {
        minutos = await minutosDaSemana();
      } catch {
        return avisar('Não foi possível gerar. Recarregue a página.');
      }
      e.blocos = S.gerarCronograma(e.materias, minutos);
      mudou(e.blocos.length ? 'Cronograma gerado' : 'Defina minutos em algum dia para gerar blocos.');
    };
    if (!e.blocos.length) return gerar();
    ficha('Substituir o cronograma atual?', [], gerar, { enviar: 'Gerar de novo' });
  },
  'bloco-novo': (d) => editarBloco(null, Number(d) || (d === '0' ? 0 : S.diaSemana(S.dia()))),
  'bloco-editar': (id) => editarBloco(id),
  'bloco-excluir': (id) => {
    S.espaco.blocos = S.espaco.blocos.filter((b) => b.id !== id);
    document.querySelector('#ficha').close();
    mudou('Bloco excluído');
  },
  'aba-materia': (id) => {
    materiaAberta = id;
    mudou();
  },
  'topico-novo': (id) => {
    const m = S.espaco.materias.find((x) => x.id === id);
    ficha('Novo conteúdo', [
      { nome: 'nome', rotulo: 'Conteúdo', obrigatorio: true, max: 120 },
      { nome: 'frente', rotulo: 'Frente', valor: m.frentes[0]?.nome || 'Geral', obrigatorio: true, max: 60 },
    ], (v) => {
      let f = m.frentes.find((x) => x.nome.toLowerCase() === v.frente.toLowerCase());
      if (!f) m.frentes.push((f = { nome: v.frente, topicos: [] }));
      f.topicos.push({ id: S.uid(), nome: v.nome, feito: false });
      mudou();
    });
  },
  'topico-excluir': (id) => {
    for (const m of S.espaco.materias) for (const f of m.frentes) f.topicos = f.topicos.filter((t) => t.id !== id);
    mudou('Conteúdo removido');
  },
  foco: (m) => {
    iniciarFoco(m);
    location.hash = 'tempo';
  },
  'foco-pausa': () => {
    const c = S.dados.cronometro;
    if (!c) return;
    const { ms, rodando } = S.estadoCronometro(c);
    Object.assign(c, rodando ? { inicio: null, acumulado: ms } : { inicio: Date.now() });
    mudou();
  },
  'foco-salvar': () => {
    const c = S.dados.cronometro;
    if (!c) return;
    const min = Math.round(S.estadoCronometro(c).ms / 60000);
    if (!min) return avisar('Estude pelo menos um minuto para salvar.');
    S.espaco.sessoes.push({ id: S.uid(), data: S.dia(), min: Math.min(min, 1440), materia: c.materia });
    S.dados.cronometro = null;
    mudou('Sessão salva: ' + S.duracao(min));
  },
  'foco-descartar': () => {
    S.dados.cronometro = null;
    mudou('Sessão descartada');
  },
  'sessao-excluir': (id) => {
    S.espaco.sessoes = S.espaco.sessoes.filter((s) => s.id !== id);
    mudou('Sessão excluída');
  },
  'sessao-manual': () =>
    ficha('Registrar tempo estudado', [
      { nome: 'min', rotulo: 'Minutos', tipo: 'number', min: 1, max: 1440, obrigatorio: true },
      { nome: 'materia', rotulo: 'Matéria', tipo: 'select', opcoes: [['', 'Sem matéria'], ...nomesMaterias()] },
      { nome: 'data', rotulo: 'Dia', tipo: 'date', valor: S.dia(), obrigatorio: true },
    ], (v) => {
      S.espaco.sessoes.push({ id: S.uid(), ...v, min: Number(v.min) });
      mudou('Tempo registrado');
    }),
  meta: () =>
    ficha('Meta diária', [{ nome: 'metaMin', rotulo: 'Minutos por dia', tipo: 'number', min: 10, max: 960, valor: S.espaco.metaMin, obrigatorio: true }], (v) => {
      S.espaco.metaMin = Number(v.metaMin);
      mudou();
    }),
};
export const mudancas = {
  topico: (id, el) => {
    for (const m of S.espaco.materias)
      for (const f of m.frentes) for (const t of f.topicos) if (t.id === id) t.feito = el.checked;
    mudou();
  },
};
export const envios = { iniciar: (v) => iniciarFoco(v.materia, v.alvo) };
