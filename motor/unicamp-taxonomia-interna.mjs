// Vocabulário editorial interno, sem atribuições reais embutidas.
// Não é matriz oficial nem registro de competência. Sem I/O, prática ou scoring.
import {createHash} from 'node:crypto';
import {types} from 'node:util';
const congelar=x=>{
  if(x && typeof x==='object'){for(const v of Object.values(x))congelar(v);Object.freeze(x);}
  return x;
};
const disciplinaId='unicamp.interna.disciplina.matematica';
export const TAXONOMIA_UNICAMP=congelar({
  id:'unicamp.interna.matematica',versao:1,
  disciplinas:[{id:disciplinaId,rotulo:'Matemática'}],
  trilhas:[
    {disciplinaId,assuntoId:'unicamp.interna.assunto.combinacao-precos',rotuloAssunto:'Combinação de preços',
      habilidadeId:'unicamp.interna.habilidade.modelar-contagem-dois-precos',
      rotuloHabilidade:'Modelar uma contagem com dois preços e um total de arrecadação.'},
    {disciplinaId,assuntoId:'unicamp.interna.assunto.minimo-trigonometrico',rotuloAssunto:'Mínimo trigonométrico',
      habilidadeId:'unicamp.interna.habilidade.localizar-minimos-funcao-periodica',
      rotuloHabilidade:'Localizar os mínimos de uma função periódica após transformação horizontal.'},
    {disciplinaId,assuntoId:'unicamp.interna.assunto.injetividade',rotuloAssunto:'Injetividade',
      habilidadeId:'unicamp.interna.habilidade.restringir-dominio-parabola-injetiva',
      rotuloHabilidade:'Identificar uma restrição de domínio que torne uma parábola injetiva.'}
  ]
});
const canon=x=>Array.isArray(x)?x.map(canon):x && typeof x==='object'
  ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const selo=x=>createHash('sha256').update(JSON.stringify(canon(x))).digest('hex');
export const SHA_VOCABULARIO_UNICAMP=selo(TAXONOMIA_UNICAMP);
const escopoCampos=['prova','edicao','anoAplicacao','dataAplicacao','modalidade','fase','dia','recorte',
  'caderno','cadernoId','versaoPublicada','taxonomiaId','versaoTaxonomia'];
const evidenciaCampos=['ocorrenciaId','representacaoId','origemId','posicao','subitemId','tipoRepresentacao',
  'versaoRepresentacao','packSha256','payloadSha256','fonteProvaSha256','qaSha256','escopoQa',
  'estadoRepresentacao','estadoOcorrencia','publicado','treinoAtivo','pontuavel','qaHumana',
  'folhaDefinitiva','direitosPublicacaoConfirmados'];
const filtroCampos=['disciplinaId','assuntoId','habilidadeId'];
const vinculoCampos=[...evidenciaCampos,...filtroCampos,'estado'];
const codigo=s=>typeof s==='string' && /^[a-z0-9][a-z0-9._-]{0,127}$/.test(s);
const inteiro=v=>Number.isSafeInteger(v) && v>0;
const hash=s=>typeof s==='string' && /^[0-9a-f]{64}$/.test(s);
const texto=s=>typeof s==='string' && s.trim()===s && /^[\p{L}\p{N} .()/-]{1,100}$/u.test(s);
const objeto=o=>o!==null && typeof o==='object' && !types.isProxy(o) && Object.getPrototypeOf(o)===Object.prototype;
const dadosProprios=(o,ks)=>objeto(o) && Reflect.ownKeys(o).length===ks.length &&
  ks.every(k=>{
    const d=Object.getOwnPropertyDescriptor(o,k);
    return d && Object.hasOwn(d,'value') && d.enumerable;
  });
