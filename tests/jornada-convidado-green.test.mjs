import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { iniciarJornadaConvidadaGreenFixture } from './jornada-convidado-green-fixture.mjs';
import { criarJornadaConvidada } from '../motor/jornada-convidado.mjs';
import { bancoConvidadoFixture } from './banco-convidado-fixture.mjs';
import { criarControleJornadaConvidada, desenharJornadaConvidada } from './jornada-convidado-green-client.mjs';

function bancada(){
  const valores=new Map([['prepara:preview:1','DEMO']]), chamadas=[], gravacoes=[];
  let falha=null;
  const armazenamento={getItem:k=>valores.get(k)??null,setItem(k,v){gravacoes.push(k);if(falha==='antes')throw Error('quota');valores.set(k,v);if(falha==='depois')throw Error('perda de confirmação');}};
  const banco={...bancoConvidadoFixture,lerQuestao(...args){chamadas.push('questao');return bancoConvidadoFixture.lerQuestao(...args);},lerApoio(...args){chamadas.push(args[2]);return bancoConvidadoFixture.lerApoio(...args);}};
  const nova=()=>criarControleJornadaConvidada(criarJornadaConvidada({banco,armazenamento}));
  return {nova,valores,chamadas,gravacoes,falhar:x=>{falha=x;}};
}
const html=c=>desenharJornadaConvidada(c.estado());
const abrir=(c,indice=0)=>{assert.equal(c.entrar(),true);assert.equal(c.detalhe(indice),true);assert.equal(c.iniciar(),true);};
test('lista, filtro, detalhe documental e recusa sem qualquer escrita',()=>{
  const b=bancada(),c=b.nova();
  assert.equal(c.entrar(),true);assert.equal(c.estado().lista.length,3);
  assert.equal(c.buscar(' horta '),true);assert.equal(c.estado().lista.length,2);
  assert.equal(c.detalhe(1),true);assert.equal(c.estado().detalhe.somenteConsulta,true);
  assert.match(html(c),/somente documental/);assert.doesNotMatch(html(c),/data-guest-action="iniciar"/);
  assert.equal(c.iniciar(),false);assert.deepEqual(b.gravacoes,[]);assert.deepEqual(b.chamadas,[]);
});
test('A–E, dica, escolha, pausa, nova instância, confirmação e histórico real',()=>{
  const b=bancada(),c=b.nova();abrir(c);
  const t=c.estado().sessao.progresso.tentativa;
  assert.equal(c.estado().sessao.questao.opcoes.length,5);
  assert.doesNotMatch(html(c),/5 grupos de 9/);assert.match(html(c),/Registrar resposta/);
  assert.equal(c.confirmar(null),false);
  assert.equal(c.dica(),true);assert.match(html(c),/multiplicado/);
  const n=b.gravacoes.length;assert.equal(c.dica(),true);assert.equal(b.gravacoes.length,n);assert.doesNotMatch(html(c),/multiplicado/);
  assert.equal(c.escolher('E'),true);const antes=b.gravacoes.length;
  assert.equal(c.pausar(),true);assert.equal(b.gravacoes.length,antes);c.sair();
  const d=b.nova();assert.equal(d.entrar(),true);assert.equal(b.gravacoes.length,antes);
  assert.equal(d.retomar(),true);assert.equal(d.estado().sessao.progresso.tentativa,t);
  assert.equal(d.estado().sessao.progresso.escolha,'E');assert.equal(d.estado().sessao.progresso.dica,true);
  assert.match(html(d),/Dica registrada nesta tentativa/);assert.doesNotMatch(html(d),/5 grupos de 9/);
  assert.equal(d.confirmar('A'),false);assert.equal(b.gravacoes.length,antes);
  assert.equal(d.confirmar('E'),true);assert.match(html(d),/Resposta registrada/);assert.match(html(d),/5 grupos de 9/);
  assert.doesNotMatch(html(d),/Acertou!|Você errou|\bscore\b/i);
  assert.equal(d.confirmar('E'),false);
  const nHist=b.gravacoes.length;assert.deepEqual(d.contarRegistros(),{disponivel:true,total:1});assert.equal(b.gravacoes.length,nHist);
  assert.equal(d.historico(),true);assert.equal(d.estado().eventos.length,1);
  assert.match(html(d),/Alternativa E/);assert.doesNotMatch(html(d),/5 grupos de 9/);
  assert.equal(b.chamadas.filter(s=>s==='resolucao').length,1);
  assert.equal(b.valores.get('prepara:preview:1'),'DEMO');
  assert.ok(b.gravacoes.every(k=>k==='prepara-convidado-v3:questoes'));
});
test('A–D não aceita E e registrar não depende de acerto',()=>{
  const b=bancada(),c=b.nova();abrir(c,1);
  const antes=b.gravacoes.length;assert.equal(c.estado().sessao.questao.opcoes.length,4);
  assert.equal(c.escolher('E'),false);assert.equal(c.confirmar('D'),false);assert.equal(b.gravacoes.length,antes);
  assert.equal(c.escolher('C'),true);assert.equal(c.confirmar('C'),true);
  assert.equal(c.estado().resultado.evento.escolha,'C');assert.match(html(c),/19 cm/);assert.doesNotMatch(html(c),/Acertou!|Você errou/);
});
test('falha de gravação mantém estado inconclusivo, não reenvia nem revela resposta',()=>{
  const b=bancada(),c=b.nova();abrir(c);c.escolher('E');b.falhar('antes');
  assert.equal(c.confirmar('E'),false);assert.equal(c.estado().tela,'inconclusiva');
  assert.match(html(c),/Registro não confirmado/);assert.doesNotMatch(html(c),/5 grupos de 9/);
  const n=b.gravacoes.length;assert.equal(c.confirmar('E'),false);assert.equal(b.gravacoes.length,n);
  b.falhar(null);c.lista();assert.equal(c.retomar(),true);assert.equal(c.estado().sessao.progresso.escolha,'E');
  assert.equal(b.chamadas.includes('resolucao'),false);
});
test('readback positivo após falha posterior à gravação não relê explicação',()=>{
  const b=bancada(),c=b.nova();abrir(c);c.escolher('E');b.falhar('depois');
  assert.equal(c.confirmar('E'),true);assert.equal(c.estado().resultado.resolucao,null);
  assert.match(html(c),/Registro confirmado/);assert.doesNotMatch(html(c),/5 grupos de 9/);
  b.falhar(null);assert.equal(c.historico(),true);assert.equal(c.estado().eventos.length,1);
  assert.equal(b.chamadas.includes('resolucao'),false);
});
test('mudança em outra aba recusa confirmação anterior; um único registro',()=>{
  const b=bancada(),a=b.nova(),d=b.nova();abrir(a);a.escolher('E');
  d.entrar();d.retomar();d.escolher('B');
  assert.equal(a.confirmar('E'),false);assert.equal(a.estado().tela,'inconclusiva');
  assert.equal(d.confirmar('B'),true);assert.equal(d.historico(),true);
  assert.equal(d.estado().eventos.length,1);assert.equal(d.estado().eventos[0].escolha,'B');
});
test('escapa texto de busca e não expõe fixture no boot neutro',()=>{
 const b=bancada(),c=b.nova();c.entrar();c.buscar('<img src=x onerror=alert(1)>');
 assert.doesNotMatch(html(c),/<img src=x/);assert.match(html(c),/&lt;img/);
 const boot=readFileSync(new URL('../prepara/boot.js',import.meta.url),'utf8');
 assert.match(boot,/export const montarTreinoFixture = null/);assert.doesNotMatch(boot,/montarJornadaConvidadaFixture/);
});

