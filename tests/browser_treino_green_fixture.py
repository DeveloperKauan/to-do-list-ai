#!/usr/bin/env python3
"""QA da jornada green sobre fixture SQLite/HTTP, não V20 ou app de produção."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import select
import socket
import subprocess
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

APP_SHA="b2e4370f7d9497349e170b8c97c27692b19f3bf4"
BOOT_SHA="f05c0b5425dcd0ac9143e308ca019baa3b87f263"
CLIENT_SHA="59ba0f6a2299ac1335e26d89e333dd6dc457212b"

def git_blob(b):
    return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()

LAUNCH = """
import {once} from 'node:events';
import {iniciarGreenFixtureLocal} from './tests/treino-green-fixture.mjs';
const lab=await iniciarGreenFixtureLocal({repo:process.cwd(),porta:Number(process.argv[1])});
try{
 console.log(JSON.stringify({url:lab.url,pinos:lab.pinos,token:lab.credencialDeTeste(0)}));
 process.stdin.resume();await once(process.stdin,'end');
}finally{await lab.fechar()}
"""
INIT = """
window.__qaStorageWrites=0;
window.__qaPaths=[];window.__qaRespostas=[];window.__qaCaptureErrors=0;
const fetchReal=window.fetch;
window.fetch=function(input,...args){
 const p=new URL(typeof input==='string'?input:input.url,location.href).pathname;
 window.__qaPaths.push(p);
 return fetchReal.call(this,input,...args).then(r=>{
  if(p.startsWith('/v1/local/treino/')){
   // Captura somente a projeção da fixture, no browser. Não ler o
   // corpo via callback Playwright (pode ficar pendente no fechamento).
   r.clone().json().then(b=>{
    const t=b.treino||{},a=b.atividade||{},u=b.ultimoTerminal||{};
    let compromisso=null;
    if(p.endsWith('/terminar')){
     const e=JSON.parse(args[0].body);
     compromisso=[e.operacao,e.recibo,e.posicao,e.tipo,e.alternativa??null,e.chute??null];
    }
    window.__qaRespostas.push([p.split('/').at(-1),r.status,b.situacao??null,t.treinoId??null,
     t.cursor??null,a.recibo??null,u.recibo??null,compromisso]);
   }).catch(()=>window.__qaCaptureErrors++);
  }
  return r;
 });
};
for(const k of ['setItem','removeItem','clear']){
 const f=Storage.prototype[k];
 Storage.prototype[k]=function(...args){window.__qaStorageWrites++;return f.apply(this,args)};
}
"""
def origin(url):
    u=urlsplit(url)
    return f"{u.scheme}://{u.netloc}"
def path(url):
    return urlsplit(url).path

def rodar(browser, repo, largura, altura):
    with socket.socket() as s:
        s.bind(("127.0.0.1",0))
        porta=s.getsockname()[1]
    proc=subprocess.Popen(["node","--input-type=module","-e",LAUNCH,str(porta)], cwd=repo,
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        if not select.select([proc.stdout],[],[],15)[0]: raise RuntimeError("Fixture não iniciou")
        linha=proc.stdout.readline()
        if not linha: raise RuntimeError("Fixture interrompida (verificar blobs/porta)")
        f=json.loads(linha)
        base=f"http://127.0.0.1:{porta}"
        assert f["url"]==base and f["pinos"]==29
        token=f["token"]
        reqs,externos,erros=[],[],[]
        recursos=set()
        controle={"segurar":False,"retido":None}
        def etapa(nome): print(f"QA {largura}x{altura}: {nome}",flush=True)
        etapa("fixture/29 blobs aceitos, app.js real")
        ctx=browser.new_context(viewport={"width":largura,"height":altura})
        try:
            ctx.add_init_script(INIT)
            def route(r):
                if origin(r.request.url)!=base:
                    externos.append(True);r.abort();return
                if path(r.request.url).startswith("/v1/local/treino/"):
                    # Credencial SINTÉTICA injetada apenas pelo driver. Não
                    # faz parte do JavaScript, URL ou Storage do cliente.
                    h={**r.request.headers,"Authorization":"Bearer "+token}
                    if controle["segurar"] and path(r.request.url)=="/v1/local/treino/terminar":
                        controle["segurar"]=False
                        controle["retido"]=(r,h)
                        return
                    r.continue_(headers=h)
                else:
                    recursos.add(path(r.request.url))
                    r.continue_()
            ctx.route("**/*",route)
            page=ctx.new_page()
            page.set_default_timeout(10000);page.set_default_navigation_timeout(10000)
            def observar_request(r):
                if origin(r.url)==base and path(r.url).startswith("/v1/local/treino/"):
                    # Não ler headers, corpos ou fazer chamadas Playwright
                    # dentro do callback; guardar apenas o handle do request.
                    reqs.append(r)
            def contagem(acao,status):
                return page.evaluate("a => window.__qaRespostas.filter(r=>r[0]===a[0]&&r[1]===a[1]).length",[acao,status])
            def aguardar_resposta(acao,status,antes=0):
                arg=[acao,status,antes]
                page.wait_for_function("a => window.__qaRespostas.filter(r=>r[0]===a[0]&&r[1]===a[1]).length>a[2]",
                    arg=arg,timeout=10000)
                return page.evaluate("a => window.__qaRespostas.filter(r=>r[0]===a[0]&&r[1]===a[1])[a[2]]",arg)
            page.on("request",observar_request)
            page.on("pageerror",lambda _:erros.append(True))
            def acao(nome):return page.get_by_role("button",name=nome,exact=True)
            def barra(n):expect(page.get_by_role("progressbar")).to_have_attribute("aria-valuenow",str(n))
            def limpa():
                assert page.evaluate("() => [localStorage.length,sessionStorage.length,window.__qaStorageWrites]")==[0,0,0]
                assert page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth")
            def mutacoes():
                nomes=[path(r.url).split("/")[-1] for r in reqs]
                return [n for n in nomes if n in ("iniciar","abrir","terminar")]
            def esperado(acao,status=200):
                return page.expect_response(lambda r: origin(r.url)==base and
                    path(r.url)=="/v1/local/treino/"+acao and r.status==status)

            etapa("landing pelo index e app.js real")
            assert git_blob(page.request.get(base+"/app.js").body())==APP_SHA
            assert page.request.get(base+"/boot.js").text()=="export { montarTreinoFixture } from './qa-treino-controller.js';\n"
            assert git_blob(page.request.get(base+"/qa-treino-controller.js").body())==CLIENT_SHA
            assert page.goto(base+"/").status==200
            expect(acao("Experimentar agora")).to_be_visible()
            assert {"/app.js","/boot.js","/qa-treino-controller.js","/demo.js","/state.js"}<=recursos
            limpa()
            with esperado("abrir") as abriu:
                acao("Experimentar agora").focus();page.keyboard.press("Enter")
            assert abriu.value.status==200
            abertura=aguardar_resposta("abrir",200)
            etapa("Q1 aberta")
            expect(page.get_by_role("heading",name="Qual é a soma de 4 e 3?")).to_be_visible()
            barra(0)
            rec=abertura[5]
            assert rec and mutacoes()==["iniciar","abrir"]
            page.locator('input[name="choice"][value="B"]').check()
            expect(page.locator('input[name="choice"][value="B"]')).to_be_checked()
            assert len(mutacoes())==2
            page.get_by_role("link",name="Pausar e sair").click()
            expect(page.get_by_role("heading",name="Meu painel")).to_be_visible()
            page.get_by_role("link",name="Retomar estudo").click()
            expect(page.locator('input[name="choice"][value="B"]')).to_be_checked()
            barra(0);assert len(mutacoes())==2
            limpa()
            etapa("pausa e retomada com rascunho")

            # Novo documento: não conservar o ponteiro nem rascunho RAM.
            # A autoridade recupera a mesma questão/recibo, não a escolha.
            with esperado("retomar") as retomou:
                assert page.reload().status==200
            assert retomou.value.status==200
            retomada=aguardar_resposta("retomar",200)
            etapa("reload recuperou recibo")
            expect(page.get_by_role("heading",name="Qual é a soma de 4 e 3?")).to_be_visible()
            barra(0);expect(page.locator('input[name="choice"]:checked')).to_have_count(0)
            assert retomada[5]==rec and len(mutacoes())==2
            limpa()
            page.locator('input[name="choice"][value="B"]').check()
            antes503=contagem("terminar",503)
            with esperado("terminar",503) as falhou:
                acao("Conferir").click()
            assert falhou.value.status==503
            erro=aguardar_resposta("terminar",503,antes503)
            etapa("503 pós-commit recebido")
            expect(page.get_by_role("alert")).to_contain_text("Não foi possível confirmar")
            barra(0);assert erro[1]==503
            expect(acao("Reenviar a mesma confirmação")).to_have_count(0)
            antesConsultar=contagem("retomar",200)
            with esperado("retomar") as conferiu:
                acao("Conferir situação").click()
            assert conferiu.value.status==200
            confirmacao=aguardar_resposta("retomar",200,antesConsultar)
            etapa("situação reconciliada")
            expect(page.get_by_role("heading",name="Atividade concluída")).to_be_visible()
            barra(1);assert confirmacao[6]==rec
            expect(page.locator("#resultado-terminal")).to_have_count(0)
            antesTerminal=contagem("terminal",200)
            with esperado("terminal") as terminal:
                acao("Ver resultado").click()
            assert terminal.value.status==200
            aguardar_resposta("terminal",200,antesTerminal)
            etapa("resultado individual neutro")
            expect(page.get_by_role("heading",name="Acerto registrado para a atividade")).to_be_visible()
            expect(page.get_by_role("heading",name="Acertou!")).to_have_count(0)
            assert page.evaluate("() => document.activeElement.id")=="resultado-terminal"
            assert "Sua resposta · B" not in page.locator("main").inner_text()
            antesReplay=contagem("terminar",200)
            with esperado("terminar") as repetiu:
                acao("Reenviar a mesma confirmação").click()
            assert repetiu.value.status==200
            re=aguardar_resposta("terminar",200,antesReplay)
            etapa("reenvio confirmado")
            expect(acao("Próxima questão")).to_be_enabled()
            barra(1)
            assert re[1]==200 and re[2]=="repetida" and re[7]==erro[7]
            expect(page.get_by_role("heading",name="Acertou!")).to_be_visible()
            limpa()
            acao("Próxima questão").click()
            expect(page.get_by_role("heading",name="Qual é o dobro de 9?")).to_be_visible()
            barra(1)
            acao("Pular").click()
            expect(page.get_by_role("heading",name="Atividade concluída")).to_be_visible()
            barra(2)
            acao("Ver resultado").click()
            expect(page.get_by_role("heading",name="Questão pulada")).to_be_visible()
            etapa("pulo confirmado")
            acao("Próxima questão").click()
            expect(page.get_by_role("heading",name="Qual é a diferença entre 12 e 5?")).to_be_visible()
            barra(2)
            page.locator('input[name="choice"][value="B"]').check()
            # Contraprova determinística da corrida: manter a mutação em
            # trânsito, navegar durante ocupado e observar o próprio fetch
            # invocado pelo handler. Nenhuma consulta pré-commit é admissível.
            etapa("retenção determinística do terminal Q3")
            antesFinal=contagem("terminar",200)
            controle["segurar"]=True
            with page.expect_request(lambda r: path(r.url)=="/v1/local/treino/terminar"):
                acao("Conferir").click()
            expect(page.locator("main")).to_have_attribute("aria-busy","true")
            antes=page.evaluate("() => window.__qaPaths.filter(p=>p==='/v1/local/treino/retomar').length")
            page.evaluate("""() => new Promise((resolve,reject)=>{
                const timer=setTimeout(()=>reject(new Error('hashchange não observado')),8000);
                window.addEventListener('hashchange',()=>{clearTimeout(timer);resolve()},{once:true});
                location.hash='painel';
            })""")
            assert page.evaluate("() => window.__qaPaths.filter(p=>p==='/v1/local/treino/retomar').length")==antes
            assert controle["retido"] is not None, "Mutação do teste não foi interceptada"
            etapa("hash durante mutação, zero consulta antes do commit")
            rota_retida,h=controle["retido"]
            with esperado("terminar") as concluiu:
                rota_retida.continue_(headers=h)
            assert concluiu.value.status==200
            final=aguardar_resposta("terminar",200,antesFinal)
            etapa("terminal liberado, leitura posterior")
            assert final[2]=="confirmada" and final[4]==3
            expect(page.get_by_role("heading",name="Meu painel")).to_be_visible()
            expect(page.get_by_role("region",name="Resumo do treino")).to_contain_text("2 respostas")
            assert page.evaluate("() => window.__qaPaths.filter(p=>p==='/v1/local/treino/retomar').length")>antes
            expect(page.locator("main")).to_have_attribute("aria-busy","false")
            page.get_by_role("link",name="Consultar última atividade").click()
            expect(page.get_by_role("heading",name="Atividade concluída")).to_be_visible()
            barra(3)
            page.get_by_role("link",name="Ver meu resultado").click()
            expect(page.get_by_role("heading",name="Meu progresso")).to_be_visible()
            resumo=page.get_by_role("region",name="Resumo do treino")
            for txt in ["2 respostas","1 pulos","1 acertos","1 erros","0 sem correção"]:
                expect(resumo).to_contain_text(txt)
            limpa()
            assert mutacoes()==["iniciar","abrir","terminar","terminar","abrir","terminar","abrir","terminar"]
            # Headers só no fluxo principal, após a jornada concluída.
            assert all(r.method=="POST" and r.header_value("origin")==base for r in list(reqs))
            assert not erros and not externos
            assert page.evaluate("() => window.__qaCaptureErrors")==0
            etapa("jornada completada")
            return {"viewport":[largura,altura],"pinos":f["pinos"],"api":len(reqs),
                "mutacoes_solicitadas":len(mutacoes()),"respostas_confirmadas":2,"pulos":1,
                "storage_writes":0,"pedidos_externos":0,"erros_js":0,
                "escopo":"green_entrypoint_real_boot_fixture_qa","app_produto_testado":False,"entrypoint_real":True,
                "retomadas_pre_commit_durante_envio":0,"refresh_apos_commit":True,
                "resultado_neutro_ate_replay":True}
        finally:ctx.close()
    finally:
        if proc.poll() is None:
            proc.stdin.close()
            try:proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.terminate();proc.wait(timeout=5)
        proc.stdout.close();proc.stderr.close()


def normal(browser,repo,largura,altura):
    """Fluxo default via diretório prepara/ original, nunca pelo harness QA."""
    class Arquivos(SimpleHTTPRequestHandler):
        def __init__(self,*args,**kwargs):
            super().__init__(*args,directory=str(repo/"prepara"),**kwargs)
        def log_message(self,*args):
            pass
    print(f"DEFAULT {largura}x{altura}: entrada estática real",flush=True)
    with ThreadingHTTPServer(("127.0.0.1",0),Arquivos) as srv:
        thread=threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
        base=f"http://127.0.0.1:{srv.server_port}"
        ctx=browser.new_context(viewport={"width":largura,"height":altura})
        reqs,externos,erros=[],[],[]
        try:
            def route(r):
                if origin(r.request.url)!=base:
                    externos.append(True);r.abort()
                else:r.continue_()
            ctx.route("**/*",route)
            page=ctx.new_page()
            page.set_default_timeout(10000);page.set_default_navigation_timeout(10000)
            page.on("request",lambda r:reqs.append((path(r.url),r.method)) if origin(r.url)==base else None)
            page.on("pageerror",lambda _:erros.append(True))
            assert git_blob(page.request.get(base+"/app.js").body())==APP_SHA
            assert git_blob(page.request.get(base+"/boot.js").body())==BOOT_SHA
            # Esse caminho de teste NÃO é um arquivo no diretório estático.
            assert page.request.get(base+"/qa-treino-controller.js").status==404
            assert page.request.get(base+"/tests/treino-green-client.js").status==404
            assert page.goto(base+"/").status==200
            iniciar=page.locator("main .hero").get_by_role("link",name="Experimentar agora",exact=True)
            expect(iniciar).to_be_visible()
            assert ("/app.js","GET") in reqs and ("/boot.js","GET") in reqs
            assert not any(p.startswith("/v1/") or "qa-treino-controller" in p for p,_ in reqs)
            assert not page.get_by_text("Exercícios sintéticos de teste",exact=False).count()
            iniciar.focus();page.keyboard.press("Enter")
            expect(page.locator('input[name="choice"][value="1"]')).to_be_attached()
            page.locator('label.option').nth(1).click()
            expect(page.locator('input[name="choice"][value="1"]')).to_be_checked()
            def estado():
                return page.evaluate("() => JSON.parse(sessionStorage.getItem('prepara:preview:1')||localStorage.getItem('prepara:preview:1')||'null')")
            r=estado()
            assert r and len(r["run"])==0 and len(r["answers"])==0
            assert any(v.get("choice")==1 for k,v in r["drafts"].items() if k.startswith("exam:"))
            page.get_by_role("link",name="Pausar e sair").click()
            page.locator("header .brand").click()
            page.locator("main .hero").get_by_role("link",name="Retomar primeira questão",exact=True).click()
            expect(page.locator('input[name="choice"][value="1"]')).to_be_checked()
            page.get_by_role("button",name="Conferir",exact=True).click()
            expect(page.locator(".feedback")).to_be_visible()
            r=estado();assert len(r["run"])==1 and len(r["answers"])==1
            assert r["pending"]["id"]==r["run"][0]["id"]
            page.get_by_role("navigation").get_by_role("link",name="Questões",exact=True).click()
            expect(page.locator(".respostas h2")).to_have_text("1.839 referências")
            assert estado()==r and not page.get_by_role("radio").count()
            assert all(m=="GET" and not p.startswith("/v1/") and "qa-treino-controller" not in p for p,m in reqs)
            assert not externos and not erros
            print(f"DEFAULT {largura}x{altura}: demo/consulta preservadas, sem API",flush=True)
            return {"viewport":[largura,altura],"escopo":"green_static_default_real",
                "api":0,"demo_respostas":len(r["answers"]),"referencias_enem":1839,
                "fixture_controller":False,"source_app.js":APP_SHA,"source_boot.js":BOOT_SHA}
        finally:
            ctx.close();srv.shutdown();thread.join(timeout=5)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--repo",type=Path,required=True)
    p.add_argument("--chrome",default=os.environ.get("PREPARA_QA_CHROMIUM"))
    p.add_argument("--mobile-only",action="store_true")
    a=p.parse_args()
    with sync_playwright() as pw:
        opts={"headless":True}
        if a.chrome:opts["executable_path"]=a.chrome
        b=pw.chromium.launch(**opts)
        try:
            tamanhos=[(390,844)] if a.mobile_only else [(390,844),(1280,800)]
            print(json.dumps({"chromium":b.version,
                "default":[normal(b,a.repo.resolve(),w,h) for w,h in tamanhos],
                "fixture":[rodar(b,a.repo.resolve(),w,h) for w,h in tamanhos]}))
        finally:b.close()
if __name__=="__main__":main()
