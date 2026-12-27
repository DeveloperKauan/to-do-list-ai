"""Planner: opção de preencher dias vazios em um gesto, sem salvar/alterar treino."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
from browser_acervo_publico import Arquivos,sem_estouro
from browser_plano_semanal import MONITOR,DIAS,PROGRESSO,progresso,preferencia,sem_escritas,nav,conferir_campos,conferir_salvo,salvar,status

P='#plano-repetir'


def planejar(pg):
    pg.wait_for_url('**/#painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    expect(nav(pg,'Painel')).to_have_attribute('aria-current','page')
    nav(pg,'Planejar').press('Enter')
    pg.wait_for_url('**/#planejar')
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    expect(nav(pg,'Planejar')).to_have_attribute('aria-current','page')


def dia(pg,d):
    return pg.locator('#plano-'+d)


def atalho(pg,seg,primeiro):
    dia(pg,'seg').fill(str(seg))
    b=pg.locator(P)
    expect(b).to_be_enabled()
    pg.keyboard.press('Tab');expect(b).to_be_focused()
    b.press('Enter')
    expect(dia(pg,primeiro)).to_be_focused()


def percurso(pg,writes):
    expect(pg.locator('main .hero')).to_be_visible()
    pg.locator('main .hero').get_by_role('link',name='Experimentar agora',exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
    pg.locator('label.option').nth(1).click()
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    bruto=progresso(pg);n=len(writes)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    planejar(pg)
    assert preferencia(pg) is None
    expect(pg.locator(P)).to_be_disabled()
    pg.get_by_label('Meu objetivo',exact=True).select_option('ENEM')
    # Uma digitação + gesto explícito preenche seis dias vazios.
    atalho(pg,25,'ter')
    conferir_campos(pg,'ENEM',[25]*7)
    expect(pg.locator(P)).to_be_disabled()
    expect(pg.locator('#plano-total')).to_have_text('2 h 55 min')
    status(pg,'Alterações ainda não salvas.')
    assert preferencia(pg) is None and progresso(pg)==bruto
    sem_escritas(writes,n);sem_estouro(pg)
    # Preferência continua editável, inclusive zero nos dias sem estudo.
    dia(pg,'sab').fill('0');dia(pg,'dom').fill('40')
    salva=[25,25,25,25,25,0,40]
    conferir_campos(pg,'ENEM',salva)
    sem_escritas(writes,n)
    salvar(pg);conferir_salvo(pg,'ENEM',salva)
    assert writes[n:]==['tentativa:plano','gravou:plano'],writes[n:]
    plano=preferencia(pg);n=len(writes)
    pg.get_by_role('link',name='Retomar demonstração',exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico')
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    assert pg.locator('.feedback').count()==0 and progresso(pg)==bruto
    assert preferencia(pg)==plano
    sem_escritas(writes,n)

    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter');planejar(pg)
    conferir_campos(pg,'ENEM',salva);expect(pg.locator(P)).to_be_disabled()
    dia(pg,'sex').fill('')
    dia(pg,'seg').fill('1.5');expect(pg.locator(P)).to_be_disabled()
    # Zero válido é copiável; os positivos já escolhidos e sábado 0 ficam intactos.
    atalho(pg,0,'sex')
    conferir_campos(pg,'ENEM',[0,25,25,25,0,0,40])
    assert preferencia(pg)==plano and progresso(pg)==bruto
    sem_escritas(writes,n)
    pg.get_by_role('button',name='Cancelar alterações',exact=True).press('Enter')
    conferir_campos(pg,'ENEM',salva);expect(pg.locator(P)).to_be_disabled()
    sem_escritas(writes,n)

    # Edição numérica incompleta (sinal sem dígito) não é um dia vazio.
    dia(pg,'seg').fill('40');dia(pg,'ter').fill('')
    dia(pg,'qua').fill('');dia(pg,'qua').press('-')
    assert dia(pg,'qua').evaluate("(el)=>el.value===''&&el.validity.badInput"),'Controle nativo badInput não reproduzido'
    expect(pg.locator(P)).to_be_enabled()
    # Invocar o gesto DOM sem blur prévio (o Chrome pode limpar o sinal
    # incompleto ao desfocar). Os outros controles usam Tab/Enter reais.
    pg.locator(P).evaluate('(b)=>b.click()')
    expect(dia(pg,'ter')).to_have_value('40')
    expect(dia(pg,'ter')).to_be_focused()
    expect(dia(pg,'qua')).to_have_value('')
    expect(dia(pg,'qui')).to_have_value('25')
    expect(dia(pg,'sab')).to_have_value('0')
    sem_escritas(writes,n)
    dia(pg,'qua').fill('25')
    tentativa=[40,40,25,25,25,0,40]
    conferir_campos(pg,'ENEM',tentativa)
    pg.evaluate("window.__qaPlanoModo='escrita'")
    salvar(pg)
    status(pg,'Não foi possível confirmar o plano guardado.')
    expect(pg.get_by_role('button',name='Reler plano guardado',exact=True)).to_be_focused()
    conferir_campos(pg,'ENEM',tentativa)
    assert preferencia(pg)==plano and progresso(pg)==bruto
    assert writes[n:]==['tentativa:plano'],writes[n:]
    pg.evaluate("window.__qaPlanoModo='normal'");n=len(writes)
    pg.keyboard.press('Enter')
    conferir_salvo(pg,'ENEM',salva);conferir_campos(pg,'ENEM',salva)
    expect(pg.locator(P)).to_be_disabled()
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
                    assert all(u.startswith(origem) and '/qa/' not in u and '/v1/' not in u and m=='GET' for u,m in reqs),reqs
                    print('Planner atalho rascunho',largura,'ok',flush=True)
                except Exception:
                    print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True);raise
                finally:
                    ctx.unroute_all(behavior='wait');ctx.close()
        finally:browser.close();srv.shutdown()
