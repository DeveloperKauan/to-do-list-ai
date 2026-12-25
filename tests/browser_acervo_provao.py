"""Consulta documental Provão na página estática real. Só GET local; não abrir PDF."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro, ir_questoes

P = '#questoes/provao'
C009 = 'provao-sp-2023-seed2303-serie1-primeira-v1-d1-c009'
C251 = 'provao-sp-2025-seed2503-serie2-principal-v1-d2-c251'
C261 = 'provao-sp-2025-seed2503-serie2-extra-v1-d2-c261'
C301 = 'provao-sp-2025-seed2503-serie3-principal-v1-d1-c301'
C201_26 = 'provao-sp-2026-seed2602-serie2-principal-v1-d1-c201'
C101_26 = 'provao-sp-2026-seed2602-serie1-principal-v1-d1-c101'


def estado(pg):
    return pg.evaluate("() => ({local: {...localStorage}, session: {...sessionStorage}})")


def nav(pg, nome):
    grupo = pg.get_by_role('navigation', name='Provas para consulta', exact=True)
    return grupo.get_by_role('link', name=nome, exact=True)


def total(pg, n):
    s = f'{n:,}'.replace(',', '.')
    expect(pg.locator('.respostas h2')).to_have_text(s + (' referência' if n == 1 else ' referências'))


def somente_consulta(pg):
    assert not pg.get_by_role('radio').count()
    assert not pg.get_by_text('Conferir resposta').count()
    assert not pg.get_by_role('button', name='Conferir', exact=True).count()
    assert not pg.get_by_role('link', name='Resolver', exact=True).count()
    assert not pg.get_by_role('link', name='Gabarito', exact=True).count()
    sem_estouro(pg)


def abrir_provao(pg):
    nav(pg, 'Provão Paulista').press('Enter')
    expect(pg.locator('main h1')).to_have_text('Consultar questões do Provão Paulista')
    assert pg.url.endswith(P)
    expect(nav(pg, 'Provão Paulista')).to_have_attribute('aria-current', 'true')
    assert nav(pg, 'Enem').get_attribute('aria-current') is None
    assert pg.get_by_role('link', name='Treinar com os exemplos da demonstração', exact=True).count() == 0


def limpar(pg):
    pg.locator('summary').press('Enter')
    pg.get_by_role('button', name='Limpar filtros').click()


def aplicar(pg, ano, n, serie=None, app=None, dia=None, caderno=None, idioma=None, disciplina=None):
    pg.locator('summary').press('Enter')
    pg.get_by_role('checkbox', name=f'{ano} ({n})', exact=True).press('Space')
    for nome, valor in [('Série', serie), ('Aplicação', app), ('Dia da prova', dia),
                        ('Caderno', caderno), ('Idioma da questão', idioma), ('Disciplina', disciplina)]:
        if valor is not None:
            pg.get_by_label(nome, exact=True).select_option(valor)
    pg.get_by_role('button', name='Aplicar filtros').click()


def consulta(pg, requests, writes):
    antes = estado(pg)
    n_writes = len(writes)
    ir_questoes(pg)
    total(pg, 1839)
    assert not any('/acervo-provao.json' in u or '/acervo-provao-indice.js' in u for u,_ in requests)
    expect(nav(pg, 'Enem')).to_have_attribute('aria-current', 'true')
    expect(pg.get_by_role('link', name='Treinar com os exemplos da demonstração', exact=True)).to_be_visible()
    pg.locator('summary').press('Enter')
    pg.get_by_role('checkbox', name='2023 (184)').press('Space')
    pg.get_by_label('Idioma da questão', exact=True).select_option('Espanhol')
    pg.get_by_role('button', name='Aplicar filtros').click()
    total(pg, 5)
    abrir_provao(pg)
    total(pg, 2107)
    expect(pg.locator('.acervoContexto')).to_contain_text('47 cadernos V1')
    expect(pg.locator('.acervoContexto')).to_contain_text('201/000')
    expect(pg.locator('.acervoContexto')).to_contain_text('Não há resolução nem correção aqui')
    somente_consulta(pg)
    # Cada ano tem contagem própria e não duplica as exclusões.
    pg.locator('summary').press('Enter')
    for n in ('2023 (539)', '2024 (540)', '2025 (536)', '2026 (492)'):
        expect(pg.get_by_role('checkbox', name=n, exact=True)).to_be_visible()
    assert pg.get_by_label('Idioma da questão', exact=True).locator('option').count() == 2
    assert pg.get_by_label('Idioma da questão', exact=True).locator('option').nth(1).get_attribute('value') == 'Inglês'
    pg.locator('summary').press('Enter')
    aplicar(pg, 2023, 539, '1ª série', 'Principal', '1º dia', 'V1 · Cód. 009')
    total(pg, 48)
    expect(pg.locator('.ficha').first).to_contain_text('V1 · Cód. 009')
    expect(pg.locator('.ficha').first).to_contain_text('Idioma não documentado')
    expect(pg.locator('.ficha a').first).to_have_attribute('aria-label',
        'Ver referência · Provão Paulista 2023 · Questão 1 · 1ª série · Principal · 1º dia · V1 · Cód. 009 · Idioma não documentado')
    # Nada de assunto/habilidade inventado para a edição mais antiga.
    pg.locator('summary').press('Enter')
    assert pg.get_by_label('Assunto', exact=True).count() == 0
    assert pg.get_by_label('Habilidade', exact=True).count() == 0
    pg.locator('summary').press('Enter')
    pg.get_by_role('button', name='Próximas').click()
    expect(pg.locator('.respostas small').first).to_have_text('13–24 de 48')
    escolhido = pg.locator('.ficha a').first
    destino = escolhido.get_attribute('href')
    escolhido.press('Enter')
    expect(pg.locator('main h1')).to_be_focused()
    assert pg.url.endswith(destino)
    expect(pg.locator('.fonte')).to_contain_text('1ª série · Principal · 1º dia · V1 · Cód. 009')
    expect(pg.locator('.treino')).to_contain_text('Assunto e habilidade não estão catalogados')
    expect(pg.locator('.treino')).to_contain_text('Idioma não documentado')
    somente_consulta(pg)
    pg.go_back()
    expect(pg.locator('.respostas small').first).to_have_text('13–24 de 48')
    expect(pg.locator('.ficha a').first).to_be_focused()
    pg.go_forward()
    expect(pg.locator('main h1')).to_contain_text('Provão Paulista 2023')
    assert pg.url.endswith(destino)
    # Coleção alternada não herda filtros, cursor, idioma ou referência.
    nav(pg, 'Enem').press('Enter')
    total(pg, 5)
    expect(pg.locator('.ficha').first).to_contain_text('Espanhol')
    pg.go_back()
    expect(pg.locator('main h1')).to_contain_text('Provão Paulista 2023')
    assert pg.url.endswith(destino)
    pg.get_by_role('link', name='Voltar à busca', exact=True).press('Enter')
    expect(pg.locator('.respostas small').first).to_have_text('13–24 de 48')
    expect(pg.locator('.ficha a').first).to_have_attribute('href', destino)
    expect(pg.locator('.ficha a').first).to_be_focused()
    nav(pg, 'Enem').press('Enter')
    total(pg, 5)
    abrir_provao(pg)
    total(pg, 48)
    expect(pg.locator('.respostas small').first).to_have_text('13–24 de 48')
    pg.get_by_role('searchbox').fill('Q07 C009')
    pg.get_by_role('searchbox').press('Enter')
    total(pg, 1)
    expect(pg.locator('.ficha a')).to_have_attribute('href', P + '/' + C009 + '-q07')
    pg.locator('.ficha a').press('Enter')
    expect(pg.get_by_role('link', name='Abrir caderno oficial')).to_have_attribute('href',
        'https://documento.vunesp.com.br/documento/stream/NTYxMjkwNw%3d%3d#page=5')
    assert pg.get_by_role('link', name='Ler texto-base', exact=False).count() == 0
    assert pg.get_by_role('link', name='Consultar outra referência do assunto').count() == 0
    pg.goto(pg.url.split('#')[0] + P + '/' + C009 + '-q08')
    expect(pg.get_by_role('link', name='Abrir caderno oficial')).to_have_attribute('href',
        'https://documento.vunesp.com.br/documento/stream/NTYxMjkwNw%3d%3d#page=6')
    assert estado(pg) == antes
    assert len(writes) == n_writes, writes[n_writes:]
    somente_consulta(pg)


def variantes(pg, requests, writes):
    # Uma tentativa autoral já registrada antes da consulta não pode ser alterada.
    pg.locator('main .hero').get_by_role('link', name='Experimentar agora', exact=True).click()
    pg.locator('label.option').first.click()
    pg.get_by_role('button', name='Conferir').click()
    expect(pg.locator('.feedback')).to_be_visible()
    antes = estado(pg)
    n_writes = len(writes)
    pg.goto(pg.url.split('#')[0] + P)
    total(pg, 2107)
    aplicar(pg, 2025, 536, '2ª série', 'Principal', '2º dia', 'V1 · Cód. 251', disciplina='Matemática')
    total(pg, 17)
    expect(pg.locator('.ficha a').first).to_have_attribute('href', P + '/' + C251 + '-q01')
    limpar(pg)
    aplicar(pg, 2025, 536, '2ª série', 'Extra', '2º dia', 'V1 · Cód. 261', disciplina='Matemática')
    total(pg, 18)
    expect(pg.locator('.ficha a').first).to_have_attribute('href', P + '/' + C261 + '-q01')
    limpar(pg)
    aplicar(pg, 2026, 492, '2ª série', 'Principal', '1º dia')
    total(pg, 0)
    assert pg.locator('.ficha').count() == 0
    expect(pg.locator('.acervoContexto')).to_contain_text('201/000')
    limpar(pg)
    aplicar(pg, 2023, 539, '1ª série', 'Principal', '1º dia', 'V1 · Cód. 009', idioma='Inglês')
    total(pg, 4)
    expect(pg.locator('.ficha').first).to_contain_text('Inglês')
    expect(pg.locator('.ficha').first).not_to_contain_text('Idioma não documentado')
    assert pg.get_by_role('link', name='Treinar com os exemplos da demonstração', exact=True).count() == 0
    pg.locator('.ficha a').first.press('Enter')
    expect(pg.locator('main h1')).to_contain_text('Questão 21 · Inglês')
    expect(pg.locator('.fonte')).not_to_contain_text('opção de inglês')
    assert pg.get_by_text('Idioma não documentado.', exact=True).count() == 0
    origem = pg.url.split('#')[0]
    pg.goto(origem + P + '/' + C301 + '-q15')
    expect(pg.locator('.fonte h2')).to_have_text('Página 8 do PDF (no arquivo)')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('_1.pdf#page=8')
    expect(pg.get_by_role('link', name='Ir ao acervo da edição (Vunesp)')).to_have_attribute('href', 'https://www.vunesp.com.br/SEED2503')
    pg.goto(origem + P + '/' + C101_26 + '-q01')
    expect(pg.locator('.treino')).to_contain_text('Tirinha')
    assert pg.get_by_text('Assunto e habilidade não estão catalogados', exact=False).count() == 0
    url = pg.url
    pg.reload()
    expect(pg.locator('main h1')).to_contain_text('Provão Paulista 2026 · Questão 1')
    assert pg.url == url
    for id in (C251+'-q05', C251+'-q34', C301+'-q42', C301+'-q47',
               C201_26+'-q01', '2023-5-en', C009+'-q07/invalido',
               'provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011-q48'):
        pg.goto(origem + P + '/' + id)
        expect(pg.locator('main h1')).to_have_text('Referência indisponível')
        assert not pg.locator('.fonte, .ficha').count()
    pg.goto(origem + '#questoes/' + C009 + '-q07')
    expect(pg.locator('main h1')).to_have_text('Referência indisponível')
    assert estado(pg) == antes
    assert len(writes) == n_writes, writes[n_writes:]
    somente_consulta(pg)


def falha(pg, requests, writes):
    antes = estado(pg)
    n_writes = len(writes)
    ir_questoes(pg)
    total(pg, 1839)
    pg.route('**/acervo-provao.json', lambda r: r.fulfill(status=503, body=''))
    nav(pg, 'Provão Paulista').press('Enter')
    expect(pg.locator('main h1')).to_have_text('Acervo indisponível')
    expect(nav(pg, 'Provão Paulista')).to_have_attribute('aria-current', 'true')
    assert not pg.locator('.ficha, .exercise').count()
    nav(pg, 'Enem').press('Enter')
    total(pg, 1839)
    nav(pg, 'Provão Paulista').press('Enter')
    expect(pg.locator('main h1')).to_have_text('Acervo indisponível')
    pg.unroute('**/acervo-provao.json')
    pg.get_by_role('button', name='Tentar de novo').press('Enter')
    total(pg, 2107)
    assert pg.get_by_role('link', name='Treinar com os exemplos da demonstração', exact=True).count() == 0
    assert estado(pg) == antes
    assert len(writes) == n_writes, writes[n_writes:]
    assert sum('/acervo-enem.json' in u for u,_ in requests) == 1
    assert sum('/acervo-provao.json' in u for u,_ in requests) == 3
    somente_consulta(pg)


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Arquivos) as srv, sync_playwright() as p:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        browser = p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'), args=['--disable-dev-shm-usage'])
        origem = 'http://127.0.0.1:' + str(srv.server_port) + '/'
        try:
            for largura in (320, 390, 768, 1280):
                for ensaio in (consulta, variantes, falha):
                    erros, requests, writes = [], [], []
                    ctx = browser.new_context(viewport=dict(width=largura, height=844),
                        is_mobile=largura <= 390, has_touch=largura <= 390,
                        reduced_motion='reduce')
                    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origem) else r.abort())
                    ctx.add_init_script("""for (const k of ['setItem','removeItem','clear']) {const f=Storage.prototype[k]; Storage.prototype[k]=function(...args){ console.debug('__QA_STORAGE_WRITE__'); return f.apply(this,args); };}""")
                    pg = ctx.new_page()
                    pg.set_default_timeout(6000)
                    pg.on('pageerror', lambda e: erros.append(str(e)))
                    pg.on('console', lambda m: writes.append(1) if m.text == '__QA_STORAGE_WRITE__' else None)
                    pg.on('request', lambda r: requests.append((r.url, r.method)))
                    try:
                        pg.goto(origem)
                        assert not any('/acervo-enem.json' in u or '/acervo-provao.json' in u for u,_ in requests)
                        ensaio(pg, requests, writes)
                        assert not erros, erros
                        assert all(u.startswith(origem) and '/v1/' not in u and m == 'GET' for u,m in requests), requests
                        print(ensaio.__name__, largura, 'ok', flush=True)
                    except Exception:
                        print('Falhou', ensaio.__name__, largura, erros, pg.locator('main').inner_text()[:500], flush=True)
                        raise
                    finally:
                        ctx.close()
        finally:
            browser.close()
            srv.shutdown()
