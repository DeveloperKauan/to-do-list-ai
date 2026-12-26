import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {iniciarRedacaoGreenFixture} from './redacao-green-fixture.mjs';
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');

test('Green fixture serve app real e só a leitura P0, com estado no processo sintético',async()=>{
  const lab=await iniciarRedacaoGreenFixture();
  const get=async p=>{const r=await fetch(lab.url+p);assert.equal(r.status,200);return r.json()};
  try{
    const app=await fetch(lab.url+'/app.js');
    assert.equal(blob(Buffer.from(await app.arrayBuffer())),'9b25efa1f672fa4ef83582e83bda15b2f7ef3057');
    const estatico=readFileSync(new URL('../prepara/boot.js',import.meta.url),'utf8');
    assert.ok(!estatico.includes('qa-redacao')&&!estatico.includes('montarRedacaoFixture'));
    const boot=await fetch(lab.url+'/boot.js');
    assert.match(await boot.text(),/montarRedacaoFixture/);
    const a=await get('/qa/redacao/resumo');
    assert.deepEqual(a,{situacao:'ok',dados:{redacao:{estado:'devolutiva_disponivel'}}});
    const d=await get('/qa/redacao/devolutiva');
    assert.deepEqual(d,{situacao:'ok',dados:{estado:'devolutiva_disponivel',criterio:'Coesão',
      comentario:'<em>Comentário sintético A</em> Ligue os argumentos de seu texto de teste.'}});
    for(const p of ['/api/redacao/status','/qa/redacao/resumo?titular=alunoA','/servidor/redacao-p0-local.mjs',
      '/exemplos-redacao/folha-sintetica.pdf']){
      const r=await fetch(lab.url+p);assert.equal(r.status,404,p);await r.arrayBuffer();
    }
    const recusada=await fetch(lab.url+'/qa/redacao/devolutiva',{method:'POST'});assert.equal(recusada.status,405);await recusada.arrayBuffer();
    await lab.trocarPerfil('alunoB');
    assert.deepEqual(await get('/qa/redacao/resumo'),{situacao:'ok',dados:{redacao:{estado:'aguardando_revisao'}}});
    assert.deepEqual(await get('/qa/redacao/devolutiva'),{situacao:'ok',dados:{estado:'aguardando_revisao'}});
    await lab.trocarPerfil(null);
    assert.deepEqual(await get('/qa/redacao/resumo'),{situacao:'indisponivel',dados:{redacao:{estado:'indisponivel'}}});
    assert.deepEqual(await get('/qa/redacao/devolutiva'),{situacao:'indisponivel',dados:{estado:'indisponivel'}});
    assert.equal(lab.pinos,23);
  }finally{await lab.fechar();}
});
