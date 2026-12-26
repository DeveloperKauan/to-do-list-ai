"""Foco e continuidade da seção Como funciona no green default. Sem host real."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
from browser_acervo_publico import Arquivos,sem_estouro
from browser_acessibilidade_menu_acoes import INIT

def snapshot(pg):
    return pg.evaluate("() => ({local:{...localStorage},session:{...sessionStorage}})")

def metodo(pg,foco_explicito=True):
    pg.wait_for_url('**/#metodo')
    secao=pg.locator('main #metodo')
    titulo=secao.get_by_role('heading',level=2, name='O erro vira pista.',exact=True)
    expect(titulo).to_have_attribute('tabindex','-1')
    # Em uma entrada direta nova o navegador pode manter BODY em foco
    # e definir nativamente o ponto inicial de navegação para #metodo.
    # Não exigir H2 focado sem gesto; exigir rolagem e próximo Tab corretos.
    if foco_explicito:expect(titulo).to_be_focused()
    pg.wait_for_function("() => {const r=document.querySelector('#metodo').getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&window.scrollY>0;}")
    pg.keyboard.press('Tab')
    expect(secao.get_by_role('link',name='Experimentar a rodada',exact=True)).to_be_focused()
    assert pg.evaluate('window.scrollY')>0
    assert pg.evaluate("document.querySelector('#metodo').contains(document.activeElement)")
    # O método tem uma interação real de demonstração. A próxima tecla
    # chega à atividade explicativa, não volta à primeira dobra da landing.
    pg.keyboard.press('Tab')
    exemplo=secao.get_by_role('button',name='R$ 20',exact=True)
    expect(exemplo).to_be_focused()
    pg.keyboard.press('Enter')
    expect(secao.locator('#explain')).to_contain_text('R$ 20 é a economia.')
    assert pg.url.endswith('#metodo')
    sem_estouro(pg)

def teste(pg,base,w,erros,reqs):
    pg.goto(base)
    expect(pg.locator('main .hero h1')).to_be_visible()
    antes=snapshot(pg)
    link=pg.locator('header #menu').get_by_role('link',name='Como funciona',exact=True)
    if w<=850:
        pg.locator('header .menu').press('Enter')
        expect(link).to_be_focused()
        pg.keyboard.press('Enter')
    else:link.press('Enter')
    metodo(pg)
    assert snapshot(pg)==antes and pg.evaluate('window.__qaA11yWrites')==0
    # Navegação existente e Back mantêm o hash e o foco; outros destinos
    # continuam com o foco de main que a base já usava.
    pg.locator('header .brand').press('Enter')
    pg.wait_for_url('**/#inicio')
    expect(pg.locator('main .hero h1')).to_be_visible()
    expect(pg.locator('main')).to_be_focused()
    pg.go_back();metodo(pg)
    assert snapshot(pg)==antes and pg.evaluate('window.__qaA11yWrites')==0
    # Recarregar o fragmento e uma entrada direta são o mesmo contrato:
    # sem gravar progresso, sem acionar rodada ou opção automaticamente.
    pg.reload();metodo(pg)
    assert snapshot(pg)==antes and pg.evaluate('window.__qaA11yWrites')==0
    direta=pg.context.new_page();direta.set_default_timeout(10000)
    direta.on('request',lambda r:reqs.append((r.url,r.method)))
    direta.on('pageerror',lambda e:erros.append(str(e)))
    try:
        direta.goto(base+'#metodo');metodo(direta,foco_explicito=False)
        assert snapshot(direta)=={'local':{},'session':{}} and direta.evaluate('window.__qaA11yWrites')==0
        assert not direta.locator('#answer').count()
    finally:direta.close()
    assert not pg.locator('#answer').count()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        base='http://127.0.0.1:'+str(srv.server_port)+'/'
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        try:
            for w in (320,390,768,1280):
                erros,externos,reqs=[],[],[]
                ctx=browser.new_context(viewport={'width':w,'height':844},is_mobile=w<=390,has_touch=w<=390,reduced_motion='reduce')
                ctx.add_init_script(INIT)
                def route(r):
                    if not r.request.url.startswith(base):externos.append(True);r.abort();return
                    r.continue_()
                ctx.route('**/*',route);pg=ctx.new_page();pg.set_default_timeout(10000)
                pg.on('request',lambda r:reqs.append((r.url,r.method)))
                pg.on('pageerror',lambda e:erros.append(str(e)))
                try:
                    teste(pg,base,w,erros,reqs)
                    assert not erros,erros;assert not externos
                    assert all(u.startswith(base) and m=='GET' and '/v1/' not in u for u,m in reqs)
                    print('Como funciona: foco, Tab, demo, Back, reload, fragmento direto',w,'ok',flush=True)
                finally:
                    try:ctx.unroute_all(behavior='wait')
                    finally:ctx.close()
        finally:browser.close();srv.shutdown()
