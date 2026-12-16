import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,statSync} from 'node:fs';
import {criarAssistente} from '../motor/assistente.mjs';
import {criarLeitorDeRetrato} from '../motor/retrato-edital.mjs';

// A avaliação obrigatória do contrato usa uma edição e cronograma sintéticos.
const commit='f'.repeat(40);
const fixo='2031-12-16T20:00:00Z';
const copiar=o=>structuredClone(o);
const ins={prova:'enem',edicao:2031,fase:'inscricoes',aplicacao:'regular',evento:'fim'};
const resultado={...ins,fase:'resultado',evento:'divulgacao'};
const foto={schema:1,programa:'ENEM',natureza:'exame-nacional',edicao:2031,
  conferidoEm:'2031-12-16',fuso:'America/Sao_Paulo',
  fontes:{
    'ret':{tipo:'retificacao',orgao:'Inep',estado:'consultado',publicadoEm:'2031-06-05',
      localizador:'Seção de teste',url:'https://mecnormas.mec.gov.br/pesquisa/detalhar/1'},
    'cronograma':{tipo:'cronograma',orgao:'Inep',estado:'consultado',
      localizador:'Tabela de teste',url:'https://www.gov.br/inep/pt-br'}
  },
  fatos:[
    {id:'inscricao',tipo:'periodo',inicio:'2031-05-25',fim:'2031-06-12',
      fontes:['ret','cronograma'],temporalidade:'encerrado-na-data-da-checagem'},
    {id:'resultado-previsto',tipo:'data',data:'2032-01-18',situacao:'previsto',
      fontes:['cronograma'],temporalidade:'previsto-na-data-da-checagem'}
  ],
  evolucao:[{campo:'fim-inscricao',anterior:'2031-06-05',atual:'2031-06-12',fontes:['ret','cronograma']}]
};
const arquivo=b=>{const bytes=Buffer.from(JSON.stringify(b));return {bytes,commit,
  sha256:createHash('sha256').update(bytes).digest('hex')};};
const com=(p=foto)=>criarAssistente({leitorDeRetrato:criarLeitorDeRetrato(arquivo(p))});
const edital=(app,s=ins,agora=fixo,extra={})=>app.atender({acao:'consultar_edital'},
  {tela:'calendario',selecaoEdital:s,agora,...extra});

test('retrato separa inscrição encerrada, previsão que envelhece e edição sem dados',()=>{
  const a=com();
  const h=edital(a);
  assert.equal(h.estado,'referencia_documental');
  assert.deepEqual(h.resultado.prazo,{estado:'encerrado',inicio:'2031-05-25',fim:'2031-06-12'});
  assert.equal(h.resultado.mostrarNaCapa,false);
  assert.equal(h.resultado.agendaAoVivo,false);
  assert.deepEqual(edital(a,resultado).resultado.prazo,{estado:'previsto',data:'2032-01-18'});
  assert.equal(edital(a,resultado,'2032-01-18T02:59:59Z').resultado.prazo.estado,'previsto');
  assert.equal(edital(a,resultado,'2032-01-18T03:00:00Z').resultado.prazo.estado,'previsao_sem_confirmacao');
  assert.equal(edital(a,{...ins,edicao:2032}).motivo,'edicao_sem_dados');
  assert.equal(edital(a,{...ins,aplicacao:'reaplicacao'}).motivo,'evento_ou_aplicacao_sem_dados');
  assert.equal(edital(a,ins,'2031-12-16T02:59:59Z').motivo,'retrato_posterior_ao_corte');
});

test('proveniências incompletas ou retificação contraditória não autorizam prazo',()=>{
  const p=copiar(foto); p.evolucao[0].atual='2031-06-05';
  assert.equal(edital(com(p)).motivo,'revisao_de_prazo_nao_reconciliada');
  p.evolucao[0].atual='2031-06-12'; p.fontes.ret.estado='referenciado';
  assert.equal(edital(com(p)).motivo,'revisao_de_prazo_nao_reconciliada');
  p.fontes.ret.estado='consultado'; p.fontes.ret.publicadoEm='2031-12-17';
  assert.equal(edital(com(p)).motivo,'revisao_de_prazo_nao_reconciliada');
  const q=copiar(foto); q.fontes.cronograma.url='https://www.gov.br@site-invalido.example/';
  assert.equal(edital(com(q),resultado).motivo,'sem_fonte_oficial_consultada');
  assert.throws(()=>criarLeitorDeRetrato({...arquivo(foto),sha256:'1'.repeat(64)}));
  assert.throws(()=>criarAssistente({leitorDeRetrato:{consultar(){return foto;}}}));
});

test('ato hipotético revogado não cai para o retrato mesmo quando já existe uma referência histórica',()=>{
  const a=com();
  const regra={recorte:ins,situacao:'vigente',revisada:true,documentoId:'ato-fixture',versao:1,
    documento:'Ato sintético',localizador:'Teste sem valor normativo',fato:'Fato sintético',
    url:'https://www.gov.br/inep/pt-br',publicadaEm:'2031-06-01T12:00:00Z',
    conferidaEm:'2031-06-02T12:00:00Z',validaAte:null};
  const editalVigente={recorte:ins,documentoId:regra.documentoId,versao:1,conferidoEm:fixo};
  assert.equal(edital(a,ins,fixo,{regra,editalVigente}).resultado.tipo,'regra_verificada');
  const revogado=edital(a,ins,fixo,{regra:{...regra,situacao:'revogada'},editalVigente});
  assert.equal(revogado.motivo,'sem_regra_vigente_verificada');
  assert.equal(revogado.resultado,null);
  assert.equal(edital(a,ins,fixo,{regra:null,editalVigente:null}).resultado,null);
});

const real=process.env.PREPARA_RETRATO_ENEM_2026;
test('base real 8dd5419: 12/06 inscrição encerrada, 22/06 pagamento, 18/01 previsão, 2027 sem edição',
  {skip:!real && 'Forneça o JSON da branch de bases indicado no README para este ensaio offline.'},()=>{
    assert.ok(statSync(real).isFile() && statSync(real).size<=96*1024);
    const a=criarAssistente({leitorDeRetrato:criarLeitorDeRetrato({bytes:readFileSync(real),
      sha256:'77e25206954e3553b9d6b19d3b4dede9f8f3bfe041371b476e709727008018c3',
      commit:'8dd5419852b0ad3eb0045e03bfe2b74d2a07646f'})});
    const em='2026-12-16T22:00:00Z', sel={...ins,edicao:2026};
    const h=edital(a,sel,em).resultado;
    assert.deepEqual(h.prazo,{estado:'encerrado',inicio:'2026-05-25',fim:'2026-06-12'});
    assert.ok(h.fonte.some(s=>s.url==='https://mecnormas.mec.gov.br/pesquisa/detalhar/12113'));
    assert.equal(h.mostrarNaCapa,false);
    const t=edital(a,{...sel,evento:'pagamento'},em).resultado;
    assert.deepEqual(t.prazo,{estado:'encerrado',fim:'2026-06-22'});
    assert.equal(t.rotulo,'Pagamento da taxa');
    const r={...resultado,edicao:2026};
    assert.deepEqual(edital(a,r,em).resultado.prazo,{estado:'previsto',data:'2027-01-18'});
    assert.equal(edital(a,r,'2027-01-19T03:00:00Z').resultado.prazo.estado,'previsao_sem_confirmacao');
    assert.equal(edital(a,{...sel,edicao:2027},em).motivo,'edicao_sem_dados');
    assert.equal(edital(a,{...sel,aplicacao:'ppl'},em).motivo,'evento_ou_aplicacao_sem_dados');
  });
