import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAVE_PLANO_SEMANAL, OBJETIVOS_PLANO, DIAS_PLANO, validarPlanoSemanal,
  lerPlano, salvarPlano } from '../prepara/plano-semanal.js';

const chave = CHAVE_PLANO_SEMANAL;
const plano = (objetivo='ENEM', minutos=25) => ({
  versao:1,objetivo,
  semana:DIAS_PLANO.map((dia,i)=>({dia,minutos:i===0 ? minutos : 0})),
});
const canonico = p => JSON.stringify(validarPlanoSemanal(p));
const memoria = (inicial=[]) => {
  const dados = new Map(inicial), chamadas = [];
  let nGet=0;
  const controles={falharRead:()=>false,falharWrite:'nao',alterarEscrita:v=>v};
  return {
    dados,chamadas,controles,
    storage:{
      getItem(k) {
        chamadas.push(['get',k]);
        nGet++;
        if(controles.falharRead(nGet)) throw new Error('leitura indisponível');
        return dados.has(k) ? dados.get(k) : null;
      },
      setItem(k,v) {
        chamadas.push(['set',k,v]);
        if(controles.falharWrite==='antes') throw new Error('escrita indisponível');
        dados.set(k,controles.alterarEscrita(v));
        if(controles.falharWrite==='depois') throw new Error('erro pós-escrita');
      },
    },
  };
};
const somente = (m,acoes) => {
  assert.deepEqual(m.chamadas.map(([acao])=>acao),acoes);
  assert.ok(m.chamadas.every(([,k])=>k===chave));
};

test('enum da árvore, semana densa canônica, cópia profundamente imutável',()=>{
  assert.deepEqual(OBJETIVOS_PLANO,['Vestibulares','ENEM','Provão Paulista','Fuvest','Unicamp','Unesp']);
  assert.deepEqual(DIAS_PLANO,['seg','ter','qua','qui','sex','sab','dom']);
  assert.ok(Object.isFrozen(OBJETIVOS_PLANO)&&Object.isFrozen(DIAS_PLANO));
  const a=plano('Provão Paulista',40); a.semana.reverse();
  const b=validarPlanoSemanal(a);
  assert.deepEqual(b,plano('Provão Paulista',40));
  assert.notEqual(a,b); assert.notEqual(a.semana,b.semana); assert.notEqual(a.semana[6],b.semana[0]);
  assert.ok(Object.isFrozen(b)&&Object.isFrozen(b.semana)&&b.semana.every(Object.isFrozen));
  a.semana[6].minutos=7; assert.equal(b.semana[0].minutos,40);
  assert.throws(()=>{b.semana[0].minutos=9;}, TypeError);
  assert.deepEqual(Object.keys(b),['versao','objetivo','semana']);
  for(const o of OBJETIVOS_PLANO) assert.equal(validarPlanoSemanal(plano(o)).objetivo,o);
});

test('zero é escolha válida; máximo individual e total semanal derivados',()=>{
  const z=validarPlanoSemanal(plano('Vestibulares',0));
  assert.equal(z.semana.reduce((s,d)=>s+d.minutos,0),0);
  assert.equal(validarPlanoSemanal(plano('ENEM',-0)).semana[0].minutos,0);
  const superPlano=plano(); superPlano.semana.forEach(d=>{d.minutos=1440;});
  const v=validarPlanoSemanal(superPlano);
  assert.equal(v.semana.reduce((s,d)=>s+d.minutos,0),10080);
  assert.ok(!Object.hasOwn(v,'total')&&!Object.hasOwn(v,'segundos'));
});

