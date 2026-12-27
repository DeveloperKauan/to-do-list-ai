import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomBytes, randomUUID} from 'node:crypto';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {criarApi} from '../servidor/api.mjs';
import {abrirTentativas} from '../servidor/tentativas.mjs';
import {dados, fonte} from './fonte-ficticia.mjs';

const [azul, rosa] = dados;
const ref = ({id,versao,ocorrencia})=>({id,versao,ocorrencia});
const origem = 'http://localhost:3355';
const segredo = randomBytes(32);
const doisHoras = 7200000;
const vetar = {id:azul.id,correcao:'anulada',publicado:false};
const caminha = (id,o=azul)=>({operacao:id,...ref(o)});
const json = async (r,status=200) => (assert.equal(r.status,status),r.json());
const fonteDeTeste = {
  ...fonte,
  criarCatalogo(registros) {
    const {buscar}=fonte.criarCatalogo(registros);
    return {buscar(opcoes) {
      const r=buscar(opcoes);
      // Mesmo que o adaptador retorne novos campos por engano, a API não os repassa.
      r.facetas={prova:[{valor:'ENEM',total:r.total,confidencial:'INTERNO'}],pessoal:['INTERNO']};
      for (const i of r.itens) for (const o of i.ocorrencias) {
        Object.assign(o,{gabarito:'C',fonteCorrecao:'INTERNO',solucao:'PRIVADA',
          url:'https://www.gov.br/inep/'});
        o.trilhas.forEach(t=>Object.assign(t,{editor:'INTERNO'}));
      }
      return r;
    }};
  }
};
async function montar(t) {
  const pasta=mkdtempSync(join(tmpdir(),'prepara-tentativas-'));
  const db=join(pasta,'tentativas.sqlite');
  const credenciais=[randomBytes(32).toString('base64url'),randomBytes(32).toString('base64url')];
  const contas=Object.fromEntries(credenciais.map(c=>[c,randomUUID()]));
  let ms=Date.UTC(2026,1,1);
  const instancias=[];
  t.after(async()=>{
    await Promise.all(instancias.map(async ({s,storage,fechado})=>{
      if (fechado) return;
      await new Promise((ok,fail)=>s.close(err=>err?fail(err):ok()));
      storage.fechar();
    }));
    rmSync(pasta,{recursive:true,force:true});
  });
  return {db, credenciais, contas, adiantar:intervalo=>{ms+=intervalo;}, async iniciar(extra={}) {
    const storage=abrirTentativas(db);
    const s = criarApi({registros:dados, fonte:fonteDeTeste, versaoLote:'lote-v1',
      tentativas:storage, chavePrivada:segredo, origem, agora:()=>ms,
      autenticar:async c=>contas[c], ...extra}).listen(0,'127.0.0.1');
    await once(s,'listening');
    const inst = {s,storage,fechado:false};
    instancias.push(inst);
    const caminho='http://127.0.0.1:'+s.address().port+'/v1/';
    const get = p => fetch(caminho+p);
    const post = (p,b,n=0,cab={}) => fetch(caminho+'tentativas'+p,{
      method:'POST', body:typeof b==='string'?b:JSON.stringify(b),headers:{
        'Content-Type':'application/json', Origin:origem,
        ...(n>=0?{Authorization:'Bearer '+credenciais[n]}:{}), ...cab
      }
    });
    return {get,post,storage,async fechar() {
      await new Promise((ok,fail)=>s.close(err=>err?fail(err):ok()));
      storage.fechar();
      inst.fechado=true;
    }};
  }};
}
function camposPublicos(b) {
  assert.doesNotMatch(JSON.stringify(b),/INTERNO|PRIVADA|gabarito|fonteCorrecao|"solucao"/i);
}

test('GET /v1/catalog tem paginação, facetas e só metadados públicos',async t=>{
  const app=await (await montar(t)).iniciar();
  const get=await app.get('catalog?prova=ENEM&anoAplicacao=2025&caderno=Rosa&q=funcao');
  assert.equal(get.headers.get('cache-control'),'no-store');
  assert.equal(get.headers.get('access-control-allow-origin'),null);
  const b=await json(get);
  assert.equal(b.lote,'lote-v1');
  assert.equal(b.total,1);
  assert.deepEqual(b.itens[0].ocorrencias.map(o=>o.ocorrencia),[rosa.ocorrencia]);
  assert.equal(b.itens[0].ocorrencias[0].url,'https://www.gov.br/inep/');
  assert.equal(b.proximo,null);
  assert.deepEqual(b.facetas,{prova:[{valor:'ENEM',total:1}]});
  camposPublicos(b);
  for (const q of ['__proto__=1','respostas=B','cursor=-1','limite=0','q=a&q=b'])
    await json(await app.get('catalog?'+q),400);
});

