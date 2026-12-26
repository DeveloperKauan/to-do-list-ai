// Custódia de bytes em FIXTURE SINTÉTICA local, depois da pré-triagem declarativa.
// Chamador confiável fornece a raiz privada e um plano exato de leitura; o plano
// NÃO comprova autorização do titular. Este recorte não aceita recebimento real,
// interpreta arquivos, certifica tipo/semântica, direitos, QA ou libera conteúdo.
import {constants, closeSync, fstatSync, lstatSync, openSync, readSync, realpathSync} from 'node:fs';
import {basename, dirname, isAbsolute, join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {inspecionarRecebimentoCaderno} from './recebimento-caderno.mjs';
import {selarArtefatoEditorial} from './conteudo.mjs';

const tipo = 'custodia-bytes-fixture-v1';
const maxArquivos = 16;
const maxBytesArquivo = 32 * 1024;
const maxBytesTotal = 128 * 1024;
const codigo = x => typeof x === 'string' && /^[a-z0-9][a-z0-9._-]{0,95}$/.test(x);
const hash = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const nomeArquivo = x => typeof x === 'string' && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(x) &&
  !x.includes('..');
const inteiro = x => Number.isSafeInteger(x) && x >= 1 && x <= maxBytesArquivo;
const falha = () => { throw new TypeError('Verificação de bytes de fixture inválida.'); };
const exigir = ok => { if (!ok) falha(); };

function campos(x, nomes) {
  exigir(x && Object.getPrototypeOf(x) === Object.prototype);
  exigir(Reflect.ownKeys(x).length === nomes.length && nomes.every(k => {
    const d = Object.getOwnPropertyDescriptor(x,k);
    return d && d.enumerable && Object.hasOwn(d,'value');
  }));
}
function lista(x,min,max) {
  exigir(Array.isArray(x) && Object.getPrototypeOf(x) === Array.prototype &&
    x.length >= min && x.length <= max && Reflect.ownKeys(x).length === x.length+1);
  for (let i=0;i<x.length;i++) {
    const d=Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d && d.enumerable && Object.hasOwn(d,'value'));
  }
}
function planoValidado(envelope,raizPrivada,plano,revogacoes) {
  const inspecao = inspecionarRecebimentoCaderno(envelope);
  exigir(envelope.modo==='fixture_sintetica_sem_recebimento' &&
    inspecao.artefatosAusentes===0 && inspecao.artefatosSemVinculo===0 &&
    typeof raizPrivada==='string' && raizPrivada.length<=1024 &&
    !raizPrivada.includes('\0') && isAbsolute(raizPrivada) &&
    resolve(raizPrivada)===raizPrivada);

  campos(plano,['tipo','planoId','registroOperacao','estado','raizPrivada','sha256Manifesto','arquivos']);
  exigir(plano.tipo==='plano-leitura-fixture-v1' && plano.estado==='fixture_declarada' &&
    codigo(plano.planoId) && plano.planoId.startsWith('fixture-plano-') && plano.planoId.length>14 &&
    codigo(plano.registroOperacao) && plano.registroOperacao.startsWith('fixture-registro-') && plano.registroOperacao.length>17 &&
    plano.raizPrivada===raizPrivada && plano.sha256Manifesto===inspecao.sha256Manifesto);

  // Revogações são uma foto fornecida pelo chamador de teste, não autoridade
  // autenticada. Verificar antes de qualquer acesso à raiz ou arquivo.
  lista(revogacoes,0,256);
  const vetos = new Set();
  for (const r of revogacoes) {
    campos(r,['planoId','sha256Manifesto']);
    exigir(codigo(r.planoId) && r.planoId.startsWith('fixture-plano-') && hash(r.sha256Manifesto));
    const k=r.planoId+':'+r.sha256Manifesto;
    exigir(!vetos.has(k)); vetos.add(k);
    exigir(r.planoId!==plano.planoId && r.sha256Manifesto!==plano.sha256Manifesto);
  }

  // Bijeção por localRef opaco. A declaração não escolhe caminhos. O plano
  // externo lista exatamente os nomes planos/bytes/digests do lote fixture.
  lista(envelope.manifesto.artefatos,1,maxArquivos);
  lista(plano.arquivos,1,maxArquivos);
  const artefatos = new Map();
  for (const a of envelope.manifesto.artefatos) {
    exigir(a.estadoRecebimento==='declarado_sem_verificacao' && codigo(a.localRef) &&
      hash(a.sha256Declarado) && inteiro(a.bytesDeclarados) && !artefatos.has(a.localRef));
    artefatos.set(a.localRef,a);
  }
  exigir(artefatos.size===plano.arquivos.length);
  const refs=new Set(), nomes=new Set(), arquivos=[];
  let total=0;
  for (const x of plano.arquivos) {
    campos(x,['localRef','nomeArquivo','sha256','bytes']);
    const a=artefatos.get(x.localRef);
    exigir(a && !refs.has(x.localRef) && nomeArquivo(x.nomeArquivo) &&
      !nomes.has(x.nomeArquivo) && hash(x.sha256) && inteiro(x.bytes) &&
      x.sha256===a.sha256Declarado && x.bytes===a.bytesDeclarados);
    refs.add(x.localRef); nomes.add(x.nomeArquivo);
    total+=x.bytes; exigir(total<=maxBytesTotal);
    arquivos.push({localRef:x.localRef,nomeArquivo:x.nomeArquivo,sha256:x.sha256,bytes:x.bytes});
  }
  exigir(refs.size===artefatos.size);
  arquivos.sort((a,b)=>a.localRef<b.localRef?-1:(a.localRef>b.localRef?1:0));
  return {inspecao,arquivos,total};
}
const stats = path => lstatSync(path,{bigint:true});
const fdstats = fd => fstatSync(fd,{bigint:true});
const privado = st => st.uid===BigInt(process.getuid()) && (st.mode&0o077n)===0n;
const mesmaIdentidade = (a,b) => a.dev===b.dev && a.ino===b.ino &&
  a.uid===b.uid && a.mode===b.mode && a.mtimeNs===b.mtimeNs && a.ctimeNs===b.ctimeNs;
