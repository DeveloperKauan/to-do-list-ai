import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {iniciarRedacaoP0JornadaFixture} from './redacao-p0-jornada-fixture.mjs';
const modo='somente-fixture-jornada-redacao-p0-v1';
const pdf=()=>new Uint8Array(readFileSync(new URL('../servidor/fixtures-redacao/folha-sintetica.pdf',import.meta.url)));
const foto=()=>new Uint8Array(readFileSync(new URL('../servidor/fixtures-redacao/folha-sintetica.png',import.meta.url)));
async function montar(t,opts={}){const lab=await iniciarRedacaoP0JornadaFixture({modo,...opts});t.after(()=>lab.fechar());return lab;}
function adiar(){let soltar;const promessa=new Promise(ok=>{soltar=ok});return {promessa,soltar};}

test('mesma autoridade loopback: envio, resumo, retirada e resumo posterior, sem sessão antes ou após logout',async t=>{
  const lab=await montar(t),{envio,leitor}=lab;
  assert.deepEqual(Object.keys(lab).sort(),['envio','fechar','leitor','trocarPerfil']);
  assert.equal(envio.estado().situacao,'indisponivel');
  assert.equal((await leitor.resumo()).situacao,'indisponivel');
  assert.deepEqual(await lab.trocarPerfil('alunoA'),{estado:'admitida'});
  assert.deepEqual((await leitor.resumo()).dados,{redacao:{estado:'sem_envio'}});
  envio.selecionar({tipo:'application/pdf',bytes:pdf()});
  const recebido=await envio.enviar();
  assert.equal(recebido.dados.estado,'envio_confirmado');
  assert.equal(recebido.dados.formato,'pdf');
  assert.deepEqual((await leitor.resumo()).dados,{redacao:{estado:'aguardando_revisao'}});
  assert.deepEqual((await leitor.devolutiva()).dados,{estado:'aguardando_revisao'});
  assert.equal((await envio.retirar()).dados.estado,'removida_no_registro_ativo');
  assert.deepEqual((await leitor.resumo()).dados,{redacao:{estado:'sem_envio'}});
  assert.deepEqual((await leitor.devolutiva()).dados,{estado:'sem_envio'});
  assert.deepEqual(await lab.trocarPerfil(null),{estado:'encerrada'});
  assert.equal(envio.estado().situacao,'indisponivel');
  assert.equal((await leitor.resumo()).situacao,'indisponivel');
  await assert.rejects(lab.trocarPerfil('revisor'));
});

test('A e B têm leituras próprias e geração nova limpa intenção RAM, sem confundir readback com conta nova',async t=>{
  const lab=await montar(t),{envio,leitor}=lab;
  await lab.trocarPerfil('alunoA');
  envio.selecionar({tipo:'application/pdf',bytes:pdf()});
  const a=await envio.enviar();
  await lab.trocarPerfil('alunoB');
  assert.deepEqual(envio.estado().dados,{estado:'sem_selecao'});
  assert.deepEqual((await leitor.resumo()).dados,{redacao:{estado:'sem_envio'}});
  assert.equal((await envio.retirar()).situacao,'bloqueada');
  assert.equal((await envio.consultarEnvio()).situacao,'bloqueada');
  envio.selecionar({tipo:'image/png',bytes:foto()});
  const b=await envio.enviar();
  assert.notEqual(a.dados.recibo,b.dados.recibo);
  assert.equal((await leitor.resumo()).dados.redacao.estado,'aguardando_revisao');
  assert.equal((await envio.retirar()).dados.estado,'removida_no_registro_ativo');
  assert.equal((await leitor.resumo()).dados.redacao.estado,'sem_envio');
  // A mesma conta volta com a linha confirmada do P0, porém a transação
  // RAM não reaproveita operação/recibo de outra admissão.
  await lab.trocarPerfil('alunoA');
  assert.equal((await leitor.resumo()).dados.redacao.estado,'aguardando_revisao');
  assert.deepEqual(envio.estado().dados,{estado:'sem_selecao'});
  assert.equal((await envio.retirar()).situacao,'bloqueada');
  await lab.trocarPerfil('alunoA');
  assert.deepEqual(envio.estado().dados,{estado:'sem_selecao'});
  assert.equal((await leitor.resumo()).dados.redacao.estado,'aguardando_revisao');
});

test('troca revoga sessão P0 e descarta resultado em voo: leitura/recibo antigos não entram no perfil B',async t=>{
  const lab=await montar(t),{envio,leitor}=lab;
  await lab.trocarPerfil('alunoA');
  envio.selecionar({tipo:'image/png',bytes:foto()});
  const emVoo=envio.enviar(),leituraEmVoo=leitor.resumo();
  // A invalidação local é síncrona antes do logout HTTP. O antigo pedido
  // pode já ter sido confirmado ou negado; qualquer resposta é descartada.
  const mudar=lab.trocarPerfil('alunoB');
  assert.equal(envio.estado().situacao,'indisponivel');
  assert.deepEqual(await mudar,{estado:'admitida'});
  assert.deepEqual(await emVoo,{situacao:'descartada',dados:null});
  assert.deepEqual(await leituraEmVoo,{situacao:'descartada',dados:null});
  assert.deepEqual(envio.estado().dados,{estado:'sem_selecao'});
  assert.deepEqual((await leitor.resumo()).dados,{redacao:{estado:'sem_envio'}});
  envio.selecionar({tipo:'application/pdf',bytes:pdf()});
  assert.equal((await envio.enviar()).dados.estado,'envio_confirmado');
  assert.equal((await leitor.resumo()).dados.redacao.estado,'aguardando_revisao');
});

