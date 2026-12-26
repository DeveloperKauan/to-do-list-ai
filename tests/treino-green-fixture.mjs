// Bancada local do contrato de treino usando os assets reais pinados do green.
// Não modifica prepara/, não usa servidor de produção, não é V20.
import {readFileSync} from 'node:fs';
import {resolve,isAbsolute} from 'node:path';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {criarApi} from '../servidor/api.mjs';
import {abrirTentativasComTreinoEfemeras} from '../servidor/tentativas.mjs';
import {fonte} from './fonte-ficticia.mjs';
import {criarLaboratorioTreinoFixture} from './treino-local-fixture.mjs';

const pins=Object.freeze({
 'prepara/index.html':'cd2bb670522956c04531a588f36a3ed93e7759c0',
 'prepara/app.js':'9b25efa1f672fa4ef83582e83bda15b2f7ef3057',
 'prepara/boot.js':'f05c0b5425dcd0ac9143e308ca019baa3b87f263',
 'prepara/demo.js':'270eeb5abbdc553359a6ff9236cb6c050ea14c9b',
 'prepara/state.js':'d9a90a527ff160f53cc8691760c9fa43dc0226f8',
 'prepara/workspace.js':'1d8cbf8f8d39ad03f761520d53381159e1e6c826',
 'prepara/practice.js':'1d3de35cea80db450d026b57cb4ad315d52aead3',
 'prepara/report.js':'865c0124b595f04d4562ecd1b51f8b2ba87d5313',
 'prepara/ui.js':'722df532a470943d7f5b81ec54415a15574917fa',
 'prepara/plano-semanal.js':'c202010c59e5236187b6025cd7f358aa455ef891',
 'prepara/style.css':'ed23f97868a6206b6fe8abe0e40c5ed30ba88c1f',
 'prepara/motion.css':'760310c5d91869688d1575f3f56dd251ba0da1ff',
 'prepara/acervo.css':'2fa4a507f5db870b2566a9bed9298d54ed6db3c2',
 'prepara/assets/icons.svg':'4f4512786f5181b8fe878b7dec35f3afe96a9955',
 'prepara/assets/miolo.svg':'29915671b97766ad84fe1593225945b4a3ab9876',
 'prepara/assets/studio.svg':'46ea17da6ee6af6822c21f9a5c0e93a8e7fdd2ba',
 'prepara/assets/inter.woff2':'58255ad0e6248b24619ed9b4cd37a2643f2020e1',
 'prepara/assets/plus-jakarta-sans.woff2':'133a785937f8333448efcc836946983a320f0c8a',
 'tests/treino-local-fixture.mjs':'98c112f19eab95c027af0a162c8af000ddd4f536',
 'tests/treino-green-client.js':'d2eb909e136c0ec97217f981f6c16cb005101709',
 'servidor/tentativas.mjs':'f464ce69825a6273f21df79618df7a308103e7c4',
 'servidor/tentativas-operacoes.mjs':'154a58ccf389d3a144387c5770ffc088add37ae3',
 'servidor/api.mjs':'f1dc326dbf465ccb75a3c0c0bfeef515597bb271',
 'motor/integracao.mjs':'0b10a6c4bf4b9c270bc6ac3d90ca2872e01c36c7',
 'motor/plano-inicio-treino.mjs':'02c5cfbbcca91a7d266e0dec3564c26e6e32a350',
 'motor/simulado.mjs':'f3e17f444f6336e086e89bdd12f05358b1268796',
 'motor/aprendizado.mjs':'d7e9dfcd2986b0d3a960d44f70c3e44687f80f1f',
 'motor/caderno.mjs':'731aeabc165bae077cb42f2afd1f210c35740d8f',
 'motor/rubrica.mjs':'b47e063b4ac0fa729b4b996c1e03a3ae4f506b97',
 'tests/fonte-ficticia.mjs':'fd6b50808217ff7bc6bdc20c49a61271e8e3243b'
});
const hash=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const tipo=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':
 p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'font/woff2';
