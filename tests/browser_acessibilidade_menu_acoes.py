"""Acessibilidade real da landing e das ações da demonstração default."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro

INIT = """
window.__qaA11yWrites=0;
for(const k of ['setItem','removeItem','clear']){
 const f=Storage.prototype[k];
 Storage.prototype[k]=function(...args){window.__qaA11yWrites++;return f.apply(this,args)};
}
"""


def focoMenu(pg, largura):
    menu=pg.locator('header #menu')
    abrir=pg.locator('header').get_by_role('button',name='Menu',exact=True)
    brand=pg.locator('header .brand')
    links=[menu.get_by_role('link',name=x,exact=True) for x in
        ('Como funciona','Treinar','Consultar provas','Redação')]
    painel=pg.locator('header').get_by_role('link',name='Meu painel',exact=True)
    if largura <= 850:
        expect(abrir).to_be_visible()
        expect(abrir).to_have_attribute('aria-expanded','false')
        expect(links[0]).not_to_be_visible()
        abrir.focus();pg.keyboard.press('Enter')
        expect(abrir).to_have_attribute('aria-expanded','true')
        expect(links[0]).to_be_focused()
        sem_estouro(pg)
        # Sem armadilha de foco na lista: Shift+Tab retorna ao link anterior.
        pg.keyboard.press('Shift+Tab')
        expect(brand).to_be_focused()
        pg.keyboard.press('Tab')
        expect(links[0]).to_be_focused()
        pg.keyboard.press('Tab')
        expect(links[1]).to_be_focused()
        pg.keyboard.press('Escape')
        expect(abrir).to_be_focused()
        expect(abrir).to_have_attribute('aria-expanded','false')
        expect(links[0]).not_to_be_visible()
        # Space abre e todo o menu continua na ordem natural de Tab.
        pg.keyboard.press('Space')
        expect(links[0]).to_be_focused()
        for link in links[1:]:
            pg.keyboard.press('Tab');expect(link).to_be_focused()
        pg.keyboard.press('Tab');expect(painel).to_be_focused()
        pg.keyboard.press('Tab');expect(abrir).to_be_focused()
        pg.keyboard.press('Enter')
        expect(abrir).to_have_attribute('aria-expanded','false')
        expect(abrir).to_be_focused()
        # Ponteiro mantém o comportamento nativo; não desloca para o primeiro link.
        abrir.click()
        expect(abrir).to_have_attribute('aria-expanded','true')
        expect(links[0]).not_to_be_focused()
        pg.locator('main .method h2').click()
        expect(abrir).to_have_attribute('aria-expanded','false')
        # Navegação real via teclado, sem sair da lista antes da ação.
        abrir.focus();pg.keyboard.press('Enter')
        expect(links[0]).to_be_focused()
    else:
        expect(abrir).not_to_be_visible()
        expect(links[0]).to_be_visible()
        brand.focus();pg.keyboard.press('Tab');expect(links[0]).to_be_focused()
    pg.keyboard.press('Tab');expect(links[1]).to_be_focused()
    pg.keyboard.press('Tab');expect(links[2]).to_be_focused()
    pg.keyboard.press('Enter')
    pg.wait_for_url('**/#questoes')
    expect(pg.locator('main h1')).to_have_text('Consultar questões do Enem')
    expect(pg.locator('.respostas h2')).to_have_text('1.839 referências')
    assert pg.evaluate('window.__qaA11yWrites')==0
    sem_estouro(pg)


def focoAcoes(pg, largura):
    pg.locator('header .brand').press('Enter')
    pg.wait_for_url('**/#inicio')
    expect(pg.locator('main .hero h1')).to_contain_text('Descubra onde')
    pg.locator('main .hero').get_by_role('link',name='Experimentar agora',exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico')
    radio=pg.locator('input[name="choice"][value="1"]')
    expect(radio).to_be_attached()
    radio.focus();pg.keyboard.press('Space');expect(radio).to_be_checked()
    comecar=pg.get_by_role('button',name='Como começar',exact=True)
    dica=pg.get_by_role('button',name='Pedir uma dica',exact=True)
    conferir=pg.get_by_role('button',name='Conferir',exact=True)
    expect(conferir).to_be_enabled()
    n=pg.evaluate('window.__qaA11yWrites')
    antes=pg.evaluate("() => ({local:{...localStorage},session:{...sessionStorage}})")
    comecar.focus()
    pg.keyboard.press('Tab');expect(dica).to_be_focused()
    pg.keyboard.press('Tab');expect(conferir).to_be_focused()
    pg.keyboard.press('Shift+Tab');expect(dica).to_be_focused()
    db,cb=dica.bounding_box(),conferir.bounding_box()
    assert db and cb
    if largura <= 370:
        assert pg.locator('#answer .actions').evaluate("e=>getComputedStyle(e).flexDirection")=='column'
        assert db['y']+db['height']<=cb['y']+1,(db,cb)
    elif abs(db['y']-cb['y'])<=5:
        assert db['x']<cb['x'],(db,cb)
    else:
        assert db['y']<cb['y'],(db,cb)
    assert pg.evaluate('window.__qaA11yWrites')==n
    assert pg.evaluate("() => ({local:{...localStorage},session:{...sessionStorage}})")==antes
    r=pg.evaluate("() => JSON.parse(sessionStorage.getItem('prepara:preview:1')||localStorage.getItem('prepara:preview:1'))")
    assert r['answers']==[] and r['run']==[] and not r['pending']
    assert any(v.get('choice')==1 for k,v in r['drafts'].items())
    expect(pg.locator('.feedback')).to_have_count(0)
    sem_estouro(pg)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        origem='http://127.0.0.1:'+str(srv.server_port)+'/'
        try:
            for largura in (320,640,1280):
                erros,reqs=[],[]
                ctx=browser.new_context(viewport=dict(width=largura,height=844),
                    is_mobile=largura<=640,has_touch=largura<=640,reduced_motion='reduce')
                ctx.add_init_script(INIT)
                ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origem) else r.abort())
                pg=ctx.new_page();pg.set_default_timeout(7000)
                pg.on('pageerror',lambda e:erros.append(str(e)))
                pg.on('request',lambda r:reqs.append((r.url,r.method)))
                try:
                    pg.goto(origem)
                    focoMenu(pg,largura)
                    focoAcoes(pg,largura)
                    assert not erros,erros
                    assert all(u.startswith(origem) and '/v1/' not in u and m=='GET' for u,m in reqs),reqs
                    print('A11y menu e ações',largura,'ok',flush=True)
                except Exception:
                    print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True)
                    raise
                finally:ctx.close()
        finally:
            browser.close();srv.shutdown()