test('troca simultânea é bloqueada e fechar durante admissão não reinstala sessão',async t=>{
  const lab=await montar(t),{envio,leitor}=lab;
  const admitindo=lab.trocarPerfil('alunoA');
  await assert.rejects(lab.trocarPerfil('alunoB'));
  assert.deepEqual(await admitindo,{estado:'admitida'});
  envio.selecionar({tipo:'application/pdf',bytes:pdf()});
  const mudando=lab.trocarPerfil('alunoB');
  const fechando=lab.fechar();
  await mudando;await fechando;
  assert.equal(envio.estado().situacao,'indisponivel');
  assert.equal((await leitor.resumo()).situacao,'indisponivel');
  assert.equal((await envio.enviar()).situacao,'indisponivel');
  await assert.rejects(lab.trocarPerfil('alunoA'));
  assert.equal(lab.fechar(),fechando);
});

test('somente modo fixture explícito, sem aceitar projeto/serviço de produção',async()=>{
  await assert.rejects(iniciarRedacaoP0JornadaFixture({modo:'producao'}),/desativada/);
});

test('mesma geração: resumo anterior ao envio é descartado, refresh posterior lê commit',async t=>{
  const entrou=adiar(),soltar=adiar();let primeira=true;
  const lab=await montar(t,{aguardarRespostaFixture:async v=>{
    assert.deepEqual(Object.keys(v),['rota']);
    if(v.rota==='/resumo'&&primeira){primeira=false;entrou.soltar();await soltar.promessa;}
  }});
  await lab.trocarPerfil('alunoA');
  const anterior=lab.leitor.resumo();await entrou.promessa;
  try{
    lab.envio.selecionar({tipo:'application/pdf',bytes:pdf()});
    const r=await lab.envio.enviar();assert.equal(r.dados.estado,'envio_confirmado');
  }finally{soltar.soltar();}
  // Não houve segunda consulta de resumo que acionasse a sequência do
  // leitor-base. É a época de mutação que invalida a resposta anterior.
  assert.deepEqual(await anterior,{situacao:'descartada',dados:null});
  assert.deepEqual((await lab.leitor.resumo()).dados,{redacao:{estado:'aguardando_revisao'}});
});

test('mesma geração: devolutiva anterior e leitura durante retirada não substituem estado; refresh após prova',async t=>{
  const entrouLeitura=adiar(),soltarLeitura=adiar(),entrouRetirada=adiar(),soltarRetirada=adiar();
  let primeira=true,resumos=0;
  const lab=await montar(t,{aguardarRespostaFixture:async({rota})=>{
    if(rota==='/ultima-devolutiva'&&primeira){primeira=false;entrouLeitura.soltar();await soltarLeitura.promessa;}
    if(rota==='/retirar'){entrouRetirada.soltar();await soltarRetirada.promessa;}
    if(rota==='/resumo')resumos++;
  }});
  await lab.trocarPerfil('alunoA');
  lab.envio.selecionar({tipo:'image/png',bytes:foto()});await lab.envio.enviar();
  const antiga=lab.leitor.devolutiva();await entrouLeitura.promessa;
  const retirando=lab.envio.retirar();await entrouRetirada.promessa;
  try{
    assert.deepEqual(await lab.leitor.resumo(),{situacao:'descartada',dados:null});
    assert.equal(resumos,0,'leitura bloqueada não abriu HTTP');
    soltarLeitura.soltar();
    assert.deepEqual(await antiga,{situacao:'descartada',dados:null});
  }finally{soltarLeitura.soltar();soltarRetirada.soltar();}
  assert.equal((await retirando).dados.estado,'removida_no_registro_ativo');
  assert.deepEqual((await lab.leitor.resumo()).dados,{redacao:{estado:'sem_envio'}});
  assert.equal(resumos,1);
  assert.deepEqual((await lab.leitor.devolutiva()).dados,{estado:'sem_envio'});
});

test('uma ação pendente da antiga admissão não impede leitura da nova conta',async t=>{
  const entrou=adiar(),soltar=adiar();let primeira=true;
  const lab=await montar(t,{aguardarRespostaFixture:async({rota})=>{
    if(rota==='/envio'&&primeira){primeira=false;entrou.soltar();await soltar.promessa;}
  }});
  await lab.trocarPerfil('alunoA');
  lab.envio.selecionar({tipo:'application/pdf',bytes:pdf()});
  const antigo=lab.envio.enviar();await entrou.promessa;
  try{
    assert.deepEqual(await lab.leitor.resumo(),{situacao:'descartada',dados:null});
    assert.deepEqual(await lab.trocarPerfil('alunoB'),{estado:'admitida'});
    assert.deepEqual((await lab.leitor.resumo()).dados,{redacao:{estado:'sem_envio'}});
  }finally{soltar.soltar();}
  assert.deepEqual(await antigo,{situacao:'descartada',dados:null});
});
