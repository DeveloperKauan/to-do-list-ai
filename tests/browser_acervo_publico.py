"""Abrir a página que será servida pelo deploy, sem back-end nem dados simulados."""
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

STATIC = Path(__file__).resolve().parents[1] / 'prepara'


class Arquivos(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC), **kwargs)

    def log_message(self, *args):
        pass


def sem_estouro(pg):
    pg.evaluate('document.fonts.ready')
    assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), pg.viewport_size


def ir_questoes(pg):
    pg.locator('main .strip').get_by_role('link', name='Consultar provas oficiais', exact=True).click()
    expect(pg.locator('main h1')).to_have_text('Consultar questões do Enem')


def ler(pg):
    estado = lambda: pg.evaluate("() => ({local: {...localStorage}, session: {...sessionStorage}})")
    antes = estado()
    ir_questoes(pg)
    expect(pg.locator('.respostas h2')).to_have_text('1.839 referências')
    contexto = pg.locator('.acervoContexto')
    for texto in ('aplicação nacional regular', 'Só consulta', 'PDF oficial',
                  'Não há resolução nem correção aqui', 'Inglês e espanhol têm referências separadas', 'você escolhe um idioma'):
        expect(contexto).to_contain_text(texto)
    expect(pg.locator('.ficha').first).to_contain_text('Só consulta')
    expect(pg.locator('.ficha a').first).to_contain_text('Ver referência')
    assert pg.locator('.ficha a').first.get_attribute('aria-label').startswith('Ver referência · Enem ')
    assert not pg.get_by_role('radio').count() and not pg.get_by_text('Conferir resposta').count()
    assert not pg.get_by_role('button', name='Conferir', exact=True).count()
    assert not pg.get_by_role('link', name='Resolver', exact=True).count()
    sem_estouro(pg)
    pg.get_by_role('button', name='Próximas').click()
    expect(pg.get_by_role('button', name='Anteriores')).to_be_visible()
    pg.get_by_role('button', name='Anteriores').click()
    expect(pg.get_by_role('button', name='Anteriores')).not_to_be_visible()
    pg.locator('summary').press('Enter')
    pg.get_by_role('checkbox', name='2023 (184)').press('Space')
    pg.get_by_label('Disciplina', exact=True).select_option('Matemática')
    pg.get_by_role('button', name='Aplicar filtros').click()
    busca = pg.get_by_role('searchbox')
    busca.fill('probabilidade')
    busca.press('Enter')
    expect(pg.locator('.respostas h2')).to_have_text('3 referências')
    abrir = pg.locator('.ficha a').first
    expect(abrir).to_be_visible()
    abrir.press('Enter')
    expect(pg.locator('main h1')).to_contain_text('Enem 2023')
    href = pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href')
    assert href.startswith('https://download.inep.gov.br/enem/provas_e_gabaritos/2023_PV_impresso_D2_CD7.pdf#page=')
    assert pg.get_by_role('link', name='Ir ao acervo do Inep').is_visible()
    assert not pg.get_by_role('radio').count() and not pg.get_by_text('Conferir resposta').count()
    assert not pg.get_by_role('button', name='Conferir', exact=True).count()
    assert not pg.get_by_role('link', name='Resolver', exact=True).count()
    expect(pg.locator('.treino')).to_contain_text('o enunciado, as alternativas e as imagens, quando houver, estão no PDF')
    expect(pg.locator('.treino')).to_contain_text('Esta ficha não tem dicas, resolução nem correção')
    sem_estouro(pg)
    outra = pg.get_by_role('link', name='Consultar outra referência do assunto')
    expect(outra).to_be_visible()
    anterior = pg.url
    outra.click()
    assert pg.url != anterior
    assert not pg.get_by_role('radio').count() and not pg.get_by_text('Conferir resposta').count()
    assert not pg.get_by_role('button', name='Conferir', exact=True).count()
    assert not pg.get_by_role('link', name='Resolver', exact=True).count()
    assert estado() == antes
    pg.get_by_role('link', name='Voltar à busca').press('Enter')
    expect(busca).to_have_value('probabilidade')
    expect(abrir).to_be_focused()
    busca.fill('sem_resultado_xyz')
    busca.press('Enter')
    expect(pg.locator('.respostas h2')).to_have_text('0 referências')
    pg.get_by_role('button', name='Ver todas as referências').click()
    expect(pg.locator('.respostas h2')).to_have_text('1.839 referências')
    pg.locator('.ficha a').first.click()
    url = pg.url
    pg.reload()
    expect(pg.get_by_role('link',name='Abrir caderno oficial')).to_be_visible()
    assert pg.url == url
    assert estado() == antes


