import test from 'node:test';
import assert from 'node:assert/strict';
import {criarExerciciosAutorais,selarExercicioAutoral} from '../motor/exercicio-autoral.mjs';
import {diagnosticar} from '../motor/aprendizado.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {criarCaderno,registrarTentativa, listarRevisoes} from '../motor/caderno.mjs';
import {dados,fonte} from './fonte-ficticia.mjs';

const s={prova:'enem',edicao:2026,matriz:'m-teste',versaoMatriz:1,competencia:'h-zero'};
const ex=(versao=1)=>({id:'autoral-x1',versao,escopo:s,papel:'pratica',
  fonte:{tipo:'autoral',licenca:'licenca-propria',credito:'Fonte sintética'},
  enunciado:'Questão fictícia sem aplicação.',
  opcoes:[{id:'a',texto:'Primeira',devolutiva:'Comentar apenas primeira.'},
    {id:'b',texto:'Segunda',devolutiva:'Comentar apenas segunda.'}],correta:'b'});
const agora='2026-12-16';
const contexto={ambiente:'treino',avaliacaoEmAndamento:false,hoje:agora};
const ref=({id,versao,escopo})=>({id,versao,escopo});
const recibo=(r,opcao='a')=>({tentativaId:'recibo-sintetico',id:r.id,versao:r.versao,opcao,chute:false});
const liberar=(e,publicarEm=agora)=>({sha256:selarExercicioAutoral(e),publicarEm,
  revisao:{registro:'rev-teste-'+e.versao,em:'2026-12-15'},
  direitos:{registro:'direitos-teste-'+e.versao,em:'2026-12-15'}});
const montar=(opts={})=>criarExerciciosAutorais({competencias:[s],exercicios:[ex()],...opts});

test('rascunho autoral nem sequer chega à abertura ou à correção',()=>{
  const e=ex(), r=ref(e), f=montar();
  assert.deepEqual(f.consultar(r,contexto),{estado:'sem_exercicio',exercicio:null});
  assert.deepEqual(f.devolverAposTentativaConfirmada(r,recibo(r),contexto),
    {estado:'sem_exercicio',devolutiva:null});
  assert.throws(()=>montar({exercicios:[{...e,correta:'a'}],liberacoes:[liberar(e)]}));
  assert.throws(()=>montar({exercicios:[{...e,fonte:{...e.fonte,tipo:'oficial'}}]}));
  assert.throws(()=>montar({liberacoes:[{...liberar(e),direitos:null}]}));
});

test('exercício revisado: leitura sem chave, só comentário escolhido após recibo e sem evento oficial',()=>{
  const e=ex(), r=ref(e), f=montar({liberacoes:[liberar(e)]});
  assert.equal(f.consultar(r,{...contexto,hoje:'2026-12-15'}).estado,'sem_exercicio');
  const {exercicio}=f.consultar(r,contexto);
  assert.deepEqual(exercicio.opcoes,[{id:'a',texto:'Primeira'},{id:'b',texto:'Segunda'}]);
  assert.doesNotMatch(JSON.stringify(exercicio),/correta|devolutiva|Coment|gabarito|parecer|oficial/);
  assert.throws(()=>f.devolverAposTentativaConfirmada(r,{opcao:'a'},contexto));
  assert.throws(()=>f.devolverAposTentativaConfirmada(r,{...recibo(r),versao:2},contexto));
  const d=f.devolverAposTentativaConfirmada(r,recibo(r),contexto);
  assert.deepEqual(d,{estado:'editorial',devolutiva:{texto:e.opcoes[0].devolutiva,
    acertou:false,tentativaId:'recibo-sintetico'}});
  assert.doesNotMatch(JSON.stringify(d),/segunda|gabarito|nota|evento|oficial/);
  assert.equal(f.devolverAposTentativaConfirmada(r,recibo(r,'b'),contexto).devolutiva.acertou,true);
  const evento={id:r.id,versao:'v1',ocorrencia:r.id,tentativaId:'sintetico',em:'2026-12-16T00:00:00Z',
    correcao:d.estado,acertou:d.devolutiva.acertou,ambiente:'treino',chute:false,dica:false};
  assert.throws(()=>registrarTentativa(criarCaderno(),evento),/Correção incompatível/);
  assert.throws(()=>registrarTentativa(criarCaderno(),{...evento,correcao:'oficial'}),/Correção incompatível/);
  const [foco]=diagnosticar([{...evento,correcao:'oficial',classificacao:'revisada',habilidade:'sintética'}],
    {agora:'2026-12-16T01:00:00Z',habilidades:['sintética']});
  assert.equal(foco.independentes,0);
});