test('selecionar → abrir → responder → recuperar após reinício, sem armazenar alternativa nem token',async t=>{
  const local=await montar(t);
  let app=await local.iniciar();
  const pedido=caminha(randomUUID(),rosa);
  const catalogo=await json(await app.get('catalog?prova=ENEM'));
  assert.equal(catalogo.itens[0].ocorrencias.length,2);
  const inicio=await json(await app.post('',pedido));
  assert.deepEqual(await json(await app.post('',pedido)),inicio);
  camposPublicos(inicio);
  assert.deepEqual(inicio,{recibo:inicio.recibo,item:ref(rosa),estado:'aberta',correcao:null});
  const {recibo}=inicio;
  assert.deepEqual(await json(await app.post('/consultar',{recibo})),inicio);
  const tentativa={recibo,alternativa:'C',chute:false};
  const fim=await json(await app.post('/responder',tentativa));
  assert.deepEqual(fim.correcao,{estado:'oficial',acertou:true,explicacao:'EXPLICAÇÃO PRIVADA'});
  assert.equal(fim.estado,'respondida');
  assert.equal(Object.hasOwn(fim,'evento'),false);
  await app.fechar();
  app=await local.iniciar();
  assert.deepEqual(await json(await app.post('/responder',tentativa)),fim);
  assert.deepEqual(await json(await app.post('/consultar',{recibo})),fim);
  await json(await app.post('/responder',{...tentativa,alternativa:'B'}),409);
  await json(await app.post('/responder',{...tentativa,chute:true}),409);
  const db=new DatabaseSync(local.db,{readOnly:true});
  try {
    const rows=db.prepare('SELECT * FROM tentativas').all();
    assert.equal(rows.length,1);
    const evento=JSON.parse(rows[0].evento);
    assert.equal(evento.ambiente,'treino');
    assert.equal(evento.tentativaId,recibo);
    assert.equal(evento.chute,false);
    assert.equal(evento.dica,false);
    assert.equal(evento.acertou,true);
    assert.doesNotMatch(JSON.stringify(rows),/"alternativa"|"gabarito"|Bearer|email|nome/i);
    for (const segredo of [...local.credenciais,...Object.values(local.contas)])
      assert.equal(JSON.stringify(rows).includes(segredo),false);
  } finally {
    db.close();
  }
});

test('sessões isoladas, referência não pode mudar e só o servidor decide ambiente e correção',async t=>{
  const app=await (await montar(t)).iniciar();
  const operacao=randomUUID();
  const certa=await json(await app.post('',caminha(operacao)));
  const {recibo}=certa;
  const semSessao=await app.post('/consultar',{recibo},-1);
  await json(semSessao,401);
  await json(await app.post('/consultar',{recibo},0,{Origin:'https://externo.example'}),403);
  await json(await app.post('/consultar',{recibo},1),404);
  await json(await app.post('/responder',{recibo,alternativa:'B',chute:false},1),404);
  const outra=await json(await app.post('',caminha(operacao),1));
  assert.notEqual(outra.recibo,recibo);
  await json(await app.post('',caminha(operacao,rosa)),409);
  for (const extra of [{acertou:true},{versao:'v2'},{ambiente:'avaliacao'},{resposta:'C'}])
    await json(await app.post('/responder',{recibo,alternativa:'B',chute:false,...extra}),400);
  await json(await app.post('',caminha(randomUUID(),dados[2])),404);
  await json(await app.post('/responder',{recibo,alternativa:'B',chute:null}),400);
  await json(await app.post('/responder',{recibo,alternativa:['B'],chute:false}),400);
  const erro=await json(await app.post('/responder',{recibo,alternativa:'A',chute:true}));
  assert.equal(erro.correcao.acertou,false);
});

test('tentativa aberta vence, mas uma concluída só fica indisponível por atualização/revogação',async t=>{
  const local=await montar(t);
  const app=await local.iniciar();
  const pendente=await json(await app.post('',caminha(randomUUID())));
  const p=await json(await app.post('',caminha(randomUUID(),rosa)));
  const envio={recibo:p.recibo,alternativa:'C',chute:false};
  const salvo=await json(await app.post('/responder',envio));
  local.adiantar(doisHoras);
  await json(await app.post('/consultar',{recibo:pendente.recibo}),410);
  assert.deepEqual(await json(await app.post('/consultar',{recibo:p.recibo})),salvo);
  const mudanca=await local.iniciar({versaoLote:'lote-v2'});
  await json(await mudanca.post('/consultar',{recibo:p.recibo}),409);
  const revogacao=await local.iniciar({registros:[...dados,vetar]}); // mesmo rótulo: defesa em profundidade
  assert.equal((await json(await revogacao.get('catalog?caderno=Rosa'))).total,0);
  await json(await revogacao.post('/responder',envio),409);
  await json(await revogacao.post('',caminha(randomUUID(),rosa)),404);
});