const exigir=ok=>{if(!ok)throw new TypeError('Taxonomia interna Unicamp incompatível');};
// Captura exclusivamente dados próprios uma vez, antes de validar/selar.
// Proxies (inclusive revogados), getters, referências cíclicas e objetos
// não JSON são recusados antes de qualquer reflexão neles. A projeção usa
// somente as cópias imutáveis, nunca uma segunda leitura do chamador.
function capturar(x){
  const ativos=new Set();
  let nos=0;
  function copiar(v,profundidade){
    exigir(++nos<=20000 && profundidade<=12);
    if(v===null || typeof v==='string' || typeof v==='boolean' ||
      (typeof v==='number' && Number.isFinite(v)))return v;
    exigir(typeof v==='object' && !types.isProxy(v) && !ativos.has(v));
    ativos.add(v);
    let copia;
    const chaves=Reflect.ownKeys(v);
    function dado(k){
      const d=Object.getOwnPropertyDescriptor(v,k);
      exigir(d && Object.hasOwn(d,'value') && d.enumerable);
      return copiar(d.value,profundidade+1);
    }
    if(Array.isArray(v)){
      const n=Object.getOwnPropertyDescriptor(v,'length')?.value;
      exigir(Number.isSafeInteger(n) && n>=0 && n<=72 && chaves.length===n+1);
      copia=Array.from({length:n},(_,i)=>dado(String(i)));
    }else{
      exigir(objeto(v) && chaves.length<=72 && chaves.every(k=>typeof k==='string'));
      copia=Object.fromEntries(chaves.map(k=>[k,dado(k)]));
    }
    ativos.delete(v);
    return Object.freeze(copia);
  }
  return copiar(x,0);
}

function lista(v,max=72){
  exigir(!types.isProxy(v) && Array.isArray(v) && v.length>0 && v.length<=max && Reflect.ownKeys(v).length===v.length+1);
  return Array.from({length:v.length},(_,i)=>{
    const d=Object.getOwnPropertyDescriptor(v,String(i));
    exigir(d && Object.hasOwn(d,'value') && d.enumerable);
    return d.value;
  });
}
function validarEscopo(s){
  exigir(dadosProprios(s,escopoCampos) && codigo(s.prova) && inteiro(s.edicao) &&
    inteiro(s.anoAplicacao) && typeof s.dataAplicacao==='string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(s.dataAplicacao) && Number.isFinite(Date.parse(s.dataAplicacao)) &&
    new Date(s.dataAplicacao).toISOString().slice(0,10)===s.dataAplicacao &&
    Number(s.dataAplicacao.slice(0,4))===s.anoAplicacao &&
    codigo(s.modalidade) && inteiro(s.fase) && (s.dia===null || inteiro(s.dia)) &&
    (s.recorte===null || codigo(s.recorte)) && codigo(s.caderno) && codigo(s.cadernoId) &&
    texto(s.versaoPublicada) && codigo(s.taxonomiaId) && inteiro(s.versaoTaxonomia));
}
function validarF1(s){
  validarEscopo(s);
  exigir(s.prova==='unicamp' && s.modalidade==='vestibular_regular' && s.fase===1 &&
    s.dia===null && s.recorte===null && s.edicao>=2018 && s.edicao<=2100 &&
    s.taxonomiaId===TAXONOMIA_UNICAMP.id && s.versaoTaxonomia===TAXONOMIA_UNICAMP.versao &&
    s.caderno==='qy' && s.versaoPublicada==='Q e Y' &&
    s.cadernoId==='unicamp-'+s.edicao+'-ap'+s.dataAplicacao.replaceAll('-','')+'-regular-f1-'+s.caderno);
}
function validarEvidencia(e,s,comTaxon){
  exigir(dadosProprios(e,comTaxon?vinculoCampos:evidenciaCampos) &&
    inteiro(e.posicao) && e.posicao<=72 &&
    e.ocorrenciaId===s.cadernoId+'-'+String(e.posicao).padStart(3,'0') &&
    e.origemId==='unicamp-ingresso-'+s.edicao+'/f1/'+s.dataAplicacao+'/regular/'+s.caderno+'/q'+e.posicao &&
    e.subitemId===null && e.tipoRepresentacao==='suporte_factual' && inteiro(e.versaoRepresentacao) &&
    e.representacaoId===e.ocorrenciaId+':suporte_factual:v'+e.versaoRepresentacao &&
    [e.packSha256,e.payloadSha256,e.fonteProvaSha256,e.qaSha256].every(hash) &&
    e.escopoQa==='factual' && e.estadoRepresentacao==='hold' &&
    e.estadoOcorrencia==='pendente_reconciliacao_apoio_historico' &&
    ['publicado','treinoAtivo','pontuavel','qaHumana','folhaDefinitiva','direitosPublicacaoConfirmados']
      .every(k=>e[k]===false));
  if(comTaxon){
    exigir(e.estado==='proposta_editorial' && TAXONOMIA_UNICAMP.trilhas.some(t=>filtroCampos.every(k=>t[k]===e[k])));
  }
}
function mapaEvidencias(rows,escopo,comTaxon){
  const mapa=new Map();
  for(const e of lista(rows)){
    validarEvidencia(e,escopo,comTaxon);
    exigir(!mapa.has(e.ocorrenciaId));mapa.set(e.ocorrenciaId,e);
  }
  return mapa;
}
function validarManifesto(m){
  exigir(dadosProprios(m,['schema','modo','snapshotSha256','vocabularioSha256','escopo','vinculos']) &&
    m.schema==='prepara.unicamp.taxonomia-interna.proposta/1' && ['sintetico','privado'].includes(m.modo) &&
    hash(m.snapshotSha256) && m.vocabularioSha256===SHA_VOCABULARIO_UNICAMP);
  validarF1(m.escopo);
  // O modo sintético não reivindica uma edição real.
  exigir(m.modo!=='sintetico' || m.escopo.edicao===2099);
  exigir(m.modo!=='privado' || m.escopo.edicao!==2099);
  return mapaEvidencias(m.vinculos,m.escopo,true);
}
export function selarPropostaTaxonomiaUnicamp(m){
  const seguro=capturar(m);validarManifesto(seguro);return selo(seguro);
}
function crit(filtros){
  exigir(objeto(filtros));
  const ks=Reflect.ownKeys(filtros);
  exigir(ks.every(k=>filtroCampos.includes(k)) && dadosProprios(filtros,ks));
  return ks.map(k=>{
    const rs=lista(filtros[k],32);
    exigir(rs.every(codigo) && new Set(rs).size===rs.length);
    return [k,new Set(rs)];
  });
}

