// Consulta editorial local do banco canônico. Nunca é uma API pública/aluno.
// O arquivo SQLite é escolhido explicitamente pelo operador e não é servido.
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HOST='127.0.0.1', MODO='consulta-editorial-privada';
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
// Apenas bytes selecionados no próprio banco privado e já classificados pelo escritor.
const LIM_PNG=8*1024*1024,LIM_SVG=256*1024;
const TIPO_FICHA=['ENUNCIADO_RASTER_PRIVADO','FIGURA_PARCIAL_PRIVADA'];
const TIPO_SOL=['SVG_AUTORAL_RESOLUCAO'];
const IMG_RESPOSTA=Symbol('imagem-local');
const PNG_MAGIC=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
const IMG_PRED=`i.publicado=0 AND i.treino=0 AND i.pontuavel=0 AND
  ((i.tipo IN ('ENUNCIADO_RASTER_PRIVADO','FIGURA_PARCIAL_PRIVADA') AND i.mime='image/png' AND i.tamanho_bytes BETWEEN 1 AND ${LIM_PNG})
   OR (i.tipo='SVG_AUTORAL_RESOLUCAO' AND i.mime='image/svg+xml' AND i.tamanho_bytes BETWEEN 1 AND ${LIM_SVG}))
  AND id_midia_valido(i.id)=1 AND (i.alinea_id IS NULL OR (id_midia_valido(i.alinea_id)=1 AND EXISTS(SELECT 1 FROM alineas a WHERE a.id=i.alinea_id AND a.questao_id=i.questao_id)))`;
