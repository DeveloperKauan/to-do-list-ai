import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {iniciarRedacaoP0JornadaManualFixture} from './redacao-p0-jornada-manual-fixture.mjs';
const modo='somente-fixture-jornada-manual-redacao-p0-v1';
const pdf=()=>new Uint8Array(readFileSync(new URL('../servidor/fixtures-redacao/folha-sintetica.pdf',import.meta.url)));
const foto=()=>new Uint8Array(readFileSync(new URL('../servidor/fixtures-redacao/folha-sintetica.png',import.meta.url)));
const comentario='Comentário exclusivamente sintético de revisão manual.';
const adiar=()=>{let soltar;const promessa=new Promise(ok=>{soltar=ok});return {promessa,soltar};};
async function montar(t,opts={}){
  const lab=await iniciarRedacaoP0JornadaManualFixture({modo,...opts});t.after(()=>lab.fechar());return lab;
}
async function admitir(lab){
  assert.deepEqual(await lab.alunoA.admitir(),{estado:'admitida'});
  assert.deepEqual(await lab.alunoB.admitir(),{estado:'admitida'});
  assert.deepEqual(await lab.revisor.admitir(),{estado:'admitida'});
}
async function enviar(aluno,formato='pdf'){
  const d=formato==='pdf'?{tipo:'application/pdf',bytes:pdf()}:{tipo:'image/png',bytes:foto()};
  assert.equal(aluno.envio.selecionar(d).dados.estado,'selecionada');
  const r=await aluno.envio.enviar();assert.equal(r.dados.estado,'envio_confirmado');return r.dados.recibo;
}
const resumo=async aluno=>(await aluno.leitor.resumo()).dados.redacao.estado;
const devolver=(r)=>r.publicar({criterio:'Coesão',comentario});

test('duas sessões sintéticas e revisor fixo na mesma autoridade: manual para A sem relogin, B isolado, retirada A',async t=>{
  const lab=await montar(t),{alunoA:a,alunoB:b,revisor:r}=lab;
  assert.deepEqual(Object.keys(lab).sort(),['alunoA','alunoB','fechar','revisor']);
  assert.deepEqual(Object.keys(a).sort(),['admitir','encerrar','envio','leitor']);
  assert.throws(()=>a.admitir('revisor'),/fixo/);
  assert.throws(()=>r.admitir('alunoB'),/fixo/);
  assert.equal((await a.leitor.resumo()).situacao,'indisponivel');
  assert.equal((await r.fila()).situacao,'indisponivel');
  await admitir(lab);
  const recibo=await enviar(a);
  assert.equal(await resumo(a),'aguardando_revisao');assert.equal(await resumo(b),'sem_envio');
  const fila=await r.fila();assert.deepEqual(fila.dados.itens.map(v=>v.recibo),[recibo]);
  const original=await r.abrirOriginal(recibo);assert.equal(original.dados.tipo,'application/pdf');
  assert.deepEqual(await devolver(r),{situacao:'ok',dados:{estado:'publicacao_confirmada',recibo}});
  // A segue na mesma admissão e com o mesmo recibo; não migrar ou trocar
  // sessão para mostrar a devolutiva publicada por outra autoridade.
  assert.equal(a.envio.estado().dados.recibo,recibo);
  assert.equal(await resumo(a),'devolutiva_disponivel');
  assert.deepEqual((await a.leitor.devolutiva()).dados,{estado:'devolutiva_disponivel',criterio:'Coesão',comentario});
  assert.equal(await resumo(b),'sem_envio');
  assert.deepEqual((await b.leitor.devolutiva()).dados,{estado:'sem_envio'});
  assert.equal((await a.envio.retirar()).dados.estado,'removida_no_registro_ativo');
  assert.equal(await resumo(a),'sem_envio');
  assert.deepEqual((await a.leitor.devolutiva()).dados,{estado:'sem_envio'});
  assert.deepEqual(r.estado(),{situacao:'descartada',dados:null});
  assert.deepEqual((await r.fila()).dados.itens,[]);
  const reciboB=await enviar(b,'foto');
  assert.notEqual(reciboB,recibo);assert.equal(await resumo(b),'aguardando_revisao');assert.equal(await resumo(a),'sem_envio');
  assert.deepEqual((await r.fila()).dados.itens.map(v=>v.recibo),[reciboB]);
});

test('resumo antigo de A na mesma geração não sobrescreve revisão manual publicada por revisor',async t=>{
  const entrou=adiar(),soltar=adiar();let primeira=true;
  const lab=await montar(t,{aguardarRespostaFixture:async x=>{
    assert.deepEqual(Object.keys(x).sort(),['camada','rota']);
    if(x.camada==='aluno'&&x.rota==='/resumo'&&primeira){primeira=false;entrou.soltar();await soltar.promessa;}
  }});
  await admitir(lab);const recibo=await enviar(lab.alunoA);
  await lab.revisor.fila();await lab.revisor.abrirOriginal(recibo);
  const antiga=lab.alunoA.leitor.resumo();await entrou.promessa;
  try{assert.equal((await devolver(lab.revisor)).dados.estado,'publicacao_confirmada');}
  finally{soltar.soltar();}
  assert.deepEqual(await antiga,{situacao:'descartada',dados:null});
  assert.equal(await resumo(lab.alunoA),'devolutiva_disponivel');
  assert.equal((await lab.alunoA.leitor.devolutiva()).dados.comentario,comentario);
  assert.equal(await resumo(lab.alunoB),'sem_envio');
});

