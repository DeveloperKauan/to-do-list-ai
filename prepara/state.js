import { bank, topics, subjects, questions, lessons } from './demo.js';
export const diagnostic = subjects.map((subject) => bank.find((q) => topics[q.topic].subject === subject));
export const fresh = () => ({
  answers: [],
  run: [],
  pending: null,
  drafts: {},
  bookmarks: [],
  notes: {},
  read: [],
  essay: '',
  goal: 'Vestibulares',
  checks: [],
});
const key = 'prepara:preview:1';
// Pin do conteúdo autoral efetivamente usado nesta demonstração (blob Git).
// Atualizá-lo se demo.js mudar; eventos sem o pin atual não ganham correção histórica.
export const REVISAO_DEMO = '270eeb5abbdc553359a6ff9236cb6c050ea14c9b';
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export const state = fresh();
export let persistent = false;
// Valor escolhido, não a mera presença de choice, é o que habilita a conferência.
export const escolhaValida = (q, escolha) => Array.isArray(q?.choices) &&
  Number.isInteger(escolha) && escolha >= 0 && escolha < q.choices.length;
export const rascunhoObjeto = d => d !== null && typeof d === 'object' && !Array.isArray(d);
function valid(snapshot) {
  const attempt = (a) =>
    a &&
    Object.hasOwn(questions, a.id) &&
    escolhaValida(questions[a.id], a.choice) &&
    Number.isFinite(a.time);
  return (
    snapshot &&
    Array.isArray(snapshot.answers) &&
    snapshot.answers.every(attempt) &&
    Array.isArray(snapshot.run) &&
    snapshot.run.every((a, i) => attempt(a) && diagnostic[i]?.id === a.id) &&
    (!snapshot.pending || (attempt(snapshot.pending) && snapshot.pending.id === snapshot.run.at(-1)?.id)) &&
    typeof snapshot.essay === 'string' &&
    Array.isArray(snapshot.read) &&
    Array.isArray(snapshot.checks) &&
    Array.isArray(snapshot.bookmarks) &&
    snapshot.notes &&
    Object.entries(snapshot.notes).every(([id, n]) => Object.hasOwn(topics, id) && typeof n === 'string') &&
    snapshot.drafts &&
    typeof snapshot.drafts === 'object'
  );
}
export function load() {
  try {
    const saved = localStorage.getItem(key);
    persistent = !!saved;
    const snapshot = JSON.parse(saved || sessionStorage.getItem(key) || 'null');
    if (valid(snapshot)) {
      for (const k of Object.keys(fresh())) state[k] = snapshot[k];
    }
  } catch {}
}
export function save(remember = persistent) {
  try {
    const target = remember ? localStorage : sessionStorage;
    target.setItem(key, JSON.stringify(state));
    if (remember !== persistent) (remember ? sessionStorage : localStorage).removeItem(key);
    persistent = remember;
    return true;
  } catch {
    return false;
  }
}
export const correct = (a) => !!a && a.choice === questions[a.id].correct;
// A identidade nasce com o gesto de responder. Não migrar snapshots antigos
// durante leitura nem bloquear uma resposta se randomUUID não estiver disponível.
function novoHistoricoId() {
  try {
    const id = globalThis.crypto?.randomUUID();
    if (uuid(id) && !state.answers.some(a => a.historicoId === id)) return id;
  } catch {}
  return null;
}
export function tentativaHistorica(id) {
  if (!uuid(id)) return null;
  const encontradas = state.answers.filter(a => a.historicoId === id);
  if (encontradas.length !== 1) return null;
  const a = encontradas[0], q = questions[a.id];
  return a.demoRevisao === REVISAO_DEMO && Object.hasOwn(questions, a.id) &&
    escolhaValida(q, a.choice) &&
    Number.isFinite(a.time) ? a : null;
}
export function record(q, choice, hint, exam) {
  const answer = { id: q.id, choice, hint, time: Date.now() };
  const historicoId = novoHistoricoId();
  if (historicoId) Object.assign(answer, { historicoId, demoRevisao: REVISAO_DEMO });
  state.answers.push(answer);
  if (exam) state.run.push(answer);
  return answer;
}
// Estados visuais do protótipo. Substituir pelas recomendações do serviço.
export function overview() {
  return lessons
    .map((l) => {
      const sample = bank.find((q) => q.topic === l.id);
      const last = state.answers.findLast((a) => a.id === sample.id);
      const stage = !last ? 'novo' : !correct(last) ? 'rever' : last.hint ? 'dica' : 'acerto';
      const [label, reason] = {
        novo: ['Explorar', 'Você ainda não testou este assunto.'],
        rever: ['Rever', last ? sample.choices[last.choice].reason : ''],
        dica: ['Sem dica', 'Você acertou com ajuda. Tente de novo sem consultar a dica.'],
        acerto: ['Acertou', 'Você acertou o exemplo. Vale testar essa ideia em outra situação.'],
      }[stage];
      return { ...l, sample, last, stage, label, reason };
    })
    .sort(
      (a, b) =>
        ['rever', 'dica', 'novo', 'acerto'].indexOf(a.stage) -
        ['rever', 'dica', 'novo', 'acerto'].indexOf(b.stage),
    );
}
