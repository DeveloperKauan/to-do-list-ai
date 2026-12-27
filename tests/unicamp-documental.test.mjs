import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomBytes,randomUUID} from 'node:crypto';
import {criarApi} from '../servidor/api.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {consultaUnicamp,rotaCatalogoUnicamp} from '../servidor/unicamp-documental.mjs';

const exemplo={edicao:2026,anoAplicacao:2025,fase:2,dia:1,caderno:'QA-X',total:1};
const adicionaisSinteticos=[
  {...exemplo,idioma:'en',sugestoes:[
    {posicao:1,disciplina:'Leitura',assunto:'Forma',habilidade:'Comparar'},
    {posicao:1,disciplina:'Lógica',assunto:'Sequência',habilidade:'Ordenar'}]},
  {...exemplo,idioma:'es'}, {...exemplo,caderno:'QA-Y',idioma:'en'},
  {...exemplo,dia:2}, {...exemplo,fase:1}
];
const ref=({id,versao,ocorrencia})=>({id,versao,ocorrencia});
const todas=b=>b.itens.flatMap(i=>i.ocorrencias);
const semConteudo=b=>assert.doesNotMatch(JSON.stringify(b),
  /"(enunciado|opcoes|gabarito|alternativas|resposta|pontuacao|score|solucao|explicacao|recibo|permissao|publicado)":/i);