test('cliques concorrentes gravam uma resposta; falha de persistência não libera a correção',async t=>{
  const local=await montar(t);
  const a=await local.iniciar(), b=await local.iniciar();
  const body=caminha(randomUUID());
  const par=await Promise.all([a.post('',body),b.post('',body)].map(async p=>json(await p)));
  const {recibo}=par[0];
  assert.deepEqual(par[0],par[1]);
  const envio={recibo,alternativa:'C',chute:false};
  const r=await Promise.all([a.post('/responder',envio),b.post('/responder',{...envio,alternativa:'B'})]);
  assert.deepEqual(r.map(x=>x.status).sort(),[200,409]);
  const nova=await json(await a.post('',caminha(randomUUID())));
  const semBanco=await local.iniciar({tentativas:{...a.storage,responder(){throw new Error('SEGREDO');}}});
  const falha=await json(await semBanco.post('/responder',{...envio,recibo:nova.recibo}),503);
  assert.deepEqual(falha,{erro:'temporariamente_indisponivel'});
  assert.equal((await json(await a.post('/consultar',{recibo:nova.recibo}))).correcao,null);
});

test('entradas grandes ou inválidas não são ecoadas; banco local precisa ser privado',async t=>{
  const local=await montar(t);
  const app=await local.iniciar();
  await json(await app.post('','{"texto":"'+'x'.repeat(2048)+'"}'),413);
  await json(await app.post('','{'),400);
  await json(await app.post('','[]'),400);
  await json(await app.post('',caminha(randomUUID()),0,{'Content-Type':'text/plain'}),415);
  await json(await app.get('tentativas'),404);
  const f=join(local.db,'..','aberto.sqlite');
  writeFileSync(f,'',{mode:0o644});
  assert.throws(()=>abrirTentativas(f),/privado/);
});

test('fase e idioma filtram a mesma ocorrência e não escolhem uma língua',async t=>{
  const x={...azul,prova:'QA',fase:1,idioma:'en'};
  const y={...rosa,prova:'QA',fase:1,idioma:'es'};
  const z={...dados[2],prova:'QA',fase:2};
  const outra={...x,id:'outra',ocorrencia:'outra-1',prova:'QB'};
  const app=await (await montar(t)).iniciar({registros:[x,y,z,outra]});
  for (const [q,esperadas] of [
    ['prova=QA&fase=1',[x,y]],['prova=QA&fase=1&idioma=es',[y]],
    ['prova=QA&fase=1&idioma=en&caderno=Rosa',[]],['prova=QB&idioma=en',[outra]],
    ['prova=QA&fase=2',[z]],['fase=2&idioma=en',[]],['idioma=undefined',[]],
    ['prova=QA&idioma=en&idioma=es',[x,y]]
  ]) {
    const b=await json(await app.get('catalog?'+q));
    const itens=b.itens.flatMap(i=>i.ocorrencias);
    assert.equal(b.total,new Set(esperadas.map(r=>r.id)).size);
    assert.deepEqual(itens.map(ref),esperadas.map(ref));
    assert.deepEqual(itens.map(o=>o.idioma),esperadas.map(o=>o.idioma));
    assert.deepEqual(itens.map(o=>o.fase),esperadas.map(o=>o.fase));
    camposPublicos(b);
    assert.doesNotMatch(JSON.stringify(b),/enunciado|opcoes|autorizada|completa/);
  }
});