const mesmaPasta = (a,b) => a.isDirectory() && b.isDirectory() && mesmaIdentidade(a,b);
const mesmoArquivo = (a,b) => a.isFile() && b.isFile() && mesmaIdentidade(a,b) &&
  a.nlink===b.nlink && a.size===b.size;

// Apenas Linux/POSIX fixture exclusiva e imutável durante leitura. Recusa
// plataformas sem O_NOFOLLOW/O_DIRECTORY. Não é sandbox contra processo do
// mesmo UID com acesso concorrente; a operação deve fornecer raiz privada
// exclusiva, não tornar esta função serviço para entrada não confiável.
function abrirPasta(raiz) {
  exigir(process.platform==='linux' && typeof process.getuid==='function' &&
    typeof process.geteuid==='function' && process.getuid()===process.geteuid() &&
    Number.isInteger(constants.O_NOFOLLOW) && Number.isInteger(constants.O_DIRECTORY) &&
    Number.isInteger(constants.O_NONBLOCK));
  // Nesta primeira etapa, apenas filho direto da pasta temporária canônica
  // de fixtures. A raiz é fornecida explicitamente; não aceitar diretórios
  // de documentos, projeto, home ou caminhos escolhidos pelo manifesto.
  exigir(dirname(raiz)===realpathSync(tmpdir()) &&
    /^prepara-custodia-fixture-[a-zA-Z0-9]{6,32}$/.test(basename(raiz)));
  const antes=stats(raiz);
  exigir(antes.isDirectory() && privado(antes) && realpathSync(raiz)===raiz);
  const fd=openSync(raiz,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  try {
    exigir(mesmaPasta(antes,fdstats(fd)) && mesmaPasta(antes,stats(raiz)));
    return {fd,antes};
  } catch {
    closeSync(fd);
    falha();
  }
}
function revalidarPasta(raiz,pasta) {
  exigir(realpathSync(raiz)===raiz && mesmaPasta(pasta.antes,stats(raiz)) &&
    mesmaPasta(pasta.antes,fdstats(pasta.fd)));
}
function conferirArquivo(raiz,pasta,x) {
  revalidarPasta(raiz,pasta);
  const caminho=join(raiz,x.nomeArquivo);
  const st=stats(caminho);
  exigir(st.isFile() && privado(st) && st.nlink===1n &&
    st.size===BigInt(x.bytes) && realpathSync(caminho)===caminho);
  const fd=openSync(caminho,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  let buffer;
  try {
    const aberto=fdstats(fd);
    exigir(mesmoArquivo(st,aberto));
    // Ler no máximo tamanho esperado+1, mesmo se o arquivo crescer. Não
    // decodificar, interpretar, retornar ou persistir corpo; apagar buffer.
    buffer=Buffer.alloc(x.bytes+1);
    let lidos=0;
    while(lidos<buffer.length) {
      const n=readSync(fd,buffer,lidos,buffer.length-lidos,null);
      if (n===0) break;
      lidos+=n;
    }
    exigir(lidos===x.bytes);
    const digest=createHash('sha256').update(buffer.subarray(0,lidos)).digest('hex');
    exigir(digest===x.sha256 && mesmoArquivo(aberto,fdstats(fd)) &&
      mesmoArquivo(st,stats(caminho)) && realpathSync(caminho)===caminho);
    revalidarPasta(raiz,pasta);
    return {localRef:x.localRef,sha256:digest,bytes:lidos};
  } finally {
    if (buffer) buffer.fill(0);
    closeSync(fd);
  }
}

export function conferirBytesCustodiaFixture(envelope,raizPrivada,plano,revogacoes) {
  try {
    const {inspecao,arquivos,total}=planoValidado(envelope,raizPrivada,plano,revogacoes);
    const pasta=abrirPasta(raizPrivada);
    let conferidos;
    try {
      conferidos=arquivos.map(x=>conferirArquivo(raizPrivada,pasta,x));
      revalidarPasta(raizPrivada,pasta);
    } finally {
      closeSync(pasta.fd);
    }
    const sha256Relatorio=selarArtefatoEditorial({tipo,sha256Manifesto:inspecao.sha256Manifesto,
      planoId:plano.planoId,registroOperacao:plano.registroOperacao,conferidos});
    // Selo de relatório fixture, distinto de exercício, release ou custódia
    // real. Nenhum path/ref/hash individual, corpo, chave ou recibo no retorno.
    return Object.freeze({estado:'quarentena_bytes_fixture_conferidos',tipo,
      sha256Manifesto:inspecao.sha256Manifesto,sha256Relatorio,
      arquivosConferidos:conferidos.length,bytesConferidos:total,
      custodiaRealVerificada:false,comprovantesVerificados:0,
      completas:0,aptas:0,liberados:0,pontuaveis:0,publicados:0});
  } catch {
    // Não revelar path, nome de arquivo ou erro bruto do sistema.
    falha();
  }
}
