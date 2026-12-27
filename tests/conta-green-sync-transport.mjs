// Transporte real da bancada Workerd/Access de QA. Nenhuma credencial em JS.
const BASE='/_qa/conta/';
const CHECK='qa-progress-v2';
const hex=x=>Array.from(new Uint8Array(x),b=>b.toString(16).padStart(2,'0')).join('');
const b64=x=>btoa(String.fromCharCode(...new Uint8Array(x))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const semProva=()=>{throw Error('Prova de admissão indisponível');};
export function criarTransporteContaQa({solicitar=(p,o)=>fetch(p,o),cripto=globalThis.crypto,agora=()=>Date.now()}={}){
 let dispositivo=null,prova=null;
 const utf8=s=>new TextEncoder().encode(s);
 async function post(rota,corpo,extra={}){
  const h={'X-Prepara-Check':CHECK,...extra};
  const op={method:'POST',headers:h,credentials:'same-origin',cache:'no-store',redirect:'error'};
  if(corpo!==undefined){h['Content-Type']='application/json';op.body=JSON.stringify(corpo);}
  const r=await solicitar(BASE+rota,op),texto=await r.text();
  let body=null;
  if(texto){try{body=JSON.parse(texto);}catch{}}
  return {status:r.status,body,corpoVazio:texto===''};
 }
 async function criarChave(){
  const par=await cripto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  return {id:hex(cripto.getRandomValues(new Uint8Array(32))),pub:b64(await cripto.subtle.exportKey('spki',par.publicKey)),privada:par.privateKey};
 }
 const cab=d=>({'X-Prepara-Bootstrap-Id':d.id,'X-Prepara-Bootstrap-Key':d.pub});
 async function assinar(d,suite,challenge,corpo){
  const v=corpo===undefined?[suite,d.id,d.pub,challenge]:[suite,d.id,d.pub,corpo,challenge];
  const assinatura=await cripto.subtle.sign({name:'ECDSA',hash:'SHA-256'},d.privada,utf8(JSON.stringify(v)));
  if(assinatura.byteLength!==64)semProva();
  return {...cab(d),'X-Prepara-Challenge':challenge,'X-Prepara-Proof':b64(assinatura)};
 }
 async function mutar(acao){
  if(acao==='revoke'||acao==='forget-browser'){
   const r=await post(acao);
   if(r.status===204&&r.corpoVazio){dispositivo=null;prova=null;}
   return r;
  }
  if(acao!=='admit'&&acao!=='renovar')semProva();
  if(acao==='renovar'&&!dispositivo)semProva();
  if(!dispositivo)dispositivo=await criarChave();
  const d=dispositivo, t=agora();
  prova=null;
  const c=await post('challenge',undefined,cab(d));
  if(c.status!==200||!c.body||Object.keys(c.body).length!==1||!(/^[a-f0-9]{64}$/.test(c.body.challenge??'')))return c;
  const h=await assinar(d,'prepara-qa-bootstrap:proof:v2',c.body.challenge);
  const r=await post('admit',undefined,h);
  if(r.status===204&&r.corpoVazio)prova={challenge:c.body.challenge,t};
  return r;
 }
 const temChave=()=>!!dispositivo&&!!prova;
 const precisaRenovar=()=>temChave()&&agora()-prova.t>=60000;
 async function importar(corpo){
  if(!temChave()||precisaRenovar())semProva();
  const x=structuredClone(corpo),d=dispositivo,p=prova;
  const h=await assinar(d,'prepara-qa-bootstrap:import:v3',p.challenge,x);
  return post('progress/import',x,h);
 }
 return Object.freeze({
  current:()=>post('current'),mutar,temChave,precisaRenovar,importar,
  progresso(acao,corpo){
   if(!['resume','history','save','complete'].includes(acao))throw Error('Rota QA indisponível');
   return post('progress/'+acao,corpo);
  }
 });
}