const svgTags=new Set(['svg','g','path','rect','circle','ellipse','line','polyline','polygon','text','tspan','title','desc','defs','marker','clipPath']);
function svgLocalInerte(dados) {
  // Defesa adicional do leitor. O importador já aceita apenas SVG autoral saneado.
  // Subconjunto conservador: nada de DTD, entidades numéricas, imagem/link, script,
  // CSS externo, URL ou elemento fora da lista. Não é renderizado como DOM inline.
  let x;try{x=new TextDecoder('utf-8',{fatal:true}).decode(dados).trim();}catch{return false;}
  if(!/^<svg(?:\s|>)/.test(x)||!/<\/svg\s*>$/.test(x)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x)||
     /<\s*[!?]|&(?!(?:amp|lt|gt|apos|quot);)|(?:^|[\s:])(?:on[\w-]+|href|src)\s*=|@import|javascript\s*:|data\s*:/i.test(x)||x.includes('\\')||/url\s*\(/i.test(x.replace(/url\(#[A-Za-z_][A-Za-z0-9_.-]*\)/gi,'')))return false;
  const tags=x.match(/<[^<>]*>/g)??[];
  if(!tags.length||x.replace(/<[^<>]*>/g,'').includes('<'))return false;
  for(const t of tags){
    const m=/^<\/?([A-Za-z][A-Za-z0-9]*)(?=[\s/>])/.exec(t);
    if(!m||!svgTags.has(m[1]))return false;
  }
  return true;
}
function pngLocal(dados) {
  if(dados.length<45||!dados.subarray(0,8).equals(PNG_MAGIC)||dados.readUInt32BE(8)!==13||dados.toString('ascii',12,16)!=='IHDR')return false;
  const w=dados.readUInt32BE(16),h=dados.readUInt32BE(20);
  return w>0&&h>0&&w<=8192&&h<=8192&&w*h<=16000000&&dados.readUInt32BE(dados.length-12)===0&&dados.toString('ascii',dados.length-8,dados.length-4)==='IEND';
}
function bytesImagem(row) {
  if(!row||!Number.isSafeInteger(row.tamanho_bytes)||!(row.dados instanceof Uint8Array)||
     row.dados.byteLength!==row.tamanho_bytes||!/^([0-9a-f]{64})$/.test(row.sha256??''))throw erro(404);
  const dados=Buffer.from(row.dados);
  if(createHash('sha256').update(dados).digest('hex')!==row.sha256)throw erro(404);
  if(row.mime==='image/png'&&dados.length<=LIM_PNG&&pngLocal(dados))return {[IMG_RESPOSTA]:true,mime:row.mime,dados};
  if(row.mime==='image/svg+xml'&&dados.length<=LIM_SVG&&svgLocalInerte(dados))return {[IMG_RESPOSTA]:true,mime:row.mime,dados};
  throw erro(404);
}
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
const idMidiaValido=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,239}$/.test(v);
const idMidia=v=>{if(!idMidiaValido(v))throw erro(400);return v;};

// Uma única leitura SQL parametrizada por operação. Sem SELECT * e sem
// acessar fontes, chaves, notas ou JSONs de custódia. A imagem é lida por ID e escopo exatos, em ação própria.
export function criarConsultaBancoPrivado(db) {
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');
  db.function('busca_normalizada',{deterministic:true},normal);
  db.function('id_midia_valido',{deterministic:true},v=>idMidiaValido(v)?1:0);
  const checagem=db.prepare('SELECT COUNT(*) n FROM v_questoes WHERE NOT ('+COND+') OR publicado IS NULL OR treino IS NULL OR pontuavel IS NULL OR qa_liberacao IS NULL OR tipo_representacao IS NULL OR tipo_representacao NOT IN ('+TIPOS.map(()=>'?').join(',')+')').get(...TIPOS);
  if(checagem.n!==0)throw erro(409);
  const facetas=Object.fromEntries(FILTROS.map(k=>{
    const expr=k==='disciplina'?DISC_FACETA:k;
    return [k,db.prepare('SELECT DISTINCT '+expr+' valor FROM v_questoes WHERE '+COND+' AND '+k+' IS NOT NULL AND '+k+"<>'' ORDER BY valor").all().map(o=>limpar(o.valor))];
  }));
  const metaId=db.prepare('SELECT '+META+' FROM v_questoes WHERE '+COND+' AND id=?');
  const lerMeta=id=>{const o=metaId.get(id);if(!o)throw erro(404);return o;};
  // Instantâneos anteriores podem não ter imagens; a consulta textual permanece igual.
  const tabelaImg=db.prepare("SELECT type FROM sqlite_master WHERE name='imagens'").get();
  if(tabelaImg&&tabelaImg.type!=='table')throw erro(409);
  const imagensDisponiveis=!!tabelaImg;
  const colImg='i.id,i.alinea_id alinea,i.tipo,i.mime,i.alt';
  const whereImg=' FROM imagens i WHERE '+IMG_PRED+' AND i.questao_id=? AND ';
  const sqlFicha=imagensDisponiveis?db.prepare('SELECT '+colImg+whereImg+'i.tipo IN (?,?) ORDER BY i.alinea_id,i.tipo,i.id'):null;
  const sqlSol=imagensDisponiveis?db.prepare('SELECT '+colImg+whereImg+'i.tipo=? AND i.alinea_id IS ? ORDER BY i.id'):null;
  const sqlTemSol=imagensDisponiveis?db.prepare('SELECT 1'+whereImg+'i.tipo=? AND i.alinea_id IS ? LIMIT 1'):null;
  // Só o alvo explícito é lido como BLOB. O limite e o tamanho real são verificados no SQL antes da cópia para JS.
  const sqlImg=imagensDisponiveis?db.prepare('SELECT i.mime,i.sha256,i.tamanho_bytes,i.dados'+whereImg+
    'i.id=? AND i.alinea_id IS ? AND i.tipo IN (?,?) AND typeof(i.dados)=\'blob\' AND length(i.dados)=i.tamanho_bytes'):null;
  function descritores(linhas) {
    return linhas.filter(r=>idMidiaValido(r.id)&&(r.alinea===null||idMidiaValido(r.alinea))).map(r=>({id:r.id,alinea:r.alinea,tipo:r.tipo,mime:r.mime,
      alt:typeof r.alt==='string'&&r.alt.length<=512&&!/[\x00-\x1f\x7f]/.test(r.alt)?limpar(r.alt):null}));
  }
  const fichaImagens=id=>descritores(sqlFicha?.all(id,...TIPO_FICHA)??[]);
  const solImagens=(id,a)=>descritores(sqlSol?.all(id,...TIPO_SOL,a)??[]);
  const temSol=(id,a)=>!!sqlTemSol?.get(id,...TIPO_SOL,a);
  const tabelaResp=db.prepare("SELECT type FROM sqlite_master WHERE name='respostas'").get();
  if(tabelaResp&&tabelaResp.type!=='table')throw erro(409);
  const sqlTemResp=tabelaResp?db.prepare('SELECT 1 FROM respostas r WHERE '+R_PRED+' LIMIT 1'):null;
  const sqlResp=tabelaResp?db.prepare(`SELECT r.tipo,r.letra,
    CASE WHEN r.tipo='${R_PUBLICADA}' AND json_valid(r.autoridade_json) THEN
      CASE WHEN json_extract(r.autoridade_json,'$.validade')='PRELIMINAR_NAO_DEFINITIVA' THEN 1 ELSE 0 END ELSE 0 END preliminar
    FROM respostas r WHERE `+R_PRED):null;
  const sqlOpcResp=tabelaResp?db.prepare('SELECT rotulo,texto FROM alternativas WHERE questao_id=? ORDER BY rotulo'):null;
  function contextoResposta(m){
    const tipo=tipoResposta(m);
    if(!tipo||!sqlResp)return null;
    // Mantém a opção própria presa à lista atual; não usa textos sanitizados ou ordem de exibição.
    const opcoes=sqlOpcResp.all(m.id).map(o=>({rotulo:o.rotulo,texto:o.texto}));
    if(new Set(opcoes.map(o=>o.rotulo)).size!==opcoes.length||
      !opcoes.every(o=>/^[A-E]$/.test(o.rotulo)&&typeof o.texto==='string'))return null;
    if(tipo===R_AUTORAL&&opcoes.length<2)return null;
    if(m.tipo_representacao==='TEXTO_PRIVADO_HOLD_DECLARADO'&&!opcoes.length)return null;
    const digest=tipo===R_AUTORAL?createHash('sha256').update(JSON.stringify(opcoes),'utf8').digest('hex'):null;
    return [m.id,tipo,m.tipo_representacao,digest,digest];
  }
  // Para a ficha, só uma existência compatível, nunca recuperar o conteúdo da letra.
  const temResp=m=>{const args=contextoResposta(m);return !!(args&&sqlTemResp.get(...args));};
  function lerResposta(m){
    const args=contextoResposta(m);if(!args)return null;
    const r=sqlResp.get(...args);
    return r?{tipo:r.tipo,letra:r.letra,validade:r.tipo===R_PUBLICADA&&r.preliminar===1?'PRELIMINAR_NAO_DEFINITIVA':R_VALIDIDADE[r.tipo]}:null;
  }
  function imagem(p){
    valida(p,['acao','id','imagem','escopo','alinea']);
    const m=lerMeta(idExato(p.get('id')));
    if(!COM_CORPO.has(m.tipo_representacao))throw erro(404);
    const escopo=p.get('escopo'), i=idMidia(p.get('imagem')), a=p.get('alinea')===null?null:idMidia(p.get('alinea'));
    if(escopo!=='enunciado'&&escopo!=='resolucao')throw erro(400);
    if(!sqlImg)throw erro(404);
    const tipos=escopo==='enunciado'?TIPO_FICHA:[...TIPO_SOL,...TIPO_SOL];
    return bytesImagem(sqlImg.get(m.id,i,a,...tipos));
  }
  function listar(p) {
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
    const q=normal(p.get('q')).trim();
    if(q){
      const busca="instr(busca_normalizada(coalesce(exame,'')||' '||coalesce(edicao,'')||' '||coalesce(variante,'')||' '||coalesce(posicao,'')||' '||coalesce(idioma,'')||' '||coalesce(disciplina,'')||' '||coalesce(tema,'')||' '||coalesce(habilidade,'')||' '||coalesce(grupo,'')||' '||id),?)>0";
      where.push(q==='arte'||q==='artes'?'('+busca+' OR ('+ARTE_ENEM+'))':busca);
      args.push(q);
    }
    const offset=inteiro(p.get('offset'),0,1000000), limite=24, w=where.join(' AND ');
    const total=db.prepare('SELECT count(*) n FROM v_questoes WHERE '+w).get(...args).n;
    const linhas=db.prepare('SELECT '+META+' FROM v_questoes WHERE '+w+' ORDER BY exame,edicao DESC,fase,dia,variante,prova_id,posicao,idioma,id LIMIT ? OFFSET ?').all(...args,limite,offset).map(proj);
    return {total,limite,offset,facetas,linhas};
  }
  function detalhe(p) {
    valida(p,['acao','id']);
    const m=lerMeta(idExato(p.get('id'))), id=m.id;
    // Documental e anulação não são exercícios, mesmo se a tabela guarda material.
    const pode=COM_CORPO.has(m.tipo_representacao);
    const vazio=Object.fromEntries(TEXTOS.map(k=>[k,null]));
    if(!pode)return {questao:proj(m),...vazio,alternativas:[],alineas:[],imagens:[],resolucao_disponivel:false};
    const apoio=db.prepare('SELECT '+TEXTOS.join(',')+', (solucao IS NOT NULL OR erro_comum IS NOT NULL) resolucao_disponivel FROM questoes WHERE id=?').get(id);
    const alternativas=m.tipo_representacao==='CONDICIONAL_HOLD'?[]:db.prepare('SELECT rotulo,texto FROM alternativas WHERE questao_id=? ORDER BY rotulo').all(id).map(proj);
    const alineas=db.prepare('SELECT id,rotulo,'+TEXTOS.join(',')+', (solucao IS NOT NULL OR erro_comum IS NOT NULL) resolucao_disponivel FROM alineas WHERE questao_id=? ORDER BY rotulo,id').all(id)
      .map(x=>({...proj(x),resolucao_disponivel:!!x.resolucao_disponivel||temSol(id,x.id)}));
    return {questao:proj(m),...proj(apoio),resolucao_disponivel:!!apoio.resolucao_disponivel||temSol(id,null)||temResp(m),
      alternativas,alineas,imagens:fichaImagens(id)};
  }
  function resolucao(p) {
    valida(p,['acao','id','alinea']);
    const m=lerMeta(idExato(p.get('id')));
    if(!COM_CORPO.has(m.tipo_representacao))throw erro(404);
    const a=p.get('alinea');
    const o=a===null?db.prepare('SELECT solucao,erro_comum FROM questoes WHERE id=?').get(m.id):
      db.prepare('SELECT solucao,erro_comum FROM alineas WHERE questao_id=? AND id=?').get(m.id,idExato(a));
    if(!o)throw erro(404);
    const imagens=solImagens(m.id,a);
    // A leitura do conteúdo de resposta acontece exclusivamente nesta ação, para a questão-pai.
    const resposta=a===null?lerResposta(m):null;
    if(!o.solucao&&!o.erro_comum&&!imagens.length&&!resposta)throw erro(404);
    return {id:m.id,alinea:a,...proj(o),imagens,resposta};
  }
  return p=>{
    const a=p.get('acao');
    if(a==='listar')return listar(p);
    if(a==='detalhe')return detalhe(p);
    if(a==='resolucao')return resolucao(p);
    if(a==='imagem')return imagem(p);
    throw erro(400);
  };
}

const ASSETS=[
 'index.html','app.js','boot.js','demo.js','state.js','workspace.js','practice.js','report.js',
 'ui.js','plano-semanal.js','plano-ui.js','acervo.js','acervo-indice.js','acervo-provao-indice.js',
 'acervo-enem.json','acervo-provao.json','style.css','motion.css','acervo.css',
 'assets/icons.svg','assets/miolo.svg','assets/studio.svg','assets/inter.woff2','assets/plus-jakarta-sans.woff2'
];
const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':/\.m?js$/.test(p)?'text/javascript; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.json')?'application/json; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex,nofollow',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
 'Referrer-Policy':'no-referrer'};
function assets(repo) {
 const a=new Map(ASSETS.map(p=>['/'+p,{dados:readFileSync(resolve(repo,'prepara',p)),mime:mime(p)}]));
 a.set('/',a.get('/index.html'));
 a.set('/boot.js',{dados:Buffer.from("export const montarTreinoFixture=null;\nexport { montarBancoPrivado } from './banco-privado-client.mjs';\n"),mime:mime('boot.js')});
 a.set('/banco-privado-client.mjs',{dados:readFileSync(resolve(repo,'servidor/banco-privado-client.mjs')),mime:mime('x.mjs')});
 return a;
}
export function criarHandlerBancoPrivado({consulta,arquivos,host}) {
 return (req,res)=>{
  function json(status,v){res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(v));}
  const h=req.headers, {host:hosts,origin:origens}=req.headersDistinct;
  if(hosts?.length!==1||hosts[0]!==host||(origens!==undefined&&(origens.length!==1||origens[0]!=='http://'+host))||
     h.authorization!=null||h.cookie!=null||h['proxy-authorization']!=null||h['transfer-encoding']!=null||Number(h['content-length']??0)!==0)
    return json(400,{erro:'pedido_invalido'});
  if(req.method!=='GET'&&req.method!=='HEAD'){res.setHeader('Allow','GET, HEAD');return json(405,{erro:'somente_consulta'});}
  if(typeof req.url!=='string'||req.url.length>4096)return json(400,{erro:'pedido_invalido'});
  if(req.url.split('?',1)[0]==='/api/banco-privado'){
    if(req.method!=='GET'||h['x-prepara-consulta']!=='1'||(h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin'))
      return json(403,{erro:'consulta_local'});
    try{
      const v=consulta(new URL(req.url,'http://'+host).searchParams);
      if(v?.[IMG_RESPOSTA]===true){
        // Instância de imagem, nunca HTML/SVG inserido no DOM nem nome de arquivo/URL de fonte.
        res.writeHead(200,{...headers,'Content-Type':v.mime,'Content-Length':v.dados.length,'Content-Disposition':'inline',
          'Content-Security-Policy':"sandbox; default-src 'none'; style-src 'unsafe-inline'"});
        return res.end(v.dados);
      }
      return json(200,v);
    }catch(e){return json([400,404,409].includes(e?.status)?e.status:500,{erro:'consulta_indisponivel'});}
  }
  const a=arquivos.get(req.url);
  if(!a)return json(404,{erro:'rota_indisponivel'});
  res.writeHead(200,{...headers,'Content-Type':a.mime});res.end(req.method==='HEAD'?undefined:a.dados);
 };
}
export async function iniciarBancoPrivado({arquivo,repo,modo,porta=0}) {
 if(modo!==MODO||typeof arquivo!=='string'||!Number.isSafeInteger(porta)||porta<0||porta>65535)throw erro(400);
 const st=lstatSync(arquivo);
 if(!st.isFile()||st.nlink!==1||(st.mode&0o077)!==0||(typeof process.getuid==='function'&&st.uid!==process.getuid()))throw erro(400);
 const arquivos=assets(repo);
 const db=new DatabaseSync(arquivo,{readOnly:true,allowExtension:false});
 let server;
 try{
  const consulta=criarConsultaBancoPrivado(db);
  server=createServer({maxHeaderSize:8192,requestTimeout:10000,headersTimeout:10000});
  server.on('request',(req,res)=>criarHandlerBancoPrivado({consulta,arquivos,host:HOST+':'+server.address().port})(req,res));
  server.listen(porta,HOST);await once(server,'listening');
 }catch(e){if(server?.listening)server.close();db.close();throw e;}
 let fechado=false;
 return {url:'http://'+HOST+':'+server.address().port+'/#questoes/banco',async fechar(){if(fechado)return;fechado=true;const done=new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));server.closeAllConnections();try{await done;}finally{db.close();}}};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.length!==3)throw erro(400);
  const lab=await iniciarBancoPrivado({arquivo:resolve(process.argv[2]),repo:resolve(dirname(fileURLToPath(import.meta.url)),'..'),modo:MODO});
  process.once('SIGTERM',()=>lab.fechar());process.once('SIGINT',()=>lab.fechar());
  console.log(lab.url);
 }catch{console.error('Banco privado indisponível. Informe um SQLite canônico local, de acesso exclusivo, e confira a versão do Node.');process.exitCode=1;}
}
