import test from 'node:test';
import assert from 'node:assert/strict';
import {proporBlocoTreino,revalidarPropostaTreino,verificarAberturaBloco} from '../motor/plano-inicio-treino.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {abrirTentativasComTreinoEfemeras} from '../servidor/tentativas.mjs';
import {validarPlanoSemanal,DIAS_PLANO} from '../prepara/plano-semanal.js';
import {dados,fonte} from './fonte-ficticia.mjs';

const lote='fixture-plano-inicio-v1',trilha=dados[0].trilhas[0];
const registro=(id,ocorrencia,prova,edicao,segundos,extra={})=>({
  ...dados[0],id:'fixture-'+id,ocorrencia:'fixture-'+ocorrencia,prova,edicao,anoAplicacao:edicao,segundos,
  origem:'FIXTURE',classificacao:'revisada',fonteCorrecao:'https://example.invalid/fixture',solucao:'SENTINELA PRIVADA',...extra
});
const registros=[
  registro('e1','e1-a','ENEM',2025,300),registro('e1','e1-b','ENEM',2025,420),
  registro('e2','e2','ENEM',2025,600),registro('e3','e3','ENEM',2025,240),
  registro('e4','e4','ENEM',2024,180),
  registro('p1','p1','Provão Paulista',2026,300),registro('f1','f1','Fuvest',2027,240),
  registro('u1','u1','Unicamp',2027,300),registro('u2','u2','Unesp',2027,300),
  registro('vetado','vetado-ok','ENEM',2025,60),registro('vetado','vetado-anulado','ENEM',2024,60,{correcao:'anulada'}),
  registro('multi','multi','ENEM',2025,60,{trilhas:[trilha,{...trilha,assunto:'Outra'}]}),
  registro('pend','pend','ENEM',2025,60,{correcao:'pendente'})
];
const itens=prepararLote(registros,fonte).itensDaSessao();
const pref=(objetivo,n)=>validarPlanoSemanal({versao:1,objetivo,semana:DIAS_PLANO.map(dia=>({dia,minutos:n}))});
const escolha=(prova='ENEM',edicao=2025,minutos=15,dia='seg')=>({prova,edicao,minutos,dia,trilha:{...trilha}});
const base=(extra={})=>({preferencia:pref('ENEM',25),escolha:escolha(),lote,itens,vistosAntes:[],autorizarUso:()=>true,...extra});
const revalidar=(p,extra={})=>revalidarPropostaTreino({proposta:p,preferencia:pref('ENEM',25),lote,itens,vistosAntes:[],autorizarUso:()=>true,...extra});
const abrir=(p,ref,extra={})=>verificarAberturaBloco({loteCongelado:p.lote,loteAtual:lote,plano:p.plano,
  referencia:ref,itens,autorizarUso:()=>true,...extra});