test('progresso somente leitura e arquivo local inválido sem inferir zero',()=>{
 const b=bancada(),c=b.nova();c.entrar();
 assert.deepEqual(c.contarRegistros(),{disponivel:true,total:0});
 b.valores.set('prepara-convidado-v3:questoes','inválido');
 const antes=b.gravacoes.length;
 assert.deepEqual(c.contarRegistros(),{disponivel:false,total:null});
 assert.equal(c.historico(),false);assert.match(html(c),/Consulta não confirmada/);
 assert.doesNotMatch(html(c),/Nenhuma resposta registrada nesta bancada/);assert.equal(b.gravacoes.length,antes);
});
test('launcher opt-in, app real pinado e allowlist local sem API',async()=>{
 const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const porta=probe.address().port;
 await new Promise((ok,fail)=>probe.close(e=>e?fail(e):ok()));
 const repo=fileURLToPath(new URL('../',import.meta.url));
 await assert.rejects(iniciarJornadaConvidadaGreenFixture({repo,porta,modo:'outro'}));
 const lab=await iniciarJornadaConvidadaGreenFixture({repo,porta,modo:'somente-fixture-jornada-convidado-green-v1'});
 try{
  assert.equal(lab.pinos,28);
  const get=(p,opts)=>fetch(lab.url+p,opts);
  let r=await get('/');assert.equal(r.status,200);assert.match(r.headers.get('x-robots-tag'),/noindex/);assert.match(r.headers.get('content-security-policy'),/default-src 'none'/);await r.text();
  r=await get('/boot.js');assert.match(await r.text(),/montarJornadaConvidadaFixture/);
  for(const p of ['/tests/jornada-convidado-green-client.mjs','/tests/banco-convidado-fixture.mjs','/motor/jornada-convidado.mjs','/motor/progresso-convidado.mjs']){
   r=await get(p);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/javascript/);await r.text();
  }
  for(const p of ['/api/login','/api/progresso','/tests/any.mjs','/app.js?bad=1'])assert.equal((await get(p)).status,404);
  assert.equal((await get('/app.js',{method:'POST'})).status,404);
 }finally{await lab.fechar();}
});
