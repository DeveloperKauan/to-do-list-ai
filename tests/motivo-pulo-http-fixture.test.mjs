// HTTP loopback de fixture, resposta/motivo exclusivamente sintéticos.
// Nenhuma rota real, conta, UI, arquivo do titular ou autorização de conteúdo.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdtempSync,rmSync,openSync,closeSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {abrirTentativasComTreino,abrirTentativasComTreinoEfemeras} from '../servidor/tentativas.mjs';
import {criarApi} from '../servidor/api.mjs';
import {fonte} from './fonte-ficticia.mjs';
import {criarLaboratorioTreinoFixture,iniciarTreinoFixtureLocal} from './treino-local-fixture.mjs';

const prefixo='/v1/local/treino/',motivo='nao-estudei-conteudo',op=()=>randomUUID();
const zero={respondidas:0,puladas:0,acertos:0,erros:0,semCorrecao:0};
const erroIndisponivel={erro:'motivo_indisponivel'};
const semRegistro={fixture:true,situacao:'sem_registro_de_motivo'};
const confirmado=situacao=>({fixture:true,situacao,motivo});
function chamadas(lab){
 return async(acao,b,perfil=0,{status=200,method='POST',origem=null,fora=false,semToken=false}={})=>{
  const headers={'Content-Type':'application/json'};
  if(!semToken)headers.Authorization='Bearer '+lab.credencialDeTeste(perfil);
  if(origem!==null)headers.Origin=origem;
  const r=await fetch(lab.url+(fora?acao:prefixo+acao),{method,headers,...(method==='POST'?{body:JSON.stringify(b)}:{})});
  assert.equal(r.headers.get('cache-control'),'no-store');
  const body=await r.json();
  assert.equal(r.status,status,JSON.stringify(body));
  return body;
 };
}
async function abrirPrimeira(pedir,plano='A',perfil=0){
 const x=await pedir('iniciar',{operacao:op(),plano},perfil);
 const treinoId=x.treino.treinoId;
 const a=await pedir('abrir',{treinoId,posicao:0,operacao:op()},perfil);
 return {treinoId,posicao:0,recibo:a.atividade.recibo};
}
const pular=(pedir,r,perfil=0)=>pedir('terminar',{...r,operacao:op(),tipo:'pulo'},perfil);
async function leituras(pedir,r,perfil=0){
 return {treino:await pedir('consultar',{treinoId:r.treinoId},perfil),
   retomada:await pedir('retomar',{treinoId:r.treinoId},perfil),
   terminal:await pedir('terminal',r,perfil)};
}
function semVazamento(v){
 assert.doesNotMatch(JSON.stringify(v),/"(?:terminal|treino|treinoId|recibo|item|id|versao|ocorrencia|terminou|dono|evento|acertou|correcao|gabarito|explicacao)"\s*:/u);
}

