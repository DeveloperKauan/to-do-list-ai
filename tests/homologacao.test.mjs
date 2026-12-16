import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {iniciarHomologacao} from '../servidor/homologacao.mjs';
import {dados,fonte} from './fonte-ficticia.mjs';

const mapa=[...dados.slice(0,2),...Array.from({length:4},(_,i)=>({
  ...dados[0], id:'q'+(i+2),ocorrencia:'azul-'+(i+2),numero:String(i+2)
}))].map(r=>({...r,classificacao:'revisada',revisorClassificacao:'fictício',segundos:20}));
const ref=({id,versao,ocorrencia})=>({id,versao,ocorrencia});
const seguinte={prova:'ENEM',trilha:mapa[0].trilhas[0],segundosRestantes:90};
const semGabarito=x=>assert.doesNotMatch(JSON.stringify(x),/gabarito|fonteCorrecao|EXPLICAÇÃO PRIVADA|explicacao|evento|acertou/i);
async function abrir(t,extra={}) {
  let ms=Date.UTC(2026,11,16,19);
  const app=await iniciarHomologacao({registros:mapa,fonte,versaoLote:'fixture',agora:()=>ms,...extra});
  t.after(()=>app.fechar());
  const a=app.emitirCredencialLocal(), b=app.emitirCredencialLocal();
  const post=async (rota,corpo,cred=a,cab={})=>{
    const r=await fetch(app.url+'/v1/'+rota,{method:'POST',
      headers:{'Content-Type':'application/json',...(cred ? {Authorization:'Bearer '+cred} : {}),...cab},
      body:JSON.stringify(corpo)});
    assert.equal(r.headers.get('cache-control'),'no-store');
    return {status:r.status,dados:await r.json()};
  };
  const ok=async (...args)=>{
    const {status,dados}=await post(...args);
    assert.equal(status,200,JSON.stringify(dados));
    return dados;
  };
  const local=(rota,...args)=>ok('local/'+rota,...args);
  return {app,a,b,post,ok,local,adiantar:n=>{ms+=n;}};
}
const plano=()=>({operacaoId:randomUUID(),prova:'ENEM',quantidade:2,segundos:60});
const op=(r,i=0)=>({rodadaId:r.rodadaId,operacaoId:randomUUID(),...ref(r.itens[i]),resposta:'B',chute:false});

test('homologação em loopback não emite login HTTP e separa dois titulares',async t=>{
  const c=await abrir(t);
  assert.match(c.app.url,/^http:\/\/127\.0\.0\.1:\d+$/);
  const r=await c.local('rodadas',plano()), corpo={rodadaId:r.rodadaId};
  assert.equal((await c.post('local/rodadas/retomar',corpo,null)).status,401);
  assert.equal((await c.post('local/rodadas/retomar',corpo,c.b)).status,404);
  assert.equal((await c.post('local/rodadas/responder',op(r),c.b)).status,404);
  assert.equal((await c.post('local/login',{})).status,404);
  assert.equal((await c.post('local/rodadas/retomar',corpo,c.a,{Origin:'https://exemplo.invalid'})).status,403);
  const retomada=await c.local('rodadas/retomar',corpo);
  assert.equal(retomada.revisao,0);
  semGabarito(retomada);
});

test('duas aberturas e envios concorrentes mantêm rodada, hora e um único recibo confirmado',async t=>{
  const c=await abrir(t), pedido=plano();
  const [r,s]=await Promise.all([c.local('rodadas',pedido),c.local('rodadas',pedido)]);
  assert.deepEqual(r,s);
  assert.equal((await c.post('local/rodadas',{...pedido,quantidade:1})).status,409);
  assert.equal((await c.post('local/rodadas',plano())).status,409);
  const entrada=op(r);
  const [a,b]=await Promise.all([c.local('rodadas/responder',entrada),c.local('rodadas/responder',entrada)]);
  assert.equal(a.situacao,'gravada');
  assert.deepEqual(a,b);
  assert.deepEqual(await c.local('rodadas/responder',{...entrada,resposta:'A'}),
    {situacao:'conflito_operacao',comprovante:null,revisao:1});
  const o=op(r,1), p={...o,operacaoId:randomUUID(),resposta:'E'};
  const ab=await Promise.all([c.local('rodadas/responder',o),c.local('rodadas/responder',p)]);
  assert.deepEqual(ab.map(r=>r.situacao).sort(),['gravada','ja_respondida']);
  c.adiantar(59999);
  const mesma=await c.local('rodadas/retomar',{rodadaId:r.rodadaId});
  assert.equal(mesma.restantesMs,1);
  assert.equal(mesma.prazo,r.prazo);
  assert.equal(mesma.itens[0].marcada,'B');
  assert.deepEqual(mesma.itens[0].confirmacao,a.comprovante);
  semGabarito(mesma);
});

