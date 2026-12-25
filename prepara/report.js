import { topics, questions } from './demo.js';
import { correct, state } from './state.js';
import { kicker, icon, link } from './ui.js';

// Cada linha é uma tentativa da rodada, mesmo que o aluno já tenha praticado novamente.
export function report() {
  const results = state.run.map((a) => {
    const q = questions[a.id];
    const lesson = topics[q.topic];
    const code = !correct(a) ? 'rever' : a.hint ? 'dica' : 'acerto';
    return { a, q, lesson, code };
  });
  const groups = [
    ['rever', 'Rever', 'rotate-ccw'],
    ['dica', 'Com dica', 'lightbulb'],
    ['acerto', 'Sem ajuda', 'circle-check'],
  ];
  return `<section class="panel report">
 ${kicker('Respostas da rodada', 'chart-no-axes-column')}
 <div class="segments" aria-hidden="true">${results.map(({ code }) => `<span class="${code}"></span>`).join('')}</div>
 <div class="legend">${groups.map(([code, label]) => `<div><b class="${code}">${results.filter((r) => r.code === code).length}</b>${label}</div>`).join('')}</div>
 <p class="fine">Uma questão de exemplo por disciplina. Este registro não muda quando você refaz os exemplos fora da rodada. Abra cada resposta para ver a correção.</p>
 ${results
   .map(({ a, q, lesson, code }) => {
     const [, label, symbol] = groups.find((g) => g[0] === code);
     return `<details><summary><span class="marker ${code}">${icon(symbol)}</span><span>${lesson.title}<small>${lesson.subject} · ${label}</small></span>${icon('chevron-right')}</summary>
  <div class="reviewBody">
  <p>${q.text}</p>
  <strong>Sua resposta · ${q.choices[a.choice].text}</strong>
  ${correct(a) ? '' : `<p>${q.choices[a.choice].reason}</p><strong>Correta · ${q.choices[q.correct].text}</strong>`}
  <p>${q.solution}</p>
  ${link('aula/' + lesson.id, 'Ver aula', 'book-open', 'outline small')}
  ${link('questao/' + q.id, 'Refazer', 'rotate-ccw', 'plain small')}
  </div></details>`;
   })
   .join('')}</section>`;
}
