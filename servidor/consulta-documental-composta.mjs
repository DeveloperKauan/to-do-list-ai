// Servidor, leitura opt-in. Somente metadados de fontes públicas já validadas.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {abrirIndice} from '../prepara/acervo-indice.js';
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {consultaMulticadernosUnicamp} from './unicamp-multicadernos.mjs';

const sha=v=>createHash('sha256').update(v).digest('hex');
const exigir=ok=>{if(!ok) throw new TypeError('Referência documental incompatível');};
const normal=v=>String(v).trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const codigo=v=>typeof v==='string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/u.test(v);
const texto=v=>typeof v==='string' && !!v.trim() && v.length<=240;
const origens=new Map([['Unicamp',['uc','Comvest']],['ENEM',['enem','INEP']],['Provão Paulista',['sp','Vunesp']]]);
const hosts=new Map([
  ['Unicamp',['www.comvest.unicamp.br']],['ENEM',['download.inep.gov.br']],
  ['Provão Paulista',['documento.vunesp.com.br','stcdndev.blob.core.windows.net','vncdndev.azureedge.net']]
]);
const campos=['prova','edicao','anoAplicacao','fase','serie','dia','tipo','origem','idioma',
  'aplicacao','caderno','dificuldade','correcao','resolucao','classificacao'];
const tags=['disciplina','assunto','habilidade'];
const politica={publicado:true,permissao:'metadados',tipo:'documental',
  correcao:'indisponivel',resolucao:'indisponivel'};

function ler(arquivo,versao,parser,prova) {
  const json=readFileSync(new URL('../prepara/'+arquivo,import.meta.url),'utf8').replaceAll('\r\n','\n');
  exigir(sha(json)===versao);
  const enem=prova==='ENEM';
  return parser(JSON.parse(json)).itens.map(o=>({
    prova,edicao:o.edicao,versao,id:enem?'d'+o.dia:o.cadernoId,ocorrencia:o.id,
    caderno:o.caderno,numero:String(o.numero),dia:o.dia,url:o.url,
    ...(enem?{anoAplicacao:o.anoAplicacao}:{serie:o.serie,aplicacao:o.aplicacao}),
    ...(o.idioma?{idioma:o.idioma}:{}),
    trilhas:[Object.fromEntries(tags.filter(k=>o[k]!=null).map(k=>[k,o[k]]))],
    ...politica
  }));
}

const namespace=r=>origens.get(r.prova)[0]+':'+r.edicao+':';

function fontesValidadas() {
  return [
    consultaMulticadernosUnicamp().registros,
    ler('acervo-enem.json','d5e216d5fec4499c175b3d989eb233b12b64fd54b3a92866c9d0dcdbbedf7fc7',abrirIndice,'ENEM'),
    ler('acervo-provao.json','f6a063b03b68e2dcffd0832ae7c9be4e380c7d711d103a8ee8947580fa8eefcd',abrirIndiceProvao,'Provão Paulista')
  ];
}

export function consultaDocumentalComposta() {
  exigir(arguments.length===0);
  return montar(...fontesValidadas());
}

// Somente recortes dos três índices vigentes. A própria referência fixa o conjunto
// exato de dimensões, incluindo ausências e exceções como o Enem 2020 em 2021.
// Aceita a linha original da fonte ou seu DTO composto sem duplicar prefixos.
export function comporReferenciasDocumentais(...colecoes) {
  const chaves=new Map();
  for(const linhas of fontesValidadas()) for(const r of linhas) {
    const chave=namespace(r)+r.ocorrencia;
    exigir(!chaves.has(chave));
    chaves.set(chave,r);
  }
  const selecionadas=[];
  for(const linhas of colecoes) {
    exigir(Array.isArray(linhas));
    for(const entrada of linhas) {
      exigir(entrada && origens.has(entrada.prova) && Number.isSafeInteger(entrada.edicao) &&
        codigo(entrada.ocorrencia));
      const original=chaves.get(namespace(entrada)+entrada.ocorrencia);
      if (original && isDeepStrictEqual(original,entrada)) {
        selecionadas.push(original);
      } else {
        const r=chaves.get(entrada.ocorrencia);
        exigir(r && isDeepStrictEqual(projetar(r),entrada));
        selecionadas.push(r);
      }
    }
  }
  return montar(selecionadas);
}

