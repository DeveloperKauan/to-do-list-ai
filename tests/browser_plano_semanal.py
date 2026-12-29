"""Aceite local do Planner real, somente preferência fictícia no navegador descartável."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro

CHAVE = 'prepara:preferencia:plano-semanal:1'
PROGRESSO = 'prepara:preview:1'
DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']
MONITOR = """
(() => {
  const key = 'prepara:preferencia:plano-semanal:1';
  const get = Storage.prototype.getItem, set = Storage.prototype.setItem,
    remove = Storage.prototype.removeItem, clear = Storage.prototype.clear;
  window.__qaPlanoModo = 'normal';
  window.__qaPlanoLeituras = 0;
  let impedirReleitura = false;
  function tipo(k) {return k === key ? 'plano' : 'outro';}
  function relatar(s) {console.debug('__QA_PLANO__:' + s);}
  Storage.prototype.getItem = function(k) {
    if (k === key) window.__qaPlanoLeituras++;
    if (k === key && (window.__qaPlanoModo === 'leitura' || impedirReleitura)) {
      impedirReleitura = false;
      throw new DOMException('Falha sintética de leitura','SecurityError');
    }
    return get.call(this,k);
  };
  Storage.prototype.setItem = function(k,v) {
    relatar('tentativa:' + tipo(k));
    if (k === key && window.__qaPlanoModo === 'escrita')
      throw new DOMException('Falha sintética de gravação','QuotaExceededError');
    const r = set.call(this,k,v);
    relatar('gravou:' + tipo(k));
    if (k === key && window.__qaPlanoModo === 'releitura') impedirReleitura = true;
    return r;
  };
  Storage.prototype.removeItem = function(k) {
    relatar('removeu:' + tipo(k));
    return remove.call(this,k);
  };
  Storage.prototype.clear = function() {
    relatar('limpou');
    return clear.call(this);
  };
})();
"""


def nav(pg, nome):
    # Cinco áreas no menu; as demais páginas são abas dentro da área.
    area = {'Progresso': 'Revisar', 'Questões': 'Praticar', 'Redação': 'Praticar'}.get(nome)
    menu = pg.get_by_role('navigation', name='Cursinho', exact=True)
    if not area:
        return menu.get_by_role('link', name=nome, exact=True)
    aba = pg.get_by_role('navigation', name='Seção', exact=True).get_by_role('link', name=nome, exact=True)
    if not aba.count():
        menu.get_by_role('link', name=area, exact=True).click()
    return aba


def estado(pg):
    return pg.evaluate("() => ({local: {...localStorage}, session: {...sessionStorage}})")


def preferencia(pg):
    return pg.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", CHAVE)


def progresso(pg):
    return pg.evaluate("(k) => ({local: localStorage.getItem(k), session: sessionStorage.getItem(k)})", PROGRESSO)


def status(pg, texto):
    expect(pg.locator('#plano-status')).to_have_text(texto)


def abrir(pg, do_painel=False):
    # O link Planejar existe também no header de outras rotas. Aguarde o
    # render do Painel, não só o hash, antes de focar/ativar o link novo.
    pg.wait_for_url('**/#painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    expect(nav(pg, 'Hoje')).to_have_attribute('aria-current', 'page')
    if do_painel:
        pg.get_by_role('link', name='Planejar minha semana', exact=True).press('Enter')
    else:
        nav(pg, 'Planejar').press('Enter')
        pg.wait_for_url('**/#planejamento')
        expect(pg.locator('main h1')).to_have_text('Planejamento')
        pg.get_by_role('link', name='Planejar minha semana', exact=True).press('Enter')
    pg.wait_for_url('**/#planejar')
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    expect(pg.locator('main h1')).to_be_focused()
    assert pg.url.endswith('#planejar')
    expect(nav(pg, 'Planejar')).to_have_attribute('aria-current', 'page')
    assert pg.get_by_role('navigation', name='Cursinho', exact=True).get_by_role('link', name='Aulas', exact=True).count() == 0
    assert pg.get_by_role('navigation', name='Cursinho', exact=True).get_by_role('link').count() == 5
    sem_estouro(pg)


def entrar(pg):
    pg.locator('header').get_by_role('link', name='Meu painel', exact=True).press('Enter')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    abrir(pg, do_painel=True)


def preencher(pg, objetivo, minutos):
    pg.get_by_label('Meu objetivo', exact=True).select_option(objetivo)
    for d, m in zip(DIAS, minutos):
        pg.locator('#plano-' + d).fill(str(m) if m is not None else '')


def conferir_campos(pg, objetivo, minutos):
    expect(pg.get_by_label('Meu objetivo', exact=True)).to_have_value(objetivo)
    for d, m in zip(DIAS, minutos):
        expect(pg.locator('#plano-' + d)).to_have_value(str(m) if m is not None else '')


def salvar(pg):
    pg.get_by_role('button', name='Salvar plano', exact=True).press('Enter')


def conferir_salvo(pg, objetivo, minutos):
    assert preferencia(pg) == {'versao':1,'objetivo':objetivo,
        'semana':[{'dia':d,'minutos':m} for d,m in zip(DIAS,minutos)]}
    status(pg, 'Plano salvo neste navegador.')


def sem_escritas(writes, n):
    assert writes[n:] == [], writes[n:]


def primeira_semana(pg, writes):
    antes = estado(pg)
    n = len(writes)
    entrar(pg)
    status(pg, 'Nenhum plano salvo neste navegador.')
    conferir_campos(pg, '', [None]*7)
    expect(pg.locator('#plano-total')).to_have_text('Preencha os sete dias.')
    expect(pg.locator('#plano-legado')).to_contain_text('Não é um plano salvo')
    assert estado(pg) == antes
    sem_escritas(writes, n)
    salvar(pg)
    expect(pg.get_by_label('Meu objetivo', exact=True)).to_be_focused()
    expect(pg.locator('#plano-erro')).to_be_visible()
    assert preferencia(pg) is None
    sem_escritas(writes, n)
    preencher(pg, 'ENEM', [0]*7)
    status(pg, 'Alterações ainda não salvas.')
    expect(pg.locator('#plano-total')).to_have_text('0 min')
    assert preferencia(pg) is None
    sem_escritas(writes, n)
    salvar(pg)
    conferir_salvo(pg, 'ENEM', [0]*7)
    assert writes[n:] == ['tentativa:plano', 'gravou:plano'], writes[n:]
    assert progresso(pg) == {'local':None,'session':None}
    n = len(writes)
    pg.reload()
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    conferir_campos(pg, 'ENEM', [0]*7)
    conferir_salvo(pg, 'ENEM', [0]*7)
    leituras = pg.evaluate('window.__qaPlanoLeituras')
    salvar(pg)  # mesmas preferências: exatamente uma leitura atual, sem gravar
    status(pg, 'Plano salvo neste navegador.')
    assert pg.evaluate('window.__qaPlanoLeituras') == leituras + 1
    sem_escritas(writes, n)
    for invalido in ('', '1.5', '1441', '-1'):
        pg.locator('#plano-seg').fill(invalido)
        salvar(pg)
        expect(pg.locator('#plano-erro')).to_be_visible()
        expect(pg.locator('#plano-seg')).to_be_focused()
        expect(pg.locator('#plano-seg')).to_have_attribute('aria-invalid', 'true')
        assert preferencia(pg)['semana'][0]['minutos'] == 0
        sem_escritas(writes, n)
    pg.locator('#plano-seg').fill('0')
    status(pg, 'Plano salvo neste navegador.')
    expect(pg.locator('#plano-erro')).to_be_hidden()
    sem_escritas(writes, n)
    # Aulas não é mais a aba principal, mas a rota e o link legado continuam.
    pg.locator('footer').get_by_role('link', name='Aulas', exact=True).click()
    expect(pg.locator('main h1')).to_have_text('Aulas')
    pg.go_back()
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    conferir_salvo(pg, 'ENEM', [0]*7)
    sem_escritas(writes, n)
    sem_estouro(pg)


def continuidade(pg, writes):
    entrar(pg)
    preencher(pg, 'ENEM', [25]*7)
    salvar(pg)
    conferir_salvo(pg, 'ENEM', [25]*7)
    pg.get_by_role('link', name='Voltar ao painel', exact=True).press('Enter')
    pg.get_by_role('link', name='Fazer diagnóstico', exact=True).press('Enter')
    pg.locator('label.option').nth(1).click()
    pg.get_by_role('button', name='Conferir', exact=True).click()
    expect(pg.locator('.feedback')).to_be_visible()
    pg.get_by_role('button', name='Próxima questão', exact=True).click()
    pg.locator('label.option').nth(2).click()
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    pg.get_by_role('link', name='Pausar e sair', exact=True).click()
    antes = progresso(pg)
    demo = pg.evaluate("(k) => JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k))", PROGRESSO)
    assert len(demo['run']) == 1 and len(demo['answers']) == 1 and demo['pending'] is None
    assert any(v.get('choice') == 2 for k,v in demo['drafts'].items() if k.startswith('exam:'))
    n = len(writes)
    abrir(pg)
    conferir_campos(pg, 'ENEM', [25]*7)
    expect(pg.locator('#plano-total')).to_have_text('2 h 55 min')
    expect(pg.get_by_role('link', name='Retomar demonstração', exact=True)).to_be_visible()
    preencher(pg, 'Fuvest', [40]*7)
    expect(pg.locator('#plano-total')).to_have_text('4 h 40 min')
    status(pg, 'Alterações ainda não salvas.')
    expect(pg.locator('#plano-resumo')).to_have_text('ENEM · 2 h 55 min por semana')
    assert preferencia(pg)['objetivo'] == 'ENEM'
    canc = pg.get_by_role('button', name='Cancelar alterações', exact=True)
    canc.press('Enter')
    conferir_campos(pg, 'ENEM', [25]*7)
    status(pg, 'Plano salvo neste navegador.')
    expect(canc).to_be_focused()
    sem_escritas(writes, n)
    preencher(pg, 'Fuvest', [40]*7)
    preencher(pg, 'ENEM', [25]*7)
    status(pg, 'Plano salvo neste navegador.')
    sem_escritas(writes, n)
    preencher(pg, 'Fuvest', [40]*7)
    pg.get_by_role('link', name='Voltar ao painel', exact=True).press('Enter')
    pg.go_back()
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    conferir_campos(pg, 'ENEM', [25]*7)
    status(pg, 'Plano salvo neste navegador.')
    sem_escritas(writes, n)
    preencher(pg, 'Fuvest', [40]*7)
    pg.reload()
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    conferir_campos(pg, 'ENEM', [25]*7)
    sem_escritas(writes, n)
    preencher(pg, 'Fuvest', [40]*7)
    salvar(pg)
    conferir_salvo(pg, 'Fuvest', [40]*7)
    assert writes[n:] == ['tentativa:plano','gravou:plano'], writes[n:]
    assert progresso(pg) == antes
    n = len(writes)
    pg.get_by_role('link', name='Retomar demonstração', exact=True).press('Enter')
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    expect(pg.get_by_role('button', name='Conferir', exact=True)).to_be_enabled()
    assert not pg.locator('.feedback').count()
    assert progresso(pg) == antes
    sem_escritas(writes, n)
    nav(pg, 'Progresso').click()
    pg.get_by_role('button', name='Apagar progresso da demonstração', exact=True).click()
    dlg = pg.get_by_role('dialog')
    expect(dlg).to_contain_text('O plano semanal é uma preferência separada e não será apagado.')
    expect(dlg.get_by_role('button', name='Apagar progresso', exact=True)).to_be_visible()
    dlg.get_by_role('button', name='Cancelar', exact=True).click()
    assert progresso(pg) == antes and preferencia(pg)['objetivo'] == 'Fuvest'
    sem_escritas(writes, n)
    pg.get_by_role('button', name='Apagar progresso da demonstração', exact=True).click()
    pg.get_by_role('dialog').get_by_role('button', name='Apagar progresso', exact=True).click()
    expect(pg.get_by_role('dialog')).not_to_be_visible()
    limpo = pg.evaluate("(k) => JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k))", PROGRESSO)
    assert limpo and limpo['run'] == [] and limpo['answers'] == [] and limpo['drafts'] == {}
    assert preferencia(pg)['objetivo'] == 'Fuvest'
    assert writes[n:] == ['tentativa:outro','gravou:outro'], writes[n:]
    sem_estouro(pg)


def falhas(pg, writes):
    entrar(pg)
    preencher(pg, 'ENEM', [25]*7)
    salvar(pg)
    conferir_salvo(pg, 'ENEM', [25]*7)
    antes = progresso(pg)
    n = len(writes)
    preencher(pg, 'Fuvest', [40]*7)
    pg.evaluate("window.__qaPlanoModo='escrita'")
    salvar(pg)
    status(pg, 'Não foi possível confirmar o plano guardado.')
    expect(pg.locator('#plano-erro')).to_contain_text('Não foi possível confirmar se o plano foi guardado')
    expect(pg.locator('#plano-resumo')).to_contain_text('Não é confirmação do valor atual.')
    expect(pg.get_by_role('button', name='Salvar plano', exact=True)).to_be_disabled()
    expect(pg.get_by_role('button', name='Reler plano guardado', exact=True)).to_be_focused()
    conferir_campos(pg, 'Fuvest', [40]*7)
    assert preferencia(pg)['objetivo'] == 'ENEM'  # injeção antes da gravação
    assert writes[n:] == ['tentativa:plano'], writes[n:]
    pg.evaluate("window.__qaPlanoModo='normal'")
    n = len(writes)
    pg.keyboard.press('Enter')  # foco transferido pelo submit inconclusivo
    conferir_campos(pg, 'ENEM', [25]*7)
    status(pg, 'Plano salvo neste navegador.')
    expect(pg.locator('#plano-erro')).to_be_hidden()
    sem_escritas(writes, n)
    preencher(pg, 'Fuvest', [40]*7)
    pg.evaluate("window.__qaPlanoModo='releitura'")
    salvar(pg)
    status(pg, 'Não foi possível confirmar o plano guardado.')
    expect(pg.locator('#plano-erro')).to_contain_text('Não foi possível confirmar se o plano foi guardado')
    expect(pg.get_by_role('button', name='Reler plano guardado', exact=True)).to_be_focused()
    conferir_campos(pg, 'Fuvest', [40]*7)
    assert preferencia(pg)['objetivo'] == 'Fuvest'  # setItem teve sucesso; falhou só o readback
    expect(pg.locator('#plano-resumo')).to_contain_text('ENEM')
    assert writes[n:] == ['tentativa:plano','gravou:plano'], writes[n:]
    n = len(writes)
    pg.evaluate("window.__qaPlanoModo='normal'")
    pg.keyboard.press('Enter')
    conferir_salvo(pg, 'Fuvest', [40]*7)
    sem_escritas(writes, n)
    pg.get_by_role('link', name='Voltar ao painel', exact=True).press('Enter')
    pg.evaluate("window.__qaPlanoModo='leitura'")
    abrir(pg)
    status(pg, 'Não foi possível confirmar o plano guardado.')
    expect(pg.locator('#plano-resumo')).to_have_text('Não sabemos se existe um plano guardado.')
    expect(pg.get_by_role('button', name='Salvar plano', exact=True)).to_be_disabled()
    conferir_campos(pg, '', [None]*7)
    preencher(pg, 'Unicamp', [0]*7)
    pg.get_by_role('button', name='Reler plano guardado', exact=True).press('Enter')
    conferir_campos(pg, 'Unicamp', [0]*7) # falha de leitura não perde rascunho
    sem_escritas(writes, n)
    pg.evaluate("window.__qaPlanoModo='normal'")
    pg.get_by_role('button', name='Reler plano guardado', exact=True).press('Enter')
    conferir_campos(pg, 'Fuvest', [40]*7)
    conferir_salvo(pg, 'Fuvest', [40]*7)
    sem_escritas(writes, n)
    # Um registro inválido não é apagado, migrado nem sobrescrito automaticamente.
    pg.get_by_role('link', name='Voltar ao painel', exact=True).press('Enter')
    pg.evaluate("(k) => localStorage.setItem(k, 'registro-invalido-qa')", CHAVE)
    n = len(writes)
    abrir(pg)
    status(pg, 'Não foi possível confirmar o plano guardado.')
    expect(pg.get_by_role('button', name='Salvar plano', exact=True)).to_be_disabled()
    assert pg.evaluate("(k) => localStorage.getItem(k)", CHAVE) == 'registro-invalido-qa'
    assert progresso(pg) == antes
    sem_escritas(writes, n)
    sem_estouro(pg)

def foto_obsoleta(pg, writes):
    entrar(pg)
    preencher(pg, 'ENEM', [25]*7)
    salvar(pg)
    conferir_salvo(pg, 'ENEM', [25]*7)
    antes = progresso(pg)
    n = len(writes)
    # Outra aba efêmera e da MESMA origem grava uma preferência sintética.
    # Nenhuma sessão/dado real; B não usa o formulário nem o estado do treino.
    origem = pg.url.split('#')[0]
    outra = pg.context.new_page()
    errosB, pedidosB = [], []
    outra.on('pageerror', lambda e: errosB.append(str(e)))
    outra.on('request', lambda r: pedidosB.append((r.url,r.method)))
    try:
        outra.goto(origem)
        outro = {'versao': 1, 'objetivo': 'Fuvest',
            'semana': [{'dia': d, 'minutos':40} for d in DIAS]}
        outra.evaluate("([k,v]) => localStorage.setItem(k, JSON.stringify(v))", [CHAVE, outro])
        pg.bring_to_front()
        assert preferencia(pg) == outro
        conferir_campos(pg, 'ENEM', [25]*7)
        leituras = pg.evaluate('window.__qaPlanoLeituras')
        salvar(pg)
        status(pg, 'O plano guardado mudou desde a última leitura.')
        expect(pg.locator('#plano-erro')).to_contain_text('Releia antes de salvar')
        expect(pg.locator('#plano-resumo')).to_contain_text('Fuvest')
        expect(pg.get_by_role('button', name='Salvar plano', exact=True)).to_be_disabled()
        expect(pg.get_by_role('button', name='Reler plano guardado', exact=True)).to_be_focused()
        assert pg.evaluate('window.__qaPlanoLeituras') == leituras + 1
        conferir_campos(pg, 'ENEM', [25]*7)
        assert preferencia(pg) == outro
        sem_escritas(writes, n)
        pg.keyboard.press('Enter')
        conferir_campos(pg, 'Fuvest', [40]*7)
        conferir_salvo(pg, 'Fuvest', [40]*7)
        sem_escritas(writes, n)
        # Ausência também é mudança: não ressuscitar a antiga preferência.
        outra.evaluate("(k) => localStorage.removeItem(k)", CHAVE)
        leituras = pg.evaluate('window.__qaPlanoLeituras')
        salvar(pg)
        status(pg, 'O plano guardado mudou desde a última leitura.')
        expect(pg.locator('#plano-resumo')).to_have_text('Na última leitura, não havia plano guardado.')
        expect(pg.get_by_role('button', name='Reler plano guardado', exact=True)).to_be_focused()
        assert pg.evaluate('window.__qaPlanoLeituras') == leituras + 1
        conferir_campos(pg, 'Fuvest', [40]*7)
        assert preferencia(pg) is None
        sem_escritas(writes, n)
        pg.keyboard.press('Enter')
        status(pg, 'Nenhum plano salvo neste navegador.')
        conferir_campos(pg, '', [None]*7)
        sem_escritas(writes, n)
    finally:
        outra.close()
    assert not errosB, errosB
    assert all(u.startswith(origem) and '/v1/' not in u and m == 'GET' for u,m in pedidosB), pedidosB
    preencher(pg, 'ENEM', [25]*7)
    salvar(pg)
    conferir_salvo(pg, 'ENEM', [25]*7)
    n = len(writes)
    pg.evaluate("window.__qaPlanoModo='leitura'")
    leituras = pg.evaluate('window.__qaPlanoLeituras')
    salvar(pg)
    status(pg, 'Não foi possível confirmar o plano guardado.')
    expect(pg.locator('#plano-erro')).to_contain_text('Não foi possível confirmar o plano nesta leitura')
    expect(pg.get_by_role('button', name='Reler plano guardado', exact=True)).to_be_focused()
    assert pg.evaluate('window.__qaPlanoLeituras') == leituras + 1
    conferir_campos(pg, 'ENEM', [25]*7)
    sem_escritas(writes, n)
    pg.evaluate("window.__qaPlanoModo='normal'")
    pg.keyboard.press('Enter')
    conferir_salvo(pg, 'ENEM', [25]*7)
    assert progresso(pg) == antes
    sem_escritas(writes, n)
    sem_estouro(pg)


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Arquivos) as srv, sync_playwright() as p:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        browser = p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'), args=['--disable-dev-shm-usage'])
        origem = 'http://127.0.0.1:' + str(srv.server_port) + '/'
        try:
            for largura in (320, 390, 768, 1280):
                for ensaio in (primeira_semana, continuidade, falhas, foto_obsoleta):
                    writes, erros, requests = [], [], []
                    ctx = browser.new_context(viewport=dict(width=largura,height=844),
                        is_mobile=largura <= 390, has_touch=largura <= 390,
                        reduced_motion='reduce')
                    ctx.add_init_script(MONITOR)
                    ctx.route('**/*', lambda r:r.continue_() if r.request.url.startswith(origem) else r.abort())
                    pg = ctx.new_page()
                    pg.set_default_timeout(7000)
                    pg.on('console', lambda msg:writes.append(msg.text.split(':',1)[1]) if msg.text.startswith('__QA_PLANO__:') else None)
                    pg.on('pageerror', lambda err:erros.append(str(err)))
                    pg.on('request', lambda r:requests.append((r.url,r.method)))
                    try:
                        pg.goto(origem)
                        assert not any('/plano-ui.js' in u or '/plano-semanal.js' in u for u,_ in requests)
                        ensaio(pg,writes)
                        assert not erros, erros
                        assert all(u.startswith(origem) and '/v1/' not in u and m == 'GET' for u,m in requests), requests
                        print(ensaio.__name__, largura, 'ok', flush=True)
                    except Exception:
                        print('Falhou', ensaio.__name__, largura, pg.url.split('#')[-1], erros,
                            pg.locator('main').inner_text()[:500], flush=True)
                        raise
                    finally:
                        ctx.close()
        finally:
            browser.close(); srv.shutdown()
