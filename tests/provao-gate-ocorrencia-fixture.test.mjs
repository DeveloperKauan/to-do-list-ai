import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspecionarGateOcorrenciaProvao,selarOcorrenciaDocumentalProvao} from '../motor/provao-gate-ocorrencia-fixture.mjs';

// Envelopes e comprovantes inteiramente sintéticos. Nenhum direito, folha,
// texto, PII, resposta, aluno, ato ou revisão humana real entra nesta suíte.
const digest=s=>createHash('sha256').update('fixture:'+s).digest('hex');
const hoje='2026-12-25';
const q=(modalidade='exibicao_gratuita',quando=hoje)=>({modalidade,hoje:quando});
const modos=['exibicao_gratuita','exibicao_paga','treino_gratuito','treino_pago'];
const ar=(id,papel,vigencia=null)=>({id,papel,localRef:'fixture-'+id,
  sha256Declarado:digest(id),bytesDeclarados:10,estadoRecebimento:'declarado_sem_verificacao',
  vigenciaDeclarada:vigencia});
const zero=['comprovantesVerificados','anuladasConfirmadas','completas','aptas','liberados','pontuaveis','publicados'];
const falseGates=['direitosVerificados','revisaoHumanaVerificada','acessibilidadeVerificada',
  'folhaPropriaVerificada','folhaDefinitivaVerificada','custodiaRealVerificada'];
function gates(o) {
  assert.equal(o.estado,'quarentena');
  for(const k of zero) assert.equal(o[k],0,k);
  for(const k of falseGates) assert.equal(o[k],false,k);
  assert.ok(Object.isFrozen(o)&&Object.isFrozen(o.criteriosFixture));
  const s=JSON.stringify(o);
  for(const k of ['fixture-direitos','fixture-ato-documento','localRef','caderno_id','folhaVinculo',
    'sha256Componente','sha256Folha','enunciado','resposta','gabarito','idCanonico'])
    assert.ok(!s.includes(k),k);
}
const invalid=f=>assert.throws(f,/inválid/iu);
function fixture({ano=2025,serie=1,dia=2,app='principal',posicao=2,codigo=null,modo='fixture_sintetica_sem_recebimento'}={}) {
  const princ=app==='principal';
  const ed={2023:'2303',2024:'2405',2025:'2503',2026:'2602'}[ano];
  const apl=ano===2023?(princ?'primeira':'segunda'):app;
  const cod=codigo??(ano===2023?9+(serie-1)*4+(princ?0:2)+(dia-1)+(serie===3&&!princ?1:0)
    :serie*100+(dia===1?(princ?1:11):(princ?51:61)));
  const caderno='provao-sp-'+ano+'-seed'+ed+'-serie'+serie+'-'+apl+'-v1-d'+dia+'-c'+String(cod).padStart(3,'0');
  const a={idLocal:caderno+'-q'+String(posicao).padStart(2,'0'),posicao,pagina:3};
  const env={schema:'prepara.recebimento-caderno-metadados/1',modo,estado:'quarentena',
    comprovantes:{direitos:null,revisao:null},nota:modo==='fixture_sintetica_sem_recebimento'?'Fixture sem autoridade.':null,
    manifesto:{identidade:{prova:'provao-paulista',edicao:ano,anoAplicacao:ano,aplicacao:app,
      fase:null,serie,dia,caderno,variante:'v1'},referenciaConsulta:null,versaoRecebimento:1,provaRef:'prova',
      contagens:{posicoesPorParticipante:1,ocorrenciasNominais:1,somenteConsulta:0,candidatoEstruturadoDeclarado:1,
        retidasVisual:0,retidasPreventivas:0,anuladasConfirmadas:0,completas:0,aptas:0},
      artefatos:[ar('prova','prova'),ar('folha','folha_objetiva','nao_confirmada'),
        ar('estrutura','questao_estruturada'),ar('texto','texto_base'),ar('imagem','visual'),ar('apoio','apoio_editorial')],
      ocorrencias:[{...a,idCanonico:null,ocorrencia:null,idioma:null,alinea:null,tipo:'objetiva',
        estado:'candidato_estruturado_declarado',situacaoOficial:'nao_confirmada',
        componentes:{estruturaRef:'estrutura',textoBaseRefs:['texto'],visualEstado:'declarado',visualRefs:['imagem'],
          apoioEditorialRef:'apoio'},folhaVinculo:{folhaRef:'folha',localizador:{posicao,idioma:null,alinea:null},
          estado:'pendente_cotejo'},atoRef:null}]}};
  return {env,a};
}
function snapshot(x,full=true) {
  const h=selarOcorrenciaDocumentalProvao(x.env,x.a);
  const s={schema:'prepara.provao-gate-evidencias/1',modo:x.env.modo,sha256Ocorrencia:h,evidencias:[],revogacoes:[]};
  if(!full) return s;
  const record=(tipo,reg,extra)=>({tipo,registro:'fixture-'+reg,sha256Ocorrencia:h,sha256Comprovante:digest('comprovante-'+reg),em:'2026-12-01',ate:null,...extra});
  for(const id of ['estrutura','texto','imagem','apoio'])
    s.evidencias.push(record('direitos','direitos-'+id,{componenteRef:id,sha256Componente:digest(id),
      cobertura:'integral_inclui_componentes_internos_fixture',modalidades:[...modos]}));
  s.evidencias.push(record('revisao_humana','revisao',{escopo:'montagem_integral_fixture',resultado:'aprovada_fixture'}));
  s.evidencias.push(record('acessibilidade','acesso',{escopo:'montagem_integral_fixture',resultado:'aprovada_fixture'}));
  if(x.env.manifesto.ocorrencias[0].folhaVinculo) {
    s.evidencias.push(record('folha_cotejo','folha-cotejo',{sha256Prova:digest('prova'),sha256Folha:digest('folha'),
      posicao:x.a.posicao,resultado:'cotejo_ocorrencia_fixture'}));
    s.evidencias.push(record('folha_vigencia','vigencia',{sha256Prova:digest('prova'),sha256Folha:digest('folha'),
      posicao:x.a.posicao,atoRef:'fixture-ato-documento',sha256Ato:digest('ato'),efeito:'vigente_fixture'}));
  }
  return s;
}
const run=(x,s,c=q())=>inspecionarGateOcorrenciaProvao(x.env,x.a,s,c);