function assets(repo){
 if(typeof repo!=='string'||!isAbsolute(repo))throw new TypeError('Raiz da bancada inválida');
 const mapa=new Map();
 let cliente;
 for(const [p,sha] of Object.entries(pins)){
  const dados=readFileSync(resolve(repo,p));
  if(hash(dados)!==sha)throw new TypeError('Blob divergente: '+p);
  if(p==='tests/treino-green-client.js')cliente=dados;
  if(p.startsWith('prepara/')){
   const rota='/'+p.slice('prepara/'.length);
   mapa.set(rota,{dados,mime:tipo(p)});
  }
 }
 mapa.set('/',mapa.get('/index.html'));
 // app.js é servido byte a byte, mesmo entrypoint da versão normal.
 // Só o módulo de boot neutro é substituído nesta fábrica de teste.
 // O controller físico fica em tests/, não no diretório público prepara/.
 if(!cliente)throw new TypeError('Controller de fixture ausente');
 const bootQA=Buffer.from("export { montarTreinoFixture } from './qa-treino-controller.js';\n");
 mapa.set('/boot.js',{dados:bootQA,mime:'text/javascript; charset=utf-8'});
 mapa.set('/qa-treino-controller.js',{dados:cliente,mime:'text/javascript; charset=utf-8'});
 return mapa;
}
export async function iniciarGreenFixtureLocal({repo,porta,agora=Date.now}){
 if(!Number.isSafeInteger(porta)||porta<1024||porta>65535)throw new TypeError('Porta de QA explícita');
 const mapa=assets(repo),origem='http://127.0.0.1:'+porta;
 const segredo=randomBytes(32),tentativas=abrirTentativasComTreinoEfemeras();
 const lab=criarLaboratorioTreinoFixture({tentativas,chavePrivada:segredo});
 // A prova exige que o primeiro terminal resposta seja confirmado e
 // só então falhe a entrega. Estado da injeção não contém progresso.
 let falhar=true,fechado=false,server;
 const laboratorio=Object.freeze({...lab,agir(rota,dono,b,ms){
  const r=lab.agir(rota,dono,b,ms);
  if(falhar&&rota==='/v1/local/treino/terminar'&&b.tipo==='resposta'&&r.situacao==='confirmada'){
   falhar=false;throw new Error('Falha de entrega da fixture');
  }
  return r;
 }});
 const perfis=[{token:randomBytes(32).toString('base64url'),id:randomUUID()},
  {token:randomBytes(32).toString('base64url'),id:randomUUID()}];
 try{
  const indisponivel=()=>{throw new TypeError('Avulsa fora da bancada')};
  server=criarApi({registros:[],fonte,versaoLote:'fixture-treino-local-v1',tentativas:{
    emitir:indisponivel,olhar:indisponivel,responder:indisponivel},
    laboratorio,origem,agora,chavePrivada:segredo,
    autenticar:token=>fechado?null:perfis.find(p=>p.token===token)?.id??null});
  // Mesma instância/timeout/header limit do servidor de API. Somente
  // GETs exatos do allowlist respondem como arquivo; API mantém handler.
  const handlers=server.listeners('request');
  if(handlers.length!==1)throw new TypeError('Dispatcher não pinado');
  const api=handlers[0];server.removeListener('request',api);
  server.on('request',(req,res)=>{
   const a=req.method==='GET'?mapa.get(req.url):null;
   if(!a)return api(req,res);
   res.writeHead(200,{'Content-Type':a.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(a.dados);
  });
  server.listen(porta,'127.0.0.1');await once(server,'listening');
 }catch(e){if(server?.listening)server.close();tentativas.fechar();throw e}
 return Object.freeze({url:origem,pinos:Object.keys(pins).length,credencialDeTeste:i=>{
   if(fechado||!(i===0||i===1))throw new TypeError('Perfil de QA');return perfis[i].token},
   async fechar(){
    if(fechado)return;fechado=true;
    try{await new Promise((ok,falha)=>server.close(e=>e?falha(e):ok()))}
    finally{tentativas.fechar()}
   }});
}
