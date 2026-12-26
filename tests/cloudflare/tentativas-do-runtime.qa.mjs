import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

const origem='https://prepara-runtime-fixture.invalid';
test('workerd SQLite DO: núcleo escritor exato, duas sessões sintéticas, rollback e persistência local',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'prepara-do-fixture-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const b=await build({entryPoints:[fileURLToPath(new URL('./tentativas-do-worker-fixture.mjs',import.meta.url))],
    bundle:true,format:'esm',platform:'browser',write:false,absWorkingDir:dir});
  assert.equal(b.outputFiles.length,1);
  const script=b.outputFiles[0].text;
  assert.doesNotMatch(script,/from\s+["']node:/);
  let egress=0;
  function montar(){
    const opts=convertV4MiniflareOptions({name:'prepara-tentativas-fixture-local',modules:true,script,
      compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,
      durableObjects:{QA_DO:{className:'PreparaTentativasFixtureDO',useSQLite:true}},
      outboundService:()=>{egress++;return new Response(null,{status:503});}});
    // Miniflare v5: persistência explícita do recurso, não a antiga chave
    // durableObjectsPersist do converter V4.
    return new Miniflare({...opts,resourcePersistencePath:dir,telemetry:{enabled:false}});
  }
  let mf=montar();
  async function stub(id='treino-fixture'){
    await mf.ready;
    const ns=await mf.getDurableObjectNamespace('QA_DO');
    return ns.get(ns.idFromName(id));
  }
  async function acao(s,p){
    const r=await s.fetch(origem+'/__qa/'+p,{method:'POST'});
    assert.equal(r.status,200,p+' '+(r.status===200?'':await r.text()));
    return r.json();
  }
  try{
    const outer=await mf.dispatchFetch(origem+'/__qa/a1-iniciar',{method:'POST'});
    assert.equal(outer.status,404);await outer.text();
    let s=await stub();
    const proibido=await s.fetch(origem+'/__qa/a1-iniciar',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"dono":"fixture-aluno-b"}'});
    assert.equal(proibido.status,404);await proibido.arrayBuffer();
    const contagem=await acao(await stub('changes-fixture'),'changes-canary');
    assert.deepEqual(contagem,{rowsWritten:3,changes:1,zeroChanges:0,rollback:true});
    const inicio=await acao(s,'a1-iniciar');
    assert.equal(inicio.situacao,'iniciada');assert.equal(inicio.cursor,0);
    const a2=await acao(s,'a2-retomar');
    assert.equal(a2.treinoId,inicio.treinoId);assert.equal(a2.cursor,0);
    assert.deepEqual(await acao(s,'b1-probe-a'),{leituraNula:true,abertura:'indisponivel'});
    const dois=await Promise.all([acao(s,'a1-abrir'),acao(s,'a2-abrir')]);
    assert.deepEqual(dois.map(x=>x.situacao).sort(),['aberta','repetida']);
    assert.equal(dois[0].recibo,dois[1].recibo);
    assert.equal((await acao(s,'a2-retomar')).reciboAtual,dois[0].recibo);
    const falha=await acao(s,'a1-falha');
    assert.equal(falha.rollback,true);assert.equal(falha.vista.cursor,0);
    assert.equal(falha.vista.reciboAtual,dois[0].recibo);
    assert.equal(falha.vista.resumo.respondidas,0);
    const pulado=await acao(s,'a2-pular');assert.equal(pulado.cursor,1);assert.equal(pulado.resumo.puladas,1);
    const motivo=await acao(s,'a2-motivo');assert.equal(motivo.situacao,'registrada');
    assert.deepEqual(await acao(s,'a1-motivo'),{situacao:'confirmado',motivo:'nao-estudei-conteudo',recibo:motivo.recibo});
    assert.deepEqual(await acao(s,'revogar-a1'),{estado:'revogada_fixture'});
    assert.deepEqual(await acao(s,'a1-revogado'),{leituraNegada:true,mutacaoNegada:true});
    const q2=await acao(s,'a2-abrir-2');assert.equal(q2.cursor,1);assert.equal(q2.situacao,'aberta');
    assert.notEqual(q2.recibo,dois[0].recibo);
    const fim=await acao(s,'a2-responder-2');
    assert.equal(fim.estado,'concluido');assert.equal(fim.cursor,2);
    assert.deepEqual(fim.resumo,{respondidas:1,puladas:1,acertos:0,erros:0,semCorrecao:1});
    const b1=await acao(s,'b1-iniciar');
    assert.equal(b1.situacao,'iniciada');assert.notEqual(b1.treinoId,inicio.treinoId);
    assert.equal((await acao(s,'b1-retomar')).cursor,0);
    const guard=await acao(await stub('schema-invalido-fixture'),'schema-divergente');
    assert.deepEqual(guard,{recusado:true,nomes:['outra_fixture']});
    await mf.dispose();mf=montar();s=await stub();
    const apos=await acao(s,'a2-final');
    assert.equal(apos.treinoId,inicio.treinoId);assert.equal(apos.cursor,2);
    assert.deepEqual(apos.resumo,fim.resumo);
    assert.deepEqual(await acao(s,'a1-revogado'),{leituraNegada:true,mutacaoNegada:true});
    assert.equal((await acao(s,'b1-retomar')).treinoId,b1.treinoId);
    assert.equal(egress,0);
  }finally{await mf.dispose();}
});
