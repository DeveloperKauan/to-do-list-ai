import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {criarCatalogo} from '../catalogo/index.mjs';
import {servidor} from '../catalogo/http.mjs';
import dados from './fixtures/catalogo.json' with {type:'json'};

const {buscar} = criarCatalogo(dados);
const filtrar = filtros => buscar({filtros});

test('um ID, duas variantes com chaves próprias e nenhuma resposta pública',()=>{
  const r = buscar({termo:'funcao',filtros:{prova:['ENEM'],anoAplicacao:[2025,2026],habilidade:['interpretar graficos']}});
  assert.equal(r.total,1);
  assert.equal(r.itens[0].ocorrencias.length,2);
  assert.doesNotMatch(JSON.stringify(r),/gabarito|fonteCorrecao|"solucao"|revisor|PRIVADA/i);
  assert.deepEqual(r.facetas.prova.map(x=>x.total),[1,1]);
  assert.deepEqual(r.facetas.disciplina,[{valor:'Matemática',total:1}]);
  r.itens[0].ocorrencias[0].numero='alterado';
  assert.equal(filtrar({caderno:['azul']}).itens[0].ocorrencias[0].numero,'1');
});
test('AND entre facetas, OR interno, ano de ingresso separado da aplicação',()=>{
  assert.equal(filtrar({prova:['ENEM','Fuvest'],dia:[2]}).total,3);
  assert.equal(filtrar({edicao:[2027],anoAplicacao:[2026],fase:[2]}).total,2);
  assert.equal(filtrar({edicao:[2027],anoAplicacao:[2027]}).total,0);
  assert.equal(filtrar({serie:[3],correcao:['anulada'],resolucao:['pendente']}).total,0);
  assert.equal(filtrar({assunto:['Probabilidade condicional'],habilidade:['Interpretar gráficos']}).total,0);
  assert.equal(filtrar({caderno:['Azul'],prova:['Fuvest']}).total,0);
});
test('uma combinação precisa existir na mesma ocorrência',()=>{
  const c=criarCatalogo([dados[0],{...dados[1],aplicacao:'Extra'}]);
  assert.equal(c.buscar({filtros:{aplicacao:['extra'],caderno:['Azul']}}).total,0);
});
test('não publicar rascunhos, nem aceitar duplicata, idioma conflitado, URL ou revisão inválida',()=>{
  const [a,b]=dados;
  assert.equal(criarCatalogo([{...a,publicado:false},{...b,permissao:null}]).buscar().total,0);
  for(const invalido of [a,{...b,idioma:'es'},{...b,revisor:''},{...b,gabarito:null},{...b,url:'https://www.gov.br.fake.net/'}]){
    assert.throws(()=>criarCatalogo([a,invalido]));
  }
  assert.equal(criarCatalogo([{...a,trilhas:[],classificacao:'pendente'}]).buscar().total,1);
});
test('GET /v1/catalog aceita filtros repetidos, pagina sem duplicar, rejeita campos desconhecidos',async t=>{
  const s=servidor(dados).listen(0,'127.0.0.1');
  t.after(()=>s.close());
  await once(s,'listening');
  const get=q=>fetch('http://127.0.0.1:'+s.address().port+'/v1/catalog?'+q);
  const q='q=funcao&prova=ENEM&prova=Fuvest&limite=1';
  const a=await (await get(q)).json(), b=await (await get(q+'&cursor='+a.proximo)).json();
  assert.equal(a.total,2);
  assert.equal(a.proximo,1);
  assert.equal(b.proximo,null);
  assert.notEqual(a.itens[0].id,b.itens[0].id);
  for(const bad of ['limite=0','limite=101','cursor=-1','materias=teste','q=a&q=b','__proto__=1']) {
    assert.equal((await get(bad)).status,400);
  }
});

import {avaliar} from '../catalogo/correcao.mjs';
test('mesma letra em dois cadernos, revisão, anulação e versão antiga',()=>{
  const [a,b,c,d]=dados;
  const responder = ({id,versao,ocorrencia})=>({id,versao,ocorrencia,resposta:'B'});
  assert.equal(avaliar(a,responder(a)).acertou,true);
  assert.equal(avaliar(b,responder(b)).acertou,false);
  assert.equal(avaliar({...b,resolucao:'pendente'},responder(b)).explicacao,null);
  assert.equal(avaliar(c,responder(c)).acertou,null);
  assert.equal(avaliar(d,responder(d)).acertou,null);
  assert.equal(avaliar({...c,correcao:'oficial'},responder(c)).acertou,null);
  assert.throws(()=>avaliar(a,responder(b)));
  assert.throws(()=>avaliar(a,{...responder(a),versao:'v0'}));
});

test('anulada fica fora da busca, das facetas e de outro caderno do mesmo item',()=>{
  const [a,b,c,d]=dados;
  assert.equal(d.correcao,'anulada');
  assert.equal(buscar().itens.some(x=>x.id===d.id),false);
  assert.equal(buscar().facetas.correcao.some(x=>x.valor==='anulada'),false);
  const vetado=criarCatalogo([a,b,c,{...a,ocorrencia:'retificacao',publicado:false,correcao:'anulada'}]).buscar();
  assert.equal(vetado.itens.some(x=>x.id===a.id),false);
  assert.equal(vetado.itens.some(x=>x.id===c.id),true);
});
