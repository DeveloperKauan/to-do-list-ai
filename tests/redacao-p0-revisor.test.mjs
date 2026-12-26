import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
import {criarRevisorRedacaoP0Fixture} from '../motor/redacao-p0-revisor.mjs';
const modo='somente-fixture-revisor-redacao-p0-v1';
const pdf=()=>readFileSync(new URL('../servidor/fixtures-redacao/folha-sintetica.pdf',import.meta.url));
const foto=()=>readFileSync(new URL('../servidor/fixtures-redacao/folha-sintetica.png',import.meta.url));
const comentarioA='Comentário sintético A sobre organização dos argumentos.';
const comentarioB='Comentário sintético B sobre ligação entre parágrafos.';
function adiar(){let soltar;const promessa=new Promise(ok=>{soltar=ok});return {promessa,soltar};}
async function montar(t,{interceptar=null,gerarOperacao}={}){
  const p0=await iniciarRedacaoP0Local({modo:'somente-fixture-redacao-p0-v1'});
  t.after(()=>p0.fechar());
  async function pedir(rota,{cookie=null,metodo='POST',tipo='application/json',corpo=null,operacao=null}={}){
    const headers={};
    if(cookie)headers.Cookie=cookie;
    if(metodo==='POST')headers.Origin=p0.url;
    if(tipo)headers['Content-Type']=tipo;
    if(operacao)headers['X-Operacao']=operacao;
    const r=await fetch(p0.url+'/api/redacao'+rota,{method:metodo,headers,cache:'no-store',
      ...(corpo===null?{}:{body:corpo})});
    if(rota==='/original'&&r.status===200)return {status:r.status,tipo:r.headers.get('content-type'),
      bytes:new Uint8Array(await r.arrayBuffer())};
    return {status:r.status,dados:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]??null};
  }
  async function login(id){
    const r=await pedir('/sessao',{corpo:JSON.stringify({chave:p0.chavesFixture[id]})});
    assert.equal(r.status,200);assert.ok(r.cookie);return r.cookie;
  }
  const alunoA=await login('alunoA'),alunoB=await login('alunoB');
  let revisor=await login('revisor');
  const operacaoA=randomUUID(),operacaoB=randomUUID();
  const enviar=(cookie,tipo,bytes,operacao)=>pedir('/envio',{cookie,tipo,corpo:bytes,operacao});
  const a=await enviar(alunoA,'application/pdf',pdf(),operacaoA),b=await enviar(alunoB,'image/png',foto(),operacaoB);
  assert.equal(a.status,201);assert.equal(b.status,201);
  const recibos={a:a.dados.recibo,b:b.dados.recibo};
  let ctx={perfil:'revisor',titular:'revisor',geracao:randomUUID()};
  const chamadas=[];
  const ctl=criarRevisorRedacaoP0Fixture({modo,contextoAtual:()=>ctx,gerarOperacao,
    requisitar:async req=>{
      const cookie=revisor; // autoridade capturada antes de await
      chamadas.push({rota:req.rota,corpo:req.corpo});
      const r=await pedir(req.rota,{cookie,corpo:JSON.stringify(req.corpo)});
      const v=req.rota==='/original'&&r.status===200?r:{status:r.status,dados:r.dados};
      return interceptar?await interceptar(req,v):v;
    }});
  const lerAluno=(id,rota)=>pedir(rota,{cookie:id==='alunoA'?alunoA:alunoB,metodo:'GET',tipo:null});
  const lerRevisor=(rota,corpo={})=>pedir(rota,{cookie:revisor,corpo:JSON.stringify(corpo)});
  async function relogin(){
    ctx=null;
    await pedir('/sair',{cookie:revisor});
    revisor=await login('revisor');
    ctx={perfil:'revisor',titular:'revisor',geracao:randomUUID()};
  }
  return {ctl,chamadas,recibos,lerAluno,lerRevisor,relogin,
    retirarA:()=>pedir('/retirar',{cookie:alunoA,corpo:JSON.stringify({operacaoEnvio:operacaoA,operacaoRetirada:randomUUID()})}),
    outro:()=>{ctx={perfil:'aluno',titular:'alunoA',geracao:randomUUID()};}};
}

