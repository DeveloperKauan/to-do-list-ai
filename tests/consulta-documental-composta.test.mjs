import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomBytes,randomUUID} from 'node:crypto';
import {criarApi} from '../servidor/api.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {consultaMulticadernosUnicamp} from '../servidor/unicamp-multicadernos.mjs';
import {consultaDocumentalComposta,comporReferenciasDocumentais} from '../servidor/consulta-documental-composta.mjs';

const docs=consultaDocumentalComposta();
const refs=b=>b.itens.flatMap(g=>g.ocorrencias);
const referencia=({id,versao,ocorrencia})=>({id,versao,ocorrencia});
const seguro=b=>assert.doesNotMatch(JSON.stringify(b),
  /"(enunciado|alternativas|opcoes|gabarito|fonteCorrecao|solucao|explicacao|resposta|score|pontuacao|recibo|autorizada|completa|privado)"|SENTINELA/);
async function abrir(t,lote=docs) {
  const token=randomBytes(32).toString('hex'),dono=randomUUID();
  let acessos=0;
  const vedado=()=>{acessos++;throw Error('Sem armazenamento');};
  const api=criarApi({...lote,origem:'http://127.0.0.1',chavePrivada:randomBytes(32),
    autenticar:async s=>s===token?dono:null,tentativas:{emitir:vedado,olhar:vedado,responder:vedado}});
  api.listen(0,'127.0.0.1');await once(api,'listening');
  t.after(async()=>{await new Promise(ok=>api.close(ok));assert.equal(acessos,0);});
  const raiz='http://127.0.0.1:'+api.address().port+'/v1/';
  return {
    async get(q='') {
      const r=await fetch(raiz+'catalog?'+q);
      assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
      const b=await r.json();seguro(b);assert.equal(b.lote,lote.versaoLote);
      return b;
    },
    async recusar(o) {
      const r=await fetch(raiz+'tentativas',{method:'POST',headers:{Authorization:'Bearer '+token,
        'Content-Type':'application/json'},body:JSON.stringify({operacao:randomUUID(),...referencia(o)})});
      assert.equal(r.status,404);assert.deepEqual(await r.json(),{erro:'questao_indisponivel'});
    }
  };
}

test('HTTP consulta os três índices reais sem autorizar nenhuma tentativa',async t=>{
  const {get,recusar}=await abrir(t);
  const todos=await get();
  const uc=consultaMulticadernosUnicamp(),nUC=uc.registros.length,gUC=uc.inventarios.length;
  assert.equal(todos.total,67+gUC);assert.equal(refs(todos).length,3946+nUC);
  assert.equal(new Set(refs(todos).map(o=>o.ocorrencia)).size,3946+nUC);
  const ids=new Set(refs(todos).filter(o=>o.prova==='Unicamp').map(o=>o.ocorrencia));
  assert.ok(uc.registros.every(o=>ids.has('uc:'+o.edicao+':'+o.ocorrencia)));
  for(const [prova,grupos,n,origem] of [['Unicamp',gUC,nUC,'Comvest'],['ENEM',20,1839,'INEP'],['Provão Paulista',47,2107,'Vunesp']]){
    const b=await get('prova='+encodeURIComponent(prova)),os=refs(b);
    assert.equal(b.total,grupos);assert.equal(os.length,n);
    assert.ok(os.every(o=>o.prova===prova && o.origem===origem && o.url.startsWith('https://') &&
      o.tipo==='documental' && o.correcao==='indisponivel' && o.resolucao==='indisponivel'));
    await recusar(os[0]);await recusar(os.at(-1));
  }
  assert.equal((await get('tipo=objetiva')).total,0);
  assert.equal((await get('correcao=oficial')).total,0);
});

