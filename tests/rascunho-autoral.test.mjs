import test from 'node:test';
import assert from 'node:assert/strict';
import {inspecionarLoteRascunhosAutorais} from '../motor/rascunho-autoral.mjs';
import {criarExerciciosAutorais,selarExercicioAutoral} from '../motor/exercicio-autoral.mjs';
import {validarLiberacao} from '../motor/conteudo.mjs';

const gates = () => ({direitos_confirmados:false,custodia_binaria_oficial:false,
  literalidade_oficial:false,qa_humana:false,integracao:false,pontuacao:false,
  publicacao:false,treino_ativo:false});
const draft = (id='autoral-sintetico-1',hash='a') => ({
  id,versao:1,referenciaPedagogica:{idCatalogo:'referencia-ficticia-1',posicao:1,pagina:2},
  sha256LeituraPrivada:hash.repeat(64),qaBancada:'pendente',
  figuraAutoral:false,gates:gates()
});
const batch = (...rs) => ({versaoEsquema:1,loteId:'rascunhos-sinteticos',rascunhos:rs});
const inspecionar = (...rs) => inspecionarLoteRascunhosAutorais(batch(...rs));
const exigeErro = fn => assert.throws(fn,/Descritor de rascunho autoral inválido/);

test('metadados de bancada entram somente em quarentena, separados do localizador',()=>{
  const a=draft(),b={...draft('autoral-sintetico-2','b'),referenciaPedagogica:null,
    qaBancada:'bancada_propostas_na_leitura',figuraAutoral:true};
  const entrada=batch(a,b), antes=structuredClone(entrada);
  const r=inspecionarLoteRascunhosAutorais(entrada);
  assert.equal(r.estado,'quarentena_editorial');
  assert.equal(r.tipo,'descritor-rascunho-autoral-v1');
  assert.equal(r.quantidade,2);
  assert.equal(r.referenciasPedagogicas,1);
  assert.equal(r.figurasDeclaradas,1);
  assert.equal(r.qaBancada.pendente,1);
  assert.equal(r.qaBancada.bancada_propostas_na_leitura,1);
  assert.deepEqual([r.liberados,r.pontuaveis,r.publicados],[0,0,0]);
  assert.match(r.sha256Descritor,/^[0-9a-f]{64}$/);
  assert.deepEqual(entrada,antes);
  assert.ok(Object.isFrozen(r) && Object.isFrozen(r.qaBancada));
  assert.doesNotMatch(JSON.stringify(r),/idCatalogo|referencia-ficticia|autoral-sintetico|sha256LeituraPrivada|enunciado|correta|gabarito|devolutiva|opcoes|recibo|nota/);
});

test('selos de metadados são determinísticos, sem depender da ordem do lote',()=>{
  const a=draft(),b=draft('autoral-sintetico-2','b');
  const invertido=Object.fromEntries(Object.entries(a).reverse());
  assert.equal(inspecionar(a,b).sha256Descritor,inspecionar(b,invertido).sha256Descritor);
  assert.notEqual(inspecionar(a).sha256Descritor,inspecionar({...a,versao:2}).sha256Descritor);
  assert.notEqual(inspecionar(a).sha256Descritor,inspecionar({...a,sha256LeituraPrivada:'c'.repeat(64)}).sha256Descritor);
  assert.notEqual(inspecionar(a).sha256Descritor,inspecionar({...a,qaBancada:'bancada_propostas_separadas'}).sha256Descritor);
  assert.notEqual(inspecionar(a).sha256Descritor,inspecionar({...a,figuraAutoral:true}).sha256Descritor);
  assert.notEqual(inspecionar(a).sha256Descritor,inspecionar({...a,referenciaPedagogica:{...a.referenciaPedagogica,pagina:3}}).sha256Descritor);
});

test('mesmo localizador pode orientar dois exercícios distintos, sem unir identidades',()=>{
  const a=draft(),b=draft('autoral-sintetico-2','b');
  assert.equal(inspecionar(a,b).quantidade,2);
  exigeErro(()=>inspecionar(a,{...b,id:a.id}));
  exigeErro(()=>inspecionar(a,{...b,id:a.id,versao:2}));
  exigeErro(()=>inspecionar(a,{...b,sha256LeituraPrivada:a.sha256LeituraPrivada}));
});

test('IDs de questão/referência não são IDs autorais e localizador não cria alias',()=>{
  const a=draft();
  for(const id of ['referencia-ficticia-1','AUTORAL-x','autoral-','autoral-x/a'])
    exigeErro(()=>inspecionar({...a,id}));
  exigeErro(()=>inspecionar({...a,referenciaPedagogica:{...a.referenciaPedagogica,idCatalogo:a.id}}));
  exigeErro(()=>inspecionar({...a,referenciaPedagogica:{...a.referenciaPedagogica,ocorrencia:'ficticia'}}));
});

test('gates de direitos/QA/treino precisam existir e ser estritamente false',()=>{
  const a=draft();
  for(const k of Object.keys(a.gates)) {
    for(const valor of [true,null,0,'false'])
      exigeErro(()=>inspecionar({...a,gates:{...a.gates,[k]:valor}}));
    const copia={...a.gates}; delete copia[k];
    exigeErro(()=>inspecionar({...a,gates:copia}));
  }
  exigeErro(()=>inspecionar({...a,gates:{...a.gates,release:false}}));
  exigeErro(()=>inspecionar({...a,gates:null}));
});

