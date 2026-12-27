import test from 'node:test';
import assert from 'node:assert/strict';
import {TAXONOMIA_UNICAMP,SHA_VOCABULARIO_UNICAMP,selarPropostaTaxonomiaUnicamp,criarIndiceTaxonomiaUnicamp} from '../motor/unicamp-taxonomia-interna.mjs';
import {consultaUnicamp} from '../servidor/unicamp-documental.mjs';
import {consultaMulticadernosUnicamp} from '../servidor/unicamp-multicadernos.mjs';
import {criarConteudo} from '../motor/conteudo.mjs';

// Todas as atribuições desta fixture são fictícias: ingresso 2099, posições
// 2, 7 e 11, hashes de repetição, sem vínculo ao acervo real.
const escopo={prova:'unicamp',edicao:2099,anoAplicacao:2098,dataAplicacao:'2098-10-18',
  modalidade:'vestibular_regular',fase:1,dia:null,recorte:null,caderno:'qy',
  cadernoId:'unicamp-2099-ap20981018-regular-f1-qy',versaoPublicada:'Q e Y',
  taxonomiaId:TAXONOMIA_UNICAMP.id,versaoTaxonomia:1};
const h=s=>s.repeat(64);
const id=n=>escopo.cadernoId+'-'+String(n).padStart(3,'0');
const ref=n=>({ocorrenciaId:id(n),representacaoId:id(n)+':suporte_factual:v1'});
const e=n=>({...ref(n),origemId:'unicamp-ingresso-2099/f1/2098-10-18/regular/qy/q'+n,
  posicao:n,subitemId:null,tipoRepresentacao:'suporte_factual',versaoRepresentacao:1,
  packSha256:h('a'),payloadSha256:h(String(n===11?3:n)),fonteProvaSha256:h('b'),qaSha256:h('c'),
  escopoQa:'factual',estadoRepresentacao:'hold',estadoOcorrencia:'pendente_reconciliacao_apoio_historico',
  publicado:false,treinoAtivo:false,pontuavel:false,qaHumana:false,folhaDefinitiva:false,direitosPublicacaoConfirmados:false});
