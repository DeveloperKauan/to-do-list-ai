import { bank, topics } from './demo.js';
import { state, diagnostic, correct, escolhaValida, rascunhoObjeto } from './state.js';
import { action, link, icon, mascot, safe, kicker, tutorButton } from './ui.js';
import { bookmark, praticaEmAndamento } from './workspace.js';
export const letter = (i) => 'ABCD'[i];
export function practice({ q, exam, attempt, draft, historico = false }) {
  const l = topics[q.topic];
  const index = state.run.length - (attempt ? 1 : 0);
  const last = index === diagnostic.length - 1;
  const right = correct(attempt);
  const escolhido = rascunhoObjeto(draft) && escolhaValida(q, draft.choice) ? draft.choice : undefined;
  const picked = attempt ? attempt.choice : escolhido;
  const dicaAberta = rascunhoObjeto(draft) && draft.showHint === true;
  const rascunhoAtivo = historico && praticaEmAndamento(q);
  return `<div class="narrow">
 <div class="between"><a class="btn plain" href="#${historico ? 'progresso' : exam ? 'painel' : 'exemplos'}">${icon('arrow-left')}${historico ? 'Voltar ao histórico' : exam ? 'Pausar e sair' : 'Questões'}</a><span class="fine">${historico ? 'Histórico · Questão de exemplo' : exam ? 'Diagnóstico · ' + (index + 1) + ' de ' + diagnostic.length : 'Prática livre'} · Prévia</span></div>
 ${exam ? `<div class="track" role="progressbar" aria-valuenow="${state.run.length}" aria-valuemax="${diagnostic.length}" aria-label="Progresso do diagnóstico">${diagnostic.map((_, i) => `<span class="${i < state.run.length ? 'complete' : i === index ? 'now' : ''}"></span>`).join('')}</div>` : ''}
 <article class="panel question">
 <div class="between">${kicker(l.subject + ' · ' + l.title, l.icon)}${historico ? '' : bookmark(q)}</div>
 <h1>${q.text}</h1>
 ${historico ? `<p>Correção da resposta anterior: ${right ? 'acerto' : 'erro'}. Sua alternativa registrada foi ${letter(picked)}. Nenhuma nova tentativa é registrada aqui.</p><p>${attempt.hint === true ? 'Dica registrada nesta tentativa' : attempt.hint === false ? 'Nenhuma dica registrada' : 'Registro de dica indisponível'}.</p><div>` : '<form id="answer">'}
 <fieldset ${attempt ? 'disabled' : ''}><legend class="sr">${historico ? 'Alternativa registrada, somente leitura' : 'Escolha uma alternativa'}</legend>
 ${q.choices.map(({ text }, i) => `<label class="option ${attempt ? (i === q.correct ? 'good' : picked === i ? 'bad' : '') : ''}"><input type="radio" name="choice" value="${i}" ${picked === i ? 'checked' : ''}><span>${letter(i)}</span>${text}${attempt && (i === picked || i === q.correct) ? icon(i === q.correct ? 'circle-check' : 'x') : ''}</label>`).join('')}
 </fieldset>
 ${
   attempt
     ? `<section class="feedback" tabindex="-1">
 <div class="talk ${right ? '' : 'review'}">${mascot}<div><h3>${right ? 'Acertou!' : 'Vamos rever?'}</h3>
 ${right ? '' : `<p>${q.choices[picked].reason}</p>`}<b>${letter(q.correct)} · ${q.choices[q.correct].text}</b><p>${q.solution}</p></div></div>
 <details><summary>Entender as outras alternativas</summary>${q.choices.map((c, i) => (i === q.correct || i === picked ? '' : `<p><b>${letter(i)}.</b> ${c.reason}</p>`)).join('')}</details>
 <div class="row">${historico ? link('questao/' + q.id, rascunhoAtivo ? 'Retomar rascunho do exemplo' : 'Refazer exemplo') :
   (exam ? action('next', last ? 'Ver meu resultado' : 'Próxima questão', 'arrow-right', 'primary') : link('painel', 'Voltar ao painel', 'house')) + tutorButton() +
   (exam ? '' : link('exemplos', 'Mais exemplos', 'arrow-right', 'plain'))}</div></section>`
     : `
 <div class="row">${action('starthelp', 'Como começar', 'compass', 'outline small')}</div>
 <div class="talk" id="hint" role="status" ${dicaAberta ? '' : 'hidden'}>${mascot}<div>${q.hint}</div></div>
 <div class="between actions">${action('hint', dicaAberta ? 'Ocultar dica' : 'Pedir uma dica', 'lightbulb', 'plain')}<button class="btn primary" ${picked == null ? 'disabled' : ''}>Conferir ${icon('check')}</button></div>`
 }
 ${historico ? '</div>' : '</form>'}</article></div>`;
}

