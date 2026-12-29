// Espaço de estudo do aluno: dados digitados por ele, guardados só neste navegador.
// Separado de state.js (tentativas da demonstração) e de plano-semanal.js.
export const CHAVE_ESTUDOS = 'prepara:estudos:1';
export const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const MODOS = {
  vestibular: 'Vestibular',
  certificacao: 'Certificação',
  geral: 'Estudo geral',
};
export const TEMAS = { auto: 'Auto', claro: 'Claro', quente: 'Quente', escuro: 'Escuro' };
export const CORES = { mata: 'Mata', anil: 'Anil', uva: 'Uva', goiaba: 'Goiaba', barro: 'Barro', grafite: 'Grafite' };
export const CARDS = {
  estudo: 'Estudo de hoje',
  tarefas: 'Tarefas de hoje',
  tempo: 'Tempo de estudo',
  revisoes: 'Revisões',
  demo: 'Diagnóstico de exemplos',
  consistencia: 'Consistência',
  checklist: 'Checklist de conteúdos',
  prova: 'Próxima prova',
  formula: 'Fórmula do dia',
  acoes: 'Ações rápidas',
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Datas sempre no fuso do aluno, como AAAA-MM-DD.
export const dia = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const data = (s) => {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
};
export const somar = (s, n) => {
  const d = data(s);
  d.setDate(d.getDate() + n);
  return dia(d);
};
export const diaSemana = (s) => (data(s).getDay() + 6) % 7; // 0 = segunda
export const diasAte = (s, hoje = dia()) => Math.round((data(s) - data(hoje)) / 864e5);
export const semana = (hoje = dia()) => {
  const inicio = somar(hoje, -diaSemana(hoje));
  return DIAS.map((_, i) => somar(inicio, i));
};
export const duracao = (min) => {
  const m = Math.round(min);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0');
};

// ---------- Normalização (também protege a importação de um arquivo) ----------
const texto = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, min, max, padrao = min) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao;
const dataOk = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const horaOk = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
const idOk = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : uid());
const lista = (v, f, max = 2000) =>
  Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === 'object').map(f) : [];
export const urlSegura = (v) => (typeof v === 'string' && /^https?:\/\/\S+$/i.test(v) ? v.slice(0, 500) : '');

const materia = (m) => ({
  id: idOk(m.id),
  nome: texto(m.nome, 60) || 'Matéria',
  matiz: num(m.matiz, 0, 359, 160),
  peso: num(m.peso, 1, 3, 2),
  frentes: lista(m.frentes, (f) => ({
    nome: texto(f.nome, 60) || 'Geral',
    topicos: lista(f.topicos, (t) => ({ id: idOk(t.id), nome: texto(t.nome, 120), feito: t.feito === true }), 300),
  }), 30),
});