test('filtro por ocorrência antecede o agrupamento e a paginação global',async t=>{
  const {get}=await abrir(t);
  const consulta='edicao=2026&idioma=ingles';
  const todos=await get(consulta);
  assert.ok(todos.total>1);
  const itens=[];
  let cursor=0;
  do {
    const pagina=await get(consulta+'&limite=2&cursor='+cursor);
    assert.equal(pagina.total,todos.total);
    assert.ok(pagina.proximo===null || pagina.proximo>cursor);
    itens.push(...pagina.itens);cursor=pagina.proximo;
  } while(cursor!==null);
  assert.deepEqual(itens,todos.itens);
  assert.ok(refs(todos).every(o=>o.edicao===2026 && o.idioma==='Inglês'));
  assert.deepEqual(new Set(refs(todos).map(o=>o.prova)),new Set(['ENEM','Provão Paulista']));
  const dia=await get('prova=enem&edicao=2026&dia=1');
  assert.equal(dia.total,1);
  assert.deepEqual(refs(dia).filter(o=>o.numero==='1').map(o=>o.idioma),['Inglês','Espanhol']);
  assert.ok(refs(dia).some(o=>!('idioma' in o)));
  const es=await get('prova=ENEM&edicao=2026&dia=1&idioma=espanhol');
  assert.equal(refs(es).length,5);assert.ok(refs(es).every(o=>o.idioma==='Espanhol'));
  for(const q of ['prova=Unicamp&idioma=ingles','fase=2&serie=1','prova=ENEM&edicao=2020&anoAplicacao=2020',
    'prova=Provao+Paulista&edicao=2026&serie=2&aplicacao=principal&dia=1','idioma=undefined'])
    assert.equal((await get(q)).total,0,q);
  assert.equal((await get('prova=ENEM&edicao=2020&anoAplicacao=2021')).total,2);
  const cet='prova=Unicamp&fase=2&dia=2&caderno=CET';
  const ambos=await get(cet);
  assert.equal(ambos.total,2);
  assert.deepEqual(ambos.itens.map(g=>[g.ocorrencias[0].edicao,g.ocorrencias.length]),[[2027,18],[2025,20]]);
  assert.equal(new Set(refs(ambos).map(o=>o.ocorrencia)).size,38);
  assert.deepEqual((await get(cet+'&edicao=2025&anoAplicacao=2024')).itens,[ambos.itens[1]]);
  assert.equal((await get(cet+'&edicao=2025&anoAplicacao=2026')).total,0);
  const sp=await get('prova=provao+paulista&edicao=2025&serie=2&dia=2&aplicacao=principal');
  assert.equal(sp.total,1);
  assert.ok(!refs(sp).some(o=>['5','34'].includes(o.numero)));
});

const escolher=(prova,condicao)=>docs.registros.find(o=>o.prova===prova && condicao(o));
const enem=escolher('ENEM',o=>o.edicao===2020 && o.dia===1 && o.idioma==='Inglês');
const comum=escolher('ENEM',o=>o.edicao===2017 && o.dia===2);
const sp=escolher('Provão Paulista',o=>o.edicao===2023 && o.aplicacao==='reaplicacao' && !o.idioma);
const f1=escolher('Unicamp',o=>o.fase===1);
const cet=escolher('Unicamp',o=>o.caderno==='CET' && o.edicao===2025);
const recusar=(r,...alteracoes)=>{
  for(const delta of alteracoes)
    assert.throws(()=>comporReferenciasDocumentais([{...r,...delta}]),TypeError,JSON.stringify(delta));
};

test('Enem preserva 2020 aplicado em 2021 e não admite fase, série ou aplicação de outra prova',()=>{
  assert.equal(enem.anoAplicacao,2021);
  assert.ok(!('idioma' in comum));
  recusar(enem,{fase:2,serie:3,aplicacao:'SYNTH'},{fase:2},{serie:3},{aplicacao:'SYNTH'},
    {anoAplicacao:2020},{dia:2},{idioma:'Espanhol'},{prova:'Unicamp'});
  recusar(comum,{idioma:'Inglês'});
  const {idioma,...semIdioma}=enem;
  assert.throws(()=>comporReferenciasDocumentais([semIdioma]),TypeError);
  const inventada={...comum,id:'livro',ocorrencia:'linha',caderno:'QA',dia:1,
    fase:2,serie:3,aplicacao:'SYNTH'};
  assert.throws(()=>comporReferenciasDocumentais([inventada]),TypeError);
});

test('Provão respeita série, dia e aplicação documentados inclusive na reaplicação antiga',()=>{
  assert.ok(!('anoAplicacao' in sp));assert.ok(!('idioma' in sp));
  recusar(sp,{serie:0},{serie:4},{serie:sp.serie===1?2:1},{dia:3},{fase:1},
    {aplicacao:'extra'},{anoAplicacao:2023},{idioma:'Inglês'});
});

