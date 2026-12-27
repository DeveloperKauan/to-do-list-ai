// Leitura opt-in. Um grupo por ficha, um localizador por posição documentada.
// A ordem da lista é também a ordem estável de paginação dentro deste lote.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

const fontes=[
  ['uc-2027-f1-qy','consulta-2027-f1-q-y.json','247a546af29f341d5361c3e2567e159672a1d30e806fe038925aa6f96bdaa096'],
  ['uc-2026-f1-qx','consulta-2026-f1-q-x.json','bce79b91833abb3a371c7b73a96d11c3ef801234ee77776c648b5def093abbfe'],
  ['uc-2027-f2-d2-cet','consulta-2027-f2-d2-cet.json','6c683bbaa14c30c000e3085fa4bdfbf11fb490c27db3ab0b7a483d6bf8574725'],
  ['uc-2026-f2-d2-cbs','consulta-2026-f2-d2-cbs.json','5212e68da18ab2fba67668bae25b6607c4a8516d3a6e42c01635b3fcea312e78'],
  ['uc-2025-f2-d2-cet','consulta-2025-f2-d2-cet.json','84ec001b80aa0f6354aa1f15e254608651e60ecce97c3e1b788ed9ea396e6049']
];
const sha=s=>createHash('sha256').update(s).digest('hex');
const exigir=ok=>{if(!ok) throw new TypeError('Inventário documental Unicamp incompatível');};
const normal=v=>String(v).trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const campos=new Set(['prova','edicao','anoAplicacao','fase','serie','dia','tipo','origem','idioma',
  'aplicacao','caderno','dificuldade','correcao','resolucao','classificacao','disciplina','assunto','habilidade']);

function abrirFicha([id,arquivo,versao]) {
  const texto=readFileSync(new URL('../bases/unicamp/'+arquivo,import.meta.url),'utf8').replaceAll('\r\n','\n');
  exigir(sha(texto)===versao);
  const ficha=JSON.parse(texto), o=ficha.observado_no_caderno;
  exigir(ficha.prova==='unicamp' && ficha.somente_consulta_documental===true &&
    ficha.schema==='prepara.inventario-caderno-documental.v1');
  const url=ficha.fontes.find(f=>f.papel==='caderno_oficial').url;
  const base={id,versao,origem:'Comvest',prova:'Unicamp',edicao:Number(ficha.edicao_ingresso),
    anoAplicacao:Number(o.data_aplicacao.slice(0,4)),fase:o.fase,caderno:o.versao_publicada,url,
    ...(o.dia===undefined?{}:{dia:o.dia}),tipo:'documental',classificacao:'sem_classificacao',
    correcao:'indisponivel',resolucao:'indisponivel',publicado:true,permissao:'metadados'};
  const registros=Array.from({length:o.posicoes_numeradas},(_,i)=>({
    ...base,numero:String(i+1),ocorrencia:id+'-pos-'+(i+1),trilhas:[]
  }));
  return {inventario:{id,versao,...ficha},registros};
}

function catalogo(linhas) {
  function buscar({filtros={},termo='',cursor=0,limite=100}={}) {
    exigir(Number.isSafeInteger(cursor) && cursor>=0 && Number.isSafeInteger(limite) &&
      limite>=1 && limite<=100 && typeof termo==='string');
    exigir(!(Object.hasOwn(filtros,'variante') && Object.hasOwn(filtros,'caderno')));
    const criterios=Object.entries(filtros).map(([nome,vs])=>{
      const campo=nome==='variante'?'caderno':nome;
      exigir(campos.has(campo) && Array.isArray(vs) && vs.length &&
        vs.every(v=>(typeof v==='string'||Number.isSafeInteger(v)) && normal(v)));
      return [campo,new Set(vs.map(normal))];
    });
    const grupos=new Map(),q=normal(termo);
    for (const r of linhas) {
      if (!criterios.every(([k,vs])=>r[k]!=null && vs.has(normal(r[k])))) continue;
      if (q && ![r.prova,r.origem,r.edicao,r.caderno,r.numero].some(v=>normal(v).includes(q))) continue;
      if (!grupos.has(r.id)) grupos.set(r.id,{id:r.id,ocorrencias:[]});
      const {publicado,permissao,...o}=r;
      grupos.get(r.id).ocorrencias.push(o);
    }
    const itens=structuredClone([...grupos.values()].slice(cursor,cursor+limite));
    const fim=cursor+itens.length;
    return {itens,total:grupos.size,proximo:fim<grupos.size?fim:null};
  }
  return {buscar};
}

export function consultaMulticadernosUnicamp() {
  exigir(arguments.length===0);
  const docs=fontes.map(abrirFicha),registros=docs.flatMap(d=>d.registros);
  const porRef=new Map(registros.map(r=>[r.ocorrencia,r]));
  exigir(porRef.size===registros.length && new Set(docs.map(d=>d.inventario.id)).size===docs.length);
  const fonte=Object.freeze({
    criarCatalogo(lista) {
      // O motor pode retirar fichas vetadas antes da busca. Nunca promover uma linha.
      const vistas=new Set();
      return catalogo(lista.map(r=>{
        const original=porRef.get(r.ocorrencia);
        exigir(original && !vistas.has(r.ocorrencia) && isDeepStrictEqual(original,r));
        vistas.add(r.ocorrencia);
        return original;
      }));
    },
    avaliar(){throw new TypeError('Somente consulta documental');},
    autorizarTentativa:()=>null
  });
  return {fonte,registros:structuredClone(registros),inventarios:docs.map(d=>d.inventario),
    versaoLote:'uc-doc-multi-v1-'+sha(JSON.stringify(fontes))};
}
