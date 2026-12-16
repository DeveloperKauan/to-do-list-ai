import test from 'node:test';
import assert from 'node:assert/strict';
import {criarSimulador} from '../motor/simulado.mjs';
import {fonte} from './fonte-ficticia.mjs';
const {avaliar} = fonte;
const {montarSimulado, permissoesDoItem} = criarSimulador(fonte);

// Apenas exemplos inventados; os endereços servem à validação de host do catálogo.
const grafico = {disciplina:'Matemática', assunto:'Função afim', habilidade:'Ler gráficos'};
const casos = {disciplina:'Matemática', assunto:'Probabilidade', habilidade:'Contar casos'};
function item(id, segundos=60, trilha=grafico, extra={}) {
  return {
    id, ocorrencia:'azul-'+id, versao:'v1', numero:'1', prova:'ENEM', edicao:2025,
    anoAplicacao:2025, tipo:'objetiva', origem:'INEP', caderno:'Azul', dia:2,
    publicado:true, permissao:'metadados', url:'https://www.gov.br/inep/',
    classificacao:'revisada', trilhas:[trilha], revisorClassificacao:'DOCENTE PRIVADO',
    correcao:'oficial', gabarito:'B', fonteCorrecao:'https://download.inep.gov.br/',
    resolucao:'revisada', revisor:'REVISOR PRIVADO', solucao:'SOLUÇÃO PRIVADA',
    dica:'PISTA PRIVADA', segundos, ...extra
  };
}
const a = item('q1');
const rosa = {...a, ocorrencia:'rosa-7', numero:'7', caderno:'Rosa', gabarito:'C'};
const b = item('q2',80,casos);
const discursiva = item('q3',90,casos,{
  prova:'Fuvest', edicao:2027, anoAplicacao:2026, fase:2, tipo:'discursiva',
  caderno:'D2', ocorrencia:'d2-2a', numero:'2a', origem:'Fuvest',
  url:'https://www.fuvest.br/', correcao:'pendente', resolucao:'pendente',
  gabarito:null, fonteCorrecao:null, versaoRubrica:'discursiva-1'
});
const pedido = {modo:'avaliacao', quantidade:1, segundos:600, vistosAntes:[]};
const montar = (dados, opcoes={}) => montarSimulado(dados, {...pedido, ...opcoes});
const cotas = [{habilidade:'Ler graficos',quantidade:1},{habilidade:'contar casos',quantidade:1}];

test('variante exata, sem resposta ou pista; seleção usa somente a chave da ocorrência sorteada',()=>{
  const r=montar([a,rosa,b],{termo:'funcao', filtros:{
    prova:['ENEM','Fuvest'], dia:[2], tipo:['objetiva'], anoAplicacao:[2025],
    disciplina:['matematica'], habilidade:['ler graficos'], caderno:['rosa']
  }});
  assert.equal(r.estado,'pronto');
  assert.deepEqual(r.itens.map(i=>[i.id,i.ocorrencia,i.versao,i.numero]),[['q1','rosa-7','v1','7']]);
  assert.doesNotMatch(JSON.stringify(r),/privad|gabarito|solucao|revisor|fonteCorrecao|trilhas|https|explicacao/i);
  const tentativa={...r.itens[0],resposta:'C'};
  assert.equal(avaliar(rosa,tentativa).acertou,true);
  assert.throws(()=>avaliar(a,tentativa),TypeError);
  assert.equal(montar([a,{...rosa,dia:1}],{filtros:{dia:[2],caderno:['Rosa']}}).motivo,
    'acervo_insuficiente');
});

test('qualquer anulação derruba todas as variantes antes dos filtros e após a montagem',()=>{
  for (const modo of ['treino','avaliacao']) {
    const r=montar([a],{modo});
    for (const publicado of [false,true]) {
      const registros=[a,{...rosa,correcao:'anulada',publicado}];
      const sem=montar(registros,{modo,filtros:{caderno:['Azul'],correcao:['oficial']}});
      assert.equal(sem.motivo,'acervo_insuficiente');
      assert.doesNotMatch(JSON.stringify(sem),/q1|azul|rosa/i);
      const tentativa={...a,tentativaId:'t1'};
      assert.deepEqual(permissoesDoItem(r,a,{registros,encerrado:true,tentativa}),
        {exibir:false,dica:false,corrigir:false});
    }
    assert.equal(montar([a],{modo,anuladas:['q1']}).motivo,'acervo_insuficiente');
    assert.equal(permissoesDoItem(r,a,{registros:[a],anuladas:['q1'],encerrado:false}).exibir,false);
  }
});