test('treino em simulado não recebe apoio e exercício de revisão fica reservado',()=>{
  const e=ex(), r=ref(e), f=montar({liberacoes:[liberar(e)]});
  for (const c of [{...contexto,avaliacaoEmAndamento:true},{...contexto,ambiente:'simulado'}]) {
    assert.equal(f.consultar(r,c).estado,'apoio_bloqueado');
    assert.equal(f.devolverAposTentativaConfirmada(r,recibo(r),c).devolutiva,null);
  }
  assert.throws(()=>f.consultar(r,{...contexto,encerrado:true}));
  const reservado={...e,papel:'revisao_reservada'}, g=montar({exercicios:[reservado],liberacoes:[liberar(reservado)]});
  assert.equal(g.consultar(r,contexto).estado,'sem_exercicio');
  assert.equal(g.devolverAposTentativaConfirmada(r,recibo(r),contexto).devolutiva,null);
  assert.throws(()=>montar({exercicios:[reservado,ex(2)]}));
});

test('versão vigente obriga novo recibo e revogação não serve versão velha',()=>{
  const a=ex(),b=ex(2), c=ex(3);
  const la=liberar(a,'2026-12-16'),lb=liberar(b,'2026-12-17');
  const g=montar({exercicios:[a,b,c],liberacoes:[la,lb],revogados:[{sha256:lb.sha256,em:'2026-12-18'}]});
  assert.equal(g.consultar(ref(a),contexto).estado,'disponivel');
  assert.equal(g.consultar(ref(a),{...contexto,hoje:'2026-12-17'}).estado,'versao_atualizada');
  assert.equal(g.consultar(ref(b),{...contexto,hoje:'2026-12-17'}).estado,'disponivel');
  assert.equal(g.consultar(ref(b),{...contexto,hoje:'2026-12-18'}).estado,'sem_exercicio');
  assert.equal(g.consultar({...ref(a),escopo:{...s,edicao:2025}},contexto).estado,'sem_exercicio');
});

const oficial=dados[0];
const tentativa=r=>({id:r.id,versao:r.versao,ocorrencia:r.ocorrencia,ambiente:'treino',
  tentativaId:'oficial-teste',em:'2026-12-16T00:00:00Z',dica:false,chute:false});

test('lote não aceita acervo autoral pintado de oficial nem pendência promovida pelo adaptador',()=>{
  assert.throws(()=>prepararLote([{...oficial,id:'autoral-x',correcao:'oficial'}],fonte),/autoral/);
  assert.throws(()=>prepararLote([{...oficial,correcao:'editorial'}],fonte),/autoral/);
  const pen={...oficial,correcao:'pendente'};
  let chamadas=0;
  const adapter={...fonte, avaliar(){chamadas++;return {estado:'oficial',acertou:true,explicacao:'privado'};}};
  const retorno=prepararLote([pen],adapter).corrigir(tentativa(pen),'B');
  assert.equal(chamadas,0);
  assert.deepEqual(retorno.correcao,{estado:'pendente',acertou:null,explicacao:null});
  const c=registrarTentativa(criarCaderno(),retorno.evento);
  assert.equal(listarRevisoes(c).length,0);
});

test('nota do gabarito oficial não libera explicação não revisada nem selo que diverge',()=>{
  const naoRevisado={...oficial,resolucao:'pendente'};
  assert.deepEqual(prepararLote([naoRevisado],fonte).corrigir(tentativa(naoRevisado),'B').correcao,
    {estado:'oficial',acertou:true,explicacao:null});
  for (const correcao of [{estado:'editorial',acertou:true},{estado:'oficial',acertou:null}])
    assert.throws(()=>prepararLote([oficial],{...fonte,avaliar:()=>correcao}).corrigir(tentativa(oficial),'B'),
      /incompatível/);
  let chamadas=0;
  const lote=prepararLote([oficial],{...fonte,avaliar(...a){chamadas++;return fonte.avaliar(...a);}});
  assert.throws(()=>lote.corrigir({...tentativa(oficial),ambiente:'simulado'},'B'));
  assert.equal(chamadas,0);
});