function fixture(){
  const evidencias=[2,7,11].map(e),vinculos=evidencias.map((v,i)=>{
    const {disciplinaId,assuntoId,habilidadeId}=TAXONOMIA_UNICAMP.trilhas[i];
    return {...v,disciplinaId,assuntoId,habilidadeId,estado:'proposta_editorial'};
  });
  const manifesto={schema:'prepara.unicamp.taxonomia-interna.proposta/1',modo:'sintetico',
    snapshotSha256:h('d'),vocabularioSha256:SHA_VOCABULARIO_UNICAMP,escopo:{...escopo},vinculos};
  return {manifesto,sha256ManifestoEsperado:selarPropostaTaxonomiaUnicamp(manifesto),evidenciaAtual:{
    modo:'sintetico',snapshotSha256:h('d'),vocabularioSha256:SHA_VOCABULARIO_UNICAMP,
    escopo:{...escopo},evidencias}};
}
const pos=rs=>rs.map(r=>r.posicao);
const indice=()=>criarIndiceTaxonomiaUnicamp(fixture());
test('vocabulário fechado v1 e projeção sintética explicitamente não oficial',()=>{
  assert.equal(TAXONOMIA_UNICAMP.id,'unicamp.interna.matematica');
  assert.equal(TAXONOMIA_UNICAMP.versao,1);assert.match(SHA_VOCABULARIO_UNICAMP,/^[a-f0-9]{64}$/);
  assert.ok(Object.isFrozen(TAXONOMIA_UNICAMP.trilhas[0]));
  const rs=indice().buscar(escopo);assert.deepEqual(pos(rs),[2,7,11]);
  assert.equal(new Set(rs.map(r=>r.assuntoId)).size,3);
  assert.equal(new Set(rs.map(r=>r.habilidadeId)).size,3);
  for(const r of rs){
    assert.equal(r.ocorrenciaId,ref(r.posicao).ocorrenciaId);
    assert.equal(r.representacaoId,ref(r.posicao).representacaoId);
    assert.equal(r.modo,'sintetico');assert.equal(r.estado,'proposta_editorial');
    for(const k of ['oficial','publicacao','treino','pontuavel'])assert.equal(r[k],false);
    for(const k of ['competencia','matriz','versaoMatriz','classificacao','correcao','resolucao',
      'enunciado','gabarito','resposta','origemId','qaSha256','packSha256','payloadSha256',
      'fonteProvaSha256','snapshotSha256'])assert.equal(Object.hasOwn(r,k),false);
  }
});
test('selo e snapshot atuais obrigatórios, sem reutilizar revisão ou evidência de outro item',()=>{
  const rejeitar=mutar=>{const f=fixture();mutar(f);assert.throws(()=>criarIndiceTaxonomiaUnicamp(f),TypeError);};
  rejeitar(f=>f.sha256ManifestoEsperado=h('f'));
  rejeitar(f=>f.manifesto.vinculos.reverse());
  rejeitar(f=>f.evidenciaAtual.snapshotSha256=h('e'));
  rejeitar(f=>f.evidenciaAtual.vocabularioSha256=h('e'));
  rejeitar(f=>{f.manifesto.vocabularioSha256=h('e');});
  rejeitar(f=>f.evidenciaAtual.evidencias.pop());
  rejeitar(f=>f.evidenciaAtual.evidencias.push(e(4)));
  rejeitar(f=>f.evidenciaAtual.evidencias.push(e(2)));
  rejeitar(f=>f.evidenciaAtual.evidencias[0].qaSha256=h('4'));
  rejeitar(f=>f.evidenciaAtual.evidencias[0].fonteProvaSha256=h('5'));
  rejeitar(f=>f.evidenciaAtual.evidencias[0].packSha256=h('6'));
  rejeitar(f=>f.evidenciaAtual.evidencias[0].payloadSha256=h('8'));
  rejeitar(f=>f.evidenciaAtual.evidencias[0].escopoQa='integral');
  rejeitar(f=>f.evidenciaAtual.evidencias[0].estadoRepresentacao='reserva');
  rejeitar(f=>f.evidenciaAtual.evidencias[0].treinoAtivo=true);
  rejeitar(f=>f.evidenciaAtual.evidencias[0].origemId=e(7).origemId);
});
test('invalidade do manifesto não passa por novo selo ou forma de matriz/alias',()=>{
  const rejeitar=mutar=>{const f=fixture();mutar(f.manifesto);assert.throws(()=>selarPropostaTaxonomiaUnicamp(f.manifesto),TypeError);};
  rejeitar(m=>m.vinculos.push({...m.vinculos[0]}));
  rejeitar(m=>m.vinculos[0].habilidadeId='mat.geometria-medidas');
  rejeitar(m=>m.vinculos[0].habilidadeId='inep-mat-h04');
  rejeitar(m=>m.vinculos[0].habilidadeId=m.vinculos[1].habilidadeId);
  rejeitar(m=>m.vinculos[0].disciplinaId='unicamp.interna.disciplina.fisica');
  rejeitar(m=>m.vinculos[0].estado='retida');
  rejeitar(m=>m.vinculos[0].pontuavel=true);
  rejeitar(m=>m.vinculos[0].direitosPublicacaoConfirmados=true);
  rejeitar(m=>m.vinculos[0].competencia='falsa');
  rejeitar(m=>m.vinculos[0].subitemId='a');
  rejeitar(m=>m.vinculos[0].ocorrenciaId='uc-2027-f1-qy-pos-15');
  rejeitar(m=>m.vinculos[0].origemId='outro');
  rejeitar(m=>m.escopo.versaoTaxonomia=2);
  rejeitar(m=>m.escopo.caderno='qx');
  rejeitar(m=>m.escopo.fase=2);
  rejeitar(m=>m.modo='privado');
});
test('filtro AND entre campos e OR dentro, sem cruzamento de registros',()=>{
  const i=indice(),[a,b,c]=i.buscar(escopo);
  assert.deepEqual(pos(i.buscar(escopo,{disciplinaId:[a.disciplinaId]})),[2,7,11]);
  assert.deepEqual(pos(i.buscar(escopo,{assuntoId:[c.assuntoId,a.assuntoId]})),[2,11]);
  assert.deepEqual(pos(i.buscar(escopo,{assuntoId:[a.assuntoId,c.assuntoId],
    habilidadeId:[b.habilidadeId,c.habilidadeId]})),[11]);
  assert.deepEqual(i.buscar(escopo,{assuntoId:[a.assuntoId],habilidadeId:[b.habilidadeId]}),[]);
  for(const habilidadeId of ['h1','h30','mat.funcao-quadratica.v1','enem.h1',
    'provao.mat.habilidade','unicamp.interna.habilidade.inexistente'])assert.deepEqual(i.buscar(escopo,{habilidadeId:[habilidadeId]}),[]);
});
test('escopo exato nega outras provas, fases, dias, aplicações e aliases',()=>{
  const i=indice();
  const distintos={prova:'enem',edicao:2098,anoAplicacao:2097,dataAplicacao:'2098-11-30',
    modalidade:'reaplicacao',fase:2,dia:2,recorte:'cet',caderno:'qx',cadernoId:'outro',
    versaoPublicada:'Q e X',taxonomiaId:'unicamp.interna.outro',versaoTaxonomia:2};
  // Para uma data/ano consistentes, ambos devem mudar ao mesmo tempo.
  delete distintos.anoAplicacao;
  for(const [k,v] of Object.entries(distintos)){
    assert.deepEqual(i.buscar({...escopo,[k]:v}),[]);
    assert.equal(i.localizar({...escopo,[k]:v},ref(2)),null);
  }
  assert.deepEqual(i.buscar({...escopo,anoAplicacao:2097,dataAplicacao:'2097-10-18'}),[]);
  for(const prova of ['provao','fuvest','unesp']){
    assert.deepEqual(i.buscar({...escopo,prova}),[]);
    assert.equal(i.localizar({...escopo,prova},ref(2)),null);
  }
  for(const caderno of ['q','y','q-y'])assert.deepEqual(i.buscar({...escopo,caderno}),[]);
});
test('localização usa ocorrência e representação, sem classificação de outras 69 posições',()=>{
  const i=indice();
  for(let n=1;n<=72;n++)assert.equal(i.localizar(escopo,ref(n))?.posicao??null,[2,7,11].includes(n)?n:null);
  assert.equal(i.localizar(escopo,{...ref(2),representacaoId:ref(7).representacaoId}),null);
  assert.equal(i.localizar(escopo,{...ref(2),representacaoId:id(2)+':suporte_factual:v2'}),null);
  assert.equal(i.localizar(escopo,{ocorrenciaId:'uc-2099-f1-qy-pos-2',representacaoId:ref(2).representacaoId}),null);
  assert.throws(()=>i.localizar(escopo,{posicao:2}),TypeError);
  assert.throws(()=>i.localizar(escopo,{...ref(2),treino:true}),TypeError);
});
test('forma inválida não vira consulta ampla, nem aceita getters/acessores',()=>{
  const i=indice();const {edicao,...incompleto}=escopo;
  for(const x of [undefined,null,incompleto,{...escopo,edicao:'2099'},{...escopo,liberado:true},
    {...escopo,versaoTaxonomia:'1'},{...escopo,anoAplicacao:2097},Object.create(escopo)])assert.throws(()=>i.buscar(x),TypeError);
  for(const k of ['competencia','matriz','versaoMatriz','disciplina','assunto','habilidade','classificacao','publicacao'])
    assert.throws(()=>i.buscar(escopo,{[k]:['abc']}),TypeError);
  let invocado=0;
  assert.throws(()=>i.buscar({...escopo,get fase(){invocado++;return 1;}}),TypeError);
  assert.throws(()=>i.buscar(escopo,{get assuntoId(){invocado++;return ['abc'];}}),TypeError);
  const arrayGetter=['abc'];Object.defineProperty(arrayGetter,0,{get(){invocado++;return 'abc';},enumerable:true});
  assert.throws(()=>i.buscar(escopo,{assuntoId:arrayGetter}),TypeError);assert.equal(invocado,0);
  for(const v of [[],['abc','abc'],[null],[''],new Array(1),[4],'abc'])assert.throws(()=>i.buscar(escopo,{assuntoId:v}),TypeError);
  for(const f of [null,[],Object.create({assuntoId:['abc']})])assert.throws(()=>i.buscar(escopo,f),TypeError);
});