def ler_2026(pg):
    ir_questoes(pg)
    expect(pg.locator('.respostas h2')).to_have_text('1.839 referências')
    pg.locator('summary').press('Enter')
    pg.get_by_role('checkbox', name='2026 (184)').press('Space')
    pg.get_by_label('Disciplina', exact=True).select_option('Matemática')
    pg.get_by_role('button', name='Aplicar filtros').click()
    expect(pg.locator('.respostas h2')).to_have_text('44 referências')
    busca = pg.get_by_role('searchbox')
    busca.fill('probabilidade geometrica')
    busca.press('Enter')
    expect(pg.locator('.respostas h2')).to_have_text('1 referência')
    pg.locator('.ficha a').click()
    expect(pg.locator('main h1')).to_contain_text('Enem 2026')
    href = pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href')
    assert href == 'https://download.inep.gov.br/enem/provas_e_gabaritos/2026_PV_impresso_D2_CD7.pdf#page=16'
    sem_estouro(pg)
    pg.get_by_role('link', name='Voltar à busca').click()
    expect(busca).to_have_value('probabilidade geometrica')
    expect(pg.locator('.ficha a')).to_be_focused()


def idiomas_2026(pg):
    ir_questoes(pg)
    expect(pg.locator('.respostas h2')).to_have_text('1.839 referências')
    pg.locator('summary').press('Enter')
    pg.get_by_role('checkbox', name='2026 (184)').press('Space')
    pg.get_by_label('Dia da prova', exact=True).select_option('1º dia')
    pg.get_by_label('Idioma da questão', exact=True).select_option('Espanhol')
    pg.get_by_role('button', name='Aplicar filtros').click()
    expect(pg.locator('.respostas h2')).to_have_text('5 referências')
    expect(pg.locator('.ficha').first).to_contain_text('Espanhol')
    pg.locator('.ficha a').first.click()
    expect(pg.locator('main h1')).to_contain_text('Questão 1 · Espanhol')
    assert pg.url.endswith('#questoes/2026-1-es')
    href = pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href')
    assert href.endswith('/2026_PV_impresso_D1_CD1.pdf#page=3')
    sem_estouro(pg)
    pg.get_by_role('link', name='Voltar à busca').click()
    expect(pg.locator('.ficha a').first).to_be_focused()
    expect(pg.locator('.respostas h2')).to_have_text('5 referências')
    pg.goto(pg.url.split('#')[0] + '#questoes/2026-1-en')
    expect(pg.locator('main h1')).to_contain_text('Questão 1 · Inglês')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2026_PV_impresso_D1_CD1.pdf#page=2')
    pg.goto(pg.url.split('#')[0] + '#questoes/2026-46')
    expect(pg.locator('main h1')).to_contain_text('Questão 46')
    assert pg.get_by_role('link', name='Ler texto-base · página 20').get_attribute('href').endswith('#page=20')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('#page=21')
    assert not pg.get_by_text('Conferir resposta').count()
    sem_estouro(pg)


def idiomas_2025(pg):
    pg.goto(pg.url.split('#')[0] + '#questoes/2025-1-es')
    expect(pg.locator('main h1')).to_contain_text('Enem 2025 · Questão 1 · Espanhol')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2025_PV_impresso_D1_CD1.pdf#page=4')
    sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2025-6')
    expect(pg.locator('main h1')).to_contain_text('Enem 2025 · Questão 6')
    assert pg.get_by_role('link', name='Ler texto-base · página 6').get_attribute('href').endswith('#page=6')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('#page=7')
    sem_estouro(pg)


def idiomas_2024(pg):
    ir_questoes(pg)
    pg.locator('summary').press('Enter')
    pg.get_by_role('checkbox', name='2024 (184)').press('Space')
    pg.get_by_label('Idioma da questão', exact=True).select_option('Espanhol')
    pg.get_by_role('button', name='Aplicar filtros').click()
    expect(pg.locator('.respostas h2')).to_have_text('5 referências')
    pg.locator('.ficha a').first.click()
    expect(pg.locator('main h1')).to_contain_text('Enem 2024 · Questão 1 · Espanhol')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2024_PV_impresso_D1_CD1.pdf#page=3')
    pg.reload()
    expect(pg.locator('main h1')).to_contain_text('Questão 1 · Espanhol')
    sem_estouro(pg)