test('fila antiga invalidada por novo envio, original antigo invalidado por retirada: só refresh volta a habilitar',async t=>{
  const entrou=adiar(),soltar=adiar();let primeira=true;
  const lab=await montar(t,{aguardarRespostaFixture:async({camada,rota})=>{
    if(camada==='revisor'&&rota==='/fila'&&primeira){primeira=false;entrou.soltar();await soltar.promessa;}
  }});
  await admitir(lab);const a=await enviar(lab.alunoA);
  const antiga=lab.revisor.fila();await entrou.promessa;
  let b;
  try{b=await enviar(lab.alunoB,'foto');}finally{soltar.soltar();}
  assert.deepEqual(await antiga,{situacao:'descartada',dados:null});
  assert.deepEqual(lab.revisor.estado(),{situacao:'descartada',dados:null});
  assert.equal((await lab.revisor.abrirOriginal(a)).situacao,'bloqueada');
  assert.deepEqual(new Set((await lab.revisor.fila()).dados.itens.map(v=>v.recibo)),new Set([a,b]));
  await lab.revisor.abrirOriginal(a);
  await lab.alunoA.envio.retirar();
  assert.equal((await devolver(lab.revisor)).situacao,'bloqueada');
  assert.deepEqual(lab.revisor.estado(),{situacao:'descartada',dados:null});
  assert.deepEqual((await lab.revisor.fila()).dados.itens.map(v=>v.recibo),[b]);
  assert.equal(await resumo(lab.alunoA),'sem_envio');
});

test('retirada concorrente após COMMIT de revisão e antes da resposta: não mostrar publicação antiga como ativa',async t=>{
  const entrou=adiar(),soltar=adiar();let consultas=0;
  const lab=await montar(t,{aguardarRespostaFixture:async({camada,rota})=>{
    if(camada==='revisor'&&rota==='/devolutiva'){entrou.soltar();await soltar.promessa;}
    if(camada==='aluno'&&rota==='/resumo')consultas++;
  }});
  await admitir(lab);const a=await enviar(lab.alunoA);
  await lab.revisor.fila();await lab.revisor.abrirOriginal(a);
  const emVoo=devolver(lab.revisor);await entrou.promessa;
  try{
    assert.deepEqual(await lab.alunoA.leitor.resumo(),{situacao:'descartada',dados:null});
    assert.equal(consultas,0,'leitura durante publicação não abre HTTP');
    assert.equal((await lab.alunoA.envio.retirar()).dados.estado,'removida_no_registro_ativo');
  }finally{soltar.soltar();}
  assert.deepEqual(await emVoo,{situacao:'descartada',dados:null});
  assert.deepEqual(lab.revisor.estado(),{situacao:'descartada',dados:null});
  assert.equal(await resumo(lab.alunoA),'sem_envio');
  assert.equal(consultas,1);
  assert.deepEqual((await lab.revisor.fila()).dados.itens,[]);
});

test('nova admissão do revisor descarta original em voo e não mexe nas sessões aluno A/B',async t=>{
  const entrou=adiar(),soltar=adiar();let primeira=true;
  const lab=await montar(t,{aguardarRespostaFixture:async({camada,rota})=>{
    if(camada==='revisor'&&rota==='/original'&&primeira){primeira=false;entrou.soltar();await soltar.promessa;}
  }});
  await admitir(lab);const a=await enviar(lab.alunoA);
  await lab.revisor.fila();const antigo=lab.revisor.abrirOriginal(a);await entrou.promessa;
  try{
    await lab.revisor.admitir();
    assert.deepEqual(lab.revisor.estado().dados,{estado:'sem_fila'});
    assert.equal((await devolver(lab.revisor)).situacao,'bloqueada');
    assert.equal(await resumo(lab.alunoA),'aguardando_revisao');
    assert.equal(await resumo(lab.alunoB),'sem_envio');
  }finally{soltar.soltar();}
  assert.deepEqual(await antigo,{situacao:'descartada',dados:null});
  assert.deepEqual((await lab.revisor.fila()).dados.itens.map(v=>v.recibo),[a]);
  assert.equal(lab.alunoA.envio.estado().dados.recibo,a);
});

test('encerrar em admissão concorrente não reinstala papel, bloqueia acesso e fechamento é idempotente',async t=>{
  const lab=await montar(t);
  const a=lab.alunoA.admitir(),r=lab.revisor.admitir();
  await assert.rejects(lab.alunoA.admitir());
  const fim=lab.fechar();
  await a;await r;await fim;
  assert.equal((await lab.alunoA.leitor.resumo()).situacao,'indisponivel');
  assert.equal((await lab.revisor.fila()).situacao,'indisponivel');
  assert.equal(lab.fechar(),fim);
  await assert.rejects(lab.revisor.admitir());
  await assert.rejects(iniciarRedacaoP0JornadaManualFixture({modo:'producao'}),/desativada/);
});
