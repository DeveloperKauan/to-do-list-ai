import test from 'node:test';
import assert from 'node:assert/strict';
import {inspecionarApoioAutoralRascunho} from '../motor/apoio-autoral-rascunho.mjs';
import {selarArtefatoEditorial,validarLiberacao} from '../motor/conteudo.mjs';
import {selarExercicioAutoral,criarExerciciosAutorais} from '../motor/exercicio-autoral.mjs';

const gateNames=['direitos_confirmados','custodia_binaria_oficial','literalidade_oficial',
  'qa_humana','integracao','pontuacao','publicacao','treino_ativo'];
const gates=()=>Object.fromEntries(gateNames.map(k=>[k,false]));
const base=()=>({id:'autoral-apoio-fixture',versao:1,
  escopo:{prova:'teste',edicao:2026,matriz:'matriz-fixture',versaoMatriz:1,competencia:'contagem'},
  papel:'pratica',fonte:{tipo:'autoral',licenca:'licenca-propria',credito:'Fixture própria sintética'},
  enunciado:'Uma caixa tem 8 fichas e outra tem 9. Quantas há ao juntar?',
  opcoes:[{id:'a',texto:'16 fichas',devolutiva:'Confira a soma.'},
    {id:'b',texto:'17 fichas',devolutiva:'A soma está correta.'}],correta:'b'});
const midia=(id,etapa,dig,alt)=>({id,etapa,sha256:dig.repeat(64),
  uri:'prepara-asset:sha256:'+dig.repeat(64),mime:'image/png',bytes:1234,alt,
  credito:'Fixture visual própria declarada',licencaDeclarada:'propria_pendente_verificacao'});
const apoio=()=>({tipo:'apoio-autoral-rascunho-v1',identidade:{id:base().id,versao:base().versao},
  seloExercicio:null,primeiroPasso:{texto:'Identifique os dois grupos.'},
  dicas:[{ordem:1,texto:'Escolha uma operação que reúne quantidades.'},
    {ordem:2,texto:'Use os números dados nessa operação.'}],
  resolucao:{passos:['Para reunir, some as quantidades.','A soma de 8 e 9 é 17.']},
  midias:[midia('fig-fixture-1','enunciado','a','Duas caixas com fichas.'),
    midia('fig-fixture-2','dica_2','b','Duas caixas ligadas por adição.'),
    midia('fig-fixture-3','resolucao','c','Caixas reunidas, total de 17 fichas.')],gates:gates()});
const inspecionar=(x,b)=>inspecionarApoioAutoralRascunho(x,b);
const invalido=fn=>assert.throws(fn,/Envelope de apoio autoral inválido/);

test('apenas resumo de quarentena, sem conteúdo, identificação, mídia ou chave',()=>{
  const e=apoio(),antes=structuredClone(e),r=inspecionar(e);
  assert.deepEqual(e,antes);
  assert.equal(r.estado,'quarentena_editorial');
  assert.equal(r.tipo,e.tipo);
  assert.equal(r.vinculoExercicio,'sem_selo_de_exercicio');
  assert.match(r.sha256Rascunho,/^[0-9a-f]{64}$/);
  assert.equal(r.quantidadeDicas,2);
  assert.equal(r.quantidadePassosResolucao,2);
  assert.equal(r.midiasDeclaradas,3);
  assert.deepEqual(r.midiasPorEtapa,{enunciado:1,primeiro_passo:0,dica_1:0,dica_2:1,resolucao:1});
  assert.deepEqual([r.liberados,r.pontuaveis,r.publicados],[0,0,0]);
  assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.midiasPorEtapa));
  const j=JSON.stringify(r);
  for(const segredo of [e.identidade.id,e.primeiroPasso.texto,...e.dicas.map(d=>d.texto),
    ...e.resolucao.passos,...e.midias.flatMap(m=>[m.id,m.uri,m.sha256,m.alt,m.credito])])
    assert.ok(!j.includes(segredo));
  assert.doesNotMatch(j,/"(?:correta|gabarito|devolutiva|recibo|opcoes|identidade|gates|alt|uri)":/);
});

