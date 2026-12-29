import * as S from './estudos.js';
import { h, botao, icone, titulo, vazio, barra, chip, ficha, dataCurta, nomesMaterias } from './kit.js';
import { icon, link } from './ui.js';
import { bank, topics, questions } from './demo.js';
import { state, correct } from './state.js';
import { TEMAS_REDACAO } from './catalogo.js';
import { mudou, avisar } from './telas-base.js';

// ---------- Simulados ----------
// A prova cronometrada vive só enquanto a página está aberta.
let prova = null;
export const provaAberta = () => !!prova && !prova.resultado;
export const corrigir = (itens, escolhas) => itens.filter((q) => escolhas[q.id] === q.correct).length;
function emProva() {
  const resta = Math.max(0, prova.fim - Date.now());
  const feito = prova.resultado;
  return `${titulo(feito ? 'Resultado do simulado' : 'Simulado de exemplos', feito ? `${feito.acertos} de ${prova.itens.length} em ${S.duracao(feito.min)}.` : '', feito ? botao('simulado-sair', 'Voltar aos simulados', { estilo: 'primary' }) : `<span class="tag contagem" data-contagem="${prova.fim}">${minutos(resta)}</span>${botao('simulado-sair', 'Abandonar', { estilo: 'plain' })}`)}
  <form data-form="simulado" class="stack narrow">${prova.itens.map((q, i) => `<fieldset class="panel questao-sim" ${feito ? 'disabled' : ''}><legend class="sr">Questão ${i + 1}</legend><p class="fine">${i + 1} · ${topics[q.topic].subject}</p><p><b>${q.text}</b></p>
  ${q.choices.map((c, j) => `<label class="option ${feito ? (j === q.correct ? 'good' : prova.escolhas[q.id] === j ? 'bad' : '') : ''}"><input type="radio" name="${q.id}" value="${j}" data-muda="resposta" data-arg="${q.id}" ${prova.escolhas[q.id] === j ? 'checked' : ''}><span>${'ABCD'[j]}</span>${c.text}</label>`).join('')}
  ${feito ? `<p class="fine">${q.solution}</p>` : ''}</fieldset>`).join('')}
  ${feito ? '' : '<button class="btn primary">Entregar simulado</button>'}</form>`;
}
const minutos = (ms) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export function entregar() {
  if (!prova || prova.resultado) return;
  const acertos = corrigir(prova.itens, prova.escolhas);
  const min = Math.max(1, Math.round((Math.min(Date.now(), prova.fim) - prova.inicio) / 60000));
  prova.resultado = { acertos, min };
  S.espaco.simulados.push({ id: S.uid(), nome: 'Simulado de exemplos', data: S.dia(), acertos, total: prova.itens.length, min });
  for (const q of prova.itens)
    if (prova.escolhas[q.id] !== q.correct)
      S.espaco.erros.push({ id: S.uid(), materia: topics[q.topic].subject, enunciado: q.text, motivo: prova.escolhas[q.id] === undefined ? 'Deixei em branco' : '', correto: q.choices[q.correct].text + '. ' + q.solution, data: S.dia(), resolvido: false });
  mudou('Simulado entregue');
  window.scrollTo(0, 0);
}
function simulados() {
  if (prova) return emProva();
  const l = [...S.espaco.simulados].sort((a, b) => b.data.localeCompare(a.data));
  const media = l.length ? Math.round((l.reduce((n, s) => n + s.acertos / s.total, 0) / l.length) * 100) : 0;
  return `${titulo('Simulados e provas', 'Treine com tempo e registre suas notas.', botao('simulado-novo', 'Registrar resultado', { i: 'plus', estilo: 'primary' }))}
  <div class="grid">
    <article class="panel"><h2>Simulado rápido</h2><p>Questões de exemplo do Prepara, com cronômetro. Os erros vão para o caderno.</p><div class="row">${botao('simulado-iniciar', '8 questões · 16 min', { estilo: 'outline', arg: 8 })}${botao('simulado-iniciar', 'Todas · 30 min', { estilo: 'plain', arg: bank.length })}</div></article>
    <article class="panel"><h2>Provas oficiais</h2><p>Enem e Provão Paulista por edição e caderno, com o PDF oficial na página certa.</p>${link('questoes', 'Abrir o acervo', 'arrow-right', 'outline')}</article>
    <article class="panel"><h2>Aproveitamento médio</h2><p class="numero">${media}% <small>em ${l.length} ${l.length === 1 ? 'registro' : 'registros'}</small></p>${barra(media, 100, 'Aproveitamento médio')}</article>
  </div>
  <section class="panel"><h2>Histórico</h2>${l.map((s) => `<div class="par"><span><b>${h(s.nome)}</b><small>${dataCurta(s.data)}${s.min ? ' · ' + S.duracao(s.min) : ''}</small></span><span class="row"><b>${s.acertos}/${s.total}</b><span class="tag">${Math.round((s.acertos / s.total) * 100)}%</span>${icone('simulado-excluir', 'trash-2', 'Excluir ' + s.nome, s.id)}</span></div>`).join('') || '<p class="fine">Nenhum resultado registrado.</p>'}</section>`;
}