test('HTTP fixture: pulo primeiro, motivo opcional, replay e readback sem métricas novas',async()=>{
 let ms=Date.UTC(2026,11,25);
 const lab=await iniciarTreinoFixtureLocal({agora:()=>ms++});
 try{
  const pedir=chamadas(lab),ref=await abrirPrimeira(pedir);
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo},0,{status:404}),erroIndisponivel);
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref,0,{status:404}),erroIndisponivel);
  const antes=await pedir('consultar',{treinoId:ref.treinoId});
  assert.equal(antes.treino.cursor,0);assert.deepEqual(antes.treino.resumo,zero);
  // Motivo nunca entra no terminal de pulo existente.
  assert.deepEqual(await pedir('terminar',{...ref,operacao:op(),tipo:'pulo',motivo},0,{status:400}),{erro:'pedido_invalido'});
  assert.deepEqual(await pedir('consultar',{treinoId:ref.treinoId}),antes);
  const pulou=await pular(pedir,ref);
  assert.equal(pulou.situacao,'confirmada');assert.equal(pulou.treino.cursor,1);
  assert.deepEqual(pulou.treino.resumo,{...zero,puladas:1});
  assert.equal(pulou.treino.segundosRestantes,1500);
  const v=await leituras(pedir,ref);
  assert.equal(v.terminal.terminal.tipo,'pulo');assert.equal(v.terminal.terminal.correcao,null);
  const vazio=await pedir('motivo-pulo/consultar',ref);
  assert.deepEqual(vazio,semRegistro);assert.ok(!Object.hasOwn(vazio,'motivo'));semVazamento(vazio);
  const r=await pedir('motivo-pulo',{...ref,motivo});
  assert.deepEqual(r,confirmado('registrada'));semVazamento(r);
  const rr=await pedir('motivo-pulo',{...ref,motivo});
  assert.deepEqual(rr,confirmado('repetida'));semVazamento(rr);
  const l=await pedir('motivo-pulo/consultar',ref);
  assert.deepEqual(l,confirmado('confirmado'));semVazamento(l);
  assert.deepEqual(await leituras(pedir,ref),v);
  const q2=await pedir('abrir',{treinoId:ref.treinoId,posicao:1,operacao:op()});
  assert.equal(q2.situacao,'aberta');
  const atualAntes=await pedir('consultar',{treinoId:ref.treinoId});
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo}),confirmado('repetida'));
  assert.deepEqual(await pedir('consultar',{treinoId:ref.treinoId}),atualAntes);
  assert.deepEqual(atualAntes.treino.resumo,{...zero,puladas:1});
  const ref2={treinoId:ref.treinoId,posicao:1,recibo:q2.atividade.recibo};
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref2,0,{status:404}),erroIndisponivel);
  const resposta=await pedir('terminar',{...ref2,operacao:op(),tipo:'resposta',alternativa:'C',chute:false});
  assert.equal(resposta.situacao,'confirmada');
  const v2=await leituras(pedir,ref2);
  assert.equal(v2.terminal.terminal.tipo,'resposta');
  assert.deepEqual(await pedir('motivo-pulo',{...ref2,motivo},0,{status:404}),erroIndisponivel);
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref2,0,{status:404}),erroIndisponivel);
  assert.deepEqual(await leituras(pedir,ref2),v2);
 }finally{await lab.fechar()}
});

test('HTTP fixture: motivo enum fechado, sem trio/identidade do corpo, dono e recibo próprios',async()=>{
 let ms=Date.UTC(2026,11,25);
 const lab=await iniciarTreinoFixtureLocal({agora:()=>ms++});
 try{
  const pedir=chamadas(lab),ref=await abrirPrimeira(pedir);
  await pular(pedir,ref);
  const antes=await leituras(pedir,ref);
  for(const m of [null,false,'','outro-motivo','NAO-ESTUDEI-CONTEUDO']){
   assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo:m},0,{status:400}),{erro:'pedido_invalido'});
  }
  for(const k of ['dono','id','versao','ocorrencia','item','operacao','capturaCompleta','dica']){
   assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo,[k]:'fixture-extra'},0,{status:400}),{erro:'pedido_invalido'});
  }
  assert.deepEqual(await pedir('motivo-pulo/consultar',{...ref,motivo:null},0,{status:400}),{erro:'pedido_invalido'});
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo},1,{status:404}),erroIndisponivel);
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref,1,{status:404}),erroIndisponivel);
  const errado={...ref,recibo:op()},posErrada={...ref,posicao:1};
  for(const x of [errado,posErrada]){
   assert.deepEqual(await pedir('motivo-pulo',{...x,motivo},0,{status:404}),erroIndisponivel);
   assert.deepEqual(await pedir('motivo-pulo/consultar',x,0,{status:404}),erroIndisponivel);
  }
  const outro=await abrirPrimeira(pedir,'A',1);
  assert.deepEqual(await pedir('motivo-pulo',{...outro,recibo:ref.recibo,motivo},1,{status:404}),erroIndisponivel);
  assert.deepEqual(await pedir('motivo-pulo/consultar',{...outro,recibo:ref.recibo},1,{status:404}),erroIndisponivel);
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo},0,{status:401,semToken:true}),{erro:'sessao_necessaria'});
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo},0,{status:403,origem:'https://example.invalid'}),{erro:'origem_invalida'});
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref,0,{status:404,method:'GET'}),{erro:'rota_indisponivel'});
  assert.deepEqual(await pedir('/v1/treino/motivo-pulo',{...ref,motivo},0,{status:404,fora:true}),{erro:'rota_indisponivel'});
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref),semRegistro);
  assert.deepEqual(await leituras(pedir,ref),antes);
  const cat=await fetch(lab.url+'/v1/catalog');
  assert.equal(cat.status,200);assert.equal((await cat.json()).total,0);
 }finally{await lab.fechar()}
});

