#!/usr/bin/env python3
"""Foco da bancada convidado green; execução física opt-in, sem produção."""
import argparse,json,os,select,socket,subprocess,threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
LAUNCH="""
import {once} from 'node:events';
import {iniciarJornadaConvidadaGreenFixture} from './tests/jornada-convidado-green-fixture.mjs';
const b=await iniciarJornadaConvidadaGreenFixture({repo:process.cwd(),porta:Number(process.argv[1]),modo:'somente-fixture-jornada-convidado-green-v1'});
try{console.log(JSON.stringify({url:b.url,pinos:b.pinos}));process.stdin.resume();await once(process.stdin,'end');}
finally{await b.fechar();}
"""
INIT="""
window.__guestWrites=[];
for(const k of ['setItem','removeItem','clear']){
 const original=Storage.prototype[k];
 Storage.prototype[k]=function(...args){window.__guestWrites.push([k,args[0]??null]);return original.apply(this,args)};
}
"""
KEY='prepara-convidado-v3:questoes'
def origin(u):
    p=urlsplit(u);return p.scheme+"://"+p.netloc
def port():
    with socket.socket() as s:
        s.bind(("127.0.0.1",0));return s.getsockname()[1]
def control(page, label):
    return page.get_by_role('button',name=label,exact=True)
def entry(page):
    return page.get_by_role('link',name='Praticar como convidado · Bancada fictícia',exact=True)
def writes(page):
    return page.evaluate("window.__guestWrites")
def guest(page):
    return page.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",KEY)
def rodar(browser,base,width):
    ctx=browser.new_context(viewport={'width':width,'height':844})
    ctx.add_init_script(INIT)
    errors=[];external=[];methods=[]
    def route(r):
        if origin(r.request.url)!=base:
            external.append(origin(r.request.url));r.abort()
        else:
            methods.append(r.request.method);r.continue_()
    ctx.route("**/*",route)
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    try:
        page.goto(base)
        oldkey=page.evaluate("localStorage.getItem('prepara:preview:1')")
        expect(entry(page)).to_be_visible()
        entry(page).click()
        expect(page.get_by_role('heading',name='Pratique como convidado')).to_be_focused()
        page.locator("input[name=guest-term]").fill("Horta")
        control(page,"Buscar").click()
        expect(page.get_by_text("2 referência(s) nesta bancada.")).to_be_visible()
        control(page,"Ver referência").click()
        expect(page.get_by_text("Referência somente documental. Não há questão, dica ou treino disponível.")).to_be_visible()
        expect(control(page,"Começar ou retomar este exemplo")).to_have_count(0)
        assert writes(page)==[] and guest(page) is None
        control(page,"Ver lista").click()
        control(page,"Ver exemplo").click()
        assert writes(page)==[]
        control(page,"Começar ou retomar este exemplo").click()
        expect(page.get_by_role("radio")).to_have_count(5)
        expect(control(page,"Registrar resposta")).to_be_disabled()
        control(page,"Pedir dica").click()
        expect(page.get_by_text("Procure o número que, multiplicado por 5, dá 45.")).to_be_visible()
        page.locator("label.option").nth(4).click()
        expect(page.locator("input[name=guest-choice][value=E]")).to_be_checked()
        before=guest(page);assert len(before['rascunhos'])==1 and before['historico']==[]
        control(page,"Pausar e voltar ao painel").click()
        expect(page.get_by_role("heading",name="Bora estudar?")).to_be_visible()
        assert guest(page)==before
        page.reload()
        entry(page).click()
        control(page,"Retomar última prática pausada").click()
        expect(page.locator("input[name=guest-choice][value=E]")).to_be_checked()
        expect(page.get_by_text("Dica registrada nesta tentativa. Você pode consultá-la novamente.")).to_be_visible()
        expect(page.get_by_text("Como 5 grupos de 9 formam 45, cada canteiro recebeu 9 mudas.")).to_have_count(0)
        control(page,"Registrar resposta").click()
        expect(page.get_by_role("heading",name="Resposta registrada")).to_be_focused()
        expect(page.get_by_text("Como 5 grupos de 9 formam 45, cada canteiro recebeu 9 mudas.")).to_be_visible()
        assert guest(page)['historico']==before['rascunhos'] and guest(page)['rascunhos']==[]
        # A navegação original Progresso deve mostrar os registros da
        # prática em seção separada, sem misturar os números do diagnóstico.
        antes_progresso=guest(page)
        n_writes=len(writes(page))
        page.locator('header nav a[href="#progresso"]').click()
        expect(page.get_by_role("heading",name="Seu progresso",exact=True)).to_be_visible()
        expect(page.get_by_role("heading",name="Histórico da prática fictícia")).to_be_visible()
        expect(page.get_by_text("1 registro local disponível nesta bancada.")).to_be_visible()
        page.get_by_role("link",name="Ver histórico da prática fictícia").click()
        expect(page.get_by_role("heading",name="Histórico local de exemplos fictícios")).to_be_visible()
        expect(page.get_by_text("Horta · divisão em grupos")).to_be_visible()
        expect(page.get_by_text("Como 5 grupos de 9 formam 45, cada canteiro recebeu 9 mudas.")).to_have_count(0)
        assert guest(page)==antes_progresso and len(writes(page))==n_writes
        page.reload()
        expect(page.get_by_role("heading",name="Histórico local de exemplos fictícios")).to_be_visible()
        assert guest(page)==antes_progresso and writes(page)==[]
        page.get_by_role("link",name="Voltar ao progresso").click()
        expect(page.get_by_text("1 registro local disponível nesta bancada.")).to_be_visible()
        page.get_by_role("link",name="Ver histórico da prática fictícia").click()
        control(page,"Ver lista").click()
        page.locator("input[name=guest-term]").fill("Oficina");control(page,"Buscar").click()
        control(page,"Ver exemplo").click();control(page,"Começar ou retomar este exemplo").click()
        expect(page.get_by_role("radio")).to_have_count(4)
        # C é uma escolha válida, não exige acerto para registrar.
        page.locator("label.option").nth(2).click()
        expect(page.locator("input[name=guest-choice][value=C]")).to_be_checked()
        control(page,"Registrar resposta").click()
        expect(page.get_by_text("A soma de 12 cm e 7 cm resulta em 19 cm.")).to_be_visible()
        expect(page.get_by_text("Acertou!",exact=True)).to_have_count(0)
        expect(page.get_by_text("Você errou",exact=True)).to_have_count(0)
        assert len(guest(page)['historico'])==2 and guest(page)['rascunhos']==[]
        assert page.evaluate("localStorage.getItem('prepara:preview:1')")==oldkey
        assert all(k==KEY for op,k in writes(page)), writes(page)
        assert not errors and not external and set(methods)=={"GET"}, (errors,external,methods)
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        return {'largura':width,'passou':True,'dois_registros_sem_score':True,'rede_so_get_local':True,'demo_preservada':True,'progresso_ficticio_separado_sem_escrita':True}
    finally:ctx.close()