test('mídia opcional e vínculo nulo explícito; nada é materializado',()=>{
  const e=apoio(),r=inspecionar({...e,midias:[]});
  assert.equal(r.midiasDeclaradas,0);
  assert.equal(r.midiasPorEtapa.resolucao,0);
  assert.equal(r.liberados,0);
  invalido(()=>inspecionar({...e,seloExercicio:undefined}));
  invalido(()=>inspecionar(e,base()));
});

test('envelope de origem autoral, identidade e versão estritas',()=>{
  const e=apoio();
  for(const id of ['questao-fixture-1','AUTORAL-fixture','autoral-','autoral-x/y'])
    invalido(()=>inspecionar({...e,identidade:{...e.identidade,id}}));
  for(const versao of [0,1.5,'1',null,Number.MAX_SAFE_INTEGER+1])
    invalido(()=>inspecionar({...e,identidade:{...e.identidade,versao}}));
  invalido(()=>inspecionar({...e,tipo:'questao_oficial'}));
  invalido(()=>inspecionar({...e,identidade:{...e.identidade,ocorrencia:'fixture'}}));
});

test('qualquer gate ausente, diferente de false ou extra é recusado',()=>{
  const e=apoio();
  for(const k of gateNames){
    for(const valor of [true,null,0,'false'])
      invalido(()=>inspecionar({...e,gates:{...e.gates,[k]:valor}}));
    const g={...e.gates};delete g[k];
    invalido(()=>inspecionar({...e,gates:g}));
  }
  invalido(()=>inspecionar({...e,gates:{...e.gates,liberacao:false}}));
  invalido(()=>inspecionar({...e,gates:null}));
});

test('recusa conteúdo/autoridade alheia ao envelope e campos inesperados',()=>{
  const e=apoio();
  for(const k of ['correta','gabarito','opcoes','devolutiva','titular','recibo','liberacao','fonte','escopo','dadosBinarios','svg','publicado'])
    invalido(()=>inspecionar({...e,[k]:'fixture'}));
  invalido(()=>inspecionar({...e,primeiroPasso:{...e.primeiroPasso,correta:'b'}}));
  invalido(()=>inspecionar({...e,dicas:[{...e.dicas[0],resolucao:'fixture'},e.dicas[1]]}));
  invalido(()=>inspecionar({...e,resolucao:{...e.resolucao,gabarito:'b'}}));
});

test('primeiro passo e duas dicas ordenadas, distintas e texto simples',()=>{
  const e=apoio();
  invalido(()=>inspecionar({...e,primeiroPasso:{texto:''}}));
  invalido(()=>inspecionar({...e,primeiroPasso:{texto:'x'.repeat(401)}}));
  invalido(()=>inspecionar({...e,primeiroPasso:{texto:'<b>Fixture</b>'}}));
  invalido(()=>inspecionar({...e,dicas:[e.dicas[1],e.dicas[0]]}));
  invalido(()=>inspecionar({...e,dicas:[e.dicas[0]]}));
  invalido(()=>inspecionar({...e,dicas:[e.dicas[0],{ordem:2,texto:e.dicas[0].texto}]}));
  invalido(()=>inspecionar({...e,primeiroPasso:{texto:e.dicas[1].texto}}));
  invalido(()=>inspecionar({...e,dicas:[{ordem:1,texto:'x'.repeat(801)},e.dicas[1]]}));
});

test('resolução separada em passos, com limites estruturais sem truncar',()=>{
  const e=apoio();
  for(const passos of [[],Array(13).fill('Fixture'),['x'.repeat(1601)],Array(6).fill('x'.repeat(1600)),['<b>Fixture</b>']])
    invalido(()=>inspecionar({...e,resolucao:{passos}}));
  const r=inspecionar({...e,resolucao:{passos:Array(5).fill('x'.repeat(1600))}});
  assert.equal(r.quantidadePassosResolucao,5);
  assert.equal(r.liberados,0);
});