test('fila mínima, original explícito e publicação manual: só aluno titular recebe devolutiva',async t=>{
  const {ctl,chamadas,recibos,lerAluno,lerRevisor}=await montar(t);
  assert.equal((await ctl.abrirOriginal(recibos.a)).situacao,'bloqueada');
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'bloqueada');
  assert.equal(chamadas.length,0);
  const fila=await ctl.fila();
  assert.equal(fila.dados.itens.length,2);
  for(const i of fila.dados.itens)assert.deepEqual(Object.keys(i).sort(),['estado','formato','recibo']);
  assert.equal((await ctl.abrirOriginal(randomUUID())).situacao,'bloqueada');
  assert.equal(chamadas.length,1);
  const original=await ctl.abrirOriginal(recibos.a);
  assert.equal(original.dados.tipo,'application/pdf');
  assert.equal(createHash('sha256').update(original.dados.bytes).digest('hex'),
    '4b7097b2a128ed56e9b8032312d1ba9424f85b4963a40fb470117604a352c926');
  assert.equal(ctl.cancelar().dados.estado,'fila_disponivel');
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'bloqueada');
  await ctl.abrirOriginal(recibos.a);
  assert.equal((await ctl.publicar({criterio:'Nota',comentario:comentarioA})).situacao,'bloqueada');
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA,nota:1000})).situacao,'bloqueada');
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:'curto'})).situacao,'bloqueada');
  const r=await ctl.publicar({criterio:'Coesão',comentario:comentarioA});
  assert.deepEqual(r,{situacao:'ok',dados:{estado:'publicacao_confirmada',recibo:recibos.a}});
  assert.deepEqual((await lerAluno('alunoA','/ultima-devolutiva')).dados,
    {estado:'devolutiva_disponivel',criterio:'Coesão',comentario:comentarioA});
  assert.deepEqual((await lerAluno('alunoB','/ultima-devolutiva')).dados,{estado:'aguardando_revisao'});
  const pendentes=await ctl.fila();assert.deepEqual(pendentes.dados.itens.map(v=>v.recibo),[recibos.b]);
  assert.equal((await ctl.abrirOriginal(recibos.a)).situacao,'bloqueada');
  assert.equal((await lerRevisor('/historico')).dados.itens.length,1);
  assert.equal(chamadas.filter(v=>v.rota==='/devolutiva').length,1);
});

test('original com bytes adulterados não chega ao revisor nem autoriza publicação; renovar fila',async t=>{
  let primeiro=true;
  const {ctl,chamadas,recibos,lerAluno}=await montar(t,{interceptar:async(req,v)=>{
    if(req.rota==='/original'&&primeiro){primeiro=false;const bytes=new Uint8Array(v.bytes);bytes[0]^=1;return {...v,bytes};}
    return v;
  }});
  await ctl.fila();
  assert.deepEqual(await ctl.abrirOriginal(recibos.a),{situacao:'inconclusiva',dados:{estado:'original_inconclusivo'}});
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'bloqueada');
  assert.equal((await ctl.abrirOriginal(recibos.a)).situacao,'bloqueada');
  await ctl.fila();assert.equal((await ctl.abrirOriginal(recibos.a)).dados.estado,'original_confirmado');
  assert.equal(chamadas.filter(v=>v.rota==='/devolutiva').length,0);
  assert.deepEqual((await lerAluno('alunoA','/ultima-devolutiva')).dados,{estado:'aguardando_revisao'});
});