def normal(browser,repo):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*a,**k):super().__init__(*a,directory=str(repo/'prepara'),**k)
        def log_message(self,*a):pass
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
    base='http://127.0.0.1:'+str(server.server_port);ctx=browser.new_context()
    paths=[]
    try:
        page=ctx.new_page();page.on('request',lambda r:paths.append(urlsplit(r.url).path))
        page.goto(base+'/#pratica-convidado')
        expect(page.get_by_role('heading',name='Descubra onde focar agora.')).to_be_visible()
        expect(entry(page)).to_have_count(0)
        assert not any(x.startswith(('/tests/','/motor/')) for x in paths)
        assert guest(page) is None
        return {'boot_neutro_sem_fixture':True}
    finally:ctx.close();server.shutdown();server.server_close();t.join(5)
def main():
    p=argparse.ArgumentParser();p.add_argument('--repo',required=True);p.add_argument('--chromium',default=os.getenv('CHROMIUM') or '/usr/bin/chromium')
    args=p.parse_args();repo=Path(args.repo).resolve()
    proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH,str(port())],cwd=repo,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        if not select.select([proc.stdout],[],[],15)[0]:raise RuntimeError('Launcher não iniciou')
        info=json.loads(proc.stdout.readline());assert info['pinos']==28
        with sync_playwright() as pw:
            kw={'headless':True}
            if Path(args.chromium).is_file():kw['executable_path']=args.chromium
            browser=pw.chromium.launch(**kw)
            try:results=[rodar(browser,info['url'],w) for w in (320,390,1280)]+[normal(browser,repo)]
            finally:browser.close()
        print(json.dumps({'resultados':results},ensure_ascii=False))
    finally:
        proc.stdin.close()
        try:proc.wait(timeout=10)
        except subprocess.TimeoutExpired:proc.terminate();proc.wait(timeout=10)
if __name__=='__main__':main()