test('URI deve ser identificador opaco exato, nunca link, caminho ou data URI',()=>{
  const e=apoio(),m=e.midias[0];
  for(const uri of ['https://example.invalid/fixture.png','//example.invalid/fixture.png',
    '/assets/fixture.png','../fixture.png','data:image/png;base64,AAAA',
    'prepara-asset:sha256:'+m.sha256+'?x=1','prepara-asset:sha256:'+m.sha256+'#x',
    'prepara-asset:sha256:'+'f'.repeat(64)])
    invalido(()=>inspecionar({...e,midias:[{...m,uri}]}));
});

test('mídia tem etapa, raster, digest, alt e crédito declarados sem licença confirmada',()=>{
  const e=apoio(),m=e.midias[0];
  for(const patch of [{alt:''},{alt:'<img>'},{alt:null},{alt:'x'.repeat(401)},{credito:''},
    {licencaDeclarada:'licenca-propria'},{mime:'image/svg+xml'},{mime:'text/html'},
    {etapa:'todas'},{bytes:0},{bytes:'123'},{sha256:'a'.repeat(63)},{sha256:'A'.repeat(64)}])
    invalido(()=>inspecionar({...e,midias:[{...m,...patch}]}));
  invalido(()=>inspecionar({...e,midias:[{...m,svg:'<svg/>'}]}));
  invalido(()=>inspecionar({...e,midias:Array(33).fill(m)}));
  for(const mime of ['image/png','image/jpeg','image/webp'])
    assert.equal(inspecionar({...e,midias:[{...m,mime}]}).midiasDeclaradas,1);
});

test('não duplicar id ou digest de mídia entre etapas',()=>{
  const e=apoio(),m=e.midias[0];
  invalido(()=>inspecionar({...e,midias:[m,{...m,id:'outra-fixture',etapa:'resolucao'}]}));
  invalido(()=>inspecionar({...e,midias:[m,{...e.midias[1],id:m.id}]}));
});

test('envelope e listas devem ser dados simples, sem getters, buracos ou campos ocultos',()=>{
  const e=apoio();
  invalido(()=>inspecionar(Object.create(e)));
  const oculto={...e};Object.defineProperty(oculto,'oculto',{value:'fixture'});
  invalido(()=>inspecionar(oculto));
  const getter={...e};Object.defineProperty(getter,'primeiroPasso',{enumerable:true,get(){throw new Error('getter executado')}});
  invalido(()=>inspecionar(getter));
  const d=[...e.dicas];Object.defineProperty(d,'0',{enumerable:true,get(){throw new Error('getter executado')}});
  invalido(()=>inspecionar({...e,dicas:d}));
  invalido(()=>inspecionar({...e,midias:[,e.midias[0]]}));
  const extra=[...e.resolucao.passos];extra.extra=true;
  invalido(()=>inspecionar({...e,resolucao:{passos:extra}}));
});

test('vínculo exato usa selo do motor existente e foto estável, nunca autoriza',()=>{
  const e=apoio(),b=base(),ranc={...e,seloExercicio:selarExercicioAutoral(b)};
  const antes=structuredClone(b),r=inspecionar(ranc,b);
  assert.deepEqual(b,antes);
  assert.equal(r.vinculoExercicio,'selo_correspondente_sem_autorizacao');
  assert.equal(r.liberados,0);
  invalido(()=>inspecionar(ranc));
  invalido(()=>inspecionar(ranc,{...b,versao:2}));
  invalido(()=>inspecionar(ranc,{...b,enunciado:b.enunciado+' Outro texto.'}));
  invalido(()=>inspecionar({...ranc,identidade:{...e.identidade,versao:2}},b));
  invalido(()=>inspecionar({...ranc,seloExercicio:'f'.repeat(64)},b));
  const get={...b}; Object.defineProperty(get,'id',{enumerable:true,get(){throw new Error('getter executado')}});
  invalido(()=>inspecionar(ranc,get));
  const escondido={...b}; Object.defineProperty(escondido,'extra',{value:'fixture'});
  invalido(()=>inspecionar(ranc,escondido));
});

