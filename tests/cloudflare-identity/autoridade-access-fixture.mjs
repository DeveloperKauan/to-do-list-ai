// Fixture de laboratório. Nunca importar por entrypoint de produção.
import {createLocalJWKSet, jwtVerify} from 'jose';

const emissor='https://prepara-equipe-fixture.invalid';
const origem='https://prepara-api-fixture.invalid';
const audiencia='0'.repeat(64);
const sujeitos=new Set(['fixture-aluno-a','fixture-aluno-b']);
const negado=Object.freeze({estado:'negado'});
const base64url=/^[A-Za-z0-9_-]+$/u;
const compacto=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/u;
export const perfilFixture=Object.freeze({emissor,origem,audiencia,rota:'/__qa/autoridade',idadeMaxima:300});

function registroExato(valor,campos){
  if(!valor||typeof valor!=='object'||Object.getPrototypeOf(valor)!==Object.prototype) throw new TypeError('fixture inválida');
  const d=Object.getOwnPropertyDescriptors(valor), k=Reflect.ownKeys(d);
  if(k.length!==campos.length||!campos.every(n=>Object.hasOwn(d,n)&&Object.hasOwn(d[n],'value'))) throw new TypeError('fixture inválida');
  return Object.fromEntries(campos.map(n=>[n,d[n].value]));
}
function chaveLocal(jwk){
  const c=registroExato(jwk,['kty','kid','alg','use','n','e']);
  if(c.kty!=='RSA'||c.alg!=='RS256'||c.use!=='sig'||typeof c.kid!=='string'||
     !/^[a-z0-9-]{1,64}$/u.test(c.kid)||typeof c.n!=='string'||c.n.length<342||
     c.n.length>1024||!base64url.test(c.n)||typeof c.e!=='string'||!base64url.test(c.e)) throw new TypeError('chave local inválida');
  return Object.freeze(c);
}

// JWKs públicas, geradas pelo driver local. Nunca configura URL remota nem
// interpreta jku/jwk/x5u do token. Chave HMAC somente do laboratório, efêmera.
export function criarVerificadorAccessFixture({chavesPublicas,chaveHmac,dataAgora}){
  if(!Array.isArray(chavesPublicas)||chavesPublicas.length<1||chavesPublicas.length>3||
    !(dataAgora instanceof Date)||!Number.isFinite(dataAgora.valueOf())||
    !(chaveHmac instanceof CryptoKey)||chaveHmac.type!=='secret'||chaveHmac.extractable||
    chaveHmac.algorithm?.name!=='HMAC'||chaveHmac.algorithm?.hash?.name!=='SHA-256'||
    chaveHmac.algorithm?.length!==256||!chaveHmac.usages.includes('sign')) throw new TypeError('configuração de laboratório inválida');
  const keys=Array.from(chavesPublicas,chaveLocal);
  if(new Set(keys.map(k=>k.kid)).size!==keys.length) throw new TypeError('kid duplicado');
  const resolver=createLocalJWKSet({keys});
  const agora=dataAgora.valueOf(), instante=Math.floor(agora/1000);
  return async function verificar(req){
    try{
      if(!(req instanceof Request)) return negado;
      const u=new URL(req.url);
      if(u.origin!==origem||u.pathname!==perfilFixture.rota||u.search||u.hash||req.method!=='POST'||
        req.body!==null||req.headers.get('Origin')!==origem) return negado;
      const token=req.headers.get('Cf-Access-Jwt-Assertion');
      if(typeof token!=='string'||token.length>4096||!compacto.test(token)) return negado;
      const {payload:p}=await jwtVerify(token,async (header,compactJws)=>{
        const h=registroExato(header,['alg','typ','kid']);
        if(h.alg!=='RS256'||h.typ!=='JWT'||typeof h.kid!=='string'||!keys.some(k=>k.kid===h.kid)) throw new TypeError('header inválido');
        return resolver(header,compactJws);
      },{
        algorithms:['RS256'],typ:'JWT',issuer:emissor,audience:audiencia,
        currentDate:new Date(agora),clockTolerance:0,maxTokenAge:perfilFixture.idadeMaxima,
        requiredClaims:['iss','aud','exp','iat','nbf','type','sub']
      });
      // Perfil estreito da fixture: audiência singular; sem linked app/service
      // tokens. Impede promovê-lo para identidade de consumidor.
      if(p.type!=='app'||!sujeitos.has(p.sub)||!Array.isArray(p.aud)||p.aud.length!==1||p.aud[0]!==audiencia||
        ['common_name','service_token_id','service_token_status'].some(k=>Object.hasOwn(p,k))||
        ![p.exp,p.iat,p.nbf].every(Number.isSafeInteger)||
        p.iat>instante||p.nbf>instante||p.exp<=instante||p.exp<=p.iat||p.exp<=p.nbf) return negado;
      // Somente namespace de QA; nunca email, identity_nonce, deviceId ou sub
      // em DTO/rota. Prefixo de domínio evita reutilização noutro contrato.
      const material=new TextEncoder().encode(JSON.stringify(['prepara-access-fixture:v1',emissor,p.sub]));
      const mac=await crypto.subtle.sign('HMAC',chaveHmac,material);
      const ref=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,'0')).join('');
      return Object.freeze({estado:'autorizado_fixture',titularRef:'qa-'+ref});
    }catch{return negado;}
  };
}