def idiomas_2023(pg):
    for lingua, sufixo, pagina in [('Inglês','en',3),('Espanhol','es',5)]:
        pg.goto(pg.url.split('#')[0] + '#questoes/2023-5-' + sufixo)
        expect(pg.locator('main h1')).to_contain_text('Enem 2023 · Questão 5 · ' + lingua)
        href = pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href')
        assert href.endswith('/2023_PV_impresso_D1_CD1.pdf#page=' + str(pagina))
        sem_estouro(pg)


def ler_2017(pg):
    for sufixo, lingua, pagina in (('en', 'Inglês', 3), ('es', 'Espanhol', 5)):
        pg.goto(pg.url.split('#')[0] + '#questoes/2017-5-' + sufixo)
        expect(pg.locator('main h1')).to_contain_text('Enem 2017 · Questão 5 · ' + lingua)
        assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2017_PV_impresso_D1_CD1.pdf#page=' + str(pagina))
        sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2017-179')
    expect(pg.locator('main h1')).to_contain_text('Enem 2017 · Questão 179')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2017_PV_impresso_D2_CD7.pdf#page=31')
    assert not pg.get_by_text('Conferir resposta').count()
    sem_estouro(pg)


def ler_2018(pg):
    for sufixo, lingua, pagina in (('en', 'Inglês', 2), ('es', 'Espanhol', 4)):
        pg.goto(pg.url.split('#')[0] + '#questoes/2018-4-' + sufixo)
        expect(pg.locator('main h1')).to_contain_text('Enem 2018 · Questão 4 · ' + lingua)
        assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2018_PV_impresso_D1_CD1.pdf#page=' + str(pagina))
        sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2018-166')
    expect(pg.locator('main h1')).to_contain_text('Enem 2018 · Questão 166')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href') == 'https://download.inep.gov.br/educacao_basica/enem/provas/2018/2018_PV_impresso_D2_CD7.pdf#page=26'
    sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2018-163')
    expect(pg.locator('main h1')).to_have_text('Referência indisponível')


def ler_2019(pg):
    for sufixo, lingua, pagina in (('en', 'Inglês', 3), ('es', 'Espanhol', 4)):
        pg.goto(pg.url.split('#')[0] + '#questoes/2019-5-' + sufixo)
        expect(pg.locator('main h1')).to_contain_text('Enem 2019 · Questão 5 · ' + lingua)
        href = pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href')
        assert href.endswith('/2019_PV_impresso_D1_CD1.pdf#page=' + str(pagina))
        sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2019-173')
    expect(pg.locator('main h1')).to_contain_text('Enem 2019 · Questão 173')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href') == 'https://download.inep.gov.br/educacao_basica/enem/provas/2019/2019_PV_impresso_D2_CD7.pdf#page=28'
    assert not pg.get_by_text('Conferir resposta').count()
    sem_estouro(pg)


def ler_2020(pg):
    for sufixo, lingua, pagina in (('en', 'Inglês', 3), ('es', 'Espanhol', 5)):
        pg.goto(pg.url.split('#')[0] + '#questoes/2020-5-' + sufixo)
        expect(pg.locator('main h1')).to_contain_text('Enem 2020 · Questão 5 · ' + lingua)
        expect(pg.get_by_text('Edição 2020, aplicada em 2021.', exact=True)).to_be_visible()
        href = pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href')
        assert href.endswith('/2020_PV_impresso_D1_CD1.pdf#page=' + str(pagina))
        sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2020-178')
    expect(pg.locator('main h1')).to_contain_text('Enem 2020 · Questão 178')
    expect(pg.get_by_text('Edição 2020, aplicada em 2021.', exact=True)).to_be_visible()
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2020_PV_impresso_D2_CD7.pdf#page=31')
    sem_estouro(pg)
    for n in [135,157]:
        pg.goto(pg.url.split('#')[0] + '#questoes/2020-' + str(n))
        expect(pg.locator('main h1')).to_have_text('Referência indisponível')


def ler_2021(pg):
    for sufixo, lingua, pagina in (('en', 'Inglês', 3), ('es', 'Espanhol', 5)):
        pg.goto(pg.url.split('#')[0] + '#questoes/2021-5-' + sufixo)
        expect(pg.locator('main h1')).to_contain_text('Enem 2021 · Questão 5 · ' + lingua)
        href = pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href')
        assert href.endswith('/2021_PV_impresso_D1_CD1.pdf#page=' + str(pagina))
        sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2021-146')
    expect(pg.locator('main h1')).to_contain_text('Enem 2021 · Questão 146')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2021_PV_impresso_D2_CD7.pdf#page=20')
    sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2021-138')
    expect(pg.locator('main h1')).to_have_text('Referência indisponível')


