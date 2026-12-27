import test from 'node:test';
import assert from 'node:assert/strict';
import { criarConsultaBancoPrivado, criarHandlerBancoPrivado } from '../servidor/banco-privado-local.mjs';

import { fixture,png,svg,R,F,S } from './banco-privado-imagens-fixture.mjs';
const query=o=>new URLSearchParams(o);
const call=(c,o)=>c(query(o));
function http(c){
 const host='127.0.0.1:40000',h=criarHandlerBancoPrivado({consulta:c,arquivos:new Map(),host});
 return (o,opt={})=>{
  let status,headers,body;
  const hdr={host,'x-prepara-consulta':'1',...opt.headers};
  const req={method:opt.method??'GET',url:'/api/banco-privado?'+new URLSearchParams(o),headers:hdr,headersDistinct:{host:[hdr.host],...(hdr.origin?{origin:[hdr.origin]}:{})}};
  h(req,{setHeader(){},writeHead(n,v){status=n;headers=v;},end(v){body=v;}});
  return {status,headers,body};
 };
}
const im=(id,imagem,escopo='enunciado',alinea)=>({acao:'imagem',id,imagem,escopo,...(alinea===undefined?{}:{alinea})});
test('ficha mostra só descritores permitidos e resolução por ação/identidade própria',()=>{
 const d=fixture();try{
  const c=criarConsultaBancoPrivado(d);
  const l=call(c,{acao:'listar'});assert.doesNotMatch(JSON.stringify(l),/imagens|i-enun|SENTINELA_ORIGEM_PRIVADA/);
  const q=call(c,{acao:'detalhe',id:'q1'});assert.deepEqual(q.imagens.map(x=>[x.id,x.alinea,x.tipo]),[['i-enun',null,R],['i-fig-a','q1-a',F]]);
  assert.deepEqual(Object.keys(q.imagens[0]).sort(),['alinea','alt','id','mime','tipo']);
  assert.equal(q.imagens[1].alt,'[referência omitida]');
  assert.equal(q.alineas.find(x=>x.id==='q1-a').resolucao_disponivel,true);
  assert.doesNotMatch(JSON.stringify(q),/Solução fictícia|i-sol-|SENTINELA_ORIGEM_PRIVADA|fonte\.invalid|sha256|dados/);
  assert.deepEqual(call(c,{acao:'detalhe',id:'q3'}).imagens,[]);assert.deepEqual(call(c,{acao:'detalhe',id:'q4'}).imagens,[]);
  const p=call(c,{acao:'resolucao',id:'q1'});assert.deepEqual(p.imagens.map(x=>x.id),['i-sol-pai']);
  const a=call(c,{acao:'resolucao',id:'q1',alinea:'q1-a'});assert.equal(a.solucao,null);assert.deepEqual(a.imagens.map(x=>x.id),['i-sol-a']);
  assert.deepEqual(call(c,{acao:'resolucao',id:'q1',alinea:'q1-b'}).imagens,[]);
  assert.throws(()=>call(c,{acao:'resolucao',id:'q1',alinea:'q2-a'}),e=>e.status===404);
  assert.throws(()=>d.exec('DELETE FROM imagens'),/readonly/i);
 }finally{d.close();}
});
test('HTTP devolve bytes/MIME permitidos exclusivamente por ID, pai, alínea, gesto e origem local',()=>{
 const d=fixture();try{
  const request=http(criarConsultaBancoPrivado(d));
  for(const [q,expected,tipo] of [[im('q1','i-enun'),png,'image/png'],[im('q1','i-fig-a','enunciado','q1-a'),png,'image/png'],[im('q1','i-sol-pai','resolucao'),svg,'image/svg+xml'],[im('q1','i-sol-a','resolucao','q1-a'),svg,'image/svg+xml']]){
   const r=request(q);assert.equal(r.status,200);assert.deepEqual(r.body,expected);assert.equal(r.headers['Content-Type'],tipo);assert.equal(r.headers['Content-Length'],expected.length);assert.equal(r.headers['Content-Disposition'],'inline');assert.equal(r.headers['Cache-Control'],'no-store');assert.equal(r.headers['X-Content-Type-Options'],'nosniff');assert.match(r.headers['Content-Security-Policy'],/sandbox; default-src 'none'/);
   assert.doesNotMatch(JSON.stringify(r.headers),/SENTINELA_ORIGEM_PRIVADA|sha256|workspace/);
  }
  for(const q of [
   im('q2','i-enun'),im('q1','i-sol-pai'),im('q1','i-enun','resolucao'),im('q1','i-fig-a'),
   im('q1','i-fig-a','enunciado','q1-b'),im('q1','i-sol-a','resolucao'),im('q1','i-sol-a','resolucao','q2-a'),
   im('q1','i-alinea-fora','enunciado','q2-a'),im('q3','i-reserva'),im('q4','i-visual-hold'),im('q1','i-pub'),
   im('q1','i-tr'),im('q1','i-pto'),im('q1','i-html'),im('q1','i-jpeg'),im('q1','ausente'),im('q2','i-bad-hash'),
   im('q2','i-bad-length'),im('q2','i-too-big'),im('q2','i-bad-png'),im('q2','i-script','resolucao'),
   im('q2','i-href','resolucao'),im('q2','i-doctype','resolucao')
  ])assert.equal(request(q).status,404,JSON.stringify(q));
  assert.equal(request(im('q1','i-enun','outro')).status,400);
  assert.equal(request(im('q1','/workspace/segredo.png')).status,400);
  assert.equal(request({...im('q1','i-enun'),arquivo:'/etc/passwd'}).status,400);
  assert.equal(request(im('q1','i-enun'),{headers:{'x-prepara-consulta':'0'}}).status,403);
  assert.equal(request(im('q1','i-enun'),{headers:{origin:'https://example.invalid'}}).status,400);
  assert.equal(request(im('q1','i-enun'),{headers:{'sec-fetch-site':'cross-site'}}).status,403);
  assert.equal(request(im('q1','i-enun'),{method:'POST'}).status,405);
  assert.equal(request(im('q1','i-enun'),{method:'HEAD'}).status,403);
 }finally{d.close();}
});
test('instantâneo legado sem tabela imagens continua consultável',()=>{
 const d=fixture({comImagens:false});try{
  const c=criarConsultaBancoPrivado(d);
  assert.deepEqual(call(c,{acao:'detalhe',id:'q1'}).imagens,[]);
  assert.deepEqual(call(c,{acao:'resolucao',id:'q1'}).imagens,[]);
  assert.equal(http(c)(im('q1','i-enun')).status,404);
 }finally{d.close();}
});
