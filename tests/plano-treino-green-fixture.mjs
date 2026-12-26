// Bancada composta: mesmo origin, dois boots reais do green, uma única
// autoridade SQLite do writer opt-in. Somente questões sintéticas de teste.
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
const MODO='somente-fixture-plano-treino-v1',lote='fixture-treino-planejado-v1';
const exigir=ok=>{if(!ok)throw TypeError('Bancada de plano/treino indisponível')};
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
  "motor/simulado.mjs": "f3e17f444f6336e086e89bdd12f05358b1268796",
  "motor/aprendizado.mjs": "d7e9dfcd2986b0d3a960d44f70c3e44687f80f1f",
  "motor/caderno.mjs": "731aeabc165bae077cb42f2afd1f210c35740d8f",
  "motor/rubrica.mjs": "b47e063b4ac0fa729b4b996c1e03a3ae4f506b97",
  "tests/fonte-ficticia.mjs": "fd6b50808217ff7bc6bdc20c49a61271e8e3243b",
  "tests/plano-treino-green-client.js": "4bd9a2a24420a1079eaf05a615c0827bc09901a5",
  "prepara/plano-ui.js": "bc73fa15e8c3275f67b3135014feb2ab9f5d8a7c",
  "prepara/acervo.js": "ad0764c0295924ef32e0d272d76d81efd53f1245",
  "prepara/acervo-enem.json": "54d3d88eab8453d20face15a48d0ad14be6df72a",
  "prepara/acervo-indice.js": "feb3c3743760761d4b84127562c5062e472bfb51",
  "prepara/acervo-provao-indice.js": "545df2f59011b229d24c784e9d48e4501c020528",
  "prepara/acervo-provao.json": "002e044b5f9f948c1d937aca0e123e80229a8438",
  "motor/plano-inicio-treino.mjs": "02c5cfbbcca91a7d266e0dec3564c26e6e32a350"
});
const hash=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const tipo=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':
 p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.json')?'application/json; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