test('regressão QA: Proxy de escopo não muda prova durante leitura/espalhamento',()=>{
  const f=fixture();let leituras=0,reflexoes=0;
  f.manifesto.escopo=new Proxy(f.manifesto.escopo,{
    get(t,k,r){if(k==='prova')return ++leituras>=5 && leituras<=7?'enem':'unicamp';return Reflect.get(t,k,r);},
    ownKeys(t){reflexoes++;return Reflect.ownKeys(t);},
    getOwnPropertyDescriptor(t,k){reflexoes++;return Reflect.getOwnPropertyDescriptor(t,k);}
  });
  assert.throws(()=>criarIndiceTaxonomiaUnicamp(f),TypeError);
  assert.throws(()=>selarPropostaTaxonomiaUnicamp(f.manifesto),TypeError);
  assert.equal(leituras,0);assert.equal(reflexoes,0);
});
test('Proxy em qualquer nível de argumentos/arrays/filtros é recusado antes dos traps',()=>{
  let traps=0;
  const prox=v=>new Proxy(v,{
    get(t,k,r){traps++;return Reflect.get(t,k,r);},
    ownKeys(t){traps++;return Reflect.ownKeys(t);},
    getPrototypeOf(t){traps++;return Reflect.getPrototypeOf(t);},
    getOwnPropertyDescriptor(t,k){traps++;return Reflect.getOwnPropertyDescriptor(t,k);}
  });
  const rejeitar=mutar=>{const f=fixture();mutar(f);assert.throws(()=>criarIndiceTaxonomiaUnicamp(f),TypeError);};
  assert.throws(()=>criarIndiceTaxonomiaUnicamp(prox(fixture())),TypeError);
  rejeitar(f=>f.manifesto=prox(f.manifesto));
  rejeitar(f=>f.manifesto.vinculos=prox(f.manifesto.vinculos));
  rejeitar(f=>f.manifesto.vinculos[0]=prox(f.manifesto.vinculos[0]));
  rejeitar(f=>f.evidenciaAtual=prox(f.evidenciaAtual));
  rejeitar(f=>f.evidenciaAtual.escopo=prox(f.evidenciaAtual.escopo));
  rejeitar(f=>f.evidenciaAtual.evidencias=prox(f.evidenciaAtual.evidencias));
  rejeitar(f=>f.evidenciaAtual.evidencias[0]=prox(f.evidenciaAtual.evidencias[0]));
  const i=indice();const a=i.buscar(escopo)[0];
  assert.throws(()=>i.buscar(prox(escopo)),TypeError);
  assert.throws(()=>i.buscar(escopo,prox({assuntoId:[a.assuntoId]})),TypeError);
  assert.throws(()=>i.buscar(escopo,{assuntoId:prox([a.assuntoId])}),TypeError);
  assert.throws(()=>i.localizar(prox(escopo),ref(2)),TypeError);
  assert.throws(()=>i.localizar(escopo,prox(ref(2))),TypeError);
  const {proxy,revoke}=Proxy.revocable([],{});revoke();
  assert.throws(()=>i.buscar(escopo,{assuntoId:proxy}),TypeError);
  assert.equal(traps,0);
  const f=fixture();f.manifesto.vinculos[0].ciclo=f.manifesto;
  assert.throws(()=>criarIndiceTaxonomiaUnicamp(f),TypeError);
});
test('imutabilidade por cópia dos resultados e das entradas depois de construir',()=>{
  const f=fixture(),i=criarIndiceTaxonomiaUnicamp(f);
  f.manifesto.vinculos[0].assuntoId='falso';f.manifesto.escopo.edicao=1;
  const r=i.buscar(escopo)[0];r.assuntoId='falso';r.treino=true;r.estado='revisada';
  const outro=i.localizar(escopo,ref(2));
  assert.notEqual(outro.assuntoId,'falso');assert.equal(outro.treino,false);assert.equal(outro.estado,'proposta_editorial');
  outro.pontuavel=true;assert.equal(i.buscar(escopo)[0].pontuavel,false);
});
test('consulta documental real conserva 72 e multicaderno conserva 200 sem classificação',()=>{
  const doc=consultaUnicamp();assert.equal(doc.registros.length,72);
  assert.ok(doc.registros.every(r=>r.trilhas.length===0 && r.classificacao==='sem_classificacao'));
  assert.equal(doc.fonte.criarCatalogo(doc.registros).buscar({filtros:{disciplina:['Matemática']}}).total,0);
  assert.equal(doc.fonte.autorizarTentativa(ref(2)),null);
  const multi=consultaMulticadernosUnicamp();assert.equal(multi.registros.length,200);
  assert.ok(multi.registros.every(r=>r.trilhas.length===0 && r.classificacao==='sem_classificacao'));
  assert.equal(multi.fonte.criarCatalogo(multi.registros).buscar({filtros:{disciplina:['Matemática']}}).total,0);
  assert.equal(multi.fonte.autorizarTentativa(ref(2)),null);
});
test('registro interno não constitui competência do motor nem autoriza avaliação ou treino',()=>{
  const i=indice();assert.equal(i.autorizarTentativa,undefined);assert.equal(i.avaliar,undefined);
  assert.throws(()=>criarConteudo({competencias:i.buscar(escopo),pacotes:[],liberacoes:[]}),TypeError);
  const motor=criarConteudo({competencias:[],pacotes:[],liberacoes:[]});
  assert.deepEqual(motor.consultar({semana:'teste',escopo:{
    prova:'unicamp',edicao:2099,matriz:'sintetica',versaoMatriz:1,competencia:'sintetica'
  }},'2026-12-27'),{estado:'sem_conteudo',aula:null});
});
