// Bancada de fechamento: arquivo SQLite efêmero EXCLUSIVO e writer existente.
// A leitura adicional só localiza o último terminal de uma sessão concluída,
// e revalida pela projeção/política canônicas. Não é API de produção.
import {readFileSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {resolve,isAbsolute,join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {criarApi} from '../servidor/api.mjs';
import {abrirTentativasComTreino} from '../servidor/tentativas.mjs';
import {fonte} from './fonte-ficticia.mjs';
import {criarLaboratorioTreinoFixture} from './treino-local-fixture.mjs';
const modoEsperado='somente-fixture-green-fechamento-v1',lote='fixture-treino-local-v1';
const rotaFechamento='/v1/local/treino/ultimo-encerrado';
const rotasResumo=['respondidas','puladas','acertos','erros','semCorrecao'];
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const inteiro=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const simples=situacao=>Object.freeze({fixture:true,situacao});
const exigir=v=>{if(!v)throw TypeError('Fechamento de teste indisponível')};
export function projetarFechamentoFixture(v,id){
  const t=v?.treino,u=v?.ultimoTerminal,r=t?.resumo;
  exigir(uuid(id)&&v.fixture===true&&v.situacao==='consultada'&&v.atividade===null&&t?.treinoId===id&&t.lote===lote&&
    t.estado==='concluido'&&t.atual===null&&inteiro(t.total,1,20)&&t.cursor===t.total&&
    u?.posicao===t.total-1&&['resposta','pulo'].includes(u.tipo)&&exato(r,rotasResumo)&&
    rotasResumo.every(k=>inteiro(r[k],0,t.total))&&r.respondidas+r.puladas===t.total&&
    r.acertos+r.erros+r.semCorrecao===r.respondidas);
  return Object.freeze({fixture:true,situacao:'encerrado',total:t.total,
    ...Object.fromEntries(rotasResumo.map(k=>[k,r[k]]))});
}
class FalhaPedido extends Error{constructor(){super('pedido_invalido');this.status=400}}
function criarLeitor({db,lab,caminho}){
  const info=db.prepare('PRAGMA database_list').all();
  exigir(info.length===1&&info[0].name==='main'&&info[0].file===realpathSync(caminho)&&
    db.prepare('PRAGMA query_only').get().query_only===1);
  // A data é a do último terminal confirmado, não criação, início,
  // tempo estimado ou ordem lexicográfica de IDs. Nenhum raw é lido aqui.
  const base=` FROM main.treino_sessoes s
   LEFT JOIN main.treino_etapas e ON e.treino=s.treino AND e.posicao=s.total-1
   WHERE s.dono=? AND s.lote=? AND s.estado='concluido'`;
  const invalida=db.prepare('SELECT count(*) n'+base+
    " AND (e.terminal IS NULL OR e.terminal NOT IN ('resposta','pulo') OR e.terminou IS NULL OR typeof(e.terminou)!='integer' OR e.terminou<s.criada)");
  const ultimas=db.prepare('SELECT s.treino AS id,e.terminou AS terminou'+base+' ORDER BY e.terminou DESC LIMIT 2');
  function localizar(dono){
    db.exec('BEGIN');
    try{
      exigir(invalida.get(dono,lote).n===0);
      const linhas=ultimas.all(dono,lote);
      for(const r of linhas)exigir(uuid(r.id)&&inteiro(r.terminou,0,Number.MAX_SAFE_INTEGER));
      db.exec('COMMIT');
      if(!linhas.length)return {situacao:'sem_encerrado'};
      if(linhas[1]?.terminou===linhas[0].terminou)return {situacao:'ambiguo'};
      return {situacao:'localizado',id:linhas[0].id,terminou:linhas[0].terminou};
    }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
  }
  return (dono,ms)=>{
    try{
      const ref=localizar(dono);
      if(ref.situacao!=='localizado')return simples(ref.situacao);
      // A referência da consulta read-only não autoriza expor resultado.
      // Reutilizar dono, writer, política e verificação de sessão da
      // retomada explícita, sem abrir etapa ou trocar para treino ativo.
      const dto=projetarFechamentoFixture(lab.agir('/v1/local/treino/retomar',dono,{treinoId:ref.id},ms),ref.id);
      // Execução single process, síncrona. Rechecagem conservadora da
      // fotografia, não promessa de atomicidade entre workers externos.
      const depois=localizar(dono);
      exigir(depois.situacao==='localizado'&&depois.id===ref.id&&depois.terminou===ref.terminou);
      return dto;
    }catch{return simples('indisponivel')}
  };
}
const pins=Object.freeze({
  "prepara/index.html": "cd2bb670522956c04531a588f36a3ed93e7759c0",
  "prepara/app.js": "9b25efa1f672fa4ef83582e83bda15b2f7ef3057",
  "prepara/boot.js": "f05c0b5425dcd0ac9143e308ca019baa3b87f263",
  "prepara/demo.js": "270eeb5abbdc553359a6ff9236cb6c050ea14c9b",
  "prepara/state.js": "d9a90a527ff160f53cc8691760c9fa43dc0226f8",
  "prepara/workspace.js": "1d8cbf8f8d39ad03f761520d53381159e1e6c826",
  "prepara/practice.js": "1d3de35cea80db450d026b57cb4ad315d52aead3",
  "prepara/report.js": "865c0124b595f04d4562ecd1b51f8b2ba87d5313",
  "prepara/ui.js": "722df532a470943d7f5b81ec54415a15574917fa",
  "prepara/plano-semanal.js": "c202010c59e5236187b6025cd7f358aa455ef891",
  "prepara/style.css": "ed23f97868a6206b6fe8abe0e40c5ed30ba88c1f",
  "prepara/motion.css": "760310c5d91869688d1575f3f56dd251ba0da1ff",
  "prepara/acervo.css": "2fa4a507f5db870b2566a9bed9298d54ed6db3c2",
  "prepara/assets/icons.svg": "4f4512786f5181b8fe878b7dec35f3afe96a9955",
  "prepara/assets/miolo.svg": "29915671b97766ad84fe1593225945b4a3ab9876",
  "prepara/assets/studio.svg": "46ea17da6ee6af6822c21f9a5c0e93a8e7fdd2ba",
  "prepara/assets/inter.woff2": "58255ad0e6248b24619ed9b4cd37a2643f2020e1",
  "prepara/assets/plus-jakarta-sans.woff2": "133a785937f8333448efcc836946983a320f0c8a",
  "tests/treino-local-fixture.mjs": "98c112f19eab95c027af0a162c8af000ddd4f536",
  "tests/treino-green-client.js": "d2eb909e136c0ec97217f981f6c16cb005101709",
  "servidor/tentativas.mjs": "f464ce69825a6273f21df79618df7a308103e7c4",
  "servidor/tentativas-operacoes.mjs": "154a58ccf389d3a144387c5770ffc088add37ae3",
  "servidor/api.mjs": "f1dc326dbf465ccb75a3c0c0bfeef515597bb271",
  "motor/integracao.mjs": "0b10a6c4bf4b9c270bc6ac3d90ca2872e01c36c7",
  "motor/plano-inicio-treino.mjs": "02c5cfbbcca91a7d266e0dec3564c26e6e32a350",
  "motor/simulado.mjs": "f3e17f444f6336e086e89bdd12f05358b1268796",
  "motor/aprendizado.mjs": "d7e9dfcd2986b0d3a960d44f70c3e44687f80f1f",
  "motor/caderno.mjs": "731aeabc165bae077cb42f2afd1f210c35740d8f",
  "motor/rubrica.mjs": "b47e063b4ac0fa729b4b996c1e03a3ae4f506b97",
  "tests/fonte-ficticia.mjs": "fd6b50808217ff7bc6bdc20c49a61271e8e3243b",
  "tests/treino-green-fechamento-client.js": "7749dec26e7037f83cd3c48639b3fed85eef1303"
});
const hash=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const tipo=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':
 p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
function assets(repo){
  exigir(typeof repo==='string'&&isAbsolute(repo));
  const mapa=new Map();
  for(const [p,sha] of Object.entries(pins)){
    const dados=readFileSync(resolve(repo,p));exigir(hash(dados)===sha);
    if(p.startsWith('prepara/'))mapa.set('/'+p.slice(8),{dados,mime:tipo(p)});
    if(p==='tests/treino-green-client.js')mapa.set('/qa-treino-controller.js',{dados,mime:tipo(p)});
    if(p==='tests/treino-green-fechamento-client.js')mapa.set('/qa-fechamento-controller.js',{dados,mime:tipo(p)});
  }
  mapa.set('/',mapa.get('/index.html'));
  mapa.set('/boot.js',{dados:Buffer.from("export { montarTreinoFixture } from './qa-fechamento-controller.js';\n"),mime:tipo('boot.js')});
  return mapa;
}
export async function iniciarGreenFechamentoFixture({modo,repo,porta,agora=Date.now,autorizarFixture}={}){
  exigir(modo===modoEsperado&&inteiro(porta,1024,65535)&&typeof agora==='function'&&
    (autorizarFixture===undefined||typeof autorizarFixture==='function'));
  const mapa=assets(repo),origem='http://127.0.0.1:'+porta,segredo=randomBytes(32);
  const pasta=mkdtempSync(join(tmpdir(),'prepara-fechamento-fixture-')),caminho=join(pasta,'registro.sqlite');
  let writer,leitura,server,fechado=false,fechamento=null;
  const perfis=[{token:randomBytes(32).toString('base64url'),id:randomUUID()},
    {token:randomBytes(32).toString('base64url'),id:randomUUID()}];
  function fechar(){
    if(fechamento)return fechamento;fechado=true;
    fechamento=(async()=>{
      try{if(server?.listening)await new Promise((ok,erro)=>server.close(e=>e?erro(e):ok()))}
      finally{
        try{leitura?.close()}finally{try{writer?.fechar()}finally{rmSync(pasta,{recursive:true,force:true})}}
      }
    })();return fechamento;
  }
  try{
    writer=abrirTentativasComTreino(caminho);leitura=new DatabaseSync(caminho,{readOnly:true});
    leitura.exec('PRAGMA query_only=ON');
    const lab=criarLaboratorioTreinoFixture({tentativas:writer,chavePrivada:segredo,
      ...(autorizarFixture===undefined?{}:{autorizarFixture})});
    const ultimo=criarLeitor({db:leitura,lab,caminho});
    const laboratorio=Object.freeze({...lab,rotas:Object.freeze([...lab.rotas,rotaFechamento]),
      erro:e=>e instanceof FalhaPedido||lab.erro(e),
      agir(rota,dono,b,ms){
        if(rota!==rotaFechamento)return lab.agir(rota,dono,b,ms);
        if(!b||Object.getPrototypeOf(b)!==Object.prototype||!exato(b,[]))throw new FalhaPedido();
        return ultimo(dono,ms);
      }});
    const nao=()=>{throw TypeError('Avulsa fora da bancada')};
    server=criarApi({registros:[],fonte,versaoLote:lote,tentativas:{emitir:nao,olhar:nao,responder:nao},
      laboratorio,origem,agora,chavePrivada:segredo,autenticar:token=>fechado?null:perfis.find(p=>p.token===token)?.id??null});
    const handlers=server.listeners('request');exigir(handlers.length===1);
    const api=handlers[0];server.removeListener('request',api);
    server.on('request',(req,res)=>{
      if(req.headers.host!==new URL(origem).host){res.writeHead(400,{'Cache-Control':'no-store'});res.end();return}
      const a=req.method==='GET'?mapa.get(req.url):null;
      if(!a)return api(req,res);
      res.writeHead(200,{'Content-Type':a.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'});
      res.end(a.dados);
    });
    server.listen(porta,'127.0.0.1');await once(server,'listening');
  }catch(e){await fechar();throw e}
  // Só ao driver Node. Contagens derivadas do MESMO primário, sem
  // conteúdo, horário, alternativas ou identificadores.
  const contagensDeTeste=()=>Object.freeze({
    treinos:leitura.prepare('SELECT count(*) n FROM main.treino_sessoes').get().n,
    etapas:leitura.prepare('SELECT count(*) n FROM main.treino_etapas').get().n,
    terminais:leitura.prepare('SELECT count(*) n FROM main.treino_etapas WHERE terminal IS NOT NULL').get().n,
    tentativas:leitura.prepare('SELECT count(*) n FROM main.tentativas').get().n
  });
  return Object.freeze({url:origem,pinos:Object.keys(pins).length,credencialDeTeste:i=>{
    exigir(!fechado&&(i===0||i===1));return perfis[i].token;
  },contagensDeTeste,fechar});
}