// ---------- Caderno de erros ----------
const MOTIVOS = ['', 'Faltou conteúdo', 'Interpretei mal', 'Errei a conta', 'Distração', 'Faltou tempo', 'Deixei em branco'];
function daDemonstracao() {
  const vistos = new Map();
  for (const a of state.answers) if (Object.hasOwn(questions, a.id)) vistos.set(a.id, a);
  return [...vistos.values()].filter((a) => !correct(a)).map((a) => questions[a.id]);
}
let filtroErros = 'abertos';
function caderno() {
  const todos = [...S.espaco.erros].reverse();
  const l = todos.filter((x) => (filtroErros === 'abertos' ? !x.resolvido : x.resolvido));
  const demo = daDemonstracao();
  return `${titulo('Caderno de erros', 'Anote o que errou e por quê. Depois transforme em cartão de revisão.', botao('erro-novo', 'Anotar erro', { i: 'plus', estilo: 'primary' }))}
  <div class="abas" role="group" aria-label="Filtro"><button type="button" data-do="erros-filtro" data-arg="abertos" aria-pressed="${filtroErros === 'abertos'}">Para revisar <small>${todos.filter((x) => !x.resolvido).length}</small></button><button type="button" data-do="erros-filtro" data-arg="resolvidos" aria-pressed="${filtroErros === 'resolvidos'}">Resolvidos <small>${todos.filter((x) => x.resolvido).length}</small></button></div>
  <div class="stack">${l.map((x) => `<article class="panel"><div class="card-topo"><span class="row">${chip(x.materia)}${x.motivo ? `<span class="tag rever">${h(x.motivo)}</span>` : ''}<span class="fine">${dataCurta(x.data)}</span></span>${icone('erro-editar', 'pencil', 'Editar anotação', x.id)}</div>
  <p class="pre"><b>${h(x.enunciado)}</b></p>${x.correto ? `<details><summary>Ver o que era certo</summary><p class="pre">${h(x.correto)}</p></details>` : ''}
  <div class="row">${botao('erro-resolver', x.resolvido ? 'Voltar para revisar' : 'Já entendi', { i: 'check', estilo: 'outline small', arg: x.id })}${botao('erro-cartao', 'Virar cartão', { i: 'rotate-ccw', estilo: 'plain', arg: x.id })}</div></article>`).join('') || vazio(filtroErros === 'abertos' ? 'Nada pendente no caderno.' : 'Nenhum erro resolvido ainda.')}</div>
  ${demo.length && filtroErros === 'abertos' ? `<section class="panel"><h2>Dos exemplos que você respondeu</h2>${demo.map((q) => `<a class="item" href="#questao/${q.id}">${icon('rotate-ccw')}<div><b>${topics[q.topic].title}</b><small>${q.text}</small></div>${icon('chevron-right')}</a>`).join('')}</section>` : ''}`;
}
function editarErro(id) {
  const x = S.espaco.erros.find((e) => e.id === id);
  ficha(x ? 'Editar anotação' : 'Anotar erro', [
    { nome: 'materia', rotulo: 'Matéria', tipo: 'select', opcoes: [['', 'Sem matéria'], ...nomesMaterias()], valor: x?.materia },
    { nome: 'enunciado', rotulo: 'A questão ou o que confundiu', tipo: 'textarea', valor: x?.enunciado, obrigatorio: true },
    { nome: 'motivo', rotulo: 'Por que errou', tipo: 'select', opcoes: MOTIVOS.map((m) => [m, m || 'Ainda não sei']), valor: x?.motivo },
    { nome: 'correto', rotulo: 'O certo, com suas palavras', tipo: 'textarea', valor: x?.correto },
  ], (v) => {
    if (x) Object.assign(x, v);
    else S.espaco.erros.push({ id: S.uid(), data: S.dia(), resolvido: false, ...v });
    mudou();
  }, { extra: x ? botao('erro-excluir', 'Excluir anotação', { i: 'trash-2', estilo: 'plain', arg: x.id }) : '' });
}

