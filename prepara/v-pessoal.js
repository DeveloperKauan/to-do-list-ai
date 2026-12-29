// Primeiro acesso, ajustes e espaços de estudo.
import * as S from './estudos.js';
import { h, botao, icone, titulo, vazio, barra, ficha, dataCurta } from './kit.js';
import { icon, link } from './ui.js';
import { PROVAS, MATERIAS } from './catalogo.js';
import { mudou, avisar, aplicarTema } from './telas-base.js';

export function materiasIniciais(modo, escolhidas) {
  return MATERIAS[modo].filter((m) => !escolhidas || escolhidas.has(m.nome)).map((m) => ({
    id: S.uid(), nome: m.nome, matiz: m.matiz, peso: m.peso,
    frentes: Object.entries(m.frentes).map(([nome, t]) => ({ nome, topicos: t.map((n) => ({ id: S.uid(), nome: n, feito: false })) })),
  }));
}

// ---------- Primeiro acesso ----------
let passo = 0;
let rascunho = null;
const PASSOS = ['Objetivo', 'Matérias', 'Rotina'];
function novoRascunho() {
  const e = S.espaco;
  const modo = e.modo;
  return {
    nome: S.dados.perfil.nome,
    modo,
    provas: new Set(e.provas),
    materias: new Set(e.materias.length ? e.materias.map((m) => m.nome) : MATERIAS[modo].map((m) => m.nome)),
    extras: e.materias.map((m) => m.nome).filter((n) => !MATERIAS[modo].some((m) => m.nome === n)),
    descanso: new Set(e.descanso),
    metaMin: e.metaMin,
    dataProva: e.dataProva,
  };
}
const escolha = (tipo, nome, valor, marcado, rotulo, muda) =>
  `<label class="pilula"><input type="${tipo}" name="${nome}" value="${h(valor)}" ${marcado ? 'checked' : ''} data-muda="${muda}" data-arg="${h(valor)}"><span>${rotulo}</span></label>`;
