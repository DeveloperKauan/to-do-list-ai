import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomBytes,randomUUID} from 'node:crypto';
import {criarApi} from '../servidor/api.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {consultaMulticadernosUnicamp} from '../servidor/unicamp-multicadernos.mjs';
import {rotaCatalogoUnicamp} from '../servidor/unicamp-documental.mjs';

const esperado=[
  ['Q e Y',2027,1,undefined,'2026-10-18',25,72],
  ['Q e X',2026,1,undefined,'2025-10-26',27,72],
  ['CET',2027,2,2,'2026-11-30',21,18],
  ['CBS',2026,2,2,'2025-12-01',21,18],
  ['CET',2025,2,2,'2024-12-02',23,20]
];
const refs=b=>b.itens.flatMap(g=>g.ocorrencias);
const ref=({id,versao,ocorrencia})=>({id,versao,ocorrencia});
const medir=b=>b.itens.map(g=>[g.ocorrencias[0].caderno,g.ocorrencias.length]);

async function abrir(t) {
  const lote=consultaMulticadernosUnicamp();
  const dono=randomUUID(),token=randomBytes(32).toString('hex');
  let acessos=0;
  const vedado=()=>{acessos++;throw Error('Sem armazenamento');};
  const api=criarApi({...lote,origem:'http://127.0.0.1',chavePrivada:randomBytes(32),
    autenticar:async s=>s===token?dono:null,tentativas:{emitir:vedado,olhar:vedado,responder:vedado}});
  api.listen(0,'127.0.0.1');await once(api,'listening');
  t.after(async()=>{await new Promise(ok=>api.close(ok));assert.equal(acessos,0);});
  const raiz='http://127.0.0.1:'+api.address().port;
  async function get(p={}) {
    const r=await fetch(raiz+rotaCatalogoUnicamp(p));
    assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    const b=await r.json();
    assert.equal(b.lote,lote.versaoLote);
    assert.doesNotMatch(JSON.stringify(b),/"(idioma|recibo|enunciado|opcoes|gabarito|resposta|score|pontuacao|solucao|alineas|publicado|permissao)":/);
    return b;
  }
  async function recusar(o) {
    const r=await fetch(raiz+'/v1/tentativas',{method:'POST',headers:{Authorization:'Bearer '+token,
      'Content-Type':'application/json'},body:JSON.stringify({operacao:randomUUID(),...ref(o)})});
    assert.equal(r.status,404);assert.deepEqual(await r.json(),{erro:'questao_indisponivel'});
  }
  return {get,recusar,inventarios:lote.inventarios};
}

test('HTTP devolve cinco IDs de ficha e 200 localizadores vinculados às respectivas revisões',async t=>{
  const {get,recusar,inventarios}=await abrir(t);
  const b=await get();
  assert.equal(b.total,5);assert.equal(b.proximo,null);
  assert.equal(new Set(b.itens.map(g=>g.id)).size,5);
  assert.equal(refs(b).length,200);assert.equal(new Set(refs(b).map(r=>r.ocorrencia)).size,200);
  for(const [i,[caderno,edicao,fase,dia,data,paginas,n]] of esperado.entries()){
    const g=b.itens[i],f=inventarios.find(d=>d.id===g.id);
    assert.equal(f.observado_no_caderno.data_aplicacao,data);
    assert.equal(f.observado_no_caderno.paginas_pdf,paginas);
    assert.equal(f.observado_no_caderno.posicoes_numeradas,n);
    assert.equal(f.somente_consulta_documental,true);
    assert.equal(g.ocorrencias.length,n);
    for(const [j,o] of g.ocorrencias.entries()){
      assert.equal(o.id,g.id);assert.equal(o.versao,f.versao);assert.equal(o.numero,String(j+1));
      assert.deepEqual([o.caderno,o.edicao,o.fase,o.dia],[caderno,edicao,fase,dia]);
      assert.equal(o.anoAplicacao,Number(data.slice(0,4)));
      assert.equal(o.url,f.fontes.find(x=>x.papel==='caderno_oficial').url);
      assert.equal(o.origem,'Comvest');assert.deepEqual(o.trilhas,[]);
      assert.equal(o.tipo,'documental');assert.equal(o.correcao,'indisponivel');
    }
    await recusar(g.ocorrencias[0]);await recusar(g.ocorrencias.at(-1));
  }
});

test('a página é de cadernos, sem duplicar pares ou criar posições para alíneas',async t=>{
  const {get}=await abrir(t);
  const a=await get({limite:1}),b=await get({limite:1,cursor:a.proximo}),c=await get({limite:1,cursor:b.proximo});
  const d=await get({limite:1,cursor:c.proximo}),e=await get({limite:1,cursor:d.proximo});
  const paginas=[a,b,c,d,e];
  assert.deepEqual(paginas.map(r=>r.proximo),[1,2,3,4,null]);
  assert.ok(paginas.every(r=>r.total===5));
  assert.deepEqual(paginas.flatMap(medir),[['Q e Y',72],['Q e X',72],['CET',18],['CBS',18],['CET',20]]);
  const cet=await get({fase:2,dia:2,edicao:2027});
  assert.equal(cet.total,1);
  // A dimensão de alíneas de um recorte não amplia a numeração dos pais.
  assert.deepEqual(refs(cet).map(o=>o.numero),Array.from({length:18},(_,i)=>String(i+1)));
  const qy=await get({variante:['Q e Y','Q e Y']});
  assert.equal(qy.total,1);assert.equal(refs(qy).length,72);
  assert.deepEqual(qy.itens,a.itens);
});

