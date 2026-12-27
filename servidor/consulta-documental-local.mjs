// Entrada exclusiva de bancada. Só o servidor externo escuta, sempre em loopback.
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {criarApi} from './api.mjs';
import {consultaDocumentalComposta} from './consulta-documental-composta.mjs';

const host='127.0.0.1';
const indisponivel=()=>{throw new Error('Operação privada indisponível');};

function enviar(res,status,valor) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(valor));
}

async function iniciar() {
  // Ler e validar os índices antes de abrir a porta. Nenhuma fonte configurável.
  const lote=consultaDocumentalComposta();
  const saude={estado:'ok',modo:'somente_consulta',lote:lote.versaoLote,
    cadernos:new Set(lote.registros.map(o=>o.id)).size,referencias:lote.registros.length};
  // criarApi exige um buffer mesmo para GET. Descartável, sem sessão nem persistência.
  const leitor=criarApi({...lote,origem:'http://'+host,chavePrivada:randomBytes(32),
    autenticar:indisponivel,
    tentativas:{emitir:indisponivel,olhar:indisponivel,responder:indisponivel}});

  const local=createServer({maxHeaderSize:8192,requestTimeout:10000,headersTimeout:10000},(req,res)=>{
    if(req.method!=='GET') {
      res.setHeader('Allow','GET');
      return enviar(res,405,{erro:'somente_consulta'});
    }
    const h=req.headers;
    const {host:hosts,origin:origens}=req.headersDistinct;
    const destino=host+':'+req.socket.localPort;
    if(hosts?.length!==1 || hosts[0]!==destino ||
       (origens!==undefined && (origens.length!==1 || origens[0]!=='http://'+destino)) ||
       h.authorization!=null || h.cookie!=null || h['proxy-authorization']!=null ||
       h['transfer-encoding']!=null || Number(h['content-length']??0)!==0)
      return enviar(res,400,{erro:'pedido_invalido'});
    if(req.url==='/health') return enviar(res,200,saude);
    if(req.url.split('?',1)[0]!=='/v1/catalog') return enviar(res,404,{erro:'rota_indisponivel'});
    // O próprio handler HTTP de criarApi faz parsing, paginação e projeção pública.
    leitor.emit('request',req,res);
  });
  local.listen(0,host);
  await once(local,'listening');
  const encerrar=()=>{
    local.close();
    local.closeAllConnections();
  };
  process.once('SIGINT',encerrar);
  process.once('SIGTERM',encerrar);
  console.log('http://'+host+':'+local.address().port);
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  try { await iniciar(); }
  catch {
    console.error('Consulta documental indisponível. Confira os arquivos e versões da bancada.');
    process.exitCode=1;
  }
}
