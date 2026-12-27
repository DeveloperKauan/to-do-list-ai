#!/usr/bin/env python3
"""Browser-only COOPERATIVE transition guard proof: synthetic loopback server,
two pages in one Chromium context, actual Web Locks / HttpOnly cookie jar.

Does NOT run V2.3 Worker, Access, real bootstrap, real credentials or the green
app. It models only status/late-header semantics using fictitious A/B grants.
The last scenarios deliberately bypass the controller to show why this is not
an authorization or non-cooperating-tab guarantee. No Internet or deployment.
"""
import argparse
import hashlib
import json
import pathlib
import re
import socket
import threading
from collections import Counter
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

MODULE_SHA="d92ac4e2424839b2da36a61d8c930512a7a42bd27196821719400fe2fb6572c5"
KEY="prepara-qa-conta-transicao-v1"
ACTS=("current","admit","revoke","forget-browser")
HTML="""<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>QA sintética de transição</title>
<h1>QA sintética — sem conta real</h1><p id="status" role="status"></p>
<button id="verify">Verificar acesso</button><button id="admit">Admitir fixture</button>
<button id="revoke">Revogar esta fixture</button><button id="forget-browser">Remover acesso local da fixture</button>
<script type="module">
import {criarTransicaoContaFixture,GUARD_KEY} from "/controller.mjs";
const profile=PROFILE;
const noLocks=NOLOCKS;
const send=(action)=>fetch("/fixture/"+action,{method:"POST",credentials:"same-origin",cache:"no-store",
 headers:{"X-Prepara-Check":"qa-progress-v2","X-Fixture-Authority":profile}});
const transport={
 async current(){const r=await send("current");
  if(r.status===200)return {status:r.status,body:await r.json()};
  return {status:r.status,body:null,corpoVazio:(await r.arrayBuffer()).byteLength===0};},
 async mutar(action){const r=await send(action);return {status:r.status,corpoVazio:(await r.arrayBuffer()).byteLength===0};}
};
const c=criarTransicaoContaFixture({locks:noLocks?null:navigator.locks,storage:localStorage,transport,
 publicar(s){const p=document.querySelector("#status");p.dataset.status=s.status;p.textContent=s.texto;}});
window.fixtureCompleted=0;
function instrument(promise){void promise.finally(()=>{window.fixtureCompleted++;});}
document.querySelector("#verify").onclick=()=>instrument(c.verificar());
for(const a of ["admit","revoke","forget-browser"])document.getElementById(a).onclick=()=>instrument(c.agir(a));
window.addEventListener("storage",e=>{if(e.key===GUARD_KEY||e.key===null)c.invalidar();});
window.addEventListener("focus",()=>c.invalidar());
document.addEventListener("visibilitychange",()=>{if(document.hidden)c.invalidar();});
// Deliberate uncooperative transport for the last counterexamples ONLY.
window.rawFixture=async action=>{const r=await send(action);return {status:r.status,body:r.status===200?await r.json():null};};
window.fixtureReady=true;
</script></html>"""
class Held:
    def __init__(self,drop=False):
        self.entered=threading.Event();self.release=threading.Event();self.drop=drop
class Model:
    def __init__(self):
        self.mu=threading.Lock();self.active={};self.calls=Counter();self.denied=Counter();self.holds={}
    def plan(self,actor,action,drop=False):
        with self.mu:
            h=Held(drop);self.holds[(actor,action)]=h;return h
    def mutations(self):
        with self.mu:return {k:v for k,v in self.calls.items() if k[1]!="current"}
    def snapshot(self):
        with self.mu:return dict(self.active)
    def call(self,actor,action,cookie):
        with self.mu:
            self.calls[(actor,action)]+=1
            if action=="current":
                if cookie is None:return 200,{"status":"sem_concessao_corrente"},None,None
                if cookie==actor and self.active.get(cookie) is True:return 200,{"status":"admissao_confirmada"},None,None
                return 403,None,None,None
            if action=="admit":
                if cookie is not None:return 403,None,None,None
                self.active[actor]=True
                clear="qa_fixture="+actor+"; Path=/; HttpOnly; SameSite=Strict"
            elif action=="revoke":
                if cookie!=actor or actor not in self.active:return 403,None,None,None
                self.active[actor]=False
                clear="qa_fixture=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict"
            else: # forget-browser: strictly local; intentionally does not inspect grant.
                clear="qa_fixture=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict"
            hold=self.holds.pop((actor,action),None)
            return 204,None,clear,hold

