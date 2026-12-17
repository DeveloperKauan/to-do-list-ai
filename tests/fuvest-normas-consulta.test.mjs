import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const u=new URL('../bases/fuvest/normas-historicas-2018-2027.json',import.meta.url);
const f=JSON.parse(readFileSync(u,'utf8'));
const e=new Map(f.edicoes.map(x=>[x.ingresso,x]));
test('dez ingressos sem converter o ano da prova nem reabrir inscrições',()=>{
 assert.deepEqual([...e.keys()],Array.from({length:10},(_,i)=>2018+i));
 for(const [ing,r] of e){
  const now=r.inscricao;
  assert.equal(now.estado,'historico_encerrado');
  assert.ok(r.assinatura_da_norma<=now.inicio_no_texto && now.inicio_no_texto<now.fim_no_texto &&
            now.fim_no_texto<r.data_primeira_fase_no_documento);
  assert.equal(Number(r.data_primeira_fase_no_documento.slice(0,4)),r.ano_da_primeira_fase);
  assert.equal(r.ano_da_primeira_fase,ing===2021?ing:ing-1);
  assert.equal(r.procedimentos_de_isencao_reducao.prazo_verificado_nesta_fatia,null);
  assert.ok(Number.isInteger(now.taxa_centavos_brl)&&now.taxa_centavos_brl>0);
  assert.equal(new URL(r.fonte_normativa).hostname,'leginf.usp.br');
  assert.equal(new URL(r.fonte_acervo).hostname,'www.fuvest.br');
 }
 assert.equal(e.get(2021).data_primeira_fase_no_documento,'2021-01-10');
 assert.equal(e.get(2021).inscricao.fim_no_texto,'2020-10-23');
 assert.match(e.get(2021).confronto_de_fontes.relatorio_que_confirma_aplicacao,/#page=18$/);
});
test('12 eventos guardam a distinção entre efeito verificado e menção de cabeçalho',()=>{
 const events=[...e.values()].flatMap(x=>x.eventos_normativos);
 assert.equal(events.length,12);
 const full=events.filter(x=>x.tipo==='alteracao_normativa_texto_verificado');
 assert.equal(full.length,5);
 assert.ok(full.every(x=>Number.isInteger(x.ato)&&x.efeito_verificado));
 assert.ok(events.filter(x=>x.tipo==='retificacao_mencionada_no_cabecalho')
         .every(x=>x.ato===null&&x.efeito_verificado===null));
 assert.ok(events.every(x=>!x.e_retificacao_de_gabarito));
 assert.equal(e.get(2027).eventos_normativos.length,4);
 assert.ok(e.get(2027).eventos_normativos.every(x=>x.efeito_verificado===null));
 assert.match(f.avisos.join(' '),/não comprova o efeito/);
});
test('2023 prorroga o texto, sem presumir continuidade no sistema',()=>{
 const row=e.get(2023);
 const ato=row.eventos_normativos.find(x=>x.ato===8338);
 assert.deepEqual(ato.mudanca_no_texto,{campo:'fim_no_texto',anterior:'2022-09-23',novo:'2022-10-07',continuidade_real_da_inscricao_confirmada:false});
 assert.equal(row.inscricao.fim_no_texto,ato.mudanca_no_texto.novo);
 assert.equal(ato.data_publicacao_ou_indicacao,'2022-10-06');
 assert.match(row.confronto_de_fontes.manual_anexo_i,/#page=61$/);
 assert.match(row.confronto_de_fontes.observacao,/Anexo I conserva 23\/09/);
 const matricula=e.get(2026).eventos_normativos.find(x=>x.ato===8852);
 assert.equal(matricula.tema,'art17_chamadas_e_vagas_remanescentes');
 assert.ok(!Object.hasOwn(matricula,'mudanca_no_texto'));
});
test('ficha documental não contém banco/nota/isenção ou gabarito validados',()=>{
 assert.equal(f.estado,'consulta_historica_de_edital');
 assert.equal(f.treino_habilitado,false);
 assert.equal(f.pontuacao_habilitada,false);
 assert.ok([...e.values()].every(r=>r.resultado_de_recursos_de_questoes_verificado===false));
 assert.ok(!/cpf|gabarito_correto|resposta_correta|elegibilidade":|data:|base64/i.test(JSON.stringify(f)));
});
