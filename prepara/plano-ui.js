import { icon, kicker, link, retomarPraticas } from './ui.js';
import { OBJETIVOS_PLANO, DIAS_PLANO, validarPlanoSemanal, lerPlano, salvarPlano } from './plano-semanal.js';

const nomes = Object.freeze(['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo']);
const minutosValidos = n => Number.isSafeInteger(n) && n >= 0 && n <= 1440;
const tempo = m => {
  const h = Math.floor(m / 60), resto = m % 60;
  return h ? h + ' h' + (resto ? ' ' + resto + ' min' : '') : resto + ' min';
};
const total = plano => plano.semana.reduce((n, d) => n + d.minutos, 0);
const mesmaPreferencia = (a, b) => a && b && JSON.stringify(a) === JSON.stringify(b);
const obterStorage = () => { try { return window.localStorage; } catch { return null; } };

// A view só conhece a preferência local. Não importa nem escreve o estado de
// demonstração, tentativas, conta ou sessão. Ao sair desta rota, o rascunho acaba.
export function montarPlanejar(raiz, { objetivoLegado, rodadaEmCurso, rodadaConcluida, praticas = [] }) {
  // Projeção informativa da entrada, sem ler ou alterar o treino.
  const blocoPraticas = retomarPraticas(praticas, rodadaEmCurso);
  raiz.innerHTML = link('painel', 'Voltar ao painel', 'arrow-left', 'back plain') + `
    <div class="intro">${kicker('Meu ritmo', 'list-checks')}
      <h1>Planeje sua semana.</h1>
      <p>Escolha seu objetivo e quanto tempo gostaria de estudar em cada dia da semana. É uma preferência local, não um calendário nem um treino automático.</p>
    </div>
    <div class="layout">
      <form class="panel planner-form" id="plano-form" novalidate>
        <label for="plano-objetivo"><b>Meu objetivo</b></label>
        <select id="plano-objetivo" required>
          <option value="">Escolha um objetivo</option>
          ${OBJETIVOS_PLANO.map(o => '<option>' + o + '</option>').join('')}
        </select>
        <small id="plano-legado" hidden></small>
        <fieldset aria-describedby="plano-minutos-ajuda">
          <legend><b>Minutos por dia</b></legend>
          <p id="plano-minutos-ajuda" class="fine">Preencha os sete dias, de 0 a 1.440 minutos inteiros. Use 0 nos dias sem estudo. Vazio não vale zero. Se quiser, repita o valor de segunda só nos dias vazios e ajuste cada dia antes de salvar.</p>
          <div class="planner-dias">
            ${DIAS_PLANO.map((dia, i) => {
              const campo = '<label for="plano-' + dia + '">' + nomes[i] + ' (min)<input type="number" id="plano-' + dia + '" min="0" max="1440" step="1" inputmode="numeric" required></label>';
              return i === 0 ? '<div class="planner-primeiro-dia">' + campo + '<button class="btn plain small full" type="button" id="plano-repetir" aria-describedby="plano-minutos-ajuda" disabled>Repetir segunda nos dias vazios</button></div>' : campo;
            }).join('')}
          </div>
        </fieldset>
        <p class="planner-total"><b>Tempo planejado por semana</b><output id="plano-total" aria-live="off">Preencha os sete dias.</output></p>
        <p id="plano-status" class="planner-status" role="status"></p>
        <p id="plano-erro" class="planner-erro" role="alert" hidden></p>
        <div class="row">
          <button class="btn primary" type="submit" id="plano-salvar">Salvar plano ${icon('check')}</button>
          <button class="btn plain" type="button" id="plano-cancelar">Cancelar alterações</button>
        </div>
        <small>Só tentamos guardar o plano ao escolher Salvar. Sair descarta o rascunho desta página; depois de uma falha, releia para verificar o que ficou guardado. Cancelar ou reler substitui o rascunho quando a leitura funciona.</small>
      </form>
      <aside class="stack">
        <section class="panel">
          ${kicker('Minha preferência', 'clock')}
          <h3 id="plano-resumo-titulo">Plano guardado</h3>
          <p id="plano-resumo"></p>
          <small>Não mede tempo estudado, não calcula domínio nem sincroniza entre dispositivos. O plano é relido quando você entra ou escolhe reler.</small>
        </section>
        <section class="panel peach">
          ${kicker('Demonstração', 'target')}
          <h3>${rodadaEmCurso ? 'Sua rodada continua como estava.' : rodadaConcluida ? 'Você concluiu a rodada de exemplos.' : 'Pratique no seu ritmo.'}</h3>
          <p>A demonstração usa oito exemplos fixos. Alterar o plano não muda as questões, o ponto de retomada ou as respostas.</p>
          ${rodadaEmCurso ? '' : blocoPraticas}
          ${rodadaEmCurso ? link('diagnostico', 'Retomar demonstração', 'arrow-right', 'outline full') :
            rodadaConcluida ? link('exemplos', 'Escolher outro exemplo', 'arrow-right', 'outline full') :
              link('diagnostico', 'Experimentar rodada de exemplos', 'arrow-right', 'outline full')}
          ${rodadaEmCurso ? blocoPraticas : ''}
        </section>
      </aside>
    </div>`;
  const ver = id => raiz.querySelector('#' + id);
  const form = ver('plano-form'), objetivo = ver('plano-objetivo'), dias = DIAS_PLANO.map(d => ver('plano-' + d));
  const status = ver('plano-status'), erro = ver('plano-erro'), salvar = ver('plano-salvar'),
    cancelar = ver('plano-cancelar'), repetir = ver('plano-repetir'), soma = ver('plano-total'), resumo = ver('plano-resumo'),
    tituloResumo = ver('plano-resumo-titulo'), legado = ver('plano-legado');
  let confirmado = null, bloqueado = false, linhaBase, falha = null;
  if (OBJETIVOS_PLANO.includes(objetivoLegado)) {
    legado.textContent = 'Referência da demonstração: ' + objetivoLegado + '. Não é um plano salvo nem uma escolha automática.';
    legado.hidden = false;
  }

  const assinatura = () => JSON.stringify([objetivo.value, ...dias.map(no => no.value)]);
  const numero = no => no.value !== '' && minutosValidos(no.valueAsNumber) ? no.valueAsNumber : null;
  const numeros = () => dias.map(numero);
  // Um campo numérico com edição inválida pode ter value vazio e badInput.
  // Não sobrescrever essa edição, um zero escolhido ou qualquer dia já preenchido.
  const diasVazios = () => dias.slice(1).filter(no => no.value === '' && !no.validity.badInput);
  const candidato = () => {
    const ns = numeros();
    if (!OBJETIVOS_PLANO.includes(objetivo.value) || ns.some(n => n === null)) return null;
    return validarPlanoSemanal({ versao: 1, objetivo: objetivo.value,
      semana: DIAS_PLANO.map((dia, i) => ({ dia, minutos: ns[i] })) });
  };
  function aviso(no, texto) {
    if (no.textContent !== texto) no.textContent = texto;
  }
  function mostrarErro(tipo, mensagem) {
    falha = tipo;
    erro.hidden = !mensagem;
    aviso(erro, mensagem || '');
  }
  function limparInvalidos() {
    for (const no of [objetivo, ...dias]) no.removeAttribute('aria-invalid');
  }
  function renderEstado() {
    const ns = numeros(), atual = candidato();
    const pendente = !mesmaPreferencia(atual, confirmado) && assinatura() !== linhaBase;
    aviso(soma, ns.some(n => n === null) ? 'Preencha os sete dias.' : tempo(ns.reduce((n, x) => n + x, 0)));
    if (bloqueado) aviso(status, falha === 'mudanca' ? 'O plano guardado mudou desde a última leitura.' :
      'Não foi possível confirmar o plano guardado.');
    else if (falha === 'gravar') aviso(status, 'A última tentativa de salvar não foi confirmada.');
    else if (pendente) aviso(status, 'Alterações ainda não salvas.');
    else aviso(status, confirmado ? 'Plano salvo neste navegador.' : 'Nenhum plano salvo neste navegador.');
    aviso(tituloResumo, bloqueado ? (confirmado ? 'Última leitura confirmada' : 'Estado do plano') : 'Plano guardado');
    aviso(resumo, confirmado ? confirmado.objetivo + ' · ' + tempo(total(confirmado)) + ' por semana' +
      (bloqueado ? '. Não é confirmação do valor atual.' : '') :
      bloqueado ? (falha === 'mudanca' ? 'Na última leitura, não havia plano guardado.' :
        'Não sabemos se existe um plano guardado.') : 'Nenhum plano semanal salvo.');
    legado.hidden = !!confirmado || !OBJETIVOS_PLANO.includes(objetivoLegado);
    salvar.disabled = bloqueado;
    repetir.disabled = numero(dias[0]) === null || diasVazios().length === 0;
    aviso(cancelar, bloqueado ? 'Reler plano guardado' : 'Cancelar alterações');
  }
  function preencher(plano) {
    objetivo.value = plano ? plano.objetivo : '';
    dias.forEach((no, i) => { no.value = plano ? String(plano.semana[i].minutos) : ''; });
    linhaBase = assinatura();
    limparInvalidos();
  }
  function reler() {
    const leitura = lerPlano(obterStorage());
    if (leitura.estado === 'inconclusivo') {
      bloqueado = true;
      mostrarErro('leitura', 'Não consegui reler o plano.' +
        ' O rascunho continua nesta página; releia antes de tentar salvar.');
    } else {
      bloqueado = false;
      confirmado = leitura.plano;
      preencher(confirmado);
      mostrarErro(null, '');
    }
    renderEstado();
  }
  function atualizar() {
    if (falha === 'validacao') {
      if (OBJETIVOS_PLANO.includes(objetivo.value)) objetivo.removeAttribute('aria-invalid');
      for (const no of dias) if (numero(no) !== null) no.removeAttribute('aria-invalid');
      if (candidato()) mostrarErro(null, '');
    }
    renderEstado();
  }
  form.addEventListener('input', atualizar);
  form.addEventListener('change', atualizar);
  repetir.addEventListener('click', () => {
    const minutos = numero(dias[0]), vazios = diasVazios();
    if (minutos === null || !vazios.length) return;
    for (const dia of vazios) dia.value = String(minutos);
    atualizar(); // apenas o rascunho: nunca aciona salvarPlano.
    // O botão fica desabilitado; ofereça o primeiro dia preenchido para ajuste.
    vazios[0].focus({preventScroll:true});
  });
  cancelar.addEventListener('click', reler);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (bloqueado) return;
    const plano = candidato();
    if (!plano) {
      const invalidos = [ ...(!OBJETIVOS_PLANO.includes(objetivo.value) ? [objetivo] : []),
        ...dias.filter(no => numero(no) === null) ];
      limparInvalidos();
      for (const no of invalidos) no.setAttribute('aria-invalid', 'true');
      mostrarErro('validacao', 'Escolha um objetivo e informe os sete dias com minutos inteiros entre 0 e 1.440.');
      renderEstado();
      invalidos[0]?.focus();
      return;
    }
    if (mesmaPreferencia(plano, confirmado) && !falha) {
      // O no-op só pode confirmar o valor que acabou de ler. Outra aba pode
      // ter alterado/removido a preferência; não sobrescrever sem novo gesto.
      const atual = lerPlano(obterStorage());
      if (atual.estado === 'valido' && mesmaPreferencia(plano, atual.plano)) {
        confirmado = atual.plano;
        renderEstado();
        return;
      }
      bloqueado = true;
      if (atual.estado === 'inconclusivo') {
        mostrarErro('leitura', 'Não foi possível confirmar o plano nesta leitura. O rascunho continua nesta página; releia antes de salvar.');
      } else {
        confirmado = atual.plano;
        mostrarErro('mudanca', 'O plano guardado mudou desde a última leitura. Seus campos continuam como estavam. Releia antes de salvar.');
      }
      renderEstado();
      cancelar.focus({preventScroll:true});
      return;
    }
    const resultado = salvarPlano(obterStorage(), plano);
    if (resultado.estado === 'salvo') {
      confirmado = resultado.ultimoConfirmado;
      bloqueado = false;
      preencher(confirmado);
      mostrarErro(null, '');
    } else {
      if (resultado.leituraAnterior !== 'inconclusivo') confirmado = resultado.ultimoConfirmado;
      bloqueado = resultado.confirmacao === 'inconclusiva' || resultado.leituraAnterior === 'inconclusivo';
      mostrarErro('gravar', resultado.confirmacao === 'inconclusiva'
        ? 'Não foi possível confirmar se o plano foi guardado. O rascunho continua nesta página. Releia para verificar o que ficou salvo.'
        : bloqueado
          ? 'Não foi possível ler o plano anterior; nenhuma gravação foi tentada. Releia antes de salvar.'
          : 'Não foi possível salvar; nenhuma gravação foi tentada. O rascunho continua nesta página.');
    }
    renderEstado();
    if (bloqueado) cancelar.focus({preventScroll:true});
  });
  linhaBase = assinatura();
  reler();
  const heading = raiz.querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({preventScroll:true});
  window.scrollTo(0, 0);
}