test('perda pós-COMMIT: consultar histórico compara recibo/conteúdo sem provar operação nem repetir revisão',async t=>{
  const {ctl,chamadas,recibos,lerAluno,lerRevisor}=await montar(t,{interceptar:async(req,v)=>{
    if(req.rota==='/devolutiva'){assert.equal(v.status,200);throw Error('resposta perdida');}
    return v;
  }});
  // Outra correção sintética legítima no histórico; não projetá-la.
  assert.equal((await lerRevisor('/devolutiva',{recibo:recibos.b,operacao:randomUUID(),
    criterio:'Argumentação',comentario:comentarioB})).status,200);
  await ctl.fila();await ctl.abrirOriginal(recibos.a);
  assert.deepEqual(await ctl.publicar({criterio:'Coesão',comentario:comentarioA}),
    {situacao:'inconclusiva',dados:{estado:'publicacao_inconclusiva',recibo:recibos.a}});
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'bloqueada');
  assert.equal((await ctl.fila()).situacao,'bloqueada');
  const r=await ctl.consultarPublicacao();
  assert.deepEqual(r,{situacao:'ok',dados:{estado:'publicacao_observada',recibo:recibos.a}});
  assert.equal(JSON.stringify(r).includes(comentarioB),false);
  assert.deepEqual(chamadas.map(v=>v.rota),['/fila','/original','/devolutiva','/historico']);
  assert.equal((await lerAluno('alunoA','/ultima-devolutiva')).dados.comentario,comentarioA);
  assert.equal((await lerAluno('alunoB','/ultima-devolutiva')).dados.comentario,comentarioB);
});

test('histórico válido porém divergente não confirma, e retorno vazio não permite reenvio',async t=>{
  let historicos=0;
  const {ctl,chamadas,recibos}=await montar(t,{interceptar:async(req,v)=>{
    if(req.rota==='/devolutiva')throw Error('resposta perdida');
    if(req.rota==='/historico'){
      historicos++;
      if(historicos===1)return {status:200,dados:{itens:v.dados.itens.map(x=>({...x,
        devolutiva:{...x.devolutiva,comentario:comentarioB}}))}};
      if(historicos===2)return {status:200,dados:{itens:[]}};
    }
    return v;
  }});
  await ctl.fila();await ctl.abrirOriginal(recibos.a);
  await ctl.publicar({criterio:'Coesão',comentario:comentarioA});
  assert.equal((await ctl.consultarPublicacao()).situacao,'inconclusiva');
  assert.equal((await ctl.consultarPublicacao()).situacao,'inconclusiva');
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'bloqueada');
  assert.equal((await ctl.consultarPublicacao()).dados.estado,'publicacao_observada');
  assert.equal(chamadas.filter(v=>v.rota==='/devolutiva').length,1);
});

test('publicação em voo admite um clique; resposta antiga é descartada após nova geração do revisor',async t=>{
  const entrou=adiar(),soltar=adiar();
  const {ctl,chamadas,recibos,lerAluno,relogin}=await montar(t,{interceptar:async(req,v)=>{
    if(req.rota==='/devolutiva'){entrou.soltar();await soltar.promessa;}return v;
  }});
  await ctl.fila();await ctl.abrirOriginal(recibos.b);
  const p=ctl.publicar({criterio:'Argumentação',comentario:comentarioB});await entrou.promessa;
  try{
    assert.equal((await ctl.publicar({criterio:'Argumentação',comentario:comentarioB})).situacao,'bloqueada');
    assert.equal((await ctl.fila()).situacao,'bloqueada');
    await relogin();
    assert.deepEqual(ctl.estado().dados,{estado:'sem_fila'});
    assert.equal((await ctl.consultarPublicacao()).situacao,'bloqueada');
    assert.deepEqual((await ctl.fila()).dados.itens.map(v=>v.recibo),[recibos.a]);
  }finally{soltar.soltar();}
  assert.deepEqual(await p,{situacao:'descartada',dados:null});
  assert.equal(chamadas.filter(v=>v.rota==='/devolutiva').length,1);
  assert.equal((await lerAluno('alunoB','/ultima-devolutiva')).dados.comentario,comentarioB);
  assert.deepEqual(ctl.estado().dados,{estado:'fila_disponivel'});
});