test('usar orçamento explícito, edição/trilha e ID canônico; não exportar chave nem prometer quantidade',()=>{
  const chamadas=[];
  const p=proporBlocoTreino(base({autorizarUso:r=>{chamadas.push(r);return true}}));
  assert.equal(p.estado,'proposta');
  assert.deepEqual(p.plano,{prova:'ENEM',edicao:2025,trilha,segundos:900});
  assert.deepEqual(p.ordem,[
    {id:'fixture-e1',versao:'v1',ocorrencia:'fixture-e1-a',segundos:420},
    {id:'fixture-e3',versao:'v1',ocorrencia:'fixture-e3',segundos:240}
  ]);
  assert.equal(p.estimativaSegundos,660);
  assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.ordem)&&Object.isFrozen(p.ordem[0]));
  const serial=JSON.stringify(p);
  for(const s of ['gabarito','SENTINELA PRIVADA','resolucao','correcao','enunciado','fixture-vetado','fixture-e4'])assert.ok(!serial.includes(s),s);
  for(const ref of p.ordem)for(const uso of ['treino','resultado'])
    assert.ok(chamadas.some(c=>c.lote===lote&&c.id===ref.id&&c.versao===ref.versao&&c.ocorrencia===ref.ocorrencia&&c.uso===uso));
});
test('cada prova/edição explícita, sem fallback para outro vestibular ou ano',()=>{
  for(const [prova,edicao,id] of [['ENEM',2024,'e4'],['Provão Paulista',2026,'p1'],['Fuvest',2027,'f1'],['Unicamp',2027,'u1'],['Unesp',2027,'u2']]){
    const p=proporBlocoTreino(base({preferencia:pref('Vestibulares',25),escolha:escolha(prova,edicao,5)}));
    assert.equal(p.estado,'proposta');assert.equal(p.plano.prova,prova);assert.equal(p.plano.edicao,edicao);
    assert.deepEqual(p.ordem.map(x=>x.id),['fixture-'+id]);
  }
  assert.equal(proporBlocoTreino(base({escolha:escolha('ENEM',2023)})).motivo,'sem_atividade_elegivel');
  assert.equal(proporBlocoTreino(base({preferencia:pref('Fuvest',40)})).motivo,'objetivo_divergente');
  assert.equal(proporBlocoTreino(base({escolha:escolha('Vestibulares',2025)})).motivo,'escolha_invalida');
});
test('zero/ausência/inconclusivo, teto/tempo insuficiente e história não viram início nem novidade',()=>{
  let n=0;const g=()=>{n++;return true};
  for(const [extra,motivo] of [
    [{preferencia:null},'sem_preferencia'],
    [{preferencia:{versao:1,objetivo:'ENEM',semana:[]}},'preferencia_invalida'],
    [{preferencia:pref('ENEM',0)},'sem_tempo_planejado'],
    [{preferencia:pref('ENEM',10)},'duracao_acima_preferencia'],
    [{escolha:escolha('ENEM',2025,61)},'escolha_invalida']
  ])assert.equal(proporBlocoTreino(base({...extra,autorizarUso:g})).motivo,motivo);
  assert.equal(n,0);
  const baixo=proporBlocoTreino(base({escolha:escolha('ENEM',2025,1)}));
  assert.deepEqual(baixo,{estado:'abstencao',motivo:'tempo_insuficiente',segundosNecessarios:240});
  const vistos=proporBlocoTreino(base({vistosAntes:['fixture-e1','fixture-e2','fixture-e3']}));
  assert.equal(vistos.motivo,'sem_atividade_elegivel');
  assert.equal(proporBlocoTreino(base({vistosAntes:null})).motivo,'contexto_invalido');
});
test('decisão por ocorrência e uso, não herdar da variante; autoridade inconclusiva ou recorte malformado recusados',()=>{
  const variante=proporBlocoTreino(base({autorizarUso:r=>r.ocorrencia!=='fixture-e1-a'}));
  assert.equal(variante.ordem[0].ocorrencia,'fixture-e1-b');
  assert.equal(proporBlocoTreino(base({autorizarUso:r=>r.uso==='treino'})).motivo,'sem_atividade_elegivel');
  assert.equal(proporBlocoTreino(base({autorizarUso:()=>Promise.resolve(true)})).motivo,'autoridade_inconclusiva');
  assert.equal(proporBlocoTreino(base({autorizarUso:()=>{throw Error('inconclusiva')}})).motivo,'autoridade_inconclusiva');
  assert.equal(proporBlocoTreino(base({itens:Array(1)})).motivo,'recorte_invalido');
  assert.equal(proporBlocoTreino(base({itens:[...itens,itens[0]]})).motivo,'recorte_invalido');
});
test('limites do writer: no máximo vinte referências distintas no bloco e teto explícito de uma hora',()=>{
  const muitos=prepararLote(Array.from({length:23},(_,i)=>registro('limite-'+i,'limite-'+i,'ENEM',2025,1)),fonte).itensDaSessao();
  const p=proporBlocoTreino(base({preferencia:pref('ENEM',1440),escolha:escolha('ENEM',2025,60),itens:muitos}));
  assert.equal(p.plano.segundos,3600);assert.equal(p.ordem.length,20);assert.equal(p.estimativaSegundos,20);
  assert.equal(new Set(p.ordem.map(r=>r.id)).size,20);
  assert.deepEqual(p.ordem.map(r=>r.id),Array.from({length:20},(_,i)=>'fixture-limite-'+i));
  assert.equal(proporBlocoTreino(base({preferencia:pref('ENEM',1440),escolha:escolha('ENEM',2025,61),itens:muitos})).motivo,'escolha_invalida');
});
test('revalidar fotografia exata antes de commit e cada abertura; não substituir por revisão nova',()=>{
  const p=proporBlocoTreino(base()),r=revalidar(p);
  assert.deepEqual(r,{estado:'compativel_para_commit',lote,plano:p.plano,ordem:p.ordem});
  assert.equal(revalidar(p,{preferencia:pref('ENEM',40)}).estado,'reconfirmar');
  assert.equal(revalidar(p,{lote:'fixture-outro-lote'}).motivo,'lote_mudou');
  const novo=revalidar(p,{autorizarUso:r=>r.id!=='fixture-e1'});
  assert.equal(novo.estado,'reconfirmar');assert.ok(!Object.hasOwn(novo,'ordem'));
  const alterada=structuredClone(p);alterada.ordem[0].ocorrencia='fixture-e1-b';
  assert.equal(revalidar(alterada).estado,'reconfirmar');
  const ref=p.ordem[0];
  assert.deepEqual(abrir(p,ref),{estado:'disponivel'});
  assert.equal(abrir(p,ref,{autorizarUso:r=>r.uso==='treino'}).motivo,'ocorrencia_indisponivel');
  assert.equal(abrir(p,ref,{loteAtual:'novo'}).motivo,'lote_mudou');
  assert.equal(abrir(p,{...ref,versao:'v2'}).estado,'indisponivel');
  assert.equal(abrir(p,{...ref,segundos:ref.segundos-1}).estado,'indisponivel');
});
test('writer efêmero real: X inicia só após revalidação, Y não altera A, B começa após concluir A',()=>{
  const x=proporBlocoTreino(base()),a=revalidar(x);
  const yArg=base({preferencia:pref('Provão Paulista',40),escolha:escolha('Provão Paulista',2026,20)});
  const y=proporBlocoTreino(yArg);
  const b=revalidarPropostaTreino({proposta:y,preferencia:yArg.preferencia,lote,itens,vistosAntes:[],autorizarUso:()=>true});
  const db=abrirTentativasComTreinoEfemeras(),dono='fixture-aluno',ms=1000;
  try{
    assert.equal(db.consultarRetomadaTreino(dono),null); // proposta nunca grava
    const inicio=db.iniciarTreino(dono,'op-a',a.lote,a.plano,a.ordem,ms);
    assert.equal(inicio.situacao,'iniciada');const id=inicio.treino.treinoId;
    const conflito=db.iniciarTreino(dono,'op-b',b.lote,b.plano,b.ordem,ms+1);
    assert.equal(conflito.situacao,'treino_existente');assert.equal(conflito.treino.treinoId,id);
    assert.deepEqual(db.consultarRetomadaTreino(dono).treino.plano,a.plano);
    const ref0=a.ordem[0];
    assert.equal(abrir(x,ref0,{autorizarUso:()=>false}).estado,'indisponivel');
    assert.equal(db.consultarTreino(dono,id).atual.recibo,null);
    for(let i=0;i<a.ordem.length;i++){
      const antes=db.consultarTreino(dono,id),ref={id:antes.atual.id,versao:antes.atual.versao,ocorrencia:antes.atual.ocorrencia,segundos:antes.atual.segundos};
      assert.deepEqual(antes.plano,a.plano);assert.deepEqual(abrir(x,ref),{estado:'disponivel'});
      const aberta=db.abrirAtividadeTreino(dono,id,i,'abrir-'+i,ms+10+i*10);
      assert.equal(aberta.situacao,'aberta');
      const pulo=db.terminarAtividadeTreino(dono,id,i,aberta.recibo,'pulo-'+i,'pulo',ms+11+i*10);
      assert.equal(pulo.situacao,'confirmada');
      assert.equal(pulo.treino.resumo.erros,0);assert.equal(pulo.treino.resumo.puladas,i+1);
    }
    const fim=db.consultarTreino(dono,id);
    assert.equal(fim.estado,'concluido');assert.deepEqual(fim.plano,a.plano);assert.equal(db.consultarRetomadaTreino(dono),null);
    const novo=db.iniciarTreino(dono,'op-b',b.lote,b.plano,b.ordem,ms+100);
    assert.equal(novo.situacao,'iniciada');assert.notEqual(novo.treino.treinoId,id);
    assert.deepEqual(novo.treino.plano,b.plano);
    assert.deepEqual(db.consultarTreino(dono,id),fim);
  }finally{db.fechar();}
});
