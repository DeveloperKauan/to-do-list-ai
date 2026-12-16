// Vetores artificiais só para regressão numérica. Não medem acurácia no Enem.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {edicoes, janela, congelar} from '../pesquisa/tri/estimador.mjs';
import {registrar, avaliar, registrarPainel, compararPainel} from '../pesquisa/tri/backtest.mjs';

const digest = s=>createHash('sha256').update(s).digest('hex');
const base = 'A'.repeat(22)+'B'.repeat(22);
function plano(ano=2023,area='MT') {
  const {dia,corte} = janela(ano,area,'gabarito');
  return {ano, area, fase:'gabarito', historico:{
    area, ate:2019, publicadoEm:'2020-01-01', fonteSha256:digest('agregado'),
    regraSha256:digest('descritor'), origemPerfis:'projecao_cega',
    curva:[{validas:44, acertos:22, n:100, media:500}],
    perfis:[{perfil:'x',a:1,b:0,c:0},{perfil:'y',a:2,b:0,c:.1}]
  }, cadernos:[{caderno:dia===2 ? 5 : 1, idioma:area==='LC' ? 'en' : null,
    provaSha256:digest('caderno'), perfis:[...Array(44).fill('x'),null],
    gabarito:{publicadoEm:corte,sha256:digest('chave'),chave:'A'.repeat(44)+'-'}}]};
}
const entrada = (p, respostas=base+'?')=>({ano:p.ano, area:p.area, caderno:p.cadernos[0].caderno,
  idioma:p.cadernos[0].idioma, respostas});
const alvo = (p,linhas)=>({ano:p.ano,area:p.area, publicadoEm:'2026-09-01',
  arquivoSha256:digest('fonte externa'), linhasSha256:digest(linhas.join('\n')+'\n')});
const linhas = (p, casos)=>casos.map(([nota,n,respostas])=>JSON.stringify({...entrada(p,respostas),nota,n}));
const testar = (p,l)=>avaliar(p,registrar(p).selo,alvo(p,l),l);

test('TRI: cinco edições, quatro áreas, dois cortes; gabarito 2025 muda de dia', ()=>{
  assert.deepEqual(edicoes,[2021,2022,2023,2024,2025]);
  for (const ano of edicoes) for (const area of ['CN','MT','LC','CH']) {
    const p = plano(ano,area);
    const {janela:j} = registrar(p);
    assert.equal(j.prova,janela(ano,area,'prova').corte);
    assert.ok(j.prova < j.corte);
  }
  assert.equal(janela(2025,'CH','gabarito').corte,'2025-11-13');
  assert.equal(janela(2025,'CN','gabarito').corte,'2025-11-19');
  assert.throws(()=>janela(2026,'MT','prova'));
  assert.throws(()=>janela(2025,'redacao','prova'));
});

test('TRI: nenhuma chave ou retificação futura na noite da prova', async ()=>{
  const p=plano();
  p.fase='prova';
  assert.throws(()=>registrar(p));
  p.cadernos[0].gabarito=null;
  assert.throws(()=>registrar(p)); // Perfis poderiam revelar anulações posteriores.
  p.cadernos[0].perfis=null;
  const r=await testar(p, linhas(p,[[500,40]]));
  assert.equal(r.semChave,40);
  assert.equal(r.geral.eap.cobertura,0);
  assert.equal(r.geral.eap.medidas,null);
  assert.deepEqual(r.porAcertos,[]);
  const outro=plano();
  outro.cadernos[0].gabarito.publicadoEm='2023-11-15';
  assert.throws(()=>registrar(outro));
});

test('TRI: sem rótulos de 2021–25 nem parâmetros de 2020 publicados depois do corte', ()=>{
  for (const alteracao of [{ate:2021, publicadoEm:'2022-03-01'}, {area:'LC'},
    {publicadoEm:'2023-11-12'},{publicadoEm:'2020-02-30'}, {notas:[]}, {fonteSha256:''}]) {
    const p=plano();
    Object.assign(p.historico,alteracao);
    assert.throws(()=>registrar(p));
  }
  for (const ano of [2021,2022]) {
    const p=plano(ano);
    Object.assign(p.historico,{ate:2020,origemPerfis:'inep_2020',publicadoEm:'2022-02-19'});
    if (ano===2021) assert.throws(()=>registrar(p));
    else assert.doesNotThrow(()=>registrar(p));
    p.historico.publicadoEm='2021-07-01';
    assert.throws(()=>registrar(p));
  }
});