// Só para código editorial local. O selo e a evidência atual são fornecidos
// pela operação autorizada; não provam por si sós autenticidade ou direitos.
// Nunca chamar este construtor com dados de aluno/requisição HTTP.
export function criarIndiceTaxonomiaUnicamp(args){
  args=capturar(args);
  exigir(dadosProprios(args,['manifesto','sha256ManifestoEsperado','evidenciaAtual']));
  const {manifesto:m,sha256ManifestoEsperado,evidenciaAtual:a}=args;
  const propostas=validarManifesto(m);
  exigir(hash(sha256ManifestoEsperado) && selo(m)===sha256ManifestoEsperado);
  exigir(dadosProprios(a,['modo','snapshotSha256','vocabularioSha256','escopo','evidencias']));
  validarF1(a.escopo);
  exigir(a.modo===m.modo && a.snapshotSha256===m.snapshotSha256 &&
    a.vocabularioSha256===m.vocabularioSha256 && selo(a.escopo)===selo(m.escopo));
  const atuais=mapaEvidencias(a.evidencias,a.escopo,false);
  exigir(atuais.size===propostas.size);
  const registros=[];
  for(const [id,p] of propostas){
    const e=atuais.get(id);
    exigir(e && evidenciaCampos.every(k=>e[k]===p[k]));
    const t=TAXONOMIA_UNICAMP.trilhas.find(t=>filtroCampos.every(k=>t[k]===p[k]));
    registros.push(Object.freeze({
      ...m.escopo,modo:m.modo,posicao:p.posicao,ocorrenciaId:p.ocorrenciaId,
      representacaoId:p.representacaoId,...t,
      rotuloDisciplina:TAXONOMIA_UNICAMP.disciplinas[0].rotulo,
      natureza:'taxonomia_editorial_interna',estado:'proposta_editorial',
      oficial:false,publicacao:false,treino:false,pontuavel:false
    }));
  }
  registros.sort((a,b)=>a.posicao-b.posicao);
  const escopoSelado=selo(m.escopo);
  const compativel=s=>{validarEscopo(s);return selo(s)===escopoSelado;};
  return Object.freeze({
    buscar(s,filtros={}){
      const ok=compativel(capturar(s)),criterios=crit(capturar(filtros));
      return ok?registros.filter(r=>criterios.every(([k,vs])=>vs.has(r[k]))).map(r=>({...r})):[];
    },
    localizar(s,ref){
      const ok=compativel(capturar(s));
      ref=capturar(ref);
      exigir(dadosProprios(ref,['ocorrenciaId','representacaoId']) &&
        typeof ref.ocorrenciaId==='string' && typeof ref.representacaoId==='string');
      if(!ok)return null;
      const r=registros.find(x=>x.ocorrenciaId===ref.ocorrenciaId && x.representacaoId===ref.representacaoId);
      return r?{...r}:null;
    }
  });
}
