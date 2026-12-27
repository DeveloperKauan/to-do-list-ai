// Leitor assíncrono para um snapshot editorial privado e imutável importado em D1.
// Sem entrypoint HTTP, escrita ou decisão de autorização. Mídia somente na ação explícita.
import {TIPOS,FILTROS,DISC_FACETA,META,COND,COM_CORPO,TEXTOS,R_PUBLICADA,R_AUTORAL,R_VALIDIDADE,
  tipoResposta,R_PRED,limpar,proj,normal,erro,valida,idExato,ORDEM,CHAVE_BUSCA,filtroBase,opcoesRespostaValidas} from './banco-privado-comum.mjs';

const LIM_BUSCA=10000;
const COL_META=META.split(', ');
const META_ID='SELECT '+META+' FROM v_questoes WHERE '+COND+' AND id=?';
const GATES='SELECT COUNT(*) n FROM v_questoes WHERE NOT ('+COND+') OR publicado IS NULL OR treino IS NULL OR pontuavel IS NULL OR qa_liberacao IS NULL OR tipo_representacao IS NULL OR tipo_representacao NOT IN ('+TIPOS.map(()=>'?').join(',')+')';
// Só os dois papéis de imagem de enunciado presentes no acervo. SVG de resolução não entra.
const MIDIA_TABELA="SELECT type FROM sqlite_master WHERE name='imagens'";
const MIDIA_WHERE=` FROM imagens i WHERE i.questao_id=? AND i.publicado=0 AND i.treino=0 AND i.pontuavel=0
 AND i.tipo IN ('ENUNCIADO_RASTER_PRIVADO','FIGURA_PARCIAL_PRIVADA') AND i.mime='image/png'
 AND i.tamanho_bytes BETWEEN 45 AND 2097152 AND typeof(i.dados)='blob' AND length(i.dados)=i.tamanho_bytes
 AND (i.alinea_id IS NULL OR EXISTS(SELECT 1 FROM alineas a WHERE a.id=i.alinea_id AND a.questao_id=i.questao_id))`;
const IMG_LIST='SELECT i.id,i.alinea_id alinea,i.tipo,i.mime,i.alt'+MIDIA_WHERE+' ORDER BY i.alinea_id,i.tipo,i.id';
const IMG_ONE='SELECT i.sha256,i.tamanho_bytes,i.dados'+MIDIA_WHERE+' AND i.id=? AND i.alinea_id IS ?';
const idImagem=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,239}$/.test(v);
function descrever(rows){
 return rows.filter(r=>idImagem(r.id)&&(r.alinea===null||idImagem(r.alinea))).map(r=>({
  id:r.id,alinea:r.alinea,tipo:r.tipo,mime:r.mime,
  alt:typeof r.alt==='string'&&r.alt.length<=512&&!/[\x00-\x1f\x7f]/.test(r.alt)?limpar(r.alt):null}));
}
async function lerPNG(r){
 // D1 devolve BLOB como array de bytes. O shim local também aceita Uint8Array.
 const b=r.dados;
 if(!(Array.isArray(b)||b instanceof Uint8Array)||!Number.isSafeInteger(r.tamanho_bytes)||r.tamanho_bytes!==b.length||
   b.length<45||b.length>2097152||typeof r.sha256!=='string'||!/^[0-9a-f]{64}$/.test(r.sha256))throw erro(404);
 const bytes=b instanceof Uint8Array?b:Uint8Array.from(b),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const w=v.getUint32(16),h=v.getUint32(20);
 if(v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||v.getUint32(8)!==13||v.getUint32(12)!==0x49484452||
    !w||!h||w>8192||h>8192||w*h>16000000||v.getUint32(b.length-12)!==0||v.getUint32(b.length-8)!==0x49454e44)throw erro(404);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==r.sha256)throw erro(404);
 return bytes;
}
const TABELA_RESP="SELECT type FROM sqlite_master WHERE name='respostas'";
const OPCOES='SELECT rotulo,texto FROM alternativas WHERE questao_id=? ORDER BY rotulo';
const atualOpcional=m=>m.tipo_representacao==='CONDICIONAL_HOLD'?'SELECT rotulo,texto FROM alternativas WHERE questao_id=? AND 0':OPCOES;
const SOL_FLAG='(solucao IS NOT NULL OR erro_comum IS NOT NULL) resolucao_disponivel';
const RESPOSTA_SQL=`SELECT r.tipo,r.letra,r.opcoes_sha256,
  CASE WHEN r.tipo='${R_PUBLICADA}' AND json_valid(r.autoridade_json) THEN
   CASE WHEN json_extract(r.autoridade_json,'$.validade')='PRELIMINAR_NAO_DEFINITIVA' THEN 1 ELSE 0 END ELSE 0 END preliminar
  FROM respostas r WHERE `+R_PRED;
