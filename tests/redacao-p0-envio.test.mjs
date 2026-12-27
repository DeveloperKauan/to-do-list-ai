import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {iniciarRedacaoP0Local} from '../servidor/redacao-p0-local.mjs';
import {criarEnvioRedacaoP0Fixture} from '../motor/redacao-p0-envio.mjs';
const modo='somente-fixture-envio-redacao-p0-v1';
const pdf=()=>new Uint8Array(readFileSync(new URL('../servidor/fixtures-redacao/folha-sintetica.pdf',import.meta.url)));
const foto=()=>new Uint8Array(readFileSync(new URL('../servidor/fixtures-redacao/folha-sintetica.png',import.meta.url)));
function adiar(){let soltar;const promessa=new Promise(ok=>{soltar=ok});return {promessa,soltar};}

async function montar(t,{interceptar=null,antes=null,gerarOperacao}={}){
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
    return {status:r.status,dados:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]??null};
  }
  async function login(id){
    const r=await pedir('/sessao',{corpo:JSON.stringify({chave:p0.chavesFixture[id]})});
    assert.equal(r.status,200);assert.ok(r.cookie);return r.cookie;
  }
  const sessoes={alunoA:await login('alunoA'),alunoB:await login('alunoB'),revisor:await login('revisor')};
  let contexto={perfil:'aluno',titular:'alunoA',geracao:randomUUID()};
  const chamadas=[];
  const ctl=criarEnvioRedacaoP0Fixture({modo,contextoAtual:()=>contexto,gerarOperacao,
    requisitar:async req=>{
      // Captura síncrona da autoridade da montagem. Não consultar contexto
      // após atraso nem aceitar titular enviado pelo controlador.
      const atual=contexto, cookie=sessoes[atual?.titular];
      chamadas.push({rota:req.rota,operacao:req.operacao,corpo:req.corpo,tipo:req.tipo,
        titular:atual.titular});
      if(antes)await antes(req);
      const r=await pedir(req.rota,{...req,cookie,corpo:req.bytes??JSON.stringify(req.corpo)});
      const envelope={status:r.status,dados:r.dados};
      return interceptar?await interceptar(req,envelope):envelope;
    }});
  const consulta=(id,rota,corpo=null)=>pedir(rota,{cookie:sessoes[id],
    metodo:corpo===null?'GET':'POST',corpo:corpo===null?null:JSON.stringify(corpo)});
  return {ctl,chamadas,consulta,
    trocar:(id,geracao=randomUUID())=>{contexto=id?{perfil:id==='revisor'?'revisor':'aluno',titular:id,geracao}:null;},
    contexto:()=>contexto};
}

test('seleção aceita só bytes exatos, substitui seleção inválida, copia antes de confirmar e cancela sem rede',async t=>{
  const {ctl,chamadas,consulta}=await montar(t);
  assert.deepEqual(ctl.estado(),{situacao:'ok',dados:{estado:'sem_selecao'}});
  assert.equal((await ctl.enviar()).situacao,'bloqueada');
  assert.equal(ctl.selecionar({tipo:'application/pdf',bytes:pdf()}).dados.formato,'pdf');
  const falso=pdf();falso[0]^=1;
  assert.equal(ctl.selecionar({tipo:'application/pdf',bytes:falso}).situacao,'bloqueada');
  assert.equal(ctl.estado().dados.estado,'sem_selecao');
  assert.equal((await ctl.enviar()).situacao,'bloqueada');
  assert.equal(ctl.selecionar({tipo:'application/pdf',bytes:foto()}).situacao,'bloqueada');
  assert.equal(ctl.selecionar({tipo:'application/pdf',bytes:pdf(),titular:'alunoB'}).situacao,'bloqueada');
  assert.equal(chamadas.length,0);
  assert.equal(ctl.selecionar({tipo:'image/png',bytes:foto()}).dados.formato,'foto');
  assert.equal(ctl.cancelar().dados.estado,'sem_selecao');
  assert.equal(chamadas.length,0);
  const original=pdf();
  ctl.selecionar({tipo:'application/pdf',bytes:original});
  original.fill(0);
  const recebido=await ctl.enviar();
  assert.equal(recebido.situacao,'ok');
  assert.equal(recebido.dados.formato,'pdf');assert.ok(recebido.dados.recibo);
  assert.deepEqual(Object.keys(recebido.dados).sort(),['estado','formato','recibo']);
  assert.equal(chamadas.length,1);
  assert.equal((await consulta('alunoA','/status')).dados.itens.length,1);
});

