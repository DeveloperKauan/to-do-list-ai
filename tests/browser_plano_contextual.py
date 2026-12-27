"""Preferência local contextual em landing/Painel; consulta documental não mexe no estudo."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
from browser_acervo_publico import Arquivos,sem_estouro
from browser_plano_semanal import MONITOR,CHAVE,PROGRESSO,progresso,preferencia,sem_escritas,nav,preencher,salvar,conferir_salvo

CONTEXTO='[data-contexto-plano]'


def landing(pg):
    pg.wait_for_url('**/#inicio')
    expect(pg.locator('main .hero')).to_be_visible()


def painel(pg):
    pg.wait_for_url('**/#painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    expect(nav(pg,'Painel')).to_have_attribute('aria-current','page')


def planejar(pg):
    nav(pg,'Planejar').press('Enter')
    pg.wait_for_url('**/#planejar')
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')


def contexto(pg,goal,tempo):
    c=pg.get_by_role('group',name='Preferência semanal local',exact=True)
    expect(c).to_be_visible()
    expect(c).to_contain_text('Objetivo local: '+goal)
    expect(c).to_contain_text(tempo+' planejados por semana')
    expect(c).to_contain_text('O plano não muda os oito exemplos')
    assert c.count()==1
    return c


def consultar(pg,c,goal,rota,h1,total):
    a=c.get_by_role('link',name='Consultar referências do '+goal,exact=True)
    expect(a).to_have_attribute('href','#'+rota)
    expect(c).to_contain_text('Consulta oficial separada, sem correção.')
    a.press('Enter')
    pg.wait_for_url('**/#'+rota)
    expect(pg.locator('main h1')).to_have_text(h1)
    expect(pg.locator('.respostas h2')).to_contain_text(total)
    assert pg.locator('#answer').count()==0
    sem_estouro(pg)


def percurso(pg,writes):
    expect(pg.locator('main .hero')).to_be_visible()
    assert pg.locator(CONTEXTO).count()==0 and preferencia(pg) is None
    pg.locator('main .hero').get_by_role('link',name='Planejar minha semana',exact=True).press('Enter')
    pg.wait_for_url('**/#planejar');expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    preencher(pg,'Provão Paulista',[25]*7);salvar(pg);conferir_salvo(pg,'Provão Paulista',[25]*7)
    plano=preferencia(pg);bruto=progresso(pg);n=len(writes)
    pg.locator('header .brand').press('Enter');landing(pg)
    c=contexto(pg,'Provão Paulista','2 h 55 min')
    expect(pg.locator('main .hero').get_by_role('link',name='Experimentar agora',exact=True)).to_be_visible()
    consultar(pg,c,'Provão Paulista','questoes/provao','Consultar questões do Provão Paulista','2.107 referências')
    pg.go_back();landing(pg)
    contexto(pg,'Provão Paulista','2 h 55 min')
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)
    # A consulta por objetivo nunca começou a demonstração.
    pg.locator('main .hero').get_by_role('link',name='Experimentar agora',exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
    assert pg.locator('input[name="choice"]:checked').count()==0
    pg.locator('label.option').nth(1).click()
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    bruto=progresso(pg);n=len(writes)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter');painel(pg)
    contexto(pg,'Provão Paulista','2 h 55 min')
    expect(pg.locator('main .focus').get_by_role('link',name='Retomar primeira questão',exact=True)).to_be_visible()
    planejar(pg)
    preencher(pg,'ENEM',[40]*7);salvar(pg);conferir_salvo(pg,'ENEM',[40]*7)
    assert progresso(pg)==bruto
    plano=preferencia(pg);n=len(writes)
    pg.get_by_role('link',name='Voltar ao painel',exact=True).press('Enter');painel(pg)
    c=contexto(pg,'ENEM','4 h 40 min')
    consultar(pg,c,'Enem','questoes','Consultar questões do Enem','1.839 referências')
    pg.go_back();painel(pg)
    contexto(pg,'ENEM','4 h 40 min')
    pg.locator('main .focus').get_by_role('link',name='Retomar primeira questão',exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico')
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    assert pg.locator('.feedback').count()==0
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)

    # Objetivo ainda sem consulta correspondente: zero é plano válido, não
    # ausência. Não cair no Enem/Provão nem iniciar outra questão.
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter');painel(pg)
    planejar(pg);preencher(pg,'Fuvest',[0]*7);salvar(pg);conferir_salvo(pg,'Fuvest',[0]*7)
    plano=preferencia(pg);n=len(writes)
    pg.locator('header .brand').press('Enter');landing(pg)
    c=contexto(pg,'Fuvest','0 min')
    expect(c).to_contain_text('Ainda não há consulta deste objetivo nesta prévia.')
    assert c.locator('a').count()==0
    expect(pg.locator('main .hero').get_by_role('link',name='Retomar primeira questão',exact=True)).to_be_visible()
    pg.reload();expect(pg.locator('main .hero')).to_be_visible()
    contexto(pg,'Fuvest','0 min')
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)

    # Snapshot local inválido: não exibir a leitura antiga nem converter
    # para ausência confirmada. O rascunho de prática continua independente.
    pg.evaluate("(k)=>localStorage.setItem(k,'qa-plano-invalido')",CHAVE);n=len(writes)
    pg.locator('header').get_by_role('link',name='Meu painel',exact=True).press('Enter');painel(pg)
    c=pg.get_by_role('group',name='Preferência semanal local',exact=True)
    expect(c).to_contain_text('Não foi possível ler o plano neste navegador.')
    expect(c.get_by_role('link',name='Conferir plano',exact=True)).to_have_attribute('href','#planejar')
    assert 'Objetivo local:' not in c.inner_text()
    expect(pg.locator('main .focus').get_by_role('link',name='Retomar primeira questão',exact=True)).to_be_visible()
    pg.locator('header .brand').press('Enter');landing(pg)
    assert pg.locator(CONTEXTO).count()==0
    assert pg.evaluate("(k)=>localStorage.getItem(k)",CHAVE)=='qa-plano-invalido'
    assert progresso(pg)==bruto
    sem_escritas(writes,n);sem_estouro(pg)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        origem='http://127.0.0.1:'+str(srv.server_port)+'/'
        try:
            for largura in (320,390,768,1280):
                writes,reqs,erros,externos=[],[],[],[]
                ctx=browser.new_context(viewport=dict(width=largura,height=844),
                    is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
                ctx.add_init_script(MONITOR)
                def route(r):
                    if r.request.url.startswith(origem):r.continue_()
                    else:externos.append(r.request.url);r.abort()
                ctx.route('**/*',route)
                pg=ctx.new_page();pg.set_default_timeout(10000)
                pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
                pg.on('pageerror',lambda e:erros.append(str(e)))
                pg.on('request',lambda r:reqs.append((r.url,r.method)))
                try:
                    pg.goto(origem);percurso(pg,writes)
                    assert not erros,erros
                    assert not externos,externos
                    assert all(u.startswith(origem) and '/v1/' not in u and '/qa/' not in u and m=='GET' for u,m in reqs),reqs
                    print('Plano contextual',largura,'ok',flush=True)
                except Exception:
                    print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True);raise
                finally:
                    ctx.unroute_all(behavior='wait');ctx.close()
        finally:browser.close();srv.shutdown()