// ---------- Revisões ----------
let sessao = null; // { baralho, virado, feitos }
function revisoes() {
  const e = S.espaco;
  if (sessao) {
    const fila = S.vencidos(e).filter((c) => !sessao.baralho || c.baralho === sessao.baralho).sort((a, b) => a.vence.localeCompare(b.vence) || (sessao.vistos.get(a.id) || 0) - (sessao.vistos.get(b.id) || 0));
    const c = fila[0];
    if (!c) return `${titulo('Revisões')}${vazio(`Sessão concluída. ${sessao.feitos} ${sessao.feitos === 1 ? 'resposta' : 'respostas'}.`, botao('revisao-sair', 'Voltar aos baralhos', { estilo: 'primary' }))}`;
    return `${titulo('Revisões', `${fila.length} na fila · ${h(c.baralho)}`, botao('revisao-sair', 'Encerrar', { estilo: 'plain' }))}
    <article class="panel cartao narrow"><p class="pre grande">${h(c.frente)}</p>${sessao.virado ? `<hr><p class="pre">${h(c.verso)}</p>
    <p class="fine">Como foi lembrar? No teclado, use 1 a 4.</p><div class="row notas">${['Errei', 'Difícil', 'Bom', 'Fácil'].map((t, n) => {
      const prev = S.revisar({ ...c }, n).intervalo;
      return botao('nota', `${t}<small>${prev ? prev + (prev === 1 ? ' dia' : ' dias') : 'hoje'}</small>`, { estilo: n === 2 ? 'primary' : 'outline', arg: n });
    }).join('')}</div>` : `<p class="fine">Tente responder antes de virar.</p>${botao('virar', 'Mostrar resposta', { estilo: 'primary' })}`}</article>`;
  }
  const baralhos = S.agrupar(e.cartoes, (c) => c.baralho);
  const v = S.vencidos(e).length;
  return `${titulo('Revisões', 'Cartões que voltam no dia certo para você não esquecer.', (v ? botao('revisao-iniciar', `Revisar ${v}`, { i: 'play', estilo: 'primary', arg: '' }) : '') + botao('cartao-novo', 'Novo cartão', { i: 'plus', estilo: 'outline' }))}
  ${baralhos.length ? `<div class="grid">${baralhos.map(([nome, l]) => {
    const n = l.filter((c) => c.vence <= S.dia()).length;
    return `<article class="panel"><h2>${h(nome)}</h2><p class="numero">${n} <small>para hoje · ${l.length} no total</small></p><div class="row">${n ? botao('revisao-iniciar', 'Revisar', { estilo: 'outline', arg: nome }) : '<span class="tag acerto">Em dia</span>'}</div>
    <details><summary>Ver cartões</summary>${l.map((c) => `<div class="par"><span>${h(c.frente)}<small>volta em ${dataCurta(c.vence)}</small></span>${icone('cartao-editar', 'pencil', 'Editar cartão', c.id)}</div>`).join('')}</details></article>`;
  }).join('')}</div>` : vazio('Crie cartões à mão, a partir do caderno de erros ou das fórmulas.', link('formulas', 'Ver fórmulas', 'arrow-right', 'outline'))}`;
}
function editarCartao(id) {
  const c = S.espaco.cartoes.find((x) => x.id === id);
  ficha(c ? 'Editar cartão' : 'Novo cartão', [
    { nome: 'baralho', rotulo: 'Baralho', valor: c?.baralho || nomesMaterias()[0] || 'Geral', obrigatorio: true, max: 60 },
    { nome: 'frente', rotulo: 'Pergunta', tipo: 'textarea', valor: c?.frente, obrigatorio: true, linhas: 3, max: 1000 },
    { nome: 'verso', rotulo: 'Resposta', tipo: 'textarea', valor: c?.verso, obrigatorio: true },
  ], (v) => {
    if (c) Object.assign(c, v);
    else S.espaco.cartoes.push({ id: S.uid(), vence: S.dia(), intervalo: 0, facilidade: 2.5, ...v });
    mudou(c ? '' : 'Cartão criado');
  }, { extra: c ? botao('cartao-excluir', 'Excluir cartão', { i: 'trash-2', estilo: 'plain', arg: c.id }) : '' });
}

