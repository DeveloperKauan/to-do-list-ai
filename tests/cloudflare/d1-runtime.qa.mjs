import test from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
test('workerd D1: batch rollback, UPDATE 0 não aborta, primeira primária e ausência de transação síncrona',async()=>{
  let egress=0;
  const opts=convertV4MiniflareOptions({name:'prepara-d1-canary-local',modules:true,
    script:'export default {fetch(){return new Response(null,{status:404})}}',
    compatibilityDate:'2026-12-17',host:'127.0.0.1',port:0,cf:false,d1Databases:{QA_D1:'fixture-canary-d1'},
    outboundService:()=>{egress++;return new Response(null,{status:503});}});
  const mf=new Miniflare({...opts,telemetry:{enabled:false}});
  try{
    await mf.ready;const db=await mf.getD1Database('QA_D1');
    await db.prepare('CREATE TABLE fixture_canary(id TEXT PRIMARY KEY, valor INTEGER NOT NULL CHECK(valor>=0)) STRICT').run();
    const zero=await db.batch([db.prepare('INSERT INTO fixture_canary VALUES (?,?)').bind('zero-commit',1),
      db.prepare('UPDATE fixture_canary SET valor=valor+1 WHERE id=?').bind('inexistente')]);
    assert.equal(zero[1].meta.changes,0);
    const s=db.withSession('first-primary');
    assert.equal((await s.prepare('SELECT valor FROM fixture_canary WHERE id=?').bind('zero-commit').first()).valor,1);
    await assert.rejects(db.batch([db.prepare('INSERT INTO fixture_canary VALUES (?,?)').bind('rollback-a',1),
      db.prepare('INSERT INTO fixture_canary VALUES (?,?)').bind('rollback-b',-1)]));
    assert.equal((await s.prepare('SELECT count(*) AS n FROM fixture_canary WHERE id LIKE ?').bind('rollback-%').first()).n,0);
    await assert.rejects(db.prepare('BEGIN').run());
    assert.equal(typeof db.transactionSync,'undefined');
    assert.equal(egress,0);
  }finally{await mf.dispose();}
});
