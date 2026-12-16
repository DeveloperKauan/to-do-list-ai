import test from 'node:test';
import assert from 'node:assert/strict';
import {dados,fonte} from './fonte-ficticia.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {abrirRodada, restaurarRodada, gravarResposta, retomarRodada, encerrarRodada,
  devolutivaRodada, reconciliarEnvios} from '../motor/retomada.mjs';

const agora=Date.parse('2026-12-16T18:00:00Z');
const revisada=r=>({...r,classificacao:'revisada',revisorClassificacao:'banca fictícia',segundos:20});
const [azul,rosa]=dados.map(revisada);
const outra=n=>({...azul,id:'q'+n,ocorrencia:'azul-'+n,numero:String(n)});
const acervo=[azul,rosa,outra(2),outra(3)];
const lote=prepararLote(acervo,fonte);
const selecao=()=>lote.simulado({quantidade:2,segundos:60,modo:'avaliacao',vistosAntes:[],
  filtros:{caderno:['Azul']},semente:'teste'});
const nova=()=>abrirRodada(selecao(),{rodadaId:'id-rodada-opaco',agora});
const op=({rodadaId,rodada}, indice=0, operacaoId='op-a', resposta='B')=>({
  rodadaId,operacaoId,...rodada.itens[indice],resposta,chute:false
});
const t=(estado,ms=1,fonteAtual=lote)=>retomarRodada(estado,{agora:agora+ms,lote:fonteAtual});
const gravar=(estado,operacao,ms=1,fonteAtual=lote)=>
  gravarResposta(estado,operacao,{agora:agora+ms,lote:fonteAtual});
const devolver=(estado,ms=1,fonteAtual=lote)=>devolutivaRodada(estado,{agora:agora+ms,lote:fonteAtual});
const recarregar=estado=>restaurarRodada(JSON.parse(JSON.stringify(estado)));
const semSolucao=visao=>assert.doesNotMatch(JSON.stringify(visao),/PRIVADA|gabarito|explicacao|solucao|acertou/i);

test('abre, grava e retoma a mesma prova/variante após recarga sem estender relógio',()=>{
  const selecaoEditavel=selecao();
  const inicio=abrirRodada(selecaoEditavel,{rodadaId:'teste',agora});
  const original=inicio.rodada.itens[0].id;
  selecaoEditavel.itens[0].id='forjada';
  assert.equal(inicio.rodada.itens[0].id,original);
  const t0=t(inicio,0);
  assert.equal(t0.visao.restantesMs,60000);
  assert.equal(t0.visao.itens[0].marcada,null);
  const salvo=gravar(inicio,op(inicio),22);
  assert.equal(inicio.respostas.length,0);
  const recarregado=recarregar(salvo.estado);
  const revisao=t(recarregado,10300);
  assert.equal(recarregado.revisao,1);
  assert.equal(revisao.visao.prazo,agora+60000);
  assert.equal(revisao.visao.restantesMs,49700);
  assert.equal(revisao.visao.itens[0].marcada,'B');
  assert.deepEqual(revisao.visao.itens[0].confirmacao,salvo.comprovante);
  semSolucao(revisao.visao);
});

test('confirma mesmo envio depois de recarga, duplo toque, perda do recibo e encerramento',()=>{
  const inicio=nova();
  const o=op(inicio);
  const primeiro=gravar(inicio,o,20);
  const estado=recarregar(primeiro.estado);
  const repetido=gravar(estado,o,30);
  assert.equal(repetido.estado,estado);
  assert.equal(repetido.situacao,'gravada');
  assert.deepEqual(repetido.comprovante,primeiro.comprovante);
  assert.equal(gravar(estado,{...o,operacaoId:'op-b'},40).situacao,'ja_respondida');
  assert.equal(gravar(estado,{...o,resposta:'A'},50).situacao,'conflito_operacao');
  assert.equal(gravar(estado,op(inicio,1),60).situacao,'conflito_operacao');
  const fim=encerrarRodada(estado,{agora:agora+80});
  assert.deepEqual(gravar(fim,o,61000).comprovante,primeiro.comprovante);
  assert.equal(gravar(fim,op(inicio,1,'op-c'),61000).situacao,'encerrada');
  assert.equal(fim.respostas.length,1);
  assert.equal(fim.revisao,2);
});

