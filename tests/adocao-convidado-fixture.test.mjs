import test from 'node:test';
import assert from 'node:assert/strict';
import {proporAdocaoConvidadoFixture as propor,selarPreimagemAdocaoFixture as selar} from '../motor/adocao-convidado-fixture.mjs';
import {DIAS_PLANO} from '../prepara/plano-semanal.js';

const u=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const fonteFixture={revisao:'demo-ficticia-v1',ids:['fx-1','fx-2']};
const vazio=()=>({revisao:0,plano:null,marcacoes:[],adocoes:[]});
const plano=(objetivo='ENEM',minutos=0)=>({versao:1,objetivo,
  semana:DIAS_PLANO.map((dia,i)=>({dia,minutos:i===0?minutos:0}))});
const marca=(n=101,itemId='fx-1')=>({historicoId:u(n),itemId,demoRevisao:fonteFixture.revisao});
const pedido=(n=1,revisaoEsperada=0)=>({operacaoId:u(n),revisaoEsperada,
  plano:plano(),marcacoes:[marca()]});
const entrada=(contaConfirmada=vazio(),p=pedido(),origemAutorizada=u(201))=>
  ({fonteFixture,contaConfirmada,origemAutorizada,pedido:p});
const copiar=x=>structuredClone(x);
const rejeitar=(r,estado)=>assert.deepEqual(r,{estado,proposta:null,registroAdocao:null});

test('proposta nova preserva plano de sete zeros e só marcações autorais não verificadas',()=>{
  const args=entrada(),antes=copiar(args);
  const r=propor(args);
  assert.deepEqual(args,antes);
  assert.equal(r.estado,'proposta');
  assert.deepEqual(r.registroAdocao,{operacaoId:u(1),revisao:1});
  assert.deepEqual(r.proposta.plano,plano());
  assert.deepEqual(r.proposta.marcacoes,[{...marca(),proveniencia:'autoral_local_nao_verificada'}]);
  assert.deepEqual(Object.keys(r.proposta),['revisao','plano','marcacoes','adocoes']);
  assert.equal(r.proposta.adocoes[0].preimagemSha256.length,64);
  assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.proposta)&&Object.isFrozen(r.proposta.marcacoes[0]));
  assert.doesNotMatch(JSON.stringify(r),/"(?:acertou|correcao|resposta|alternativa|recibo|dono|token|digest|nota|evento)"\s*:/);
});

test('replay canônico de mesma operação não repropõe; mudança no conteúdo ou concessão conflita',()=>{
  const p=pedido();p.marcacoes.push(marca(102,'fx-2'));
  const r=propor(entrada(vazio(),p)),conta=r.proposta;
  const retry=copiar(p);retry.marcacoes.reverse();retry.plano.semana.reverse();
  const repetida=propor(entrada(conta,retry));
  assert.deepEqual(repetida,{estado:'ja_registrada_no_snapshot',proposta:null,registroAdocao:r.registroAdocao});
  const mudancas=[q=>q.plano.semana[0].minutos=42,q=>q.marcacoes[0].itemId='fx-2',
    q=>q.revisaoEsperada=1];
  for(const mudar of mudancas){
    const q=copiar(p);mudar(q);
    rejeitar(propor(entrada(conta,q)),'operacao_conflitante');
  }
  rejeitar(propor(entrada(conta,p,u(202))),'operacao_conflitante');
  rejeitar(propor(entrada(conta,pedido(2,1))),'origem_ja_adotada');
  const editada={...copiar(conta),revisao:2,plano:plano('Fuvest',10)};
  assert.deepEqual(propor(entrada(editada,retry)),repetida);
  assert.deepEqual(editada.plano,plano('Fuvest',10));
  assert.equal(conta.adocoes.length,1);
});