test('duplo clique, nova seleção, cancelamento e retirada durante envio não fazem outra mutação',async t=>{
  const entrou=adiar(),soltar=adiar();
  const {ctl,chamadas,consulta}=await montar(t,{interceptar:async(req,r)=>{
    if(req.rota==='/envio'){entrou.soltar();await soltar.promessa;}return r;
  }});
  ctl.selecionar({tipo:'image/png',bytes:foto()});
  const p=ctl.enviar();await entrou.promessa;
  try{
    assert.equal(ctl.estado().dados.estado,'enviando');
    for(const acao of [()=>ctl.enviar(),()=>ctl.retirar(),()=>ctl.consultarEnvio(),()=>ctl.cancelar(),
      ()=>ctl.selecionar({tipo:'application/pdf',bytes:pdf()})])assert.equal((await acao()).situacao,'bloqueada');
    assert.equal(chamadas.length,1);
  }finally{soltar.soltar();}
  assert.equal((await p).dados.estado,'envio_confirmado');
  assert.equal((await ctl.enviar()).situacao,'bloqueada');
  assert.equal((await consulta('alunoA','/status')).dados.itens.length,1);
});

test('resposta perdida após COMMIT: consulta exatamente a operação original, sem reenviar',async t=>{
  const {ctl,chamadas,consulta}=await montar(t,{interceptar:async(req,r)=>{
    if(req.rota==='/envio'){assert.equal(r.status,201);throw Error('resposta perdida');}
    return r;
  }});
  ctl.selecionar({tipo:'application/pdf',bytes:pdf()});
  assert.deepEqual(await ctl.enviar(),{situacao:'inconclusiva',dados:{estado:'envio_inconclusivo',formato:'pdf'}});
  assert.equal((await ctl.enviar()).situacao,'bloqueada');
  assert.equal((await ctl.retirar()).situacao,'bloqueada');
  const r=await ctl.consultarEnvio();
  const real=(await consulta('alunoA','/status')).dados.itens;
  assert.equal(real.length,1);assert.equal(r.dados.recibo,real[0].recibo);
  assert.equal(chamadas.length,2);
  assert.deepEqual(chamadas.map(x=>x.rota),['/envio','/operacao']);
  assert.deepEqual(chamadas[1].corpo,{operacao:chamadas[0].operacao});
  assert.equal((await ctl.consultarEnvio()).situacao,'bloqueada');
});

test('sucesso com DTO adulterado não se torna recibo e consulta inconclusiva nunca reenvia',async t=>{
  let consultas=0;
  const {ctl,chamadas,consulta}=await montar(t,{interceptar:async(req,r)=>{
    if(req.rota==='/envio')return {...r,dados:{...r.dados,titular:'alunoA'}};
    if(req.rota==='/operacao'&&++consultas===1)return {status:404,dados:{erro:'redacao_indisponivel'}};
    return r;
  }});
  ctl.selecionar({tipo:'image/png',bytes:foto()});
  assert.equal((await ctl.enviar()).situacao,'inconclusiva');
  assert.equal((await ctl.consultarEnvio()).situacao,'inconclusiva');
  assert.equal((await ctl.enviar()).situacao,'bloqueada');
  assert.equal((await ctl.consultarEnvio()).dados.estado,'envio_confirmado');
  assert.deepEqual(chamadas.map(x=>x.rota),['/envio','/operacao','/operacao']);
  assert.deepEqual(chamadas[1].corpo,chamadas[2].corpo);
  assert.equal((await consulta('alunoA','/status')).dados.itens.length,1);
});

