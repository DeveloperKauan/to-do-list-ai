import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as esperar} from 'node:timers/promises';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
import {criarLeitorRedacaoP0Fixture} from '../motor/redacao-p0-leitura.mjs';
const modo='somente-fixture-leitura-redacao-p0-v1';
const ctx=(titular,geracao=randomUUID())=>Object.freeze({perfil:'aluno',titular,geracao});
const resumo=estado=>({redacao:{estado}});
const comentarioA='Comentário sintético exclusivo A.';
const comentarioA2='Outra devolutiva sintética exclusiva A.';
const comentarioB='Comentário sintético exclusivo B.';
const publicada=comentario=>({estado:'devolutiva_disponivel',criterio:'Coesão',comentario});
const ok=dados=>({situacao:'ok',dados});
const descartada={situacao:'descartada',dados:null};
async function bancada(t){
  const app=await iniciarRedacaoP0Local({modo:'somente-fixture-redacao-p0-v1'});t.after(()=>app.fechar());
  const post=(rota,body,cookie)=>fetch(app.url+'/api/redacao/'+rota,{method:'POST',headers:{
    Origin:app.url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
  const get=(rota,cookie)=>fetch(app.url+'/api/redacao/'+rota,{headers:cookie?{Cookie:cookie}:{}});
  async function entrar(id,antiga){
    const r=await post('sessao',{chave:app.chavesFixture[id]},antiga);assert.equal(r.status,200);
    return r.headers.get('set-cookie').split(';')[0];
  }
  const a=await entrar('alunoA'),b=await entrar('alunoB'),rev=await entrar('revisor');
  const pdf=Buffer.from(await(await fetch(app.url+'/exemplos-redacao/folha-sintetica.pdf')).arrayBuffer());
  async function enviar(cookie){
    const r=await fetch(app.url+'/api/redacao/envio',{method:'POST',headers:{
      Origin:app.url,Cookie:cookie,'Content-Type':'application/pdf','X-Operacao':randomUUID()},body:pdf});
    assert.equal(r.status,201);return (await r.json()).recibo;
  }
  async function publicar(recibo,comentario){
    const r=await post('devolutiva',{recibo,operacao:randomUUID(),criterio:'Coesão',comentario},rev);
    assert.equal(r.status,200);
  }
  async function ler(rota,cookie){
    const r=await get(rota,cookie);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    return await r.json();
  }
  async function fila(rota){
    const r=await post(rota,{},rev);assert.equal(r.status,200);return await r.json();
  }
  return {app,post,get,entrar,a,b,rev,enviar,publicar,ler,fila};
}
test('duas projeções HTTP mínimas do próprio titular: sem envio, pendência e última publicada',async t=>{
  const x=await bancada(t);
  assert.deepEqual(await x.ler('resumo',x.a),resumo('sem_envio'));
  assert.deepEqual(await x.ler('ultima-devolutiva',x.a),{estado:'sem_envio'});
  const rb=await x.enviar(x.b);
  assert.deepEqual(await x.ler('resumo',x.b),resumo('aguardando_revisao'));
  assert.deepEqual(await x.ler('ultima-devolutiva',x.b),{estado:'aguardando_revisao'});
  assert.deepEqual(await x.ler('resumo',x.a),resumo('sem_envio'));
  const ra=await x.enviar(x.a);await x.publicar(ra,comentarioA);
  const ra2=await x.enviar(x.a);
  assert.deepEqual(await x.ler('resumo',x.a),resumo('devolutiva_disponivel'));
  assert.deepEqual(await x.ler('ultima-devolutiva',x.a),publicada(comentarioA));
  assert.deepEqual(await x.ler('ultima-devolutiva',x.b),{estado:'aguardando_revisao'});
  await esperar(15);await x.publicar(ra2,comentarioA2);
  await x.publicar(rb,comentarioB);
  assert.deepEqual(await x.ler('ultima-devolutiva',x.a),publicada(comentarioA2));
  assert.deepEqual(await x.ler('ultima-devolutiva',x.b),publicada(comentarioB));
  for(const rota of ['resumo','ultima-devolutiva']){
    assert.equal((await x.get(rota)).status,401);
    assert.equal((await x.get(rota,x.rev)).status,404);
    assert.equal((await x.get(rota+'?titular=alunoB',x.a)).status,404);
    assert.equal((await x.post(rota,{},x.a)).status,404);
  }
});
test('consultas read-only repetidas não criam recibo, leitura, fila ou mutação de histórico',async t=>{
  const x=await bancada(t),ra=await x.enviar(x.a),rb=await x.enviar(x.b);await x.publicar(ra,comentarioA);
  const foto=async()=>[await x.ler('status',x.a),await x.ler('status',x.b),await x.fila('fila'),await x.fila('historico')];
  const antes=await foto();
  for(let i=0;i<3;i++){
    assert.deepEqual(await x.ler('resumo',x.a),resumo('devolutiva_disponivel'));
    assert.deepEqual(await x.ler('ultima-devolutiva',x.a),publicada(comentarioA));
    assert.deepEqual(await x.ler('resumo',x.b),resumo('aguardando_revisao'));
    assert.deepEqual(await x.ler('ultima-devolutiva',x.b),{estado:'aguardando_revisao'});
  }
  assert.deepEqual(await foto(),antes);assert.equal(antes[2].itens[0].recibo,rb);
});
test('adaptador com HTTP fixture real descarta devolutiva já chegada de A quando a sessão passa a B',async t=>{
  const x=await bancada(t),ra=await x.enviar(x.a),rb=await x.enviar(x.b);
  await x.publicar(ra,comentarioA);await x.publicar(rb,comentarioB);
  let c=ctx('alunoA'),cookie=x.a,soltar,pronto;
  const chegou=new Promise(ok=>{pronto=ok;});
  const leitor=criarLeitorRedacaoP0Fixture({modo,contextoAtual:()=>c,consultar:async rota=>{
    const r=await x.get(rota.slice(1),cookie);if(!r.ok)throw new Error('leitura');
    const dados=await r.json();
    if(rota==='/ultima-devolutiva'&&cookie===x.a){
      await new Promise(ok=>{soltar=ok;pronto();});
    }
    return dados;
  }});
  const a=leitor.devolutiva();await chegou;
  cookie=await x.entrar('alunoB',x.a);c=ctx('alunoB');
  assert.deepEqual(await leitor.resumo(),ok(resumo('devolutiva_disponivel')));
  assert.deepEqual(await leitor.devolutiva(),ok(publicada(comentarioB)));
  soltar();assert.deepEqual(await a,descartada);
  assert.equal((await x.get('ultima-devolutiva',x.a)).status,401);
  cookie=await x.entrar('alunoA',cookie);c=ctx('alunoA');
  assert.deepEqual(await leitor.devolutiva(),ok(publicada(comentarioA)));
});
test('geração não reutilizada e leitura mais recente da mesma camada vencem; canais são independentes',async()=>{
  let c=ctx('alunoA'),fila=[];
  const leitor=criarLeitorRedacaoP0Fixture({modo,contextoAtual:()=>c,
    consultar:rota=>new Promise(resolve=>fila.push({rota,resolve}))});
  const velho=leitor.resumo();const destino=leitor.devolutiva();const novo=leitor.resumo();
  assert.deepEqual(fila.map(x=>x.rota),['/resumo','/ultima-devolutiva','/resumo']);
  fila[2].resolve(resumo('devolutiva_disponivel'));
  fila[1].resolve(publicada(comentarioA));
  assert.deepEqual(await novo,ok(resumo('devolutiva_disponivel')));
  assert.deepEqual(await destino,ok(publicada(comentarioA)));
  fila[0].resolve(resumo('aguardando_revisao'));assert.deepEqual(await velho,descartada);
  const anterior=leitor.devolutiva();c=ctx('alunoA');fila[3].resolve(publicada(comentarioA));
  assert.deepEqual(await anterior,descartada);
  const pendente=leitor.resumo();c=null;fila[4].resolve(resumo('devolutiva_disponivel'));
  assert.deepEqual(await pendente,descartada);
});
test('sem autoridade, modo desativado, falha de transporte ou DTO ambíguo não viram sem envio nem revelam dados extras',async()=>{
  let c=null,chamadas=0,valor=resumo('sem_envio'),falhar=false;
  const consultar=async()=>{chamadas++;if(falhar)throw new Error('offline');return valor;};
  assert.throws(()=>criarLeitorRedacaoP0Fixture({contextoAtual:()=>c,consultar}),/desativada/);
  const uResumo={situacao:'indisponivel',dados:resumo('indisponivel')},uDevolutiva={situacao:'indisponivel',dados:{estado:'indisponivel'}};
  const leitor=criarLeitorRedacaoP0Fixture({modo,contextoAtual:()=>c,consultar});
  assert.deepEqual(await leitor.resumo(),uResumo);assert.deepEqual(await leitor.devolutiva(),uDevolutiva);assert.equal(chamadas,0);
  c={...ctx('alunoA'),perfil:'revisor'};assert.deepEqual(await leitor.resumo(),uResumo);assert.equal(chamadas,0);
  c=ctx('alunoA');falhar=true;assert.deepEqual(await leitor.resumo(),uResumo);falhar=false;
  valor={redacao:{estado:'sem_envio',recibo:randomUUID()}};assert.deepEqual(await leitor.resumo(),uResumo);
  valor={redacao:{estado:'devolutiva_disponivel'},comentario:comentarioA};assert.deepEqual(await leitor.resumo(),uResumo);
  valor={estado:'devolutiva_disponivel'};assert.deepEqual(await leitor.devolutiva(),uDevolutiva);
  valor={...publicada(comentarioA),recibo:randomUUID()};assert.deepEqual(await leitor.devolutiva(),uDevolutiva);
  valor={estado:'sem_envio',comentario:comentarioA};assert.deepEqual(await leitor.devolutiva(),uDevolutiva);
  valor={...publicada(comentarioA),criterio:'nota oficial'};assert.deepEqual(await leitor.devolutiva(),uDevolutiva);
  valor=resumo('indisponivel');assert.deepEqual(await leitor.resumo(),uResumo);
  valor=Object.defineProperty({},'redacao',{enumerable:true,get(){throw new Error('não invocar');}});
  assert.deepEqual(await leitor.resumo(),uResumo);
  valor=publicada(comentarioA);const fim=await leitor.devolutiva();assert.deepEqual(fim,ok(valor));
  assert.ok(Object.isFrozen(fim)&&Object.isFrozen(fim.dados));assert.throws(()=>fim.dados.comentario='muda',TypeError);
});