export function normalizarEspaco(e = {}) {
  return {
    id: idOk(e.id),
    nome: texto(e.nome, 40) || 'Meu espaço',
    modo: Object.hasOwn(MODOS, e.modo) ? e.modo : 'vestibular',
    provas: Array.isArray(e.provas) ? e.provas.filter((p) => typeof p === 'string').map((p) => p.slice(0, 40)).slice(0, 40) : [],
    materias: lista(e.materias, materia, 60),
    descanso: Array.isArray(e.descanso) ? [...new Set(e.descanso.filter((d) => Number.isInteger(d) && d >= 0 && d < 7))] : [6],
    metaMin: num(e.metaMin, 10, 960, 120),
    nomeProva: texto(e.nomeProva, 60),
    dataProva: dataOk(e.dataProva),
    tarefas: lista(e.tarefas, (t) => ({
      id: idOk(t.id),
      titulo: texto(t.titulo, 160),
      materia: texto(t.materia, 60),
      data: dataOk(t.data) || dia(),
      hora: horaOk(t.hora),
      feitaEm: dataOk(t.feitaEm),
    })),
    sessoes: lista(e.sessoes, (s) => ({ id: idOk(s.id), data: dataOk(s.data) || dia(), min: num(s.min, 1, 1440, 1), materia: texto(s.materia, 60) }), 5000),
    blocos: lista(e.blocos, (b) => ({ id: idOk(b.id), dia: num(b.dia, 0, 6, 0), materia: texto(b.materia, 60), inicio: horaOk(b.inicio), min: num(b.min, 10, 480, 50) }), 200),
    cartoes: lista(e.cartoes, (c) => ({
      id: idOk(c.id),
      baralho: texto(c.baralho, 60) || 'Geral',
      frente: texto(c.frente, 1000),
      verso: texto(c.verso, 2000),
      vence: dataOk(c.vence) || dia(),
      intervalo: num(c.intervalo, 0, 3650, 0),
      facilidade: num(c.facilidade, 1.3, 3, 2.5),
    }), 5000),
    erros: lista(e.erros, (x) => ({
      id: idOk(x.id),
      materia: texto(x.materia, 60),
      enunciado: texto(x.enunciado, 2000),
      motivo: texto(x.motivo, 60),
      correto: texto(x.correto, 2000),
      data: dataOk(x.data) || dia(),
      resolvido: x.resolvido === true,
    })),
    cursos: lista(e.cursos, (c) => ({ id: idOk(c.id), nome: texto(c.nome, 100), url: urlSegura(c.url), materia: texto(c.materia, 60), aulas: num(c.aulas, 1, 2000, 1), feitas: num(c.feitas, 0, 2000, 0) }), 300),
    leituras: lista(e.leituras, (l) => ({ id: idOk(l.id), titulo: texto(l.titulo, 120), autor: texto(l.autor, 120), paginas: num(l.paginas, 0, 10000, 0), pagina: num(l.pagina, 0, 10000, 0), lido: l.lido === true }), 300),
    simulados: lista(e.simulados, (s) => ({ id: idOk(s.id), nome: texto(s.nome, 100), data: dataOk(s.data) || dia(), acertos: num(s.acertos, 0, 1000, 0), total: num(s.total, 1, 1000, 1), min: num(s.min, 0, 1440, 0) }), 500),
    redacoes: lista(e.redacoes, (r) => ({
      id: idOk(r.id),
      tema: texto(r.tema, 300),
      texto: texto(r.texto, 6000),
      data: dataOk(r.data) || dia(),
      comps: [0, 1, 2, 3, 4].map((i) => num(r.comps?.[i], 0, 200, 0)),
    }), 200),
  };
}

export function normalizar(d = {}) {
  const espacos = lista(d.espacos, normalizarEspaco, 12);
  if (!espacos.length) espacos.push(normalizarEspaco({ id: 'inicial' }));
  const ordem = Array.isArray(d.cards) ? [...new Set(d.cards.filter((c) => Object.hasOwn(CARDS, c)))] : [];
  return {
    versao: 1,
    pronto: d.pronto === true,
    perfil: {
      nome: texto(d.perfil?.nome, 60),
      foto: /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]{1,200000}$/.test(d.perfil?.foto) ? d.perfil.foto : '',
    },
    tema: Object.hasOwn(TEMAS, d.tema) ? d.tema : 'auto',
    cor: Object.hasOwn(CORES, d.cor) ? d.cor : 'mata',
    coresDoTema: d.coresDoTema === true,
    cards: [...ordem, ...Object.keys(CARDS).filter((c) => !ordem.includes(c))],
    ocultos: Array.isArray(d.ocultos) ? d.ocultos.filter((c) => Object.hasOwn(CARDS, c)) : ['checklist', 'formula', 'acoes'],
    espacos,
    ativo: espacos.some((e) => e.id === d.ativo) ? d.ativo : espacos[0].id,
    cronometro:
      d.cronometro && typeof d.cronometro === 'object'
        ? {
            inicio: Number.isFinite(d.cronometro.inicio) ? d.cronometro.inicio : null,
            acumulado: num(d.cronometro.acumulado, 0, 864e5, 0),
            materia: texto(d.cronometro.materia, 60),
            alvo: num(d.cronometro.alvo, 0, 240, 0),
          }
        : null,
  };
}

export let dados = normalizar();
export let espaco = dados.espacos[0];
const reapontar = () => (espaco = dados.espacos.find((e) => e.id === dados.ativo) || dados.espacos[0]);
export function substituir(novo) {
  dados = normalizar(novo);
  return reapontar();
}
export function usarEspaco(id) {
  if (dados.espacos.some((e) => e.id === id)) dados.ativo = id;
  return reapontar();
}
// Devolve false quando o arquivo guardado não pôde ser lido; nesse caso não sobrescrever.
let protegido = false;
export function carregar(storage = globalThis.localStorage) {
  protegido = false;
  try {
    const bruto = storage.getItem(CHAVE_ESTUDOS);
    substituir(bruto ? JSON.parse(bruto) : {});
    return true;
  } catch {
    protegido = true;
    substituir({});
    return false;
  }
}
export function guardar(storage = globalThis.localStorage) {
  if (protegido) return false;
  try {
    storage.setItem(CHAVE_ESTUDOS, JSON.stringify(dados));
    return true;
  } catch {
    return false;
  }
}
export function apagar(storage = globalThis.localStorage) {
  try {
    storage.removeItem(CHAVE_ESTUDOS);
  } catch {}
  protegido = false;
  substituir({});
}

