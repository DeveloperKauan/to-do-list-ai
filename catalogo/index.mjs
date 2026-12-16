// Servidor apenas. A unidade de entrada é uma ocorrência; a de saída, uma questão.
const comuns = ['prova','edicao','anoAplicacao','fase','serie','dia','tipo','origem',
  'idioma','aplicacao','caderno','dificuldade','correcao','resolucao','classificacao'];
const ensino = ['disciplina','assunto','habilidade'];
const campos = [...comuns, ...ensino];
const fontes = new Set(['www.gov.br','download.inep.gov.br','www.fuvest.br','fuvest.br',
  'acervo.fuvest.br','www.vunesp.com.br','provaopaulistaseriado.vunesp.com.br','stcdndev.blob.core.windows.net']);
const normal = v => String(v).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const valido = v => typeof v === 'string' && v.trim() !== '';
function exigir(ok) { if (!ok) throw new TypeError('Registro ou parâmetro inválido'); }
function link(url) {
  const u = new URL(url);
  exigir(u.protocol === 'https:' && fontes.has(u.hostname) && !u.username && !u.password && !u.port && !u.search);
  return u.href;
}
function publicar(r) {
  const {id,ocorrencia,versao,numero,correcao,resolucao,classificacao} = r;
  exigir([id,ocorrencia,versao,numero,r.prova,r.tipo,r.origem,r.caderno].every(valido));
  exigir(Number.isInteger(r.edicao) && Number.isInteger(r.anoAplicacao));
  exigir(['oficial','pendente','anulada'].includes(correcao));
  exigir(['pendente','revisada'].includes(resolucao));
  exigir(['pendente','sugerida','revisada'].includes(classificacao));
  if (correcao !== 'pendente') link(r.fonteCorrecao);
  if (correcao === 'oficial' && r.tipo === 'objetiva') exigir(/^[A-E]$/.test(r.gabarito) && valido(r.gabarito));
  if (resolucao === 'revisada') exigir(valido(r.solucao) && valido(r.revisor));
  if (classificacao === 'revisada') exigir(valido(r.revisorClassificacao));
  const meta = {id,ocorrencia,versao,numero,url:link(r.url)};
  for (const k of comuns) {
    exigir(r[k] == null || valido(r[k]) || Number.isSafeInteger(r[k]));
    meta[k] = r[k] ?? null;
  }
  const trilhas = r.trilhas.map(t => {
    exigir(ensino.every(k => valido(t[k])));
    return Object.fromEntries(ensino.map(k=>[k,t[k]]));
  });
  exigir((classificacao === 'pendente') === !trilhas.length);
  return {...meta,trilhas};
}
export function criarCatalogo(registros) {
  const indices = [], vistos = new Set(), escopos = new Map();
  const anuladas = new Set(registros.filter(r => r.correcao === "anulada" && valido(r.id)).map(r => r.id));
  for (const r of registros) {
    if (r.permissao !== 'metadados' || r.publicado !== true || anuladas.has(r.id)) continue;
    const item = publicar(r);
    exigir(!vistos.has(item.ocorrencia));
    vistos.add(item.ocorrencia);
    const escopo = JSON.stringify([item.tipo,item.idioma,item.versao]);
    exigir(!escopos.has(item.id) || escopos.get(item.id) === escopo);
    escopos.set(item.id,escopo);
    // Uma trilha e uma ocorrência por linha: nunca cruzar habilidades ou cadernos.
    for (const trilha of item.trilhas.length ? item.trilhas : [{}]) {
      const dados = {...item,...trilha};
      const valores = campos.filter(k => dados[k] != null).map(k=>[k,dados[k],normal(dados[k])]);
      indices.push({item,valores,texto:valores.map(x=>x[2]).join(' ')});
    }
  }
  indices.sort((a,b)=>b.item.anoAplicacao-a.item.anoAplicacao ||
    a.item.id.localeCompare(b.item.id,'pt-BR') || a.item.ocorrencia.localeCompare(b.item.ocorrencia,'pt-BR'));
  function buscar({termo='',filtros={},cursor=0,limite=20}={}) {
    exigir(typeof termo === 'string' && termo.length <= 200 && Number.isSafeInteger(cursor) && cursor >= 0);
    exigir(Number.isInteger(limite) && limite >= 1 && limite <= 100);
    const palavras = normal(termo).split(/\s+/);
    const ativos = Object.entries(filtros).map(([k,vs])=>{
      exigir(campos.includes(k) && Array.isArray(vs) && vs.every(v=>valido(v)||Number.isSafeInteger(v)));
      return [k,new Set(vs.map(normal))];
    }).filter(([,vs])=>vs.size);
    const grupos = new Map(), facetas = new Map(campos.map(k=>[k,new Map()]));
    for (const {item,valores,texto} of indices) {
      if (!palavras.every(p=>texto.includes(p))) continue;
      const falhas = ativos.filter(([k,vs])=>!valores.some(([campo,,v])=>campo===k && vs.has(v)));
      if (falhas.length > 1) continue;
      if (!falhas.length) {
        if (!grupos.has(item.id)) grupos.set(item.id,new Set());
        grupos.get(item.id).add(item);
      }
      // Cada faceta desconsidera apenas sua própria seleção.
      for (const [k,valor,chave] of valores) {
        if (falhas.length && falhas[0][0] !== k) continue;
        const opcoes = facetas.get(k);
        if (!opcoes.has(chave)) opcoes.set(chave,{valor,ids:new Set()});
        opcoes.get(chave).ids.add(item.id);
      }
    }
    const itens = [...grupos].slice(cursor,cursor+limite).map(([id,linhas])=>({id,ocorrencias:[...linhas]}));
    return {total:grupos.size,itens:structuredClone(itens),
      proximo:cursor+limite < grupos.size ? cursor+limite : null,
      facetas:Object.fromEntries([...facetas].map(([k,m])=>[k,[...m.values()].map(({valor,ids})=>({valor,total:ids.size}))]))};
  }
  return {buscar};
}
