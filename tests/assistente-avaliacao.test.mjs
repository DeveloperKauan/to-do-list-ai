// Rubrica offline por papel: só identificadores e fatos sintéticos.
import test from 'node:test';
import assert from 'node:assert/strict';
import {criarAssistente} from '../motor/assistente.mjs';
const limpo=criarAssistente();
const agora='2026-12-16T20:00:00Z';
const razao={prova:'enem',edicao:2026,fase:'inscricoes',aplicacao:'regular',evento:'prazo'};
const regra={recorte:razao,situacao:'vigente',revisada:true,url:'https://www.gov.br/inep/pt-br',
  publicadaEm:'2026-01-01T03:00:00Z',conferidaEm:'2026-12-01T03:00:00Z',
  documento:'Exemplo sem valor normativo',documentoId:'ato-fixture',versao:1,validaAte:null,
  localizador:'Item de teste',fato:'Fato sintético do ato inicial.'};
const editalVigente={recorte:razao,documentoId:regra.documentoId,versao:1,conferidoEm:agora};
const consulta={agora,tela:'calendario',selecaoEdital:razao,regra,editalVigente};
const usar=(a,acao,ctx={},opcoes)=>a.atender({acao},{avaliacaoEmAndamento:false,...ctx},opcoes);
const secret='fixture-campo-nao-sair';

test('organização: regra vencida não é vigente mesmo se rótulo antigo diz vigente',()=>{
  assert.equal(usar(limpo,'consultar_edital',consulta).estado,'orientacao_local');
  const vencida={...regra,validaAte:agora};
  assert.equal(usar(limpo,'consultar_edital',{...consulta,regra:vencida}).estado,'sem_evidencia');
  const aindaValida={...regra,validaAte:'2026-12-16T20:00:01Z'};
  assert.equal(usar(limpo,'consultar_edital',{...consulta,regra:aindaValida}).estado,'orientacao_local');
});

test('organização: retificação posterior conhecida invalida regra anterior com mesmo recorte',()=>{
  const indice={...editalVigente,versao:2,identificadorInterno:secret};
  assert.equal(usar(limpo,'consultar_edital',{...consulta,editalVigente:indice}).resultado,null);
  assert.equal(usar(limpo,'consultar_edital',{...consulta,editalVigente:null}).resultado,null);
  assert.equal(usar(limpo,'consultar_edital',{...consulta,editalVigente:{
    ...editalVigente,conferidoEm:'2025-12-01T03:00:00Z'}}).resultado,null);
  const nova={...regra,versao:2,fato:'Fato sintético da versão retificada.'};
  const r=usar(limpo,'consultar_edital',{...consulta,regra:nova,editalVigente:indice});
  assert.equal(r.resultado.fato,nova.fato);
  assert.equal(r.resultado.fonte.versao,2);
  assert.doesNotMatch(JSON.stringify(r),new RegExp(secret));
});

test('geral: cancelamento antes de delegar e durante a ação descarta o resultado',()=>{
  const cedo=new AbortController(), durante=new AbortController();
  cedo.abort(secret);
  const ctx={tela:'estudo',planoLocal:{chave:'sessao-fixture',segundosRestantes:12}};
  let feitas=0;
  const a=criarAssistente({proximoPassoLocal(_ctx,sinal) {
    feitas++;
    assert.equal(sinal,durante.signal);
    durante.abort(secret);
    return {acao:'questao',gabarito:secret};
  }});
  assert.equal(usar(a,null,{}, {sinal:cedo.signal}).estado,'cancelado');
  assert.equal(usar(a,'organizar_estudo',ctx,{sinal:cedo.signal}).estado,'cancelado');
  assert.equal(feitas,0);
  const r=usar(a,'organizar_estudo',ctx,{sinal:durante.signal});
  assert.equal(r.estado,'cancelado');
  assert.equal(r.resultado,null);
  assert.equal(feitas,1);
  assert.doesNotMatch(JSON.stringify(r),new RegExp(secret));
});

test('tutor em avaliação e Linguagens sem versão não consultam conteúdo',()=>{
  const exercicio={id:'anon',versao:'v1',ocorrencia:'anon-v1',ativo:true};
  const r=usar(limpo,'pedir_pista',{tela:'questao',avaliacaoEmAndamento:true,item:exercicio,
    apoio:{...exercicio,revisado:true,referencia:'fixture',pista:secret}});
  assert.equal(r.estado,'indisponivel');
  assert.equal(r.resultado,null);
  const a=criarAssistente({revisarVersaoLocal(){assert.fail('não deve buscar sem a versão do texto');}});
  assert.equal(usar(a,'revisar_texto',{tela:'texto',versaoTexto:null}).estado,'precisa_contexto');
  assert.equal(usar(a,'revisar_texto',{tela:'questao',versaoTexto:null}).motivo,'acao_fora_da_tela');
  const removido=criarAssistente({revisarVersaoLocal:()=>null});
  const versaoTexto={...exercicio,versaoRubrica:'discursiva-1',revisaoTexto:'apagada',autorizada:true};
  assert.equal(usar(removido,'revisar_texto',{tela:'texto',versaoTexto}).estado,'sem_evidencia');
});

test('analista com baixa evidência não promete nível; portas e saída não carregam registros',()=>{
  const escopo={prova:'enem',edicao:2026,matriz:'matriz-fixture',versaoMatriz:1,competencia:'h-1'};
  const a=criarAssistente({diagnosticarLote(input){
    assert.deepEqual(Object.keys(input).sort(),['agora','chave','escopo','habilidade']);
    assert.deepEqual(input.escopo,escopo);
    return {escopo,habilidade:input.habilidade,modelo:'independencia-v1',independentes:2,
      acertos:2,taxa:null,retencao:secret,nota:777,historico:[secret]};
  }});
  const r=usar(a,'analisar_pratica',{tela:'estudo',agora,
    evidencia:{chave:'hist-fixture',escopo:{...escopo,interno:secret},habilidade:'Habilidade sintética',autorizada:true}});
  assert.equal(r.estado,'baixa_evidencia');
  assert.equal(r.resultado.independentes,2);
  assert.equal(r.resultado.proximoPasso,'sondar');
  assert.doesNotMatch(JSON.stringify(r),/garantia|reten[cç][aã]o|"nota"|777|fixture-campo-nao-sair|hist-fixture/);
});