def ler_2022(pg):
    for sufixo, lingua, pagina in (('en', 'Inglês', 3), ('es', 'Espanhol', 5)):
        pg.goto(pg.url.split('#')[0] + '#questoes/2022-5-' + sufixo)
        expect(pg.locator('main h1')).to_contain_text('Enem 2022 · Questão 5 · ' + lingua)
        href = pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href')
        assert href.endswith('/2022_PV_impresso_D1_CD1.pdf#page=' + str(pagina))
        sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2022-141')
    expect(pg.locator('main h1')).to_contain_text('Enem 2022 · Questão 141')
    assert pg.get_by_role('link', name='Abrir caderno oficial').get_attribute('href').endswith('/2022_PV_impresso_D2_CD7.pdf#page=18')
    assert not pg.get_by_text('Conferir resposta').count()
    sem_estouro(pg)
    pg.goto(pg.url.split('#')[0] + '#questoes/2022-157')
    expect(pg.locator('main h1')).to_have_text('Referência indisponível')


def indisponivel(pg):
    pg.route('**/acervo-enem.json', lambda r: r.fulfill(status=503, body=''))
    pg.locator('main .strip').get_by_role('link', name='Consultar provas oficiais', exact=True).click()
    expect(pg.locator('main h1')).to_have_text('Acervo indisponível')
    assert pg.locator('.ficha, .exercise').count() == 0
    pg.unroute('**/acervo-enem.json')
    pg.get_by_role('button', name='Tentar de novo').click()
    expect(pg.locator('.respostas h2')).to_have_text('1.839 referências')


def demonstracao(pg):
    pg.locator('main .hero').get_by_role('link', name='Experimentar agora', exact=True).click()
    for i in range(8):
        pg.locator('label.option').nth(i % 4).click()
        pg.get_by_role('button', name='Conferir').click()
        pg.get_by_role('button', name='Ver meu resultado' if i == 7 else 'Próxima questão').click()
    pg.wait_for_url('**/#resultado')
    pg.reload()
    expect(pg.locator('main h1')).to_be_visible()
    sem_estouro(pg)
    pg.get_by_role('navigation', name='Cursinho').get_by_role('link', name='Praticar', exact=True).click()
    pg.get_by_role('navigation', name='Seção').get_by_role('link', name='Questões', exact=True).click()
    pg.get_by_role('link', name='Treinar com os exemplos da demonstração').click()
    expect(pg.locator('main h1')).to_have_text('Questões de exemplo')
    pg.locator('.exercise a').first.click()
    pg.locator('label.option').first.click()
    pg.get_by_role('button', name='Conferir').click()
    expect(pg.locator('.feedback')).to_be_visible()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Arquivos) as srv, sync_playwright() as p:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        browser = p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'), args=['--disable-dev-shm-usage'])
        origem = 'http://127.0.0.1:' + str(srv.server_port) + '/'
        for largura in (320, 390, 768, 1280):
            for ensaio in (ler, ler_2026, idiomas_2026, idiomas_2025, idiomas_2024, idiomas_2023, ler_2022, ler_2021, ler_2020, ler_2019, ler_2018, ler_2017, indisponivel, demonstracao):
                erros, requests = [], []
                pg = browser.new_page(viewport=dict(width=largura, height=800),
                                      is_mobile=largura <= 390, has_touch=largura <= 390,
                                      reduced_motion='reduce' if largura in (320, 768) else 'no-preference')
                pg.set_default_timeout(4500)
                pg.on('pageerror', lambda e: erros.append(str(e)))
                pg.on('request', lambda r: requests.append((r.url, r.method)))
                pg.goto(origem)
                assert not any('acervo-enem.json' in url for url, _ in requests)
                try:
                    ensaio(pg)
                    assert not erros, erros
                    assert all(u.startswith(origem) and '/v1/' not in u and m == 'GET' for u,m in requests)
                    print(ensaio.__name__, largura, 'ok', flush=True)
                except Exception:
                    print('Falhou', ensaio.__name__, largura, erros, pg.locator('main').inner_text()[:550])
                    raise
                finally:
                    pg.close()
        pg = browser.new_page(java_script_enabled=False)
        pg.goto(origem+'#questoes')
        expect(pg.get_by_role('link',name='Consultar cadernos no Inep')).to_be_visible()
        print('Acesso ao Inep sem JavaScript: ok')
        browser.close()
        srv.shutdown()
