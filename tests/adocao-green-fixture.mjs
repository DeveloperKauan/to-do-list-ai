// Bancada Node exclusiva, três destinos loopback fixos compartilham uma
// única autoridade SQLite. Só A-origem pode consentir a cópia. A2/B leem
// seu resumo desta bancada, nunca escolhem titular pelo HTTP. Sem login real.
import {readFileSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {bank} from '../prepara/demo.js';
import {validarPlanoSemanal,DIAS_PLANO} from '../prepara/plano-semanal.js';
import {proporAdocaoConvidadoFixture as propor,selarPreimagemAdocaoFixture as selar} from '../motor/adocao-convidado-fixture.mjs';
import {schemaAdocaoFixture,criarAdocaoSqliteFixture} from './adocao-convidado-sqlite-fixture.mjs';
const REVISAO='270eeb5abbdc553359a6ff9236cb6c050ea14c9b';
const fonteFixture=Object.freeze({revisao:REVISAO,ids:Object.freeze(bank.map(q=>q.id))});
const modoEsperado='somente-fixture-adocao-green-v1';
const canais=['origem','segundo','outro'];
const pinos=Object.freeze({
  "prepara/index.html": "cd2bb670522956c04531a588f36a3ed93e7759c0",
  "prepara/app.js": "b2e4370f7d9497349e170b8c97c27692b19f3bf4",
  "prepara/boot.js": "f05c0b5425dcd0ac9143e308ca019baa3b87f263",
  "prepara/demo.js": "270eeb5abbdc553359a6ff9236cb6c050ea14c9b",
  "prepara/state.js": "d9a90a527ff160f53cc8691760c9fa43dc0226f8",
  "prepara/workspace.js": "1d8cbf8f8d39ad03f761520d53381159e1e6c826",
  "prepara/practice.js": "1d3de35cea80db450d026b57cb4ad315d52aead3",
  "prepara/report.js": "865c0124b595f04d4562ecd1b51f8b2ba87d5313",
  "prepara/ui.js": "722df532a470943d7f5b81ec54415a15574917fa",
  "prepara/plano-ui.js": "bc73fa15e8c3275f67b3135014feb2ab9f5d8a7c",
  "prepara/plano-semanal.js": "c202010c59e5236187b6025cd7f358aa455ef891",
  "prepara/style.css": "ed23f97868a6206b6fe8abe0e40c5ed30ba88c1f",
  "prepara/motion.css": "760310c5d91869688d1575f3f56dd251ba0da1ff",
  "prepara/acervo.css": "2fa4a507f5db870b2566a9bed9298d54ed6db3c2",
  "prepara/acervo.js": "ad0764c0295924ef32e0d272d76d81efd53f1245",
  "prepara/acervo-indice.js": "feb3c3743760761d4b84127562c5062e472bfb51",
  "prepara/acervo-provao-indice.js": "545df2f59011b229d24c784e9d48e4501c020528",
  "prepara/acervo-enem.json": "54d3d88eab8453d20face15a48d0ad14be6df72a",
  "prepara/acervo-provao.json": "002e044b5f9f948c1d937aca0e123e80229a8438",
  "prepara/assets/icons.svg": "4f4512786f5181b8fe878b7dec35f3afe96a9955",
  "prepara/assets/miolo.svg": "29915671b97766ad84fe1593225945b4a3ab9876",
  "prepara/assets/studio.svg": "46ea17da6ee6af6822c21f9a5c0e93a8e7fdd2ba",
  "prepara/assets/inter.woff2": "58255ad0e6248b24619ed9b4cd37a2643f2020e1",
  "prepara/assets/plus-jakarta-sans.woff2": "133a785937f8333448efcc836946983a320f0c8a",
  "motor/adocao-convidado-fixture.mjs": "1d45b3532b04f20aeed54e7f92901e3e651096f5",
  "tests/adocao-convidado-sqlite-fixture.mjs": "b8b18799f25a7069bef553f93b5bcb0e6004d165",
  "tests/adocao-green-client.js": "0fb5ed813fa4309695f47fba83f005cccf5da7c1"
});
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const exigir=v=>{if(!v)throw TypeError('Bancada de adoção indisponível')};
const vazio=()=>({revisao:0,plano:null,marcacoes:[],adocoes:[]});
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const resumo=(s,situacao)=>Object.freeze({fixture:true,situacao,quantidade:s.marcacoes.length,
  objetivo:s.plano?.objetivo??null,minutosSemana:s.plano===null?null:s.plano.semana.reduce((a,d)=>a+d.minutos,0)});
export function criarNucleoAdocaoGreenFixture({modo,contaEmConflito=false}={}){
  exigir(modo===modoEsperado&&typeof contaEmConflito==='boolean');
  const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON;'+schemaAdocaoFixture);
  const inserir=db.prepare('INSERT INTO qa_adocao_contas VALUES (?,0,?)');
  for(const titular of ['fx-A','fx-B']){
    const s=vazio();
    if(titular==='fx-A'&&contaEmConflito)s.plano=validarPlanoSemanal({versao:1,objetivo:'Fuvest',semana:DIAS_PLANO.map(dia=>({dia,minutos:40}))});
    inserir.run(titular,JSON.stringify(s));
  }
  const provas=new WeakMap(),lista=new Map();
  for(const canal of canais){
    const contextoInterno=Object.freeze({}),p={titular:canal==='outro'?'fx-B':'fx-A',contexto:randomUUID(),geracao:1};
    db.prepare('INSERT INTO qa_adocao_contextos VALUES (?,?,?,1)').run(p.contexto,p.titular,p.geracao);
    provas.set(contextoInterno,p);lista.set(canal,contextoInterno);
  }
  const adapter=criarAdocaoSqliteFixture({db,fonteFixture,resolverProvaFixture:c=>provas.get(c)});
  let operacao=null,fechado=false;
  function prova(canal){
    exigir(!fechado&&lista.has(canal));const contextoInterno=lista.get(canal),p=provas.get(contextoInterno);
    const r=db.prepare('SELECT titular,geracao,vigente FROM main.qa_adocao_contextos WHERE contexto=?').get(p.contexto);
    exigir(r?.titular===p.titular&&r.geracao===p.geracao&&r.vigente===1);return {contextoInterno,p};
  }
  function snapshot(p){
    const r=db.prepare('SELECT revisao,snapshot FROM main.qa_adocao_contas WHERE titular=?').get(p.titular);
    exigir(r);const s=JSON.parse(r.snapshot);exigir(s.revisao===r.revisao);return s;
  }
  function consulta(canal){
    const {p}=prova(canal);
    db.exec('BEGIN');
    try{
      const s=snapshot(p);
      let situacao=canal==='origem'?'sem_copia':'apenas_resumo';
      if(canal==='origem'&&operacao){
        const {id,pedido,selo}=operacao;
        const c=db.prepare('SELECT operacao,preimagem_sha256,estado,revisao_confirmada FROM main.qa_adocao_concessoes WHERE id=? AND titular=?').get(id,p.titular);
        exigir(c&&c.operacao===pedido.operacaoId&&c.preimagem_sha256===selo.preimagemSha256);
        const r=propor({fonteFixture,contaConfirmada:s,origemAutorizada:id,pedido});
        if(r.estado==='ja_registrada_no_snapshot'){
          exigir(c.estado==='consumida'&&r.registroAdocao.operacaoId===pedido.operacaoId&&r.registroAdocao.revisao===c.revisao_confirmada);
          situacao='confirmada';
        }else{
          exigir(c.estado==='pendente'&&c.revisao_confirmada===null);
          situacao=r.estado==='proposta'?'nao_confirmada':'conflito';
        }
      }
      prova(canal);
      const vista=resumo(s,situacao);db.exec('COMMIT');return vista;
    }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
  }
  function confirmar(canal,x){
    exigir(canal==='origem');
    const {contextoInterno,p}=prova(canal);
    exigir(exato(x,['confirmacaoExplicita','plano','marcacoes'])&&x.confirmacaoExplicita===true&&
      Array.isArray(x.marcacoes)&&x.marcacoes.length<=512);
    const plano=x.plano===null?null:validarPlanoSemanal(x.plano);
    const marcacoes=x.marcacoes.map(v=>{
      exigir(exato(v,['historicoId','itemId','demoRevisao'])&&uuid(v.historicoId)&&
        fonteFixture.ids.includes(v.itemId)&&v.demoRevisao===REVISAO);
      return {historicoId:v.historicoId,itemId:v.itemId,demoRevisao:v.demoRevisao};
    });
    exigir(plano!==null||marcacoes.length>0);
    // Somente o processo sintético monta ID, contexto, revisão e selo.
    // Nenhum parâmetro de destino ou autenticação é aceito do navegador.
    if(!operacao){
      const id=randomUUID(),pedido={operacaoId:randomUUID(),revisaoEsperada:snapshot(p).revisao,plano,marcacoes};
      const selo=selar({fonteFixture,origemAutorizada:id,pedido});
      db.prepare("INSERT INTO main.qa_adocao_concessoes VALUES (?,?,?,?,'pendente',NULL)").run(id,p.titular,selo.operacaoId,selo.preimagemSha256);
      operacao={id,pedido,selo}; // ponteiro da operação em teste, não outro ledger
    }
    const {id,pedido,selo}=operacao;
    const novo={operacaoId:pedido.operacaoId,revisaoEsperada:pedido.revisaoEsperada,plano,marcacoes};
    exigir(selar({fonteFixture,origemAutorizada:id,pedido:novo}).preimagemSha256===selo.preimagemSha256);
    // O único writer é o CAS existente. O leitor de consulta separado
    // decide se o recibo e sua revisão foram realmente confirmados.
    adapter.adotar({contextoInterno,concessaoId:id,pedido});
  }
  function revogarOrigem(){
    const {p}=prova('origem');
    db.prepare('UPDATE main.qa_adocao_contextos SET vigente=0 WHERE contexto=?').run(p.contexto);
  }
  const contagens=()=>Object.freeze({concessoes:db.prepare('SELECT count(*) n FROM main.qa_adocao_concessoes').get().n,
    consumidas:db.prepare("SELECT count(*) n FROM main.qa_adocao_concessoes WHERE estado='consumida'").get().n,
    revisoes:db.prepare('SELECT sum(revisao) n FROM main.qa_adocao_contas').get().n});
  return Object.freeze({consulta,confirmar,revogarOrigem,contagens,fechar(){if(!fechado){fechado=true;db.close()}}});
}
const raiz=new URL('../',import.meta.url),ler=p=>readFileSync(new URL(p,raiz));
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':
  p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.json')?'application/json; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
const cabecalhos={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
const responder=(res,status,tipo,b)=>{res.writeHead(status,{...cabecalhos,'Content-Type':tipo});res.end(b)};
const json=(res,status,b)=>responder(res,status,'application/json; charset=utf-8',JSON.stringify(b));
async function corpo(req){
  exigir(req.headers['content-type']==='application/json'&&!req.headers['content-encoding']);
  const partes=[];let n=0;
  for await(const b of req){n+=b.length;exigir(n<=100000);partes.push(b)}
  const s=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(partes)),x=JSON.parse(s);
  exigir(JSON.stringify(x)===s);return x;
}
export async function iniciarAdocaoGreenFixture({modo,contaEmConflito=false}={}){
  exigir(modo===modoEsperado);
  const arquivos=new Map();
  for(const [p,h] of Object.entries(pinos)){
    const b=ler(p);exigir(blob(b)===h);
    if(p.startsWith('prepara/'))arquivos.set('/'+p.slice(8),{b,tipo:mime(p)});
    if(p==='tests/adocao-green-client.js')arquivos.set('/qa-adocao-controller.js',{b,tipo:mime(p)});
  }
  arquivos.set('/',arquivos.get('/index.html'));
  arquivos.set('/boot.js',{b:Buffer.from("export const montarTreinoFixture=null;\nexport { montarConversaoFixture } from './qa-adocao-controller.js';\n"),tipo:mime('boot.js')});
  const nucleo=criarNucleoAdocaoGreenFixture({modo,contaEmConflito});
  const ativos=[],urls={};let fecharP=null;
  async function abrir(canal){
    let url,servidor=createServer({requestTimeout:12000,headersTimeout:8000,maxHeaderSize:8192},async(req,res)=>{
      try{
        if(req.headers.host!==new URL(url).host){json(res,400,{erro:'indisponivel'});return}
        if(req.method==='GET'&&req.url==='/qa/adocao/situacao'){
          json(res,200,nucleo.consulta(canal));return;
        }
        if(canal==='origem'&&req.method==='POST'&&req.url==='/qa/adocao/confirmar'){
          if(req.headers.origin!==url){json(res,403,{erro:'indisponivel'});return}
          nucleo.confirmar(canal,await corpo(req));res.writeHead(204,cabecalhos);res.end();return;
        }
        // O outro dispositivo e B são canais de leitura do driver, não
        // páginas de login ou cópias fictícias do app.
        if(canal==='origem'&&req.method==='GET'&&arquivos.has(req.url)){
          const arq=arquivos.get(req.url);responder(res,200,arq.tipo,arq.b);return;
        }
        json(res,404,{erro:'indisponivel'});
      }catch{if(!res.headersSent)json(res,400,{erro:'indisponivel'});else res.end()}
    });
    servidor.listen(0,'127.0.0.1');await once(servidor,'listening');
    ativos.push(servidor);url='http://127.0.0.1:'+servidor.address().port;urls[canal]=url;
  }
  function fechar(){
    return fecharP??=(async()=>{try{await Promise.all(ativos.map(s=>new Promise((ok,erro)=>s.close(e=>e?erro(e):ok()))))}finally{nucleo.fechar()}})();
  }
  try{for(const c of canais)await abrir(c)}catch(e){await fechar();throw e}
  return Object.freeze({urls:Object.freeze(urls),pinos:Object.keys(pinos).length,fechar,
    revogarOrigem:nucleo.revogarOrigem,contagens:nucleo.contagens});
}