// ---------- Redação: temas, versões salvas e autoavaliação ----------
const COMPETENCIAS = ['Norma escrita', 'Tema e repertório', 'Organização dos argumentos', 'Coesão', 'Proposta de intervenção'];
let temaAtual = TEMAS_REDACAO[0];
export const temaRedacao = () => temaAtual;
export function versoesRedacao() {
  const l = [...S.espaco.redacoes].reverse();
  return `<section class="panel"><h2>Temas e versões</h2><label class="campo"><span>Tema desta versão</span><select data-muda="tema-redacao">${TEMAS_REDACAO.map((t) => `<option ${t === temaAtual ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <div class="row">${botao('redacao-salvar', 'Salvar versão do texto', { i: 'check', estilo: 'primary' })}${botao('foco', 'Cronometrar 60 min', { i: 'timer', estilo: 'outline', arg: 'Redação' })}</div>
  ${l.map((r) => {
    const soma = r.comps.reduce((a, b) => a + b, 0);
    return `<div class="par"><span><b>${h(r.tema)}</b><small>${dataCurta(r.data)} · ${(r.texto.match(/\S+/g) || []).length} palavras${soma ? ' · autoavaliação ' + soma + '/1000' : ''}</small></span><span class="row">${botao('redacao-avaliar', 'Avaliar', { estilo: 'plain', arg: r.id })}${botao('redacao-ver', 'Ler', { estilo: 'plain', arg: r.id })}${icone('redacao-excluir', 'trash-2', 'Excluir versão', r.id)}</span></div>`;
  }).join('')}
  <p class="fine">A autoavaliação é sua, nas cinco competências do Enem. Não é nota oficial nem correção por IA.</p></section>`;
}

export const telas = {
  simulados: ['Simulados e provas', simulados],
  caderno: ['Caderno de erros', caderno],
  revisoes: ['Revisões', revisoes],
};
export const acoes = {
  'simulado-iniciar': (n) => {
    const itens = [...bank].sort(() => Math.random() - 0.5).slice(0, Number(n));
    const limite = Number(n) <= 8 ? 16 : 30;
    prova = { itens, escolhas: {}, inicio: Date.now(), fim: Date.now() + limite * 60000, resultado: null };
    mudou();
    window.scrollTo(0, 0);
  },
  'simulado-sair': () => {
    prova = null;
    mudou();
  },
  'simulado-novo': () =>
    ficha('Registrar resultado', [
      { nome: 'nome', rotulo: 'Prova ou simulado', obrigatorio: true, max: 100 },
      { nome: 'data', rotulo: 'Dia', tipo: 'date', valor: S.dia(), obrigatorio: true },
      { nome: 'acertos', rotulo: 'Acertos', tipo: 'number', min: 0, max: 1000, obrigatorio: true },
      { nome: 'total', rotulo: 'Total de questões', tipo: 'number', min: 1, max: 1000, valor: 90, obrigatorio: true },
      { nome: 'min', rotulo: 'Tempo em minutos (opcional)', tipo: 'number', min: 0, max: 1440 },
    ], (v) => {
      const total = Number(v.total);
      S.espaco.simulados.push({ id: S.uid(), nome: v.nome, data: v.data, total, acertos: Math.min(Number(v.acertos), total), min: Number(v.min) || 0 });
      mudou('Resultado registrado');
    }),
  'simulado-excluir': (id) => {
    S.espaco.simulados = S.espaco.simulados.filter((s) => s.id !== id);
    mudou('Registro excluído');
  },
  'erro-novo': () => editarErro(),
  'erro-editar': editarErro,
  'erro-excluir': (id) => {
    S.espaco.erros = S.espaco.erros.filter((x) => x.id !== id);
    document.querySelector('#ficha').close();
    mudou('Anotação excluída');
  },
  'erro-resolver': (id) => {
    const x = S.espaco.erros.find((e) => e.id === id);
    if (x) x.resolvido = !x.resolvido;
    mudou();
  },
  'erro-cartao': (id) => {
    const x = S.espaco.erros.find((e) => e.id === id);
    if (!x) return;
    if (!x.correto) return avisar('Escreva o que era certo antes de criar o cartão.');
    if (S.espaco.cartoes.some((c) => c.frente === x.enunciado.slice(0, 1000))) return avisar('Esse cartão já existe.');
    S.espaco.cartoes.push({ id: S.uid(), baralho: x.materia || 'Caderno de erros', frente: x.enunciado.slice(0, 1000), verso: x.correto, vence: S.dia(), intervalo: 0, facilidade: 2.5 });
    mudou('Cartão criado nas revisões');
  },
  'erros-filtro': (f) => {
    filtroErros = f;
    mudou();
  },
  'cartao-novo': () => editarCartao(),
  'cartao-editar': editarCartao,
  'cartao-excluir': (id) => {
    S.espaco.cartoes = S.espaco.cartoes.filter((c) => c.id !== id);
    document.querySelector('#ficha').close();
    mudou('Cartão excluído');
  },
  'revisao-iniciar': (baralho) => {
    sessao = { baralho, virado: false, feitos: 0, vistos: new Map() };
    mudou();
  },
  'revisao-sair': () => {
    sessao = null;
    mudou();
  },
  virar: () => {
    sessao.virado = true;
    mudou();
  },
  nota: (n) => {
    const c = S.vencidos(S.espaco).filter((c) => !sessao.baralho || c.baralho === sessao.baralho).sort((a, b) => a.vence.localeCompare(b.vence) || (sessao.vistos.get(a.id) || 0) - (sessao.vistos.get(b.id) || 0))[0];
    if (!c) return;
    S.revisar(c, Number(n));
    sessao.vistos.set(c.id, ++sessao.feitos);
    sessao.virado = false;
    mudou();
  },
  'redacao-salvar': () => {
    if (!state.essay.trim()) return avisar('Escreva algo antes de salvar.');
    S.espaco.redacoes.push({ id: S.uid(), tema: temaAtual, texto: state.essay, data: S.dia(), comps: [0, 0, 0, 0, 0] });
    mudou('Versão salva');
  },
  'redacao-avaliar': (id) => {
    const r = S.espaco.redacoes.find((x) => x.id === id);
    ficha('Autoavaliação', COMPETENCIAS.map((c, i) => ({ nome: 'c' + i, rotulo: `${i + 1}. ${c}`, tipo: 'select', opcoes: [0, 40, 80, 120, 160, 200], valor: r.comps[i] })), (v) => {
      r.comps = COMPETENCIAS.map((_, i) => Number(v['c' + i]));
      mudou('Autoavaliação salva');
    });
  },
  'redacao-ver': (id) => {
    const r = S.espaco.redacoes.find((x) => x.id === id);
    const d = document.querySelector('#ficha');
    d.innerHTML = `<div class="between"><h2 id="ficha-titulo">${h(r.tema)}</h2><button type="button" class="save" data-do="fechar" aria-label="Fechar">${icon('x')}</button></div><p class="pre">${h(r.texto)}</p>`;
    d.showModal();
  },
  'redacao-excluir': (id) => {
    S.espaco.redacoes = S.espaco.redacoes.filter((r) => r.id !== id);
    mudou('Versão excluída');
  },
};
export const mudancas = {
  resposta: (id, el) => {
    if (prova && !prova.resultado) prova.escolhas[id] = Number(el.value);
  },
  'tema-redacao': (_, el) => {
    temaAtual = el.value;
    document.querySelector('.topic').textContent = temaAtual;
  },
};
export const envios = {
  simulado: () => {
    const brancas = prova.itens.filter((q) => prova.escolhas[q.id] === undefined).length;
    if (!brancas) return entregar();
    ficha(`${brancas} ${brancas === 1 ? 'questão está' : 'questões estão'} em branco`, [], () => entregar(), { enviar: 'Entregar assim mesmo' });
  },
};
export function tique() {
  if (!prova || prova.resultado) return;
  const resta = prova.fim - Date.now();
  if (resta <= 0) return entregar();
  const el = document.querySelector('[data-contagem]');
  if (el) el.textContent = minutos(resta);
}
