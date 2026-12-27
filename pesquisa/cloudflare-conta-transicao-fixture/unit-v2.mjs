// RAM unit logic only. This intentionally does NOT claim Web Locks/browser coverage.
import assert from "node:assert/strict";
import test from "node:test";
const lock={request:async(name,opts,fn)=>{assert.equal(name,LOCK_NAME);assert.deepEqual(opts,{mode:"exclusive",ifAvailable:true});return fn({name});}};
const store=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m};};
const current=s=>({status:200,body:{status:s}});
const active="admissao_confirmada",absent="sem_concessao_corrente";
const ack={status:204,corpoVazio:true};
function harness(options={}){
 const storage=options.storage||store(),calls=[],views=[];let status=options.initial||absent;
 const transport={current:async()=>{calls.push("current");return options.current?options.current(status):current(status);},
 mutar:async a=>{calls.push(a);assert.equal(storage.getItem(GUARD_KEY),GUARD_PENDING);if(options.mutar)return options.mutar(a);
 status=a==="admit"?active:absent;return ack;}};
 const c=criarTransicaoContaFixture({locks:options.locks===undefined?lock:options.locks,storage,transport,publicar:v=>views.push(v)});
 return {storage,c,calls,views};
}
test("admit, revoke, forget only explicit + canonical current both sides",async()=>{
 const h=harness();
 assert.equal(await h.c.verificar(),absent);
 assert.equal(await h.c.agir("admit"),active);
 assert.equal(await h.c.agir("revoke"),absent);assert.equal(h.storage.m.size,0);
 assert.equal(await h.c.agir("admit"),active);
 assert.equal(await h.c.agir("forget-browser"),absent);
 assert.equal(h.storage.m.size,0);
 assert.equal(h.calls.filter(x=>x!=="current").join(","),"admit,revoke,admit,forget-browser");
 assert.ok(h.views.every(v=>Object.keys(v).join(",")==="status,texto"));
});
test("unsupported locks and occupied never touch transport",async()=>{
 for(const [locks,expected] of [[null,"sem_coordenacao"],[{request:async(_n,_o,fn)=>fn(null)},"ocupado"]]){
 const h=harness({locks});assert.equal(await h.c.agir("admit"),expected);assert.equal(await h.c.verificar(),expected);assert.deepEqual(h.calls,[]);
 }
});
test("ack loss sticky across controller recreation; current does not unlock",async()=>{
 const h=harness({mutar:async()=>{throw Error("lost")}});
 await h.c.verificar();assert.equal(await h.c.agir("admit"),"transicao_inconclusiva");
 const h2=harness({storage:h.storage});assert.equal(await h2.c.verificar(),"transicao_inconclusiva");assert.equal(await h2.c.agir("admit"),"transicao_inconclusiva");assert.deepEqual(h2.calls,[]);
});
test("unexpected final response or readback mismatch remains sticky",async()=>{
 for(const result of [{status:403,corpoVazio:true},ack]){
 const h=harness({mutar:async()=>result});await h.c.verificar();
 assert.equal(await h.c.agir("admit"),"transicao_inconclusiva");assert.equal(h.storage.getItem(GUARD_KEY),GUARD_PENDING);
 }
});
test("storage write unavailable prevents mutation",async()=>{
 const storage=store();storage.setItem=()=>{throw Error("blocked")};const h=harness({storage});
 await h.c.verificar();assert.equal(await h.c.agir("admit"),"sem_coordenacao");assert.deepEqual(h.calls,["current","current"]);
});
test("read status malformed, 403 or extra identity not trusted",async()=>{
 for(const r of [{status:403,body:null},{status:503,body:null},{status:200,body:{status:active,other:1}}]){
 const h=harness({current:()=>r});assert.equal(await h.c.verificar(),"indisponivel");assert.equal(await h.c.agir("revoke"),"rever");
 assert.deepEqual(h.calls,["current"]);
 }
});
test("late read invalidated before result; no stale confirmed UI",async()=>{
 let end;const h=harness({current:()=>new Promise(r=>end=r)});
 const pending=h.c.verificar();while(!end)await Promise.resolve();
 h.c.invalidar();end(current(active));
 assert.equal(await pending,"rever");assert.equal(h.c.estado().status,"rever");
 assert.ok(!h.views.some(v=>v.status===active));
});
test("explicit stale gesture not automatically re-issued, duplicate click no queue",async()=>{
 let finish;const h=harness({mutar:()=>new Promise(r=>finish=r)});
 await h.c.verificar();const p=h.c.agir("admit");while(!finish)await Promise.resolve();
 await h.c.agir("admit");assert.equal(h.calls.filter(x=>x==="admit").length,1);
 finish({status:503,corpoVazio:true});assert.equal(await p,"transicao_inconclusiva");
 assert.equal(h.calls.filter(x=>x==="admit").length,1);
});

