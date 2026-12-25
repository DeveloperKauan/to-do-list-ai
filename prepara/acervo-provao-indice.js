// Índice fechado de referências documentais do Provão Paulista V1, 2023–2026.
// Não importa a base de pesquisa, chave, correção ou estado de estudo no navegador.
const schema = 'prepara.provao.referencias.v1';
const escopos = {
  2023: { processo: 'SEED2303', fonte: 'https://www.vunesp.com.br/SEED2303', cadernos: 12, total: 539 },
  2024: { processo: 'SEED2405', fonte: 'https://www.vunesp.com.br/SEED2405', cadernos: 12, total: 540 },
  2025: { processo: 'SEED2503', fonte: 'https://www.vunesp.com.br/SEED2503', cadernos: 12, total: 536 },
  2026: { processo: 'SEED2602', fonte: 'https://provaopaulistaseriado.vunesp.com.br/', cadernos: 11, total: 492 },
};
// Em 2023 os identificadores do stream são opacos: fixar só os 12 tokens de prova
// neste recorte permite rejeitar a troca entre cadernos válidos ou uma folha de respostas.
const tokens2023 = {
  '009': 'NTYxMjkwNw%3d%3d', '010': 'NTU0MTM4Mw%3d%3d',
  '011': 'NTY0NzAzOA%3d%3d', '012': 'NTY0NzA5OA%3d%3d',
  '013': 'NTU0MjY2OA%3d%3d', '014': 'NTU0Mjk3Mg%3d%3d',
  '015': 'NTY0Njk5OA%3d%3d', '016': 'NTY0NzAyOQ%3d%3d',
  '017': 'NTQxNjgwNQ%3d%3d', '018': 'NTQxNjg0Nw%3d%3d',
  '020': 'NTY0NjE4Mw%3d%3d', '021': 'NTY0Njk5MQ%3d%3d',
};
const codigos2023 = ['009','010','011','012','013','014','015','016','017','018','020','021'];
const exclusoes = {
  '2023:011': [48],
  '2025:251': [5,34],
  '2025:301': [42,47],
};
const exigir = b => { if (!b) throw new Error('Acervo Provão incompatível'); };
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const campos = (v, ks) => obj(v) && Object.keys(v).length === ks.length && ks.every(k => Object.hasOwn(v, k));
const texto = v => typeof v === 'string' && v.trim() === v && v.length > 0 && v.length < 280 && !/[\u0000-\u001f\u007f]/u.test(v);
const disciplinas = new Set(['Língua Portuguesa','Literatura','Língua Inglesa','Inglês','Biologia','Física','Química',
  'Matemática','Geografia','História','Filosofia','Sociologia']);
const inteiro = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;

function modeloCaderno(edicao, serie, dia, aplicacao) {
  const segunda = edicao === 2023 ? 'reaplicacao' : 'extra';
  exigir(inteiro(serie, 1, 3) && inteiro(dia, 1, 2) && ['principal', segunda].includes(aplicacao));
  const extra = aplicacao === segunda;
  // C201/000 de 2026 está em quarentena; não é alias de outro processo ou caderno.
  exigir(!(edicao === 2026 && serie === 2 && dia === 1 && !extra));
  const codigo = edicao === 2023
    ? codigos2023[(serie - 1) * 4 + (extra ? 2 : 0) + dia - 1]
    : String(serie * 100 + (dia === 2 ? 51 : 1) + (extra ? 10 : 0));
  const nomeAplicacao = edicao === 2023 ? (extra ? 'segunda' : 'primeira') : aplicacao;
  const id = 'provao-sp-' + edicao + '-' + escopos[edicao].processo.toLowerCase() +
    '-serie' + serie + '-' + nomeAplicacao + '-v1-d' + dia + '-c' + codigo;
  const omitidas = exclusoes[edicao + ':' + codigo] || [];
  const posicoes = Array.from({length: dia === 1 ? 48 : 42}, (_, i) => i + 1).filter(n => !omitidas.includes(n));
  return { id, codigo, posicoes };
}

