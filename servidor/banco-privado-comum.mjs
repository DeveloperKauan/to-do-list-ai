// Contrato de leitura privado compartilhado entre SQLite local e D1.
// Não contém servidor, credenciais ou rota de publicação.
const TIPOS=Object.freeze(['FATUAL_HOLD','PEDAGOGIA_HOLD_SEM_ENUNCIADO','CONDICIONAL_HOLD',
  'META_HOLD','VISUAL_HOLD','ANULADA_HOLD','TEXTO_PRIVADO_HOLD_DECLARADO']);
const FILTROS=Object.freeze(['exame','edicao','fase','dia','variante','disciplina','tipo_representacao']);
// Alias virtual apenas no ENEM. Não reclassifica a ocorrência nem a disciplina de outros exames.
const ARTE_ENEM="exame='ENEM' AND disciplina IN ('Arte','Artes')";
const DISC_FACETA="CASE WHEN "+ARTE_ENEM+" THEN 'Artes' ELSE disciplina END";
const META='id, prova_id, exame, edicao, ano_aplicacao, data_aplicacao, fase, dia, variante, area, grupo, posicao, idioma, disciplina, tema, habilidade, estado_origem, tipo_representacao';
const COND='publicado=0 AND treino=0 AND pontuavel=0 AND qa_liberacao=0';
const COM_CORPO=new Set(['FATUAL_HOLD','PEDAGOGIA_HOLD_SEM_ENUNCIADO','CONDICIONAL_HOLD','TEXTO_PRIVADO_HOLD_DECLARADO']);
const TEXTOS=['prompt','como_comecar','dica1','dica2'];
const R_PUBLICADA='GABARITO_PUBLICADO_FINALIDADE_NAO_CONFIRMADA';
const R_AUTORAL='RESPOSTA_MODELO_AUTORAL_GO';
const R_VALIDIDADE=Object.freeze({
  [R_PUBLICADA]:'DEFINITIVIDADE_NAO_CONFIRMADA',
  [R_AUTORAL]:'MODELO_AUTORAL_NAO_OFICIAL'
});
const tipoResposta=m=>m.tipo_representacao==='FATUAL_HOLD'?R_AUTORAL:
  ['TEXTO_PRIVADO_HOLD_DECLARADO','PEDAGOGIA_HOLD_SEM_ENUNCIADO'].includes(m.tipo_representacao)?R_PUBLICADA:null;
const R_PRED=`r.questao_id=? AND r.tipo=? AND r.representacao=? AND r.publicado=0 AND r.treino=0 AND r.pontuavel=0
  AND r.letra IN ('A','B','C','D','E') AND typeof(r.fonte_sha256)='text' AND length(r.fonte_sha256)=64
  AND r.fonte_sha256 NOT GLOB '*[^0-9a-f]*'
  AND (r.tipo<>'${R_AUTORAL}' OR EXISTS(SELECT 1 FROM fontes f WHERE f.questao_id=r.questao_id AND f.snapshot_sha256=r.fonte_sha256))
  AND (? IS NULL OR r.opcoes_sha256=?)
  AND (NOT EXISTS(SELECT 1 FROM alternativas o WHERE o.questao_id=r.questao_id)
    OR EXISTS(SELECT 1 FROM alternativas o WHERE o.questao_id=r.questao_id AND o.rotulo=r.letra))`;
const limpar = v => typeof v==='string' ? v
 .replace(/(?:https?:\/\/|www\.)[^\s<>"']+/gi,'[referência omitida]')
 .replace(/(?:\/(?:workspace|agent_notes|home|tmp|var)\/|[A-Z]:\\)[^\s<>"']+/gi,'[referência omitida]')
 .replace(/\b[0-9a-f]{64}\b/gi,'[referência omitida]') : v;
const proj = row => Object.fromEntries(Object.entries(row).map(([k,v])=>[k,limpar(v)]));
const normal = x => String(x??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const erro = status => Object.assign(Error('Consulta indisponível'),{status});
function valida(params,permitidos) {
  for(const [k,v] of params) {
    if(!permitidos.includes(k)||params.getAll(k).length!==1||v.length>256)throw erro(400);
  }
}
function inteiro(v,def,max) {
  if(v===null)return def;
  if(!/^(0|[1-9][0-9]{0,7})$/.test(v)||Number(v)>max)throw erro(400);
  return Number(v);
}
function idExato(v) {
  if(typeof v!=='string'||!v.length||v.length>240||/[\x00-\x1f\x7f]/.test(v))throw erro(400);
  return v;
}
const ORDEM='exame,edicao DESC,fase,dia,variante,prova_id,posicao,idioma,id';
const CHAVE_BUSCA="coalesce(exame,'')||' '||coalesce(edicao,'')||' '||coalesce(variante,'')||' '||coalesce(posicao,'')||' '||coalesce(idioma,'')||' '||coalesce(disciplina,'')||' '||coalesce(tema,'')||' '||coalesce(habilidade,'')||' '||coalesce(grupo,'')||' '||id";
function filtroBase(p) {
    valida(p,['acao','q','offset',...FILTROS]);
    const args=[], where=[COND];
    for(const k of FILTROS) {
      const v=p.get(k);
      if(v!==null&&v!=='') {
        if(k==='disciplina'&&(v==='Arte'||v==='Artes')){
          where.push('((' + ARTE_ENEM + ") OR (exame<>'ENEM' AND disciplina=?))");args.push(v);
          continue;
        }
        if(['edicao','fase','dia'].includes(k))args.push(inteiro(v,0,9999));
        else args.push(v);
        where.push(k+'=?');
      }
    }
    return {where,args,q:normal(p.get('q')).trim(),offset:inteiro(p.get('offset'),0,1000000),limite:24};
}
function opcoesRespostaValidas(m,tipo,opcoes) {
  return new Set(opcoes.map(o=>o.rotulo)).size===opcoes.length&&
    opcoes.every(o=>/^[A-E]$/.test(o.rotulo)&&typeof o.texto==='string')&&
    (tipo!==R_AUTORAL||opcoes.length>=2)&&
    (m.tipo_representacao!=='TEXTO_PRIVADO_HOLD_DECLARADO'||opcoes.length>0);
}
export {TIPOS,FILTROS,ARTE_ENEM,DISC_FACETA,META,COND,COM_CORPO,TEXTOS,R_PUBLICADA,R_AUTORAL,R_VALIDIDADE,
  tipoResposta,R_PRED,limpar,proj,normal,erro,valida,idExato,ORDEM,CHAVE_BUSCA,filtroBase,opcoesRespostaValidas};