test('TRI: EAP simétrico, extremos finitos e monotonicidade sem peso de anulação', ()=>{
  const p=plano(), m=congelar(p);
  const prever=s=>m.prever(entrada(p,s));
  const meio=prever(base+'A');
  assert.deepEqual(meio,prever(base+'?'));
  assert.equal(meio.acertos,22);
  assert.ok(Math.abs(meio.eap.nota-500)<1e-8);
  assert.equal(meio.eap.intervalo90[0]+meio.eap.intervalo90[1],1000);
  let anterior=-Infinity;
  for (let k=0;k<=44;k++) {
    const {eap}=prever('A'.repeat(k)+'B'.repeat(45-k));
    assert.ok(Number.isFinite(eap.nota) && eap.nota>anterior);
    anterior=eap.nota;
  }
  assert.equal(prever('*'.repeat(45)).acertos,0);
  assert.equal(prever('.'.repeat(45)).acertos,0);
  assert.equal(prever('?'.repeat(45)).motivo,'resposta_desconhecida');
});

test('TRI: dois padrões com 22 acertos diferem só no modelo por item', ()=>{
  const p=plano();
  p.cadernos[0].perfis.fill('y',0,22);
  const m=congelar(p);
  const a=m.prever(entrada(p)), b=m.prever(entrada(p,'B'.repeat(22)+'A'.repeat(23)));
  assert.equal(a.curva,b.curva);
  assert.notEqual(a.eap.nota,b.eap.nota);
  // Permutar os itens junto com as respostas preserva a estimativa.
  p.cadernos[0].perfis=[...p.cadernos[0].perfis.slice(0,44).reverse(),null];
  const espelho=congelar(p).prever(entrada(p));
  assert.ok(Math.abs(espelho.eap.nota-b.eap.nota)<1e-8);
});

test('TRI: valida língua, área, caderno, máscara e ausência de rótulo ou identificador', ()=>{
  const p=plano(2024,'LC'), m=congelar(p);
  for (const x of [{nota:600},{inscricao:'privado'},{ano:2023},{area:'CN'},{idioma:'es'},
    {idioma:null},{caderno:'1'},{caderno:7},{respostas:'A'.repeat(50)},{respostas:'Z'.repeat(45)}])
    assert.throws(()=>m.prever({...entrada(p),...x}));
  p.cadernos.push(structuredClone(p.cadernos[0]));
  assert.throws(()=>registrar(p));
  p.cadernos[1].idioma='es';
  assert.doesNotThrow(()=>registrar(p));
  p.cadernos[1].perfis[44]='x';
  assert.throws(()=>registrar(p));
  p.cadernos[1].perfis[44]=null;
  p.historico.perfis[0].c=1;
  assert.throws(()=>registrar(p));
});

test('TRI: sem histórico não inventa uma nota, sem perfil ainda pode haver curva', ()=>{
  const p=plano();
  p.cadernos[0].perfis=null;
  assert.deepEqual(congelar(p).prever(entrada(p)), {acertos:22,curva:500,eap:null,motivo:null});
  p.historico=null;
  assert.deepEqual(congelar(p).prever(entrada(p)), {acertos:22,curva:null,eap:null,motivo:null});
});

test('TRI: selo protege versão, curva e chave; rejeita alterações antes de ler os alvos', async ()=>{
  const p=plano(), m=congelar(p), selo=registrar(p).selo;
  const l=linhas(p,[[500,40]]);
  p.historico.curva[0].media=800;
  p.cadernos[0].gabarito.chave='C'.repeat(44)+'-';
  assert.equal(m.prever(entrada(p)).curva,500);
  assert.notEqual(registrar(p).selo,selo);
  async function* proibido() { assert.fail('abriu os alvos antes de conferir o selo'); }
  await assert.rejects(avaliar(p,selo,alvo(p,l),proibido()),/registro prévio/);
  await assert.rejects(avaliar(p,registrar(p).selo,{...alvo(p,l),ano:2024},l),/Origem/);
  await assert.rejects(avaliar(p,registrar(p).selo,alvo(p,l),[...l,...l]),/hash/);
});

