"""Percurso local da demonstração: painel/Evolução retomam o exemplo exato, não aulas."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro
from browser_plano_semanal import MONITOR, PROGRESSO, progresso, preferencia, sem_escritas, nav, preencher, salvar, conferir_salvo

P='porcentagem-1'


def aguardar(pg, rota, titulo=None):
    pg.wait_for_url('**/#'+rota)
    if titulo is not None:
        expect(pg.locator('main h1')).to_have_text(titulo)


def ir(pg, nome, rota, titulo):
    nav(pg,nome).press('Enter')
    aguardar(pg,rota,titulo)
    expect(nav(pg,nome)).to_have_attribute('aria-current','page')


def marca(pg,n):
    pg.locator('label.option').nth(n).click()
    expect(pg.locator('input[name="choice"][value="'+str(n)+'"]')).to_be_checked()


def snapshot(pg):
    return pg.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')",PROGRESSO)


def trecho(pg, painel):
    titulo='Por onde seguir' if painel else 'Assuntos praticados'
    return pg.locator('main section.panel').filter(has=pg.get_by_role('heading',name=titulo,exact=True))


def percurso(pg,writes):
    # Entrada e preferência explicitamente guardada; nenhuma sessão por abrir o plano.
    pg.locator('main .hero').get_by_role('link',name='Planejar minha semana').press('Enter')
    aguardar(pg,'planejar','Planeje sua semana.')
    preencher(pg,'ENEM',[25]*7);salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
    plano=preferencia(pg)
    ir(pg,'Painel','painel','Bora estudar?')
    bloco=pg.locator('main section.panel').filter(has=pg.get_by_role('heading',name='Outros exemplos para praticar',exact=True))
    expect(bloco.get_by_role('link',name='Ver todos os exemplos',exact=True)).to_have_attribute('href','#exemplos')
    assert bloco.locator('a[href^="#aula/"]').count()==0
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    aguardar(pg,'diagnostico')
    expect(pg.locator('#answer')).to_be_visible()
    primeiro=pg.evaluate("""async()=>{const {diagnostic}=await import('/state.js');return diagnostic[0].id}""")
    assert primeiro==P
    # Primeiro responde errado e deixa a correção aberta (pending).
    marca(pg,1)
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
    expect(pg.locator('.feedback')).to_be_visible()
    s=snapshot(pg); assert len(s['answers'])==len(s['run'])==1 and s['pending']['id']==P
    assert s['answers'][0]['choice']==1
    bruto=progresso(pg);n=len(writes)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    aguardar(pg,'painel','Bora estudar?')
    foco=pg.locator('main .focus')
    expect(foco).to_contain_text('Sua correção está aberta')
    lista=trecho(pg,True)
    alvo=lista.locator('a.item[href="#questao/'+P+'"]')
    expect(alvo).to_contain_text('Refazer exemplo')
    expect(alvo).to_have_attribute('aria-label','Refazer exemplo · Porcentagem · Matemática · Rever')
    alvo.press('Enter');aguardar(pg,'questao/'+P)
    expect(pg.locator('#answer')).to_be_visible()
    assert pg.locator('input[name="choice"]:checked').count()==0
    assert pg.locator('.feedback').count()==0
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    # Rascunho de prática não é a resposta da rodada.
    marca(pg,2);pg.get_by_role('button',name='Pedir uma dica',exact=True).press('Enter')
    expect(pg.locator('#hint')).to_be_visible()
    bruto=progresso(pg);n=len(writes)
    ir(pg,'Progresso','progresso','Seu progresso')
    alvo=trecho(pg,False).locator('a.item[href="#questao/'+P+'"]')
    expect(alvo).to_contain_text('Retomar exemplo')
    expect(alvo).to_have_attribute('aria-label','Retomar exemplo · Porcentagem · Matemática · Rever')
    assert trecho(pg,False).locator('a[href^="#aula/"]').count()==0
    alvo.press('Enter');aguardar(pg,'questao/'+P)
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    expect(pg.locator('#hint')).to_be_visible()
    assert pg.locator('.feedback').count()==0
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)
    pg.go_back();aguardar(pg,'progresso','Seu progresso')
    pg.reload();aguardar(pg,'progresso','Seu progresso')
    expect(trecho(pg,False).locator('a.item[href="#questao/'+P+'"]')).to_contain_text('Retomar exemplo')
    assert progresso(pg)==bruto
    ir(pg,'Painel','painel','Bora estudar?')
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    aguardar(pg,'diagnostico');expect(pg.locator('.feedback')).to_be_visible()
    s2=snapshot(pg)
    assert s2['pending']==s['pending'] and s2['answers']==s['answers'] and s2['run']==s['run']
    assert s2['drafts']['practice:'+P]=={'choice':2,'hint':True,'showHint':True}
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
                pg=ctx.new_page();pg.set_default_timeout(8000)
                pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
                pg.on('pageerror',lambda e:erros.append(str(e)))
                pg.on('request',lambda r:reqs.append((r.url,r.method)))
                try:
                    pg.goto(origem);percurso(pg,writes)
                    assert not erros,erros
                    assert all(u.startswith(origem) and '/v1/' not in u and m=='GET' for u,m in reqs),reqs
                    print('Evolução prática',largura,'ok',flush=True)
                except Exception:
                    print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True);raise
                finally:ctx.close()
        finally:browser.close();srv.shutdown()