function comecar() {
  rascunho ||= novoRascunho();
  const r = rascunho;
  let corpo;
  if (passo === 0) {
    const grupos = PROVAS[r.modo];
    corpo = `<h1>Qual é o seu foco?</h1>
    <label class="campo"><span>Como podemos te chamar?</span><input data-busca="nome" value="${h(r.nome)}" maxlength="60" autocomplete="given-name"></label>
    <fieldset class="cartoes"><legend>Modo de estudo</legend>${[['vestibular', 'graduation-cap', 'ENEM, FUVEST, UNICAMP e outros'], ['certificacao', 'trophy', 'AWS, ANBIMA, CFA, OAB e outras'], ['geral', 'book-open', 'Idiomas, cursos e estudo livre']].map(([m, i, d]) =>
      `<label class="pilula cartao-modo"><input type="radio" name="modo" value="${m}" data-muda="ob-modo" data-arg="${m}" ${r.modo === m ? 'checked' : ''}><span>${icon(i)}<b>${S.MODOS[m]}</b><small>${d}</small></span></label>`).join('')}</fieldset>
    ${grupos ? `<fieldset><legend>Quais provas?</legend>${Object.entries(grupos).map(([g, l]) => `<div class="grupo"><small>${g}</small><div class="row">${l.map((p) => escolha('checkbox', 'prova', p, r.provas.has(p), p, 'ob-prova')).join('')}</div></div>`).join('')}</fieldset>` : ''}`;
  } else if (passo === 1) {
    const base = MATERIAS[r.modo];
    corpo = `<h1>Suas matérias</h1><p>Sugestões para ${S.MODOS[r.modo].toLowerCase()}. Tire o que não precisa e adicione o que falta. Os conteúdos de cada uma podem ser editados depois.</p>
    <div class="row">${[...base.map((m) => m.nome), ...r.extras].map((n) => escolha('checkbox', 'materia', n, r.materias.has(n), h(n), 'ob-materia')).join('')}</div>
    <form data-form="ob-extra" class="linha-add"><label class="sr" for="extra">Adicionar matéria</label><input id="extra" name="nome" maxlength="60" placeholder="Adicionar matéria" required><button class="btn soft small">Adicionar</button></form>`;
  } else {
    corpo = `<h1>Sua rotina</h1><p>Marque os dias em que você descansa. Eles não quebram sua sequência.</p>
    <div class="row">${S.DIAS.map((d, i) => escolha('checkbox', 'descanso', i, r.descanso.has(i), `${d}<small>${r.descanso.has(i) ? 'Descanso' : 'Estudo'}</small>`, 'ob-descanso')).join('')}</div>
    <label class="campo"><span>Meta por dia de estudo</span><select data-muda="ob-meta">${[30, 60, 90, 120, 180, 240, 300, 360, ...([30, 60, 90, 120, 180, 240, 300, 360].includes(r.metaMin) ? [] : [r.metaMin])].map((m) => `<option value="${m}" ${m === r.metaMin ? 'selected' : ''}>${S.duracao(m)}</option>`).join('')}</select></label>
    <label class="campo"><span>Data da próxima prova (opcional, confira no edital)</span><input type="date" data-busca="data" value="${r.dataProva}"></label>
    <p class="fine">Ao terminar, sua semana já sai montada. Tema e cores ficam em Perfil e ajustes.</p>`;
  }
  return `<div class="onboarding"><ol class="passos">${PASSOS.map((p, i) => `<li class="${i < passo ? 'feito' : i === passo ? 'atual' : ''}" ${i === passo ? 'aria-current="step"' : ''}>${p}</li>`).join('')}</ol>
  <section class="panel">${corpo}
  <div class="between fim rodape">${passo ? botao('ob-voltar', 'Voltar', { i: 'arrow-left', estilo: 'plain' }) : link('painel', 'Pular por agora', '', 'plain')}${botao('ob-avancar', passo === 2 ? 'Montar minha semana' : 'Continuar', { estilo: 'primary' })}</div></section></div>`;
}
function aparencia() {
  return `<fieldset><legend>Tema</legend><div class="row">${Object.entries(S.TEMAS).map(([k, t]) => escolha('radio', 'tema', k, S.dados.tema === k, t, 'tema')).join('')}</div></fieldset>
  <fieldset><legend>Cor principal</legend><div class="row">${Object.entries(S.CORES).map(([k, t]) => `<label class="bolinha" data-cor="${k}"><input type="radio" name="cor" value="${k}" data-muda="cor" data-arg="${k}" ${S.dados.cor === k ? 'checked' : ''}><span></span><b class="sr">${t}</b></label>`).join('')}</div></fieldset>
  <label class="check"><input type="checkbox" data-muda="cores-tema" ${S.dados.coresDoTema ? 'checked' : ''}>Pintar as matérias com a cor principal</label>`;
}
function concluirOnboarding() {
  const r = rascunho;
  const e = S.espaco;
  S.dados.perfil.nome = r.nome.trim();
  // Mantém o que o aluno já tinha e só acrescenta as matérias novas.
  const atuais = e.materias.filter((m) => r.materias.has(m.nome));
  const novas = materiasIniciais(r.modo, r.materias).filter((m) => !atuais.some((a) => a.nome === m.nome));
  const extras = r.extras.filter((n) => r.materias.has(n) && !atuais.some((a) => a.nome === n))
    .map((nome) => ({ id: S.uid(), nome, matiz: 215, peso: 2, frentes: [{ nome: 'Geral', topicos: [] }] }));
  Object.assign(e, { modo: r.modo, provas: [...r.provas], materias: [...atuais, ...novas, ...extras], descanso: [...r.descanso], metaMin: r.metaMin, dataProva: r.dataProva, nomeProva: e.nomeProva || [...r.provas][0] || '' });
  if (!e.blocos.length) e.blocos = S.gerarCronograma(e.materias, S.DIAS.map((_, i) => (e.descanso.includes(i) ? 0 : e.metaMin)));
  S.dados.pronto = true;
  rascunho = null;
  passo = 0;
  mudou('Seu espaço está pronto.');
  location.hash = 'painel';
}