test('resposta antiga de A depois da troca não sobrescreve envio confirmado de B',async t=>{
  const entrou=adiar(),soltar=adiar();let primeira=true;
  const {ctl,chamadas,consulta,trocar}=await montar(t,{interceptar:async(req,r)=>{
    if(req.rota==='/envio'&&primeira){primeira=false;entrou.soltar();await soltar.promessa;}return r;
  }});
  ctl.selecionar({tipo:'image/png',bytes:foto()});
  const a=ctl.enviar();await entrou.promessa;
  try{
    trocar('alunoB');
    assert.deepEqual(ctl.estado(),{situacao:'ok',dados:{estado:'sem_selecao'}});
    assert.equal((await ctl.consultarEnvio()).situacao,'bloqueada');
    ctl.selecionar({tipo:'application/pdf',bytes:pdf()});
    const b=await ctl.enviar();
    assert.equal(b.dados.formato,'pdf');
    const itemsB=(await consulta('alunoB','/status')).dados.itens;
    assert.equal(itemsB.length,1);assert.equal(b.dados.recibo,itemsB[0].recibo);
    const itemsA=(await consulta('alunoA','/status')).dados.itens;
    assert.equal(itemsA.length,1);assert.notEqual(itemsA[0].recibo,b.dados.recibo);
  }finally{soltar.soltar();}
  assert.deepEqual(await a,{situacao:'descartada',dados:null});
  assert.equal(ctl.estado().dados.formato,'pdf');
  assert.deepEqual(chamadas.map(x=>x.titular),['alunoA','alunoB']);
});

test('jornada sintética: recepção, fila manual, devolutiva explícita, retirada perdida e consulta do comprovante',async t=>{
  const {ctl,chamadas,consulta}=await montar(t,{interceptar:async(req,r)=>{
    if(req.rota==='/retirar'){assert.equal(r.status,200);throw Error('resposta perdida');}return r;
  }});
  ctl.selecionar({tipo:'application/pdf',bytes:pdf()});
  const envio=await ctl.enviar();const recibo=envio.dados.recibo;
  const fila=(await consulta('revisor','/fila',{})).dados.itens;
  assert.equal(fila.length,1);assert.equal(fila[0].recibo,recibo);
  const comentario='Comentário sintético para revisão da redação de teste.';
  assert.equal((await consulta('revisor','/devolutiva',{recibo,operacao:randomUUID(),criterio:'Coesão',comentario})).status,200);
  assert.deepEqual((await consulta('alunoA','/ultima-devolutiva')).dados,
    {estado:'devolutiva_disponivel',criterio:'Coesão',comentario});
  assert.deepEqual((await consulta('alunoB','/ultima-devolutiva')).dados,{estado:'sem_envio'});
  assert.deepEqual(await ctl.retirar(),{situacao:'inconclusiva',dados:{estado:'retirada_inconclusiva'}});
  assert.equal((await ctl.retirar()).situacao,'bloqueada');
  const prova=await ctl.consultarRetirada();
  assert.equal(prova.dados.estado,'removida_no_registro_ativo');
  assert.deepEqual(Object.keys(prova.dados).sort(),['comprovante','estado']);
  assert.equal((await ctl.consultarRetirada()).situacao,'bloqueada');
  assert.equal((await consulta('alunoA','/status')).dados.itens.length,0);
  assert.deepEqual((await consulta('alunoA','/ultima-devolutiva')).dados,{estado:'sem_envio'});
  assert.equal((await consulta('revisor','/historico',{})).dados.itens.length,0);
  assert.equal((await consulta('alunoA','/consultar',{recibo})).status,404);
  assert.deepEqual(chamadas.map(x=>x.rota),['/envio','/retirar','/consultar-retirada']);
  assert.deepEqual(chamadas[1].corpo,{operacaoEnvio:chamadas[0].operacao,operacaoRetirada:chamadas[2].corpo.operacaoRetirada});
});

