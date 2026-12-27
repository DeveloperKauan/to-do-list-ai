import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {request} from 'node:http';
import {criarApi} from '../servidor/api.mjs';
import {abrirTentativasComTreinoEfemeras} from '../servidor/tentativas.mjs';
import {criarLaboratorioTreinoFixture} from './treino-local-fixture.mjs';
import {fonte} from './fonte-ficticia.mjs';

// Apenas identidade sintética e SQLite efêmero. Dois tokens para o mesmo
// titular não significam login real, migração ou revogação distribuída.
test('no loopback, revalida credencial após corpo completo sem trocar titular',{timeout:5000},async t=>{
 const segredo=randomBytes(32),storage=abrirTentativasComTreinoEfemeras();
 const a=randomUUID(),b=randomUUID();
 const [a1,a2,b1]=Array.from({length:3},()=>randomBytes(32).toString('base64url'));
 const contas=new Map([[a1,a],[a2,a],[b1,b]]);
 const origem='http://127.0.0.1',prefixo='/v1/local/treino/';
 let ms=Date.UTC(2026,11,25),vigia=null,indisponivel=null,s;
 t.after(async()=>{
  if(s){s.closeAllConnections();await new Promise((ok,fail)=>s.close(e=>e?fail(e):ok()));}
  storage.fechar();
 });
 s=criarApi({registros:[],fonte,versaoLote:'fixture-treino-local-v1',tentativas:storage,
  chavePrivada:segredo,origem,agora:()=>ms++,
  laboratorio:criarLaboratorioTreinoFixture({tentativas:storage,chavePrivada:segredo}),
  autenticar:async token=>{
   if(token===indisponivel)throw new Error('Falha sintética da identidade');
   const principal=contas.get(token)??null;
   if(vigia?.token===token){const {liberar}=vigia;vigia=null;liberar();}
   return principal;
  }}).listen(0,'127.0.0.1');
 await once(s,'listening');
 const porta=s.address().port,base=origem+':'+porta+prefixo;
 const op=()=>randomUUID();
 async function post(acao,body,token,status=200){
  const r=await fetch(base+acao,{method:'POST',headers:{Origin:origem,
   Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'no-store');
  return r.json();
 }
 async function abrir(token,plano){
  const {treino}=await post('iniciar',{operacao:op(),plano},token);
  const {atividade}=await post('abrir',{treinoId:treino.treinoId,posicao:0,operacao:op()},token);
  return {treinoId:treino.treinoId,posicao:0,recibo:atividade.recibo,operacao:op(),tipo:'pulo'};
 }
 // Enviar cabeçalhos, esperar a primeira consulta de identidade e só então
 // alterar a autoridade sintética. Não depende de timer ou autenticação real.
 async function corpoAtrasado(body,token,alterar){
  const json=JSON.stringify(body);
  const autenticada=new Promise(ok=>{vigia={token,liberar:ok};});
  let req;
  const resposta=new Promise((ok,fail)=>{
   req=request({hostname:'127.0.0.1',port:porta,path:prefixo+'terminar',method:'POST',
    headers:{Origin:origem,Authorization:'Bearer '+token,'Content-Type':'application/json',
     'Content-Length':Buffer.byteLength(json)}},res=>{
    let data='';res.setEncoding('utf8');res.on('data',s=>data+=s);
    res.on('end',()=>ok({status:res.statusCode,body:JSON.parse(data),
     cache:res.headers['cache-control']}));res.on('error',fail);
   });
   req.on('error',fail);req.flushHeaders();
  });
  try{
   await Promise.race([autenticada,resposta.then(()=>{throw new Error('Corpo incompleto não deveria executar a solicitação');})]);
   alterar();req.end(json);
   return await resposta;
  }finally{if(!req.destroyed)req.destroy();vigia=null;}
 }
 const pa=await abrir(a1,'A'),pb=await abrir(b1,'B');
 const antesA=await post('retomar',{},a2),antesB=await post('retomar',{},b1);
 assert.equal(antesA.atividade.recibo,pa.recibo);
 assert.notEqual(antesA.treino.treinoId,antesB.treino.treinoId);
 assert.deepEqual(await post('retomar',{treinoId:pa.treinoId},b1,404),{erro:'treino_indisponivel'});
 // Revogação após headers e antes do corpo: nada deve chegar ao escritor.
 const revogada=await corpoAtrasado(pa,a1,()=>contas.delete(a1));
 assert.deepEqual(revogada,{status:401,body:{erro:'sessao_necessaria'},cache:'no-store'});
 assert.deepEqual(await post('retomar',{},a2),antesA);
 assert.deepEqual(await post('retomar',{},b1),antesB);
 assert.deepEqual(await post('retomar',{},a1,401),{erro:'sessao_necessaria'});
 // Mesmo token remapeado para B enquanto o corpo de uma operação de B
 // estava em trânsito: revalidar sem vincular o dono permitiria a mutação.
 contas.set(a1,a);
 const remap=await corpoAtrasado(pb,a1,()=>contas.set(a1,b));
 assert.deepEqual(remap,{status:401,body:{erro:'sessao_necessaria'},cache:'no-store'});
 assert.deepEqual(await post('retomar',{},a2),antesA);
 assert.deepEqual(await post('retomar',{},b1),antesB);
 // Erro do adaptador na segunda leitura não libera conteúdo ou gravação.
 contas.set(a1,a);
 const falha=await corpoAtrasado(pa,a1,()=>{indisponivel=a1;});
 assert.deepEqual(falha,{status:503,body:{erro:'temporariamente_indisponivel'},cache:'no-store'});
 assert.deepEqual(await post('retomar',{},a2),antesA);
 indisponivel=null;
 // Outra credencial válida do mesmo titular continua o mesmo progresso.
 const terminal=await post('terminar',pa,a2);
 assert.equal(terminal.situacao,'confirmada');
 assert.equal(terminal.treino.cursor,1);
 assert.equal(terminal.treino.resumo.puladas,1);
 assert.equal((await post('terminar',pa,a2)).situacao,'repetida');
 assert.deepEqual(await post('retomar',{},b1),antesB);
});