// ---------- Ajustes ----------
function ajustes() {
  const p = S.dados.perfil;
  return `${titulo('Perfil e ajustes', 'Tudo fica salvo neste navegador. Não há conta nem sincronização.')}
  <div class="layout"><div class="stack">
  <section class="panel"><h2>Seu perfil</h2><div class="perfil">${p.foto ? `<img src="${p.foto}" alt="Sua foto">` : '<img src="assets/miolo.svg" alt="">'}<div><b>${h(p.nome || 'Sem nome')}</b><small>${S.MODOS[S.espaco.modo]}</small></div></div>
  <div class="row">${botao('nome', 'Mudar nome', { estilo: 'outline' })}<label class="btn outline arquivo">${icon('upload')}Escolher foto<input type="file" accept="image/png,image/jpeg,image/webp" data-muda="foto"></label>${p.foto ? botao('sem-foto', 'Remover foto', { estilo: 'plain' }) : ''}</div></section>
  <section class="panel"><h2>Aparência</h2>${aparencia()}</section>
  </div><aside class="stack">
  <section class="panel"><h2>Espaços de estudo</h2><p>Separe, por exemplo, o vestibular de um curso de idiomas.</p>${S.dados.espacos.map((e) => `<div class="par"><span><b>${h(e.nome)}</b><small>${S.MODOS[e.modo]}</small></span><span class="row">${e === S.espaco ? '<span class="tag acerto">Em uso</span>' : botao('usar-espaco', 'Usar', { estilo: 'plain', arg: e.id })}${icone('espaco-editar', 'pencil', 'Editar ' + e.nome, e.id)}</span></div>`).join('')}
  <div class="row">${botao('espaco-novo', 'Novo espaço', { i: 'plus', estilo: 'outline' })}${link('comecar', 'Refazer o passo a passo', '', 'plain')}</div></section>
  <section class="panel"><h2>Seus dados</h2><p>Baixe uma cópia para guardar ou levar a outro aparelho.</p><div class="row">${botao('exportar', 'Baixar cópia', { i: 'download', estilo: 'outline' })}<label class="btn plain arquivo">${icon('upload')}Restaurar cópia<input type="file" accept="application/json" data-muda="importar"></label></div>
  ${botao('apagar-tudo', 'Apagar meu espaço de estudo', { i: 'trash-2', estilo: 'plain' })}<p class="fine">Respostas da demonstração são apagadas em ${'<a href="#progresso">Progresso</a>'}.</p></section>
  </aside></div>`;
}
function editarEspaco(id) {
  const e = S.dados.espacos.find((x) => x.id === id);
  ficha(e ? 'Editar espaço' : 'Novo espaço', [
    { nome: 'nome', rotulo: 'Nome', valor: e?.nome, obrigatorio: true, max: 40 },
    { nome: 'modo', rotulo: 'Modo de estudo', tipo: 'select', opcoes: Object.entries(S.MODOS), valor: e?.modo },
  ], (v) => {
    if (e) Object.assign(e, v);
    else {
      if (S.dados.espacos.length >= 12) return avisar('Limite de 12 espaços.');
      const novo = S.normalizarEspaco({ ...v, id: S.uid(), materias: materiasIniciais(v.modo) });
      S.dados.espacos.push(novo);
      S.usarEspaco(novo.id);
    }
    mudou();
  }, { extra: e && S.dados.espacos.length > 1 ? botao('espaco-excluir', 'Excluir espaço e seus registros', { i: 'trash-2', estilo: 'plain', arg: e.id }) : '' });
}
function foto(arquivo) {
  const img = new Image();
  const url = URL.createObjectURL(arquivo);
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const lado = Math.min(img.width, img.height);
    c.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 160, 160);
    URL.revokeObjectURL(url);
    S.dados.perfil.foto = c.toDataURL('image/jpeg', 0.85);
    mudou('Foto atualizada');
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    avisar('Não foi possível ler essa imagem.');
  };
  img.src = url;
}

