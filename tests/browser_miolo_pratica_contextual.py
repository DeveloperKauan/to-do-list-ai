"""Miolo no mesmo painel/estudo local: destino voluntário para o exemplo exato."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro
from browser_plano_semanal import MONITOR, PROGRESSO, progresso, preferencia, sem_escritas, nav, preencher, salvar, conferir_salvo

P='porcentagem-1'


def ir(pg,nome,rota,titulo):
    nav(pg,nome).press('Enter')
    pg.wait_for_url('**/#'+rota)
    expect(pg.locator('main h1')).to_have_text(titulo)
    expect(nav(pg,nome)).to_have_attribute('aria-current','page')


def miolo(pg):
    pg.locator('header').get_by_role('button',name='Miolo',exact=True).press('Enter')
    d=pg.get_by_role('dialog',name='Miolo',exact=True)
    expect(d).to_be_visible()
    return d


def abrir_exemplo(pg,d,rotulo):
    a=d.get_by_role('link',name=rotulo+' · Porcentagem',exact=True)
    expect(a).to_have_attribute('href','#questao/'+P)
    assert d.locator('a[href^="#aula/"],a[href^="#questoes"]').count()==0
    a.press('Enter')
    pg.wait_for_url('**/#questao/'+P)
    expect(pg.locator('#answer')).to_be_visible()
    expect(d).not_to_be_visible()
    assert pg.locator('.feedback').count()==0


def marcar(pg,n):
    pg.locator('label.option').nth(n).click()
    expect(pg.locator('input[name="choice"][value="'+str(n)+'"]')).to_be_checked()


def snapshot(pg):
    return pg.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')",PROGRESSO)


def percurso(pg,writes):
    pg.locator('main .hero').get_by_role('link',name='Planejar minha semana',exact=True).press('Enter')
    pg.wait_for_url('**/#planejar')
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    preencher(pg,'ENEM',[25]*7);salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
    plano=preferencia(pg)
    ir(pg,'Painel','painel','Bora estudar?')
    bruto=progresso(pg);n=len(writes)
    d=miolo(pg)
    d.get_by_role('button',name='Como retomar um erro?',exact=True).press('Enter')
    expect(d.get_by_role('log')).to_contain_text('Em Questões de exemplo, escolha o filtro “Para rever”.')
    expect(d.get_by_role('log')).to_contain_text('Ver todos os exemplos')
    expect(d.get_by_role('link',name='Abrir rodada de exemplos')).to_have_attribute('href','#diagnostico')
    pg.keyboard.press('Escape')
    expect(d).not_to_be_visible()
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)

    # Resposta da rodada conferida, mas ainda com correção aberta.
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
    marcar(pg,1)
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
    expect(pg.locator('.feedback')).to_be_visible()
    s=snapshot(pg)
    assert len(s['run'])==len(s['answers'])==1 and s['pending']['id']==P
    bruto=progresso(pg);n=len(writes)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    expect(pg.locator('main .focus')).to_contain_text('Sua correção está aberta')
    d=miolo(pg)
    abrir_exemplo(pg,d,'Refazer exemplo')
    assert pg.locator('input[name="choice"]:checked').count()==0
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)

    # Rascunho de prática, com dica registrada e agora recolhida.
    marcar(pg,2)
    pg.get_by_role('button',name='Pedir uma dica',exact=True).press('Enter')
    expect(pg.locator('#hint')).to_be_visible()
    pg.get_by_role('button',name='Ocultar dica',exact=True).press('Enter')
    expect(pg.locator('#hint')).not_to_be_visible()
    bruto=progresso(pg);n=len(writes)
    ir(pg,'Progresso','progresso','Seu progresso')
    d=miolo(pg)
    abrir_exemplo(pg,d,'Retomar exemplo')
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    expect(pg.locator('#hint')).not_to_be_visible()
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)

    pg.go_back();pg.wait_for_url('**/#progresso')
    expect(pg.locator('main h1')).to_have_text('Seu progresso')
    pg.reload();expect(pg.locator('main h1')).to_have_text('Seu progresso')
    d=miolo(pg)
    expect(d.get_by_role('link',name='Retomar exemplo · Porcentagem',exact=True)).to_have_attribute('href','#questao/'+P)
    pg.keyboard.press('Escape');expect(d).not_to_be_visible()
    ir(pg,'Painel','painel','Bora estudar?')
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('.feedback')).to_be_visible()
    fim=snapshot(pg)
    assert fim['pending']==s['pending'] and fim['answers']==s['answers'] and fim['run']==s['run']
    assert fim['drafts']['practice:'+P]=={'choice':2,'hint':True,'showHint':False}
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        origem='http://127.0.0.1:'+str(srv.server_port)+'/'
        try:
            for largura in (320,390,768,1280):
                writes,erros,reqs=[],[],[]
                ctx=browser.new_context(viewport=dict(width=largura,height=844),
                    is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
                ctx.add_init_script(MONITOR)
                ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origem) else r.abort())
                pg=ctx.new_page();pg.set_default_timeout(10000)
                pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
                pg.on('pageerror',lambda e:erros.append(str(e)))
                pg.on('request',lambda r:reqs.append((r.url,r.method)))
                try:
                    pg.goto(origem);expect(pg.locator('main .hero')).to_be_visible()
                    percurso(pg,writes)
                    assert not erros,erros
                    assert all(u.startswith(origem) and '/v1/' not in u and '/qa/' not in u and m=='GET' for u,m in reqs),reqs
                    print('Miolo prática contextual',largura,'ok',flush=True)
                except Exception:
                    print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True);raise
                finally:
                    ctx.unroute_all(behavior='wait');ctx.close()
        finally:browser.close();srv.shutdown()
