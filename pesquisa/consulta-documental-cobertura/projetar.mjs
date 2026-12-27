// Build offline, somente metadados públicos já revisados no PR. Nunca servir esta fonte.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {consultaDocumentalComposta} from '../../servidor/consulta-documental-composta.mjs';
import {abrirConsulta} from '../consulta-documental-estatica/consulta.mjs';

const pin='b0a13c9c0dd7e9ef433b6f135bec66db1ff05fb12233c2de23dd6629ec1de4eb';
const nominalPin='4cdab589701940d6cd5b58b9bfc9cd9e4ca46b0ecd6c477a2fa7b83d42c7077e';
const catalogoLote='doc-composta-v1-dce280e294d4908574a3e101ba3d4f078f7ce86618eec66e3c73b1a0092011e7';
const catalogoPin='778e658e3b2da4d1b8f025ebd9b77a4a6467943b90c17f4a5dd5cd359d4c1df4';

const sha=v=>createHash('sha256').update(v).digest('hex');
const exigir=(ok,codigo='metadados_incompativeis')=>{if(!ok)throw new TypeError(codigo);};
const igual=(a,b)=>exigir(isDeepStrictEqual(a,b));
const shape=(o,keys)=>exigir(o!==null && typeof o==='object' && !Array.isArray(o) &&
  Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k)));
const texto=v=>typeof v==='string' && v.length>0;
const digest=v=>typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const inteiro=v=>Number.isSafeInteger(v)&&v>=0;
const chave=(edicao,fase,dia,caderno)=>JSON.stringify([edicao,fase,dia,caderno]);
const campos=['nominais','qa_pedagogica_escopo','visual_hold','factual_qa_hold','reservas',
  'alineas','alineas_qa_escopo','alineas_visual_hold','alineas_factual_qa_hold'];
const gates={liberadas:0,treino_ativo:0,pontuaveis:0,publicadas:0};
const somar=(coortes,ks=campos)=>Object.fromEntries(ks.map(k=>[k,coortes.reduce((s,c)=>s+c[k],0)]));
// Identidades e partições independentes do manifesto lido. Não são rubrica oficial.
const esperado=[
  [2018,'2018-01-15','COMUM',18,0,0,5,13,0,0,10,0],
  [2019,'2019-01-14','COMUM',18,0,0,5,13,0,0,10,1],
  [2020,'2020-01-13','CET',22,0,0,5,17,0,0,10,0],
  [2021,'2021-02-09','CET',22,0,0,4,18,0,0,8,0],
  [2022,'2022-01-10','CET',22,0,0,5,17,0,0,10,2],
  [2023,'2022-12-12','CET',20,0,0,5,15,0,0,10,0],
  [2024,'2023-12-04','CET',20,0,0,7,13,0,0,14,2],
  [2025,'2024-12-02','CET',20,10,2,0,8,20,4,0,0],
  [2026,'2025-12-01','CBS',18,5,2,0,11,10,4,0,0],
  [2027,'2026-11-30','CET',18,10,0,0,8,20,0,0,0]
];
const camposCoorte=['edicao_ingresso','aplicacao','fase','dia','caderno','modalidade','origem','nominais','reservas'];
const coorteEsperada=([edicao,data,caderno,n,qa,vis,fact,res,aq,av,af])=>({
  prova:'Unicamp',edicao,anoAplicacao:Number(data.slice(0,4)),fase:2,dia:2,caderno,
  modalidade:'regular',nominais:n,qa_pedagogica_escopo:qa,visual_hold:vis,factual_qa_hold:fact,
  reservas:res,alineas:aq+av+af,alineas_qa_escopo:aq,alineas_visual_hold:av,
  alineas_factual_qa_hold:af});


