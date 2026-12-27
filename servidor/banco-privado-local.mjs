// Consulta editorial local do banco canônico. Nunca é uma API pública/aluno.
// O arquivo SQLite é escolhido explicitamente pelo operador e não é servido.
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HOST='127.0.0.1', MODO='consulta-editorial-privada';
const TIPOS=Object.freeze(['FATUAL_HOLD','PEDAGOGIA_HOLD_SEM_ENUNCIADO','CONDICIONAL_HOLD',
  'META_HOLD','VISUAL_HOLD','ANULADA_HOLD','TEXTO_PRIVADO_HOLD_DECLARADO']);
const FILTROS=Object.freeze(['exame','edicao','fase','dia','variante','disciplina','tipo_representacao']);
const META='id, prova_id, exame, edicao, ano_aplicacao, data_aplicacao, fase, dia, variante, area, grupo, posicao, idioma, disciplina, tema, habilidade, estado_origem, tipo_representacao';
const COND='publicado=0 AND treino=0 AND pontuavel=0 AND qa_liberacao=0';
const COM_CORPO=new Set(['FATUAL_HOLD','PEDAGOGIA_HOLD_SEM_ENUNCIADO','CONDICIONAL_HOLD','TEXTO_PRIVADO_HOLD_DECLARADO']);
const TEXTOS=['prompt','como_comecar','dica1','dica2'];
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

// Uma única leitura SQL parametrizada por operação. Sem SELECT * e sem
// acessar fontes, chaves, imagens, notas ou JSONs de custódia.
export function criarConsultaBancoPrivado(db) {
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');
  db.function('busca_normalizada',{deterministic:true},normal);
  const checagem=db.prepare('SELECT COUNT(*) n FROM v_questoes WHERE NOT ('+COND+') OR publicado IS NULL OR treino IS NULL OR pontuavel IS NULL OR qa_liberacao IS NULL OR tipo_representacao IS NULL OR tipo_representacao NOT IN ('+TIPOS.map(()=>'?').join(',')+')').get(...TIPOS);
  if(checagem.n!==0)throw erro(409);
  const facetas=Object.fromEntries(FILTROS.map(k=>[k,db.prepare('SELECT DISTINCT '+k+' valor FROM v_questoes WHERE '+COND+' AND '+k+' IS NOT NULL AND '+k+"<>'' ORDER BY "+k).all().map(o=>limpar(o.valor))]));
  const metaId=db.prepare('SELECT '+META+' FROM v_questoes WHERE '+COND+' AND id=?');
  const lerMeta=id=>{const o=metaId.get(id);if(!o)throw erro(404);return o;};
  function listar(p) {
    valida(p,['acao','q','offset',...FILTROS]);
    const args=[], where=[COND];
    for(const k of FILTROS) {
      const v=p.get(k);
      if(v!==null&&v!=='') {
        if(['edicao','fase','dia'].includes(k))args.push(inteiro(v,0,9999));
        else args.push(v);
        where.push(k+'=?');
      }
    }
    const q=normal(p.get('q')).trim();
    if(q){
      where.push("instr(busca_normalizada(coalesce(exame,'')||' '||coalesce(edicao,'')||' '||coalesce(variante,'')||' '||coalesce(posicao,'')||' '||coalesce(idioma,'')||' '||coalesce(disciplina,'')||' '||coalesce(tema,'')||' '||coalesce(habilidade,'')||' '||coalesce(grupo,'')||' '||id),?)>0");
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
    if(!pode)return {questao:proj(m),...vazio,alternativas:[],alineas:[],resolucao_disponivel:false};
    const apoio=db.prepare('SELECT '+TEXTOS.join(',')+', (solucao IS NOT NULL OR erro_comum IS NOT NULL) resolucao_disponivel FROM questoes WHERE id=?').get(id);
    const alternativas=m.tipo_representacao==='CONDICIONAL_HOLD'?[]:db.prepare('SELECT rotulo,texto FROM alternativas WHERE questao_id=? ORDER BY rotulo').all(id).map(proj);
    const alineas=db.prepare('SELECT id,rotulo,'+TEXTOS.join(',')+', (solucao IS NOT NULL OR erro_comum IS NOT NULL) resolucao_disponivel FROM alineas WHERE questao_id=? ORDER BY rotulo,id').all(id).map(x=>({...proj(x),resolucao_disponivel:!!x.resolucao_disponivel}));
    return {questao:proj(m),...proj(apoio),resolucao_disponivel:!!apoio.resolucao_disponivel,alternativas,alineas};
  }
  function resolucao(p) {
    valida(p,['acao','id','alinea']);
    const m=lerMeta(idExato(p.get('id')));
    if(!COM_CORPO.has(m.tipo_representacao))throw erro(404);
    const a=p.get('alinea');
    const o=a===null?db.prepare('SELECT solucao,erro_comum FROM questoes WHERE id=?').get(m.id):
      db.prepare('SELECT solucao,erro_comum FROM alineas WHERE questao_id=? AND id=?').get(m.id,idExato(a));
    if(!o||(!o.solucao&&!o.erro_comum))throw erro(404);
    return {id:m.id,alinea:a,...proj(o)};
  }
  return p=>{
    const a=p.get('acao');
    if(a==='listar')return listar(p);
    if(a==='detalhe')return detalhe(p);
    if(a==='resolucao')return resolucao(p);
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
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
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
    try{return json(200,consulta(new URL(req.url,'http://'+host).searchParams));}
    catch(e){return json([400,404,409].includes(e?.status)?e.status:500,{erro:'consulta_indisponivel'});}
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
