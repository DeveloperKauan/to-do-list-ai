import test from 'node:test';
import assert from 'node:assert/strict';
import {criarJornadaConvidada} from '../motor/jornada-convidado.mjs';
import {bancoConvidadoFixture as fonte} from './banco-convidado-fixture.mjs';

function bancada() {
  const mapa = new Map(), acessos = [];
  const armazenamento = {getItem:k=>mapa.get(k) ?? null, setItem:(k,v)=>mapa.set(k,v)};
  const banco = {...fonte,
    lerQuestao(...args) { acessos.push('questao'); return fonte.lerQuestao(...args); },
    lerApoio(...args) { acessos.push(args[2]); return fonte.lerApoio(...args); }};
  const abrir = jornadaV22 => criarJornadaConvidada({armazenamento,banco,jornadaV22});
  return {mapa,acessos,armazenamento,banco,abrir};
}
const [cinco,quatro,hold] = fonte.listar().map(f=>f.ref);
const semResposta = x => assert.doesNotMatch(JSON.stringify(x), /resolucao|gabarito|acertou|dominio|score|dica_1/);

test('busca, detalhe, dica, E, pausa, nova instância, resolução e histórico sem domínio',()=>{
  const {abrir,acessos,mapa} = bancada();
  const a = abrir();
  const lista = a.buscar(' HORTA ');
  assert.deepEqual(lista.map(x=>x.somenteConsulta),[false,true]);
  const [{ref}] = lista;
  assert.deepEqual(ref,cinco);
  assert.deepEqual(acessos,[]);
  const detalhe = a.detalhe(ref);
  assert.equal(detalhe.opcoes.map(o=>o.id).join(''),'ABCDE');
  semResposta([lista,detalhe]);
  assert.equal(mapa.size,0);
  const {questao,progresso} = a.iniciar(ref);
  const t = progresso.tentativa;
  assert.deepEqual(questao,detalhe);
  assert.throws(()=>a.confirmar(t));
  const ajuda = a.pedirDica(t);
  assert.match(ajuda.dica,/multiplicado/);
  assert.equal(ajuda.progresso.dica,true);
  a.selecionar(t,'E');
  const pausa = a.pausar(t);
  assert.throws(()=>a.confirmar(t));
  assert.throws(()=>a.selecionar(t,'A'));
  assert.deepEqual(a.historico(),[]);
  const b = abrir(), volta = b.retomar(pausa.ref);
  assert.deepEqual(volta.questao,detalhe);
  assert.deepEqual(volta.progresso,{...progresso,escolha:'E',dica:true});
  semResposta([volta,ajuda]);
  assert.deepEqual(acessos,['questao','questao','dica_1','questao']);
  const {evento,resolucao} = b.confirmar(t);
  assert.match(resolucao,/5 grupos de 9/);
  assert.deepEqual(evento,volta.progresso);
  assert.throws(()=>b.confirmar(t));
  assert.equal(abrir().retomar(),null);
  assert.deepEqual(abrir().historico(),[evento]);
  assert.equal(acessos.filter(x=>x==='resolucao').length,1);
  semResposta([...mapa.values()]);
  assert.doesNotMatch([...mapa.values()].join(''),/canteiro|multiplicado|enunciado|opcoes/);
});

test('HOLD da mesma questão fica documental mesmo com decisão indevida da fonte',()=>{
  const {abrir,banco,mapa,acessos} = bancada();
  banco.autorizar = ref => ({...fonte.autorizar(cinco),...ref});
  const a = abrir();
  assert.deepEqual(a.detalhe(hold),a.buscar('documental')[0]);
  assert.equal(a.detalhe(hold).somenteConsulta,true);
  for (const r of [hold,{...cinco,versao:'v2'},{...cinco,autorizada:true}])
    assert.throws(()=>a.iniciar(r));
  assert.equal(a.retomar(hold),null);
  assert.deepEqual(acessos,[]);
  assert.equal(mapa.size,0);
});

test('A–D com o mesmo localizador preserva tentativa e escolha próprias',()=>{
  const {abrir} = bancada(), a = abrir();
  const t = a.iniciar(cinco).progresso.tentativa;
  a.pedirDica(t);
  a.selecionar(t,'E');
  a.pausar(t);
  const u = a.iniciar(quatro).progresso.tentativa;
  assert.throws(()=>a.selecionar(t,'A'));
  assert.throws(()=>a.selecionar(u,'E'));
  a.selecionar(u,'D');
  const {evento,resolucao} = a.confirmar(u);
  assert.equal(evento.dica,false);
  assert.match(resolucao,/19 cm/);
  assert.deepEqual(a.historico(),[evento]);
  assert.equal(abrir().retomar().progresso.escolha,'E');
});

test('material incompleto, apoio de outra ocorrência e lote revogado fecham o fluxo',()=>{
  const {abrir,banco,mapa,acessos} = bancada(), a = abrir();
  banco.lerQuestao = (...args) => ({...fonte.lerQuestao(...args),opcoes:[]});
  assert.throws(()=>a.iniciar(cinco));
  assert.equal(mapa.size,0);
  banco.lerQuestao = fonte.lerQuestao;
  const t = a.iniciar(cinco).progresso.tentativa;
  banco.lerApoio = (...args) => ({...fonte.lerApoio(...args),ref:hold});
  assert.throws(()=>a.pedirDica(t));
  assert.equal(a.selecionar(t,'E').dica,false);
  const antes = [...mapa];
  banco.autorizar = ref => ({...fonte.autorizar(ref),versaoLote:'outro'});
  assert.throws(()=>a.confirmar(t));
  assert.equal(abrir().retomar(),null);
  assert.deepEqual([...mapa],antes);
  assert.deepEqual(acessos,[]);
  banco.autorizar = fonte.autorizar;
  assert.equal(a.confirmar(t).resolucao,null);
  assert.equal(abrir().historico().length,1);
});

test('mudança em outra aba e falha ao persistir não liberam explicação',()=>{
  const {abrir,armazenamento,acessos} = bancada();
  const a = abrir(), b = abrir();
  const t = a.iniciar(cinco).progresso.tentativa;
  a.selecionar(t,'E');
  b.retomar();
  b.selecionar(t,'B');
  assert.throws(()=>a.confirmar(t));
  armazenamento.setItem = ()=>{ throw Error('sem espaço'); };
  assert.throws(()=>b.confirmar(t));
  assert.deepEqual(b.historico(),[]);
  assert.equal(acessos.includes('resolucao'),false);
});

test('V22 permanece separada, sem substituir ou promover o histórico antigo',()=>{
  const {abrir,mapa} = bancada();
  const chave = 'prepara-convidado-v2:estudo';
  const anterior = {v:1,filters:{area:'Todas',skill:'Todos'},events:[],
    run:{id:'qa',ids:['chance-1'],index:0,selected:3,phase:'question',paused:true,extra:false}};
  const salvo = JSON.stringify({versao:2,valor:anterior});
  mapa.set(chave,salvo);
  const a = abrir({estudo:()=>({disponivel:true,valor:anterior})});
  assert.equal(a.legado().escolha,'D');
  assert.equal(a.retomar(),null);
  const t = a.iniciar(cinco).progresso.tentativa;
  a.selecionar(t,'E');
  a.confirmar(t);
  assert.equal(mapa.get(chave),salvo);
  assert.equal(a.legado().rodada.paused,true);
  assert.equal(a.historico().length,1);
});
