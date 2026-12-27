// Fonte opt-in para prepararLote/criarApi. Não inicia serviço ou abre o PDF.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

const inventario=new URL('../bases/unicamp/consulta-2027-f1-q-y.json',import.meta.url);
const pin='247a546af29f341d5361c3e2567e159672a1d30e806fe038925aa6f96bdaa096';
const sha=s=>createHash('sha256').update(s).digest('hex');
const normal=v=>String(v).trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const etiquetas=['disciplina','assunto','habilidade'];
const campos=['prova','edicao','anoAplicacao','fase','serie','dia','tipo','origem','idioma',
  'aplicacao','caderno','dificuldade','correcao','resolucao','classificacao'];
const exigir=ok=>{if(!ok) throw new TypeError('Consulta documental incompatível');};
const rotulo=s=>typeof s==='string' && s.trim()===s && /^[\p{L}\p{N} .()/-]{1,100}$/u.test(s);

function documentoPublico() {
  const json=readFileSync(inventario,'utf8').replaceAll('\r\n','\n');
  // A revisão deste único inventário fixa inclusive o par, a contagem e as duas URLs.
  exigir(sha(json)===pin);
  const f=JSON.parse(json),o=f.observado_no_caderno;
  exigir(f.somente_consulta_documental===true && f.prova==='unicamp');
  return {origem:'Comvest',edicao:Number(f.edicao_ingresso),fase:o.fase,
    anoAplicacao:Number(o.data_aplicacao.slice(0,4)),caderno:o.versao_publicada,
    total:o.posicoes_numeradas,url:f.fontes.find(x=>x.papel==='caderno_oficial').url,
    indice:f.fontes.find(x=>x.papel==='indice_oficial').url,revisao:pin};
}

// Só em bancada explícita. Nunca recebe origem, URL ou permissões do chamador.
function sintetico(d) {
  const permitidos=['edicao','fase','dia','anoAplicacao','caderno','total','idioma','sugestoes'];
  exigir(d && Object.keys(d).every(k=>permitidos.includes(k)) &&
    Number.isSafeInteger(d.edicao) && Number.isSafeInteger(d.anoAplicacao) &&
    [1,2].includes(d.fase) && [1,2].includes(d.dia) && rotulo(d.caderno) &&
    Number.isSafeInteger(d.total) && d.total>0 && d.total<=300 &&
    (d.idioma===undefined || rotulo(d.idioma)));
  const sugestoes=d.sugestoes??[];
  exigir(Array.isArray(sugestoes));
  for (const t of sugestoes) exigir(t && Object.keys(t).length===4 &&
    Number.isSafeInteger(t.posicao) && t.posicao>=1 && t.posicao<=d.total &&
    etiquetas.every(k=>rotulo(t[k])));
  return {...d,origem:'SINTETICA',url:'https://example.invalid/qa',revisao:sha(JSON.stringify(d))};
}

function posicoes(d) {
  const {origem,edicao,anoAplicacao,fase,caderno,dia,idioma,url}=d;
  const documento=sha(JSON.stringify([origem,edicao,anoAplicacao,fase,dia,caderno,idioma]));
  return Array.from({length:d.total},(_,i)=>{
    const numero=String(i+1), id='unicamp-doc-'+documento+'-'+numero;
    const trilhas=(d.sugestoes??[]).filter(t=>t.posicao===i+1)
      .map(({disciplina,assunto,habilidade})=>({disciplina,assunto,habilidade}));
    // O ordinal identifica uma posição no inventário, sem equivalência entre cadernos.
    return {id,versao:d.revisao,ocorrencia:id,numero,prova:'Unicamp',origem,edicao,
      anoAplicacao,fase,caderno,url,...(dia===undefined?{}:{dia}),...(idioma===undefined?{}:{idioma}),
      trilhas,classificacao:trilhas.length?'sugerida':'sem_classificacao',
      publicado:true,permissao:'metadados',tipo:'documental',correcao:'indisponivel',resolucao:'indisponivel'};
  });
}

function busca(linhas) {
  return ({termo='',filtros={},cursor=0,limite=100}={})=>{
    exigir(Number.isSafeInteger(cursor) && cursor>=0 && Number.isSafeInteger(limite) &&
      limite>0 && limite<=100 && typeof termo==='string');
    exigir(!(Object.hasOwn(filtros,'variante') && Object.hasOwn(filtros,'caderno')));
    const pares=Object.entries(filtros).map(([campo,vs])=>{
      const k=campo==='variante'?'caderno':campo;
      exigir((campos.includes(k)||etiquetas.includes(k)) && Array.isArray(vs) && vs.length &&
        vs.every(v=>(typeof v==='string'||Number.isSafeInteger(v)) && normal(v)));
      const valores=new Set(vs.map(normal));
      return [k,v=>v!=null && valores.has(normal(v))];
    });
    const tags=pares.filter(([k])=>etiquetas.includes(k));
    const fixos=pares.filter(([k])=>campos.includes(k));
    const q=normal(termo);
    const filtradas=linhas.filter(r=>
      fixos.every(([k,aceita])=>aceita(r[k])) &&
      (!tags.length || r.trilhas.some(t=>tags.every(([k,aceita])=>aceita(t[k])))) &&
      (!q || [r.numero,...campos.map(k=>r[k]),...r.trilhas.flatMap(t=>Object.values(t))]
        .some(v=>v!=null && normal(v).includes(q))));
    const itens=filtradas.slice(cursor,cursor+limite).map(({publicado,permissao,...o})=>
      ({id:o.id,ocorrencias:[structuredClone(o)]}));
    return {itens,total:filtradas.length,proximo:cursor+itens.length<filtradas.length?cursor+itens.length:null};
  };
}

export function consultaUnicamp({adicionaisSinteticos=[]}={}) {
  const publico=documentoPublico();
  const documentos=[publico,...adicionaisSinteticos.map(sintetico)];
  const registros=documentos.flatMap(posicoes);
  const mapa=new Map(registros.map(r=>[r.id,r]));
  exigir(mapa.size===registros.length);
  const fonte=Object.freeze({
    criarCatalogo(lista) {
      const ids=new Set();
      const linhas=lista.map(r=>{
        const aceita=mapa.get(r.id);
        exigir(aceita && !ids.has(r.id) && isDeepStrictEqual(r,aceita));
        ids.add(r.id);
        return aceita;
      });
      return {buscar:busca(linhas)};
    },
    autorizarTentativa:()=>null,
    avaliar(){throw new TypeError('Somente consulta documental');}
  });
  return {registros:structuredClone(registros),fonte,indiceOficial:publico.indice,
    versaoLote:'unicamp-doc-'+sha(JSON.stringify(documentos.map(d=>d.revisao)))};
}

// A API do PR #10 conhece caderno. O alias é local ao adaptador.
export function rotaCatalogoUnicamp(parametros={}) {
  const p=new URLSearchParams();
  const pares=parametros instanceof URLSearchParams?parametros:Object.entries(parametros);
  for (const [k,v] of pares) {
    const valores=Array.isArray(v)?v:[v];
    exigir(valores.length>0);
    for (const x of valores) {
      exigir(typeof x==='string' || Number.isSafeInteger(x));
      p.append(k,x);
    }
  }
  if (p.has('variante')) {
    exigir(!p.has('caderno'));
    for (const v of p.getAll('variante')) p.append('caderno',v);
    p.delete('variante');
  }
  if (!p.has('prova')) p.set('prova','Unicamp');
  return '/v1/catalog?'+p;
}
