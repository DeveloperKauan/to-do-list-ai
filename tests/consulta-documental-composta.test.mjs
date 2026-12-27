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
const exemplo={id:'livro',ocorrencia:'linha',versao:'v1',origem:'INEP',prova:'ENEM',edicao:2026,
  dia:1,caderno:'QA',numero:'1',tipo:'documental',publicado:true,permissao:'metadados',
  correcao:'indisponivel',resolucao:'indisponivel',trilhas:[]};
const colisoes=[exemplo,{...exemplo,prova:'Unicamp'},{...exemplo,edicao:2025},
  {...exemplo,prova:'Provão Paulista'}];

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

test('IDs locais colidentes separam provas e edições, repetição idêntica não altera lote, ordem ou cursor',async t=>{
  const a=comporReferenciasDocumentais(colisoes,[exemplo]);
  const b=comporReferenciasDocumentais(colisoes.slice().reverse());
  assert.equal(a.versaoLote,b.versaoLote);assert.deepEqual(a.registros,b.registros);
  const {get,recusar}=await abrir(t,a);
  const resultado=await get();
  assert.equal(resultado.total,4);
  assert.equal(new Set(refs(resultado).map(o=>o.ocorrencia)).size,4);
  assert.equal((await get('prova=enem&edicao=2025')).total,1);
  assert.equal((await get('prova=Unicamp&edicao=2025')).total,0);
  const [x,y]=refs(resultado);
  await recusar({...x,ocorrencia:y.ocorrencia});
  for(const delta of [{versao:'v2'},{numero:'2'},{ocorrencia:'alias'},
    {caderno:'outra'},{id:'outro',ocorrencia:'paralela',numero:'2'}])
    assert.throws(()=>comporReferenciasDocumentais([exemplo],[{...exemplo,...delta}]),TypeError);
});

test('a projeção elimina extras privados, aplica etiquetas da mesma trilha e falha fechada',async t=>{
  const entrada={...exemplo,privado:'SENTINELA',enunciado:'SENTINELA',solucao:'SENTINELA',score:5,
    trilhas:[{disciplina:'A',assunto:'X',privado:'SENTINELA'},{disciplina:'B',assunto:'Y'}]};
  const lote=comporReferenciasDocumentais([entrada]);
  seguro(lote.registros);
  const {get,recusar}=await abrir(t,lote);
  const b=await get('disciplina=A&assunto=X');
  assert.equal(b.total,1);assert.equal((await get('disciplina=B&assunto=X')).total,0);
  assert.equal((await get('q=SENTINELA')).total,0);await recusar(refs(b)[0]);
  assert.throws(()=>consultaDocumentalComposta({arquivo:'externo'}),TypeError);
  for(const delta of [{tipo:'objetiva'},{correcao:'oficial'},{correcao:'anulada'},{publicado:false},
    {permissao:'privada'},{url:'https://example.invalid/interno'}])
    assert.throws(()=>comporReferenciasDocumentais([{...exemplo,...delta}]),TypeError);
  assert.throws(()=>lote.fonte.criarCatalogo([{...lote.registros[0],tipo:'objetiva'}]),TypeError);
  assert.equal(lote.fonte.autorizarTentativa(entrada),null);
  assert.throws(()=>lote.fonte.avaliar(entrada),TypeError);
  const motor=prepararLote(lote.registros,lote.fonte);
  for(const modo of ['treino','avaliacao'])
    assert.equal(motor.simulado({modo,quantidade:1,segundos:60,vistosAntes:[]}).estado,'indisponivel');
});

test('o cursor global atravessa 100 grupos sem repetir itens nem reintroduzir o veto',async t=>{
  const linhas=Array.from({length:103},(_,i)=>({...exemplo,id:'g'+i,caderno:'C'+i,ocorrencia:'o'+i}));
  const lote=comporReferenciasDocumentais(linhas.slice().reverse(),[linhas[100]]);
  const vetada=lote.registros[100].id;
  const {get}=await abrir(t,{...lote,registros:[...lote.registros,{id:vetada,correcao:'anulada',publicado:false}]});
  const a=await get('limite=100'),b=await get('limite=100&cursor='+a.proximo);
  assert.equal(a.total,102);assert.equal(a.proximo,100);assert.equal(b.proximo,null);
  assert.equal(b.itens.length,2);
  assert.deepEqual([...a.itens,...b.itens].map(o=>o.id),lote.registros.filter(o=>o.id!==vetada).map(o=>o.id));
});