test('CBS de ingresso 2026 preserva as fontes e conta Q4 a Q6 uma vez por questão-pai',async t=>{
  const {get,inventarios,recusar}=await abrir(t);
  const b=await get({prova:'Unicamp',edicao:2026,anoAplicacao:2025,fase:2,dia:2,variante:'CBS'});
  assert.equal(b.total,1);
  const doc=inventarios.find(f=>f.id===b.itens[0].id);
  assert.deepEqual(doc.fontes,[
    {papel:'indice_oficial',url:'https://www.comvest.unicamp.br/ingresso-2026/vestibular-2026/'},
    {papel:'caderno_oficial',url:'https://www.comvest.unicamp.br/vest2026/F2/provas/2026F2CB.pdf'}
  ]);
  assert.deepEqual(refs(b).map(o=>o.numero),Array.from({length:18},(_,i)=>String(i+1)));
  const recorte=refs(b).filter(o=>/^[456]/.test(o.numero));
  assert.deepEqual(recorte.map(o=>o.numero),['4','5','6']);
  for (const o of recorte) await recusar(o);
});

test('CET 2025 e CET 2027 mantêm posições, fontes e versões próprias',async t=>{
  const {get,inventarios}=await abrir(t);
  const p={prova:'Unicamp',fase:2,dia:2,variante:'CET'};
  const ambos=await get(p);
  assert.equal(ambos.total,2);
  const [atual,anterior]=ambos.itens;
  assert.notEqual(atual.id,anterior.id);
  assert.notEqual(atual.ocorrencias[0].versao,anterior.ocorrencias[0].versao);
  assert.equal(new Set(refs(ambos).map(o=>o.ocorrencia)).size,38);
  const b=await get({...p,edicao:2025,anoAplicacao:2024});
  assert.equal(b.total,1);assert.deepEqual(b.itens,[anterior]);
  assert.deepEqual(refs(b).map(o=>o.numero),Array.from({length:20},(_,i)=>String(i+1)));
  assert.deepEqual(inventarios.find(f=>f.id===anterior.id).fontes,[
    {papel:'indice_oficial',url:'https://www.comvest.unicamp.br/ingresso-2025/vestibular-2025/'},
    {papel:'caderno_oficial',url:'https://www.comvest.unicamp.br/vest2025/F2/provas/2025F2CE.pdf'}
  ]);
  assert.deepEqual((await get({...p,edicao:2027,anoAplicacao:2026})).itens,[atual]);
  for(const [edicao,anoAplicacao] of [[2025,2025],[2025,2026],[2027,2024],[2024,2025]])
    assert.equal((await get({...p,edicao,anoAplicacao})).total,0);
});

test('filtros simultâneos respeitam a ocorrência, data, dia, variante e idioma ausente',async t=>{
  const {get}=await abrir(t);
  const qy=['Q e Y',72],qx=['Q e X',72],cet=['CET',18],cbs=['CBS',18],cet25=['CET',20];
  for(const [p,grupos] of [
    [{prova:'Unicamp',edicao:2027},[qy,cet]],[{fase:1},[qy,qx]],
    [{edicao:2026,fase:1,variante:'Q e X',anoAplicacao:2025},[qx]],
    [{anoAplicacao:2026,dia:2},[cet]],[{anoAplicacao:2026},[qy,cet]],
    [{edicao:2026},[qx,cbs]],[{anoAplicacao:2025},[qx,cbs]],[{fase:2,dia:2},[cet,cbs,cet25]],
    [{edicao:2025},[cet25]],[{anoAplicacao:2024},[cet25]],[{edicao:2025,dia:1},[]],
    [{edicao:2026,fase:2},[cbs]],[{fase:1,dia:2},[]],[{edicao:2027,caderno:'Q e X'},[]],
    [{edicao:2027,variante:'CBS'},[]],[{edicao:2026,caderno:'CET'},[]],
    [{variante:'CBS',dia:1},[]],[{variante:'CBS',fase:1},[]],[{variante:'CBS',anoAplicacao:2026},[]],
    [{fase:2,anoAplicacao:2025},[cbs]],[{edicao:2026,anoAplicacao:2026},[]],
    [{caderno:['Q','X','Y']},[]],[{idioma:'en'},[]],[{prova:'Enem'},[]],
    [{classificacao:'revisada'},[]],[{tipo:'objetiva'},[]]
  ]) {
    const b=await get(p);
    assert.equal(b.total,grupos.length);assert.deepEqual(medir(b),grupos);
  }
});

test('veto e fotografia privada impedem promoção, duplicação e seleção para treino',()=>{
  assert.throws(()=>consultaMulticadernosUnicamp({arquivos:[]}),TypeError);
  const {registros,fonte}=consultaMulticadernosUnicamp(),primeira=registros[0];
  const lote=prepararLote(registros,fonte);
  for (const modo of ['treino','avaliacao'])
    assert.equal(lote.simulado({modo,quantidade:1,segundos:60,vistosAntes:[]}).estado,'indisponivel');
  assert.equal(fonte.autorizarTentativa(primeira),null);
  assert.throws(()=>fonte.avaliar(),TypeError);
  assert.throws(()=>lote.corrigir({...ref(primeira),ambiente:'treino'},'A'),TypeError);
  const recorte=prepararLote([...registros,{id:primeira.id,publicado:false,correcao:'anulada'}],fonte);
  assert.deepEqual(medir(recorte.buscar()),[['Q e X',72],['CET',18],['CBS',18],['CET',20]]);
  assert.throws(()=>fonte.criarCatalogo([primeira,primeira]),TypeError);
  for(const delta of [{tipo:'objetiva'},{dia:2},{idioma:'en'},{correcao:'oficial'},{id:registros.at(-1).id}])
    assert.throws(()=>fonte.criarCatalogo([{...primeira,...delta}]),TypeError);
});
