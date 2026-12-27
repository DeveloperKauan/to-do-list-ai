"""Recuperação estática da entrada green local; sem tocar host público."""
import os
import threading
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
from browser_acervo_publico import Arquivos,sem_estouro

LINKS={
    'Consultar cadernos no Inep':'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos',
    'Provão Paulista 2026':'https://provaopaulistaseriado.vunesp.com.br/',
    'Provão Paulista 2025':'https://www.vunesp.com.br/SEED2503',
    'Provão Paulista 2024':'https://www.vunesp.com.br/SEED2405',
    'Provão Paulista 2023':'https://www.vunesp.com.br/SEED2303',
}
MONITOR="""
for(const k of ['setItem','removeItem','clear']){
 const f=Storage.prototype[k];
 Storage.prototype[k]=function(...args){console.debug('__QA_SHELL_WRITE__:'+k);return f.apply(this,args)};
}
"""
SHELL='#entrada-estatica'
def origem(u):
    v=urlsplit(u);return f'{v.scheme}://{v.netloc}'
def snapshot(pg):
    return pg.evaluate("() => ({local:{...localStorage},session:{...sessionStorage}})")
def conferir_shell(pg):
    c=pg.locator(SHELL);expect(c).to_be_visible()
    expect(c.get_by_role('heading',name='Estude para o vestibular.',exact=True)).to_be_visible()
    expect(c).to_contain_text('precisam de JavaScript')
    expect(c).to_contain_text('Nenhuma resposta ou nota é registrada nesta página.')
    for nome,url in LINKS.items():
        a=c.get_by_role('link',name=nome,exact=True)
        expect(a).to_be_visible();expect(a).to_have_attribute('href',url)
        assert a.bounding_box()['height']>=44
    assert c.locator('a').count()==len(LINKS)
    assert not pg.locator('main .hero,#answer').count()
    sem_estouro(pg)

def normal_e_falhas(browser,base,w):
    bloqueado={'path':None};falhas,reqs,externos,erros,writes=[],[],[],[],[]
    ctx=browser.new_context(viewport={'width':w,'height':844},is_mobile=w<=390,has_touch=w<=390,reduced_motion='reduce')
    ctx.add_init_script(MONITOR)
    def route(r):
        u=r.request.url
        if origem(u)!=base:externos.append(True);r.abort();return
        p=urlsplit(u).path
        if p==bloqueado['path']:
            falhas.append(p);r.fulfill(status=404,content_type='text/plain',body='Falha de importação da bancada');return
        r.continue_()
    ctx.route('**/*',route)
    pg=ctx.new_page();pg.set_default_timeout(10000)
    pg.on('request',lambda r:reqs.append((r.url,r.method)))
    pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.on('console',lambda m:writes.append(m.text) if m.text.startswith('__QA_SHELL_WRITE__:') else None)
    try:
        pg.goto(base+'/')
        expect(pg.locator('main .hero')).to_be_visible()
        assert pg.locator(SHELL).count()==0 and not writes and not erros
        sem_estouro(pg)
        # Entrada normal real -> rascunho da primeira questão, apenas o
        # gesto normal de escolher pode gravar; nenhuma resposta conferida.
        pg.locator('main .hero').get_by_role('link',name='Experimentar agora',exact=True).press('Enter')
        pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
        label=pg.locator('#answer label.option').nth(1);label.click()
        expect(label.locator('input[type=radio]')).to_be_checked()
        antes=snapshot(pg);n=len(writes);url=pg.url
        assert antes['session'] or antes['local']
        for recurso in ('/app.js','/demo.js'):
            # Dois modos distintos: módulo de entrada indisponível e uma
            # dependência do grafo indisponível, com JavaScript habilitado.
            bloqueado['path']=recurso
            f=len(falhas);pg.reload();conferir_shell(pg)
            assert falhas[f:]==[recurso],falhas
            assert pg.url==url and snapshot(pg)==antes and len(writes)==n
            # Recuperação após restabelecer os mesmos arquivos; sem novo
            # clique em opção, sem resposta nova, sem reset/armazenamento.
            bloqueado['path']=None;e=len(erros);pg.reload()
            expect(pg.locator('#answer')).to_be_visible()
            expect(pg.locator('#answer label.option').nth(1).locator('input[type=radio]')).to_be_checked()
            expect(pg.get_by_role('button',name='Conferir',exact=True)).to_be_enabled()
            assert pg.locator(SHELL).count()==0 and pg.url==url
            assert snapshot(pg)==antes and len(writes)==n and len(erros)==e
            sem_estouro(pg)
        assert not externos and all(origem(u)==base and m=='GET' and '/v1/' not in u for u,m in reqs)
        print('shell normal/import404/dependência404/reentrada',w,'ok',flush=True)
    finally:
        try:ctx.unroute_all(behavior='wait')
        finally:ctx.close()

def sem_js(browser,base,w):
    reqs,externos=[],[]
    ctx=browser.new_context(viewport={'width':w,'height':844},java_script_enabled=False,is_mobile=w<=390,has_touch=w<=390,reduced_motion='reduce')
    def route(r):
        if origem(r.request.url)!=base:externos.append(True);r.abort();return
        r.continue_()
    ctx.route('**/*',route)
    try:
        pg=ctx.new_page();pg.on('request',lambda r:reqs.append((r.url,r.method)))
        pg.goto(base+'/#questoes/provao');conferir_shell(pg)
        assert all(origem(u)==base and m=='GET' and '/v1/' not in u for u,m in reqs)
        assert snapshot(pg)=={'local':{},'session':{}}
        pg.keyboard.press('Tab');expect(pg.locator('.skip')).to_be_focused()
        pg.keyboard.press('Enter');expect(pg.locator('#conteudo')).to_be_focused()
        expect(pg.locator(SHELL)).to_be_visible()
        assert snapshot(pg)=={'local':{},'session':{}} and not externos
        print('shell sem JS, foco e fontes',w,'ok',flush=True)
    finally:
        try:ctx.unroute_all(behavior='wait')
        finally:ctx.close()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        base='http://127.0.0.1:'+str(srv.server_port)
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        try:
            for w in (320,390,768,1280):normal_e_falhas(browser,base,w);sem_js(browser,base,w)
        finally:browser.close();srv.shutdown()