test('QA de bancada é rótulo interno e não vira QA humana',()=>{
  const a=draft();
  for(const qaBancada of ['pendente','bancada_sem_alteracao','bancada_propostas_na_leitura','bancada_propostas_separadas'])
    assert.equal(inspecionar({...a,qaBancada}).liberados,0);
  for(const qaBancada of ['aprovado','revisao_humana','oficial',null])
    exigeErro(()=>inspecionar({...a,qaBancada}));
});

test('rejeita campos de conteúdo, escopo inferido, licenças e atalhos de liberação',()=>{
  const a=draft();
  for(const campo of ['enunciado','opcoes','correta','gabarito','resolucao','svg','escopo','fonte','liberacoes','correcao','publicado','recibo','itensDaSessao'])
    exigeErro(()=>inspecionar({...a,[campo]:'ficticio'}));
  exigeErro(()=>inspecionarLoteRascunhosAutorais({...batch(a),liberacoes:[]}));
});

test('rejeita versões, hash, localizador e figura malformados',()=>{
  const a=draft();
  for(const versao of [0,-1,1.5,'1',null,Number.MAX_SAFE_INTEGER+1])
    exigeErro(()=>inspecionar({...a,versao}));
  for(const sha256LeituraPrivada of ['a'.repeat(63),'A'.repeat(64),'x'.repeat(64),null])
    exigeErro(()=>inspecionar({...a,sha256LeituraPrivada}));
  for(const referenciaPedagogica of [undefined,{},'referencia-ficticia', {...a.referenciaPedagogica,posicao:0},{...a.referenciaPedagogica,pagina:'2'}])
    exigeErro(()=>inspecionar({...a,referenciaPedagogica}));
  exigeErro(()=>inspecionar({...a,figuraAutoral:'false'}));
});

test('lote vazio, excessivo, esparso ou de esquema errado não é aceito',()=>{
  const a=draft();
  exigeErro(()=>inspecionar());
  exigeErro(()=>inspecionarLoteRascunhosAutorais({...batch(a),versaoEsquema:2}));
  exigeErro(()=>inspecionarLoteRascunhosAutorais({...batch(a),loteId:'questao-ficticia'}));
  exigeErro(()=>inspecionarLoteRascunhosAutorais({...batch(a),rascunhos:[,a]}));
  exigeErro(()=>inspecionarLoteRascunhosAutorais({...batch(a),rascunhos:Array(501).fill(a)}));
  const extra=[a]; extra.extra=true;
  exigeErro(()=>inspecionarLoteRascunhosAutorais({...batch(a),rascunhos:extra}));
});

test('descritores precisam ser dados JSON simples, sem getters ou campos encobertos',()=>{
  const a=draft();
  exigeErro(()=>inspecionar(Object.create(a)));
  const extra={...a}; Object.defineProperty(extra,'oculto',{value:'ficticio'});
  exigeErro(()=>inspecionar(extra));
  const getter={...a};
  Object.defineProperty(getter,'qaBancada',{enumerable:true,get(){throw new Error('getter não deve executar')}});
  exigeErro(()=>inspecionar(getter));
  const arr=[a]; Object.defineProperty(arr,'0',{enumerable:true,get(){throw new Error('getter não deve executar')}});
  exigeErro(()=>inspecionarLoteRascunhosAutorais({...batch(a),rascunhos:arr}));
});

test('descritor não encaixa no exercício, na liberação nem no catálogo de prática existente',()=>{
  const a=draft(),r=inspecionar(a);
  assert.throws(()=>selarExercicioAutoral(a),/Curadoria autoral inválida/);
  assert.throws(()=>selarExercicioAutoral(r),/Curadoria autoral inválida/);
  assert.throws(()=>criarExerciciosAutorais({competencias:[],exercicios:[a]}),/Curadoria autoral inválida/);
  assert.throws(()=>validarLiberacao(r),/Artefato editorial inválido/);
});

test('selo do descritor e selo do exercício são domínios distintos; nada é liberado',()=>{
  const a=draft(),r=inspecionar(a);
  const escopo={prova:'teste',edicao:2026,matriz:'matriz-ficticia',versaoMatriz:1,competencia:'teste'};
  const e={id:a.id,versao:a.versao,escopo,papel:'pratica',
    fonte:{tipo:'autoral',licenca:'licenca-propria',credito:'Fixture própria sintética'},
    enunciado:'Quanto é um mais um?',
    opcoes:[{id:'x',texto:'Dois',devolutiva:'Adição simples.'},{id:'y',texto:'Três',devolutiva:'Revise a adição.'}],
    correta:'x'};
  assert.notEqual(selarExercicioAutoral(e),r.sha256Descritor);
  const biblioteca=criarExerciciosAutorais({competencias:[escopo],exercicios:[e]});
  const ref={id:e.id,versao:e.versao,escopo};
  const contexto={ambiente:'treino',avaliacaoEmAndamento:false,hoje:'2026-12-25'};
  assert.deepEqual(biblioteca.consultar(ref,contexto),{estado:'sem_exercicio',exercicio:null});
  assert.deepEqual(biblioteca.devolverAposTentativaConfirmada(ref,
    {tentativaId:'recibo-ficticio',id:e.id,versao:e.versao,opcao:'x',chute:false},contexto),
    {estado:'sem_exercicio',devolutiva:null});
});
