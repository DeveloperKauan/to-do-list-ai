import test from 'node:test';
import assert from 'node:assert/strict';
import {criarOficina} from '../motor/rubrica.mjs';
import {dados, fonte} from './fonte-ficticia.mjs';
const {revisarTexto, acompanharReescrita} = criarOficina(fonte);

// Exemplos fictícios. Nenhum portal de teste representa uma correção real.
const questao = dados.find(d => d.tipo === 'discursiva');
const tema = {...questao, id:'tema', ocorrencia:'tema-a', tipo:'redação',
  genero:'dissertativo-argumentativo'};
const resposta = {id:questao.id, ocorrencia:questao.ocorrencia, versao:questao.versao,
  autorizado:true, versaoRubrica:'discursiva-1', texto:'Há quatro casos, dois favoráveis.\nLogo, 1/2.'};
const redacao = {id:tema.id, ocorrencia:tema.ocorrencia, versao:tema.versao,
  autorizado:true, versaoRubrica:'argumentativa-1',
  texto:'  A escola deve abrir à noite.\r\n\r\n  Há estudantes que trabalham.  '};
const extrair = (texto, faixa) => texto.slice(faixa.inicio, faixa.fim);
const marca = (criterio, trecho, texto, estado='rever') =>
  ({criterio, trecho, inicio:texto.indexOf(trecho), estado});

test('discursiva pendente aponta conclusão e justificativa, sem julgar nem devolver o texto', () => {
  const r = revisarTexto(questao, resposta);
  assert.equal(r.versaoRubrica, 'discursiva-1');
  assert.equal(r.espelhoOficial, null);
  assert.equal(r.acertou, null);
  assert.deepEqual(r.comentarios.map(c => extrair(resposta.texto,c.faixa)),
    ['Logo, 1/2.', 'Há quatro casos, dois favoráveis.']);
  assert.ok(r.comentarios.every(c => c.estado === 'a_conferir' && c.origem === 'roteiro'));
  assert.doesNotMatch(JSON.stringify(r), /favoráveis|1\/2|nota|pontuacao|gabarito/i);
});

test('um link de correção não basta para atestar um espelho; não revela solução privada', () => {
  const oficial = {...questao, correcao:'oficial', fonteCorrecao:questao.url,
    resolucao:'revisada', solucao:'PRIVADA', revisor:'INTERNO'};
  assert.equal(revisarTexto(oficial,resposta).espelhoOficial, null);
  const r = revisarTexto({...oficial,espelhoVerificado:true}, resposta);
  assert.deepEqual(r.espelhoOficial, {url:questao.url});
  assert.equal(r.origem, 'orientacao_pedagogica');
  assert.equal(r.acertou,null);
  assert.doesNotMatch(JSON.stringify(r), /PRIVADA|INTERNO/);
  assert.throws(() => revisarTexto({...oficial,espelhoVerificado:true,fonteCorrecao:'javascript:x'},resposta));
});

test('oficina argumentativa: preserva offsets, não inventa segundo parágrafo nem erro', () => {
  const r = revisarTexto(tema,redacao);
  assert.deepEqual(r.comentarios.map(c => c.criterio), ['tese','evidencia','coesao']);
  assert.equal(extrair(redacao.texto,r.objetivo.faixa), 'A escola deve abrir à noite.');
  assert.equal(extrair(redacao.texto,r.comentarios[1].faixa), 'Há estudantes que trabalham.');
  const uma = revisarTexto(tema, {...redacao,texto:'Uma frase.'});
  assert.equal(uma.comentarios[1].faixa,null);
  assert.equal(uma.comentarios[2].estado,'a_conferir');
});

test('uma meta por vez, priorizando o trecho que o estudante pediu para rever', () => {
  const m = marca('evidencia','estudantes que trabalham',redacao.texto);
  const r = revisarTexto(tema,{...redacao,marcacoes:[m]});
  assert.equal(r.objetivo.criterio,'evidencia');
  assert.match(r.objetivo.acao,/relação/);
  assert.equal(extrair(redacao.texto,r.objetivo.faixa),m.trecho);
  assert.equal(r.comentarios[1].origem,'autoavaliacao');
  const marcacoes = r.comentarios.map(c => marca(c.criterio,extrair(redacao.texto,c.faixa),redacao.texto,'localizei'));
  const fim = revisarTexto(tema,{...redacao,marcacoes});
  assert.equal(fim.objetivo,null);
  assert.equal(fim.acertou,null);
});