const denied="acesso_nao_confirmado_403";
const exact403={status:403,body:null,corpoVazio:true};
test("403 permits only explicit forget with fresh 403 and current absent afterward",async()=>{
 let now=denied;const calls=[];const storage=store();
 const c=criarTransicaoContaFixture({locks:lock,storage,transport:{
  current:async()=>{calls.push("current");return now===denied?exact403:current(now);},
  mutar:async a=>{calls.push(a);assert.equal(storage.getItem(GUARD_KEY),GUARD_PENDING);
   assert.ok(["forget-browser","admit"].includes(a));now=a==="forget-browser"?absent:active;return ack;}
 }});
 assert.equal(await c.verificar(),denied);assert.deepEqual(calls,["current"]);
 assert.equal(await c.agir("admit"),"rever");assert.equal(await c.verificar(),denied);
 assert.equal(await c.agir("revoke"),"rever");assert.equal(await c.verificar(),denied);
 assert.equal(await c.agir("forget-browser"),absent);assert.equal(storage.m.size,0);
 assert.equal(await c.agir("admit"),active);assert.equal(storage.m.size,0);
 assert.deepEqual(calls.filter(x=>x!=="current"),["forget-browser","admit"]);
});
test("403 may be unapproved authority: API 403 never confirms local removal/absence",async()=>{
 const h=harness({current:()=>exact403,mutar:async()=>({status:403,corpoVazio:true})});
 assert.equal(await h.c.verificar(),denied);
 assert.equal(await h.c.agir("forget-browser"),"transicao_inconclusiva");
 assert.equal(h.storage.getItem(GUARD_KEY),GUARD_PENDING);
 await h.c.verificar();await h.c.agir("admit");await h.c.agir("revoke");await h.c.agir("forget-browser");
 assert.deepEqual(h.calls,["current","current","forget-browser"]);
});
test("non-empty 403, extra DTO, 503, transport failure do not authorize forget",async()=>{
 for(const get of [()=>({status:403,body:null,corpoVazio:false}),()=>({...exact403,extra:true}),
   ()=>({status:503,body:null,corpoVazio:true}),()=>{throw Error("network")}]) {
   const h=harness({current:get});assert.equal(await h.c.verificar(),"indisponivel");
   assert.equal(await h.c.agir("forget-browser"),"rever");assert.deepEqual(h.calls,["current"]);
 }
});
test("403 arriving under an earlier active gesture requires separate explicit forget",async()=>{
 let n=0;const h=harness({current:()=>++n===1?current(active):exact403});
 assert.equal(await h.c.verificar(),active);assert.equal(await h.c.agir("forget-browser"),denied);
 assert.deepEqual(h.calls,["current","current"]);assert.equal(h.storage.m.size,0);
});
test("foreign-cookie removal ack loss and 204 with non-absent readback stay sticky",async()=>{
 for(const mutate of [async()=>{throw Error("ack lost")},async()=>ack]){
  const h=harness({current:()=>exact403,mutar:mutate});
  assert.equal(await h.c.verificar(),denied);assert.equal(await h.c.agir("forget-browser"),"transicao_inconclusiva");
  assert.equal(h.storage.getItem(GUARD_KEY),GUARD_PENDING);
  const other=harness({storage:h.storage,current:()=>exact403});await other.c.verificar();await other.c.agir("forget-browser");
  assert.deepEqual(other.calls,[]);
 }
});
test("foreign-cookie forget under concurrent lock contention does not queue mutation",async()=>{
 let occupied=false;const locks={request:async(_n,_o,fn)=>fn(occupied?null:{})};
 const h=harness({locks,current:()=>exact403});
 assert.equal(await h.c.verificar(),denied);occupied=true;
 assert.equal(await h.c.agir("forget-browser"),"ocupado");occupied=false;
 assert.deepEqual(h.calls,["current"]);assert.equal(h.storage.m.size,0);
 // No automatic follow-up action when the lock is released.
 assert.equal(h.c.estado().status,"ocupado");
});