test('TRI: métricas ponderadas, intervalo, pareamento, ausência e abstenções nos denominadores', async ()=>{
  const p=plano();
  const r=await testar(p,linhas(p,[[510,60],[470,40],[null,10],[650,50,'A'.repeat(45)],
    [300,30,'?'.repeat(45)]]));
  assert.equal(r.recebidas,190);
  assert.equal(r.semNota,10);
  assert.equal(r.incompletas,30);
  assert.equal(r.geral.n,180);
  assert.equal(r.geral.eap.n,150);
  assert.equal(r.geral.curva.abstencoes,80);
  assert.equal(r.geral.pareado.n,100);
  const s=r.geral.pareado.curva;
  assert.equal(s.mae,18);
  assert.equal(s.rmse,Math.sqrt(420));
  assert.equal(s.vies,6);
  assert.equal(s.erroAbsolutoP50,10);
  assert.equal(s.erroAbsolutoP90,30);
  assert.equal(s.erroAbsolutoP95,30);
  assert.equal(r.geral.pareado.eap.coberturaIntervalo90,1);
  assert.ok(Math.abs(r.geral.pareado.deltaMae)<1e-8);
  assert.deepEqual(r.porAcertos.map(x=>x.acertos),[22,44]);
  assert.ok(!JSON.stringify(r).includes(base));
});

test('TRI: recorte pequeno, resposta malformada ou coluna pessoal não geram métricas indevidas', async ()=>{
  const p=plano();
  const r=await testar(p,linhas(p,[[510,1]]));
  assert.equal(r.porAcertos,null);
  assert.equal(r.geral.curva.medidas,null);
  assert.equal(r.geral.pareado.deltaMae,null);
  for (const l of [[],['{x'],linhas(p,[[500,0]]),linhas(p,[[1501,1]]),
    [JSON.stringify({...entrada(p),nome:'teste',nota:500,n:1})]]) await assert.rejects(testar(p,l));
});

test('TRI: executáveis não imprimem dados pessoais nem aceitam chave de teste como oficial', ()=>{
  const exec=(script,args,input)=>spawnSync(process.execPath,
    ['pesquisa/tri/'+script+'.mjs',...args],{encoding:'utf8',input});
  const calendario=exec('rodar',['janelas'],'');
  assert.equal(calendario.status,0);
  assert.equal(JSON.parse(calendario.stdout).length,20);
  const falha=exec('conferir-2023',[],JSON.stringify(Array(90).fill('Z')));
  assert.notEqual(falha.status,0);
  assert.equal(falha.stdout,'');
  assert.ok(!falha.stderr.includes('Z'));
});

test('TRI: painel bloqueia a média que esconde área vazia, ano ausente ou versão não observada', async ()=>{
  const planos=edicoes.flatMap(ano=>['LC','CH','MT','CN'].map(area=>{
    const p=plano(ano,area);
    const t=p.cadernos[0];
    p.cadernos=Array.from({length:4},(_,i)=>i).flatMap(i=>
      (area==='LC' ? ['en','es'] : [null]).map(idioma=>({...t,caderno:t.caderno+i,idioma})));
    return p;
  }));
  const {selo}=registrarPainel(planos);
  assert.throws(()=>registrarPainel(planos.slice(1)));
  assert.throws(()=>registrarPainel([...planos.slice(1),planos[1]]));
  const relatorios=await Promise.all(planos.map(p=>testar(p,p.cadernos.map(t=>
    JSON.stringify({...entrada(p),caderno:t.caderno,idioma:t.idioma,n:30,nota:500})))));
  assert.equal(compararPainel(planos,selo,relatorios).conclusao,'nao_superou_a_curva_em_todos');
  assert.throws(()=>compararPainel(planos,selo,relatorios.slice(1)));
  relatorios[0]=await testar(planos[0],linhas(planos[0],[[500,40]]));
  assert.equal(compararPainel(planos,selo,relatorios).conclusao,'inconclusivo');
  planos[1].historico.curva[0].media=430;
  assert.throws(()=>compararPainel(planos,selo,relatorios));
});
