// Registro editorial local. Entradas são artefatos privados da operação editorial,
// nunca campos enviados pelo aluno. Não publica, não baixa fontes e não guarda dados.
import {createHash} from 'node:crypto';

const codigo = x => typeof x==='string' && /^[a-z0-9][a-z0-9._-]{0,95}$/.test(x);
const texto = (x,n) => typeof x==='string' && x.length>0 && x.length<=n &&
  x.trim()===x && !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x);
const positivo = x => Number.isSafeInteger(x) && x>0;
const hash = x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
const data = x=>typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
const camposEscopo=['prova','edicao','matriz','versaoMatriz','competencia'];
const papeis=['sondagem','transferencia','revisao'];
const hosts=new Set(['www.gov.br','download.inep.gov.br','www.fuvest.br','www.vunesp.com.br',
  'documento.vunesp.com.br','dados.educacao.sp.gov.br']);

function exigir(ok) {
  if (!ok) throw new TypeError('Artefato editorial inválido ou incompatível com o escopo.');
}
function campos(obj, esperados) {
  exigir(obj && Object.getPrototypeOf(obj)===Object.prototype &&
    Object.keys(obj).length===esperados.length && esperados.every(k=>Object.hasOwn(obj,k)));
}
function escopo(s) {
  campos(s,camposEscopo);
  exigir(codigo(s.prova) && codigo(s.matriz) && codigo(s.competencia) && positivo(s.versaoMatriz) &&
    Number.isSafeInteger(s.edicao) && s.edicao>=2009 && s.edicao<=2100);
  return JSON.stringify(camposEscopo.map(k=>s[k]));
}
const item = ({id,versao,ocorrencia})=>JSON.stringify([id,versao,ocorrencia]);
function oficial(x) {
  try {
    const u=new URL(x);
    return texto(x,500) && x.startsWith('https://') && u.href===x && u.protocol==='https:' && hosts.has(u.hostname) && u.pathname!=='/' &&
      !u.username && !u.password && !u.search && !u.hash && !u.port;
  } catch { return false; }
}
function fontes(lista) {
  exigir(Array.isArray(lista) && lista.length>=1 && lista.length<=8);
  const porId=new Map();
  for (const s of lista) {
    campos(s,['id','tipo','licenca','url','credito']);
    exigir(codigo(s.id) && !porId.has(s.id) && texto(s.credito,160));
    exigir((s.tipo==='autoral' && s.licenca==='licenca-propria' && s.url===null) ||
      (s.tipo==='externa' && oficial(s.url) && s.licenca==='somente-link'));
    porId.set(s.id,s);
  }
  return porId;
}
function canonical(x) {
  if (Array.isArray(x)) return x.map(canonical);
  if (x && typeof x==='object') return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
  return x;
}

export const selarArtefatoEditorial = x =>
  createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');

// O selo vincula direitos e revisão exatamente aos bytes sem diferenças de ordem JSON.
export function selarPacote(p) {
  campos(p,['semana','escopo','versao','titulo','segundos','fontes','leitura','itens']);
  exigir(codigo(p.semana) && positivo(p.versao) && texto(p.titulo,120) &&
    positivo(p.segundos) && p.segundos<=3600);
  escopo(p.escopo);
  const s = fontes(p.fontes);
  campos(p.leitura,['abertura','conceito']);
  for (const b of Object.values(p.leitura)) {
    campos(b,['fonte','texto']);
    exigir(s.get(b.fonte)?.tipo==='autoral' && texto(b.texto,1600));
  }
  campos(p.itens,papeis);
  const ids=new Set();
  for (const r of Object.values(p.itens)) {
    if (r===null) continue;
    campos(r,['id','versao','ocorrencia']);
    exigir(Object.values(r).every(codigo) && !ids.has(r.id));
    ids.add(r.id);
  }
  return selarArtefatoEditorial(p);
}

function tela(p,trilhaPratica) {
  return {
    semana:p.semana,escopo:structuredClone(p.escopo),versao:p.versao,titulo:p.titulo,
    segundos:p.segundos,leitura:Object.fromEntries(Object.entries(p.leitura).map(([k,b])=>[k,b.texto])),
    fontes:p.fontes.map(({tipo,licenca,url,credito})=>({tipo,licenca,url,credito})),
    pratica:trilhaPratica?'referencias_elegiveis':'sem_pratica_disponivel'
  };
}

export function validarLiberacao(l) {
  campos(l,['sha256','publicarEm','revisao','direitos']);
  exigir(hash(l.sha256) && data(l.publicarEm));
  for (const trilha of [l.revisao,l.direitos]) {
    campos(trilha,['registro','em']);
    exigir(codigo(trilha.registro) && data(trilha.em) && trilha.em<=l.publicarEm);
  }
  exigir(l.revisao.registro!==l.direitos.registro);
}