// ---------- Regras ----------
export function agrupar(lista, chave) {
  const g = Object.create(null);
  for (const x of lista) (g[chave(x)] ||= []).push(x);
  return Object.entries(g);
}
export const minutosNoDia = (e, s) => e.sessoes.reduce((n, x) => n + (x.data === s ? x.min : 0), 0);
export function atividade(e, s, extras = []) {
  const min = minutosNoDia(e, s);
  const feitas = e.tarefas.filter((t) => t.feitaEm === s).length;
  return min + feitas * 15 + extras.filter((x) => x === s).length * 5;
}
// Sequência: dias de descanso não somam nem quebram; hoje ainda pode estar em branco.
export function sequencia(e, hoje = dia(), extras = []) {
  if (e.descanso.length === 7) return 0;
  let n = 0;
  let s = hoje;
  for (let i = 0; i < 3660; i++, s = somar(s, -1)) {
    if (atividade(e, s, extras)) n++;
    else if (i > 0 && !e.descanso.includes(diaSemana(s))) break;
  }
  return n;
}
export const vencidos = (e, hoje = dia()) => e.cartoes.filter((c) => c.vence <= hoje);
// Repetição espaçada simples (variação do SM-2): 0 errei, 1 difícil, 2 bom, 3 fácil.
export function revisar(cartao, nota, hoje = dia()) {
  const i = cartao.intervalo;
  cartao.facilidade = Math.min(3, Math.max(1.3, cartao.facilidade + [-0.2, -0.15, 0, 0.15][nota]));
  cartao.intervalo =
    nota === 0 ? 0 : nota === 1 ? Math.max(1, Math.round(i * 1.2)) : i === 0 ? (nota === 3 ? 4 : 1) : i === 1 && nota === 2 ? 3
      : Math.round(i * cartao.facilidade * (nota === 3 ? 1.3 : 1));
  cartao.intervalo = Math.min(cartao.intervalo, 3650);
  cartao.vence = somar(hoje, cartao.intervalo);
  return cartao;
}
export function progressoMateria(m) {
  const t = m.frentes.flatMap((f) => f.topicos);
  return { feitos: t.filter((x) => x.feito).length, total: t.length };
}
// Distribui blocos pelas matérias na proporção do peso, só nos dias de estudo.
export function gerarCronograma(materias, minutosPorDia, bloco = 50) {
  const blocos = [];
  if (!materias.length) return blocos;
  const saldo = materias.map(() => 0);
  const soma = materias.reduce((n, m) => n + m.peso, 0);
  let anterior = -1;
  minutosPorDia.forEach((minutos, d) => {
    const qtd = minutos >= 20 ? Math.max(1, Math.floor(minutos / bloco)) : 0;
    const usados = new Set();
    for (let k = 0; k < qtd; k++) {
      materias.forEach((m, i) => (saldo[i] += m.peso / soma));
      // Repetir no mesmo dia ou em seguida custa um pouco, sem anular a prioridade.
      const valor = (i) => saldo[i] - (usados.has(i) ? 0.5 : 0) - (i === anterior ? 0.25 : 0);
      let escolhida = 0;
      materias.forEach((_, i) => {
        if (valor(i) > valor(escolhida)) escolhida = i;
      });
      saldo[escolhida] -= 1;
      usados.add(escolhida);
      anterior = escolhida;
      blocos.push({ id: uid(), dia: d, materia: materias[escolhida].nome, inicio: '', min: Math.min(bloco, minutos) });
    }
  });
  return blocos;
}
export function estadoCronometro(c, agora = Date.now()) {
  if (!c) return { ms: 0, rodando: false };
  return { ms: c.acumulado + (c.inicio ? Math.max(0, agora - c.inicio) : 0), rodando: !!c.inicio };
}