def server_for(module):
    model=Model()
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*_):pass
        def send(self,status,raw=b"",content_type="application/json",cookie=None):
            self.send_response(status);self.send_header("Cache-Control","no-store")
            self.send_header("Content-Type",content_type);self.send_header("Content-Length",str(len(raw)))
            if cookie:self.send_header("Set-Cookie",cookie)
            self.end_headers()
            if raw:self.wfile.write(raw)
        def do_GET(self):
            if self.headers.get("Host")!=host:return self.send(400)
            if self.path=="/controller.mjs":return self.send(200,module,"text/javascript")
            if self.path=="/favicon.ico":return self.send(404)
            if self.path not in ("/A","/B","/U","/sem-lock"):return self.send(404)
            profile=self.path[1:] if self.path in ("/A","/B","/U") else "A"
            raw=HTML.replace("PROFILE",json.dumps(profile)).replace("NOLOCKS",str(self.path=="/sem-lock").lower()).encode()
            return self.send(200,raw,"text/html; charset=utf-8")
        def do_POST(self):
            if self.path not in ("/fixture/"+v for v in ACTS):return self.send(404)
            actor=self.headers.get("X-Fixture-Authority");act=self.path.split("/")[-1]
            if self.headers.get("Host")!=host or self.headers.get("Origin")!=origin or actor not in ("A","B","U") or self.headers.get("X-Prepara-Check")!="qa-progress-v2":
                return self.send(403)
            # U represents an unapproved authority, NOT an identity read from a 403.
            # It cannot use forget-browser even when the client explicitly asks.
            if actor=="U":
                with model.mu:model.denied[(actor,act)]+=1
                return self.send(403)
            if self.headers.get("Content-Length","0")!="0":return self.send(400)
            vals=[v.strip().split("=",1)[1] for v in self.headers.get("Cookie","").split(";") if v.strip().startswith("qa_fixture=")]
            if len(vals)>1:return self.send(403)
            status,body,cookie,held=model.call(actor,act,vals[0] if vals else None)
            if held:
                # Pause BEFORE sending any headers, not merely JS/body delivery.
                held.entered.set()
                if not held.release.wait(12):return self.send(503)
                if held.drop:
                    self.close_connection=True
                    try:self.connection.shutdown(socket.SHUT_RDWR)
                    except OSError:pass
                    return
            raw=json.dumps(body,separators=(",",":")).encode() if body is not None else b""
            try:self.send(status,raw,cookie=cookie)
            except (BrokenPipeError,ConnectionResetError):pass
    srv=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    host="127.0.0.1:"+str(srv.server_port);origin="http://"+host
    thread=threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
    return srv,thread,origin,model

class Case:
    def __init__(self,browser,module):
        self.srv,self.thread,self.origin,self.model=server_for(module)
        self.ctx=browser.new_context(service_workers="block")
        self.errors=[];self.egress=[]
        def route(r):
            self.egress.append(True);r.abort()
        # Local requests are not intercepted: the Python test may be waiting
        # for the loopback server's header barrier. Anything else is blocked.
        self.ctx.route(re.compile(r"^(?!"+re.escape(self.origin)+r"/)"),route)
        self.pages=[];self.held=[]
    def page(self,profile):
        p=self.ctx.new_page();self.pages.append(p)
        p.on("pageerror",lambda _:self.errors.append(True))
        p.goto(self.origin+"/"+profile,wait_until="domcontentloaded")
        p.wait_for_function("window.fixtureReady === true")
        return p
    def plan(self,actor,action,drop=False):
        h=self.model.plan(actor,action,drop);self.held.append(h);return h
    def close(self):
        for h in self.held:h.release.set()
        self.ctx.close();self.srv.shutdown();self.srv.server_close();self.thread.join(timeout=3)
        assert not self.errors and not self.egress, "page error or attempted external request"
    def mark(self,p):
        return p.evaluate("(k)=>({value:localStorage.getItem(k),keys:Object.keys(localStorage).sort()})",KEY)
    def lock_free(self,p):
        # Read-only capability check; wait for canceled/closed lock owner to release.
        p.wait_for_function("async k=>navigator.locks.request(k,{mode:'exclusive',ifAvailable:true},lock=>!!lock)",arg=KEY,timeout=6000)
    def state(self,p,s):
        p.wait_for_function("s=>document.querySelector('#status').dataset.status===s",arg=s,timeout=6000)
    def gesture(self,p,button,s=None):
        completed=p.evaluate("window.fixtureCompleted")
        p.locator("#"+button).click()
        if s:
            p.wait_for_function("n=>window.fixtureCompleted>n",arg=completed,timeout=6000)
            self.state(p,s)
    def verify(self,p,s):self.gesture(p,"verify",s)
    def act(self,p,a,s=None):self.gesture(p,a,s)
    def raw(self,p,a):return p.evaluate("a=>window.rawFixture(a)",a)
    def raw_start(self,p,a):p.evaluate("a=>{window.rawResult=null;window.rawFixture(a).then(r=>window.rawResult=r);}",a)
    def raw_done(self,p):
        p.wait_for_function("window.rawResult!==null");return p.evaluate("window.rawResult")
    def no_cookie_state(self,p):
        assert self.mark(p)=={"value":None,"keys":[]}
    def guard_pending(self,p):
        assert self.mark(p)=={"value":"pendente","keys":[KEY]}
    def begin(self,a):
        assert a.evaluate("typeof navigator.locks?.request==='function'")
        self.verify(a,"sem_concessao_corrente");self.act(a,"admit","admissao_confirmada")
        self.no_cookie_state(a)

