import {generateKeyPair,exportJWK,SignJWT} from 'jose';
import {criarVerificadorAccessFixture,perfilFixture as f} from './autoridade-access-fixture.mjs';

const igualdade=(a,b,n)=>{if(a!==b)throw new Error('falha fixture: '+n);};
const confere=(ok,n)=>{if(!ok)throw new Error('falha fixture: '+n);};
const claimsBase=Object.freeze({iss:f.emissor,aud:[f.audiencia],type:'app',sub:'fixture-aluno-a',iat:1800000000,nbf:1800000000,exp:1800000300});
const dataAgora=new Date(1800000001000);
const cab=(kid,extra={})=>({alg:'RS256',typ:'JWT',kid,...extra});
const b64=s=>btoa(s).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
function req(token,mods={}){
  const {headers={},url=f.origem+f.rota,method='POST',body}=mods;
  const h=new Headers({Origin:f.origem,...headers});
  if(token!==null)h.set('Cf-Access-Jwt-Assertion',token);
  return new Request(url,{method,headers:h,...(body===undefined?{}:{body})});
}
export async function executarCenariosAccessFixture(){
  let controles=0;const ok=n=>{controles++;return n;};
  async function par(kid){
    const p=await generateKeyPair('RS256',{modulusLength:2048,extractable:false});
    return {privateKey:p.privateKey,jwk:{...await exportJWK(p.publicKey),kid,alg:'RS256',use:'sig'}};
  }
  const atual=await par('atual-fixture');
  const anterior=await par('anterior-fixture');
  const intruso=await par('intruso-fixture');
  const chaveHmac=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256',length:256},false,['sign']);
  const config={chavesPublicas:[atual.jwk,anterior.jwk],chaveHmac,dataAgora};
  const v=criarVerificadorAccessFixture(config);
  const sign=(p=claimsBase,key=atual,header=cab(key.jwk.kid))=>new SignJWT(p).setProtectedHeader(header).sign(key.privateKey);
  const token=await sign();
  const esperado=await v(req(token));igualdade(esperado.estado,'autorizado_fixture',ok('válido'));
  confere(/^qa-[a-f0-9]{64}$/u.test(esperado.titularRef),ok('referência opaca'));
  igualdade(Object.keys(esperado).sort().join(','),'estado,titularRef',ok('whitelist'));
  const tokenA2=await sign({...claimsBase,iat:1800000001,identity_nonce:'nonce-fixture-a2',email:'a2@example.invalid',device_id:'disp-fixture-a2'});
  igualdade((await v(req(tokenA2))).titularRef,esperado.titularRef,ok('mesma autoridade em tokens distintos'));
  const tokenB=await sign({...claimsBase,sub:'fixture-aluno-b',email:'a2@example.invalid'});
  const b=await v(req(tokenB));igualdade(b.estado,'autorizado_fixture',ok('B válido'));confere(b.titularRef!==esperado.titularRef,ok('B distinto mesmo email'));
  igualdade((await v(req(await sign(claimsBase,anterior)))).titularRef,esperado.titularRef,ok('chave anterior rotativa'));
  const soAtual=criarVerificadorAccessFixture({...config,chavesPublicas:[atual.jwk]});
  igualdade((await soAtual(req(await sign(claimsBase,anterior)))).estado,'negado',ok('chave retirada'));
  igualdade((await soAtual(req(token))).titularRef,esperado.titularRef,ok('mesma referência após rotação JWKS'));
  const negar=async(r,n)=>{igualdade((await v(r)).estado,'negado',ok(n));};
  await negar(req(null),'sem JWT');
  await negar(req(null,{headers:{'Cf-Access-Authenticated-User-Email':'fixture-aluno-a@example.invalid',Cookie:'CF_Authorization=fixture'}}),'email/header/cookie não autenticam');
  await negar(req(token,{url:'https://outro-host.invalid'+f.rota}),'host errado');
  await negar(req(token,{url:f.origem+f.rota+'?titular=fixture-aluno-b'}),'query não admitida');
  await negar(req(token,{headers:{Origin:'https://terceiro.invalid'}}),'origem errada');
  await negar(req(token,{method:'GET'}),'método errado');
  await negar(req(token,{body:'{"dono":"fixture-aluno-b"}'}),'corpo não é autoridade');
  await negar(req(token+','+token),'header duplicado/compacto ambíguo');
  await negar(req(token+'.x'),'compacto com segmento extra');
  await negar(req('X'.repeat(4097)),'tamanho');
  const [h,p,s]=token.split('.');
  const payloadTrocado=b64(JSON.stringify({...claimsBase,sub:'fixture-aluno-b'}));
  await negar(req([h,payloadTrocado,s].join('.')),'payload alterado');
  await negar(req(await sign(claimsBase,intruso,cab(atual.jwk.kid))),'assinatura intrusa com kid correto');
  await negar(req(await sign(claimsBase,intruso)),'kid desconhecido');
  await negar(req(await sign(claimsBase,atual,cab(atual.jwk.kid,{jku:'https://intruso.invalid/jwks'}))),'jku não confiável');
  await negar(req(await sign(claimsBase,atual,cab(atual.jwk.kid,{jwk:intruso.jwk}))),'jwk injetada');
  await negar(req(await sign(claimsBase,atual,cab(atual.jwk.kid,{x5u:'https://intruso.invalid/cert'}))),'x5u não confiável');
  await negar(req(await sign(claimsBase,atual,cab(atual.jwk.kid,{typ:'other'}))),'typ header incorreto');
  await negar(req(b64('{"alg":"none","typ":"JWT","kid":"atual-fixture"}')+'.'+p+'.'),'alg none');
  const hs=crypto.getRandomValues(new Uint8Array(32));
  await negar(req(await new SignJWT(claimsBase).setProtectedHeader({alg:'HS256',typ:'JWT',kid:atual.jwk.kid}).sign(hs)),'alg confusão HMAC');
  for(const [n,valor] of [
    ['iss','https://outro-emissor.invalid'],['aud',['outro-app']],['aud',[f.audiencia,'outro-app']],
    ['aud',f.audiencia],['type','org'],['sub',''],['sub','fixture-aluno-c'],['sub',{id:'fixture-aluno-a'}],
    ['exp',1800000001],['exp',1800000000.5],['nbf',1800000002],['iat',1800000002],['iat',1799999000]
  ])await negar(req(await sign({...claimsBase,[n]:valor})),'claim fora: '+n);
  for(const n of ['iss','aud','exp','iat','nbf','type','sub']){
    const p={...claimsBase};delete p[n];await negar(req(await sign(p)),'claim ausente: '+n);
  }
  await negar(req(await sign({...claimsBase,sub:'',common_name:'cliente-fixture'})),'serviço explícito');
  await negar(req(await sign({...claimsBase,service_token_id:'fixture-service'})),'serviço não representa aluno');
  const injetado=await v(req(token,{headers:{'Cf-Access-Authenticated-User-Email':'b@example.invalid','X-Prepara-Titular':'fixture-aluno-b'}}));
  igualdade(injetado.titularRef,esperado.titularRef,ok('header de identidade não muda sujeito autenticado'));
  // Configuração inválida não habilita verificação.
  const rejeitaConfig=(c,n)=>{let falhou=false;try{criarVerificadorAccessFixture(c);}catch{falhou=true;}confere(falhou,ok(n));};
  rejeitaConfig({...config,chavesPublicas:[]},'JWKS vazia');
  rejeitaConfig({...config,chavesPublicas:[atual.jwk,{...anterior.jwk,kid:atual.jwk.kid}]},'kid duplicado');
  rejeitaConfig({...config,chavesPublicas:[{...atual.jwk,d:'fixture-nao-publica'}]},'material privado recusado');
  rejeitaConfig({...config,dataAgora:new Date(NaN)},'relógio inválido');
  rejeitaConfig({...config,chaveHmac:null},'HMAC ausente');
  // Nunca devolver a chave, token, referência ou claims; apenas número de controles.
  return Object.freeze({estado:'fixture_local',controles});
}