test('selo íntegro, distinto do exercício e sensível a conteúdo, etapa, alt e vínculo',()=>{
  const e=apoio(),b=base(),m=e.midias[0],s=inspecionar(e).sha256Rascunho;
  assert.equal(s,selarArtefatoEditorial(e));
  assert.equal(s,inspecionar(Object.fromEntries(Object.entries(e).reverse())).sha256Rascunho);
  assert.notEqual(s,selarExercicioAutoral(b));
  for(const alterado of [{...e,primeiroPasso:{texto:'Separe os dados.'}},
    {...e,dicas:[{ordem:1,texto:'Escolha uma operação.'},e.dicas[1]]},
    {...e,resolucao:{passos:['Somar os dados.','O total é 17.']}},
    {...e,midias:[{...m,alt:'Outra descrição das caixas.'},...e.midias.slice(1)]},
    {...e,midias:[{...m,sha256:'f'.repeat(64),uri:'prepara-asset:sha256:'+'f'.repeat(64)},...e.midias.slice(1)]},
    {...e,midias:[{...m,etapa:'dica_1'},...e.midias.slice(1)]}])
    assert.notEqual(s,inspecionar(alterado).sha256Rascunho);
  assert.notEqual(s,inspecionar({...e,seloExercicio:selarExercicioAutoral(b)},b).sha256Rascunho);
});

test('estrutura não certifica didática: texto óbvio da fixture não recebe saída nem aprovação',()=>{
  // O modelo não tenta adivinhar semântica nem aprovar pistas. Mesmo uma
  // fixture estruturalmente válida com resposta precoce continua em quarentena.
  const e=apoio(),mod={...e,primeiroPasso:{texto:'O total da fixture é 17.'},
    midias:e.midias.map(m=>m.etapa==='resolucao'?{...m,etapa:'primeiro_passo'}:m)};
  const r=inspecionar(mod);
  assert.equal(r.estado,'quarentena_editorial');
  assert.equal(r.liberados,0);
  assert.ok(!JSON.stringify(r).includes(mod.primeiroPasso.texto));
  assert.ok(!JSON.stringify(r).includes(mod.midias[2].alt));
  assert.notEqual(r.sha256Rascunho,inspecionar(e).sha256Rascunho);
});

test('envelope/resumo não entram em exercício ou liberação; motor vigente permanece fechado',()=>{
  const e=apoio(),b=base(),r=inspecionar(e),
    ctx={ambiente:'treino',avaliacaoEmAndamento:false,hoje:'2026-12-25'};
  for(const x of [e,r,{...b,apoio:e}])
    assert.throws(()=>selarExercicioAutoral(x),/Curadoria autoral inválida/);
  assert.throws(()=>validarLiberacao(r),/Artefato editorial inválido/);
  assert.throws(()=>criarExerciciosAutorais({competencias:[],exercicios:[e]}),/Curadoria autoral inválida/);
  const lib=criarExerciciosAutorais({competencias:[b.escopo],exercicios:[b]});
  const ref={id:b.id,versao:b.versao,escopo:b.escopo};
  assert.deepEqual(lib.consultar(ref,ctx),{estado:'sem_exercicio',exercicio:null});
  assert.deepEqual(lib.devolverAposTentativaConfirmada(ref,{tentativaId:'fixture',id:b.id,versao:b.versao,opcao:'b',chute:false},ctx),
    {estado:'sem_exercicio',devolutiva:null});
});