test('conta existente nunca perde o plano atual; preserva marcações e dedup por ID',()=>{
  const a=propor(entrada()).proposta;
  const p=pedido(2,1);p.plano=null;p.marcacoes.push(marca(102,'fx-2'));
  const r=propor(entrada(a,p,u(202)));
  assert.equal(r.estado,'proposta');
  assert.equal(r.proposta.revisao,2);
  assert.deepEqual(r.proposta.plano,a.plano);
  assert.deepEqual(r.proposta.adocoes[0],a.adocoes[0]);
  assert.deepEqual(r.proposta.marcacoes,[a.marcacoes[0],{...marca(102,'fx-2'),proveniencia:'autoral_local_nao_verificada'}]);
  assert.equal(a.marcacoes.length,1);
  const igual=pedido(3,2);igual.plano=plano();
  assert.equal(propor(entrada(r.proposta,igual,u(203))).estado,'proposta');
});

test('conflitos de plano, registro e revisão não retornam substituição parcial',()=>{
  const a=propor(entrada()).proposta,antes=copiar(a);
  const p=pedido(2,1);p.plano=plano('Fuvest',40);p.marcacoes.push(marca(102));
  rejeitar(propor(entrada(a,p,u(202))),'plano_conflitante');
  p.plano=null;p.marcacoes[0]=marca(101,'fx-2');
  rejeitar(propor(entrada(a,p,u(202))),'historico_conflitante');
  p.revisaoEsperada=0;
  rejeitar(propor(entrada(a,p,u(202))),'revisao_conflitante');
  assert.deepEqual(a,antes);
});

test('não transforma ausência do plano em semana zero nem cria registro para lote vazio',()=>{
  const p=pedido();p.plano=null;p.marcacoes=[];
  rejeitar(propor(entrada(vazio(),p)),'sem_dados');
  p.marcacoes=[marca()];
  assert.equal(propor(entrada(vazio(),p)).proposta.plano,null);
  p.plano=plano();p.marcacoes=[];
  assert.deepEqual(propor(entrada(vazio(),p)).proposta.plano,plano());
});

test('pedido rejeita dono, HMAC, recibo, alternativa, correção, texto e credenciais em qualquer nível',()=>{
  const extras=['dono','titular','recibo','hmac','digest','token','resposta','alternativa','choice',
    'acertou','nota','essay','notes','drafts','anexo','origemAutorizada','credencial','data','tempo'];
  for(const k of extras){
    for(const ponto of ['pedido','marca','plano']){
      const e=entrada();const o=ponto==='pedido'?e.pedido:ponto==='marca'?e.pedido.marcacoes[0]:e.pedido.plano;
      o[k]='valor-ficticio';
      assert.throws(()=>propor(e),TypeError);
    }
  }
  const top=entrada();top.dono=u(301);assert.throws(()=>propor(top),TypeError);
  const c=entrada();c.contaConfirmada.dono=u(301);assert.throws(()=>propor(c),TypeError);
});

test('IDs inválidos, legado sem id/pin, revisão estranha, item não permitido ou duplicado falham',()=>{
  const alterar=[
    p=>delete p.marcacoes[0].historicoId,
    p=>delete p.marcacoes[0].demoRevisao,
    p=>p.marcacoes[0].historicoId='aleatorio',
    p=>p.marcacoes[0].itemId='oficial-indevido',
    p=>p.marcacoes[0].demoRevisao='outro-v1',
    p=>p.marcacoes.push({...p.marcacoes[0]}),
    p=>p.marcacoes.length=3,
    p=>p.marcacoes.propriedade='extra',
    p=>p.operacaoId='invalido',
    p=>p.revisaoEsperada=-1,
    p=>p.plano.semana.length=8,
    p=>p.plano.semana[0].minutos=1441,
    p=>p.marcacoes=null
  ];
  // null no plano é legítimo; sozinho não pode causar recusa.
  for(const mudar of alterar){
    const e=entrada();mudar(e.pedido);assert.throws(()=>propor(e),TypeError);
  }
  let lido=false;
  const e=entrada();Object.defineProperty(e.pedido.marcacoes[0],'itemId',{enumerable:true,get(){lido=true;return 'fx-1';}});
  assert.throws(()=>propor(e),TypeError);assert.equal(lido,false);
  const f=entrada();f.fonteFixture={...fonteFixture,ids:['fx-1','fx-1']};
  assert.throws(()=>propor(f),TypeError);
});