test('Unicamp não equipara cadernos, edições, fases nem dia e idioma ausentes',()=>{
  assert.ok(!('dia' in f1));assert.ok(!('idioma' in f1));
  recusar(f1,{dia:1},{idioma:'Português'},{fase:2},{serie:1});
  recusar(cet,{edicao:2027,anoAplicacao:2026},{anoAplicacao:2025},{dia:1},
    {caderno:'CBS'},{fase:1},{aplicacao:'principal'});
  const [nativa]=consultaMulticadernosUnicamp().registros;
  const lote=comporReferenciasDocumentais([nativa],[f1]);
  assert.equal(lote.registros.length,1);
  assert.deepEqual(lote.registros[0],f1);
  recusar(nativa,{dia:1},{idioma:'Inglês'});
  const {fase,...semFase}=nativa;
  assert.throws(()=>comporReferenciasDocumentais([semFase]),TypeError);
});

test('recompor todas as referências na ordem inversa mantém lote, identidade e dados',()=>{
  const inversas=JSON.parse(JSON.stringify(docs.registros)).reverse();
  const a=comporReferenciasDocumentais(inversas,[enem,sp,cet]);
  assert.equal(a.versaoLote,docs.versaoLote);
  assert.deepEqual(a.registros,docs.registros);
  assert.deepEqual(a.fonte.criarCatalogo(a.registros).buscar(),docs.fonte.criarCatalogo(docs.registros).buscar());
  recusar(enem,{id:sp.id,ocorrencia:sp.ocorrencia},{ocorrencia:cet.ocorrencia},
    {versao:'v2'},{numero:'99'},{ocorrencia:'alias'},{caderno:'outra'});
});

test('recorte confirmado mantém consulta, rejeita extras e não autoriza treino',async t=>{
  const lote=comporReferenciasDocumentais([enem,comum],[sp,cet,f1]);
  const {get,recusar:bloquear}=await abrir(t,lote);
  const b=await get();
  assert.equal(b.total,5);seguro(lote.registros);
  for(const o of refs(b)) await bloquear(o);
  assert.equal((await get('prova=ENEM&fase=2')).total,0);
  assert.equal((await get('prova=ENEM&edicao=2020&anoAplicacao=2021')).total,1);
  assert.equal((await get('prova=Unicamp&edicao=2025&anoAplicacao=2024')).total,1);
  assert.equal((await get('serie='+sp.serie+'&aplicacao=reaplicacao')).total,1);
  const [x,y]=refs(b);
  await bloquear({...x,ocorrencia:y.ocorrencia});
  recusar(enem,{privado:'SENTINELA',enunciado:'SENTINELA',solucao:'SENTINELA',score:5},
    {tipo:'objetiva'},{correcao:'oficial'},{correcao:'anulada'},{publicado:false},
    {permissao:'privada'},{url:'https://example.invalid/interno'},
    {trilhas:[{disciplina:'A',assunto:'X'},{disciplina:'B',assunto:'Y'}]});
  assert.equal((await get('q=SENTINELA')).total,0);
  assert.throws(()=>consultaDocumentalComposta({arquivo:'externo'}),TypeError);
  assert.throws(()=>lote.fonte.criarCatalogo([{...enem,fase:2}]),TypeError);
  assert.equal(lote.fonte.autorizarTentativa(enem),null);
  assert.throws(()=>lote.fonte.avaliar(enem),TypeError);
  const motor=prepararLote(lote.registros,lote.fonte);
  for(const modo of ['treino','avaliacao'])
    assert.equal(motor.simulado({modo,quantidade:1,segundos:60,vistosAntes:[]}).estado,'indisponivel');
});

test('cursor atravessa páginas de registros vigentes sem repetir ou reintroduzir o veto',async t=>{
  const lote=comporReferenciasDocumentais(docs.registros);
  const ids=[...new Set(lote.registros.map(o=>o.id))],vetada=ids[30];
  // Forçar a travessia de páginas no motor sem inventar 103 cadernos.
  const fonte={...lote.fonte,criarCatalogo(linhas){
    const indice=lote.fonte.criarCatalogo(linhas);
    return {buscar:p=>indice.buscar({...p,limite:Math.min(p.limite??100,30)})};
  }};
  const {get}=await abrir(t,{...lote,fonte,registros:[...lote.registros,{id:vetada,correcao:'anulada',publicado:false}]});
  const a=await get('limite=100'),b=await get('cursor='+a.proximo),c=await get('cursor='+b.proximo);
  assert.equal(a.total,ids.length-1);
  assert.deepEqual([a.proximo,b.proximo,c.proximo],[30,60,null]);
  assert.deepEqual([...a.itens,...b.itens,...c.itens].map(o=>o.id),ids.filter(id=>id!==vetada));
});
