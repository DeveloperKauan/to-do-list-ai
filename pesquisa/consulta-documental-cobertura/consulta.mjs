// Leitor separado do catálogo de ocorrências. Nenhuma autorização de treino.
const pin='010f312b5f06b761acced614966bef47bb97e1397e5c4a7aeb8d4d441c5cae3d';
const tamanho=4086;
const schema='prepara.cobertura.documental.unicamp.f2/3',versao='unicamp-f2-d2-meta-v3';
const escopo='recorte_regular_f2_d2', estado='cobertura_parcial_sem_exercicios_liberados';
const campos=['nominais','qa_pedagogica_escopo','visual_hold','factual_qa_hold','reservas',
  'alineas','alineas_qa_escopo','alineas_visual_hold','alineas_factual_qa_hold',
  'referencias_documentais','nominais_sem_referencia_documental'];
const gates=['liberadas','treino_ativo','pontuaveis','publicadas'];
const ids=['prova','edicao','anoAplicacao','fase','dia','caderno','modalidade'];
const filtros=new Set(ids.filter(k=>k!=='modalidade'));
const inteiro=v=>Number.isSafeInteger(v)&&v>=0;
const shape=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const exigir=ok=>{if(!ok)throw new TypeError('cobertura_incompativel');};
const soma=coortes=>({coortes:coortes.length,...Object.fromEntries(campos.map(k=>[k,coortes.reduce((s,c)=>s+c[k],0)]))});

function validar(d) {
  exigir(shape(d,['schema','versao','escopo','estado','gates','totais','coortes'])&&
    d.schema===schema&&d.versao===versao&&d.escopo===escopo&&d.estado===estado&&
    shape(d.gates,gates)&&gates.every(k=>d.gates[k]===0)&&
    Array.isArray(d.coortes)&&d.coortes.length===10);
  const vistos=new Set();
  for(const c of d.coortes){
    exigir(shape(c,[...ids,...campos])&&c.prova==='Unicamp'&&c.modalidade==='regular'&&
      Number.isSafeInteger(c.edicao)&&c.edicao>=2018&&c.edicao<=2027&&
      Number.isSafeInteger(c.anoAplicacao)&&[c.edicao,c.edicao-1].includes(c.anoAplicacao)&&
      c.fase===2&&c.dia===2&&c.caderno===(c.edicao<=2019?'COMUM':c.edicao===2026?'CBS':'CET')&&
      campos.every(k=>inteiro(c[k]))&&c.nominais>0);
    exigir(!vistos.has(c.edicao));vistos.add(c.edicao);
    exigir(c.nominais===c.qa_pedagogica_escopo+c.visual_hold+c.factual_qa_hold+c.reservas&&
      c.alineas===c.alineas_qa_escopo+c.alineas_visual_hold+c.alineas_factual_qa_hold&&
      c.alineas_qa_escopo===2*c.qa_pedagogica_escopo&&c.alineas_visual_hold===2*c.visual_hold&&
      c.alineas_factual_qa_hold===2*c.factual_qa_hold&&
      c.referencias_documentais===(c.edicao>=2025?c.nominais:0)&&
      c.nominais_sem_referencia_documental===c.nominais-c.referencias_documentais);
  }
  const resumo=soma(d.coortes);
  exigir(shape(d.totais,['coortes',...campos])&&Object.keys(resumo).every(k=>resumo[k]===d.totais[k]));
  const esperado=[10,198,25,4,36,133,130,50,8,72,56,142];
  exigir(['coortes',...campos].every((k,i)=>resumo[k]===esperado[i]));
}

const normal=v=>String(v).trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const exigirQuery=ok=>{if(!ok)throw new TypeError('consulta_cobertura_invalida');};
function parametros(q) {
  exigirQuery(typeof q==='string');
  const raw=q.replace(/^\?/,'');
  exigirQuery(raw.length<=2048&&!raw.includes('#'));
  const p=new URLSearchParams(raw);
  exigirQuery(p.size<=50);
  const cond=[];
  let cursor=0,limite=100;
  for(const k of new Set(p.keys())){
    const vs=p.getAll(k),[v]=vs;
    if(k==='cursor'||k==='limite'){
      exigirQuery(vs.length===1&&/^\d{1,9}$/.test(v));
      if(k==='cursor')cursor=Number(v);
      else {limite=Number(v);exigirQuery(limite>=1&&limite<=100);}
      continue;
    }
    exigirQuery(filtros.has(k)&&vs.every(x=>x.length<=128&&normal(x)));
    if(['edicao','anoAplicacao','fase','dia'].includes(k))
      exigirQuery(vs.every(x=>/^[1-9]\d{0,8}$/.test(x)));
    const valores=new Set(vs.map(normal));
    cond.push(c=>valores.has(normal(c[k])));
  }
  return {cond,cursor,limite};
}

function selecionar(d,q) {
  const {cond,cursor,limite}=parametros(q);
  const encontrado=d.coortes.filter(c=>cond.every(ok=>ok(c)));
  const coortes=encontrado.slice(cursor,cursor+limite);
  const fim=cursor+coortes.length;
  return structuredClone({versao,escopo,estado,
    situacao:encontrado.length?'cobertura_no_recorte':'nao_coberto_neste_balanco',
    totais:soma(encontrado),coortes,proximo:fim<encontrado.length?fim:null,gates:d.gates});
}

export async function abrirCobertura(bytes) {
  if(!(bytes instanceof Uint8Array)||bytes.length!==tamanho)throw new TypeError('cobertura_incompativel');
  const copia=new Uint8Array(bytes);
  const hash=await crypto.subtle.digest('SHA-256',copia);
  const hex=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  exigir(hex===pin);
  const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(copia));
  validar(d);
  return Object.freeze({buscarCobertura:(q='')=>selecionar(d,q)});
}

export async function carregarCobertura() {
  const url=new URL('./cobertura.json',import.meta.url);
  if(!globalThis.isSecureContext||url.origin!==globalThis.location?.origin||
    !['https:','http:'].includes(url.protocol))throw new Error('origem_invalida');
  const r=await fetch(url,{mode:'same-origin',credentials:'omit',redirect:'error',
    referrerPolicy:'no-referrer',cache:'no-store'});
  if(r.status!==200||!/^application\/json(?:;|$)/i.test(r.headers.get('content-type')??''))
    throw new Error('cobertura_indisponivel');
  return abrirCobertura(new Uint8Array(await r.arrayBuffer()));
}