// Não propagar o objeto de entrada ou delegar métodos de avaliação das fontes.
function projetar(r) {
  exigir(origens.has(r.prova) && Object.entries(politica).every(([k,v])=>r[k]===v));
  const [,origem]=origens.get(r.prova);
  exigir(Number.isSafeInteger(r.edicao) && r.edicao>=1900 && r.edicao<2200 &&
    codigo(r.id) && codigo(r.ocorrencia) && codigo(r.versao) && texto(r.caderno) &&
    typeof r.numero==='string' && /^[1-9]\d{0,5}$/.test(r.numero) && Array.isArray(r.trilhas));
  const prefixo=namespace(r);
  const id=prefixo+r.id,ocorrencia=prefixo+r.ocorrencia;
  exigir(codigo(id) && codigo(ocorrencia));
  const o={id,ocorrencia,versao:r.versao,prova:r.prova,origem,edicao:r.edicao,
    caderno:r.caderno,numero:r.numero,...politica};
  for(const k of ['anoAplicacao','fase','dia','serie']) if (r[k]!=null) {
    exigir(Number.isSafeInteger(r[k]) && r[k]>0);o[k]=r[k];
  }
  for(const k of ['aplicacao','idioma']) if (r[k]!=null) {
    exigir(texto(r[k]));o[k]=r[k];
  }
  if (r.url!=null) {
    const u=new URL(r.url);
    exigir(hosts.get(r.prova).includes(u.hostname) && u.protocol==='https:' && !u.username && !u.password && !u.search && !u.port &&
      (!u.hash || /^#page=[1-9]\d*$/.test(u.hash)));
    o.url=u.href;
  }
  o.trilhas=r.trilhas.map(t=>{
    exigir(texto(t.disciplina));
    return Object.fromEntries(tags.filter(k=>t[k]!=null).map(k=>{exigir(texto(t[k]));return [k,t[k]];}));
  });
  o.classificacao=o.trilhas.length?'sugerida':'sem_classificacao';
  return o;
}

function catalogo(linhas) {
  return {buscar({filtros={},termo='',cursor=0,limite=100}={}) {
    exigir(Number.isSafeInteger(cursor) && cursor>=0 && Number.isSafeInteger(limite) &&
      limite>0 && limite<=100 && typeof termo==='string');
    const fixos=[],etiquetas=[];
    for(const [k,vs] of Object.entries(filtros)) {
      exigir((campos.includes(k)||tags.includes(k)) && Array.isArray(vs) && vs.length &&
        vs.every(v=>(texto(v)||Number.isSafeInteger(v)) && normal(v)));
      const opcoes=new Set(vs.map(normal));
      (tags.includes(k)?etiquetas:fixos).push(o=>o[k]!=null && opcoes.has(normal(o[k])));
    }
    const palavras=normal(termo).split(/\s+/).filter(Boolean),grupos=new Map();
    for(const r of linhas) {
      if (!fixos.every(ok=>ok(r))) continue;
      const trilhas=r.trilhas.filter(t=>etiquetas.every(ok=>ok(t)));
      if (etiquetas.length && !trilhas.length) continue;
      if (palavras.length) {
        const texto=normal([r.prova,r.edicao,r.origem,r.caderno,r.numero,r.idioma,
          ...trilhas.flatMap(t=>Object.values(t))].join(' '));
        if (!palavras.every(p=>texto.includes(p))) continue;
      }
      if (!grupos.has(r.id)) grupos.set(r.id,{id:r.id,ocorrencias:[]});
      const {publicado,permissao,...o}=r;
      grupos.get(r.id).ocorrencias.push(o);
    }
    const itens=structuredClone([...grupos.values()].slice(cursor,cursor+limite));
    const fim=cursor+itens.length;
    return {total:grupos.size,itens,proximo:fim<grupos.size?fim:null};
  }};
}

const comparar=(a,b)=>a<b?-1:a>b?1:0;
const ordem=(a,b)=>b.edicao-a.edicao || comparar(a.id,b.id) ||
  Number(a.numero)-Number(b.numero) || comparar(a.ocorrencia,b.ocorrencia);

// Interface interna de composição de lotes públicos. Não recebe pedidos HTTP.
function montar(...colecoes) {
  const mapa=new Map(),variantes=new Map(),grupos=new Map(),cadernos=new Map();
  for(const colecao of colecoes) for(const item of colecao) {
    const r=projetar(item);
    const grupo=JSON.stringify([r.prova,r.edicao,r.fase,r.dia,r.serie,r.aplicacao,normal(r.caderno)]);
    const variante=JSON.stringify([grupo,r.numero,r.idioma==null?null:normal(r.idioma)]);
    // Aceitar repetição idêntica. Uma divergência não escolhe a primeira nem a última fonte.
    exigir(!mapa.has(r.ocorrencia) || isDeepStrictEqual(mapa.get(r.ocorrencia),r));
    exigir(!variantes.has(variante) || variantes.get(variante)===r.ocorrencia);
    exigir(!cadernos.has(grupo) || cadernos.get(grupo)===r.id);
    cadernos.set(grupo,r.id);
    const assinatura=JSON.stringify([grupo,r.anoAplicacao,r.versao]);
    exigir(!grupos.has(r.id) || grupos.get(r.id)===assinatura);
    grupos.set(r.id,assinatura);variantes.set(variante,r.ocorrencia);mapa.set(r.ocorrencia,r);
  }
  const registros=[...mapa.values()].sort(ordem);
  const fonte=Object.freeze({
    criarCatalogo(lista) {
      const vistas=new Set();
      const linhas=lista.map(r=>{
        const original=mapa.get(r.ocorrencia);
        exigir(original && !vistas.has(r.ocorrencia) && isDeepStrictEqual(original,r));
        vistas.add(r.ocorrencia);return original;
      });
      return catalogo(linhas.sort(ordem));
    },
    autorizarTentativa:()=>null,
    avaliar(){throw new TypeError('Somente consulta documental');}
  });
  return {registros:structuredClone(registros),fonte,
    versaoLote:'doc-composta-v1-'+sha(JSON.stringify(registros))};
}