test('declaração de custódia/sha sem comprovantes não é direito, folha ou revisão',()=>{
  const x=fixture(),o=run(x,snapshot(x,false),q('treino_pago'));
  assert.equal(o.montagemDeclarada,true);
  assert.ok(Object.values(o.criteriosFixture).every(v=>v===false));
  gates(o);
});
test('fixture completa demonstra contrato consulta/treino, sem nenhum gate real',()=>{
  const x=fixture(),s=snapshot(x);
  const o=run(x,s,q('treino_pago'));
  for(const k of ['direitos','revisaoHumana','acessibilidade','cotejoFolha','atoVigencia',
    'consultaIntegralSemCorrecao','treinoComDevolutiva'])assert.equal(o.criteriosFixture[k],true,k);
  assert.equal(o.criteriosFixture.anulacaoSimulada,false);
  assert.equal(o.componentesDeclarados,4); assert.equal(o.evidenciasDeclaradas,8);
  gates(o);
});
test('direitos por componente: faltar exatamente um crédito retém corpo inteiro',()=>{
  const x=fixture(),s=snapshot(x);
  s.evidencias=s.evidencias.filter(e=>e.registro!=='fixture-direitos-imagem');
  const o=run(x,s,q('exibicao_gratuita'));
  assert.equal(o.criteriosFixture.direitos,false);assert.equal(o.criteriosFixture.consultaIntegralSemCorrecao,false);
  gates(o);
});
test('direito gratuito não autoriza pago nem treino; treino requer exibição e treino explícitos',()=>{
  const x=fixture(),s=snapshot(x);
  for(const e of s.evidencias.filter(e=>e.tipo==='direitos'))e.modalidades=['exibicao_gratuita'];
  assert.equal(run(x,s).criteriosFixture.consultaIntegralSemCorrecao,true);
  assert.equal(run(x,s,q('exibicao_paga')).criteriosFixture.direitos,false);
  assert.equal(run(x,s,q('treino_gratuito')).criteriosFixture.treinoComDevolutiva,false);
  for(const e of s.evidencias.filter(e=>e.tipo==='direitos'))e.modalidades=['treino_pago'];
  assert.equal(run(x,s,q('treino_pago')).criteriosFixture.direitos,false);
  gates(run(x,s,q('treino_pago')));
});
test('revisão e acessibilidade requerem registros distintos da autorização',()=>{
  const x=fixture(),s=snapshot(x);
  s.evidencias=s.evidencias.filter(e=>e.tipo!=='acessibilidade');
  assert.equal(run(x,s).criteriosFixture.consultaIntegralSemCorrecao,false);
  s.evidencias.push({...s.evidencias.find(e=>e.tipo==='revisao_humana'),tipo:'acessibilidade'});
  invalid(()=>run(x,s));
});
test('folha declarada definitiva sem ato separado não libera correção simulada',()=>{
  const x=fixture();x.env.manifesto.artefatos.find(a=>a.id==='folha').vigenciaDeclarada='definitiva';
  const s=snapshot(x);
  s.evidencias=s.evidencias.filter(e=>e.tipo!=='folha_vigencia');
  const o=run(x,s,q('treino_gratuito'));
  assert.equal(o.criteriosFixture.cotejoFolha,true);assert.equal(o.criteriosFixture.atoVigencia,false);
  assert.equal(o.criteriosFixture.treinoComDevolutiva,false);gates(o);
});
test('ato isolado sem cotejo próprio e sem resposta não é confirmação',()=>{
  const x=fixture(),s=snapshot(x);
  s.evidencias=s.evidencias.filter(e=>e.tipo!=='folha_cotejo');
  const o=run(x,s,q('treino_pago'));
  assert.equal(o.criteriosFixture.cotejoFolha,false);assert.equal(o.criteriosFixture.atoVigencia,false);
  assert.equal(o.criteriosFixture.treinoComDevolutiva,false);gates(o);
});
test('folha ausente: consulta integral sem correção simulada é independente, treino não',()=>{
  const x=fixture(), f=x.env.manifesto.artefatos.find(a=>a.id==='folha');
  Object.assign(f,{localRef:null,sha256Declarado:null,bytesDeclarados:null,estadoRecebimento:'ausente'});
  x.env.manifesto.ocorrencias[0].folhaVinculo=null;
  const s=snapshot(x),o=run(x,s,q('treino_pago'));
  assert.equal(o.criteriosFixture.consultaIntegralSemCorrecao,true);
  assert.equal(o.criteriosFixture.cotejoFolha,false);assert.equal(o.criteriosFixture.treinoComDevolutiva,false);
  gates(o);
});
test('SHA e posição de prova/folha/ato cruzadas falham fechadas; não passam por mesma cor',()=>{
  const x=fixture();
  for(const mut of [
    s=>s.evidencias.find(e=>e.tipo==='folha_cotejo').sha256Folha=digest('prova'),
    s=>s.evidencias.find(e=>e.tipo==='folha_cotejo').posicao=3,
    s=>s.evidencias.find(e=>e.tipo==='folha_vigencia').sha256Ato=digest('folha'),
    s=>s.evidencias.find(e=>e.tipo==='folha_vigencia').atoRef='ato-sem-fixture',
    s=>s.evidencias[0].sha256Componente=digest('imagem'),
    s=>s.evidencias[0].cobertura='parcial'
  ]){const s=snapshot(x);mut(s);invalid(()=>run(x,s));}
});
test('mesmo SHA de uma base compartilhada não transfere autorização de ocorrência, aplicação ou versão',()=>{
  const x=fixture(),s=snapshot(x);
  for(const alter of [fixture({posicao:3}),fixture({app:'extra'}),fixture({serie:2})])
    invalid(()=>run(alter,s));
  const alter=fixture(); alter.env.manifesto.versaoRecebimento=2;invalid(()=>run(alter,s));
  const y=fixture({posicao:3}), ss=snapshot(y,false);
  ss.evidencias=[s.evidencias.find(e=>e.componenteRef==='texto')]; invalid(()=>run(y,ss));
});
test('revogação futura e efetiva: sem fallback de direitos ou revisão',()=>{
  const x=fixture(),s=snapshot(x);
  s.revogacoes=[{registro:'fixture-direitos-imagem',em:'2026-12-26'}];
  assert.equal(run(x,s,q('treino_pago','2026-12-25')).criteriosFixture.treinoComDevolutiva,true);
  const o=run(x,s,q('treino_pago','2026-12-26'));
  assert.equal(o.criteriosFixture.direitos,false); assert.equal(o.criteriosFixture.treinoComDevolutiva,false);gates(o);
  s.evidencias.push({...s.evidencias.find(e=>e.registro==='fixture-direitos-imagem'),registro:'fixture-direitos-antigo'});
  invalid(()=>run(x,s));
  const t=snapshot(x);t.revogacoes=[{registro:'fixture-revisao',em:hoje}];
  assert.equal(run(x,t).criteriosFixture.revisaoHumana,false);
});
test('expiração/futuro e revogação de registro desconhecido não habilitam',()=>{
  const x=fixture(),s=snapshot(x);
  s.evidencias.find(e=>e.tipo==='revisao_humana').ate='2026-12-23';
  assert.equal(run(x,s).criteriosFixture.revisaoHumana,false);
  const t=snapshot(x);t.evidencias.find(e=>e.tipo==='acessibilidade').em='2026-12-26';
  assert.equal(run(x,t).criteriosFixture.acessibilidade,false);
  t.revogacoes=[{registro:'fixture-desconhecido',em:hoje}];invalid(()=>run(x,t));
});
test('anulação simulada retém até se o registro do ato for revogado ou expirar',()=>{
  const x=fixture(),s=snapshot(x),v=s.evidencias.find(e=>e.tipo==='folha_vigencia');
  v.efeito='anulada_fixture';v.ate='2026-12-20';
  s.revogacoes=[{registro:v.registro,em:'2026-12-21'}];
  const o=run(x,s,q('treino_pago'));
  assert.equal(o.criteriosFixture.anulacaoSimulada,true);
  assert.equal(o.criteriosFixture.consultaIntegralSemCorrecao,false);
  assert.equal(o.criteriosFixture.treinoComDevolutiva,false);gates(o);
});
test('reserva/vínculo incompleto não é candidato, apesar de declaração de direitos',()=>{
  const x=fixture(),m=x.env.manifesto;
  m.ocorrencias[0].estado='retida_preventiva';m.contagens.candidatoEstruturadoDeclarado=0;
  m.contagens.retidasPreventivas=1;
  const s=snapshot(x),o=run(x,s,q('treino_pago'));
  assert.equal(o.montagemDeclarada,false);assert.equal(o.criteriosFixture.direitos,false);gates(o);
  const y=fixture();Object.assign(y.env.manifesto.artefatos.find(a=>a.id==='prova'),{
    localRef:null,sha256Declarado:null,bytesDeclarados:null});
  const t=snapshot(y,false),p=run(y,t);assert.equal(p.montagemDeclarada,false);gates(p);
});
test('V1 própria: 2023 segunda e 2024 extra distintos, 2026 C201 e 000 não passam',()=>{
  for(const x of [fixture({ano:2023,app:'reaplicacao',serie:1,dia:2}),
    fixture({ano:2024,app:'extra',serie:1,dia:2})])gates(run(x,snapshot(x,false)));
  invalid(()=>snapshot(fixture({ano:2026,serie:2,dia:1}),false));
  const x=fixture({ano:2026,serie:2,dia:1});
  x.env.manifesto.identidade.caderno=x.env.manifesto.identidade.caderno.replace('-c201','-c000');
  invalid(()=>snapshot(x,false));
  const y=fixture();y.env.manifesto.identidade.variante='v2';invalid(()=>snapshot(y,false));
});
test('recebimento real nunca aceita evidências fixture nem altera estado ao trocar modo',()=>{
  const x=fixture({modo:'recebimento_privado_declarado'}),s=snapshot(x,false);
  const o=run(x,s,q('treino_pago'));assert.ok(Object.values(o.criteriosFixture).every(v=>v===false));gates(o);
  const fake=snapshot(x,true);invalid(()=>run(x,fake));
  const y=fixture();invalid(()=>run(x,snapshot(y)));
});
test('shape fechado, sem campos não permitidos, registro duplicado ou getters',()=>{
  const x=fixture();let invoked=0;
  for(const mut of [
    s=>s.evidencias[0].cpf='fixture-invalida',
    s=>s.evidencias[1].registro=s.evidencias[0].registro,
    s=>s.evidencias[0].modalidades.push('exibicao_gratuita'),
    s=>Object.defineProperty(s.evidencias[0],'oculto',{value:true}),
    s=>Object.defineProperty(s.evidencias[0],'registro',{enumerable:true,get(){invoked++;return 'fixture-abc';}})
  ]){const s=snapshot(x);mut(s);invalid(()=>run(x,s));}
  assert.equal(invoked,0);
  const s=snapshot(x);x.env.manifesto.ocorrencias[0].idCanonico='fixture-nao-elegivel';invalid(()=>run(x,s));
});
test('ordenar declarações não muda selo; mudar edição, modalidade ou revogação muda ou bloqueia',()=>{
  const x=fixture(),s=snapshot(x),o=run(x,s,q('treino_gratuito'));
  s.evidencias.reverse();for(const a of s.evidencias)if(a.modalidades)a.modalidades.reverse();
  assert.deepEqual(run(x,s,q('treino_gratuito')),o);
  assert.notEqual(run(x,s,q('treino_pago')).sha256Relatorio,o.sha256Relatorio);
  s.revogacoes=[{registro:'fixture-folha-cotejo',em:hoje}];
  const p=run(x,s,q('treino_gratuito'));
  assert.notEqual(p.sha256Relatorio,o.sha256Relatorio);assert.equal(p.criteriosFixture.treinoComDevolutiva,false);gates(p);
});
test('comprovante independente do próprio conteúdo e de papéis diferentes; direitos podem compartilhar instrumento',()=>{
  const x=fixture(),s=snapshot(x);
  const a=s.evidencias[0],b=s.evidencias[1];
  b.sha256Comprovante=a.sha256Comprovante;
  assert.equal(run(x,s).criteriosFixture.direitos,true);
  s.evidencias.find(e=>e.tipo==='revisao_humana').sha256Comprovante=a.sha256Comprovante;
  invalid(()=>run(x,s));
  const t=snapshot(x);t.evidencias[0].sha256Comprovante=t.evidencias[0].sha256Componente;
  invalid(()=>run(x,t));
  const u=snapshot(x);u.evidencias.find(e=>e.tipo==='folha_vigencia').sha256Ato=u.evidencias[0].sha256Comprovante;
  invalid(()=>run(x,u));
});
test('declaração explicitamente preliminar entra em conflito com ato de vigência e não ativa treino',()=>{
  const x=fixture();x.env.manifesto.artefatos.find(a=>a.id==='folha').vigenciaDeclarada='preliminar';
  const s=snapshot(x),o=run(x,s,q('treino_pago'));
  assert.equal(o.criteriosFixture.cotejoFolha,true);assert.equal(o.criteriosFixture.atoVigencia,false);
  assert.equal(o.criteriosFixture.treinoComDevolutiva,false);gates(o);
});
test('os 47 cadernos V1 documentais conciliados, incluindo lacuna C019 em 2023, têm representação exata',()=>{
  const codigos2023=[[9,10,11,12],[13,14,15,16],[17,18,20,21]];
  const codigosModernos=[[101,151,111,161],[201,251,211,261],[301,351,311,361]];
  let n=0;
  for(const ano of [2023,2024,2025,2026]) {
    const codigos=ano===2023?codigos2023:codigosModernos;
    for(let serie=1;serie<=3;serie++)for(let k=0;k<4;k++){
      const codigo=codigos[serie-1][k],dia=k%2+1;
      if(ano===2026&&codigo===201)continue;
      const app=k<2?'principal':ano===2023?'reaplicacao':'extra';
      const x=fixture({ano,serie,dia,app,codigo});
      gates(run(x,snapshot(x,false)));n++;
    }
  }
  assert.equal(n,47);
  invalid(()=>snapshot(fixture({ano:2023,serie:3,app:'reaplicacao',dia:1,codigo:19}),false));
  invalid(()=>snapshot(fixture({ano:2023,serie:3,app:'reaplicacao',dia:2,codigo:20}),false));
});
test('cinco exclusões V1 catalogais não podem virar montagem mesmo em fixture, sem inferir anulação',()=>{
  for(const config of [
    {ano:2023,serie:1,app:'reaplicacao',dia:1,posicao:48},
    {ano:2025,serie:2,app:'principal',dia:2,posicao:5},
    {ano:2025,serie:2,app:'principal',dia:2,posicao:34},
    {ano:2025,serie:3,app:'principal',dia:1,posicao:42},
    {ano:2025,serie:3,app:'principal',dia:1,posicao:47}
  ]) {
    const x=fixture(config);invalid(()=>snapshot(x,false));
    const m=x.env.manifesto,p=m.ocorrencias[0];
    p.estado='retida_preventiva';m.contagens.candidatoEstruturadoDeclarado=0;m.contagens.retidasPreventivas=1;
    invalid(()=>snapshot(x,false)); // não transportar estrutura ou folha na reserva
    p.componentes={estruturaRef:null,textoBaseRefs:[],visualEstado:'nao_verificado',visualRefs:[],apoioEditorialRef:null};
    p.folhaVinculo=null;
    const o=run(x,snapshot(x,false));assert.equal(o.montagemDeclarada,false);
    assert.equal(o.criteriosFixture.anulacaoSimulada,false);gates(o);
  }
  // Reserva editorial Q16 C261/2024 não vira uma sexta exclusão do índice.
  // Respeita o estado retido informado no envelope, sem generalizar o número.
  const h=fixture({ano:2024,serie:2,app:'extra',dia:2,posicao:16});
  const hm=h.env.manifesto;hm.ocorrencias[0].estado='retida_preventiva';
  hm.contagens.candidatoEstruturadoDeclarado=0;hm.contagens.retidasPreventivas=1;
  assert.equal(run(h,snapshot(h,false)).montagemDeclarada,false);
  // O mesmo número em outro caderno/edição não herda a exclusão.
  const x=fixture({ano:2024,serie:2,app:'principal',dia:2,posicao:5});
  assert.equal(run(x,snapshot(x,false)).montagemDeclarada,true);
});
