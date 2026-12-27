import test from 'node:test';
import assert from 'node:assert/strict';
import {createConnection} from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {consultaDocumentalComposta} from '../servidor/consulta-documental-composta.mjs';

const cli=fileURLToPath(new URL('../servidor/consulta-documental-local.mjs',import.meta.url));
const versao='doc-composta-v1-dce280e294d4908574a3e101ba3d4f078f7ce86618eec66e3c73b1a0092011e7';
const refs=b=>b.itens.flatMap(g=>g.ocorrencias);

test('comando documental em loopback', {timeout:30000},async t=>{
  const filho=spawn(process.execPath,[cli],{env:{},stdio:['ignore','pipe','pipe']});
  const fim=once(filho,'exit');
  let erros='';
  filho.stderr.on('data',b=>{erros+=b;});
  t.after(async()=>{
    if(filho.exitCode===null && filho.signalCode===null) filho.kill('SIGTERM');
    assert.deepEqual(await fim,[0,null]);
    assert.equal(erros,'');
  });
  filho.stdout.setEncoding('utf8');
  let linha='';
  for await(const trecho of filho.stdout) {
    linha+=trecho;
    if(linha.includes('\n')) break;
  }
  const raiz=linha.trim();
  assert.match(raiz,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/);
  async function pedir(path,status=200,method='GET') {
    const r=await fetch(raiz+path,{method,redirect:'error',signal:AbortSignal.timeout(10000)});
    assert.equal(r.status,status,path);
    assert.equal(r.headers.get('cache-control'),'no-store');
    assert.equal(r.headers.has('set-cookie'),false);
    if(status===405) assert.equal(r.headers.get('allow'),'GET');
    const b=await r.json();
    assert.ok(!/"(gabarito|chave|enunciado|alternativas|opcoes|solucao|resposta|score|recibo|pontuacao|explicacao|permissao|publicado)"\s*:/.test(JSON.stringify(b)));
    return b;
  }
  const get=q=>pedir('/v1/catalog?'+q);

  await t.test('HTTP/1.1 exige um Host local e somente uma Origin local se enviada',async()=>{
    const {hostname,port,host}=new URL(raiz);
    async function status(cabecalhos) {
      // O cliente HTTP de alto nível normaliza cabeçalhos repetidos.
      const s=createConnection({host:hostname,port:Number(port)});
      s.setTimeout(3000,()=>s.destroy(new Error('Tempo esgotado')));
      try {
        await once(s,'connect');
        s.write(['GET /health HTTP/1.1',...cabecalhos,'Connection: close','',''].join('\r\n'));
        let resposta='';
        for await(const parte of s) resposta+=parte.toString();
        return Number(/^HTTP\/1\.1 (\d{3}) /.exec(resposta)?.[1]);
      } finally { s.destroy(); }
    }
    const h='Host: '+host, o='Origin: '+raiz;
    assert.equal(await status([h]),200);
    assert.equal(await status([h,o]),200);
    const recusas=[[h,'Host: outro.invalid'],[h,'Origin:'],[h,h],[h,o,o],
      [h,'Origin: http://outro.invalid'],['Host: outro.invalid'],[]];
    const codigos=[];
    for(const caso of recusas) codigos.push(await status(caso));
    assert.deepEqual(codigos,recusas.map(()=>400));
  });

  await t.test('saúde e lote fixo sem credenciais',async()=>{
    assert.deepEqual(await pedir('/health'),{estado:'ok',modo:'somente_consulta',
      lote:versao,cadernos:72,referencias:4146});
  });

  await t.test('as 4.146 referências coincidem campo a campo, em ordem, nas três páginas',async()=>{
    const d=consultaDocumentalComposta();
    assert.equal(d.versaoLote,versao);
    const direto=d.fonte.criarCatalogo(d.registros).buscar({limite:100});
    const itens=[];
    for(const [cursor,proximo] of [[0,30],[30,60],[60,null]]) {
      const b=await get('limite=30&cursor='+cursor);
      assert.equal(b.lote,versao);
      assert.equal(b.total,72);
      assert.equal(b.proximo,proximo);
      itens.push(...b.itens);
    }
    const todas=refs({itens});
    assert.equal(todas.length,4146);
    assert.equal(new Set(todas.map(o=>o.ocorrencia)).size,4146);
    assert.ok(todas.every(o=>o.tipo==='documental' && o.correcao==='indisponivel' &&
      o.resolucao==='indisponivel'));
    assert.ok(isDeepStrictEqual(itens,direto.itens),'Divergência da projeção documental');
  });

  await t.test('filtros por caderno, ingresso, aplicação, série e idioma',async()=>{
    const cet='prova=Unicamp&fase=2&dia=2&caderno=CET';
    const b=await get(cet);
    assert.deepEqual(b.itens.map(g=>[g.ocorrencias[0].edicao,g.ocorrencias.length]),[[2027,18],[2025,20]]);
    assert.equal((await get(cet+'&idioma=ingles')).total,0);
    assert.equal(refs(await get(cet+'&edicao=2025&anoAplicacao=2024')).length,20);
    assert.equal((await get('prova=ENEM&edicao=2020&anoAplicacao=2021')).total,2);
    const sp=refs(await get('prova=Provao+Paulista&serie=3&idioma=ingles'));
    assert.ok(sp.length>0 && sp.every(o=>o.prova==='Provão Paulista' && o.serie===3 && o.idioma==='Inglês'));
    assert.equal((await get('tipo=objetiva')).total,0);
  });

  await t.test('parâmetros inválidos chegam ao leitor e operações privadas ficam fora dele',async()=>{
    for(const q of ['limite=0','arquivo=externo','cursor=1&cursor=2'])
      assert.deepEqual(await pedir('/v1/catalog?'+q,400),{erro:'consulta_invalida'});
    for(const path of ['/v1/tentativas','/v1/tentativas/consultar','/v1/tentativas/responder','/v1/score']) {
      assert.deepEqual(await pedir(path,404),{erro:'rota_indisponivel'});
      assert.deepEqual(await pedir(path,405,'POST'),{erro:'somente_consulta'});
    }
    assert.deepEqual(await pedir('/v1/catalog',405,'POST'),{erro:'somente_consulta'});
    assert.equal((await pedir('/health')).lote,versao);
  });
});
