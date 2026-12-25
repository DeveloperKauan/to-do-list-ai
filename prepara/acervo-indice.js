const host = 'https://download.inep.gov.br';
const catalogoInep = 'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos';
const texto = v => typeof v === 'string' && v.trim().length > 0 && v.length < 280;
const cmp = new Intl.Collator('pt-BR', { numeric: true });
const exigir = b => { if (!b) throw new Error('Acervo incompatível'); };

export const campos = { edicao: 'Edição do Enem', dia: 'Dia da prova', idioma: 'Idioma da questão', disciplina: 'Disciplina', assunto: 'Assunto', habilidade: 'Habilidade' };
export const normal = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

// Formato público e fechado. Não importar o carregador privado no navegador.
export function abrirIndice(cadernos) {
  exigir(Array.isArray(cadernos) && cadernos.length);
  const edicoes = new Set();
  const itens = [], lotes = new Set();
  for (const caderno of cadernos) {
    const { edicao, prova, itens: lista, anoAplicacao = edicao } = caderno;
    const original = new URL(prova);
    const pasta = edicao >= 2017 && edicao <= 2019 ?
      '/educacao_basica/enem/provas/' + edicao + '/' : '/enem/provas_e_gabaritos/';
    const d1 = original.href === host + pasta + edicao + '_PV_impresso_D1_CD1.pdf';
    const d2 = original.href === host + pasta + edicao + '_PV_impresso_D2_CD7.pdf';
    const dia = d1 ? 1 : 2;
    const lote = edicao + '-' + dia;
    const camposValidos = Object.keys(caderno).every(k => ['edicao','prova','itens','anoAplicacao'].includes(k));
    // Edição e aplicação divergem apenas na edição regular excepcional de 2020.
    exigir(camposValidos && Object.keys(caderno).length === (edicao === 2020 ? 4 : 3) &&
      Object.hasOwn(caderno, 'anoAplicacao') === (edicao === 2020) &&
      Number.isSafeInteger(anoAplicacao) && anoAplicacao === (edicao === 2020 ? 2021 : edicao) &&
      Number.isSafeInteger(edicao) &&
      edicao >= 2000 && edicao < 2100 && !lotes.has(lote) && original.origin === host &&
      (d1 || d2) && Array.isArray(lista) && lista.length > 0 && lista.length <= (d1 ? 95 : 90));
    edicoes.add(edicao);
    lotes.add(lote);
    let ultima = d1 ? 0 : 90;
    for (const t of lista) {
      exigir(Array.isArray(t) && t.length === (d1 ? 7 : 5));
      const [numero, pagina, disciplina, assunto, habilidade, cod = null, textoBasePagina = null] = t;
      const idioma = ({en:'Inglês',es:'Espanhol'})[cod] ?? '';
      const ordem = d1 && cod !== 'en' ? numero + 5 : numero;
      exigir(Number.isInteger(numero) && numero >= (d1 ? 1 : 91) && numero <= (d1 ? 90 : 180) &&
        ordem > ultima && Number.isInteger(pagina) && pagina >= 2 && pagina <= 31 &&
        [disciplina, assunto, habilidade].every(texto) &&
        (d1 && numero <= 5 ? (cod === 'en' || cod === 'es') && idioma === disciplina : cod === null) &&
        (textoBasePagina === null || (d1 && Number.isInteger(textoBasePagina) &&
          textoBasePagina >= 2 && textoBasePagina < pagina)));
      ultima = ordem;
      const valores = { edicao: String(edicao), dia: dia+'º dia', idioma, disciplina, assunto, habilidade };
      itens.push({
        id: edicao + '-' + numero + (idioma ? '-'+cod : ''), edicao, anoAplicacao, numero, pagina, dia, idioma,
        caderno: d1 ? 'Azul 1' : 'Azul 7', disciplina, assunto, habilidade,
        url: original.href + '#page=' + pagina, textoBasePagina,
        fonte: catalogoInep + '/' + edicao,
        termos: normal([edicao, numero, valores.dia, idioma, disciplina, assunto, habilidade, 'ENEM'].join(' ')),
        campos: Object.fromEntries(Object.entries(valores).map(([k,v]) => [k, [normal(v), v]])),
      });
    }
  }
  itens.sort((a,b) => b.edicao - a.edicao || a.numero - b.numero);
  return { itens, edicoes: [...edicoes].sort((a,b) => b-a) };
}

// AND entre campos; OR ao marcar vários anos. Uma faceta ignora apenas a própria seleção.
export function buscar(indice, consulta, cursor = 0, camposConsulta = campos) {
  const palavras = normal(consulta.get('q') || '').split(/\s+/).filter(Boolean);
  const ativos = Object.keys(camposConsulta).map(k => [k, consulta.getAll(k).map(normal)]).filter(([,v]) => v.length);
  const encontrados = [];
  const facetas = Object.fromEntries(Object.keys(camposConsulta).map(k => [k, new Map()]));
  for (const item of indice.itens) {
    if (!palavras.every(p => item.termos.includes(p))) continue;
    const falhas = ativos.filter(([k, vs]) => !vs.includes(item.campos[k][0]));
    if (falhas.length > 1) continue;
    if (!falhas.length) encontrados.push(item);
    for (const [k,map] of Object.entries(facetas)) {
      if (falhas.length && falhas[0][0] !== k) continue;
      const [norm, valor] = item.campos[k];
      if (!valor) continue;
      if (!map.has(norm)) map.set(norm, { valor, total: 0 });
      map.get(norm).total++;
    }
  }
  const total = encontrados.length, limite = 12;
  return {
    itens: encontrados.slice(cursor, cursor + limite), total,
    proximo: cursor + limite < total ? cursor + limite : null,
    facetas: Object.fromEntries(Object.entries(facetas).map(([k, m]) =>
      [k,[...m.values()].sort((a,b) => k === 'edicao' ? b.valor-a.valor : cmp.compare(a.valor,b.valor))])),
  };
}
