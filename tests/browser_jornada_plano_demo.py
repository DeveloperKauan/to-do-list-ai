"""Jornada real green: landing, preferência local e demonstração, sem backend/conta."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro
from browser_plano_semanal import (
    MONITOR, CHAVE, PROGRESSO, preencher, salvar, conferir_salvo,
    preferencia, progresso, sem_escritas, nav,
)


def landing(pg):
    pg.get_by_role('link', name='Pausar e sair', exact=True).press('Enter')
    pg.wait_for_url('**/#painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    expect(nav(pg, 'Painel')).to_have_attribute('aria-current', 'page')
    pg.locator('header .brand').press('Enter')
    pg.wait_for_url('**/#inicio')
    expect(pg.locator('main .hero h1')).to_contain_text('Descubra onde')


def herolink(pg, nome, destino):
    a = pg.locator('main .hero').get_by_role('link', name=nome, exact=True)
    expect(a).to_have_attribute('href', '#' + destino)
    a.press('Enter')
    pg.wait_for_url('**/#' + destino)


def abrir_plano(pg):
    herolink(pg, 'Planejar minha semana', 'planejar')
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    expect(pg.locator('main h1')).to_be_focused()
    sem_estouro(pg)


def atividade(pg, n, escolha=None, feedback=False):
    expect(pg.locator('.question h1')).to_be_visible()
    expect(pg.get_by_role('progressbar')).to_have_attribute('aria-valuenow', str(n))
    if escolha is None:
        assert pg.locator('input[name="choice"]:checked').count() == 0
        expect(pg.get_by_role('button', name='Conferir', exact=True)).to_be_disabled()
    else:
        expect(pg.locator(f'input[name="choice"][value="{escolha}"]')).to_be_checked()
    if feedback:
        expect(pg.locator('.feedback')).to_be_visible()
    else:
        assert not pg.locator('.feedback').count()
        expect(pg.get_by_role('button', name='Conferir', exact=True)).to_be_visible()
    return pg.locator('.question h1').inner_text()


def snapshot_demo(pg):
    return pg.evaluate("(k) => JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')", PROGRESSO)


def cold_e_retomada(pg, writes):
    # Começar direto ainda existe; Planejar é opção, não condição/cadastro.
    expect(pg.locator('main .hero').get_by_role('link', name='Experimentar agora', exact=True)).to_have_attribute('href','#diagnostico')
    expect(pg.locator('main .strip').get_by_role('link', name='Consultar provas oficiais', exact=True)).to_have_attribute('href','#questoes')
    expect(pg.locator('main .hero')).to_contain_text('Sem cadastro')
    sem_estouro(pg)
    n = len(writes)
    abrir_plano(pg)
    expect(pg.get_by_role('link', name='Experimentar rodada de exemplos', exact=True)).to_have_attribute('href','#diagnostico')
    expect(pg.locator('#plano-status')).to_have_text('Nenhum plano salvo neste navegador.')
    assert preferencia(pg) is None
    assert progresso(pg) == {'local':None,'session':None}
    sem_escritas(writes, n)
    preencher(pg, 'ENEM', [25]*7)
    salvar(pg)
    conferir_salvo(pg, 'ENEM', [25]*7)
    assert writes[n:] == ['tentativa:plano','gravou:plano'], writes[n:]
    n = len(writes)
    antes = progresso(pg)
    pg.get_by_role('link', name='Experimentar rodada de exemplos', exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico')
    q1 = atividade(pg, 0)
    assert progresso(pg) == antes
    assert preferencia(pg)['objetivo'] == 'ENEM'
    sem_escritas(writes, n)
    # Apenas abrir sem responder nem pedir ajuda não inventa progresso.
    landing(pg)
    expect(pg.locator('main .hero').get_by_role('link', name='Experimentar agora', exact=True)).to_be_visible()
    assert not pg.locator('main .hero').get_by_role('link', name='Retomar primeira questão', exact=True).count()
    assert progresso(pg) == antes
    sem_escritas(writes, n)
    herolink(pg, 'Experimentar agora', 'diagnostico')
    assert atividade(pg, 0) == q1
    pg.locator('label.option').nth(1).click()
    antes = progresso(pg)
    n = len(writes)
    landing(pg)
    herolink(pg, 'Retomar primeira questão', 'diagnostico')
    assert atividade(pg, 0, 1) == q1
    assert progresso(pg) == antes
    sem_escritas(writes, n)
    pg.get_by_role('button', name='Conferir', exact=True).click()
    expect(pg.locator('.feedback')).to_be_visible()
    pg.get_by_role('button', name='Próxima questão', exact=True).click()
    pg.locator('label.option').nth(2).click()
    q2 = atividade(pg, 1, 2)
    assert q2 != q1
    antes = progresso(pg); n = len(writes)
    d = snapshot_demo(pg)
    assert len(d['run']) == len(d['answers']) == 1 and d['pending'] is None
    assert d['goal'] == 'Vestibulares'  # plano ENEM não muda objetivo legado da demo
    landing(pg)
    # O gesto leva à atividade já existente, não ao cartão intermediário Painel.
    herolink(pg, 'Retomar rodada de exemplos', 'diagnostico')
    assert atividade(pg, 1, 2) == q2
    assert progresso(pg) == antes
    sem_escritas(writes, n)
    pg.get_by_role('button', name='Conferir', exact=True).click()
    assert atividade(pg, 2, 2, feedback=True) == q2
    antes = progresso(pg); n = len(writes)
    d = snapshot_demo(pg)
    assert len(d['run']) == len(d['answers']) == 2 and d['pending']['id'] == d['run'][-1]['id']
    landing(pg)
    herolink(pg, 'Retomar rodada de exemplos', 'diagnostico')
    assert atividade(pg, 2, 2, feedback=True) == q2
    assert progresso(pg) == antes
    sem_escritas(writes, n)
    # Mesmo retorno via Planner é voluntário e preserva a devolutiva.
    landing(pg)
    abrir_plano(pg)
    conferir_salvo(pg, 'ENEM', [25]*7)
    expect(pg.locator('main')).to_contain_text('Sua rodada continua como estava.')
    expect(pg.get_by_role('link', name='Retomar demonstração', exact=True)).to_have_attribute('href','#diagnostico')
    pg.get_by_role('link', name='Retomar demonstração', exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico')
    assert atividade(pg, 2, 2, feedback=True) == q2
    assert progresso(pg) == antes and preferencia(pg)['objetivo'] == 'ENEM'
    sem_escritas(writes, n)
    sem_estouro(pg)


def concluida(pg, writes):
    # Seed exclusivamente autoral e sintético: 8 ocorrências do próprio demo;
    # não refazer todo o teste de conclusão para avaliar apenas os destinos.
    pg.evaluate("""async (k) => {
      const {fresh, diagnostic} = await import('/state.js');
      const s = fresh();
      s.run = diagnostic.map((q,i)=>({id:q.id,choice:0,hint:false,time:100+i}));
      s.answers = s.run.slice();
      sessionStorage.setItem(k, JSON.stringify(s));
    }""", PROGRESSO)
    pg.reload()
    expect(pg.locator('main .hero')).to_be_visible()
    antes = progresso(pg); n = len(writes)
    d = snapshot_demo(pg)
    assert len(d['run']) == len(d['answers']) == 8 and d['pending'] is None
    expect(pg.locator('main .hero').get_by_role('link', name='Continuar estudando', exact=True)).to_have_attribute('href','#painel')
    assert not pg.locator('main .hero').get_by_role('link', name='Retomar rodada de exemplos', exact=True).count()
    herolink(pg, 'Continuar estudando', 'painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    expect(pg.get_by_role('link', name='Resultado da rodada', exact=True)).to_be_visible()
    assert progresso(pg) == antes
    sem_escritas(writes, n)
    pg.locator('header .brand').press('Enter')
    pg.wait_for_url('**/#inicio')
    expect(pg.locator('main .hero h1')).to_contain_text('Descubra onde')
    abrir_plano(pg)
    expect(pg.locator('main')).to_contain_text('Você concluiu a rodada de exemplos.')
    assert not pg.get_by_role('link', name='Experimentar rodada de exemplos', exact=True).count()
    assert not pg.get_by_role('link', name='Retomar demonstração', exact=True).count()
    pg.get_by_role('link', name='Escolher outro exemplo', exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos')
    expect(pg.locator('main h1')).to_have_text('Questões de exemplo')
    assert not pg.get_by_role('radio').count()
    assert progresso(pg) == antes and preferencia(pg) is None
    sem_escritas(writes, n)
    sem_estouro(pg)


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0), Arquivos) as srv, sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser = p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        origem = 'http://127.0.0.1:' + str(srv.server_port) + '/'
        try:
            for largura in (320,390,768,1280):
                for ensaio in (cold_e_retomada,concluida):
                    writes, erros, requests = [],[],[]
                    ctx = browser.new_context(viewport=dict(width=largura,height=844),
                        is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
                    ctx.add_init_script(MONITOR)
                    ctx.route('**/*', lambda r:r.continue_() if r.request.url.startswith(origem) else r.abort())
                    pg = ctx.new_page()
                    pg.set_default_timeout(7000)
                    pg.on('console', lambda msg:writes.append(msg.text.split(':',1)[1]) if msg.text.startswith('__QA_PLANO__:') else None)
                    pg.on('pageerror', lambda e:erros.append(str(e)))
                    pg.on('request', lambda r:requests.append((r.url,r.method)))
                    try:
                        pg.goto(origem)
                        assert not any('/plano-ui.js' in u or '/plano-semanal.js' in u for u,_ in requests)
                        ensaio(pg,writes)
                        assert not erros, erros
                        assert all(u.startswith(origem) and '/v1/' not in u and m=='GET' for u,m in requests), requests
                        print(ensaio.__name__,largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',ensaio.__name__,largura,pg.url.split('#')[-1],erros,flush=True)
                        raise
                    finally:
                        ctx.close()
        finally:
            browser.close();srv.shutdown()
