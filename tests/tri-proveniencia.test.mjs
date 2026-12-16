import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import trilha from '../pesquisa/tri/proveniencia-d2-c7.json' with {type:'json'};
import {avisoTemporal,posicoesC7} from '../pesquisa/tri/proveniencia.mjs';
import {prepararCurva} from '../pesquisa/tri/curva.mjs';
import {hash,janela} from '../pesquisa/tri/estimador.mjs';

test('TRI: inventário oficial dos cinco C7 fecha quantidades e preserva evidência limitada', ()=>{
  const i=trilha.inventario;
  assert.deepEqual(i.map(r=>[r.ano,r.validasCN,r.validasMT,r.anuladas]),[
    [2021,45,44,[138]], [2022,45,44,[157]], [2023,45,44,[164]],
    [2024,44,45,[129]], [2025,43,44,[123,132,174]]
  ]);
  for (const r of i) {
    const {prova,corte}=janela(r.ano,'MT','gabarito');
    assert.equal(r.noiteDaProva.corte,prova);
    assert.equal(r.fimDoDiaDoGabarito.corte,corte);
    for (const [arquivo,limite] of [[r.prova,prova],[r.gabarito,corte]]) {
      assert.ok(hash(arquivo.sha256) && arquivo.url.includes(String(r.ano)));
      assert.equal(arquivo.metadado,avisoTemporal(arquivo.criadoEm,arquivo.modificadoEm,limite));
      assert.equal(arquivo.equivalenciaContemporaneaComprovada,false);
    }
    assert.ok(!('chave' in r.gabarito));
  }
});

test('TRI: parser estrutural recusa posições duplicadas e não retorna a chave', ()=>{
  const n=Array.from({length:90},(_,j)=>j+91);
  const p=n.map((k,j)=>(j%2 ? 'QUESTÃO ' : 'Questão ')+k).join('\n');
  const g=n.map(k=>k+(k===157 ? ' Anulado' : ' A')).join('\n');
  assert.deepEqual(posicoesC7(p,g),{posicoes:90,anuladas:[157],validasCN:45,validasMT:44});
  assert.throws(()=>posicoesC7(p,g.replace('180 A','179 A')));
  assert.throws(()=>posicoesC7(p.replace('Questão 91','Questão 187'),g));
  assert.equal(avisoTemporal('2022-11-20',null,'2022-11-20'),'metadado_incompleto');
  assert.equal(avisoTemporal(null,'2026-11-20','2022-11-20'),'metadado_posterior_ao_corte');
  assert.throws(()=>avisoTemporal(null,'2026-02-30','2022-11-20'));
});

// Fixtures do contrato, não distribuições de notas reais.
const sha=s=>createHash('sha256').update(s).digest('hex');
const lote=(edicao=2020,publicadoEm='2022-02-18',n=40,notaDecimos=5000)=>({
  edicao,area:'MT',publicadoEm,fonteSha256:sha(String(edicao)),
  fonte:'https://download.inep.gov.br/microdados/microdados_enem_'+edicao+'.zip',
  celulas:[{validas:44,acertos:22,n,somaDecimos:n*notaDecimos}]
});

test('TRI: curva histórica agrega só totais, é reproduzível e pondera a média por tamanho', ()=>{
  const a=lote(2019,'2020-06-01',60,4000),b=lote();
  const corte={ano:2022,area:'MT'};
  const r=prepararCurva(corte,[a,b]);
  assert.deepEqual(r,prepararCurva(corte,[b,a]));
  assert.deepEqual(r.historico.curva,[{validas:44,acertos:22,n:100,media:440}]);
  assert.equal(r.historico.publicadoEm,'2022-02-18');
  assert.deepEqual(r.proveniencia.map(t=>t.edicao),[2019,2020]);
  assert.throws(()=>prepararCurva({ano:2021,area:'MT'},[a,b]));
  assert.throws(()=>prepararCurva({ano:2025,area:'MT'},[a,lote(2021,'2022-03-08')]));
});

test('TRI: curva recusa campos de aluno, amostra pequena, versão futura e duplicação', ()=>{
  const corte={ano:2022,area:'MT'};
  const lot=lote();
  for (const x of [
    [lot,lot], [{...lot,publicadoEm:'2022-11-20'}], [{...lot, area:'LC'}],
    [{...lot,fonte:'https://not-inep.example/'}], [lote(2020,'2022-02-18',29)],
    [{...lot,celulas:[{...lot.celulas[0],nome:'artificial'}]}],
    [{...lot,celulas:[lot.celulas[0],lot.celulas[0]]}]
  ]) assert.throws(()=>prepararCurva(corte,x));
});