test('mesmo titular em nova geração não recebe prova de retirada antiga nem reaproveita alvo',async t=>{
  const entrou=adiar(),soltar=adiar();
  const {ctl,chamadas,trocar}=await montar(t,{interceptar:async(req,r)=>{
    if(req.rota==='/retirar'){entrou.soltar();await soltar.promessa;}return r;
  }});
  ctl.selecionar({tipo:'image/png',bytes:foto()});await ctl.enviar();
  const p=ctl.retirar();await entrou.promessa;
  try{
    trocar('alunoA');
    assert.deepEqual(ctl.estado(),{situacao:'ok',dados:{estado:'sem_selecao'}});
    assert.equal((await ctl.retirar()).situacao,'bloqueada');
    assert.equal((await ctl.consultarRetirada()).situacao,'bloqueada');
  }finally{soltar.soltar();}
  assert.deepEqual(await p,{situacao:'descartada',dados:null});
  assert.equal(chamadas.length,2);
});

test('sem autoridade, revisor ou geração inválida não há chamada; ID interno inválido não envia',async t=>{
  const {ctl,chamadas,trocar}=await montar(t,{gerarOperacao:()=> 'nao-uuid'});
  trocar(null);
  assert.equal(ctl.selecionar({tipo:'application/pdf',bytes:pdf()}).situacao,'indisponivel');
  trocar('revisor');
  assert.equal((await ctl.enviar()).situacao,'indisponivel');
  trocar('alunoA','reutilize-invalida');
  assert.equal(ctl.estado().situacao,'indisponivel');
  trocar('alunoA');
  ctl.selecionar({tipo:'application/pdf',bytes:pdf()});
  assert.equal((await ctl.enviar()).situacao,'bloqueada');
  assert.equal(chamadas.length,0);
  assert.equal(ctl.estado().dados.estado,'selecionada');
  assert.throws(()=>criarEnvioRedacaoP0Fixture({modo:'producao',contextoAtual:()=>null,requisitar:()=>{throw Error()}}));
});

test('falha anterior ao pedido e 404 real permanecem inconclusivos, sem criar operação nova',async t=>{
  const {ctl,chamadas,consulta}=await montar(t,{antes:async req=>{
    if(req.rota==='/envio')throw Error('falha anterior à transmissão'); 
  }});
  ctl.selecionar({tipo:'application/pdf',bytes:pdf()});
  assert.equal((await ctl.enviar()).situacao,'inconclusiva');
  assert.equal((await ctl.consultarEnvio()).situacao,'inconclusiva');
  assert.equal((await ctl.selecionar({tipo:'application/pdf',bytes:pdf()})).situacao,'bloqueada');
  assert.equal((await ctl.enviar()).situacao,'bloqueada');
  assert.equal((await consulta('alunoA','/status')).dados.itens.length,0);
  assert.deepEqual(chamadas.map(x=>x.rota),['/envio','/operacao']);
});

test('DTO adulterado de retirada após COMMIT não expõe recibo antigo, consulta própria recupera prova',async t=>{
  const {ctl,chamadas,consulta}=await montar(t,{interceptar:async(req,r)=>{
    if(req.rota==='/retirar')return {...r,dados:{...r.dados,recibo:randomUUID()}};
    return r;
  }});
  ctl.selecionar({tipo:'image/png',bytes:foto()});await ctl.enviar();
  assert.deepEqual(await ctl.retirar(),{situacao:'inconclusiva',dados:{estado:'retirada_inconclusiva'}});
  assert.equal((await consulta('alunoA','/status')).dados.itens.length,0);
  assert.equal((await ctl.consultarRetirada()).dados.estado,'removida_no_registro_ativo');
  assert.deepEqual(chamadas.map(x=>x.rota),['/envio','/retirar','/consultar-retirada']);
  assert.deepEqual(chamadas[2].corpo,{operacaoRetirada:chamadas[1].corpo.operacaoRetirada});
});

