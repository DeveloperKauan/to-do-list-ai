import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {once} from 'node:events';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
async function bancada(t) {
  const app=await iniciarRedacaoP0Local({dist:'.', modo:'somente-fixture-redacao-p0-v1'});
  t.after(()=>app.fechar());
  const post=(rota,body,cookie)=>fetch(app.url+'/api/redacao/'+rota,{method:'POST',
    headers:{Origin:app.url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
  async function entrar(id,antiga) {
    const r=await post('sessao',{chave:app.chavesFixture[id]},antiga);assert.equal(r.status,200);
    return r.headers.get('set-cookie').split(';')[0];
  }
  const a=await entrar('alunoA'), b=await entrar('alunoB'), rev=await entrar('revisor');
  const pdf=Buffer.from(await (await fetch(app.url+'/exemplos-redacao/folha-sintetica.pdf')).arrayBuffer());
  async function envio(cookie=a,op=randomUUID()) {
    const r=await fetch(app.url+'/api/redacao/envio',{method:'POST',headers:{
      Origin:app.url,Cookie:cookie,'Content-Type':'application/pdf','X-Operacao':op},body:pdf});
    assert.equal(r.status,201);return await r.json();
  }
  // Node sends 100 Continue then enters the handler synchronously. Hold the
  // body while a second request revokes the admitted synthetic session.
  async function pausar(rota,bytes,cookie,extra={}) {
    bytes=Buffer.isBuffer(bytes)?bytes:Buffer.from(JSON.stringify(bytes),'utf8');
    let resolve,setError;
    const resultado=new Promise((ok,err)=>{resolve=ok;setError=err;});
    const req=request(app.url+'/api/redacao/'+rota,{method:'POST',headers:{Origin:app.url,
      Cookie:cookie,'Content-Type':'application/json','Content-Length':bytes.length,Expect:'100-continue',...extra}},res=>{
        const chunks=[];res.on('data',c=>chunks.push(c));res.on('error',setError);
        res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(chunks),
          type:res.headers['content-type']}));
    });
    req.on('error',setError);
    const admitido=once(req,'continue');
    req.flushHeaders();
    await admitido;
    req.write(bytes.subarray(0,1));
    return {concluir:()=>{req.end(bytes.subarray(1));return resultado;}};
  }
  return {app,post,entrar,a,b,rev,pdf,envio,pausar};
}
const negada=r=>{assert.equal(r.status,401);assert.deepEqual(JSON.parse(r.body),{erro:'sessao_necessaria'});};
test('envio sintético admitido mas ainda não lido não grava após trocar de conta',async t=>{
  const x=await bancada(t),op=randomUUID();
  const espera=await x.pausar('envio',x.pdf,x.a,{'Content-Type':'application/pdf','X-Operacao':op});
  const bNovo=await x.entrar('alunoB',x.a);
  const r=await espera.concluir();
  negada(r);
  const aNovo=await x.entrar('alunoA');
  assert.equal((await x.post('operacao',{operacao:op},aNovo)).status,404);
  assert.equal((await x.post('operacao',{operacao:op},bNovo)).status,404);
});
test('publicação tardia da sessão de revisor revogada não entrega devolutiva',async t=>{
  const x=await bancada(t),{recibo}=await x.envio();
  const body={recibo,operacao:randomUUID(),criterio:'Argumentação',comentario:'Comentário sintético para a bancada.'};
  const espera=await x.pausar('devolutiva',body,x.rev);
  assert.equal((await x.post('sair',{},x.rev)).status,200);
  negada(await espera.concluir());
  const consulta=await (await x.post('consultar',{recibo},x.a)).json();
  assert.equal(consulta.estado,'aguarda_revisao');
  assert.equal(consulta.devolutiva,null);
  // Explicitly signed in again; the same operation can now be committed once.
  const revisorNovo=await x.entrar('revisor');
  const publicada=await x.post('devolutiva',body,revisorNovo);
  assert.equal(publicada.status,200);
  const item=await publicada.json();
  assert.equal(item.estado,'corrigida');
  assert.deepEqual(await (await x.post('devolutiva',body,revisorNovo)).json(),item);
});
test('consulta pendente de A não revela devolutiva ao mudar para B',async t=>{
  const x=await bancada(t),{recibo}=await x.envio();
  const comentario='Comentário sintético privado da conta A.';
  const pub=await x.post('devolutiva',{recibo,operacao:randomUUID(),criterio:'Coesão',comentario},x.rev);
  assert.equal(pub.status,200);
  const espera=await x.pausar('consultar',{recibo},x.a);
  const bNovo=await x.entrar('alunoB',x.a);
  const r=await espera.concluir();negada(r);assert(!r.body.includes(comentario));
  assert.equal((await x.post('consultar',{recibo},bNovo)).status,404);
  const aNovo=await x.entrar('alunoA');
  const item=await(await x.post('consultar',{recibo},aNovo)).json();
  assert.equal(item.devolutiva.comentario,comentario);
});
test('original pendente não sai após revogar sessão revisora',async t=>{
  const x=await bancada(t),{recibo}=await x.envio();
  const espera=await x.pausar('original',{recibo},x.rev);
  assert.equal((await x.post('sair',{},x.rev)).status,200);
  const r=await espera.concluir();negada(r);assert.notEqual(r.type,'application/pdf');
});