test('limite inclusivo no relógio do servidor: último milissegundo e atraso na rede',()=>{
  const inicio=nova();
  const ultima=gravar(inicio,op(inicio),59999);
  const apos=gravar(ultima.estado,{...op(inicio,1,'op-b'),em:agora+100},60000);
  assert.equal(apos.situacao,'prazo_expirado');
  assert.equal(apos.estado.respostas.length,1);
  assert.deepEqual(apos.estado.encerramento,{motivo:'tempo',em:agora+60000});
  assert.equal(t(recarregar(apos.estado),65000).visao.restantesMs,0);
  assert.equal(encerrarRodada(apos.estado,{agora:agora+70000}),apos.estado);
  assert.throws(()=>t(apos.estado,59999),/Relógio/i);
  assert.equal(t(inicio,120000).estado.encerramento.em,agora+60000);
});

test('fila sem rede, reconciliação antes do prazo ou recibo perdido, e envio vencido',()=>{
  const inicio=nova();
  const a=op(inicio), b=op(inicio,1,'op-b');
  const decidir=(fila,visao)=>reconciliarEnvios(inicio.rodadaId,fila,visao).map(d=>d.acao);
  assert.deepEqual(decidir([a,b,a],null),['aguardar_rede','aguardar_rede']);
  assert.deepEqual(decidir([a,b],t(inicio).visao),['reenviar_mesmo_id','reenviar_mesmo_id']);
  const estado=recarregar(gravar(inicio,a,10).estado);
  assert.deepEqual(decidir([a,b],t(estado,60010).visao),['confirmada','prazo_expirado']);
  assert.deepEqual(decidir([{...a,resposta:'E'},{...a,operacaoId:'op-outro'}],t(estado,11).visao),
    ['conflito_operacao','ja_respondida']);
  assert.throws(()=>decidir([a,{...a,resposta:'E'}],null),/Conflito no|Conflito na/);
});

test('não consulta a correção em aberto; fim separa recibo, devolutiva e evidência privada',()=>{
  const inicio=nova();
  const resposta=gravar(inicio,op(inicio),10);
  let chamadas=0;
  const fonteObservada={...lote,corrigir(...args){chamadas++; return lote.corrigir(...args);}};
  const precoce=devolver(resposta.estado,11,fonteObservada);
  assert.equal(precoce.situacao,'aguarde_encerramento');
  assert.deepEqual(precoce.itens,[]);
  assert.deepEqual(precoce.eventos,[]);
  assert.equal(chamadas,0);
  semSolucao(resposta.comprovante);
  const fim=encerrarRodada(resposta.estado,{agora:agora+20});
  const resultado=devolver(recarregar(fim),21,fonteObservada);
  assert.equal(resultado.situacao,'encerrada');
  assert.equal(chamadas,1);
  assert.deepEqual(resultado.itens.map(i=>i.situacao),['corrigida','sem_resposta']);
  assert.equal(resultado.itens[0].acertou,true);
  assert.equal(resultado.itens[0].explicacao,'EXPLICAÇÃO PRIVADA');
  assert.equal(resultado.eventos[0].tentativaId,resposta.comprovante.tentativaId);
  assert.equal(resultado.eventos[0].em,new Date(agora+10).toISOString());
  assert.equal(resultado.eventos[0].ambiente,'simulado');
  assert.equal(resultado.eventos[0].dica,false);
  assert.deepEqual(devolver(resultado.estado,22).eventos,resultado.eventos);
  assert.doesNotMatch(JSON.stringify(resultado.eventos),/PRIVADA|"resposta"|gabarito/i);
});

