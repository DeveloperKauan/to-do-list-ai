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
