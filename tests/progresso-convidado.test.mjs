import test from 'node:test';
import assert from 'node:assert/strict';
import {criarProgressoConvidado, migrarProgressoV22} from '../motor/progresso-convidado.mjs';
import {dados, fonte} from './fonte-ficticia.mjs';

const {id, versao, ocorrencia} = dados[0];
const cinco = {id, versao, ocorrencia};
const quatro = {id:'fixture-quatro', versao, ocorrencia};
const chave = 'prepara-convidado-v3:questoes';
const antiga = 'prepara-convidado-v2:estudo';
function bancada() {
  const mapa = new Map();
  const armazenamento = {getItem:k=>mapa.get(k) ?? null, setItem:(k,v)=>mapa.set(k,v)};
  const decisao = {...fonte.autorizarTentativa(dados[0], 'lote-1'), prova:dados[0].prova};
  const permissoes = new Map([[id,decisao], [quatro.id,
    {...decisao, ...quatro, prova:'FIXTURE', perfilAlternativas:'A-D'}]]);
  // Entregar a decisão original mesmo se a referência pedida divergir.
  const abrir = () => criarProgressoConvidado({armazenamento, autorizar:r=>permissoes.get(r.id)});
  return {mapa, abrir, permissoes, decisao};
}

test('E com dica sobrevive à retomada e não gera evidência de domínio',()=>{
  const {abrir, mapa} = bancada();
  const a = abrir(), {tentativa} = a.iniciar(cinco);
  a.selecionar(cinco, tentativa, 'E');
  a.pedirDica(cinco, tentativa);
  const b = abrir();
  const retomada = b.retomar();
  assert.equal(retomada.escolha, 'E');
  assert.equal(retomada.dica, true);
  assert.deepEqual(b.iniciar(cinco), retomada);
  retomada.dica = false;
  const resposta = b.responder(cinco, tentativa, 'E');
  assert.deepEqual(resposta, {ref:cinco, tentativa, perfilAlternativas:'A-E',
    versaoLote:'lote-1', dica:true, escolha:'E'});
  assert.deepEqual(abrir().historico(), [resposta]);
  assert.equal(abrir().retomar(), null);
  assert.doesNotMatch(mapa.get(chave), /acertou|dominio|gabarito|solucao|enunciado|score|opcoes/);
  const nova = a.iniciar(cinco);
  assert.notEqual(nova.tentativa, tentativa);
  assert.equal(nova.dica, false);
  assert.throws(()=>b.responder(cinco, tentativa, 'A'));
  assert.deepEqual(a.retomar(), nova);
});

test('rascunhos com mesmo localizador têm escolhas e ajuda independentes',()=>{
  const {abrir, mapa} = bancada();
  const a = abrir(), x = a.iniciar(cinco), y = a.iniciar(quatro);
  a.pedirDica(cinco, x.tentativa);
  a.selecionar(quatro, y.tentativa, 'D');
  const antes = mapa.get(chave);
  for (const letra of ['E','AB','',null,4,'e',' D',{},['D']]) {
    assert.throws(()=>a.selecionar(quatro, y.tentativa, letra));
    assert.throws(()=>a.responder(quatro, y.tentativa, letra));
  }
  assert.throws(()=>a.responder(cinco, y.tentativa, 'D'));
  assert.equal(mapa.get(chave), antes);
  assert.equal(abrir().retomar(quatro).escolha, 'D');
  assert.equal(a.responder(quatro, y.tentativa, 'D').dica, false);
  assert.equal(abrir().retomar().dica, true);
  assert.deepEqual(a.historico().map(h=>h.ref), [quatro]);
});

test('autoridade ausente ou divergente não abre uma tentativa nem altera o estado',()=>{
  const {abrir, mapa, permissoes, decisao} = bancada();
  const a = abrir();
  for (const alteracao of [{id:'alheio'}, {versao:'v2'}, {ocorrencia:'outra'},
    {autorizada:true}, {perfilAlternativas:'A-E'}])
    assert.throws(()=>a.iniciar({...cinco,...alteracao}));
  for (const alteracao of [{autorizada:false}, {completa:false}, {perfilAlternativas:'A-D'},
    {perfilAlternativas:undefined}, {versaoLote:''}]) {
    permissoes.set(id, {...decisao,...alteracao});
    assert.throws(()=>a.iniciar(cinco));
  }
  assert.equal(mapa.size, 0);
});

test('revogação e troca do lote fecham leitura e escrita sem perder o histórico',()=>{
  const {abrir, mapa, permissoes, decisao} = bancada();
  const a = abrir();
  a.responder(cinco, a.iniciar(cinco).tentativa, 'A');
  const aberto = a.iniciar(cinco);
  const salvo = mapa.get(chave);
  for (const negada of [null, {...decisao, versaoLote:'lote-2'}, {...decisao, ocorrencia:'outra'}]) {
    permissoes.set(id, negada);
    assert.equal(a.retomar(cinco), null);
    assert.deepEqual(abrir().historico(), []);
    assert.throws(()=>a.pedirDica(cinco, aberto.tentativa));
    assert.throws(()=>a.responder(cinco, aberto.tentativa, 'E'));
    assert.equal(mapa.get(chave), salvo);
  }
  permissoes.set(id, decisao);
  assert.deepEqual(a.retomar(), aberto);
  assert.equal(a.historico().length, 1);
});

test('estado ilegível ou resposta inválida persistida não são sobrescritos',()=>{
  const {abrir, mapa} = bancada();
  const a = abrir();
  a.iniciar(quatro);
  const x = JSON.parse(mapa.get(chave));
  x.rascunhos[0].escolha = 'E';
  for (const salvo of ['{', JSON.stringify(x)]) {
    mapa.set(chave, salvo);
    assert.throws(()=>a.retomar());
    assert.throws(()=>a.iniciar(cinco));
    assert.equal(mapa.get(chave), salvo);
  }
});

test('migração de leitura preserva V22, pausa, escolha D e pulo fora do histórico do banco',()=>{
  const {mapa, abrir} = bancada();
  const anterior = {v:1, filters:{area:'Todas',skill:'Todos'},
    run:{id:'qa',ids:['chance-1','chance-2'],index:1,phase:'question',selected:3,
      paused:true,extra:false,reviewOpen:false,plano:null},
    events:[{id:'qa:chance-1',sessionId:'qa',itemId:'chance-1',skill:'Probabilidade',
      type:'skip',at:1,reason:'not_studied'}]};
  const salvo = JSON.stringify({versao:2,valor:anterior});
  mapa.set(antiga, salvo);
  const jornada = {estudo:()=>({disponivel:true,valor:anterior}),eventoValido:e=>e===anterior.events[0]};
  const legado = migrarProgressoV22(jornada);
  assert.equal(legado.origem, 'demo-v22');
  assert.equal(legado.escolha, 'D');
  assert.deepEqual(legado.rodada, anterior.run);
  assert.deepEqual(legado.historico, anterior.events);
  legado.rodada.paused = false;
  assert.equal(migrarProgressoV22(jornada).rodada.paused, true);
  assert.equal(abrir().retomar(), null);
  assert.deepEqual(abrir().historico(), []);
  assert.throws(()=>abrir().iniciar({...cinco,id:'chance-1'}));
  abrir().iniciar(cinco);
  assert.equal(mapa.get(antiga), salvo);
  assert.equal(migrarProgressoV22({estudo:()=>({disponivel:true,valor:null,legado:{}})}),null);
  assert.throws(()=>migrarProgressoV22({estudo:()=>({disponivel:false})}));
  anterior.run.selected = 4;
  assert.throws(()=>migrarProgressoV22(jornada));
});
