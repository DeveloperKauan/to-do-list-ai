// Homologação exclusiva em loopback. Não montar em produção, nem com dados reais.
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';

const fixtures = Object.freeze({
  foto: { arquivo:'folha-sintetica.png', tipo:'image/png', hash:'9f2769b24ba0de1d67c628a5d9cbd4f67bee9d4a20887347ae70200353c5b592' },
  pdf: { arquivo:'folha-sintetica.pdf', tipo:'application/pdf', hash:'4b7097b2a128ed56e9b8032312d1ba9424f85b4963a40fb470117604a352c926' },
});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const rubricas = new Set(['Argumentação','Coesão','Proposta de intervenção']);
const limiteArquivo = 128 * 1024;
const base = '/api/redacao';
const cookie = 'prepara_red_local';
const noCache = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'DENY'};
class Falha extends Error { constructor(status,codigo) {super(codigo); this.status=status;} }
const falhar = (status,codigo) => { throw new Falha(status,codigo); };
const conferir = cond => { if (!cond) falhar(400,'pedido_invalido'); };
const inalterada = () => falhar(404,'redacao_indisponivel');
const agora = () => new Date().toISOString();
const vista = ({recibo,formato,criada,publicada,criterio,comentario}) => ({
  recibo,formato,recebidaEm:criada,estado:publicada ? 'corrigida' : 'aguarda_revisao',
  devolutiva:publicada ? {criterio,comentario,publicadaEm:publicada} : null
});
const apenas = (obj,...chaves) => conferir(obj && typeof obj === 'object' && !Array.isArray(obj)
  && Object.keys(obj).length === chaves.length && chaves.every(c=>Object.hasOwn(obj,c)));
const cookieValor = (valor,max = '') => cookie+'='+valor+'; Path='+base+'; HttpOnly; SameSite=Strict'+max;

async function corpo(req, max) {
  if (req.headers['content-encoding'] && req.headers['content-encoding']!=='identity') falhar(415,'formato_invalido');
  if (+req.headers['content-length']>max) falhar(413,'arquivo_grande');
  return new Promise((resolve,reject)=>{
    let tamanho=0; const partes=[];
    req.on('data',chunk=>{
      tamanho+=chunk.length;
      if (tamanho>max) {partes.length=0; reject(new Falha(413,'arquivo_grande')); return;}
      partes.push(chunk);
    });
    req.on('error',()=>reject(new Falha(400,'pedido_invalido')));
    req.on('end',()=>{if(tamanho<=max) resolve(Buffer.concat(partes,tamanho));});
  });
}
async function json(req) {
  if (req.headers['content-type']!=='application/json') falhar(415,'use_json');
  const raw=await corpo(req,4096);
  try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)); }
  catch { falhar(400,'pedido_invalido'); }
}
function resposta(res,status,tipo,body,extra={}) {
  res.writeHead(status,{...noCache,'Content-Type':tipo,...extra});
  res.end(body);
}
function entregar(res,status,obj,extra) {
  resposta(res,status,'application/json; charset=utf-8',JSON.stringify(obj),extra);
}

