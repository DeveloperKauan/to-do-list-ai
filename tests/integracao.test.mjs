import test from 'node:test';
import assert from 'node:assert/strict';
import {dados, fonte} from './fonte-ficticia.mjs';
import {prepararLote as preparar} from '../motor/integracao.mjs';
import {proximoPasso} from '../motor/sessao.mjs';
import {criarCaderno, registrarTentativa, proximoEstudo, listarRevisoes,
  exportarCaderno, importarCaderno} from '../motor/caderno.mjs';
const prepararLote = registros => preparar(registros, fonte);

// Somente dados inventados. A primeira questão muda de número e de letra entre cadernos.
const [azul, rosa, aberta] = dados;
const trilha = azul.trilhas[0];
const ficticio = r => ({...r, classificacao:'revisada', revisorClassificacao:'FICTÍCIO',
  segundos:80, dificuldade:'média', privado:'NAO_COPIAR'});
const outra = n => ficticio({...azul, id:'f'+n, ocorrencia:'azul-'+n, numero:String(n)});
const acervo = [ficticio(azul), ficticio(rosa), outra(2), outra(3), outra(4)];
const veto = r => ({id:r.id, correcao:'anulada', publicado:false});
const t0 = '2026-02-01T10:00:00Z';
const tentativa = (r, tentativaId, em, ambiente='treino') => ({
  id:r.id, versao:r.versao, ocorrencia:r.ocorrencia, tentativaId, ambiente, em,
  dica:false, chute:false, email:'NAO_COPIAR', acertou:true, gabarito:'A',
  habilidade:'NAO_COPIAR', texto:'NAO_COPIAR'
});
const semSegredo = valor => assert.doesNotMatch(JSON.stringify(valor),
  /"gabarito":|"resposta":|"solucao":|"revisor|fonteCorrecao|PRIVADA|NAO_COPIAR|email/i);

test('busca → erro → explicação → transferência → revisão inédita depois de 72h', () => {
  const lote = prepararLote(acervo);
  const busca = lote.buscar({termo:'funcao', filtros:{prova:['ENEM'], anoAplicacao:[2025],
    habilidade:['interpretar graficos'], caderno:['Azul']}});
  assert.equal(busca.total, 4);
  const itens = lote.itensDaSessao();
  const opcoes = itens.flatMap(i => i.ocorrencias);
  semSegredo([busca, itens]);
  const tentativas = [];
  const passo = (agora, explicacao) => proximoPasso({agora, tentativas, itens, trilha,
    prova:'ENEM', segundosRestantes:1500, explicacao});
  const primeiro = passo(t0);
  assert.equal(primeiro.id, busca.itens[0].id);
  assert.equal(primeiro.ambiente, 'diagnostico');
  semSegredo(primeiro);
  const {evento, correcao} = lote.corrigir(tentativa(primeiro,'t1',t0,primeiro.ambiente),'A');
  assert.equal(evento.acertou, false); // o cliente dizia ter acertado
  assert.equal(evento.habilidade, trilha.habilidade);
  assert.equal(evento.dificuldadeItem, 'média');
  assert.equal(evento.dificuldade, null);
  assert.equal(correcao.explicacao, azul.solucao);
  tentativas.push(evento);
  const caderno = registrarTentativa(criarCaderno(), evento);
  assert.equal(registrarTentativa(caderno, evento), caderno);
  const salvo = exportarCaderno(caderno);
  semSegredo(JSON.parse(salvo));
  const restaurado = importarCaderno(salvo);
  assert.equal(listarRevisoes(restaurado).length, 1);
  const apoio = {tentativaId:'t1', texto:correcao.explicacao, segundos:20, revisada:true};
  assert.equal(passo(t0,apoio).acao, 'explicar');
  const leitura = '2026-02-01T10:00:20Z';
  tentativas[0] = {...evento, explicacaoEm:leitura};
  const [inicio] = lote.diagnosticar(tentativas,{agora:leitura});
  assert.deepEqual([inicio.estado,inicio.acao,inicio.taxa],['dados_insuficientes','explicar',null]);
  const segundo = passo(leitura);
  assert.equal(segundo.etapa, 'transferencia');
  assert.notEqual(segundo.id, primeiro.id);
  assert.equal(proximoEstudo(restaurado, leitura, opcoes).outra.id, segundo.id);
  const em = '2026-02-01T10:01:40Z';
  tentativas.push(lote.corrigir(tentativa(segundo,'t2',em,segundo.ambiente),'B').evento);
  const antes = '2026-02-04T10:01:39Z';
  assert.equal(passo(antes).acao, 'aguardar');
  assert.equal(lote.diagnosticar(tentativas,{agora:antes})[0].taxa,null);
  const agora = '2026-02-04T10:01:40Z';
  const terceiro = passo(agora);
  assert.equal(terceiro.ambiente, 'avaliacao');
  assert.equal(new Set([primeiro.id,segundo.id,terceiro.id]).size,3);
  const t3 = lote.corrigir(tentativa(terceiro,'t3',agora,terceiro.ambiente),'B').evento;
  tentativas.push(t3);
  assert.equal(passo(agora).acao,'concluir');
  // A janela diagnóstica é semiaberta. Corte depois de gravar a tentativa.
  const [foco] = lote.diagnosticar(tentativas,{agora:'2026-02-04T10:01:40.001Z'});
  assert.deepEqual([foco.independentes,foco.acertos,foco.retencao.acertos,foco.estado],
    [3,2,1,'retencao_observada']);
  semSegredo([tentativas,foco,segundo,terceiro]);
});

test('anulação técnica fora dos filtros veta todas as cores, tentativa antiga e texto', () => {
  const lote = prepararLote([...acervo, aberta, veto(rosa), veto(aberta)]);
  assert.equal(lote.buscar({filtros:{caderno:['Rosa']}}).total,0);
  assert.equal(lote.buscar({filtros:{caderno:['Azul']}}).total,3);
  assert.equal(lote.itensDaSessao().some(i=>i.id===azul.id),false);
  for (const r of [azul, rosa]) assert.throws(()=>lote.corrigir(tentativa(r,'t1',t0),'B'));
  const dadosTexto = {...tentativa(aberta,'t2',t0),autorizado:true,versaoRubrica:'discursiva-1'};
  assert.throws(()=>lote.orientarTexto(dadosTexto));
  const valido = prepararLote([aberta]);
  const revisao = valido.orientarTexto(dadosTexto);
  assert.equal(revisao.acertou,null);
  semSegredo(revisao);
  assert.throws(()=>valido.orientarTexto({...dadosTexto,autorizado:false}));
  assert.throws(()=>valido.corrigir(dadosTexto,'B'));
});

test('cor de caderno não cria evidência; versão, modalidade e consentimento não se misturam', () => {
  const lote = prepararLote(acervo);
  const a = tentativa(azul,'t1',t0);
  const b = tentativa(rosa,'t2','2026-02-04T12:00:00Z','avaliacao');
  const x = lote.corrigir(a,'B').evento;
  const y = lote.corrigir(b,'B').evento;
  assert.deepEqual([x.acertou,y.acertou],[true,false]);
  const agora = '2026-02-05T12:00:00Z';
  const [foco] = lote.diagnosticar([x,y],{agora});
  assert.deepEqual([foco.independentes,foco.repetidas,foco.retencao.testes],[1,1,0]);
  for (const extra of [{versao:'v0'},{id:'f2'},{ocorrencia:'fantasma'},{dica:null},{chute:null}])
    assert.throws(()=>lote.corrigir({...a,...extra},'B'));
  const misto = prepararLote([{...acervo[0],trilhas:[trilha,dados[2].trilhas[0]]}]);
  assert.equal(misto.corrigir(a,'B').evento.habilidade,null);
  const semEvidencia = misto.diagnosticar([misto.corrigir(a,'B').evento],{agora,habilidades:[trilha.habilidade]});
  assert.equal(semEvidencia[0].independentes,0);
});

test('uma dica ou chute não vira retenção; versão privada não substitui o lote liberado',()=>{
  const privados = structuredClone([...acervo,{...acervo[0], publicado:false, gabarito:'D'}]);
  const lote = prepararLote(privados);
  privados[0].gabarito='C';
  assert.equal(lote.corrigir(tentativa(azul,'t1',t0),'B').evento.acertou,true);
  const itens = lote.itensDaSessao();
  itens[0].ocorrencias[0].id='contaminação';
  assert.equal(lote.itensDaSessao()[0].ocorrencias[0].id,'f1');
  const agora='2026-02-05T10:01:00Z';
  for (const tipo of ['dica','chute']) {
    const a=lote.corrigir(tentativa(azul,'t1',t0),'B').evento;
    const b=lote.corrigir({...tentativa(outra(2),'t2','2026-02-05T10:00:00Z','avaliacao'),[tipo]:true},'B').evento;
    const [foco]=lote.diagnosticar([a,b],{agora});
    assert.deepEqual([foco.assistidas,foco.retencao.testes,foco.taxa],[1,0,null]);
    const passo=proximoPasso({agora,prova:'ENEM',trilha,itens:lote.itensDaSessao(),
      segundosRestantes:1500,tentativas:[a,b]});
    assert.equal(passo.acao,'aguardar');
  }
});

test('o lote não termina na primeira página nem reativa revisão de questão anulada',()=>{
  const registros = Array.from({length:102},(_,i)=>outra(i+10));
  const lote = prepararLote(registros);
  const ultima = lote.buscar({cursor:101}).itens[0].ocorrencias[0];
  const erro = lote.corrigir(tentativa(ultima,'t1',t0),'A').evento;
  const caderno = registrarTentativa(criarCaderno(),erro);
  assert.equal(lote.itensDaSessao().length,102);
  const novo = prepararLote([...registros,veto(ultima)]);
  assert.throws(()=>novo.corrigir(tentativa(ultima,'t1',t0),'A'));
  const corte={agora:'2026-02-02T10:00:00Z',habilidades:[trilha.habilidade]};
  assert.equal(lote.diagnosticar([erro],corte)[0].independentes,1);
  assert.equal(novo.diagnosticar([erro],corte)[0].independentes,0);
  assert.equal(proximoEstudo(caderno,t0,novo.itensDaSessao().flatMap(i=>i.ocorrencias)),null);
});

test('reescrita exige as duas permissões e nunca deixa um texto de outra ocorrência entrar',()=>{
  const lote = prepararLote([aberta, dados[4]]);
  const antes={...tentativa(aberta,'t1',t0),autorizado:true,versaoRubrica:'discursiva-1'};
  const depois={...antes,texto:'NAO_COPIAR: segundo rascunho'};
  semSegredo(lote.orientarReescrita(antes,depois));
  assert.throws(()=>lote.orientarReescrita({...antes,autorizado:false},depois));
  assert.throws(()=>lote.orientarReescrita(antes,{...depois,autorizado:false}));
  assert.throws(()=>lote.orientarReescrita(antes,{...depois,id:dados[4].id,ocorrencia:dados[4].ocorrencia}));
});

test('simulado respeita o histórico, o fim da avaliação e uma anulação posterior em outro caderno',()=>{
  const lote=prepararLote([...acervo,veto(outra(4))]);
  const opcoes={modo:'avaliacao', quantidade:2, segundos:170, vistosAntes:['f1'],
    filtros:{caderno:['Azul']}, distribuicao:[{habilidade:trilha.habilidade,quantidade:2}]};
  const rodada=lote.simulado(opcoes);
  assert.deepEqual(rodada.itens.map(i=>i.id).sort(),['f2','f3']);
  assert.equal(rodada.permiteDicas,false);
  semSegredo(rodada);
  const item=rodada.itens[0];
  const t=tentativa(item,'s1',t0,'simulado');
  assert.throws(()=>lote.corrigir(t,'B'));
  assert.throws(()=>lote.corrigir(t,'B',{rodada,encerrado:false}));
  const fim={rodada,encerrado:true};
  assert.throws(()=>lote.corrigir({...t,ambiente:'treino'},'B',fim));
  assert.throws(()=>lote.corrigir(tentativa(azul,'s1',t0,'simulado'),'B',fim));
  const {evento,correcao}=lote.corrigir(t,'B',fim);
  assert.equal(correcao.acertou,true);
  assert.equal(evento.ambiente,'simulado');
  semSegredo(evento);
  const atualizado=prepararLote([...acervo,veto(item),veto(outra(4))]);
  assert.throws(()=>atualizado.corrigir(t,'B',fim));
  assert.equal(atualizado.simulado(opcoes).motivo,'acervo_insuficiente');
});

test('não há fonte implícita e um adaptador inconsistente não inicia a jornada',()=>{
  assert.throws(()=>preparar(acervo),TypeError);
  assert.throws(()=>preparar(acervo,{criarCatalogo:fonte.criarCatalogo}),TypeError);
  const quebrada = pagina => ({...fonte, criarCatalogo:()=>({buscar:()=>pagina})});
  assert.throws(()=>preparar(acervo,quebrada({itens:[],proximo:0})),/cursor/i);
  const itens=[{id:'fantasma',ocorrencias:[azul]}];
  assert.throws(()=>preparar(acervo,quebrada({itens,proximo:null})),/ocorrência/i);
});

// O localizador do caderno pode se repetir em outras edições.
function loteComColisao() {
  const atual=ficticio(azul);
  const anterior={...atual,id:'outra-edicao',edicao:atual.edicao-1,anoAplicacao:atual.anoAplicacao-1};
  const lote=prepararLote([atual,anterior]);
  const itens=lote.itensDaSessao();
  const busca=lote.buscar({filtros:{edicao:[atual.edicao]}});
  assert.equal(busca.total,1);
  assert.equal(busca.itens[0].id,atual.id);
  assert.equal(itens.length,2);
  const {evento,correcao}=lote.corrigir(tentativa(atual,'t-colisao',t0),'A');
  assert.equal(evento.acertou,false);
  return {atual,anterior,itens,evento,correcao};
}

test('sessão preserva a ordem e a explicação ao repetir um localizador em outra edição',()=>{
  const {atual,anterior,itens,evento,correcao}=loteComColisao();
  const passo=(tentativas,explicacao)=>proximoPasso({agora:t0,segundosRestantes:300,
    prova:atual.prova,trilha,itens,tentativas,explicacao});
  assert.equal(passo([]).id,atual.id);
  assert.equal(passo([evento]).motivo,'sem_explicacao_revisada');
  const apoio={revisada:true,tentativaId:evento.tentativaId,texto:correcao.explicacao,segundos:20};
  assert.equal(passo([evento],apoio).acao,'explicar');
  const seguinte=passo([{...evento,explicacaoEm:t0}]);
  assert.equal(seguinte.etapa,'transferencia');
  assert.equal(seguinte.id,anterior.id);
});

test('caderno restaurado mantém a origem exata apesar de localizadores iguais entre edições',()=>{
  const {atual,itens,evento}=loteComColisao();
  const salvo=exportarCaderno(registrarTentativa(criarCaderno(),evento));
  const caderno=importarCaderno(salvo);
  const opcoes=itens.flatMap(i=>i.ocorrencias);
  const ref={id:atual.id,versao:atual.versao,ocorrencia:atual.ocorrencia};
  for(const lista of [opcoes,[...opcoes].reverse()])
    assert.deepEqual(proximoEstudo(caderno,t0,lista)?.origem,ref);
  assert.equal(proximoEstudo(caderno,t0,opcoes.slice(1)),null);
  assert.equal(proximoEstudo(caderno,t0,[{...opcoes[0],versao:'v2'}]),null);
  assert.equal(exportarCaderno(caderno),salvo);
});
