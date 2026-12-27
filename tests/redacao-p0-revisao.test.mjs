import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {once} from 'node:events';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
const modo='somente-fixture-redacao-p0-v1';
async function bancada(t) {
  const app=await iniciarRedacaoP0Local({modo});
  const interrompiveis=new Set();
  t.after(async()=>{for(const req of interrompiveis)req.destroy();await app.fechar();});
  const post=(rota,body,cookie)=>fetch(app.url+'/api/redacao/'+rota,{method:'POST',
    headers:{Origin:app.url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
  async function entrar(id,antiga) {
    const r=await post('sessao',{chave:app.chavesFixture[id]},antiga);assert.equal(r.status,200);
    return r.headers.get('set-cookie').split(';')[0];
  }
  const a=await entrar('alunoA'),b=await entrar('alunoB'),rev=await entrar('revisor');
  const pdf=Buffer.from(await(await fetch(app.url+'/exemplos-redacao/folha-sintetica.pdf')).arrayBuffer());
  const png=Buffer.from(await(await fetch(app.url+'/exemplos-redacao/folha-sintetica.png')).arrayBuffer());
  async function enviar(cookie,tipo,bytes) {
    const r=await fetch(app.url+'/api/redacao/envio',{method:'POST',headers:{
      Origin:app.url,Cookie:cookie,'Content-Type':tipo,'X-Operacao':randomUUID()},body:bytes});
    assert.equal(r.status,201);return await r.json();
  }
  async function itens(rota,cookie=rev) {
    const r=await post(rota,{},cookie);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    return (await r.json()).itens;
  }
  async function status(cookie) {
    const r=await fetch(app.url+'/api/redacao/status',{headers:{Cookie:cookie}});
    assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    return (await r.json()).itens;
  }
  async function pausar(rota,obj,cookie) {
    const bytes=Buffer.from(JSON.stringify(obj));
    let resolve,reject;
    const fim=new Promise((ok,err)=>{resolve=ok;reject=err;});
    const req=request(app.url+'/api/redacao/'+rota,{method:'POST',headers:{
      Origin:app.url,Cookie:cookie,'Content-Type':'application/json','Content-Length':bytes.length,Expect:'100-continue'}},res=>{
        const chunks=[];res.on('data',c=>chunks.push(c));res.on('error',reject);
        res.on('end',()=>{interrompiveis.delete(req);resolve({status:res.statusCode,body:Buffer.concat(chunks)});});
    });
    interrompiveis.add(req);req.on('error',reject);
    const admitido=once(req,'continue');req.flushHeaders();await admitido;req.write(bytes.subarray(0,1));
    return ()=>{req.end(bytes.subarray(1));return fim;};
  }
  return {app,post,entrar,a,b,rev,pdf,png,enviar,itens,status,pausar};
}
const cmd=(recibo,operacao=randomUUID(),comentario='Comentário manual sintético da revisão.')=>({recibo,operacao,criterio:'Argumentação',comentario});
async function publicada(x,body,rev=x.rev) {
  const r=await x.post('devolutiva',body,rev);assert.equal(r.status,200);
  return await r.json();
}
test('mesma identidade revisora recupera publicação, novo alvo ou corpo divergente conflita sem alterar',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a,'application/pdf',x.pdf),b=await x.enviar(x.b,'image/png',x.png);
  const p=cmd(a.recibo),item=await publicada(x,p);
  assert.deepEqual(await publicada(x,p),item);
  assert.equal((await x.post('devolutiva',{...p,recibo:b.recibo},x.rev)).status,409);
  assert.equal((await x.post('devolutiva',{...p,comentario:'Outro comentário sintético divergente.'},x.rev)).status,409);
  assert.equal((await x.post('devolutiva',{...p,criterio:'Coesão'},x.rev)).status,409);
  assert.equal((await x.post('devolutiva',{...p,operacao:randomUUID()},x.rev)).status,409);
  assert.equal((await x.post('devolutiva',{...p,recibo:randomUUID()},x.rev)).status,404);
  assert.equal((await x.post('devolutiva',p,x.a)).status,404);
  assert.equal((await x.post('devolutiva',p,x.b)).status,404);
  const estadoB=await (await x.post('consultar',{recibo:b.recibo},x.b)).json();
  assert.equal(estadoB.estado,'aguarda_revisao');assert.equal(estadoB.devolutiva,null);
  const revisorNovo=await x.entrar('revisor',x.rev);
  assert.equal((await x.post('devolutiva',p,x.rev)).status,401);
  assert.deepEqual(await publicada(x,p,revisorNovo),item);
  const bNovo=await publicada(x,cmd(b.recibo),revisorNovo);
  assert.equal(bNovo.estado,'corrigida');
  assert.deepEqual(await (await x.post('consultar',{recibo:a.recibo},x.a)).json(),item);
});
test('fila pendente e histórico publicados são distintos; alunos e mídia permanecem isolados',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a,'application/pdf',x.pdf),b=await x.enviar(x.b,'image/png',x.png);
  assert.deepEqual((await x.itens('fila')).map(i=>i.recibo).sort(),[a.recibo,b.recibo].sort());
  assert.deepEqual(await x.itens('historico'),[]);
  const p=cmd(a.recibo),ap=await publicada(x,p);
  assert.deepEqual(await x.itens('fila'),[b]);
  assert.deepEqual(await x.itens('historico'),[ap]);
  assert.deepEqual(await x.status(x.a),[ap]);assert.deepEqual(await x.status(x.b),[b]);
  for(const i of [...await x.itens('fila'),...await x.itens('historico')]){
    assert.deepEqual(Object.keys(i).sort(),['devolutiva','estado','formato','recebidaEm','recibo']);
    assert(!JSON.stringify(i).includes(p.operacao));
  }
  for(const aluno of [x.a,x.b]) {
    assert.equal((await x.post('fila',{},aluno)).status,404);
    assert.equal((await x.post('historico',{},aluno)).status,404);
    for(const recibo of [a.recibo,b.recibo])assert.equal((await x.post('original',{recibo},aluno)).status,404);
  }
  assert.equal((await x.post('consultar',{recibo:a.recibo},x.b)).status,404);
  assert.equal((await x.post('consultar',{recibo:b.recibo},x.a)).status,404);
  const antiga=await x.post('original',{recibo:a.recibo},x.rev);assert.equal(antiga.status,404);
  const original=await x.post('original',{recibo:b.recibo},x.rev);
  assert.equal(original.status,200);assert.equal(original.headers.get('content-type'),'image/png');
  assert.equal(original.headers.get('cache-control'),'no-store');assert.deepEqual(Buffer.from(await original.arrayBuffer()),x.png);
  const bp=await publicada(x,cmd(b.recibo));
  assert.deepEqual(await x.itens('fila'),[]);
  assert.deepEqual(new Set((await x.itens('historico')).map(i=>i.recibo)),new Set([ap.recibo,bp.recibo]));
  assert.equal((await x.post('original',{recibo:b.recibo},x.rev)).status,404);
});
test('histórico revisado pendente não é devolvido após revogar a sessão',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a,'application/pdf',x.pdf),p=cmd(a.recibo);
  await publicada(x,p);
  const concluir=await x.pausar('historico',{},x.rev);
  assert.equal((await x.post('sair',{},x.rev)).status,200);
  const r=await concluir();
  assert.equal(r.status,401);assert.deepEqual(JSON.parse(r.body),{erro:'sessao_necessaria'});
  assert(!r.body.includes(p.comentario));
  assert.equal((await x.post('historico',{},x.a)).status,404);
  const novo=await x.entrar('revisor');
  assert.equal((await x.itens('historico',novo)).length,1);
});

test('duas publicações concorrentes com a mesma operação revisora só confirmam um recibo',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a,'application/pdf',x.pdf),b=await x.enviar(x.b,'image/png',x.png),op=randomUUID();
  const ca=cmd(a.recibo,op),cb=cmd(b.recibo,op);
  const resultados=await Promise.all([x.post('devolutiva',ca,x.rev),x.post('devolutiva',cb,x.rev)]);
  assert.deepEqual(resultados.map(r=>r.status).sort(),[200,409]);
  const indice=resultados.findIndex(r=>r.status===200),item=await resultados[indice].json();
  assert.equal(item.recibo,[a.recibo,b.recibo][indice]);
  const outra=[a,b][1-indice];
  assert.deepEqual(await x.itens('historico'),[item]);
  assert.deepEqual(await x.itens('fila'),[outra]);
  assert.deepEqual(await publicada(x,[ca,cb][indice]),item);
  assert.equal((await x.post('devolutiva',[ca,cb][1-indice],x.rev)).status,409);
});
