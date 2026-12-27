// Somente consulta local sobre o lote público. Sem dependências de Node ou API remota.
const sha='778e658e3b2da4d1b8f025ebd9b77a4a6467943b90c17f4a5dd5cd359d4c1df4';
const campos=['prova','edicao','anoAplicacao','fase','serie','dia','tipo','origem','idioma',
  'aplicacao','caderno','dificuldade','correcao','resolucao','classificacao'];
const tags=['disciplina','assunto','habilidade'];
const normal=v=>String(v).trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const exigir=ok=>{if(!ok) throw new TypeError('consulta_invalida');};

function parametros(consulta) {
  exigir(typeof consulta==='string');
  const raw=consulta.replace(/^\?/,'');
  if(('/v1/catalog?'+raw).length>2048) throw new RangeError('consulta_grande');
  const p=new URLSearchParams('?'+raw.split('#',1)[0]);
  exigir(p.size<=50);
  const fixos=[],etiquetas=[];
  let cursor=0,limite=100,palavras=[];
  for(const k of new Set(p.keys())) {
    const vs=p.getAll(k),[v]=vs;
    if(k==='q') {
      exigir(vs.length===1 && v.length<=200);
      palavras=normal(v).split(/\s+/).filter(Boolean);
    } else if(k==='cursor' || k==='limite') {
      exigir(vs.length===1 && /^\d{1,9}$/.test(v));
      if(k==='cursor') cursor=Number(v);
      else {limite=Number(v);exigir(limite>=1 && limite<=100);}
    } else {
      exigir((campos.includes(k)||tags.includes(k)) && vs.every(x=>x.trim() && x.length<=128));
      const opcoes=new Set(vs.map(normal));
      if(opcoes.has('')) throw new TypeError('temporariamente_indisponivel');
      (tags.includes(k)?etiquetas:fixos).push(o=>o[k]!=null && opcoes.has(normal(o[k])));
    }
  }
  return {cursor,limite,palavras,fixos,etiquetas};
}

function selecionar({lote,itens},consulta) {
  const {cursor,limite,palavras,fixos,etiquetas}=parametros(consulta);
  const pagina=[];
  let total=0;
  for(const grupo of itens) {
    const ocorrencias=grupo.ocorrencias.filter(r=>{
      if(!fixos.every(ok=>ok(r))) return false;
      const trilhas=r.trilhas.filter(t=>etiquetas.every(ok=>ok(t)));
      if(etiquetas.length && !trilhas.length) return false;
      if(!palavras.length) return true;
      const texto=normal([r.prova,r.edicao,r.origem,r.caderno,r.numero,r.idioma,
        ...trilhas.flatMap(t=>Object.values(t))].join(' '));
      return palavras.every(p=>texto.includes(p));
    });
    if(!ocorrencias.length) continue;
    if(total>=cursor && pagina.length<limite) pagina.push({id:grupo.id,ocorrencias});
    total++;
  }
  const fim=cursor+pagina.length;
  return {lote,total,proximo:fim<total?fim:null,itens:structuredClone(pagina),facetas:{}};
}

// A cópia pertence ao leitor durante a verificação e a decodificação.
export async function abrirConsulta(bytes) {
  if(!(bytes instanceof Uint8Array) || bytes.length!==2626928) throw new Error('lote_incompativel');
  const copia=new Uint8Array(bytes);
  const hash=await crypto.subtle.digest('SHA-256',copia);
  const hex=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  if(hex!==sha) throw new Error('lote_incompativel');
  const dados=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(copia));
  return Object.freeze({buscar:(consulta='')=>selecionar(dados,consulta)});
}

export async function carregarConsulta() {
  const url=new URL('./catalogo.json',import.meta.url);
  if(!globalThis.isSecureContext || url.origin!==globalThis.location?.origin ||
    !['https:','http:'].includes(url.protocol)) throw new Error('origem_invalida');
  const r=await fetch(url,{mode:'same-origin',credentials:'omit',redirect:'error',
    referrerPolicy:'no-referrer',cache:'no-store'});
  if(r.status!==200 || !/^application\/json(?:;|$)/i.test(r.headers.get('content-type')??''))
    throw new Error('lote_indisponivel');
  return abrirConsulta(new Uint8Array(await r.arrayBuffer()));
}