test('veto numa variante privada bloqueia retomada e devolutiva sem substituir a questão',()=>{
  const inicio=nova();
  const o=op(inicio);
  const salvo=gravar(inicio,o,10).estado;
  const veto=prepararLote([...acervo,{id:o.id,correcao:'anulada',publicado:false}],fonte);
  const retomada=t(salvo,20,veto);
  assert.ok(retomada.visao.itens.every(i=>i.id!==o.id));
  assert.equal(gravar(inicio,o,20,veto).situacao,'item_indisponivel');
  const novoV=prepararLote(acervo.map(r=>r.id===o.id ? {...r,versao:'v2'} : r),fonte);
  assert.equal(gravar(inicio,o,20,novoV).situacao,'item_indisponivel');
  const corrigida=devolver(salvo,60000,veto);
  assert.equal(corrigida.eventos.length,0);
  assert.ok(corrigida.itens.every(i=>i.id!==o.id));
  assert.equal(reconciliarEnvios(inicio.rodadaId,[o],retomada.visao)[0].acao,'item_indisponivel');
});

test('nega outros IDs, versões, tentativas inventadas e envio de cliente sem chute explícito',()=>{
  const inicio=nova();
  const o=op(inicio);
  for (const extra of [{rodadaId:'outra'},{chute:null},{resposta:'F'},{operacaoId:''}])
    assert.throws(()=>gravar(inicio,{...o,...extra}));
  for (const extra of [{id:'outra'},{versao:'v0'},{ocorrencia:rosa.ocorrencia}])
    assert.equal(gravar(inicio,{...o,...extra}).situacao,'item_indisponivel');
  const salvo=gravar(inicio,{...o,tentativaId:'cliente',acertou:true,dica:true,gabarito:'B'},5);
  assert.notEqual(salvo.comprovante.tentativaId,'cliente');
  assert.doesNotMatch(JSON.stringify(salvo.estado),/acertou|gabarito|dica/i);
  assert.notEqual(gravar(abrirRodada(selecao(),{rodadaId:'outra',agora}),{...o,rodadaId:'outra'},5)
    .comprovante.tentativaId,salvo.comprovante.tentativaId);
});

test('recusa rodadas que excedem contrato e serialização privada inconsistente',()=>{
  const feita=selecao();
  for (const extra of [{modo:'treino'},{segundos:0},{itens:[feita.itens[0],feita.itens[0]]},
    {itens:[{...feita.itens[0],tipo:'discursiva'}]},{estado:'indisponivel'}])
    assert.throws(()=>abrirRodada({...feita,...extra},{rodadaId:'teste',agora}));
  const inicio=nova();
  const salvo=gravar(inicio,op(inicio),10).estado;
  for (const errado of [
    {...salvo,prazo:agora},
    {...salvo,revisao:0},
    {...salvo,respostas:[{...salvo.respostas[0],em:salvo.prazo}]},
    {...salvo,respostas:[{...salvo.respostas[0],tentativaId:'forjada'}]},
    {...salvo,respostas:[salvo.respostas[0],salvo.respostas[0]],revisao:2},
    {...salvo,encerramento:{motivo:'tempo',em:agora+100},revisao:2}
  ]) assert.throws(()=>restaurarRodada(errado));
});

test('dois escritores, primeiro commit vence: reprocessar com revisão e relógio atuais',()=>{
  let persistido=nova();
  const inicial=persistido.revisao;
  const primeiro=op(persistido);
  const segundo=op(persistido,0,'op-b','D');
  const commit=(esperada,estado)=>{
    if (persistido.revisao!==esperada) return false;
    persistido=recarregar(estado);
    return true;
  };
  const a=gravar(persistido,primeiro,1);
  const b=gravar(persistido,segundo,1);
  assert.equal(commit(inicial,a.estado),true);
  assert.equal(commit(inicial,b.estado),false);
  const bAtualizado=gravar(persistido,segundo,2);
  assert.equal(bAtualizado.situacao,'ja_respondida');
  assert.equal(persistido.respostas.length,1);
  assert.equal(t(persistido,2).visao.itens[0].marcada,'B');
});