// Validação estrutural offline, não autorização nem seleção de arquivo.
export function validarMetadadosV3(m){
  shape(m,['schema','data','escopo','estado','totals','particoes','coortes','estoque_fisico_qa_restrita',
    'fingerprint_nominal_sha256','fingerprint_metodo','verificacao_metadata','fora_do_total','pendencias',
    'controles','revisao_anterior','delta_v3']);
  exigir(m.schema==='prepara.cobertura.unicamp.f2.metadata/3' && m.data==='2026-12-27' &&
    m.estado==='inventario_parcial_decenal_sem_liberacao');
  exigir([m.escopo,m.fingerprint_metodo,m.verificacao_metadata].every(texto) &&
    Array.isArray(m.pendencias) && m.pendencias.every(texto));
  shape(m.fora_do_total,['demais_dias_areas','outros_acervos']);
  exigir(Object.values(m.fora_do_total).every(texto));
  exigir(Array.isArray(m.coortes) && m.coortes.length===esperado.length);
  const coortes=m.coortes.map((o,i)=>{
    const [edicao,data,caderno,n,qa,vis,fact,res,aq,av,af,cas]=esperado[i];
    const historico=edicao<=2024, disciplina=edicao>=2022&&historico;
    const extra=historico?['factual_qa_hold','alineas_factual_qa_hold','guia_primaria_custodiada',
      'literalidade_confirmada','cas_opcionais_revisados','cas_em_staging',
      ...(disciplina?['pais_factual_por_disciplina']:[])]:
      ['qa_pedagogica_escopo','visual_hold','alineas_qa_escopo','alineas_visual_hold','guia',
        'contexto_integral_confirmado','literalidade_integral_atestada'];
    shape(o,[...camposCoorte,...extra]);
    igual([o.edicao_ingresso,o.aplicacao,o.caderno,o.fase,o.dia,o.modalidade,o.nominais,o.reservas],
      [edicao,data,caderno,2,2,'regular',n,res]);
    exigir([o.nominais,o.reservas].every(inteiro));
    if(historico){
      igual([o.origem,o.factual_qa_hold,o.alineas_factual_qa_hold,o.guia_primaria_custodiada,
        o.literalidade_confirmada,o.cas_opcionais_revisados,o.cas_em_staging],
        [edicao<=2021?'staging_fisico_historico_v1_hold_qa_restrita':'staging_fisico_v2_hold_qa_restrita',
          fact,af,false,false,cas,cas]);
      if(disciplina){
        const f=edicao===2022?0:edicao===2023?1:3;
        igual(o.pais_factual_por_disciplina,{'Matemática':fact-f,'Física':f});
      }
    }else igual([o.origem,o.qa_pedagogica_escopo,o.visual_hold,o.alineas_qa_escopo,
      o.alineas_visual_hold,o.guia,o.contexto_integral_confirmado,o.literalidade_integral_atestada],
      ['snapshot_privado_v4',qa,vis,aq,av,'respostas_esperadas_nao_fecho',false,false]);
    const out=coorteEsperada(esperado[i]);
    exigir(campos.every(k=>inteiro(out[k])) && n===qa+vis+fact+res &&
      aq===2*qa && av===2*vis && af===2*fact);
    return out;
  });
  exigir(new Set(coortes.map(c=>chave(c.edicao,c.fase,c.dia,c.caderno))).size===coortes.length);
  const linhas=coortes.flatMap(c=>Array.from({length:c.nominais},(_,i)=>
    [c.edicao,c.fase,c.dia,c.caderno,i+1].join(':')));
  exigir(sha(linhas.join('\n'))===nominalPin && m.fingerprint_nominal_sha256===nominalPin);
  const totals=somar(coortes);
  igual(totals,{nominais:198,qa_pedagogica_escopo:25,visual_hold:4,factual_qa_hold:36,
    reservas:133,alineas:130,alineas_qa_escopo:50,alineas_visual_hold:8,alineas_factual_qa_hold:72});
  igual(m.totals,{...totals,...gates});
  const part=somar(coortes.slice(7));
  igual(m.particoes,{
    snapshot_fisico_v4_2025_2027:{nominais:part.nominais,qa_pedagogica_escopo:part.qa_pedagogica_escopo,
      visual_hold:part.visual_hold,reservas:part.reservas,alineas:part.alineas,
      alineas_qa_escopo:part.alineas_qa_escopo,alineas_visual_hold:part.alineas_visual_hold},
    staging_fisico_qa_hold_2022_2024_v2:{nominais:62,pais_factual_qa_hold:17,reservas:45,alineas_factual_qa_hold:34},
    staging_fisico_qa_hold_2018_2021_v1:{nominais:80,pais_factual_qa_hold:19,reservas:61,alineas_factual_qa_hold:38}
  });
  igual(m.controles,{qa_humana:0,treino_ativo:0,pontuavel:0,publicado:0,folha_definitiva:0,
    direitos_publicacao_confirmados:0,cas_opcionais_revisados:5,cas_aplicados_em_staging:5,
    cas_pendentes:0,ids_parentais_unicos:198,liberadas:0,literalidade_integral_confirmada:0});
  const e=m.estoque_fisico_qa_restrita, hs=['sha_v4','sha_staging_2022_24','sha_staging_2018_21',
    'sha_predecessor_2022_24_v1_preservado'];
  shape(e,['nominais_somados_sem_duplicata','snapshots_ativos',...hs,'estagio']);
  exigir(e.nominais_somados_sem_duplicata===198&&e.snapshots_ativos===3&&
    hs.every(k=>digest(e[k]))&&new Set(hs.map(k=>e[k])).size===4&&texto(e.estagio));
  igual(m.revisao_anterior,{schema:'prepara.cobertura.unicamp.f2.metadata/2',
    blob_sha:'ff30768e734aab4aa07f58a8f2f88f8a0ee527a6',nominais:198,fingerprint_nominal_sha256:nominalPin});
  const d=m.delta_v3;
  shape(d,['nominais','pais_factual_qa_hold','reservas','alineas_factual_qa_hold','explicacao',
    'posicoes_preexistentes_agora_materializadas']);
  igual([d.nominais,d.pais_factual_qa_hold,d.reservas,d.alineas_factual_qa_hold,
    d.posicoes_preexistentes_agora_materializadas],[0,4,-4,8,80]);
  exigir(texto(d.explicacao));
  return coortes;
}