test('DTO Proxy, envelope, acesso getter e DTO aninhado são recusados sem ler armadilhas',async()=>{
  const contexto={perfil:'aluno',titular:'alunoA',geracao:randomUUID()};
  const recibo=randomUUID(),comprovante=randomUUID();
  const envioDto={recibo,formato:'pdf',recebidaEm:'2026-12-26T02:00:00.000Z',estado:'aguarda_revisao',devolutiva:null};
  const retiradaDto={estado:'removida_no_registro_ativo',comprovante};
  let acessos=0,consultas=0;
  function variavel(v,k){
    let n=0;
    return new Proxy(v,{get(t,p,r){if(p===k){acessos++;if(++n>1)return {sinal:'sentinela'};}
      return Reflect.get(t,p,r);}});
  }
  const getter={...envioDto};
  Object.defineProperty(getter,'recibo',{enumerable:true,get(){acessos++;return recibo;}});
  const ctl=criarEnvioRedacaoP0Fixture({modo,contextoAtual:()=>contexto,
    requisitar:async req=>{
      if(req.rota==='/envio')return {status:201,dados:variavel(envioDto,'recibo')};
      if(req.rota==='/operacao'){
        consultas++;
        if(consultas===1)return variavel({status:200,dados:envioDto},'dados');
        if(consultas===2)return {status:200,dados:getter};
        if(consultas===3)return {status:200,dados:{...envioDto,estado:'corrigida',
          devolutiva:variavel({criterio:'Coesão',comentario:'Comentário sintético de teste.',publicadaEm:'2026-12-26T02:00:01.000Z'},'criterio')}};
        return {status:200,dados:envioDto};
      }
      if(req.rota==='/retirar')return {status:200,dados:variavel(retiradaDto,'comprovante')};
      return {status:200,dados:retiradaDto};
    }});
  ctl.selecionar({tipo:'application/pdf',bytes:pdf()});
  assert.equal((await ctl.enviar()).situacao,'inconclusiva');
  for(let i=0;i<3;i++)assert.equal((await ctl.consultarEnvio()).situacao,'inconclusiva');
  assert.equal((await ctl.consultarEnvio()).dados.recibo,recibo);
  assert.equal((await ctl.retirar()).situacao,'inconclusiva');
  assert.equal((await ctl.consultarRetirada()).dados.comprovante,comprovante);
  assert.equal(acessos,0);
});

test('contexto e candidato Proxy recusados; leitura da cópia usa slots de bytes e não getters redefinidos',()=>{
  const contexto={perfil:'aluno',titular:'alunoA',geracao:randomUUID()};
  let acessos=0,ctx=new Proxy(contexto,{get(t,k,r){acessos++;return Reflect.get(t,k,r);}});
  const ctl=criarEnvioRedacaoP0Fixture({modo,contextoAtual:()=>ctx,requisitar:()=>{throw Error('sem rede');}});
  assert.equal(ctl.estado().situacao,'indisponivel');
  assert.equal(acessos,0);
  ctx=contexto;
  const candidato=new Proxy({tipo:'application/pdf',bytes:pdf()},
    {get(t,k,r){acessos++;return Reflect.get(t,k,r);}});
  assert.equal(ctl.selecionar(candidato).situacao,'bloqueada');
  assert.equal(ctl.selecionar({tipo:'application/pdf',bytes:new Proxy(pdf(),{})}).situacao,'bloqueada');
  const bytes=pdf();
  for(const k of ['byteLength','buffer','byteOffset','length']){
    Object.defineProperty(bytes,k,{get(){acessos++;throw Error('getter adversarial');}});
  }
  assert.equal(ctl.selecionar({tipo:'application/pdf',bytes}).dados.estado,'selecionada');
  assert.equal(ctl.cancelar().dados.estado,'sem_selecao');
  assert.equal(acessos,0);
});