test('vazio, tipos, limite, objetivo estranho e campos extras rejeitados sem inferência',()=>{
  const invalidar=mudar=>{
    const p=plano(); mudar(p);
    assert.throws(()=>validarPlanoSemanal(p),/Plano semanal inválido/);
  };
  for(const m of ['',null,undefined,'0',false,true,NaN,Infinity,-1,1.5,1441,Number.MAX_SAFE_INTEGER+1])
    invalidar(p=>{p.semana[0].minutos=m;});
  for(const o of ['',null,undefined,{},'Enem','Medicina','UFMG','Provão'])
    invalidar(p=>{p.objetivo=o;});
  invalidar(p=>{p.versao='1';});
  invalidar(p=>{p.versao=2;});
  invalidar(p=>{p.edicao=2026;});
  invalidar(p=>{p.prova='ENEM';});
  invalidar(p=>{p.tempoReal=25;});
  invalidar(p=>{p.semana[0].feito=true;});
  invalidar(p=>{p.semana[0].dia='segunda';});
  invalidar(p=>{p.semana[0].dia='ter';});
  invalidar(p=>{delete p.semana[3];});
  invalidar(p=>{p.semana.pop();});
  invalidar(p=>{p.semana.push({dia:'seg',minutos:0});});
  invalidar(p=>{p.semana.info='extra';});
  invalidar(p=>{p.semana[0][Symbol('extra')]=true;});
  let invocado=false;
  invalidar(p=>{Object.defineProperty(p.semana[0],'minutos',{get(){invocado=true;return 30;},enumerable:true});});
  assert.equal(invocado,false);
});

test('leitura separa ausente, válido normalizado e inconclusivo sem qualquer gravação',()=>{
  const m=memoria();
  assert.deepEqual(lerPlano(m.storage),{estado:'ausente',plano:null,erro:null});
  const a=plano('Fuvest',60); a.semana.reverse();
  const raw=JSON.stringify(a);m.dados.set(chave,raw);
  const v=lerPlano(m.storage);
  assert.deepEqual(v,{estado:'valido',plano:validarPlanoSemanal(a),erro:null});
  assert.equal(m.dados.get(chave),raw);
  for(const ruim of ['', '{', 'null','{}',JSON.stringify(plano('outro')),undefined,7]) {
    m.dados.set(chave,ruim);
    assert.deepEqual(lerPlano(m.storage),{estado:'inconclusivo',plano:null,erro:'formato'});
  }
  m.controles.falharRead=()=>true;
  assert.deepEqual(lerPlano(m.storage),{estado:'inconclusivo',plano:null,erro:'leitura'});
  assert.deepEqual(lerPlano(null),{estado:'inconclusivo',plano:null,erro:'leitura'});
  assert.ok(m.chamadas.every(([acao,k])=>acao==='get'&&k===chave));
});

test('salvar confirma bytes exatos em um setItem, sem migrate, retry ou remoção',()=>{
  const x=plano('ENEM',25), y=plano('Fuvest',40); y.semana.reverse();
  const m=memoria([[chave,canonico(x)]]);
  const salvo=salvarPlano(m.storage,y);
  assert.deepEqual(salvo,{estado:'salvo',ultimoConfirmado:validarPlanoSemanal(y),
    leituraAnterior:'valido',confirmacao:'confirmada',erro:null});
  somente(m,['get','set','get']);
  assert.equal(m.chamadas[1][2],canonico(y));
  assert.equal(m.dados.get(chave),canonico(y));
  assert.deepEqual(lerPlano(m.storage).plano,validarPlanoSemanal(y));
  assert.ok(Object.isFrozen(salvo)&&Object.isFrozen(salvo.ultimoConfirmado.semana));
  const vazio=memoria();
  const inicio=salvarPlano(vazio.storage,plano('Vestibulares',0));
  assert.equal(inicio.leituraAnterior,'ausente');
  assert.equal(inicio.estado,'salvo');
  somente(vazio,['get','set','get']);
});

test('invalidação ou primeira leitura inconclusiva não escreve nem apaga preferência anterior',()=>{
  const x=plano(),m=memoria([[chave,canonico(x)]]);
  const ruim=plano(); ruim.semana[0].minutos='';
  assert.deepEqual(salvarPlano(m.storage,ruim),{estado:'nao_salvo',ultimoConfirmado:validarPlanoSemanal(x),
    leituraAnterior:'valido',confirmacao:'sem_escrita',erro:'plano_invalido'});
  somente(m,['get']);assert.equal(m.dados.get(chave),canonico(x));
  const invalido=memoria([[chave,'dados malformados']]);
  assert.deepEqual(salvarPlano(invalido.storage,plano()),{estado:'nao_salvo',ultimoConfirmado:null,
    leituraAnterior:'inconclusivo',confirmacao:'sem_escrita',erro:'formato_anterior'});
  somente(invalido,['get']);assert.equal(invalido.dados.get(chave),'dados malformados');
  const falho=memoria([[chave,canonico(x)]]);falho.controles.falharRead=()=>true;
  assert.deepEqual(salvarPlano(falho.storage,plano('Unesp',60)),{estado:'nao_salvo',ultimoConfirmado:null,
    leituraAnterior:'inconclusivo',confirmacao:'sem_escrita',erro:'leitura_anterior'});
  somente(falho,['get']);
  assert.deepEqual(salvarPlano({getItem:()=>null},plano()),{estado:'nao_salvo',ultimoConfirmado:null,
    leituraAnterior:'ausente',confirmacao:'sem_escrita',erro:'escrita_indisponivel'});
});