export const telas = {
  comecar: ['Monte seu espaço', comecar],
  ajustes: ['Perfil e ajustes', ajustes],
};
export const acoes = {
  'ob-voltar': () => {
    passo = Math.max(0, passo - 1);
    mudou();
    window.scrollTo(0, 0);
  },
  'ob-avancar': () => {
    if (passo === 2) return concluirOnboarding();
    if (passo === 1 && !rascunho.materias.size) return avisar('Escolha ao menos uma matéria.');
    passo++;
    mudou();
    window.scrollTo(0, 0);
  },
  nome: () =>
    ficha('Seu nome', [{ nome: 'nome', rotulo: 'Como podemos te chamar?', valor: S.dados.perfil.nome, max: 60 }], (v) => {
      S.dados.perfil.nome = v.nome;
      mudou();
    }),
  'sem-foto': () => {
    S.dados.perfil.foto = '';
    mudou();
  },
  'usar-espaco': (id) => {
    S.usarEspaco(id);
    mudou('Espaço trocado');
  },
  'espaco-novo': () => editarEspaco(),
  'espaco-editar': editarEspaco,
  'espaco-excluir': (id) => {
    if (S.dados.espacos.length < 2) return;
    S.dados.espacos = S.dados.espacos.filter((e) => e.id !== id);
    if (S.dados.ativo === id) S.usarEspaco(S.dados.espacos[0].id);
    else S.usarEspaco(S.dados.ativo);
    document.querySelector('#ficha').close();
    mudou('Espaço excluído');
  },
  exportar: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S.dados, null, 2)], { type: 'application/json' }));
    a.download = 'prepara-meu-estudo-' + S.dia() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  'apagar-tudo': () =>
    ficha('Apagar o espaço de estudo?', [], () => {
      S.apagar();
      rascunho = null;
      aplicarTema();
      mudou('Espaço apagado');
    }, { enviar: 'Apagar', extra: '<p>Tarefas, tempo, cartões, notas e demais registros deste navegador serão removidos.</p>' }),
};
export const mudancas = {
  'ob-modo': (m) => {
    Object.assign(rascunho, { modo: m, provas: new Set(), materias: new Set(MATERIAS[m].map((x) => x.nome)), extras: [] });
    mudou();
  },
  'ob-prova': (p, el) => (el.checked ? rascunho.provas.add(p) : rascunho.provas.delete(p)),
  'ob-materia': (m, el) => (el.checked ? rascunho.materias.add(m) : rascunho.materias.delete(m)),
  'ob-descanso': (d, el) => {
    el.checked ? rascunho.descanso.add(Number(d)) : rascunho.descanso.delete(Number(d));
    mudou();
  },
  'ob-meta': (_, el) => {
    rascunho.metaMin = Number(el.value);
  },
  tema: (t) => {
    S.dados.tema = t;
    aplicarTema();
    mudou();
  },
  cor: (c) => {
    S.dados.cor = c;
    aplicarTema();
    mudou();
  },
  'cores-tema': (_, el) => {
    S.dados.coresDoTema = el.checked;
    mudou();
  },
  foto: (_, el) => el.files[0] && foto(el.files[0]),
  importar: (_, el) => {
    const arquivo = el.files[0];
    if (!arquivo) return;
    if (arquivo.size > 5e6) return avisar('Arquivo grande demais.');
    arquivo.text().then((t) => {
      const lido = JSON.parse(t);
      if (lido?.versao !== 1 || !Array.isArray(lido.espacos)) throw new Error('formato');
      ficha('Substituir pelos dados do arquivo?', [], () => {
        S.substituir(lido);
        aplicarTema();
        mudou('Cópia restaurada');
      }, { enviar: 'Restaurar' });
    }).catch(() => avisar('Esse arquivo não é uma cópia válida do Prepara.'));
    el.value = '';
  },
};
export const buscas = {
  nome: (v) => {
    rascunho.nome = v;
  },
  data: (v) => {
    rascunho.dataProva = v;
  },
};
export const envios = {
  'ob-extra': (v) => {
    const nome = v.nome.trim();
    if (!nome) return;
    if (!MATERIAS[rascunho.modo].some((m) => m.nome === nome) && !rascunho.extras.includes(nome)) rascunho.extras.push(nome);
    rascunho.materias.add(nome);
    mudou();
  },
};