export function tutorContent({ q, l, attempt, writing, recommendation }) {
  // O assunto da recomendação já tem um exemplo autoral no catálogo.
  // Entrar por aqui é uma escolha de prática, não uma nova resposta.
  const exemplo = recommendation && l ? bank.find(item => item.topic === l.id) : null;
  const rotuloPratica = exemplo && (praticaEmAndamento(exemplo) ? 'Retomar exemplo' :
    attempt?.id === exemplo.id ? 'Refazer exemplo' : 'Resolver exemplo');
  const options = writing
    ? [
        [
          'Como começar?',
          'Escreva em uma frase o problema que você vê. Em outra, diga por que ele persiste. Juntas, elas já podem apresentar sua tese.',
        ],
        [
          'Fortalecer meu argumento',
          'Pense em alguém que discorda de você. Que evidência ajudaria a responder à primeira objeção dessa pessoa?',
        ],
        [
          'Revisar a conclusão',
          'Compare a última frase com a sua tese. Verifique se a conclusão responde ao problema inicial sem apresentar uma nova discussão.',
        ],
      ]
    : q && !attempt
      ? [
          ['Como começar?', q.start],
          ['Pedir dica', q.hint],
        ]
      : l
        ? [
            ...(attempt
              ? [
                  [
                    'Minha resposta',
                    q.choices[attempt.choice].reason + (correct(attempt) ? '' : ' ' + q.solution),
                  ],
                ]
              : []),
            [recommendation ? 'Relembrar o assunto' : 'Resumir a aula', l.body + ' ' + l.rule],
            ['Ver um exemplo', l.example],
            ['Onde posso errar?', l.trap],
          ]
        : [
            [
              'Por onde começar?',
              'Abra a rodada de oito questões de exemplo, com correção na hora. As sugestões consideram suas respostas e os exemplos ainda não respondidos. Elas não medem domínio.',
            ],
            [
              'Como tirar dúvidas?',
              'Abra uma questão de exemplo e toque em Miolo. Vou mostrar pistas relacionadas ao assunto.',
            ],
            [
              'Como retomar um erro?',
              'No painel, abra “Ver todos os exemplos”. Em Questões de exemplo, escolha o filtro “Para rever”. Depois de acertar, o exemplo sai dessa lista.',
            ],
          ];
  return {
    options,
    html: `<div class="between"><div class="row">${mascot}<div><h2 id="tutor-title">Miolo</h2><small>${writing ? 'Redação' : l ? safe(l.subject) + ' · ' + safe(l.title) : 'Guia do cursinho'}</small></div></div><button class="save" aria-label="Fechar" data-act="close">${icon('x')}</button></div>
 <div class="dialogBody"><div class="bubble">${recommendation ? 'Vamos olhar para ' + l.title + '? Escolha uma dúvida abaixo.' : writing ? 'Em que parte da redação você está?' : q && !attempt ? 'Vou te dar uma pista sem entregar a resposta.' : attempt ? 'Vamos entender o raciocínio desta questão?' : 'O que você quer entender agora?'}</div><div id="chat" role="log" aria-live="polite"></div>
 </div><div class="prompts">${options.map(([label], i) => action('prompt-' + i, label, '', 'outline small')).join('')}</div><small>Prévia do tutor de IA · Respostas de exemplo, sem envio de dados.</small>
 ${exemplo ? link('questao/' + exemplo.id, rotuloPratica + ' · ' + safe(l.title), 'arrow-right', 'primary full') : !q && !l && !writing ? link('diagnostico', 'Abrir rodada de exemplos', 'arrow-right', 'primary full') : ''}`,
  };
}