async function abrir(t,opcoes) {
  const lote=consultaUnicamp(opcoes),dono=randomUUID(),token=randomBytes(32).toString('hex');
  let acessos=0;
  const vedado=()=>{acessos++;throw Error('Sem armazenamento nesta revisão');};
  const s=criarApi({...lote,origem:'http://127.0.0.1',chavePrivada:randomBytes(32),
    tentativas:{emitir:vedado,olhar:vedado,responder:vedado},
    autenticar:async c=>c===token?dono:null}).listen(0,'127.0.0.1');
  await once(s,'listening');
  t.after(async()=>{await new Promise(ok=>s.close(ok));assert.equal(acessos,0);});
  const raiz='http://127.0.0.1:'+s.address().port;
  return {
    async get(p) {
      const res=await fetch(raiz+rotaCatalogoUnicamp(p));
      assert.equal(res.status,200);
      assert.equal(res.headers.get('cache-control'),'no-store');
      const b=await res.json();semConteudo(b);return b;
    },
    async tentativa(o) {
      const res=await fetch(raiz+'/v1/tentativas',{method:'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({operacao:randomUUID(),...ref(o)})});
      assert.equal(res.status,404);
      assert.deepEqual(await res.json(),{erro:'questao_indisponivel'});
    }
  };
}

test('ficha pública conta o par uma vez e não inventa tags, páginas ou língua',()=>{
  const {registros,fonte,indiceOficial}=consultaUnicamp();
  assert.equal(registros.length,72);
  assert.equal(new Set(registros.map(r=>r.ocorrencia)).size,72);
  assert.equal(indiceOficial,'https://www.comvest.unicamp.br/ingresso-2027/vestibular-2027/');
  const lote=prepararLote(registros,fonte);
  const b=lote.buscar({filtros:{prova:['Unicamp'],edicao:[2027],fase:[1],variante:['Q e Y']}});
  assert.equal(b.total,72);semConteudo(b);
  for (const [i,r] of todas(b).entries()){
    assert.equal(r.numero,String(i+1));assert.equal(r.origem,'Comvest');
    assert.equal(r.anoAplicacao,2026);assert.equal(r.tipo,'documental');
    assert.equal(r.url,'https://www.comvest.unicamp.br/vest2027/F1/F1_2027_Q_Y.pdf');
    assert.deepEqual(r.trilhas,[]);assert.equal(r.classificacao,'sem_classificacao');
    for (const k of ['idioma','dia','pagina','pagina_pdf']) assert.ok(!(k in r));
  }
  assert.equal(lote.buscar({filtros:{idioma:['en']}}).total,0);
  assert.equal(lote.buscar({filtros:{variante:['Q','Y']}}).total,0);
  assert.equal(lote.buscar({filtros:{prova:['Enem']}}).total,0);
  todas(b)[0].trilhas.push({disciplina:'X'});
  assert.deepEqual(todas(lote.buscar())[0].trilhas,[]);
});

test('HTTP da API do PR filtra o par, pagina sem duplicar e não emite recibo',async t=>{
  const api=await abrir(t);
  const busca={prova:'Unicamp',edicao:2027,fase:1,variante:'Q e Y',limite:50};
  const a=await api.get(busca),b=await api.get({...busca,cursor:a.proximo});
  assert.equal(a.total,72);assert.equal(a.proximo,50);assert.equal(b.proximo,null);
  assert.equal(new Set([...todas(a),...todas(b)].map(o=>o.id)).size,72);
  const o=todas(a)[0];
  assert.equal(o.tipo,'documental');assert.equal(o.caderno,'Q e Y');assert.equal(o.origem,'Comvest');
  assert.ok(!('idioma' in o));assert.deepEqual(o.trilhas,[]);
  for (const p of [{idioma:'es'},{variante:'T e X'},{prova:'Enem'},{fase:2},{edicao:2026}])
    assert.equal((await api.get(p)).total,0);
  await api.tentativa(o);
  assert.throws(()=>rotaCatalogoUnicamp({variante:'Q',caderno:'Y'}),TypeError);
});

test('HTTP separa prova, edição, ano de aplicação, fase, idioma, dia e variante',async t=>{
  const api=await abrir(t,{adicionaisSinteticos});
  const p={edicao:2026,fase:2,dia:1,variante:'QA-X'};
  const ambos=await api.get(p);
  assert.deepEqual(todas(ambos).map(o=>o.idioma),['en','es']);
  assert.equal(new Set(todas(ambos).map(o=>o.ocorrencia)).size,2);
  for (const idioma of ['en','es']) {
    const b=await api.get({...p,idioma});
    assert.equal(b.total,1);assert.equal(todas(b)[0].idioma,idioma);
  }
  assert.equal((await api.get({anoAplicacao:2026})).total,72);
  assert.equal((await api.get({...p,idioma:['es','en']})).total,2);
  assert.equal((await api.get({...p,variante:['QA-X','QA-Y']})).total,3);
  assert.equal((await api.get({...p,prova:'Outra'})).total,0);
  assert.equal((await api.get({...p,dia:2,idioma:'en'})).total,0);
  assert.equal((await api.get({...p,fase:1,idioma:'es'})).total,0);
  assert.equal((await api.get({...p,variante:'QA-Y',idioma:'es'})).total,0);
  assert.equal((await api.get({...p,idioma:'undefined'})).total,0);
  assert.equal((await api.get({...p,disciplina:'Leitura',habilidade:'Ordenar'})).total,0);
  const [o]=todas(await api.get({...p,disciplina:'Lógica',assunto:'sequencia'}));
  assert.equal(o.classificacao,'sugerida');assert.equal(o.origem,'SINTETICA');
  assert.deepEqual(o.trilhas[1],{disciplina:'Lógica',assunto:'Sequência',habilidade:'Ordenar'});
  await api.tentativa(o);
  assert.equal(consultaUnicamp().registros.length,72);
});

test('nenhum modo de treino, avaliação ou promoção de linha documental',()=>{
  const {registros,fonte}=consultaUnicamp({adicionaisSinteticos});
  const lote=prepararLote(registros,fonte);
  for (const modo of ['treino','avaliacao'])
    assert.equal(lote.simulado({modo,quantidade:1,segundos:60,vistosAntes:[]}).estado,'indisponivel');
  assert.equal(fonte.autorizarTentativa(registros[0]),null);
  assert.throws(()=>fonte.avaliar(),/Somente consulta/);
  assert.throws(()=>lote.corrigir({...ref(registros[0]),ambiente:'treino'},'A'),TypeError);
  for (const delta of [{tipo:'objetiva'},{correcao:'oficial'},{url:'https://example.invalid/'},
    {classificacao:'revisada'},{idioma:'en'}])
    assert.throws(()=>prepararLote([{...registros[0],...delta}],fonte),TypeError);
  assert.throws(()=>consultaUnicamp({adicionaisSinteticos:[exemplo,exemplo]}),TypeError);
  assert.throws(()=>consultaUnicamp({adicionaisSinteticos:[{...exemplo,origem:'Comvest'}]}),TypeError);
  assert.throws(()=>consultaUnicamp({adicionaisSinteticos:[{...exemplo,opcoes:[]}]}),TypeError);
});

test('a consulta respeita o veto antes dos filtros e o cursor após os filtros',async t=>{
  const grande={...exemplo,total:120};
  const opcoes={adicionaisSinteticos:[grande]};
  const {registros,fonte}=consultaUnicamp(opcoes);
  const id=registros.at(-1).id;
  const vetada={id,publicado:false,correcao:'anulada'};
  const lote=prepararLote([...registros,vetada],fonte);
  const filtros={fase:[2],caderno:['QA-X']};
  const a=lote.buscar({filtros}),b=lote.buscar({filtros,cursor:a.proximo});
  assert.equal(a.total,119);assert.equal(a.proximo,100);assert.equal(b.proximo,null);
  assert.equal(todas(b).length,19);assert.ok(!todas(b).some(o=>o.id===id));
  const api=await abrir(t,opcoes);
  const resposta=await api.get({edicao:2026,cursor:100});
  assert.equal(resposta.total,120);assert.equal(todas(resposta).length,20);
  assert.equal(todas(resposta)[0].numero,'101');
  assert.equal(todas(resposta).at(-1).numero,'120');
});