const vazio=(estado)=>({estado,aula:null});

export function criarConteudo({competencias,pacotes,liberacoes,revogados=[],acervo=null,vinculos=[]}) {
  exigir([competencias,pacotes,liberacoes,revogados,vinculos].every(Array.isArray));
  const catalogoEscopos=new Set(competencias.map(escopo));
  exigir(catalogoEscopos.size===competencias.length);
  const conteudo=new Map(), liberado=new Map(), vetos=new Map(), porEscopo=new Map();
  for (const p of structuredClone(pacotes)) {
    const sha=selarPacote(p), k=escopo(p.escopo);
    exigir(catalogoEscopos.has(k));
    const id=JSON.stringify([k,p.semana]);
    if (!porEscopo.has(id)) porEscopo.set(id,new Map());
    const versoes=porEscopo.get(id);
    exigir(!versoes.has(p.versao));
    versoes.set(p.versao,{sha,p});
    conteudo.set(sha,p);
  }
  for (const l of structuredClone(liberacoes)) {
    validarLiberacao(l);
    exigir(conteudo.has(l.sha256) && !liberado.has(l.sha256));
    liberado.set(l.sha256,l);
  }
  for (const v of structuredClone(revogados)) {
    campos(v,['sha256','em']);
    exigir(hash(v.sha256) && data(v.em) && liberado.has(v.sha256) && !vetos.has(v.sha256) &&
      v.em>=liberado.get(v.sha256).publicarEm);
    vetos.set(v.sha256,v.em);
  }
  // Somente o lote entregue pelo servidor pode declarar uma prática de qualidade apta.
  const aptos=new Map();
  if (acervo!==null) {
    exigir(typeof acervo.itensDaSessao==='function');
    for (const g of acervo.itensDaSessao()) for (const o of g.ocorrencias) {
      if (g.id===o.id && o.tipo==='objetiva' && o.classificacao==='revisada' &&
          o.correcao==='oficial' && o.resolucao==='revisada') aptos.set(item(o),o);
    }
  }
  const relacoes=new Set();
  for (const v of vinculos) {
    campos(v,['escopo','ref']);
    const k=escopo(v.escopo);
    campos(v.ref,['id','versao','ocorrencia']);
    exigir(catalogoEscopos.has(k) && Object.values(v.ref).every(codigo));
    const registro=aptos.get(item(v.ref));
    if (registro && registro.edicao===v.escopo.edicao &&
        registro.prova?.toLowerCase()===v.escopo.prova)
      relacoes.add(JSON.stringify([k,item(v.ref)]));
  }

  function versaoVigente(selecao,hoje) {
    campos(selecao,['semana','escopo']);
    exigir(codigo(selecao.semana) && data(hoje));
    const e=escopo(selecao.escopo);
    if (!catalogoEscopos.has(e)) return null;
    const id=JSON.stringify([e,selecao.semana]);
    const versoes=[...(porEscopo.get(id)?.values() ?? [])]
      .filter(({sha})=>liberado.has(sha) && liberado.get(sha).publicarEm<=hoje)
      .sort((a,b)=>b.p.versao-a.p.versao);
    const vigente=versoes[0];
    // Bloqueio do último release não ressuscita uma versão antiga.
    if (!vigente || (vetos.get(vigente.sha) ?? '9999-12-31')<=hoje) return null;
    const pratica=Object.values(vigente.p.itens).every(r=>r && relacoes.has(JSON.stringify([e,item(r)])));
    return {pratica,...vigente};
  }

  return Object.freeze({
    consultar(selecao,hoje) {
      const v=versaoVigente(selecao,hoje);
      return v ? {estado:'disponivel',aula:tela(v.p,v.pratica)} : vazio('sem_conteudo');
    },
    // Só para o motor. A revisão e as respostas nunca vão no DTO de leitura.
    obterReferencia(selecao,{hoje,versao,etapa,exposicoes}) {
      exigir(positivo(versao) && papeis.includes(etapa) && Array.isArray(exposicoes) && exposicoes.every(codigo));
      const v=versaoVigente(selecao,hoje);
      if (!v) return {estado:'sem_conteudo',ref:null};
      if (v.p.versao!==versao) return {estado:'versao_atualizada',ref:null};
      if (!v.pratica || exposicoes.includes(v.p.itens[etapa].id)) return {estado:'sem_pratica_disponivel',ref:null};
      return {estado:'elegivel',ref:{...v.p.itens[etapa]}};
    }
  });
}
