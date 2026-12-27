import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

const gerar=fileURLToPath(new URL('../pesquisa/consulta-documental-estatica/gerar.mjs',import.meta.url));
const api=fileURLToPath(new URL('../servidor/consulta-documental-local.mjs',import.meta.url));

test('Static Assets de consulta documental', {timeout:60000},async t=>{
  const pasta=mkdtempSync(join(tmpdir(),'prepara-documental-'));
  t.after(()=>rmSync(pasta,{recursive:true,force:true}));
  const saida=join(pasta,'assets');
  const build=()=>execFileSync(process.execPath,[gerar,saida],{env:{},stdio:'pipe'});
  build();
  assert.throws(build,{status:1});
  assert.deepEqual(readdirSync(saida).sort(),['catalogo.json','consulta.mjs']);
  const modulo=await import(pathToFileURL(join(saida,'consulta.mjs')));
  const bytes=readFileSync(join(saida,'catalogo.json'));
  const leitor=await modulo.abrirConsulta(bytes);
  const {buscar}=leitor;

  await t.test('integridade antes da leitura, sem autoridade de treino',async()=>{
    assert.deepEqual(Object.keys(modulo),['abrirConsulta','carregarConsulta']);
    assert.deepEqual(Object.keys(leitor),['buscar']);
    await assert.rejects(modulo.carregarConsulta(),/origem_invalida/);
    assert.ok(!/"(permissao|publicado|enunciado|resposta|opcoes|gabarito|fonteCorrecao|solucao|explicacao|score|recibo|autorizada)"\s*:/.test(bytes.toString()));
    await assert.rejects(modulo.abrirConsulta(bytes.subarray(1)),/lote_incompativel/);
    bytes[100]^=1;
    await assert.rejects(modulo.abrirConsulta(bytes),/lote_incompativel/);
    const r=buscar('limite=1').itens[0].ocorrencias[0];
    r.tipo='objetiva';
    assert.equal(buscar('limite=1').itens[0].ocorrencias[0].tipo,'documental');
    assert.equal(buscar('tipo=objetiva').total,0);
  });

  const filho=spawn(process.execPath,[api],{env:{},stdio:['ignore','pipe','pipe']});
  const fim=once(filho,'exit');
  t.after(async()=>{
    if(filho.exitCode===null && filho.signalCode===null) filho.kill('SIGTERM');
    assert.deepEqual(await fim,[0,null]);
  });
  let raiz='';
  for await(const b of filho.stdout) {
    raiz+=b;
    if(raiz.includes('\n')) break;
  }
  raiz=raiz.trim();
  assert.match(raiz,/^http:\/\/127\.0\.0\.1:\d+$/);
  const http=q=>fetch(raiz+'/v1/catalog?'+q,{redirect:'error',signal:AbortSignal.timeout(8000)});
  async function comparar(q) {
    const r=await http(q);
    assert.equal(r.status,200);
    const resultado=buscar(q);
    assert.ok(isDeepStrictEqual(resultado,await r.json()),'Consulta divergente para '+q);
    return resultado;
  }

  await t.test('igualdade integral com GET /v1/catalog em ordem e por página',async()=>{
    const inteiro=await comparar('');
    assert.equal(inteiro.total,72);
    const todas=inteiro.itens.flatMap(g=>g.ocorrencias);
    assert.equal(todas.length,4146);
    assert.equal(new Set(todas.map(r=>r.ocorrencia)).size,4146);
    assert.ok(todas.every(r=>r.tipo==='documental' && r.correcao==='indisponivel' &&
      r.resolucao==='indisponivel'));
    const grupos=[];
    for(let i=0;i<72;i+=17) grupos.push(...(await comparar('limite=17&cursor='+i)).itens);
    assert.ok(isDeepStrictEqual(grupos,inteiro.itens));
  });

  await t.test('dimensões, valores repetidos, acentos e trilhas no mesmo filtro',async()=>{
    const trilha=buscar().itens.flatMap(g=>g.ocorrencias.flatMap(r=>r.trilhas)).find(t=>t.habilidade);
    for(const q of [
      'prova=Unicamp&fase=2&dia=2&caderno=CET','prova=Unicamp&idioma=ingles',
      'edicao=2025&anoAplicacao=2024','edicao=2020&anoAplicacao=2021&prova=ENEM',
      'prova=Provao+Paulista&serie=3&aplicacao=reaplicacao','origem=INEP&dia=1&edicao=2026',
      'prova=Unicamp&prova=ENEM&limite=4&cursor=1','idioma=ingles&idioma=espanhol&edicao=2026',
      'fase=1&caderno=Q+e+Y','disciplina=ingles&q=VOCABULARIO+contexto',
      new URLSearchParams(trilha).toString(),'assunto=impossivel&disciplina=ingles',
      'tipo=documental&correcao=indisponivel&resolucao=indisponivel&classificacao=sem_classificacao',
      'tipo=objetiva','correcao=oficial','dificuldade=alta','cursor=999999999',
      'q=unicamp+cet','q=prov%C3%A3o+2025&limite=2','q=2026&limite=100'
    ]) await comparar(q);
  });

  await t.test('parâmetros inválidos repetem os códigos de erro do leitor HTTP',async()=>{
    for(const q of ['limite=0','limite=101','q=a&q=b','cursor=-1','cursor=1&cursor=1','arquivo=x',
      'fase=+','idioma=%CC%81','idioma='+'a'.repeat(129),'q='+'b'.repeat(201),'dia=1&'.repeat(51),'q='+'c'.repeat(2048)]) {
      const r=await http(q);
      assert.ok([400,414,503].includes(r.status));
      const {erro}=await r.json();
      assert.throws(()=>buscar(q),{message:erro});
    }
  });
});