export function lerManifestoV3(bytes){
  exigir(bytes instanceof Uint8Array,'manifesto_v3_incompativel');
  const copia=new Uint8Array(bytes);
  exigir(sha(copia)===pin,'manifesto_v3_incompativel');
  return validarMetadadosV3(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(copia)));
}

// Reconciliador de grupos documentais já autorizados, sem criar ocorrências.
// O gerador fornece exclusivamente a projeção pública exata verificada abaixo.
export function reconciliarCobertura(coortes,itens){
  const erro='catalogo_documental_incompativel';
  const coortesCanonicas=esperado.map(coorteEsperada);
  exigir(isDeepStrictEqual(coortes,coortesCanonicas),erro);
  exigir(Array.isArray(itens)&&itens.length===72,erro);
  const vistos=new Set(), grupos=new Set(), porCoorte=new Map();
  let total=0;
  for(const g of itens){
    exigir(g && typeof g.id==='string' && !grupos.has(g.id)&&Array.isArray(g.ocorrencias)&&g.ocorrencias.length,erro);
    grupos.add(g.id);
    for(const r of g.ocorrencias){
      exigir(r && typeof r.ocorrencia==='string' && !vistos.has(r.ocorrencia) && r.id===g.id &&
        r.tipo==='documental'&&r.correcao==='indisponivel'&&r.resolucao==='indisponivel',erro);
      vistos.add(r.ocorrencia);total++;
      if(r.prova!=='Unicamp'||r.fase!==2)continue;
      exigir(r.dia===2&&typeof r.numero==='string'&&/^[1-9]\d*$/.test(r.numero),erro);
      const k=chave(r.edicao,r.fase,r.dia,r.caderno);
      const c=coortesCanonicas.find(o=>chave(o.edicao,o.fase,o.dia,o.caderno)===k);
      exigir(c&&c.edicao>=2025&&r.anoAplicacao===c.anoAplicacao,erro);
      const a=porCoorte.get(k)??{id:g.id,numeros:new Set()};
      const num=Number(r.numero);
      exigir(a.id===g.id && Number.isSafeInteger(num)&&num<=c.nominais&&!a.numeros.has(num),erro);
      a.numeros.add(num);porCoorte.set(k,a);
    }
  }
  exigir(total===4146&&porCoorte.size===3,erro);
  // Fecha também a identidade exata de todos os grupos da geração pública.
  exigir(sha(JSON.stringify({lote:catalogoLote,itens}))===catalogoPin,erro);
  const out=coortesCanonicas.map(c=>{
    const n=porCoorte.get(chave(c.edicao,c.fase,c.dia,c.caderno))?.numeros.size??0;
    exigir(n===(c.edicao>=2025?c.nominais:0),erro);
    return {...c,referencias_documentais:n,nominais_sem_referencia_documental:c.nominais-n};
  });
  const totals=somar(out,[...campos,'referencias_documentais','nominais_sem_referencia_documental']);
  exigir(totals.referencias_documentais===56&&totals.nominais_sem_referencia_documental===142,erro);
  return {schema:'prepara.cobertura.documental.unicamp.f2/3',versao:'unicamp-f2-d2-meta-v3',
    escopo:'recorte_regular_f2_d2',estado:'cobertura_parcial_sem_exercicios_liberados',
    gates:{...gates},totais:{coortes:out.length,...totals},coortes:out};
}

export async function projetarCoberturaV3(){
  exigir(arguments.length===0);
  const bytes=readFileSync(new URL('../unicamp-cobertura/f2-2018-2027-revisao-v3.json',import.meta.url));
  const coortes=lerManifestoV3(bytes);
  const {fonte,registros,versaoLote:lote}=consultaDocumentalComposta();
  const {itens,proximo}=fonte.criarCatalogo(registros).buscar({limite:100});
  exigir(proximo===null&&lote===catalogoLote,'catalogo_documental_incompativel');
  // Revalida os bytes da mesma projeção de consulta corrente antes de reconciliar.
  await abrirConsulta(Buffer.from(JSON.stringify({lote,itens})));
  return reconciliarCobertura(coortes,itens);
}
