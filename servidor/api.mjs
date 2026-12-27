import {createServer} from 'node:http';
import {createHmac} from 'node:crypto';
import {prepararLote} from '../motor/integracao.mjs';

const idOpaco = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const codigo = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/u;
const token = /^Bearer ([a-zA-Z0-9_-]{32,512})$/;
const filtros = ['prova','edicao','anoAplicacao','fase','serie','dia','tipo','origem',
  'idioma','aplicacao','caderno','dificuldade','correcao','resolucao','classificacao',
  'disciplina','assunto','habilidade'];
const campos = ['id','versao','ocorrencia','numero',...filtros.slice(0,15)];
const limiteCorpo = 2048;
const duasHoras = 2 * 3600000;
const chave = ({id,versao,ocorrencia}) => JSON.stringify([id,versao,ocorrencia]);
const recRef = r => ({id:r.item, versao:r.versao, ocorrencia:r.ocorrencia});
const atomo = x => typeof x === 'string' && x.length <= 240 || Number.isSafeInteger(x);
const escolher = (r, ks) => Object.fromEntries(ks.filter(k=>atomo(r[k])).map(k=>[k,r[k]]));

class Falha extends Error {
  constructor(status, codigo) { super(codigo); this.status=status; }
}
const negar = (status, codigo) => { throw new Falha(status, codigo); };

function parametros(p) {
  if (p.size > 50) negar(400,'consulta_invalida');
  const prefs = {filtros:{}};
  for (const k of new Set(p.keys())) {
    const vs = p.getAll(k);
    if (['q','cursor','limite'].includes(k)) {
      if (vs.length !== 1) negar(400,'consulta_invalida');
      const [v]=vs;
      if (k === 'q') {
        if (v.length > 200) negar(400,'consulta_invalida');
        prefs.termo=v;
      } else {
        if (!/^\d{1,9}$/.test(v) || (k==='limite' && (+v<1 || +v>100)))
          negar(400,'consulta_invalida');
        prefs[k]=Number(v);
      }
    } else {
      if (!filtros.includes(k) || vs.some(v=>!v.trim() || v.length>128))
        negar(400,'consulta_invalida');
      prefs.filtros[k]=vs;
    }
  }
  return prefs;
}

function ler(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
      (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity'))
    negar(415,'use_json');
  if (Number(req.headers['content-length']) > limiteCorpo) negar(413,'pedido_grande');
  return new Promise((resolve,reject) => {
    const partes = [];
    let tamanho = 0;
    req.on('data', parte => {
      tamanho += parte.length;
      if (tamanho > limiteCorpo) {
        if (partes.length) partes.length=0;
        reject(new Falha(413, 'pedido_grande'));
        return;
      }
      partes.push(parte);
    });
    req.on('end', () => {
      if (tamanho > limiteCorpo) return;
      try {
        const a = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(partes)));
        if (!a || typeof a !== 'object' || Array.isArray(a)) negar(400,'pedido_invalido');
        resolve(a);
      } catch {
        reject(new Falha(400,'pedido_invalido'));
      }
    });
    req.on('error', () => reject(new Falha(400,'pedido_invalido')));
  });
}
const apenas = (corpo, chaves) => {
  if (Object.keys(corpo).length !== chaves.length || !chaves.every(k=>Object.hasOwn(corpo,k)))
    negar(400,'pedido_invalido');
};

