import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
async function abrir(t) {
  const app=await iniciarRedacaoP0Local({modo:'somente-fixture-redacao-p0-v1'});
  t.after(()=>app.fechar());
  const post=(rota,body,cookie,headers={})=>fetch(app.url+'/api/redacao/'+rota,{
    method:'POST',headers:{Origin:app.url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...headers},
    body:JSON.stringify(body)});
  async function token(id) {
    const r=await post('sessao',{chave:app.chavesFixture[id]});
    assert.equal(r.status,200);
    const cookie=r.headers.get('set-cookie');
    assert.match(cookie,/HttpOnly; SameSite=Strict/);
    return cookie.split(';')[0];
  }
  const a=await token('alunoA'), b=await token('alunoB'), rev=await token('revisor');
  const envio=(bytes,op=randomUUID(),cookie=a,tipo='application/pdf',headers={})=>fetch(app.url+'/api/redacao/envio',{
    method:'POST',headers:{Origin:app.url,Cookie:cookie,'Content-Type':tipo,'X-Operacao':op,...headers},body:bytes});
  const arquivo=async(nome='pdf')=> Buffer.from(await (await fetch(app.url+'/exemplos-redacao/folha-sintetica.'+nome)).arrayBuffer());
  return {app,a,b,rev,post,envio,arquivo};
}
test('receber/repetir/recuperar no SQLite: um comprovante por operação e titular',async t=>{
  const x=await abrir(t), op=randomUUID(), pdf=await x.arquivo();
  const respostas=await Promise.all([x.envio(pdf,op),x.envio(pdf,op)]);
  assert.deepEqual(respostas.map(r=>r.status).sort(),[200,201]);
  const [a,b]=await Promise.all(respostas.map(r=>r.json()));
  assert.deepEqual(a,b); assert.equal(a.estado,'aguarda_revisao'); assert.match(a.recibo,/^[a-f0-9-]{36}$/);
  assert(!JSON.stringify(a).includes(op));
  assert.deepEqual(await (await x.post('operacao',{operacao:op},x.a)).json(),a);
  assert.equal((await x.post('operacao',{operacao:op},x.b)).status,404);
  assert.equal((await x.envio(await x.arquivo('png'),op,x.a,'image/png')).status,409);
  const fila=await (await x.post('fila',{},x.rev)).json();
  assert.equal(fila.itens.length,1);
  assert.equal((await x.post('fila',{},x.a)).status,404);
  assert.equal((await x.post('consultar',{recibo:a.recibo},x.b)).status,404);
  assert.equal((await x.post('consultar',{recibo:a.recibo})).status,401);
});
test('revisor abre o original e entrega uma única devolutiva apenas ao titular',async t=>{
  const x=await abrir(t);
  const img=await x.arquivo('png');
  const r0=await x.envio(img,randomUUID(),x.a,'image/png');
  assert.equal(r0.status,201);
  const {recibo}=await r0.json();
  const r=await x.post('original',{recibo},x.rev);
  assert.equal(r.status,200); assert.equal(r.headers.get('cache-control'),'no-store');
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),img);
  assert.equal((await x.post('original',{recibo},x.a)).status,404);
  const body={recibo,operacao:randomUUID(),criterio:'Argumentação',
    comentario:'Detalhe como o horário afeta quem trabalha.'};
  assert.equal((await x.post('devolutiva',body,x.b)).status,404);
  const [d1,d2]=await Promise.all([x.post('devolutiva',body,x.rev),x.post('devolutiva',body,x.rev)]);
  assert.equal(d1.status,200); assert.equal(d2.status,200);
  const [a,b]=await Promise.all([d1.json(),d2.json()]);
  assert.deepEqual(a,b); assert.equal(a.estado,'corrigida'); assert.equal(a.devolutiva.comentario,body.comentario);
  assert.equal((await x.post('devolutiva',{...body,comentario:'A devolutiva não pode sobrescrever o texto anterior.'},x.rev)).status,409);
  assert.deepEqual(await (await x.post('consultar',{recibo},x.a)).json(),a);
  assert.equal((await x.post('consultar',{recibo},x.b)).status,404);
});
test('rejeitar bytes não autorizados/formatos e origem inadequada, sem criar recibos',async t=>{
  const x=await abrir(t), pdf=await x.arquivo();
  assert.equal((await x.envio(Buffer.from('arquivo fake'))).status,422);
  assert.equal((await x.envio(pdf,randomUUID(),x.a,'text/plain')).status,415);
  assert.equal((await x.envio(Buffer.alloc(131073))).status,413);
  assert.equal((await x.envio(pdf,randomUUID(),x.a,'application/pdf',{Origin:'https://outro.invalid'})).status,403);
  assert.equal((await x.post('sessao',{chave:x.app.chavesFixture.alunoA},null,{Origin:'https://outro.invalid'})).status,403);
  assert.equal((await x.post('sessao',{chave:'chave de teste inválida'})).status,401);
  assert.equal((await x.post('fila',{},x.rev)).status,200);
  assert.deepEqual(await (await x.post('fila',{},x.rev)).json(),{itens:[]});
  const status=await fetch(x.app.url+'/api/redacao/status?recibo=exemplo',{headers:{Cookie:x.a}});
  assert.equal(status.status,404); assert.equal(status.headers.has('access-control-allow-origin'),false);
});
test('saída descarta autenticação, reiniciar descarta sessões e recibos',async t=>{
  const x=await abrir(t), envio=await x.envio(await x.arquivo()), {recibo}=await envio.json();
  const fora=await x.post('sair',{},x.a);
  assert.equal(fora.status,200); assert.match(fora.headers.get('set-cookie'),/Max-Age=0/);
  assert.equal((await x.post('consultar',{recibo},x.a)).status,401);
  await x.app.fechar();
  const y=await abrir(t);
  assert.equal((await y.post('consultar',{recibo},y.a)).status,404);
  assert.equal((await y.post('consultar',{recibo},x.b)).status,401);
});

test('bancada desativada por padrão, só aceita modo sintético explícito',async()=>{
  await assert.rejects(iniciarRedacaoP0Local(),/Bancada sintética desativada/);
  await assert.rejects(iniciarRedacaoP0Local({modo:'producao'}),/Bancada sintética desativada/);
});
test('servidor isolado não expõe site nem arquivos do projeto',async t=>{
  const x=await abrir(t);
  for (const path of ['/','/index.html','/app/redacao/','/servidor/redacao-p0-local.mjs','/LEIA-ME.txt']) {
    const r=await fetch(x.app.url+path);assert.equal(r.status,404);
    assert.deepEqual(await r.json(),{erro:'rota_indisponivel'});
    assert.equal(r.headers.get('cache-control'),'no-store');
  }
  const exemplo=await fetch(x.app.url+'/exemplos-redacao/folha-sintetica.pdf');
  assert.equal(exemplo.status,200); assert.equal(exemplo.headers.get('cache-control'),'no-store');
});