function abrirRegistro() {
  const db=new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE redacao (
      recibo TEXT PRIMARY KEY, titular TEXT NOT NULL, operacao TEXT NOT NULL,
      formato TEXT NOT NULL CHECK (formato IN ('foto','pdf')), criada TEXT NOT NULL,
      corretor TEXT, correcao TEXT, criterio TEXT, comentario TEXT, publicada TEXT,
      UNIQUE (titular,operacao), UNIQUE (corretor,correcao),
      CHECK ((publicada IS NULL AND corretor IS NULL AND correcao IS NULL AND criterio IS NULL AND comentario IS NULL)
        OR (publicada IS NOT NULL AND corretor IS NOT NULL AND correcao IS NOT NULL AND criterio IS NOT NULL AND comentario IS NOT NULL))
    ) STRICT;
    -- Marca mínima e efêmera: nenhum recibo antigo, formato, comentário,
    -- conteúdo, identificador de arquivo ou timestamp sobrevivem nela.
    CREATE TABLE redacao_retiradas (
      titular TEXT NOT NULL CHECK (titular IN ('alunoA','alunoB')),
      operacao_envio TEXT NOT NULL CHECK (length(operacao_envio)=36),
      operacao_retirada TEXT NOT NULL CHECK (length(operacao_retirada)=36),
      comprovante TEXT NOT NULL UNIQUE CHECK (length(comprovante)=36),
      corretor TEXT, correcao TEXT CHECK (correcao IS NULL OR length(correcao)=36),
      PRIMARY KEY (titular,operacao_envio), UNIQUE (titular,operacao_retirada),
      UNIQUE (corretor,correcao), CHECK ((corretor IS NULL)=(correcao IS NULL))
    ) STRICT;
    -- Inserir a marca e remover exatamente o registro ativo é uma única
    -- alteração transacional. Sem linha removida, toda a inserção aborta.
    CREATE TRIGGER redacao_retirar_ativa AFTER INSERT ON redacao_retiradas
    BEGIN
      DELETE FROM redacao WHERE titular=NEW.titular AND operacao=NEW.operacao_envio
        AND corretor IS NEW.corretor AND correcao IS NEW.correcao;
      SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'retirada_nao_confirmada') END;
    END;
    CREATE TRIGGER redacao_nao_ressuscitar_envio BEFORE INSERT ON redacao
    WHEN EXISTS(SELECT 1 FROM redacao_retiradas WHERE titular=NEW.titular AND operacao_envio=NEW.operacao)
    BEGIN SELECT RAISE(ABORT,'envio_retirado'); END;
    CREATE TRIGGER redacao_nao_ressuscitar_revisao BEFORE UPDATE OF corretor,correcao ON redacao
    WHEN NEW.correcao IS NOT NULL AND EXISTS(SELECT 1 FROM redacao_retiradas
      WHERE corretor=NEW.corretor AND correcao=NEW.correcao)
    BEGIN SELECT RAISE(ABORT,'revisao_retirada'); END;
    -- SQLite REPLACE pode excluir a linha conflitante sem disparar seu
    -- BEFORE DELETE quando recursive_triggers=OFF. Interceptar TODAS as
    -- chaves únicas antes da resolução de conflito, inclusive REPLACE.
    CREATE TRIGGER redacao_retiradas_sem_colisao BEFORE INSERT ON redacao_retiradas
    WHEN EXISTS(SELECT 1 FROM redacao_retiradas WHERE
      (titular=NEW.titular AND (operacao_envio=NEW.operacao_envio OR operacao_retirada=NEW.operacao_retirada))
      OR comprovante=NEW.comprovante
      OR (NEW.correcao IS NOT NULL AND corretor=NEW.corretor AND correcao=NEW.correcao))
    BEGIN SELECT RAISE(ABORT,'marca_imutavel'); END;
    CREATE TRIGGER redacao_retiradas_sem_edicao BEFORE UPDATE ON redacao_retiradas
    BEGIN SELECT RAISE(ABORT,'marca_imutavel'); END;
    CREATE TRIGGER redacao_retiradas_sem_descarte BEFORE DELETE ON redacao_retiradas
    BEGIN SELECT RAISE(ABORT,'marca_imutavel'); END;`);
  const porOp=db.prepare('SELECT * FROM redacao WHERE titular=? AND operacao=?');
  const porDono=db.prepare('SELECT * FROM redacao WHERE titular=? AND recibo=?');
  const porRecibo=db.prepare('SELECT * FROM redacao WHERE recibo=?');
  const listaDono=db.prepare('SELECT * FROM redacao WHERE titular=? ORDER BY criada DESC, recibo');
  // Home conhece apenas estado; não faz SELECT de comentário, recibo,
  // original ou metadados da redação. Publicada prevalece sobre pendente.
  const resumoDono=db.prepare(`SELECT CASE
    WHEN EXISTS (SELECT 1 FROM redacao WHERE titular=? AND publicada IS NOT NULL)
      THEN 'devolutiva_disponivel'
    WHEN EXISTS (SELECT 1 FROM redacao WHERE titular=? AND publicada IS NULL)
      THEN 'aguardando_revisao'
    ELSE 'sem_envio' END AS estado`);
  const ultimaPublicada=db.prepare(`SELECT criterio,comentario FROM redacao
    WHERE titular=? AND publicada IS NOT NULL ORDER BY publicada DESC,recibo DESC LIMIT 1`);
  const resumo=titular=>resumoDono.get(titular,titular).estado;
  const fila=db.prepare('SELECT * FROM redacao WHERE publicada IS NULL ORDER BY criada, recibo');
  const historico=db.prepare('SELECT * FROM redacao WHERE publicada IS NOT NULL ORDER BY publicada DESC, recibo');
  const porCorrecao=db.prepare('SELECT recibo FROM redacao WHERE corretor=? AND correcao=?');
  const retiradaPorEnvio=db.prepare('SELECT 1 AS retirada FROM redacao_retiradas WHERE titular=? AND operacao_envio=?');
  const retiradaPorOp=db.prepare('SELECT operacao_envio,comprovante FROM redacao_retiradas WHERE titular=? AND operacao_retirada=?');
  const retiradaPorCorrecao=db.prepare('SELECT 1 AS retirada FROM redacao_retiradas WHERE corretor=? AND correcao=?');
  const marcarRetirada=db.prepare(`INSERT INTO redacao_retiradas
    (titular,operacao_envio,operacao_retirada,comprovante,corretor,correcao) VALUES (?,?,?,?,?,?)`);
  const provaRetirada=row=>({estado:'removida_no_registro_ativo',comprovante:row.comprovante});
  // O limite do laboratório inclui marcas. Não liberar abandono ilimitado
  // de registros por remoção e não limpar marcas automaticamente.
  const tamanho=db.prepare('SELECT (SELECT count(*) FROM redacao)+(SELECT count(*) FROM redacao_retiradas) AS n');
  const criar=db.prepare('INSERT INTO redacao (recibo,titular,operacao,formato,criada) VALUES (?,?,?,?,?)');
  const corrigir=db.prepare(`UPDATE redacao SET corretor=?, correcao=?, criterio=?, comentario=?, publicada=?
    WHERE recibo=? AND publicada IS NULL`);
  function atomicamente(f) {
    db.exec('BEGIN IMMEDIATE');
    try {const result=f(); db.exec('COMMIT'); return result;}
    catch(e) {db.exec('ROLLBACK'); throw e;}
  }
  return {
    enviar(titular,op,formato) {
      return atomicamente(()=>{
        if (retiradaPorEnvio.get(titular,op)) falhar(409,'envio_retirado');
        const anterior=porOp.get(titular,op);
        if (anterior) {
          if (anterior.formato!==formato) falhar(409,'operacao_em_uso');
          return {status:200,item:vista(anterior)};
        }
        if (tamanho.get().n>=32) falhar(429,'limite_bancada');
        const recibo=randomUUID();
        criar.run(recibo,titular,op,formato,agora());
        return {status:201,item:vista(porDono.get(titular,recibo))};
      });
    },
    publicar(revisor,recibo,op,criterio,comentario) {
      return atomicamente(()=>{
        const anterior=porRecibo.get(recibo);
        if (!anterior) inalterada();
        // Uma operação pertence ao mesmo revisor confiável e ao mesmo
        // recibo, inclusive entre sessões dele. Não devolver outro registro.
        const operacaoAnterior=porCorrecao.get(revisor,op);
        if (retiradaPorCorrecao.get(revisor,op) || (operacaoAnterior && operacaoAnterior.recibo!==recibo)) falhar(409,'operacao_em_uso');
        if (anterior.publicada) {
          if (anterior.corretor!==revisor || anterior.correcao!==op ||
              anterior.criterio!==criterio || anterior.comentario!==comentario)
            falhar(409,'devolutiva_ja_publicada');
          return vista(anterior);
        }
        if (corrigir.run(revisor,op,criterio,comentario,agora(),recibo).changes!==1)
          falhar(409,'devolutiva_ja_publicada');
        return vista(porRecibo.get(recibo));
      });
    },
    retirar(titular,envio,operacao) {
      return atomicamente(()=>{
        const anterior=retiradaPorOp.get(titular,operacao);
        if (anterior) {
          if (anterior.operacao_envio!==envio) falhar(409,'operacao_em_uso');
          return provaRetirada(anterior);
        }
        const alvo=porOp.get(titular,envio);
        if (!alvo) falhar(404,'retirada_indisponivel');
        const comprovante=randomUUID();
        // O gatilho aborta a marca se não retirar precisamente o próprio
        // registro ativo. A resposta só sai depois do COMMIT externo.
        marcarRetirada.run(titular,envio,operacao,comprovante,alvo.corretor,alvo.correcao);
        if (porOp.get(titular,envio)) throw new Error('retirada_nao_confirmada');
        const marca=retiradaPorOp.get(titular,operacao);
        if (!marca || marca.comprovante!==comprovante) throw new Error('retirada_nao_confirmada');
        return provaRetirada(marca);
      });
    },
    consultarRetirada(titular,operacao) {
      const marca=retiradaPorOp.get(titular,operacao);
      if (!marca) falhar(404,'retirada_indisponivel');
      return provaRetirada(marca);
    },
    porOp:(...p)=>porOp.get(...p), porDono:(...p)=>porDono.get(...p), porRecibo:(...p)=>porRecibo.get(...p),
    lista:(...p)=>listaDono.all(...p), fila:()=>fila.all(), historico:()=>historico.all(),
    resumo(titular) {return {redacao:{estado:resumo(titular)}};},
    ultimaDevolutiva(titular) {
      const ultima=ultimaPublicada.get(titular);
      return ultima ? {estado:'devolutiva_disponivel',criterio:ultima.criterio,comentario:ultima.comentario}
        : {estado:resumo(titular)};
    },
    fechar:()=>db.close(),
  };
}
export async function iniciarRedacaoP0Local({modo}={}) {
  if (modo!=='somente-fixture-redacao-p0-v1') throw new TypeError('Bancada sintética desativada.');
  const arquivos = Object.fromEntries(await Promise.all(Object.entries(fixtures).map(async ([id,f])=>{
    const bytes=await readFile(new URL('./fixtures-redacao/'+f.arquivo,import.meta.url));
    if (bytes.length>limiteArquivo || sha(bytes)!==f.hash) throw new Error('Amostra fixa divergiu.');
    return [id,{...f,bytes}];
  })));
  const registro=abrirRegistro();
  const chavesFixture=Object.freeze({alunoA:token(),alunoB:token(),revisor:token()});
  const identidades=new Map(Object.entries(chavesFixture).map(([id,chave])=>[sha(chave),
    {id,perfil:id==='revisor'?'revisor':'aluno'}]));
  const sessoes=new Map();
  const acharSessao = req => {
    const valor=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    return typeof valor==='string' && /^[A-Za-z0-9_-]{43}$/.test(valor) ? [sha(valor),sessoes.get(sha(valor))] : [null,null];
  };
  let host, origem, fechada=false;
  const server=createServer({requestTimeout:12000,headersTimeout:8000,maxHeaderSize:8192},async(req,res)=>{
    try {
      if (req.headers.host!==host || !req.url?.startsWith('/') || req.url.startsWith('//') || req.url.length>1024)
        falhar(400,'pedido_invalido');
      const {pathname,search}=new URL(req.url,origem);
      if (pathname===base || pathname.startsWith(base+'/')) {
        if (search) falhar(404,'rota_indisponivel');
        const rota=pathname.slice(base.length);
        if (req.method==='POST' && req.headers.origin!==origem) falhar(403,'origem_invalida');
        const [sid,conta]=acharSessao(req);
        // O corpo pode demorar. Não usar a admissão anterior depois de logout
        // ou troca de perfil em outro request; esta consulta é na autoridade
        // em memória do próprio fixture, imediatamente antes da leitura/escrita.
        const revalidar=()=>{if (!sid || !conta || sessoes.get(sid)!==conta) falhar(401,'sessao_necessaria');};
        if (rota==='/sessao' && req.method==='POST') {
          const b=await json(req); apenas(b,'chave');
          const perfil=typeof b.chave==='string' && /^[A-Za-z0-9_-]{43}$/.test(b.chave) && identidades.get(sha(b.chave));
          if (!perfil) falhar(401,'chave_invalida');
          if (sid) sessoes.delete(sid);
          if (sessoes.size>=16) falhar(429,'limite_bancada');
          const sessao=token(); sessoes.set(sha(sessao),perfil);
          return entregar(res,200,{perfil:perfil.perfil},{'Set-Cookie':cookieValor(sessao)});
        }
        if (rota==='/sair' && req.method==='POST') {
          if (sid) sessoes.delete(sid);
          return entregar(res,200,{encerrada:true},{'Set-Cookie':cookieValor('','; Max-Age=0')});
        }
        revalidar();
        if (rota==='/status' && req.method==='GET') return entregar(res,200,{perfil:conta.perfil,
          itens:conta.perfil==='aluno' ? registro.lista(conta.id).map(vista) : []});
        // Duas projeções de leitura exclusivas da bancada. Não montar no
        // entrypoint real; o chamador não fornece titular ou geração.
        if (req.method==='GET' && (rota==='/resumo' || rota==='/ultima-devolutiva')) {
          if (conta.perfil!=='aluno') inalterada();
          const dados=rota==='/resumo'?registro.resumo(conta.id):registro.ultimaDevolutiva(conta.id);
          return entregar(res,200,dados);
        }
        if (rota==='/envio' && req.method==='POST') {
          if (conta.perfil!=='aluno') inalterada();
          const op=req.headers['x-operacao'];
          conferir(uuid(op));
          const tipo=req.headers['content-type'];
          if (tipo!=='image/png' && tipo!=='application/pdf') falhar(415,'formato_invalido');
          const bytes=await corpo(req,limiteArquivo); revalidar();
          const digest=sha(bytes);
          const formato=Object.keys(arquivos).find(k=>arquivos[k].tipo===tipo && arquivos[k].hash===digest);
          if (!formato) falhar(422,'apenas_arquivo_sintetico');
          const r=registro.enviar(conta.id,op,formato);
          return entregar(res,r.status,r.item);
        }
        if (req.method!=='POST') falhar(404,'rota_indisponivel');
        if (rota==='/operacao' && conta.perfil==='aluno') {
          const b=await json(req); revalidar(); apenas(b,'operacao'); conferir(uuid(b.operacao));
          const row=registro.porOp(conta.id,b.operacao);
          if (!row) inalterada();
          return entregar(res,200,vista(row));
        }
        if (rota==='/consultar' && conta.perfil==='aluno') {
          const b=await json(req); revalidar(); apenas(b,'recibo'); conferir(uuid(b.recibo));
          const row=registro.porDono(conta.id,b.recibo);
          if (!row) inalterada();
          return entregar(res,200,vista(row));
        }
        if (rota==='/retirar' && conta.perfil==='aluno') {
          const b=await json(req); revalidar(); apenas(b,'operacaoEnvio','operacaoRetirada');
          conferir(uuid(b.operacaoEnvio) && uuid(b.operacaoRetirada));
          return entregar(res,200,registro.retirar(conta.id,b.operacaoEnvio,b.operacaoRetirada));
        }
        if (rota==='/consultar-retirada' && conta.perfil==='aluno') {
          const b=await json(req); revalidar(); apenas(b,'operacaoRetirada');
          conferir(uuid(b.operacaoRetirada));
          return entregar(res,200,registro.consultarRetirada(conta.id,b.operacaoRetirada));
        }
        if (conta.perfil!=='revisor') inalterada();
        if (rota==='/fila' || rota==='/historico') {
          const b=await json(req); revalidar(); apenas(b);
          // Revisor único de fixture, visão global sintética. Uma ACL de
          // atribuição real é requisito de outro contrato; não a inferir aqui.
          const itens=rota==='/fila' ? registro.fila() : registro.historico();
          return entregar(res,200,{itens:itens.map(vista)});
        }
        if (rota==='/original') {
          const b=await json(req); revalidar(); apenas(b,'recibo'); conferir(uuid(b.recibo));
          const row=registro.porRecibo(b.recibo);
          if (!row || row.publicada) inalterada();
          const f=arquivos[row.formato];
          return resposta(res,200,f.tipo,f.bytes);
        }
        if (rota==='/devolutiva') {
          const b=await json(req); revalidar(); apenas(b,'recibo','operacao','criterio','comentario');
          conferir(uuid(b.recibo) && uuid(b.operacao) && rubricas.has(b.criterio) && typeof b.comentario==='string');
          const c=b.comentario.trim();
          conferir(c.length>=12 && c.length<=700 && !/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(c));
          return entregar(res,200,registro.publicar(conta.id,b.recibo,b.operacao,b.criterio,c));
        }
        falhar(404,'rota_indisponivel');
      }
      if (req.method!=='GET') falhar(404,'rota_indisponivel');
      const exemplo=Object.values(arquivos).find(f=>pathname==='/exemplos-redacao/'+f.arquivo);
      if (exemplo) return resposta(res,200,exemplo.tipo,exemplo.bytes,{'Content-Disposition':'attachment; filename="'+exemplo.arquivo+'"'});
      // A bancada portada não hospeda páginas, projetos nem arquivos de disco.
      falhar(404,'rota_indisponivel');
    } catch(e) {
      req.resume();
      if (!res.headersSent && !res.destroyed) entregar(res,e instanceof Falha ? e.status : 503,
        {erro:e instanceof Falha ? e.message : 'temporariamente_indisponivel'});
    }
  });
  try {server.listen(0,'127.0.0.1'); await once(server,'listening');}
  catch (e) {registro.fechar(); throw e;}
  host='127.0.0.1:'+server.address().port;
  origem='http://'+host;
  return Object.freeze({url:origem, chavesFixture,
    async fechar(){if(fechada)return; fechada=true; sessoes.clear();
      await new Promise((ok,falha)=>server.close(e=>e ? falha(e) : ok())); registro.fechar();}
  });
}
