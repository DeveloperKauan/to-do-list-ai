import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID,randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {criarApi} from '../servidor/api.mjs';
import {abrirTentativas} from '../servidor/tentativas.mjs';
import {dados,fonte} from './fonte-ficticia.mjs';
const options={versaoLote:'rev-1',origem:'http://localhost:3999',chavePrivada:randomBytes(32)};
const ref=({id,versao,ocorrencia})=>({id,versao,ocorrencia});
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'prepara-regressao-'));const db=join(root,'db.sqlite');
 const cred=randomBytes(32).toString('base64url'),who=randomUUID();let app=null;
 t.after(async()=>{if(app)await app.close();rmSync(root,{recursive:true,force:true})});
 const make=(registros,override={})=>{const storage=abrirTentativas(db);let server;
   try{server=criarApi({registros,fonte,tentativas:storage,autenticar:async s=>s===cred?who:null,...options,...override})}catch(e){storage.fechar();throw e}
   return{storage,server};
 };
 return {make,async start(registros,override={}){
  if(app)await app.close();const {storage,server}=make(registros,override);server.listen(0,'127.0.0.1');await once(server,'listening');
  const call=async(p,body)=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/v1/'+p,body?{method:'POST',headers:{Authorization:'Bearer '+cred,'Content-Type':'application/json'},body:JSON.stringify(body)}:{});return {status:r.status,body:await r.json()}};
  app={call,async close(){server.closeAllConnections();await new Promise(ok=>server.close(ok));storage.fechar();app=null;}};return app;
 }};
}
test('política de importação: ocorrência canônica repetida é inválida mesmo em ID já vetado',async t=>{
 const local=fixture(t);
 const item={...dados[0],id:'f-sintetica-em-auditoria',ocorrencia:'a'};
 const veto={id:item.id,publicado:false,correcao:'anulada'};
 const registros=[...dados,item,{...item},veto];
 assert.throws(()=>local.make(registros),{name:'TypeError',message:'Ocorrência privada duplicada'});
 // Em lote limpo, manter o veto e não prejudicar o item regular.
 const app=await local.start([...dados,item,veto]);
 const cat=await app.call('catalog');
 assert.equal(cat.status,200);
 assert.equal(cat.body.itens.some(i=>i.id===item.id),false);
 const regular=await app.call('tentativas',{...ref(dados[0]),operacao:randomUUID()});
 assert.equal(regular.status,200);
});
test('retificação usa edição de lote imutável: nova correção autorizada e recibos anteriores desatualizados',async t=>{
 const local=fixture(t);
 const app=await local.start(dados);let old=await app.call('tentativas',{...ref(dados[0]),operacao:randomUUID()});assert.equal(old.status,200);
 const oldFinish=await app.call('tentativas/responder',{recibo:old.body.recibo,alternativa:'B',chute:false});assert.equal(oldFinish.status,200);assert.equal(oldFinish.body.correcao.acertou,true);
 const next=structuredClone(dados);next[0].solucao='TEXTO FICTÍCIO REVISADO';next[0].gabarito='A';
 const app2=await local.start(next,{versaoLote:'rev-2'});
 let fresh=await app2.call('tentativas',{...ref(next[0]),operacao:randomUUID()});assert.equal(fresh.status,200);
 const finish=await app2.call('tentativas/responder',{recibo:fresh.body.recibo,alternativa:'A',chute:false});assert.equal(finish.status,200);assert.equal(finish.body.correcao.acertou,true);assert.equal(finish.body.correcao.explicacao,next[0].solucao);
 const obsolete=await app2.call('tentativas/consultar',{recibo:old.body.recibo});assert.equal(obsolete.status,409);
});
