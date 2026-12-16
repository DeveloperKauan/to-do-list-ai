import test from 'node:test';
import assert from 'node:assert/strict';
import {criarAssistente} from '../motor/assistente.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {proximoPasso} from '../motor/sessao.mjs';
import {dados,fonte} from './fonte-ficticia.mjs';

// Testes de contrato, não respostas de vestibular nem texto de pessoa.
const seco=criarAssistente();
const usar=(app,acao,ctx={})=>app.atender({acao},{avaliacaoEmAndamento:false,...ctx});
const fixo='2026-12-16T20:00:00Z';
const item={id:'f1',versao:'v1',ocorrencia:'azul-1',ativo:true};
const apoio={...item,revisado:true,referencia:'curadoria-fixture',
  pista:'Veja quais grandezas se relacionam.',resolucao:'Passos de resolução sintéticos.'};

test('um ponto de entrada oferece quatro especialidades sem interpretar perguntas livres',()=>{
  const geral=usar(seco,null);
  assert.equal(geral.entrada,'geral');
  assert.equal(geral.estado,'escolher_acao');
  assert.deepEqual(new Set(geral.opcoes.map(o=>o.especialidade)),new Set([
    'tutor','linguagens_redacao','organizacao_editais','analista_desempenho'
  ]));
  assert.deepEqual(usar(seco,'eu passei?',{tela:'texto'}).opcoes.map(o=>o.acao),['revisar_texto']);
  assert.equal(usar(seco,'revisar_texto',{tela:'calendario'}).estado,'precisa_contexto');
  assert.equal(usar(seco,'pedir_pista',{tela:'aula'}).estado,'precisa_contexto');
  assert.throws(()=>seco.atender({acao:'analisar_pratica',historico:[]}));
  assert.throws(()=>seco.atender({acao:'consultar_edital',prova:'enem',nota:1000}));
});

test('tutor devolve só o apoio revisado da ocorrência; resolução exige recibo e não expõe chave',()=>{
  const ctx={tela:'questao',item,apoio:{...apoio,gabarito:'SEGREDO'}};
  const p=usar(seco,'pedir_pista',ctx);
  assert.equal(p.resultado.texto,apoio.pista);
  assert.equal(p.resultado.fonte.referencia,apoio.referencia);
  assert.doesNotMatch(JSON.stringify(p),/SEGREDO|Passos de resolução/);
  assert.equal(usar(seco,'ver_resolucao',ctx).motivo,'conclua_a_tentativa');
  assert.equal(usar(seco,'ver_resolucao',{...ctx,tentativa:{...item,versao:'v2',confirmada:true}}).resultado,null);
  const c=usar(seco,'ver_resolucao',{...ctx,tentativa:{...item,confirmada:true}});
  assert.equal(c.resultado.texto,apoio.resolucao);
  assert.equal(usar(seco,'pedir_pista',{...ctx,apoio:{...apoio,revisado:false}}).estado,'sem_evidencia');
  assert.equal(usar(seco,'pedir_pista',{...ctx,apoio:{...apoio,ocorrencia:'outra'}}).estado,'sem_evidencia');
});

const razao={prova:'enem',edicao:2026,fase:'inscricoes',aplicacao:'regular',evento:'fim'};
const regra={recorte:razao,situacao:'vigente',revisada:true,url:'https://www.gov.br/inep/pt-br',
  publicadaEm:'2026-01-01T03:00:00Z',conferidaEm:'2026-12-01T03:00:00Z',
  documento:'Ato sintético',documentoId:'ato-fixture',versao:1,validaAte:null,localizador:'Seção de teste',fato:'Texto normativo fictício.'};

test('organização cita norma verificada no recorte e recusa fonte, data ou edição incompatível',()=>{
  const editalVigente={recorte:razao,documentoId:regra.documentoId,versao:1,conferidoEm:fixo};
  const ctx={tela:'calendario',selecaoEdital:razao,agora:fixo,regra,editalVigente};
  const r=usar(seco,'consultar_edital',{...ctx,avaliacaoEmAndamento:true});
  assert.equal(r.resultado.fato,regra.fato);
  assert.equal(r.resultado.fonte.localizador,regra.localizador);
  assert.deepEqual(r.resultado.fonte.recorte,razao);
  for (const mudar of [
    {url:'https://www.gov.br@site-invalido.example/inep'},
    {url:'https://www.gov.br/inep?a=privado'}, {situacao:'revogada'},
    {conferidaEm:'2026-12-17T03:00:00Z'}, {publicadaEm:'2026-02-30T03:00:00Z'},
    {recorte:{...razao,edicao:2025}}, {recorte:{...razao,aplicacao:'reaplicacao'}}, {revisada:false}
  ]) assert.equal(usar(seco,'consultar_edital',{...ctx,regra:{...regra,...mudar}}).motivo,
    'sem_regra_vigente_verificada');
  assert.equal(usar(seco,'consultar_edital',{...ctx,selecaoEdital:null}).estado,'precisa_contexto');
});