test('exige consentimento explícito em cada versão, texto e escopo compatíveis', () => {
  for (const alteracao of [{autorizado:false},{autorizado:1},{autorizado:'true'},{id:'outro'},
    {ocorrencia:'outra'},{versao:'outra'},{versaoRubrica:'argumentativa-2'},
    {texto:'  '},{texto:'x'.repeat(20001)},{texto:'\ud800'}]) {
    assert.throws(() => acompanharReescrita(tema,redacao,{...redacao,...alteracao}), TypeError);
  }
  for (const alteracao of [{tipo:'objetiva'},{genero:'carta'},{correcao:'anulada',fonteCorrecao:tema.url},
    {publicado:false},{permissao:null}]) {
    assert.throws(() => revisarTexto({...tema,...alteracao},redacao), TypeError);
  }
});

test('descarta marcações repetidas, deslocadas ou que recortam emoji e acento', () => {
  const texto = '💡 A\u0301gua. Água. Água.';
  const m = {criterio:'tese',estado:'rever',trecho:'Água',inicio:texto.lastIndexOf('Água')};
  const revisar = marcacoes => revisarTexto(tema,{...redacao,texto,marcacoes});
  assert.equal(revisar([m]).objetivo.faixa.inicio,m.inicio);
  for (const alteracao of [{criterio:'outro'},{estado:'aprovado'},{inicio:0},{trecho:''},
    {inicio:0,trecho:'\ud83d'},{inicio:3,trecho:'A'},{inicio:-1},{inicio:2.5}]) {
    assert.throws(() => revisar([{...m,...alteracao}]), TypeError);
  }
  assert.throws(() => revisar([m,m]), TypeError);
});

test('reescrita distingue espaço, edição fora do alvo, nova seleção e necessidade de conferir', () => {
  const anterior = {...redacao,marcacoes:[marca('evidencia','Há estudantes que trabalham.',redacao.texto)]};
  const comparar = atual => acompanharReescrita(tema,anterior,atual).retomada;
  assert.equal(comparar({...redacao,texto:redacao.texto.trim()}).estado,'sem_alteracao');
  const extra = {...anterior,texto:anterior.texto+' Outro ponto.'};
  assert.equal(comparar(extra).estado,'trecho_original_presente');
  const trecho = 'A abertura noturna permite estudar depois do trabalho.';
  const texto = 'A escola deve abrir à noite.\n'+trecho;
  assert.equal(comparar({...redacao,texto}).estado,'localize_o_trecho');
  const r = comparar({...redacao,texto,marcacoes:[marca('evidencia',trecho,texto,'localizei')]});
  assert.equal(r.estado,'conferir_reescrita');
  assert.equal(extrair(texto,r.depois),trecho);
  assert.equal(extrair(anterior.texto,r.antes),'Há estudantes que trabalham.');
  assert.throws(() => comparar({...anterior,texto}), /trecho/);
});

test('observações descrevem sinais locais, sem deduzir erro pela forma do texto', () => {
  const valor = revisarTexto(questao,{...resposta,texto:'1/2'});
  assert.equal(valor.objetivo.criterio,'justificativa');
  assert.match(valor.comentarios[1].observacao,/só o valor/);
  assert.equal(valor.acertou,null);
  const pergunta = revisarTexto(tema,{...redacao,texto:'Por que abrir à noite?\nPara atender trabalhadores.'});
  assert.match(pergunta.comentarios[0].observacao,/pergunta/);
  const texto = 'Abrir à noite.\nAbrir   à noite.';
  const repetida = revisarTexto(tema,{...redacao,texto});
  assert.equal(repetida.objetivo.criterio,'coesao');
  assert.match(repetida.comentarios[2].observacao,/repetem/);
  const escolhida = revisarTexto(tema,{...redacao,texto,marcacoes:[marca('evidencia','Abrir',texto)]});
  assert.equal(escolhida.objetivo.criterio,'evidencia');
});