test('falha de setItem antes/depois da gravação mantém só a última leitura confirmada',()=>{
  const x=plano('ENEM',25), y=plano('Fuvest',40);
  for(const ponto of ['antes','depois']) {
    const m=memoria([[chave,canonico(x)]]);m.controles.falharWrite=ponto;
    assert.deepEqual(salvarPlano(m.storage,y),{estado:'nao_salvo',ultimoConfirmado:validarPlanoSemanal(x),
      leituraAnterior:'valido',confirmacao:'inconclusiva',erro:'escrita'});
    somente(m,['get','set']);
    // O chamador não pode assumir rollback: storage simula erro pós-write.
    assert.equal(m.dados.get(chave),canonico(ponto==='antes'?x:y));
  }
});

test('releitura lançada ou divergente não confirma, não regrava; futura leitura pode ser outra',()=>{
  const x=plano('ENEM',25), y=plano('Fuvest',40), z=plano('Unesp',60);
  const m=memoria([[chave,canonico(x)]]);m.controles.falharRead=n=>n===2;
  assert.deepEqual(salvarPlano(m.storage,y),{estado:'nao_salvo',ultimoConfirmado:validarPlanoSemanal(x),
    leituraAnterior:'valido',confirmacao:'inconclusiva',erro:'releitura'});
  somente(m,['get','set','get']);assert.deepEqual(lerPlano(m.storage).plano,validarPlanoSemanal(y));
  for(const bytes of [canonico(z),canonico(y)+' ',null]) {
    const d=memoria([[chave,canonico(x)]]); d.controles.alterarEscrita=()=>bytes;
    assert.deepEqual(salvarPlano(d.storage,y),{estado:'nao_salvo',ultimoConfirmado:validarPlanoSemanal(x),
      leituraAnterior:'valido',confirmacao:'inconclusiva',erro:'releitura_divergente'});
    somente(d,['get','set','get']);assert.equal(d.dados.get(chave),bytes);
  }
});

test('mesmo storage injetado, namespace isolado; editar/salvar B nunca toca treino A ou demo',()=>{
  const treinoA=Object.freeze({treinoId:'fixture-A',recibo:'fixture-r1',cursor:1,segundos:1500});
  // Chaves sentinelas sintéticas; não são APIs, contas ou esquemas de progresso.
  const treinoKey='treino:sentinela';
  const estadoKey='prepara:preview:1';
  const estadoA='{"goal":"ENEM","run":[1],"drafts":{"x":2}}';
  const primeira=memoria([[treinoKey,JSON.stringify(treinoA)],[estadoKey,estadoA]]);
  const segunda=memoria([[chave,canonico(plano('Unicamp',15))]]);
  assert.equal(lerPlano(primeira.storage).estado,'ausente');
  somente(primeira,['get']); // goal legado NÃO é migração
  const rascunho=plano('ENEM',25); rascunho.semana[0].minutos=40;
  assert.equal(primeira.dados.has(chave),false);
  const b=salvarPlano(primeira.storage,rascunho);
  assert.equal(b.estado,'salvo');
  assert.equal(primeira.dados.get(treinoKey),JSON.stringify(treinoA));
  assert.equal(primeira.dados.get(estadoKey),estadoA);
  assert.equal(segunda.chamadas.length,0);
  assert.equal(lerPlano(segunda.storage).plano.objetivo,'Unicamp');
  somente(primeira,['get','get','set','get']);
});