function validarUrl(edicao, c) {
  exigir(typeof c.prova === 'string');
  let u;
  try { u = new URL(c.prova); } catch { exigir(false); }
  exigir(u.protocol === 'https:' && !u.username && !u.password && !u.port &&
    !u.search && !u.hash && u.href === c.prova);
  if (edicao === 2023) {
    exigir(u.origin === 'https://documento.vunesp.com.br' &&
      u.pathname === '/documento/stream/' + tokens2023[c.codigo]);
    return;
  }
  if (edicao === 2026) {
    exigir(u.origin === 'https://stcdndev.blob.core.windows.net');
    const padrao = new RegExp('^/lib/SEED2602/SEED2602_' + c.codigo + '_' + c.serie +
      'EM_CAD01_PROVA-[a-f0-9]{32}\\.pdf$');
    exigir(padrao.test(u.pathname));
    return;
  }
  // A pasta oficial de 2025 chama-se ProvasGabaritos; o NOME do arquivo
  // deve ser Prova da aplicação/código/série V1, nunca a folha de gabarito.
  let partes;
  try { partes = decodeURIComponent(u.pathname).split('/'); } catch { exigir(false); }
  const aplicacao = c.aplicacao === 'extra' ? 'Extra' : 'Principal';
  const grupo = c.serie + '[ºª] ano EM - Prova ' + aplicacao;
  const nomeProva = new RegExp('^' + grupo + '_' + c.codigo + '_[^/]+_1\\.pdf$', 'i');
  exigir(partes.length === 5 && partes[0] === '' && partes[1] === 'lib' &&
    partes[2] === escopos[edicao].processo && nomeProva.test(partes[4]) &&
    !/gabarito|folha.*resposta/i.test(partes[4]));
  if (edicao === 2024) {
    exigir(u.origin === 'https://vncdndev.azureedge.net' &&
      new RegExp('^' + grupo + '$', 'i').test(partes[3]));
  } else {
    exigir(u.origin === 'https://stcdndev.blob.core.windows.net' &&
      partes[3] === 'ProvasGabaritos' + (c.aplicacao === 'extra' ? 'Extra' : ''));
  }
}

function abrirEdicao(e, itens, ids, provas) {
  exigir(campos(e, ['edicao','fonte','cadernos']) && inteiro(e.edicao,2023,2026));
  const edicao = e.edicao, escopo = escopos[edicao];
  exigir(e.fonte === escopo.fonte && Array.isArray(e.cadernos) && e.cadernos.length === escopo.cadernos);
  const cadernos = new Set();
  const inicio = itens.length;
  for (const c of e.cadernos) {
    const camposCaderno = ['id','serie','dia','aplicacao','versao','codigo','prova','itens'];
    if (edicao !== 2026) camposCaderno.push('paginas_pdf');
    exigir(campos(c, camposCaderno) && c.versao === 1);
    const esperado = modeloCaderno(edicao, c.serie, c.dia, c.aplicacao);
    exigir(c.id === esperado.id && c.codigo === esperado.codigo && !cadernos.has(c.id));
    validarUrl(edicao, c);
    exigir(!provas.has(c.prova));
    provas.add(c.prova);
    cadernos.add(c.id);
    exigir(Array.isArray(c.itens) && c.itens.length === esperado.posicoes.length);
    if (edicao !== 2026) exigir(inteiro(c.paginas_pdf, 1, 1000));
    let paginaAnterior = 0;
    for (let i = 0; i < c.itens.length; i++) {
      const t = c.itens[i];
      exigir(Array.isArray(t) && t.length === (edicao === 2026 ? 6 : 4));
      const [numero, pagina, disciplina, idiomaDocumentado, assunto, habilidade] = t;
      exigir(numero === esperado.posicoes[i] &&
        inteiro(pagina, 1, edicao === 2026 ? 1000 : c.paginas_pdf) && pagina >= paginaAnterior &&
        disciplinas.has(disciplina) && (idiomaDocumentado === null || idiomaDocumentado === 'en') &&
        (edicao !== 2026 || (texto(assunto) && texto(habilidade))));
      // null significa ausência de documentação de idioma, não língua portuguesa.
      if (idiomaDocumentado === 'en') exigir(['Inglês','Língua Inglesa'].includes(disciplina));
      paginaAnterior = pagina;
      const id = c.id + '-q' + String(numero).padStart(2, '0');
      exigir(!ids.has(id));
      ids.add(id);
      itens.push({
        id, prova: 'Provão Paulista', edicao, serie: c.serie, aplicacao: c.aplicacao,
        dia: c.dia, versao: c.versao, codigo: c.codigo, cadernoId: c.id,
        caderno: 'V1 · Cód. ' + c.codigo, numero, pagina, disciplina, idiomaDocumentado,
        idioma: idiomaDocumentado === 'en' ? 'Inglês' : '',
        ...(edicao === 2026 ? { assunto, habilidade } : {}),
        url: c.prova + '#page=' + pagina, fonte: e.fonte,
        classificacao: 'sugerida', estado: 'consulta_documental',
      });
    }
  }
  exigir(itens.length - inicio === escopo.total);
}

// Única leitura do envelope público; nenhum registro pode habilitar treino ou pontuação.
export function abrirIndiceProvao(dados) {
  exigir(campos(dados, ['schema','edicoes']) && dados.schema === schema &&
    Array.isArray(dados.edicoes) && dados.edicoes.length === 4);
  const edicoes = new Set(), itens = [], ids = new Set(), provas = new Set();
  for (const e of dados.edicoes) {
    exigir(obj(e) && !edicoes.has(e.edicao));
    abrirEdicao(e, itens, ids, provas);
    edicoes.add(e.edicao);
  }
  exigir(itens.length === 2107 && provas.size === 47);
  itens.sort((a,b) => b.edicao - a.edicao || a.serie - b.serie ||
    Number(a.aplicacao !== 'principal') - Number(b.aplicacao !== 'principal') ||
    a.dia - b.dia || a.numero - b.numero);
  return { itens, edicoes: [...edicoes].sort((a,b) => a-b), totalCadernos: provas.size };
}