// Não inicia a escuta. Aceita somente dependências do servidor, nunca importações da prévia.
export function criarApi({
  registros, fonte, versaoLote, tentativas, autenticar, chavePrivada, origem,
  agora = Date.now, laboratorio = null
}) {
  if (typeof autenticar !== 'function' || !Buffer.isBuffer(chavePrivada) ||
      chavePrivada.length < 32 || typeof versaoLote !== 'string' || !codigo.test(versaoLote) ||
      typeof origem !== 'string' || new URL(origem).origin !== origem ||
      !['emitir','olhar','responder'].every(k=>typeof tentativas?.[k]==='function'))
    throw new TypeError('Forneça versão, armazenamento, origem e autenticação privada');
  const segredo = Buffer.from(chavePrivada);
  const hmac = (tipo,...args) =>
    createHmac('sha256',segredo).update(JSON.stringify([tipo,...args])).digest('hex');
  const lote = prepararLote(registros, fonte);
  const liberadas = new Map(lote.itensDaSessao().flatMap(i=>i.ocorrencias).map(o=>[chave(o),o]));
  // A aprovação editorial pertence à ocorrência privada, não ao DTO do catálogo.
  const politicas = new Map();
  for (const r of registros) {
    if (r.publicado!==true || r.permissao!=='metadados') continue;
    const k=chave(r);
    if (politicas.has(k)) throw new TypeError('Ocorrência privada duplicada');
    politicas.set(k,structuredClone(r));
  }
  for (const [k,o] of liberadas) {
    const p=politicas.get(k);
    if (!p || ['tipo','correcao','resolucao'].some(c=>p[c]!==o[c]))
      throw new TypeError('Política editorial incompatível com a ocorrência');
  }
  const referenciaPublica = o => {
    const r = escolher(o,campos);
    const trilhas = o.trilhas.map(t=>escolher(t,['disciplina','assunto','habilidade']));
    let url = null;
    if (typeof o.url === 'string') {
      const u=new URL(o.url); // O adaptador valida host autorizado e destino editorial.
      if (u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.port) url=u.href;
    }
    return {...r,trilhas,url};
  };
  // Só a fonte privada atesta direitos e completude, inclusive dos apoios.
  // Uma decisão por operação, sempre antes de emitir ou gravar.
  function autorizada(ref) {
    const k=chave(ref), r=politicas.get(k);
    if (!liberadas.has(k) || r?.tipo!=='objetiva' || r.correcao!=='oficial' ||
        typeof fonte.autorizarTentativa!=='function') return null;
    const texto=x=>typeof x==='string' && x.trim()!=='';
    if (!texto(r.enunciado) || !Array.isArray(r.opcoes)) return null;
    const a=fonte.autorizarTentativa(structuredClone(r),versaoLote);
    if (a?.autorizada!==true || a.completa!==true || a.versaoLote!==versaoLote ||
        chave(a)!==k) return null;
    const letras=a.perfilAlternativas==='A-E'?'ABCDE':a.perfilAlternativas==='A-D'?'ABCD':null;
    if (!letras || (/^enem$/i.test(r.prova) && letras!=='ABCDE') ||
        r.opcoes.length!==letras.length || ![...letras].includes(r.gabarito)) return null;
    const vistos=new Set();
    for (let i=0;i<letras.length;i++) {
      const o=r.opcoes[i];
      if (o?.id!==letras[i] || !texto(o.texto)) return null;
      vistos.add(o.texto.trim().normalize('NFC'));
    }
    return vistos.size===letras.length ? {letras,resolucao:r.resolucao} : null;
  }
  const invalida = () => negar(404,'tentativa_indisponivel');
  function confirmar(row, ms, {aprovada,alternativa}={}) {
    if (row && laboratorio?.bloqueia(row.dono,row.item,ms)) negar(409,'avaliacao_em_andamento');
    if (!row) invalida();
    if (ms<row.aberta) negar(503,'relogio_indisponivel');
    const atual=aprovada ?? autorizada(recRef(row));
    if (row.lote!==versaoLote || !atual) negar(409,'questao_atualizada');
    if (alternativa && !atual.letras.includes(alternativa)) negar(400,'pedido_invalido');
    // Defesa em profundidade: nem um recibo persistido pode restituir
    // explicação cuja revisão editorial deixou de estar vigente.
    if (row.digest && atual.resolucao!=='revisada' &&
        JSON.parse(row.resultado).explicacao!==null)
      negar(409,'questao_atualizada');
    if (!row.digest && ms-row.aberta>=duasHoras) negar(410,'tentativa_expirada');
    return row;
  }
  function resposta(row) {
    return {recibo:row.recibo, item:recRef(row), estado:row.digest?'respondida':'aberta',
      correcao:row.digest?JSON.parse(row.resultado):null};
  }
  async function privado(req) {
    if (req.headers.origin != null && req.headers.origin !== origem) negar(403,'origem_invalida');
    const acesso = token.exec(req.headers.authorization ?? '')?.[1];
    if (!acesso) negar(401,'sessao_necessaria');
    const principal = await autenticar(acesso);
    if (typeof principal !== 'string' || !idOpaco.test(principal)) negar(401,'sessao_necessaria');
    return hmac('dono',principal);
  }
  return createServer({maxHeaderSize:8192, requestTimeout:10000, headersTimeout:10000}, async (req,res) => {
    const enviar = (status,valor) => {
      const json = JSON.stringify(valor);
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',
        'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
      res.end(json);
    };
    try {
      if (req.url.length > 2048) negar(414,'consulta_grande');
      if (!req.url.startsWith('/') || req.url.startsWith('//')) negar(400,'pedido_invalido');
      const {pathname,searchParams} = new URL(req.url,origem);
      if (pathname === '/v1/catalog' && req.method === 'GET') {
        const {itens,total,proximo,facetas} = lote.buscar(parametros(searchParams));
        return enviar(200,{lote:versaoLote,total,proximo,itens:itens.map(grupo=>({
          id:grupo.id, ocorrencias:grupo.ocorrencias
            .map(o=>liberadas.get(chave(o))).filter(o=>o?.id===grupo.id).map(referenciaPublica)
        })).filter(grupo=>grupo.ocorrencias.length), facetas:Object.fromEntries(filtros
          .filter(k=>Array.isArray(facetas?.[k])).map(k=>[k,facetas[k]
            .filter(f=>atomo(f.valor) && Number.isSafeInteger(f.total) && f.total>=0)
            .map(({valor,total})=>({valor,total}))]))});
      }
      const local = laboratorio?.rotas.includes(pathname);
      if (req.method !== 'POST' || searchParams.size ||
          (!local && !['/v1/tentativas','/v1/tentativas/responder','/v1/tentativas/consultar'].includes(pathname)))
        negar(404,'rota_indisponivel');
      // Revalidar após receber o corpo: a credencial pode ter sido revogada
      // ou remapeada durante a leitura. Não trocar o titular do pedido.
      const donoInicial = await privado(req);
      const corpo = await ler(req);
      const dono = await privado(req);
      if (dono !== donoInicial) negar(401,'sessao_necessaria');
      const ms = agora();
      if (!Number.isSafeInteger(ms) || ms<0) throw new Error('Relógio inválido');
      if (local) return enviar(200,laboratorio.agir(pathname,dono,corpo,ms));
      if (pathname === '/v1/tentativas') {
        apenas(corpo,['operacao','id','versao','ocorrencia']);
        if (typeof corpo.operacao!=='string' || !idOpaco.test(corpo.operacao) ||
            !['id','versao','ocorrencia'].every(k=>typeof corpo[k]==='string' && codigo.test(corpo[k])))
          negar(400,'pedido_invalido');
        if (laboratorio?.bloqueia(dono,corpo.id,ms)) negar(409,'avaliacao_em_andamento');
        const aprovada=autorizada(corpo);
        if (!aprovada) negar(404,'questao_indisponivel');
        const r = tentativas.emitir(dono,corpo.operacao,versaoLote,corpo,ms);
        if (!r) negar(429,'limite_de_tentativas');
        if (chave(recRef(r))!==chave(corpo)) negar(409,'operacao_em_uso');
        const vista = resposta(confirmar(r,ms,{aprovada}));
        laboratorio?.expor(dono,corpo.id,r.recibo);
        return enviar(200,vista);
      }
      const consulta=pathname.endsWith('/consultar');
      apenas(corpo,consulta?['recibo']:['recibo','alternativa','chute']);
      if (typeof corpo.recibo!=='string' || !idOpaco.test(corpo.recibo)) negar(400,'pedido_invalido');
      if (consulta) return enviar(200,resposta(confirmar(tentativas.olhar(dono,corpo.recibo),ms)));
      if (typeof corpo.alternativa!=='string' || !/^[A-E]$/.test(corpo.alternativa) || typeof corpo.chute!=='boolean')
        negar(400,'pedido_invalido');
      const r=tentativas.responder(dono,corpo.recibo,row=>{
        confirmar(row,ms,{alternativa:corpo.alternativa});
        const digest=hmac('resposta',dono,row.recibo,corpo.alternativa,corpo.chute);
        if (row.digest) {
          if (row.digest!==digest) negar(409,'resposta_ja_registrada');
          return null;
        }
        const {evento,correcao} = lote.corrigir({...recRef(row),tentativaId:row.recibo,
          em:new Date(ms).toISOString(),ambiente:'treino',dica:false,chute:corpo.chute},corpo.alternativa);
        // O avaliador não pode contrariar a chave da ocorrência que foi aprovada.
        if (correcao.estado!=='oficial' ||
            correcao.acertou!==(politicas.get(chave(recRef(row))).gabarito===corpo.alternativa))
          negar(503,'temporariamente_indisponivel');
        // Devolver apenas o feedback já autorizado, nunca entradas subjetivas ou metadados internos.
        return {evento,correcao:{estado:correcao.estado,acertou:correcao.acertou,
          explicacao:typeof correcao.explicacao==='string'?correcao.explicacao:null},digest,agora:ms};
      });
      if (laboratorio && r.evento) laboratorio.registrarTreino(dono,JSON.parse(r.evento),JSON.parse(r.resultado));
      return enviar(200,resposta(r));
    } catch (err) {
      req.resume();
      if (laboratorio?.erro(err)) return enviar(err.status,{erro:err.message});
      if (err instanceof Falha) return enviar(err.status,{erro:err.message});
      // Não ecoar corpo, mensagens de dependências, segredo ou token.
      return enviar(503,{erro:'temporariamente_indisponivel'});
    }
  });
}
