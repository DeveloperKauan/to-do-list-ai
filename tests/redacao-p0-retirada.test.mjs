import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {once} from 'node:events';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
async function bancada(t) {
  const app=await iniciarRedacaoP0Local({modo:'somente-fixture-redacao-p0-v1'}),pendentes=new Set();
  t.after(async()=>{for(const req of pendentes)req.destroy();await app.fechar();});
  const post=(rota,body,cookie)=>fetch(app.url+'/api/redacao/'+rota,{method:'POST',
    headers:{Origin:app.url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
  const get=(rota,cookie)=>fetch(app.url+'/api/redacao/'+rota,{headers:cookie?{Cookie:cookie}:{}});
  async function entrar(id,antiga) {
    const r=await post('sessao',{chave:app.chavesFixture[id]},antiga);assert.equal(r.status,200);
    return r.headers.get('set-cookie').split(';')[0];
  }
  const a=await entrar('alunoA'),b=await entrar('alunoB'),rev=await entrar('revisor');
  const pdf=Buffer.from(await(await fetch(app.url+'/exemplos-redacao/folha-sintetica.pdf')).arrayBuffer());
  const envio=(cookie,operacao=randomUUID())=>fetch(app.url+'/api/redacao/envio',{method:'POST',headers:{
    Origin:app.url,Cookie:cookie,'Content-Type':'application/pdf','X-Operacao':operacao},body:pdf});
  async function enviar(cookie,operacao=randomUUID()) {
    const r=await envio(cookie,operacao);assert.equal(r.status,201);
    return {operacao,doc:await r.json()};
  }
  async function ok(rota,body,cookie){
    const r=await post(rota,body,cookie);assert.equal(r.status,200);
    assert.equal(r.headers.get('cache-control'),'no-store');return await r.json();
  }
  async function ler(rota,cookie){
    const r=await get(rota,cookie);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    return await r.json();
  }
  async function pausar(rota,body,cookie){
    const bytes=Buffer.from(JSON.stringify(body));
    let resolve,reject;
    const fim=new Promise((ok,err)=>{resolve=ok;reject=err;});
    const req=request(app.url+'/api/redacao/'+rota,{method:'POST',headers:{
      Origin:app.url,Cookie:cookie,'Content-Type':'application/json','Content-Length':bytes.length,Expect:'100-continue'}},res=>{
        const chunks=[];res.on('data',c=>chunks.push(c));res.on('error',reject);
        res.on('end',()=>{pendentes.delete(req);resolve({status:res.statusCode,body:Buffer.concat(chunks),tipo:res.headers['content-type']});});
    });
    pendentes.add(req);req.on('error',reject);
    const recebido=once(req,'continue');req.flushHeaders();await recebido;req.write(bytes.subarray(0,1));
    return ()=>{req.end(bytes.subarray(1));return fim;};
  }
  return {app,a,b,rev,post,get,entrar,envio,enviar,ok,ler,pausar};
}
const retirar=(operacaoEnvio,operacaoRetirada=randomUUID())=>({operacaoEnvio,operacaoRetirada});
const revisao=(recibo,operacao=randomUUID())=>({recibo,operacao,criterio:'Coesão',comentario:'Comentário sintético de teste.'});
const formaProva=p=>{
  assert.deepEqual(Object.keys(p).sort(),['comprovante','estado']);
  assert.equal(p.estado,'removida_no_registro_ativo');
  assert.match(p.comprovante,/^[0-9a-f-]{36}$/);
  return p;
};
test('retirada de pendente, replay e consulta recuperam mesma prova; envio retirado não ressuscita e B permanece',async t=>{
  const x=await bancada(t),op=randomUUID(),a=await x.enviar(x.a,op),b=await x.enviar(x.b,op);
  const cmd=retirar(op);
  const [p,q]=await Promise.all([x.ok('retirar',cmd,x.a),x.ok('retirar',cmd,x.a)]);
  formaProva(p);assert.deepEqual(p,q);assert(!JSON.stringify(p).includes(a.doc.recibo));
  assert.deepEqual(await x.ok('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},x.a),p);
  assert.equal((await x.post('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},x.b)).status,404);
  assert.equal((await x.post('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},x.rev)).status,404);
  assert.equal((await x.post('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada})).status,401);
  assert.equal((await x.post('consultar',{recibo:a.doc.recibo},x.a)).status,404);
  assert.equal((await x.post('operacao',{operacao:op},x.a)).status,404);
  assert.equal((await x.post('original',{recibo:a.doc.recibo},x.rev)).status,404);
  const reenvio=await x.envio(x.a,op);
  assert.equal(reenvio.status,409);assert.deepEqual(await reenvio.json(),{erro:'envio_retirado'});
  const replayB=await x.envio(x.b,op);assert.equal(replayB.status,200);assert.deepEqual(await replayB.json(),b.doc);
  assert.deepEqual((await x.ler('status',x.a)).itens,[]);
  assert.deepEqual((await x.ler('status',x.b)).itens,[b.doc]);
  assert.deepEqual(await x.ler('resumo',x.a),{redacao:{estado:'sem_envio'}});
  assert.deepEqual(await x.ler('ultima-devolutiva',x.a),{estado:'sem_envio'});
  assert.deepEqual((await x.ok('fila',{},x.rev)).itens,[b.doc]);
  const novo=await x.enviar(x.a);assert.notEqual(novo.doc.recibo,a.doc.recibo);
});
test('retirar publicação remove comentário e histórico ativos e impede reutilizar operação revisora em outro recibo',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a),outro=await x.enviar(x.a),b=await x.enviar(x.b),rv=revisao(a.doc.recibo);
  const publicado=await x.ok('devolutiva',rv,x.rev);
  assert.deepEqual((await x.ok('historico',{},x.rev)).itens,[publicado]);
  assert.deepEqual(await x.ler('ultima-devolutiva',x.a),{estado:'devolutiva_disponivel',criterio:rv.criterio,comentario:rv.comentario});
  const rm=retirar(a.operacao),p=formaProva(await x.ok('retirar',rm,x.a));
  assert(!JSON.stringify(p).includes(rv.comentario));
  assert.deepEqual((await x.ok('historico',{},x.rev)).itens,[]);
  assert.deepEqual((await x.ler('status',x.a)).itens,[outro.doc]);
  assert.deepEqual((await x.ler('status',x.b)).itens,[b.doc]);
  assert.deepEqual(await x.ler('ultima-devolutiva',x.a),{estado:'aguardando_revisao'});
  assert.equal((await x.post('devolutiva',rv,x.rev)).status,404);
  assert.equal((await x.post('devolutiva',{...rv,recibo:outro.doc.recibo},x.rev)).status,409);
  assert.equal((await x.post('devolutiva',{...rv,recibo:b.doc.recibo},x.rev)).status,409);
  assert.deepEqual((await x.ler('status',x.a)).itens,[outro.doc]);
  const novo=await x.ok('devolutiva',revisao(outro.doc.recibo),x.rev);
  assert.equal(novo.estado,'corrigida');
  assert.deepEqual((await x.ok('historico',{},x.rev)).itens,[novo]);
});
test('retiradas concorrentes de chaves distintas: uma confirma, outra não ganha prova; chave divergente conflita',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a),outro=await x.enviar(x.a),b=await x.enviar(x.b,a.operacao);
  const c1=retirar(a.operacao),c2=retirar(a.operacao);
  const r=await Promise.all([x.post('retirar',c1,x.a),x.post('retirar',c2,x.a)]);
  assert.deepEqual(r.map(x=>x.status).sort(),[200,404]);
  const i=r.findIndex(x=>x.status===200),vencedora=[c1,c2][i],perdedora=[c1,c2][1-i],p=formaProva(await r[i].json());
  assert.deepEqual(await x.ok('retirar',vencedora,x.a),p);
  assert.equal((await x.post('consultar-retirada',{operacaoRetirada:perdedora.operacaoRetirada},x.a)).status,404);
  assert.equal((await x.post('retirar',{...vencedora,operacaoEnvio:outro.operacao},x.a)).status,409);
  assert.deepEqual((await x.ler('status',x.a)).itens,[outro.doc]);
  // Mesma chave opaca em outro titular não é a mesma retirada.
  const pb=formaProva(await x.ok('retirar',{operacaoEnvio:b.operacao,operacaoRetirada:vencedora.operacaoRetirada},x.b));
  assert.notEqual(pb.comprovante,p.comprovante);
  assert.deepEqual(await x.ok('consultar-retirada',{operacaoRetirada:vencedora.operacaoRetirada},x.a),p);
  assert.deepEqual(await x.ok('consultar-retirada',{operacaoRetirada:vencedora.operacaoRetirada},x.b),pb);
});
test('retirar após admissão revogada não remove; consulta tardia de prova também exige sessão vigente',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a),cmd=retirar(a.operacao);
  const concluir=await x.pausar('retirar',cmd,x.a);
  const bNovo=await x.entrar('alunoB',x.a);
  const r=await concluir();assert.equal(r.status,401);assert.deepEqual(JSON.parse(r.body),{erro:'sessao_necessaria'});
  const aNovo=await x.entrar('alunoA',bNovo);
  assert.deepEqual((await x.ler('status',aNovo)).itens,[a.doc]);
  assert.equal((await x.post('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},aNovo)).status,404);
  const p=formaProva(await x.ok('retirar',cmd,aNovo));
  const consultar=await x.pausar('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},aNovo);
  assert.equal((await x.post('sair',{},aNovo)).status,200);
  const tardia=await consultar();assert.equal(tardia.status,401);assert(!tardia.body.includes(p.comprovante));
  const aFinal=await x.entrar('alunoA');
  assert.deepEqual(await x.ok('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},aFinal),p);
});
test('original e publicação ainda aguardando corpo de requisição não atravessam retirada confirmada',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a),rv=revisao(a.doc.recibo);
  const original=await x.pausar('original',{recibo:a.doc.recibo},x.rev);
  const publicar=await x.pausar('devolutiva',rv,x.rev);
  formaProva(await x.ok('retirar',retirar(a.operacao),x.a));
  const [pr,rr]=await Promise.all([original(),publicar()]);
  assert.equal(pr.status,404);assert.notEqual(pr.tipo,'application/pdf');
  assert.equal(rr.status,404);
  assert.deepEqual((await x.ok('fila',{},x.rev)).itens,[]);
  assert.deepEqual((await x.ok('historico',{},x.rev)).itens,[]);
  assert.deepEqual(await x.ler('ultima-devolutiva',x.a),{estado:'sem_envio'});
});
test('retirada não autorizada ou inválida não cria marca/prova nem remove registro ativo',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a),cmd=retirar(a.operacao);
  for(const [body,status] of [[{...cmd,email:'dado-sintetico'},400],[{...cmd,operacaoRetirada:'errado'},400],[retirar(randomUUID()),404]]){
    assert.equal((await x.post('retirar',body,x.a)).status,status);
  }
  assert.equal((await x.post('retirar',cmd,x.b)).status,404);
  assert.equal((await x.post('retirar',cmd,x.rev)).status,404);
  assert.equal((await x.post('retirar',cmd)).status,401);
  assert.equal((await x.post('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},x.a)).status,404);
  assert.deepEqual((await x.ler('status',x.a)).itens,[a.doc]);
});
test('capacidade conta marcas retiradas: não permitir crescimentos ilimitados, nem limpar marca para replay',async t=>{
  const x=await bancada(t),primeira=await x.enviar(x.a);
  let ultima;
  for(let i=1;i<32;i++)ultima=await x.enviar(x.a);
  const cmd=retirar(primeira.operacao),p=formaProva(await x.ok('retirar',cmd,x.a));
  assert.equal((await x.ler('status',x.a)).itens.length,31);
  assert.equal((await x.envio(x.a)).status,429);
  assert.equal((await x.envio(x.a,primeira.operacao)).status,409);
  const replay=await x.envio(x.a,ultima.operacao);
  assert.equal(replay.status,200);assert.deepEqual(await replay.json(),ultima.doc);
  assert.deepEqual(await x.ok('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},x.a),p);
});

test('perda do corpo da resposta após retirada: consultar a operação recupera prova sem repetir remoção',async t=>{
  const x=await bancada(t),a=await x.enviar(x.a),cmd=retirar(a.operacao);
  const r=await x.post('retirar',cmd,x.a);
  assert.equal(r.status,200);
  // O navegador perdeu a resposta antes de ler a prova, não inventa outro ID.
  await r.body.cancel();
  const p=formaProva(await x.ok('consultar-retirada',{operacaoRetirada:cmd.operacaoRetirada},x.a));
  assert.deepEqual(await x.ok('retirar',cmd,x.a),p);
  assert.equal((await x.post('retirar',retirar(a.operacao),x.a)).status,404);
  assert.deepEqual((await x.ler('status',x.a)).itens,[]);
});