test('HTTP fixture: política vigente de treino/resultado também veta motivo, sem escrita falsa',async()=>{
 let ms=Date.UTC(2026,11,25),revogado=null;
 const lab=await iniciarTreinoFixtureLocal({agora:()=>ms++,
  autorizarFixture:r=>!(r.id==='fixture-treino-1'&&r.uso===revogado)});
 try{
  const pedir=chamadas(lab),ref=await abrirPrimeira(pedir);
  await pular(pedir,ref);
  for(const uso of ['treino','resultado']){
   revogado=uso;
   assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo},0,{status:409}),{erro:'treino_indisponivel'});
   assert.deepEqual(await pedir('motivo-pulo/consultar',ref,0,{status:409}),{erro:'treino_indisponivel'});
   revogado=null;
   assert.deepEqual(await pedir('motivo-pulo/consultar',ref),semRegistro);
  }
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo}),confirmado('registrada'));
  revogado='resultado';
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref,0,{status:409}),{erro:'treino_indisponivel'});
  revogado=null;
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref),confirmado('confirmado'));
 }finally{await lab.fechar()}
});

// Mesma casca HTTP real e credenciais sintéticas, com a interface de writer
// fornecida ao laboratório. Não expor serviço avulso ou catálogo fictício.
async function loopbackComWriter(tentativas){
 const segredo=randomBytes(32),token=randomBytes(32).toString('base64url'),principal=randomUUID();
 let ms=Date.UTC(2026,11,25);
 const lab=criarLaboratorioTreinoFixture({tentativas,chavePrivada:segredo});
 const avulsa=()=>{throw new Error('Avulsa fora da fixture')};
 const server=criarApi({registros:[],fonte,versaoLote:'fixture-treino-local-v1',
  origem:'http://127.0.0.1',agora:()=>ms++,laboratorio:lab,chavePrivada:segredo,
  tentativas:{emitir:avulsa,olhar:avulsa,responder:avulsa},
  autenticar:t=>t===token?principal:null});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 return {url:'http://127.0.0.1:'+server.address().port,credencialDeTeste:()=>token,
   fechar:()=>new Promise((ok,falha)=>server.close(e=>e?falha(e):ok()))};
}
async function verificarSemCapacidade(writer){
 const lab=await loopbackComWriter(writer);
 try{
  const pedir=chamadas(lab),ref=await abrirPrimeira(pedir);
  await pular(pedir,ref);
  const antes=await leituras(pedir,ref);
  assert.equal(antes.terminal.terminal.tipo,'pulo');
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo},0,{status:409}),erroIndisponivel);
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref,0,{status:409}),erroIndisponivel);
  assert.deepEqual(await leituras(pedir,ref),antes);
 }finally{await lab.fechar()}
}

test('HTTP loopback: interface antiga sem os dois métodos, nenhum falso readback/capacidade',async()=>{
 const writer=abrirTentativasComTreinoEfemeras();
 try{
  // Testa o contrato antigo que só oferecia os seis métodos; a autoridade
  // SQLite permanece real, mas métodos de motivo não são injetados.
  const {registrarMotivoPuloTreino,consultarMotivoPuloTreino,...legado}=writer;
  assert.equal(typeof legado.registrarMotivoPuloTreino,'undefined');
  assert.equal(typeof legado.consultarMotivoPuloTreino,'undefined');
  await verificarSemCapacidade(legado);
  // Se apenas um método existe, também não há capacidade de motivo.
  const parcial={...legado,registrarMotivoPuloTreino};
  const lab=await loopbackComWriter(parcial);
  try{
   const pedir=chamadas(lab),ref=await abrirPrimeira(pedir);
   await pular(pedir,ref);
   assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo},0,{status:409}),erroIndisponivel);
  }finally{await lab.fechar()}
 }finally{writer.fechar()}
});