test('oficina lê apenas referência autorizada e devolve objetivo já suportado, sem nota nem texto bruto',()=>{
  const escrita=dados[2], bruto='Marcação sintética do exercício, sem dados pessoais.';
  const lote=prepararLote([escrita],fonte);
  const {id,versao,ocorrencia}=escrita;
  const v={id,versao,ocorrencia,versaoRubrica:'discursiva-1',revisaoTexto:'versao-fixture',autorizada:true};
  let leituras=0;
  const a=criarAssistente({revisarVersaoLocal:refs=>{
    leituras++;
    assert.deepEqual(Object.keys(refs).sort(),['id','ocorrencia','revisaoTexto','versao','versaoRubrica']);
    const d=lote.orientarTexto({...refs,autorizado:true,texto:bruto});
    return {...d,revisaoTexto:refs.revisaoTexto,texto:bruto,nota:999,comentarios:['OCULTO']};
  }});
  const ctx={tela:'texto',versaoTexto:v};
  assert.equal(usar(a,'revisar_texto',{...ctx,versaoTexto:{...v,autorizada:false}}).estado,'precisa_contexto');
  assert.equal(leituras,0);
  const r=usar(a,'revisar_texto',ctx);
  assert.equal(r.resultado.tipo,'orientacao_pedagogica');
  assert.equal(r.resultado.criterio,'resposta');
  assert.equal(r.resultado.versaoRubrica,'discursiva-1');
  assert.doesNotMatch(JSON.stringify(r),/999|OCULTO|Marcação sintética|"nota"/);
  assert.equal(usar(seco,'revisar_texto',ctx).motivo,'oficina_nao_conectada');
});

test('planejamento próximo ao estudo respeita o tempo, não promete agenda nem seleção inexistente',()=>{
  const ctx={tela:'estudo',planoLocal:{chave:'sessao-fixture',segundosRestantes:10}};
  const trilha=dados[0].trilhas[0];
  const reagir=criarAssistente({proximoPassoLocal(p) {
    assert.deepEqual(p,ctx.planoLocal);
    return proximoPasso({agora:fixo,prova:'ENEM',trilha,itens:[],segundosRestantes:p.segundosRestantes});
  }});
  assert.deepEqual(usar(reagir,'organizar_estudo',ctx).resultado,
    {tipo:'proximo_passo',acao:'trocar_foco',segundosRestantes:10});
  assert.equal(usar(seco,'organizar_estudo',ctx).estado,'indisponivel');
  assert.equal(usar(reagir,'organizar_estudo',{...ctx,planoLocal:{...ctx.planoLocal,segundosRestantes:-1}}).estado,
    'precisa_contexto');
});

test('desempenho só lê recorte autorizado; descarta repetição e ajuda e informa baixa evidência',()=>{
  const base=dados[0], skill=base.trilhas[0].habilidade;
  const itens=Array.from({length:3},(_,i)=>({...base,id:'q'+i,ocorrencia:'o'+i,
    classificacao:'revisada',segundos:30}));
  const lote=prepararLote(itens,fonte);
  const escopo={prova:'enem',edicao:2025,matriz:'m-teste',versaoMatriz:1,competencia:'h-fixture'};
  const eventos=[];
  let chamadas=0;
  const a=criarAssistente({diagnosticarLote({chave,escopo:s,habilidade,agora}) {
    chamadas++;
    assert.equal(chave,'hist-fixture');
    assert.deepEqual(s,escopo);
    return {...lote.diagnosticar(eventos,{agora,habilidades:[habilidade]})[0],escopo:s,nota:900,
      retencao:{garantia:true}};
  }});
  const ctx={tela:'estudo',evidencia:{chave:'hist-fixture',escopo,autorizada:true,habilidade:skill},agora:fixo};
  const negar=usar(a,'analisar_pratica',{...ctx,evidencia:{...ctx.evidencia,autorizada:false}});
  assert.equal(negar.estado,'sem_evidencia');
  assert.equal(chamadas,0);
  const gravar=(i,n,dica=false)=>lote.corrigir({ ...itens[i], tentativaId:'t'+n,
    em:'2026-12-01T15:00:0'+n+'Z',ambiente:'treino',dica,chute:false},'B').evento;
  eventos.push(gravar(0,0),gravar(0,1),gravar(1,2,true));
  const pouco=usar(a,'analisar_pratica',ctx);
  assert.equal(pouco.estado,'baixa_evidencia');
  assert.equal(pouco.resultado.independentes,1);
  // Teste separado: três itens diferentes, sem dica, não um reforço retroativo do primeiro recorte.
  eventos.splice(0,eventos.length,...[0,1,2].map((n)=>gravar(n,n)));
  const mais=usar(a,'analisar_pratica',ctx);
  assert.equal(mais.resultado.independentes,3);
  assert.equal(mais.resultado.acertos,3);
  assert.doesNotMatch(JSON.stringify(mais),/900|"nota"|garantia|retencao|hist-fixture/);
  const outra=criarAssistente({diagnosticarLote:()=>({escopo:{...escopo,edicao:2024},
    habilidade:skill,modelo:'independencia-v1',independentes:99,acertos:99,taxa:1,acao:'avancar'})});
  assert.equal(usar(outra,'analisar_pratica',ctx).estado,'sem_evidencia');
});

test('avaliação ativa ou estado desconhecido impede recursos e não aciona provedores',()=>{
  let n=0;
  const a=criarAssistente({revisarVersaoLocal:()=>++n,proximoPassoLocal:()=>++n,diagnosticarLote:()=>++n});
  for (const nome of ['pedir_pista','ver_resolucao','revisar_texto','organizar_estudo','analisar_pratica']) {
    assert.equal(usar(a,nome,{avaliacaoEmAndamento:true,item,apoio}).estado,'indisponivel');
    assert.equal(a.atender({acao:nome}).estado,'indisponivel');
  }
  assert.deepEqual(usar(a,null,{avaliacaoEmAndamento:true}).opcoes.map(x=>x.acao),['consultar_edital']);
  assert.equal(n,0);
});

test('falha de recurso local vira abstenção, sem vazamento de mensagem interna',()=>{
  const a=criarAssistente({proximoPassoLocal(){throw new Error('detalhe-interno-nunca-exibido');}});
  const r=usar(a,'organizar_estudo',{planoLocal:{chave:'teste',segundosRestantes:30}});
  assert.equal(r.motivo,'sequencia_indisponivel');
  assert.doesNotMatch(JSON.stringify(r),/detalhe-interno/);
});
