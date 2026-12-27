// Registro das telas do espaço de estudo e a delegação dos seus eventos.
import * as S from './estudos.js';
import { ganchos } from './telas-base.js';
import { enviarFicha } from './kit.js';
import * as hoje from './v-hoje.js';
import * as organizar from './v-organizar.js';
import * as estudar from './v-estudar.js';
import * as praticar from './v-praticar.js';
import * as pessoal from './v-pessoal.js';

const modulos = [hoje, organizar, estudar, praticar, pessoal];
const juntar = (chave) => Object.assign({}, ...modulos.map((m) => m[chave] || {}));
export const telas = { painel: ['Hoje', hoje.hoje], ...juntar('telas') };
const acoes = juntar('acoes');
const mudancas = juntar('mudancas');
const envios = juntar('envios');
const buscas = juntar('buscas');
export const versoesRedacao = praticar.versoesRedacao;
export const temaRedacao = praticar.temaRedacao;

export function aplicarTema() {
  const escuro = matchMedia('(prefers-color-scheme: dark)').matches;
  const tema = S.dados.tema === 'auto' ? (escuro ? 'escuro' : 'claro') : S.dados.tema;
  const raiz = document.documentElement;
  raiz.dataset.tema = tema;
  raiz.dataset.cor = S.dados.cor;
  document.querySelector('meta[name="theme-color"]').content = { claro: '#f6f5f1', quente: '#f5eee2', escuro: '#111413' }[tema];
}

let anterior = null;
let relogioDesfazer = 0;
function oferecerDesfazer(antes) {
  anterior = antes;
  const el = document.querySelector('#desfazer');
  el.hidden = false;
  clearTimeout(relogioDesfazer);
  relogioDesfazer = setTimeout(() => (el.hidden = true), 8000);
}
function desfazer() {
  document.querySelector('#desfazer').hidden = true;
  if (!anterior) return;
  S.substituir(JSON.parse(anterior));
  anterior = null;
  ganchos.mudou('Exclusão desfeita');
}

export function iniciarTelas({ avisar, desenhar, rotaAtual }) {
  const lido = S.carregar();
  ganchos.avisar = avisar;
  ganchos.tema = aplicarTema;
  ganchos.redesenhar = (rota) => {
    if (rotaAtual() === rota) desenhar();
  };
  ganchos.mudou = (mensagem) => {
    const ok = S.guardar();
    desenhar();
    if (!ok) avisar('Não foi possível salvar neste navegador.');
    else if (mensagem) avisar(mensagem);
  };
  aplicarTema();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema);
  if (!lido) avisar('Seus dados salvos não puderam ser lidos. Eles não serão sobrescritos.');

  const ficha = document.querySelector('#ficha');
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-do]');
    if (!b) {
      if (ficha.open && ev.target.closest('#ficha a')) ficha.close();
      return;
    }
    const nome = b.dataset.do;
    if (nome === 'fechar') return ficha.close();
    if (nome === 'desfazer') return desfazer();
    if (!Object.hasOwn(acoes, nome)) return;
    const apaga = /excluir|descartar/.test(nome);
    const antes = apaga ? JSON.stringify(S.dados) : null;
    acoes[nome](b.dataset.arg ?? '', b);
    if (apaga && antes !== JSON.stringify(S.dados)) oferecerDesfazer(antes);
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target.closest('[data-muda]');
    if (el && Object.hasOwn(mudancas, el.dataset.muda)) mudancas[el.dataset.muda](el.dataset.arg ?? '', el);
  });
  document.addEventListener('input', (ev) => {
    const nome = ev.target.dataset?.busca;
    if (nome && Object.hasOwn(buscas, nome)) buscas[nome](ev.target.value);
  });
  document.addEventListener('submit', (ev) => {
    const form = ev.target;
    if (form.hasAttribute('data-ficha')) {
      ev.preventDefault();
      enviarFicha(form);
    } else if (Object.hasOwn(envios, form.dataset.form || '')) {
      ev.preventDefault();
      envios[form.dataset.form](Object.fromEntries(new FormData(form)));
    }
  });
  document.addEventListener('keydown', (ev) => {
    if (rotaAtual() !== 'revisoes' || ficha.open || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (/^[1-4]$/.test(ev.key)) document.querySelector(`[data-do="nota"][data-arg="${ev.key - 1}"]`)?.click();
  });
  // Outra aba alterou os dados: reler em vez de sobrescrever.
  window.addEventListener('storage', (ev) => {
    if (ev.key === S.CHAVE_ESTUDOS) {
      S.carregar();
      aplicarTema();
      if (!ficha.open) desenhar();
    }
  });
  let avisado = null;
  setInterval(() => {
    praticar.tique();
    const c = S.dados.cronometro;
    const { ms, rodando } = S.estadoCronometro(c);
    const pill = document.querySelector('#cronometro');
    pill.hidden = !c || rotaAtual() === 'tempo';
    if (c?.alvo && ms >= c.alvo * 60000 && avisado !== c) {
      avisado = c;
      avisar(`Bloco de ${c.alvo} min concluído. Salve a sessão quando terminar.`);
    }
    const emProva = praticar.provaAberta();
    const volta = document.querySelector('#prova-aberta');
    volta.hidden = !emProva || rotaAtual() === 'simulados';
    if (c) {
      const t = organizar.relogio(ms, c.alvo);
      pill.textContent = (rodando ? 'Focando · ' : 'Pausado · ') + t;
      const grande = document.querySelector('[data-relogio]');
      if (grande) grande.textContent = t;
    }
  }, 500);
}