test('HTTP fixture: readback incompatível do colaborador falha fechado, whitelist sem campos extras',async()=>{
 const writer=abrirTentativasComTreinoEfemeras();
 let variante='real';
 const s={...writer,consultarMotivoPuloTreino(...args){
  const r=writer.consultarMotivoPuloTreino(...args);
  if(variante==='negativo-extra'&&r.situacao==='sem_registro_de_motivo')
   return {...r,motivo}; // contraprova: falta de sinal não é motivo
  if(r.situacao!=='confirmado')return r;
  if(variante==='trio')return {...r,terminal:{...r.terminal,item:{...r.terminal.item,ocorrencia:'fixture-divergente'}}};
  if(variante==='recibo')return {...r,terminal:{...r.terminal,recibo:op()}};
  if(variante==='tipo')return {...r,terminal:{...r.terminal,tipo:'resposta'}};
  if(variante==='extras')return {...r,extraFixture:'não expor'};
  return r;
 }};
 const lab=await loopbackComWriter(s);
 try{
  const pedir=chamadas(lab),ref=await abrirPrimeira(pedir);
  await pular(pedir,ref);
  variante='negativo-extra';
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref,0,{status:409}),erroIndisponivel);
  variante='real';
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref),semRegistro);
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo}),confirmado('registrada'));
  for(const v of ['trio','recibo','tipo','extras']){
   variante=v;assert.deepEqual(await pedir('motivo-pulo/consultar',ref,0,{status:409}),erroIndisponivel);
  }
  variante='real';const resposta=await pedir('motivo-pulo/consultar',ref);
  assert.deepEqual(resposta,confirmado('confirmado'));semVazamento(resposta);
 }finally{await lab.fechar();writer.fechar()}
});

test('HTTP fixture: ausência só com situação própria, simples e enumerável, sem getters ou símbolos',async()=>{
 const writer=abrirTentativasComTreinoEfemeras();
 let transformar=r=>r,getters=0;
 const s={...writer,consultarMotivoPuloTreino(...args){
  return transformar(writer.consultarMotivoPuloTreino(...args));
 }};
 const lab=await loopbackComWriter(s);
 try{
  const pedir=chamadas(lab),ref=await abrirPrimeira(pedir);await pular(pedir,ref);
  const antes=await leituras(pedir,ref);
  const malformados=[
   // Os dois contraexemplos reproduzíveis da V1.
   r=>Object.assign(Object.create(r),{motivo}),
   r=>Object.defineProperty(r,'motivo',{value:motivo}),
   r=>Object.create(r),
   r=>Object.defineProperty(r,'situacao',{enumerable:false}),
   r=>Object.defineProperty(r,'situacao',{get(){getters++;return 'sem_registro_de_motivo'}}),
   r=>Object.assign(r,{[Symbol('extra')]:motivo}),
   r=>Object.assign(Object.create(null),r),
   r=>({situacao:r.situacao,motivo:null})
  ];
  for(const f of malformados){
   transformar=f;const v=await pedir('motivo-pulo/consultar',ref,0,{status:409});
   assert.deepEqual(v,erroIndisponivel);semVazamento(v);
  }
  assert.equal(getters,0);
  transformar=Object.freeze;
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref),semRegistro);
  assert.deepEqual(await leituras(pedir,ref),antes);
 }finally{await lab.fechar();writer.fechar()}
});

