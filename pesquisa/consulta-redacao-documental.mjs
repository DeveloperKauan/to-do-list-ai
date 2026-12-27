// Consulta exclusivamente documental, para uma conexão privada já autorizada.
// Não abre arquivo, rede, rota, autenticação, redações de alunos ou ações de correção.
// Node SQLite: DatabaseSync; D1: binding com prepare/bind/all (mesma API assíncrona).
// A integridade e a autoridade do banco são responsabilidade do chamador.
const EXAMES=new Set(['ENEM','FUVEST','UNICAMP','PROVAO_PAULISTA']);
const FONTES=new Set(['www.gov.br','portal.mec.gov.br','educacaoconectada.mec.gov.br',
  'download.inep.gov.br','documento.vunesp.com.br','vncdndev.azureedge.net',
  'stcdndev.blob.core.windows.net','www.fuvest.br','www.unicamp.br']);
const ESTADOS=Object.freeze({
  TEMA_OFICIAL_VERIFICADO_SEM_COLETANEA:'Tema oficial',
  TEMA_RESUMIDO_FONTE_OFICIAL_SEM_COLETANEA:'Tema resumido (fonte oficial)',
  REFERENCIA_CADERNO_CUSTODIADA_SEM_TEMA_RECUPERADO:'Tema não confirmado'
});
const falha=()=>new TypeError('Consulta de redação documental indisponível.');
const exigir=v=>{if(!v)throw falha();};
const texto=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n&&s===s.trim()&&
  !/[\u0000-\u001f\u007f]/u.test(s);
