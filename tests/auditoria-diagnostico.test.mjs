import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {iniciarHomologacao} from '../servidor/homologacao.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {diagnosticar} from '../motor/aprendizado.mjs';
import {proximoPasso} from '../motor/sessao.mjs';
import {criarAssistente} from '../motor/assistente.mjs';
import {dados,fonte} from './fonte-ficticia.mjs';

const orig=dados[0], trilha=orig.trilhas[0], HORA=3600000;
const origem=Date.UTC(2026,11,5,18);
const em=ms=>new Date(origem+ms).toISOString();
const acervo=Array.from({length:4},(_,i)=>['Azul','Rosa'].map((cor,j)=>({
  ...orig,id:'audit-'+i,ocorrencia:'audit-'+i+'-'+j,caderno:cor,gabarito:j===0?'A':'B',
  classificacao:'revisada',segundos:20
}))).flat();
const ref=({id,versao,ocorrencia})=>({id,versao,ocorrencia});
const lote=prepararLote(acervo,fonte);
const habilidades=[trilha.habilidade];
function evento(indice,ms,extras={}) {
  const i=acervo[indice];
  return {...lote.corrigir({...ref(i),tentativaId:'id'+indice+'-'+ms,em:em(ms),
    ambiente:'treino',dica:false,chute:false},i.gabarito).evento,...extras};
}

test('auditoria: 2 independentes abstêm; 3 sustentam taxa de prática, não nível oficial',()=>{
  const historico=[evento(0,0),evento(2,HORA)];
  const escopo={prova:'enem',edicao:2025,matriz:'fixture',versaoMatriz:1,competencia:'h-fixture'};
  const analista=criarAssistente({diagnosticarLote:({agora,habilidade})=>({
    ...lote.diagnosticar(historico,{agora,habilidades:[habilidade]})[0],escopo
  })});
  const consultar=()=>analista.atender({acao:'analisar_pratica'},
    {avaliacaoEmAndamento:false,tela:'estudo',agora:em(4*HORA),
      evidencia:{chave:'somente-fixture',autorizada:true,escopo,habilidade:trilha.habilidade}});
  assert.equal(consultar().estado,'baixa_evidencia');
  historico.push(evento(4,3*HORA,{acertou:false}));
  const d=consultar();
  assert.equal(d.estado,'orientacao_local');
  assert.equal(d.resultado.independentes,3);
  assert.equal(d.resultado.acertos,2);
  assert.equal(d.resultado.proximoPasso,'explicar');
  assert.doesNotMatch(JSON.stringify(d),/aprovaç|nota|retenç/);
});

test('auditoria: acerto com chute, dica e acerto em outra cor não inflacionam evidência',()=>{
  const d=diagnosticar([evento(0,0),evento(1,HORA),evento(2,2*HORA,{chute:true}),
    evento(4,3*HORA,{dica:true})],{agora:em(4*HORA),habilidades})[0];
  assert.deepEqual([d.independentes,d.acertos,d.repetidas,d.assistidas,d.chutes,d.comDica,d.taxa],
    [1,1,1,2,1,1,null]);
});

test('auditoria: item inédito após 72h confirma revisão local, outra cor não',()=>{
  const planejar=tentativas=>proximoPasso({prova:'ENEM',trilha,itens:lote.itensDaSessao(),tentativas,
    agora:em(75*HORA),segundosRestantes:120});
  const inicial=evento(0,0);
  assert.equal(planejar([inicial,evento(1,73*HORA,{ambiente:'avaliacao'})]).acao,'aguardar');
  assert.equal(planejar([inicial,evento(2,73*HORA,{ambiente:'avaliacao'})]).acao,'concluir');
  assert.notEqual(planejar([inicial,evento(2,73*HORA,{ambiente:'avaliacao',exposicaoInedita:false})]).acao,'concluir');
  const registros=[inicial,evento(2,HORA),evento(4,74*HORA,{ambiente:'avaliacao'})];
  const primeiro=diagnosticar(registros,{agora:em(75*HORA),habilidades})[0];
  const reexposto=diagnosticar([...registros.slice(0,2),{...registros[2],exposicaoInedita:false}],
    {agora:em(75*HORA),habilidades})[0];
  assert.equal(primeiro.retencao.testes,1);
  assert.deepEqual([reexposto.independentes,reexposto.retencao.testes,reexposto.estado],
    [2,0,'dados_insuficientes']);
});