test('documento consultável não emite recibo sem material válido e autorização exata',async t=>{
  const local=await montar(t);
  const [a,b,c,d,e]=azul.opcoes;
  const falhas=[
    {enunciado:undefined},{enunciado:'  '},{opcoes:undefined},{opcoes:[a,b,c,d]},
    {opcoes:[b,a,c,d,e]},{opcoes:[a,b,c,d,d]},{opcoes:[a,b,,d,e]},
    {opcoes:[a,b,c,d,{id:'E',texto:'  '}]},{opcoes:[a,b,c,d,{id:'E',texto:a.texto}]},
    {gabarito:'Z'}, {opcoes:[a,b,c,d],decisao:{perfilAlternativas:'A-D'}},
    {decisao:{autorizada:false}},{decisao:{completa:false}},
    {decisao:{ocorrencia:rosa.ocorrencia}},{decisao:{versaoLote:'anterior'}},
    {decisao:{id:'outro'}},{decisao:{versao:'v2'}},
    {decisao:{perfilAlternativas:null}},{prova:'Enem',opcoes:[a,b,c,d],decisao:{perfilAlternativas:'A-D'}}
  ];
  const registros=falhas.map(({decisao,...f},i)=>({...azul,...f,id:'qa-'+i,ocorrencia:'oc-'+i}));
  const app=await local.iniciar({registros,fonte:{...fonte,autorizarTentativa(r,versaoLote){
    return {...ref(r),versaoLote,autorizada:true,completa:true,perfilAlternativas:'A-E',
      ...falhas[registros.findIndex(o=>o.id===r.id)].decisao};
  }}});
  assert.equal((await json(await app.get('catalog'))).total,registros.length);
  for (const r of registros) await json(await app.post('',caminha(randomUUID(),r)),404);
  const sem=await local.iniciar({fonte:{...fonte,autorizarTentativa:undefined}});
  const pedido=caminha(randomUUID());
  await json(await sem.post('',pedido),404);
  await json(await sem.post('',{...pedido,autorizada:true,completa:true}),400);
  const veto=await local.iniciar({registros:[azul,rosa,vetar]});
  for (const r of [azul,rosa]) await json(await veto.post('',caminha(randomUUID(),r)),404);
  const db=new DatabaseSync(local.db,{readOnly:true});
  try { assert.equal(db.prepare('SELECT count(*) AS n FROM tentativas').get().n,0); }
  finally { db.close(); }
});

test('perfil privado A–D restringe resposta, revalida autorização e isola variante',async t=>{
  const item={...azul,prova:'QA',opcoes:azul.opcoes.slice(0,4)};
  const variante={...item,ocorrencia:'variante',caderno:'Outro'};
  let vigente=true;
  const app=await (await montar(t)).iniciar({registros:[item,variante],
    fonte:{...fonte,autorizarTentativa(r,versaoLote){
      return {...ref(item),versaoLote,autorizada:vigente,completa:true,perfilAlternativas:'A-D'};
    }}});
  const pedido=caminha(randomUUID(),item);
  await json(await app.post('',{...pedido,...ref(variante)}),404);
  const {recibo}=await json(await app.post('',pedido));
  await json(await app.post('/responder',{recibo,alternativa:'E',chute:false}),400);
  assert.equal((await json(await app.post('/consultar',{recibo}))).estado,'aberta');
  const resposta={recibo,alternativa:'B',chute:false};
  vigente=false;
  await json(await app.post('/responder',resposta),409);
  await json(await app.post('/consultar',{recibo}),409);
  await json(await app.post('',pedido),404);
  vigente=true;
  assert.equal((await json(await app.post('/responder',resposta))).correcao.acertou,true);
});

test('avaliador divergente da chave autorizada falha sem gravar e permite resposta consistente',async t=>{
  const local=await montar(t);
  let diverge=true;
  const app=await local.iniciar({fonte:{...fonte,avaliar(r,t){
    const c=fonte.avaliar(r,t);
    return diverge?{...c,acertou:!c.acertou,explicacao:'INTERNO_DIVERGENTE'}:c;
  }}});
  // O mesmo ID tem chaves B e C em ocorrências distintas. Cobrir erro nos dois sentidos.
  const envios=[];
  for (const item of [azul,rosa]) {
    const inicio=await json(await app.post('',caminha(randomUUID(),item)));
    const envio={recibo:inicio.recibo,alternativa:'B',chute:false};
    envios.push(envio);
    assert.deepEqual(await json(await app.post('/responder',envio),503),
      {erro:'temporariamente_indisponivel'});
    assert.deepEqual(await json(await app.post('/consultar',{recibo:inicio.recibo})),inicio);
  }
  const db=new DatabaseSync(local.db,{readOnly:true});
  try {
    const rows=db.prepare('SELECT digest,resultado,evento,respondida FROM tentativas').all();
    assert.equal(rows.length,2);
    assert.ok(rows.every(r=>Object.values(r).every(v=>v===null)));
  } finally { db.close(); }
  diverge=false;
  for (const [i,envio] of envios.entries()) {
    const r=await json(await app.post('/responder',envio));
    assert.equal(r.correcao.acertou,i===0);
    assert.equal(r.estado,'respondida');
    assert.deepEqual(await json(await app.post('/responder',envio)),r);
  }
});