const selecionar=(obj,cols)=>proj(Object.fromEntries(cols.map(k=>[k,obj[k]])));
const metaSafe=m=>selecionar(m,COL_META);
const opcoesRaw=rows=>rows.map(o=>({rotulo:o.rotulo,texto:o.texto}));
const req=(sql,...args)=>({sql,args});
function uma(rows,necessaria=true){
 if(rows.length>1)throw erro(409);
 if(!rows.length){if(necessaria)throw erro(404);return null;}
 return rows[0];
}
function gates(rows){if(uma(rows).n!==0)throw erro(409);}
async function digestOpcoes(opcoes){
 const bytes=new TextEncoder().encode(JSON.stringify(opcoes));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
}
async function respostaCompat(m,opcoes,row){
 const tipo=tipoResposta(m);
 if(!tipo||!row||!opcoesRespostaValidas(m,tipo,opcoes))return false;
 // Vínculo à lista atual, mesma serialização do leitor local/escritor.
 return tipo!==R_AUTORAL||row.opcoes_sha256===await digestOpcoes(opcoes);
}

// O chamador injeta exclusivamente o binding D1 do snapshot privado já autorizado.
// O importador usa geração selada; nenhuma outra rota/escritor pode alterá-la.
// D1 batch fornece a mesma transação de leitura para corpo/opções/autoridade atuais.
export function criarConsultaBancoPrivadoD1(db){
 if(!db||typeof db.prepare!=='function'||typeof db.batch!=='function')throw erro(409);
 async function ler(comandos){
  const statements=comandos.map(({sql,args})=>{const p=db.prepare(sql);return args.length?p.bind(...args):p;});
  const resultados=await db.batch(statements);
  if(!Array.isArray(resultados)||resultados.length!==comandos.length||resultados.some(r=>r?.success!==true||!Array.isArray(r.results)))throw erro(409);
  return resultados.map(r=>r.results);
 }
 const gate=()=>req(GATES,...TIPOS);
 async function listar(p){
  const {where,args,q,offset,limite}=filtroBase(p),w=where.join(' AND ');
  const cmds=[gate(),...FILTROS.map(k=>{
   const expr=k==='disciplina'?DISC_FACETA:k;
   return req('SELECT DISTINCT '+expr+' valor FROM v_questoes WHERE '+COND+' AND '+k+" IS NOT NULL AND "+k+"<>'' ORDER BY valor");
  })];
  if(q){
   // D1 não registra a UDF Node busca_normalizada. Avalia a MESMA chave
   // de metadados em JS (Unicode NFD), só após filtros SQL; nunca texto/solução.
   // Excesso explícito em vez de paginação incompleta ou total inventado.
   cmds.push(req('SELECT '+META+', ('+CHAVE_BUSCA+') busca_chave FROM v_questoes WHERE '+w+' ORDER BY '+ORDEM+' LIMIT ?',...args,LIM_BUSCA+1));
  }else{
   cmds.push(req('SELECT count(*) n FROM v_questoes WHERE '+w,...args),req('SELECT '+META+' FROM v_questoes WHERE '+w+' ORDER BY '+ORDEM+' LIMIT ? OFFSET ?',...args,limite,offset));
  }
  const [g,...rest]=await ler(cmds);gates(g);
  const facetas=Object.fromEntries(FILTROS.map((k,i)=>[k,rest[i].map(o=>limpar(o.valor))]));
  const pagina=rest.slice(FILTROS.length);
  if(q){
   const [linhas]=pagina;
   if(linhas.length>LIM_BUSCA)throw erro(409);
   const matches=linhas.filter(o=>normal(o.busca_chave).includes(q)||
     ((q==='arte'||q==='artes')&&o.exame==='ENEM'&&(o.disciplina==='Arte'||o.disciplina==='Artes')));
   return {total:matches.length,limite,offset,facetas,linhas:matches.slice(offset,offset+limite).map(metaSafe)};
  }
  return {total:uma(pagina[0]).n,limite,offset,facetas,linhas:pagina[1].map(metaSafe)};
 }
 async function contexto(id,comMidia=false){
  const [g,metas,tabelas,mt=[]]=await ler([gate(),req(META_ID,id),req(TABELA_RESP),...(comMidia?[req(MIDIA_TABELA)]:[])]);
  gates(g);
  const m=uma(metas),t=uma(tabelas,false),img=uma(mt,false);
  if((t&&t.type!=='table')||(img&&img.type!=='table'))throw erro(409);
  return {m,tabela:!!t,midia:!!img};
 }
 function mesmos(rows,m){
  const atual=uma(rows);
  if(atual.tipo_representacao!==m.tipo_representacao||atual.prova_id!==m.prova_id)throw erro(409);
  return atual;
 }
 function respostaCmd(m,tabela,revelar){
  const tipo=tipoResposta(m);
  if(!tabela||!tipo)return null;
  // Ficha recebe somente existência + digest interno; jamais SELECT da letra.
  return req(revelar?RESPOSTA_SQL:'SELECT r.opcoes_sha256 FROM respostas r WHERE '+R_PRED,m.id,tipo,m.tipo_representacao,null,null);
 }
 async function detalhe(p){
  valida(p,['acao','id']);
  const {m,tabela,midia}=await contexto(idExato(p.get('id')),true),id=m.id;
  const vazio=Object.fromEntries(TEXTOS.map(k=>[k,null]));
  if(!COM_CORPO.has(m.tipo_representacao))return {questao:metaSafe(m),...vazio,alternativas:[],alineas:[],imagens:[],resolucao_disponivel:false};
  const rc=respostaCmd(m,tabela,false);
  const [ms,aps,opts,children,...rest]=await ler([
   req(META_ID,id),
   req('SELECT '+TEXTOS.join(',')+','+SOL_FLAG+' FROM questoes WHERE id=?',id),
   req(atualOpcional(m),id),
   req('SELECT id,rotulo,'+TEXTOS.join(',')+','+SOL_FLAG+' FROM alineas WHERE questao_id=? ORDER BY rotulo,id',id),
   ...(rc?[rc]:[]),...(midia?[req(IMG_LIST,id)]:[])
  ]);
  const atual=mesmos(ms,m),a=uma(aps),opcoes=opcoesRaw(opts);
  const temResp=await respostaCompat(atual,opcoes,rc?uma(rest[0],false):null);
  return {questao:metaSafe(atual),...selecionar(a,TEXTOS),resolucao_disponivel:!!a.resolucao_disponivel||temResp,
    alternativas:atual.tipo_representacao==='CONDICIONAL_HOLD'?[]:opcoes.map(proj),
    alineas:children.map(x=>({...selecionar(x,['id','rotulo',...TEXTOS]),resolucao_disponivel:!!x.resolucao_disponivel})),
    imagens:midia?descrever(rest[rc?1:0]):[]};
 }
 async function imagem(p){
  valida(p,['acao','id','imagem','escopo','alinea']);
  const id=idExato(p.get('id')),i=p.get('imagem'),a=p.get('alinea');
  if(!idImagem(i)||(a!==null&&!idImagem(a))||p.get('escopo')!=='enunciado')throw erro(400);
  const {m,midia}=await contexto(id,true);
  if(!midia||!COM_CORPO.has(m.tipo_representacao))throw erro(404);
  const [ms,rows]=await ler([req(META_ID,id),req(IMG_ONE,id,i,a)]);
  mesmos(ms,m);
  return lerPNG(uma(rows));
 }
 async function resolucao(p){
  valida(p,['acao','id','alinea']);
  const {m,tabela}=await contexto(idExato(p.get('id')));
  if(!COM_CORPO.has(m.tipo_representacao))throw erro(404);
  const a=p.get('alinea')===null?null:idExato(p.get('alinea'));
  const rc=a===null?respostaCmd(m,tabela,true):null;
  const [ms,sol,opts=[],rs=[]]=await ler([
   req(META_ID,m.id),
   a===null?req('SELECT solucao,erro_comum FROM questoes WHERE id=?',m.id):
    req('SELECT solucao,erro_comum FROM alineas WHERE questao_id=? AND id=?',m.id,a),
   ...(rc?[req(OPCOES,m.id),rc]:[])
  ]);
  const atual=mesmos(ms,m),o=uma(sol),r=uma(rs,false),opcoes=opcoesRaw(opts);
  const resposta=await respostaCompat(atual,opcoes,r)?{tipo:r.tipo,letra:r.letra,
   validade:r.tipo===R_PUBLICADA&&r.preliminar===1?'PRELIMINAR_NAO_DEFINITIVA':R_VALIDIDADE[r.tipo]}:null;
  if(!o.solucao&&!o.erro_comum&&!resposta)throw erro(404);
  return {id:atual.id,alinea:a,...selecionar(o,['solucao','erro_comum']),imagens:[],resposta};
 }
 return async p=>{
  const a=p.get('acao');
  if(a==='listar')return listar(p);
  if(a==='detalhe')return detalhe(p);
  if(a==='resolucao')return resolucao(p);
  if(a==='imagem')return imagem(p);
  // Sem fallback a PDF, URL ou storage.
  throw erro(400);
 };
}