test('deduplica por ID e preserva exposições de versões anteriores, sem inventar itens',()=>{
  assert.deepEqual(montar([a,rosa],{quantidade:2}),{
    estado:'indisponivel',motivo:'acervo_insuficiente',faltas:[{habilidade:null,faltam:1}]
  });
  const r=montar([{...a,versao:'v2'},b],{vistosAntes:['q1','q1']});
  assert.deepEqual(r.itens.map(i=>i.id),['q2']);
  assert.throws(()=>montar([a,{...rosa,versao:'v2'}]),TypeError);
  assert.throws(()=>montar([a,a]),TypeError);
  assert.equal(montar([a,{...rosa,trilhas:[casos]}]).motivo,'acervo_insuficiente');
});

test('cotas exatas e sem transferência entre trilhas; sem cota busca também a secundária',()=>{
  const dupla={...a,trilhas:[grafico,casos]};
  const filtros={assunto:['Probabilidade']};
  assert.equal(montar([dupla],{filtros}).estado,'pronto');
  assert.equal(montar([dupla],{filtros,distribuicao:[cotas[0]]}).motivo,'acervo_insuficiente');
  const pedido2={quantidade:2,distribuicao:cotas};
  assert.deepEqual(montar([dupla,rosa,item('q4')],pedido2).faltas,[{habilidade:'contar casos',faltam:1}]);
  const r=montar([dupla,b,item('q4')],pedido2);
  assert.equal(r.itens.length,2);
  assert.ok(r.itens.some(i=>i.id==='q2'));
});

test('reserva tempo para a próxima habilidade e informa mínimo realizável sem devolver prova parcial',()=>{
  const dados=[a,item('longo',61),item('longo2',99,casos),b];
  const opcoes={quantidade:2,distribuicao:cotas};
  assert.deepEqual(montar(dados,{...opcoes,segundos:139}),{
    estado:'indisponivel',motivo:'tempo_insuficiente',segundosMinimos:140
  });
  for (let i=0;i<40;i++) {
    const r=montar(dados,{...opcoes,segundos:140,semente:String(i)});
    assert.equal(r.segundosEstimados,140);
    assert.deepEqual(r.itens.map(i=>i.id).sort(),['q1','q2']);
  }
});

test('amostragem determinística, independente da ordem do lote e sem mutação',()=>{
  const dados=Array.from({length:24},(_,i)=>item('p'+i,10+i,i%2 ? casos : grafico));
  const antes=structuredClone(dados);
  const distribuicao=cotas.map(c=>({...c,quantidade:4}));
  const ordens=new Set();
  for (let i=0;i<16;i++) {
    const config={quantidade:8,segundos:128+i,distribuicao,semente:'s'+i};
    const r=montar(dados,config);
    assert.deepEqual(montar([...dados].reverse(),config),r);
    assert.equal(r.itens.length,8);
    assert.equal(new Set(r.itens.map(x=>x.id)).size,8);
    assert.equal(r.itens.filter(x=>Number(x.id.slice(1))%2===0).length,4);
    assert.equal(r.segundosEstimados,r.itens.reduce((s,x)=>s+x.segundos,0));
    assert.ok(r.segundosEstimados<=config.segundos);
    ordens.add(r.itens.map(x=>x.id).join());
  }
  assert.ok(ordens.size>1);
  assert.deepEqual(dados,antes);
});

test('cobre o catálogo além da primeira página sem duplicar variantes',()=>{
  const dados=Array.from({length:101},(_,i)=>item('q'+String(i).padStart(3,'0')));
  dados.push({...dados[0],ocorrencia:'rosa-1'});
  const r=montar(dados,{quantidade:101,segundos:6060});
  assert.equal(new Set(r.itens.map(i=>i.id)).size,101);
  assert.ok(r.itens.some(x=>x.id==='q100'));
  assert.throws(()=>montar([...dados, item('outro',60,grafico,{ocorrencia:dados[0].ocorrencia})]),TypeError);
  assert.throws(()=>montar([],{filtros:{campoDesconhecido:[1]}}),TypeError);
});