def run(browser,module):
    tests=[]
    def check(name,fn):
        c=Case(browser,module)
        try:fn(c);tests.append(name);print(json.dumps({"case":name,"ok":True}),flush=True)
        finally:c.close()
    def cooper(c,operation):
        a=c.page("A");b=c.page("B");c.begin(a)
        h=c.plan("A",operation);c.act(a,operation)
        assert h.entered.wait(6);c.guard_pending(b);c.state(a,"transicao_pendente")
        before=c.model.mutations()
        c.verify(b,"ocupado");c.act(b,"admit","ocupado")
        assert c.model.mutations()==before # not queued under the lock
        h.release.set();c.lock_free(b);c.no_cookie_state(b)
        c.verify(b,"sem_concessao_corrente");c.act(b,"admit","admissao_confirmada")
        assert c.raw(b,"current")=={"status":200,"body":{"status":"admissao_confirmada"}}
        c.verify(a,"acesso_nao_confirmado_403");c.act(a,"revoke","rever")
        assert c.model.snapshot()=={"A":operation=="forget-browser","B":True}
        assert c.model.mutations()=={("A","admit"):1,("A",operation):1,("B","admit"):1}
        c.no_cookie_state(b)
    check("revoke_headers_serializados",lambda c:cooper(c,"revoke"))
    check("forget_headers_serializados",lambda c:cooper(c,"forget-browser"))
    def held_admit(c):
        a=c.page("A");b=c.page("B");c.verify(a,"sem_concessao_corrente")
        h=c.plan("A","admit");c.act(a,"admit");assert h.entered.wait(6)
        c.guard_pending(b);c.verify(b,"ocupado");c.act(b,"admit","ocupado")
        assert c.model.mutations()=={("A","admit"):1}
        h.release.set();c.lock_free(b);c.no_cookie_state(b)
        c.verify(b,"acesso_nao_confirmado_403");c.act(b,"admit","rever")
        c.verify(a,"admissao_confirmada")
        assert c.model.mutations()=={("A","admit"):1}
    check("admit_antigo_sem_fila",held_admit)
    def no_locks(c):
        a=c.page("sem-lock");c.verify(a,"sem_coordenacao");c.act(a,"admit","sem_coordenacao")
        assert not c.model.calls;c.no_cookie_state(a)
    check("sem_weblocks_fechado",no_locks)
    def ack_lost(c):
        a=c.page("A");b=c.page("B");c.begin(a)
        h=c.plan("A","revoke",drop=True);c.act(a,"revoke");assert h.entered.wait(6)
        h.release.set();c.state(a,"transicao_inconclusiva");c.guard_pending(b)
        c.verify(b,"transicao_inconclusiva");c.act(b,"admit","transicao_inconclusiva")
        a.reload();a.wait_for_function("window.fixtureReady===true");c.verify(a,"transicao_inconclusiva")
        assert c.model.mutations()=={("A","admit"):1,("A","revoke"):1}
        assert c.model.snapshot()=={"A":False}
    check("ack_perdido_marcador_persistente",ack_lost)
    def close_pending(c):
        a=c.page("A");b=c.page("B");c.begin(a)
        h=c.plan("A","forget-browser");c.act(a,"forget-browser");assert h.entered.wait(6)
        c.guard_pending(b);a.close();c.lock_free(b)
        c.verify(b,"transicao_inconclusiva");c.act(b,"admit","transicao_inconclusiva")
        assert c.model.mutations()=={("A","admit"):1,("A","forget-browser"):1}
        h.release.set();c.guard_pending(b)
    check("aba_fechada_nao_libera_nova_mutacao",close_pending)
    def foreign_cookie(c):
        a=c.page("A");b=c.page("B");c.begin(a)
        denied="acesso_nao_confirmado_403"
        c.verify(b,denied);c.act(b,"admit","rever")
        c.verify(b,denied);c.act(b,"revoke","rever");c.verify(b,denied)
        assert c.model.mutations()=={("A","admit"):1}
        h=c.plan("B","forget-browser");c.act(b,"forget-browser");assert h.entered.wait(6)
        c.guard_pending(a);before=c.model.mutations()
        c.verify(a,"ocupado");c.act(a,"revoke","ocupado")
        assert c.model.mutations()==before
        h.release.set();c.lock_free(a);c.no_cookie_state(a)
        c.verify(b,"sem_concessao_corrente");c.act(b,"admit","admissao_confirmada")
        assert c.model.snapshot()=={"A":True,"B":True}
        assert c.model.mutations()=={("A","admit"):1,("B","forget-browser"):1,("B","admit"):1}
        assert c.raw(b,"current")["body"]=={"status":"admissao_confirmada"}
    check("foreign403_forget_explicito_concorrencia_e_admit",foreign_cookie)
    def unapproved(c):
        a=c.page("A");u=c.page("U");c.begin(a)
        c.verify(u,"acesso_nao_confirmado_403");c.act(u,"forget-browser","transicao_inconclusiva")
        c.guard_pending(a);c.verify(a,"transicao_inconclusiva")
        c.act(u,"forget-browser","transicao_inconclusiva")
        assert c.model.denied=={("U","current"):2,("U","forget-browser"):1}
        assert c.model.mutations()=={("A","admit"):1} and c.model.snapshot()=={"A":True}
        assert c.raw(a,"current")["body"]=={"status":"admissao_confirmada"} # control only, no UI enable
    check("autoridade_nao_aprovada_403_sem_clear",unapproved)
    def foreign_ack_lost(c):
        a=c.page("A");b=c.page("B");c.begin(a)
        c.verify(b,"acesso_nao_confirmado_403")
        h=c.plan("B","forget-browser",drop=True);c.act(b,"forget-browser");assert h.entered.wait(6)
        h.release.set();c.state(b,"transicao_inconclusiva");c.guard_pending(a)
        c.verify(a,"transicao_inconclusiva");c.act(a,"revoke","transicao_inconclusiva")
        c.act(b,"admit","transicao_inconclusiva")
        assert c.model.mutations()=={("A","admit"):1,("B","forget-browser"):1}
        assert c.model.snapshot()=={"A":True}
    check("foreign403_forget_ack_perdido_sem_retry",foreign_ack_lost)
    def bypass_clear(c):
        # Not a passing account integration: this is the deliberately unsafe uncooperative baseline.
        a=c.page("A");b=c.page("B")
        assert c.raw(a,"admit")["status"]==204
        h=c.plan("A","revoke");c.raw_start(a,"revoke");assert h.entered.wait(6)
        assert c.raw(b,"forget-browser")["status"]==204
        assert c.raw(b,"admit")["status"]==204
        assert c.raw(b,"current")["body"]=={"status":"admissao_confirmada"}
        h.release.set();assert c.raw_done(a)["status"]==204
        assert c.raw(b,"current")["body"]=={"status":"sem_concessao_corrente"}
        assert c.model.snapshot()=={"A":False,"B":True} # cookie loss != revocation of B
    check("contraprova_bypass_clear_headers",bypass_clear)
    def bypass_admit(c):
        a=c.page("A");b=c.page("B")
        h=c.plan("A","admit");c.raw_start(a,"admit");assert h.entered.wait(6)
        assert c.raw(b,"admit")["status"]==204
        assert c.raw(b,"current")["body"]=={"status":"admissao_confirmada"}
        h.release.set();assert c.raw_done(a)["status"]==204
        assert c.raw(b,"current")["status"]==403
        assert c.raw(a,"current")["body"]=={"status":"admissao_confirmada"}
        assert c.model.snapshot()=={"A":True,"B":True}
    check("contraprova_bypass_admit_headers",bypass_admit)
    return tests

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--module",type=pathlib.Path,required=True)
    p.add_argument("--chromium",default="/usr/bin/chromium")
    ns=p.parse_args();b=ns.module.read_bytes()
    if hashlib.sha256(b).hexdigest()!=MODULE_SHA:raise SystemExit("module SHA mismatch")
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=ns.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage"])
        try:tests=run(browser,b)
        finally:browser.close()
    print(json.dumps({"ok":True,"cenarios":len(tests),"casos":tests,"contraexemplos_bypass_reproduzidos":2,
       "browser_sintetico":True,"worker_v23_testado":False,"produto_conta_pronto":False,"deploy":False}),flush=True)
if __name__=="__main__":main()
