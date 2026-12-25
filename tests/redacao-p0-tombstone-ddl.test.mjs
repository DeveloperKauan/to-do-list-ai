import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
test('DDL exato da fixture preserva marca contra INSERT OR REPLACE com recursive_triggers desligado',async t=>{
  const fonte=await readFile(new URL('../servidor/redacao-p0-local.mjs',import.meta.url),'utf8');
  // Extrair a mesma DDL da fábrica: nenhum acesso ao banco privado do P0 ou SQL por HTTP.
  const ddl=fonte.match(/function abrirRegistro\(\) \{[\s\S]*?db\.exec\(\x60([\s\S]*?)\x60\);/)?.[1];
  assert.ok(ddl);
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  db.exec('PRAGMA recursive_triggers=OFF');db.exec(ddl);
  assert.equal(db.prepare('PRAGMA recursive_triggers').get().recursive_triggers,0);
  const novo=db.prepare("INSERT INTO redacao(recibo,titular,operacao,formato,criada) VALUES (?,?,?,'pdf','synthetic')");
  const a={r:randomUUID(),t:'alunoA',op:randomUUID()},b={r:randomUUID(),t:'alunoA',op:randomUUID()},c={r:randomUUID(),t:'alunoB',op:randomUUID()};
  for(const i of [a,b,c])novo.run(i.r,i.t,i.op);
  const rv=randomUUID();
  db.prepare("UPDATE redacao SET corretor='revisor',correcao=?,criterio='Coesão',comentario='Comentário sintético.',publicada='synthetic' WHERE recibo=?").run(rv,a.r);
  const retiro=randomUUID(),prova=randomUUID();
  const marca=db.prepare('INSERT INTO redacao_retiradas(titular,operacao_envio,operacao_retirada,comprovante,corretor,correcao) VALUES (?,?,?,?,?,?)');
  marca.run(a.t,a.op,retiro,prova,'revisor',rv);
  const snapshot=()=>({marcas:db.prepare('SELECT * FROM redacao_retiradas ORDER BY titular,operacao_envio').all(),
    ativos:db.prepare('SELECT * FROM redacao ORDER BY recibo').all()});
  const antes=snapshot();
  assert.equal(antes.marcas.length,1);assert.equal(antes.ativos.length,2);
  const rep=db.prepare('INSERT OR REPLACE INTO redacao_retiradas(titular,operacao_envio,operacao_retirada,comprovante,corretor,correcao) VALUES (?,?,?,?,?,?)');
  for(const args of [
    // Contraprova original: colisão de retirada e novo alvo ativo.
    [b.t,b.op,retiro,randomUUID(),null,null],
    // Colisões da origem, do comprovante e da operação de revisão.
    [a.t,a.op,randomUUID(),randomUUID(),null,null],
    [c.t,c.op,randomUUID(),prova,null,null],
    [b.t,b.op,randomUUID(),randomUUID(),'revisor',rv],
  ]){
    assert.throws(()=>rep.run(...args),/marca_imutavel/);
    assert.deepEqual(snapshot(),antes);
  }
  assert.throws(()=>db.prepare('UPDATE OR REPLACE redacao_retiradas SET comprovante=?').run(randomUUID()),/marca_imutavel/);
  assert.throws(()=>db.prepare('DELETE FROM redacao_retiradas').run(),/marca_imutavel/);
  assert.throws(()=>novo.run(randomUUID(),a.t,a.op),/envio_retirado/);
  assert.throws(()=>db.prepare("UPDATE redacao SET corretor='revisor',correcao=?,criterio='Coesão',comentario='Comentário sintético.',publicada='synthetic' WHERE recibo=?").run(rv,b.r),/revisao_retirada/);
  assert.deepEqual(snapshot(),antes);
  // Uma nova retirada não conflitante continua possível.
  marca.run(c.t,c.op,randomUUID(),randomUUID(),null,null);
  assert.equal(snapshot().marcas.length,2);assert.deepEqual(snapshot().ativos.map(i=>i.recibo),[b.r]);
});