test('falta de curadoria, liberação, duração ou chave oficial bloqueia a objetiva',()=>{
  for(const alteracao of [
    {segundos:undefined},{segundos:0},{segundos:1.4},{publicado:false},{permissao:'privada'},
    {classificacao:'sugerida'},{correcao:'pendente'},{resolucao:'pendente'},{tipo:'desconhecida'}
  ]) {
    for(const modo of ['treino','avaliacao'])
      assert.equal(montar([{...a,...alteracao}],{modo}).motivo,'acervo_insuficiente');
  }
  assert.throws(()=>montar([{...a,gabarito:null}]),TypeError);
});

test('discursiva e redação só para oficina em treino com gênero, edição e rubrica corretos',()=>{
  const opcoes={modo:'treino',filtros:{prova:['fuvest'],tipo:['discursiva'],anoAplicacao:[2026],edicao:[2027]}};
  const r=montar([a,discursiva],opcoes);
  assert.equal(r.itens[0].versaoRubrica,'discursiva-1');
  assert.equal(r.itens[0].numero,'2a');
  assert.equal(montar([discursiva],{...opcoes,filtros:{anoAplicacao:[2027]}}).motivo,'acervo_insuficiente');
  assert.equal(montar([discursiva]).motivo,'acervo_insuficiente');
  const redacao={...discursiva,tipo:'redação',genero:'dissertativo-argumentativo',versaoRubrica:'argumentativa-1'};
  assert.equal(montar([redacao],{modo:'treino'}).itens[0].versaoRubrica,'argumentativa-1');
  for (const invalida of [{...redacao,genero:'carta'},{...discursiva,versaoRubrica:'discursiva-2'}])
    assert.equal(montar([invalida],{modo:'treino'}).motivo,'acervo_insuficiente');
  const tentativa={...r.itens[0],tentativaId:'t1',versaoRubrica:'antiga'};
  assert.equal(permissoesDoItem(r,discursiva,{registros:[discursiva],encerrado:true,tentativa}).corrigir,false);
});

test('avaliação não autoriza dica nem devolutiva precoce; treino espera tentativa identificada',()=>{
  for (const modo of ['treino','avaliacao']) {
    const r=montar([a],{modo});
    const treino=modo==='treino';
    const ref=r.itens[0];
    const checar=(tentativa,encerrado=false,registros=[a])=>permissoesDoItem(r,ref,{registros,encerrado,tentativa});
    const t={...ref,tentativaId:'t1'};
    assert.equal(r.permiteDicas,treino);
    assert.equal(r.liberarCorrecao,treino?'apos_tentativa':'ao_encerrar');
    assert.deepEqual(checar(null),{exibir:true,dica:treino,corrigir:false});
    assert.deepEqual(checar(t),{exibir:true,dica:false,corrigir:treino});
    assert.equal(checar(null,true).corrigir,false);
    assert.equal(checar(t,true).corrigir,true);
    assert.equal(checar(t,true,[{...a,publicado:false},a]).corrigir,true);
    assert.equal(checar({...t,versao:'v0'},true).corrigir,false);
    assert.equal(checar({...t,ocorrencia:rosa.ocorrencia},true).corrigir,false);
    assert.equal(checar({...t,tentativaId:''},true).corrigir,false);
    assert.equal(checar(t,true,[{...a,versao:'v2'}]).exibir,false);
    assert.equal(checar(t,true,[{...a,publicado:false}]).exibir,false);
    assert.equal(permissoesDoItem(r,b,{registros:[a,b],encerrado:false}).exibir,false);
  }
});

test('rejeita parâmetros contraditórios em vez de flexibilizar as regras',()=>{
  for (const opcoes of [
    {modo:'teste'},{quantidade:0},{segundos:-1},{segundos:3.5},{semente:''},{vistosAntes:null},
    {vistosAntes:[{}]},{anuladas:[null]},{filtros:{prova:'ENEM'}},{filtros:{ano:[2025]}},
    {permiteDicas:true},{distribuicao:cotas},{distribuicao:[{habilidade:'',quantidade:1}]},
    {quantidade:2,distribuicao:[cotas[0],{habilidade:'ler GRÁFICOS',quantidade:1}]}
  ]) assert.throws(()=>montar([a],opcoes),TypeError);
});