function assets(repo){
  exigir(typeof repo==='string'&&isAbsolute(repo));
  const mapa=new Map();
  for(const [p,sha] of Object.entries(pins)){
    const dados=readFileSync(resolve(repo,p));exigir(hash(dados)===sha);
    if(p.startsWith('prepara/')){
      const rel=p.slice(8),arq={dados,mime:tipo(p)};
      mapa.set('/'+rel,arq);mapa.set('/treino/'+rel,arq);
    }
    if(p==='tests/treino-green-client.js')mapa.set('/treino/qa-treino-controller.js',{dados,mime:tipo(p)});
    if(p==='tests/plano-treino-green-client.js')mapa.set('/qa-plano-treino-controller.js',{dados,mime:tipo(p)});
  }
  mapa.set('/',mapa.get('/index.html'));mapa.set('/treino/',mapa.get('/treino/index.html'));
  mapa.set('/boot.js',{dados:Buffer.from("export const montarTreinoFixture=null;\nexport { montarConversaoFixture } from './qa-plano-treino-controller.js';\n"),mime:tipo('boot.js')});
  mapa.set('/treino/boot.js',{dados:Buffer.from("import { montarTreinoFixture as base } from './qa-treino-controller.js';\nexport function montarTreinoFixture(){base({planejado:true})}\n"),mime:tipo('boot.js')});
  return mapa;
}
function leitorInterno(db,caminho){
  const info=db.prepare('PRAGMA database_list').all();
  exigir(info.length===1&&info[0].name==='main'&&info[0].file===realpathSync(caminho)&&
    db.prepare('PRAGMA query_only').get().query_only===1);
  const treino=db.prepare("SELECT treino AS treinoId,lote,plano,ordem,cursor,total,estado FROM main.treino_sessoes WHERE dono=? AND treino=? AND lote=?");
  const joinEtapas=` FROM main.treino_sessoes s JOIN main.treino_etapas e ON e.treino=s.treino
    LEFT JOIN main.tentativas t ON t.recibo=e.recibo WHERE s.dono=? AND s.lote=?`;
  const incompativel=db.prepare('SELECT count(*) n'+joinEtapas+' AND (t.recibo IS NULL OR t.dono IS NOT s.dono OR t.lote IS NOT s.lote)');
  const vistos=db.prepare('SELECT DISTINCT t.item id'+joinEtapas+' AND t.dono=s.dono AND t.lote=s.lote ORDER BY t.item');
  function ler(f){
    db.exec('BEGIN');
    try{const r=f();db.exec('COMMIT');return r}
    catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
  }
  return {
    modo:MODO,
    lerTreino:(dono,id)=>ler(()=>{const r=treino.get(dono,id,lote);return r?{...r,plano:JSON.parse(r.plano),ordem:JSON.parse(r.ordem)}:null}),
    // Exposição só de IDs com etapa realmente aberta e vínculo da mesma
    // autoridade. Não inferir vistos da seleção do Planner ou da demo.
    vistosAntes:dono=>ler(()=>{exigir(incompativel.get(dono,lote).n===0);return vistos.all(dono,lote).map(r=>r.id)})
  };
}
export async function iniciarPlanoTreinoGreenFixture({modo,repo,porta,agora=Date.now,autorizarFixture}={}){
  exigir(modo===MODO&&Number.isSafeInteger(porta)&&porta>=1024&&porta<=65535&&typeof agora==='function'&&
    (autorizarFixture===undefined||typeof autorizarFixture==='function'));
  const mapa=assets(repo),origem='http://127.0.0.1:'+porta,segredo=randomBytes(32);
  const pasta=mkdtempSync(join(tmpdir(),'prepara-plano-treino-fixture-')),caminho=join(pasta,'registro.sqlite');
  let writer,leitura,server,fechado=false,fechamento=null;
  const perfis=[{token:randomBytes(32).toString('base64url'),id:randomUUID()},
    {token:randomBytes(32).toString('base64url'),id:randomUUID()}];
  function fechar(){
    if(fechamento)return fechamento;fechado=true;
    fechamento=(async()=>{
      try{if(server?.listening)await new Promise((ok,erro)=>server.close(e=>e?erro(e):ok()))}
      finally{try{leitura?.close()}finally{try{writer?.fechar()}finally{rmSync(pasta,{recursive:true,force:true})}}}
    })();return fechamento;
  }
  try{
    writer=abrirTentativasComTreino(caminho);leitura=new DatabaseSync(caminho,{readOnly:true});
    leitura.exec('PRAGMA query_only=ON');
    const laboratorio=criarLaboratorioTreinoFixture({tentativas:writer,chavePrivada:segredo,
      planejadoFixture:leitorInterno(leitura,caminho),...(autorizarFixture===undefined?{}:{autorizarFixture})});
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
        'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'});res.end(a.dados);
    });
    server.listen(porta,'127.0.0.1');await once(server,'listening');
  }catch(e){await fechar();throw e}
  // Somente ao driver Node: métricas de contagem da autoridade, não do
  // browser nem prova de sincronização real.
  const contagensDeTeste=()=>Object.freeze({
    treinos:leitura.prepare('SELECT count(*) n FROM main.treino_sessoes').get().n,
    etapas:leitura.prepare('SELECT count(*) n FROM main.treino_etapas').get().n,
    terminais:leitura.prepare('SELECT count(*) n FROM main.treino_etapas WHERE terminal IS NOT NULL').get().n,
    tentativas:leitura.prepare('SELECT count(*) n FROM main.tentativas').get().n
  });
  return Object.freeze({url:origem,pinos:Object.keys(pins).length,credencialDeTeste:i=>{
    exigir(!fechado&&(i===0||i===1));return perfis[i].token},contagensDeTeste,fechar});
}