test('troca durante original descarta bytes; contexto aluno não abre fila ou revisão',async t=>{
  const entrou=adiar(),soltar=adiar();
  const {ctl,chamadas,recibos,outro}=await montar(t,{interceptar:async(req,v)=>{
    if(req.rota==='/original'){entrou.soltar();await soltar.promessa;}return v;
  }});
  await ctl.fila();const p=ctl.abrirOriginal(recibos.a);await entrou.promessa;
  try{
    outro();
    assert.equal(ctl.estado().situacao,'indisponivel');
    assert.equal((await ctl.fila()).situacao,'indisponivel');
    assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'indisponivel');
  }finally{soltar.soltar();}
  assert.deepEqual(await p,{situacao:'descartada',dados:null});
  assert.equal(chamadas.length,2);
});

test('fila com duplicata ou Proxy/getter não produz recibo selecionável, e modo não fixture recusado',async t=>{
  let leituras=0,acessos=0;
  const {ctl,chamadas,recibos}=await montar(t,{interceptar:async(req,v)=>{
    if(req.rota==='/fila'){
      leituras++;
      if(leituras===1)return {status:200,dados:{itens:[...v.dados.itens,v.dados.itens[0]]}};
      if(leituras===2)return {status:200,dados:{itens:v.dados.itens.map(x=>new Proxy(x,
        {get(t,k,r){if(k==='recibo')acessos++;return Reflect.get(t,k,r);}}))}};
    }return v;
  }});
  assert.equal((await ctl.fila()).situacao,'inconclusiva');
  assert.equal((await ctl.abrirOriginal(recibos.a)).situacao,'bloqueada');
  assert.equal((await ctl.fila()).situacao,'inconclusiva');assert.equal(acessos,0);
  assert.equal((await ctl.abrirOriginal(recibos.a)).situacao,'bloqueada');
  assert.equal(chamadas.length,2);
  assert.equal((await ctl.fila()).dados.itens.length,2);
  assert.throws(()=>criarRevisorRedacaoP0Fixture({modo:'producao',contextoAtual:()=>null,requisitar:()=>{}}));
});

test('outra operação publica mesmo recibo e conteúdo: histórico observa resultado, nunca confirma a operação recusada',async t=>{
  const {ctl,chamadas,recibos,lerRevisor}=await montar(t);
  await ctl.fila();await ctl.abrirOriginal(recibos.a);
  const opOutra=randomUUID();
  assert.equal((await lerRevisor('/devolutiva',{recibo:recibos.a,operacao:opOutra,criterio:'Coesão',comentario:comentarioA})).status,200);
  // A mesma revisão visualmente idêntica com operação distinta conflita
  // no P0. O readback do histórico só pode observar o conteúdo publicado.
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'inconclusiva');
  const opNossa=chamadas.find(v=>v.rota==='/devolutiva').corpo.operacao;
  assert.notEqual(opNossa,opOutra);
  assert.deepEqual(await ctl.consultarPublicacao(),{situacao:'ok',dados:{estado:'publicacao_observada',recibo:recibos.a}});
  assert.equal(chamadas.filter(v=>v.rota==='/devolutiva').length,1);
});

test('retirada pelo aluno após abrir original impede correção; histórico ausente não prova publicação',async t=>{
  const {ctl,chamadas,recibos,retirarA,lerAluno,lerRevisor}=await montar(t);
  await ctl.fila();await ctl.abrirOriginal(recibos.a);
  assert.equal((await retirarA()).status,200);
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'inconclusiva');
  assert.equal((await ctl.consultarPublicacao()).situacao,'inconclusiva');
  assert.equal((await ctl.publicar({criterio:'Coesão',comentario:comentarioA})).situacao,'bloqueada');
  assert.deepEqual((await lerAluno('alunoA','/ultima-devolutiva')).dados,{estado:'sem_envio'});
  assert.equal((await lerRevisor('/historico')).dados.itens.length,0);
  assert.equal(chamadas.filter(v=>v.rota==='/devolutiva').length,1);
});
