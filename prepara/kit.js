import { safe, icon } from './ui.js';
import * as S from './estudos.js';

export const h = safe;
export const botao = (acao, texto, { i = '', estilo = 'soft', arg = '', rotulo = '' } = {}) =>
  `<button type="button" class="btn ${estilo}" data-do="${acao}" ${arg !== '' ? `data-arg="${h(arg)}"` : ''} ${rotulo ? `aria-label="${h(rotulo)}"` : ''}>${i ? icon(i) : ''}${texto}</button>`;
export const icone = (acao, i, rotulo, arg = '') =>
  `<button type="button" class="save" data-do="${acao}" data-arg="${h(arg)}" aria-label="${h(rotulo)}" title="${h(rotulo)}">${icon(i)}</button>`;
export const titulo = (t, desc = '', acoes = '') =>
  `<div class="topo"><div><h1>${t}</h1>${desc ? `<p>${desc}</p>` : ''}</div>${acoes ? `<div class="row">${acoes}</div>` : ''}</div>`;
export const vazio = (texto, acao = '') =>
  `<div class="empty"><img alt="" class="face" src="assets/miolo.svg"><p>${texto}</p>${acao}</div>`;
export const barra = (v, max, rotulo, matiz) =>
  `<div class="barra" role="progressbar" aria-label="${h(rotulo)}" aria-valuemin="0" aria-valuemax="${max || 1}" aria-valuenow="${Math.min(v, max || 1)}"><span style="width:${max ? Math.min(100, (v / max) * 100) : 0}%${matiz === undefined ? '' : `;background:${corMateria(matiz)}`}"></span></div>`;
export const corMateria = (matiz) =>
  S.dados.coresDoTema ? 'var(--acento)' : `hsl(${matiz} 58% var(--luz-materia))`;
export const matizDe = (nome) => S.espaco.materias.find((m) => m.nome === nome)?.matiz ?? 160;
export const chip = (nome) =>
  nome ? `<span class="chip"><i style="background:${corMateria(matizDe(nome))}"></i>${h(nome)}</span>` : '';
export const nomesMaterias = () => S.espaco.materias.map((m) => m.nome);
export const dataCurta = (s) => S.data(s).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });

// Um único formulário em diálogo para criar e editar qualquer registro.
// campos: { nome, rotulo, tipo, valor, opcoes, obrigatorio, min, max, passo }
let aoSalvar = null;
export function ficha(cabecalho, campos, salvar, { enviar = 'Salvar', extra = '' } = {}) {
  const d = document.querySelector('#ficha');
  aoSalvar = salvar;
  d.innerHTML = `<form method="dialog" data-ficha><div class="between"><h2 id="ficha-titulo">${h(cabecalho)}</h2><button type="button" class="save" data-do="fechar" aria-label="Fechar">${icon('x')}</button></div>
  <div class="campos">${campos.map(campo).join('')}</div>${extra}
  <div class="row fim">${botao('fechar', 'Cancelar', { estilo: 'plain' })}<button class="btn primary">${enviar}</button></div></form>`;
  d.showModal();
  d.querySelector('.campos :is(input, select, textarea)')?.focus();
}
function campo(c, i) {
  const id = 'c-' + c.nome + i;
  const req = c.obrigatorio ? 'required' : '';
  const v = c.valor ?? '';
  let entrada;
  if (c.tipo === 'select')
    entrada = `<select id="${id}" name="${c.nome}" ${req}>${c.opcoes.map((o) => {
      const [val, txt] = Array.isArray(o) ? o : [o, o];
      return `<option value="${h(val)}" ${String(val) === String(v) ? 'selected' : ''}>${h(txt)}</option>`;
    }).join('')}</select>`;
  else if (c.tipo === 'textarea')
    entrada = `<textarea id="${id}" name="${c.nome}" rows="${c.linhas || 4}" maxlength="${c.max || 2000}" ${req}>${h(v)}</textarea>`;
  else
    entrada = `<input id="${id}" name="${c.nome}" type="${c.tipo || 'text'}" value="${h(v)}" ${req}
      ${c.min !== undefined ? `min="${c.min}"` : ''} ${c.tipo === 'number' ? `max="${c.max ?? 10000}" step="${c.passo ?? 1}"` : `maxlength="${c.max || 200}"`}>`;
  return `<label for="${id}" class="campo"><span>${c.rotulo}</span>${entrada}</label>`;
}
export function enviarFicha(form) {
  const valores = Object.fromEntries(new FormData(form));
  for (const k of Object.keys(valores)) if (typeof valores[k] === 'string') valores[k] = valores[k].trim();
  const f = aoSalvar;
  aoSalvar = null;
  document.querySelector('#ficha').close();
  f?.(valores);
}