test('HTTP fixture: positivo nas duas ações exige shapes próprios exatos de evidência, terminal e trio',async()=>{
 const writer=abrirTentativasComTreinoEfemeras();
 let transformar=r=>r,getters=0;
 const s={...writer,consultarMotivoPuloTreino(...args){
  return transformar(writer.consultarMotivoPuloTreino(...args));
 },registrarMotivoPuloTreino(...args){
  return transformar(writer.registrarMotivoPuloTreino(...args));
 }};
 const lab=await loopbackComWriter(s);
 try{
  const pedir=chamadas(lab),ref=await abrirPrimeira(pedir);await pular(pedir,ref);
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo}),confirmado('registrada'));
  const antes=await leituras(pedir,ref);
  const campoGetter=(r,k)=>Object.defineProperty(r,k,{get(){getters++;throw new Error('getter não deve ser lido')}});
  const contraProvas=[
   r=>Object.assign(Object.create(r),{situacao:r.situacao,motivo:r.motivo,terminal:r.terminal,terminou:r.terminou}),
   r=>Object.defineProperty(r,'extraFixture',{value:'oculto'}),
   r=>Object.assign(r,{[Symbol('extra')]:'oculto'}),
   r=>Object.assign(Object.create(null),r),
   r=>Object.defineProperty(r,'terminou',{enumerable:false}),
   r=>campoGetter(r,'situacao'),
   r=>campoGetter(r,'motivo'),
   r=>campoGetter(r,'terminal'),
   r=>({...r,terminal:Object.create(r.terminal)}),
   r=>({...r,terminal:Object.defineProperty(r.terminal,'recibo',{enumerable:false})}),
   r=>({...r,terminal:campoGetter(r.terminal,'item')}),
   r=>({...r,terminal:Object.assign(r.terminal,{[Symbol('extra')]:'oculto'})}),
   r=>({...r,terminal:{...r.terminal,extraFixture:'visível'}}),
   r=>({...r,terminal:{...r.terminal,item:Object.create(r.terminal.item)}}),
   r=>({...r,terminal:{...r.terminal,item:Object.defineProperty(r.terminal.item,'ocorrencia',{enumerable:false})}}),
   r=>({...r,terminal:{...r.terminal,item:campoGetter(r.terminal.item,'id')}}),
   r=>({...r,terminal:{...r.terminal,item:Object.assign(r.terminal.item,{[Symbol('extra')]:'oculto'})}}),
   r=>({...r,terminal:{...r.terminal,item:{...r.terminal.item,extraFixture:'visível'}}})
  ];
  for(const f of contraProvas){
   transformar=f;
   const consulta=await pedir('motivo-pulo/consultar',ref,0,{status:409});
   const repeticao=await pedir('motivo-pulo',{...ref,motivo},0,{status:409});
   assert.deepEqual(consulta,erroIndisponivel);semVazamento(consulta);
   assert.deepEqual(repeticao,erroIndisponivel);semVazamento(repeticao);
  }
  assert.equal(getters,0);
  transformar=r=>Object.freeze({...r,terminal:Object.freeze({...r.terminal,item:Object.freeze(r.terminal.item)})});
  assert.deepEqual(await pedir('motivo-pulo/consultar',ref),confirmado('confirmado'));
  assert.deepEqual(await pedir('motivo-pulo',{...ref,motivo}),confirmado('repetida'));
  assert.deepEqual(await leituras(pedir,ref),antes);
 }finally{await lab.fechar();writer.fechar()}
});

// Arquivo sintético legado, sem schema motivo. Sem migrar ou usar dados reais.
test('HTTP arquivo legado: writer antigo segue com pulo mas motivo indisponível, sem ALTER',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'prepara-motivo-http-fixture-')),caminho=join(dir,'fixture.sqlite');
 let raw=null,writer=null;
 try{
  closeSync(openSync(caminho,'wx',0o600));
  raw=new DatabaseSync(caminho);
  raw.exec(`CREATE TABLE treino_etapas (
    treino TEXT NOT NULL, posicao INTEGER NOT NULL, recibo TEXT NOT NULL UNIQUE,
    operacao_abertura TEXT NOT NULL, terminal TEXT, operacao_terminal TEXT, terminou INTEGER,
    PRIMARY KEY (treino,posicao), UNIQUE (treino,operacao_terminal),
    CHECK (posicao >= 0),
    CHECK ((terminal IS NULL AND operacao_terminal IS NULL AND terminou IS NULL)
      OR (terminal IN ('resposta','pulo') AND operacao_terminal IS NOT NULL AND terminou IS NOT NULL))
  ) STRICT;`);
  const ddl=raw.prepare("SELECT sql FROM sqlite_master WHERE name='treino_etapas'").get().sql;
  raw.close();raw=null;
  writer=abrirTentativasComTreino(caminho);
  assert.equal(typeof writer.registrarMotivoPuloTreino,'undefined');
  assert.equal(typeof writer.consultarMotivoPuloTreino,'undefined');
  await verificarSemCapacidade(writer);
  writer.fechar();writer=null;
  raw=new DatabaseSync(caminho);
  assert.equal(raw.prepare("SELECT sql FROM sqlite_master WHERE name='treino_etapas'").get().sql,ddl);
  assert.ok(!raw.prepare("PRAGMA table_info('treino_etapas')").all().some(c=>c.name==='motivo_pulo'));
 }finally{raw?.close();writer?.fechar();rmSync(dir,{recursive:true,force:true})}
});