test('prazo vence no servidor e devolutiva só abre depois; consulta não duplica histórico',async t=>{
  let correcoes=0;
  const c=await abrir(t,{fonte:{...fonte,avaliar(...args){correcoes++;return fonte.avaliar(...args);}}});
  const r=await c.local('rodadas',plano());
  const antes=await c.local('rodadas/devolutiva',{rodadaId:r.rodadaId});
  assert.equal(antes.situacao,'aguarde_encerramento');
  assert.equal(correcoes,0);
  semGabarito(antes);
  assert.equal((await c.post('tentativas',{operacao:randomUUID(),...ref(r.itens[0])})).status,409);
  assert.equal((await c.post('local/estudo/proximo',seguinte)).status,409);
  c.adiantar(59999);
  const o=op(r);
  const a=await c.local('rodadas/responder',o);
  c.adiantar(1);
  assert.equal((await c.local('rodadas/responder',op(r,1))).situacao,'prazo_expirado');
  assert.equal((await c.local('rodadas/retomar',{rodadaId:r.rodadaId})).encerramento.motivo,'tempo');
  const d=await c.local('rodadas/devolutiva',{rodadaId:r.rodadaId});
  assert.deepEqual(d.itens.map(i=>i.situacao),['corrigida','sem_resposta']);
  assert.ok(!('eventos' in d));
  assert.deepEqual(d,await c.local('rodadas/devolutiva',{rodadaId:r.rodadaId}));
  assert.equal(correcoes,2); // correção pura, sem duplicar a evidência registrada.
  const b=await c.local('rodadas/responder',o);
  assert.deepEqual(a.comprovante,b.comprovante);
  const outra=await c.local('rodadas',plano());
  assert.ok(outra.itens.every(i=>!r.itens.some(j=>i.id===j.id)));
});

test('treino confirmado gera explicação e nova questão; leitura não é confundida com domínio',async t=>{
  const c=await abrir(t);
  const inicio=await c.local('estudo/proximo',seguinte);
  assert.equal(inicio.etapa,'sondagem');
  assert.equal(inicio.acao,'questao');
  const recibo=await c.ok('tentativas',{operacao:randomUUID(),...ref(inicio)});
  const tentativa={recibo:recibo.recibo,alternativa:'E',chute:false};
  const resposta=await c.ok('tentativas/responder',tentativa);
  assert.equal(resposta.correcao.acertou,false);
  assert.deepEqual(resposta,await c.ok('tentativas/responder',tentativa));
  const ajuda=await c.local('estudo/proximo',seguinte);
  assert.equal(ajuda.acao,'explicar');
  assert.equal(ajuda.tentativaId,recibo.recibo);
  assert.equal((await c.post('local/estudo/explicacao-lida',{tentativaId:ajuda.tentativaId},c.b)).status,404);
  c.adiantar(1000);
  const ok=await c.local('estudo/explicacao-lida',{tentativaId:ajuda.tentativaId});
  c.adiantar(1000);
  assert.deepEqual(ok,await c.local('estudo/explicacao-lida',{tentativaId:ajuda.tentativaId}));
  const depois=await c.local('estudo/proximo',seguinte);
  assert.equal(depois.etapa,'transferencia');
  assert.notEqual(inicio.id,depois.id);
  assert.equal((await c.local('estudo/proximo',seguinte,c.b)).etapa,'sondagem');
  assert.equal((await c.post('local/estudo/proximo',{...seguinte,notas:[700]})).status,400);
});

test('reiniciar a homologação invalida credencial e descarta rodada, sem arquivo privado',async t=>{
  const x=await abrir(t), r=await x.local('rodadas',plano());
  await x.app.fechar();
  assert.throws(()=>x.app.emitirCredencialLocal());
  const y=await abrir(t);
  assert.equal((await y.post('local/rodadas/retomar',{rodadaId:r.rodadaId},x.a)).status,401);
  assert.equal((await y.post('local/rodadas/retomar',{rodadaId:r.rodadaId},y.a)).status,404);
});

test('revisão não pressupõe aprendizagem; acerto em item novo após 72 horas encerra percurso',async t=>{
  const c=await abrir(t);
  const inicio=await c.local('estudo/proximo',seguinte);
  const acertar=i=>mapa.find(r=>ref(i).id===r.id && ref(i).ocorrencia===r.ocorrencia).gabarito;
  const {recibo}=await c.ok('tentativas',{operacao:randomUUID(),...ref(inicio)});
  await c.ok('tentativas/responder',{recibo,alternativa:acertar(inicio),chute:false});
  assert.equal((await c.local('estudo/proximo',seguinte)).acao,'aguardar');
  c.adiantar(72*3600000);
  const revisao=await c.local('estudo/proximo',seguinte);
  assert.equal(revisao.etapa,'revisao');
  const r=await c.local('rodadas',{...plano(),quantidade:1});
  assert.notEqual(r.itens[0].id,inicio.id);
  const o={...op(r),resposta:acertar(r.itens[0])};
  await c.local('rodadas/responder',o);
  await c.local('rodadas/encerrar',{rodadaId:r.rodadaId});
  const d=await c.local('rodadas/devolutiva',{rodadaId:r.rodadaId});
  assert.equal(d.itens[0].acertou,true);
  assert.equal((await c.local('estudo/proximo',seguinte)).acao,'concluir');
});