const sha=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const url=s=>{
  exigir(texto(s,2048));
  let u;try{u=new URL(s);}catch{throw falha();}
  exigir(u.protocol==='https:'&&FONTES.has(u.hostname)&&!u.username&&!u.password&&
    !u.port&&!u.search&&(!u.hash||/^#page=[1-9]\d*$/.test(u.hash)));
  return s;
};
function filtrosValidos(f){
  exigir(f&&Object.getPrototypeOf(f)===Object.prototype);
  for(const k of Reflect.ownKeys(f)){
    const d=Object.getOwnPropertyDescriptor(f,k);
    exigir(['exame','edicao','formato'].includes(k)&&d.enumerable&&Object.hasOwn(d,'value'));
  }
  const {exame,edicao,formato}=f;
  exigir(exame===undefined||EXAMES.has(exame));
  exigir(edicao===undefined||(Number.isSafeInteger(edicao)&&edicao>=1900&&edicao<=2200));
  // Igualdade de formato; null seleciona referências cujo gênero não foi apurado.
  exigir(formato===undefined||formato===null||texto(formato,200));
  return {exame,edicao,formato};
}
async function ler(db,sql,params){
  const stmt=db.prepare(sql);
  const d1=typeof stmt.bind==='function';
  const r=await (d1?(params.length?stmt.bind(...params):stmt).all():stmt.all(...params));
  if(d1) exigir(r?.success!==false);
  const rows=d1?r?.results:r;
  exigir(Array.isArray(rows)&&rows.length<=200);
  return rows;
}
function projetarProposta(r){
  exigir(EXAMES.has(r.exame)&&Object.hasOwn(ESTADOS,r.estado)&&sha(r.catalogo_sha256)&&
    r.correcao_habilitada===0&&r.pontuacao_habilitada===0&&r.treino_habilitado===0&&r.publicado===0);
  const exato=r.estado==='TEMA_OFICIAL_VERIFICADO_SEM_COLETANEA';
  const resumo=r.estado==='TEMA_RESUMIDO_FONTE_OFICIAL_SEM_COLETANEA';
  exigir((exato?texto(r.titulo_exato,500):r.titulo_exato===null)&&
    (resumo?texto(r.tema_resumo,500):r.tema_resumo===null));
  exigir(r.formato===null||texto(r.formato,200));
  let fonte;try{fonte=JSON.parse(r.fonte_json);}catch{throw falha();}
  exigir(fonte&&Object.getPrototypeOf(fonte)===Object.prototype&&Object.hasOwn(fonte,'url'));
  return {id:r.id,exame:r.exame,edicao:r.edicao,anoAplicacao:r.ano_aplicacao,
    serie:r.serie,fase:r.fase,dia:r.dia,aplicacao:r.aplicacao,cadernoId:r.caderno_id,proposta:r.proposta,
    dataAplicacao:r.data_aplicacao,dataPrevistaNoEdital:r.data_prevista_no_edital,
    tema:exato?r.titulo_exato:resumo?r.tema_resumo:'Tema não confirmado',
    tipoTema:exato?'titulo_oficial':resumo?'resumo':'nao_confirmado',
    formato:r.formato,estado:r.estado,rotuloEstado:ESTADOS[r.estado],
    fonte:{url:url(fonte.url)},somenteConsulta:true};
}
function projetarCriterio(r){
  exigir(EXAMES.has(r.exame)&&sha(r.catalogo_sha256)&&
    r.correcao_habilitada===0&&r.pontuacao_habilitada===0&&r.publicado===0&&
    texto(r.formato,1000)&&texto(r.limite,1000));
  let dimensoes;try{dimensoes=JSON.parse(r.dimensoes_resumidas_json);}catch{throw falha();}
  exigir(dimensoes===null||(Array.isArray(dimensoes)&&dimensoes.length===5&&
    dimensoes.every(d=>texto(d,500))));
  return {exame:r.exame,edicaoReferencia:r.edicao_referencia,fonte:url(r.fonte),
    formato:r.formato,dimensoesResumidas:dimensoes,limite:r.limite,
    somenteInformativo:true};
}
// O critério só é mostrado na própria edição, nunca é ligado como rubrica da
// proposta nem utilizado para corrigir. Sem filtro edição, aparece explicitamente
// como consulta de referência histórica; filtro formato atua nas propostas.
// Limite defensivo: um acervo de mais de 200 registros elegíveis exige paginação
// explícita em evolução futura, em vez de omitir silenciosamente resultados.
export async function consultarRedacoesDocumentais(db,filtros={}){
  const {exame,edicao,formato}=filtrosValidos(filtros);
  const w=[],p=[],wc=[],pc=[];
  if(exame!==undefined){w.push('exame=?');p.push(exame);wc.push('exame=?');pc.push(exame);}
  if(edicao!==undefined){w.push('edicao=?');p.push(edicao);wc.push('edicao_referencia=?');pc.push(edicao);}
  if(formato===null){w.push('formato IS NULL');}
  else if(formato!==undefined){w.push('formato=?');p.push(formato);}
  const where=a=>a.length?' WHERE '+a.join(' AND '):'';
  try{
    const propostas=await ler(db,`SELECT id,exame,edicao,ano_aplicacao,serie,fase,dia,aplicacao,
      caderno_id,proposta,data_aplicacao,data_prevista_no_edital,titulo_exato,tema_resumo,formato,estado,
      fonte_json,catalogo_sha256,correcao_habilitada,pontuacao_habilitada,treino_habilitado,publicado
      FROM main.propostas_redacao${where(w)}
      ORDER BY exame,edicao,aplicacao,dia,proposta,id LIMIT 201`,p);
    const criterios=await ler(db,`SELECT exame,edicao_referencia,fonte,formato,
      dimensoes_resumidas_json,limite,catalogo_sha256,correcao_habilitada,pontuacao_habilitada,publicado
      FROM main.criterios_redacao_consulta${where(wc)}
      ORDER BY exame,edicao_referencia LIMIT 201`,pc);
    return {somenteConsulta:true,propostas:propostas.map(projetarProposta),
      criteriosInformativos:criterios.map(projetarCriterio)};
  }catch{throw falha();}
}