test('auditoria: uma questão já mostrada num simulado interrompido não readquire ineditismo na prática',async t=>{
  let ms=origem;
  const app=await iniciarHomologacao({registros:acervo,fonte,versaoLote:'audit-fixture',agora:()=>ms});
  t.after(()=>app.fechar());
  const cab={'Content-Type':'application/json','Authorization':'Bearer '+app.emitirCredencialLocal()};
  const post=async (path,b)=>{
    const r=await fetch(app.url+'/v1/'+path,{method:'POST',headers:cab,body:JSON.stringify(b)});
    assert.equal(r.status,200);
    return r.json();
  };
  const rodada=await post('local/rodadas',{operacaoId:randomUUID(),prova:'ENEM',quantidade:1,segundos:60});
  // Abandono sem responder; o prazo fecha sem fabricar erro ou acerto.
  ms+=60_000;
  const fim=await post('local/rodadas/devolutiva',{rodadaId:rodada.rodadaId});
  assert.deepEqual(fim.itens.map(i=>i.situacao),['sem_resposta']);
  const vista=rodada.itens[0], cor=acervo.find(i=>i.id===vista.id && i.ocorrencia!==vista.ocorrencia);
  const {recibo}=await post('tentativas',{operacao:randomUUID(),...ref(cor)});
  ms+=1;
  const resposta=await post('tentativas/responder',{recibo,alternativa:cor.gabarito,chute:false});
  assert.equal(resposta.correcao.acertou,true);
  const proximo=await post('local/estudo/proximo',{prova:'ENEM',trilha,segundosRestantes:120});
  assert.equal(proximo.acao,'questao'); // prática/repetição, não gatilho de "aguardar 72 horas"
  assert.equal(proximo.etapa,'transferencia');
  assert.notEqual(proximo.id,vista.id);
});

test('auditoria: o nome igual da habilidade não autoriza selecionar questão de outro assunto ou disciplina',()=>{
  const outra={...trilha,disciplina:'Física',assunto:'Movimento'};
  const itens=prepararLote(acervo.map(i=>({...i,trilhas:[outra]})),fonte).itensDaSessao();
  const r=proximoPasso({prova:'ENEM',trilha,itens,agora:em(HORA),segundosRestantes:90});
  assert.deepEqual(r,{acao:'trocar_foco',etapa:'sondagem',motivo:'sem_questao_elegivel'});
});

test('auditoria: o adaptador recebe e devolve o escopo exato, não só o rótulo da habilidade',()=>{
  const escopo={prova:'enem',edicao:2025,matriz:'teste',versaoMatriz:1,competencia:'matematica-fixture'};
  const outra={...escopo,competencia:'fisica-fixture'};
  const fatos=[evento(0,0),evento(2,HORA),evento(4,2*HORA)];
  // O motor sem recorte deliberadamente agrega pelo rótulo. Três entradas
  // homônimas não são três evidências no recorte de Matemática.
  assert.equal(diagnosticar(fatos,{agora:em(4*HORA),habilidades})[0].independentes,3);
  const montar=(mistura)=>criarAssistente({diagnosticarLote:r=>{
    assert.deepEqual(r.escopo,escopo);
    const eventos=mistura?fatos:fatos.slice(0,1);
    return {...lote.diagnosticar(eventos,{agora:r.agora,habilidades:[r.habilidade]})[0],
      escopo:mistura?outra:escopo};
  }});
  const consultar=a=>a.atender({acao:'analisar_pratica'},{tela:'estudo',agora:em(4*HORA),
    avaliacaoEmAndamento:false,evidencia:{habilidade:trilha.habilidade,escopo,
      autorizada:true,chave:'recorte-fixture'}});
  assert.equal(consultar(montar(true)).estado,'sem_evidencia');
  const r=consultar(montar(false));
  assert.equal(r.estado,'baixa_evidencia');
  assert.equal(r.resultado.independentes,1);
});