test('snapshot contraditório não ganha recuperação, e limites não deixam proposta parcial',()=>{
  const base=propor(entrada()).proposta;
  for(const mudar of [
    c=>c.marcacoes[0].proveniencia='oficial',
    c=>c.adocoes[0].preimagemSha256='invalid',
    c=>c.adocoes[0].revisao=2,
    c=>c.adocoes.push({...c.adocoes[0]}),
    c=>c.marcacoes.push({...c.marcacoes[0]})
  ]){
    const c=copiar(base);mudar(c);assert.throws(()=>propor(entrada(c,pedido(2,1),u(202))),TypeError);
  }
  const grande=entrada();grande.pedido.marcacoes=Array.from({length:513},(_,i)=>marca(1000+i));
  assert.throws(()=>propor(grande),TypeError);
  const limite={...vazio(),revisao:Number.MAX_SAFE_INTEGER};
  rejeitar(propor(entrada(limite,pedido(2,limite.revisao),u(202))),'limite_bancada');
});

test('contrato de CAS exige confirmação fora do planejador; dois snapshots não são dois commits',()=>{
  // Bancada em memória: simula exclusivamente o chamador que compara revisão
  // antes de instalar uma proposta, não autenticação, banco ou rede reais.
  let primaria=vazio(),commits=0;
  const p=pedido(),q=pedido(2);q.marcacoes=[marca(102,'fx-2')];
  const a=propor(entrada(primaria,p,u(201))),b=propor(entrada(primaria,q,u(202)));
  assert.equal(a.estado,'proposta');assert.equal(b.estado,'proposta');
  assert.equal(primaria.revisao,0);assert.equal(commits,0);
  const confirmar=(r,rev)=>{
    if(r.estado!=='proposta'||primaria.revisao!==rev) return false;
    primaria=copiar(r.proposta);commits++;return true;
  };
  assert.ok(confirmar(a,0));
  assert.equal(confirmar(b,0),false);
  rejeitar(propor(entrada(primaria,q,u(202))),'revisao_conflitante');
  assert.equal(propor(entrada(primaria,p,u(201))).estado,'ja_registrada_no_snapshot');
  assert.equal(commits,1);assert.equal(primaria.marcacoes.length,1);
});

test('prova de titular e consumo global são gates explícitos do chamador',()=>{
  const A=vazio(),B=vazio(),p=pedido(),id=u(201);
  // Contraexemplo deliberado: sem autoridade externa, a função pura não
  // consegue distinguir snapshots vazios de dois titulares.
  assert.equal(propor(entrada(A,p,id)).estado,'proposta');
  assert.equal(propor(entrada(B,p,id)).estado,'proposta');
  // Uma concessão fictícia já vinculada deve ser recusada antes da projeção
  // para outro titular. Não confundir este stub de teste com auth/DB reais.
  const autorizada=Object.freeze({titular:'fx-A',concessao:id});
  const chamar=(titular,conta,pedido,concessao)=>
    titular===autorizada.titular&&concessao===autorizada.concessao?
      propor(entrada(conta,pedido,concessao)):null;
  assert.equal(chamar('fx-B',B,p,id),null);
  assert.equal(chamar('fx-A',A,p,id).estado,'proposta');
  assert.deepEqual(B,vazio());
});

test('selo puro e proposta usam a mesma normalização, sem conta ou conteúdo na saída',()=>{
  const p=pedido();p.marcacoes.push(marca(102,'fx-2'));
  const origemAutorizada=u(201);
  const selo=selar({fonteFixture,origemAutorizada,pedido:p});
  const r=propor(entrada(vazio(),p,origemAutorizada));
  assert.deepEqual(selo,{operacaoId:p.operacaoId,preimagemSha256:r.proposta.adocoes[0].preimagemSha256});
  const q=copiar(p);q.marcacoes.reverse();q.plano.semana.reverse();
  assert.deepEqual(selar({fonteFixture,origemAutorizada,pedido:q}),selo);
  q.plano=null;q.marcacoes=[];
  assert.notEqual(selar({fonteFixture,origemAutorizada,pedido:q}).preimagemSha256,selo.preimagemSha256);
  assert.throws(()=>selar({fonteFixture,origemAutorizada,pedido:p,dono:u(301)}),TypeError);
  q.dono=u(301);
  assert.throws(()=>selar({fonteFixture,origemAutorizada,pedido:q}),TypeError);
});
