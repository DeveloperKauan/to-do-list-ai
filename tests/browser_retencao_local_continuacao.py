"""Continuidade voluntária no mesmo navegador; demonstração local, não conta."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
from browser_acervo_publico import Arquivos,sem_estouro
from browser_plano_semanal import MONITOR,PROGRESSO,progresso,preferencia,sem_escritas,nav,preencher,salvar,conferir_salvo

FALHA="""
(() => {
 const set=Storage.prototype.setItem;
 window.__qaRememberFailure=false;window.__qaRememberRejections=0;
 Storage.prototype.setItem=function(k,v){
  if(window.__qaRememberFailure&&this===localStorage&&k==='prepara:preview:1'){
   window.__qaRememberRejections++;
   throw new DOMException('Falha sintética antes da escrita local','QuotaExceededError');
  }
  return set.call(this,k,v);
 };
})();
"""
RET='[data-remember-continuacao]'
PRATICAS='[data-praticas-em-andamento]'


def ir(pg,nome,rota,titulo):
    nav(pg,nome).press('Enter');pg.wait_for_url('**/#'+rota)
    expect(pg.locator('main h1')).to_have_text(titulo)
    expect(nav(pg,nome)).to_have_attribute('aria-current','page')


def proximo(a,b):
    assert a.evaluate('(a,b)=>a.nextElementSibling===b',b.element_handle())


def frio(pg):
    pg.locator('header').get_by_role('link',name='Meu painel',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    assert pg.locator('#remember').count()==1 and pg.locator(RET).count()==0
    expect(pg.locator('#remember')).not_to_be_checked()


def rodada(pg,writes,ctx,base,observar):
    frio(pg)
    ir(pg,'Planejar','planejar','Planeje sua semana.')
    preencher(pg,'ENEM',[25]*7);salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
    plano=preferencia(pg)
    ir(pg,'Painel','painel','Bora estudar?')
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
    pg.locator('label.option').nth(1).click()
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    bruto=progresso(pg);n=len(writes)
    assert bruto['local'] is None and bruto['session'] is not None
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    foco=pg.locator('main .focus');ret=pg.locator(RET);check=pg.locator('#remember')
    assert check.count()==ret.count()==1
    proximo(foco,ret)
    expect(ret).to_contain_text('Salvar neste navegador')
    expect(ret).to_contain_text('só nesta aba')
    foco.get_by_role('link',name='Retomar primeira questão',exact=True).focus()
    pg.keyboard.press('Tab');expect(check).to_be_focused()
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)
    # Falha antes de gravar o destino: sem promessa de sucesso, sem perder
    # a foto sessionStorage. Não é prova de atomicidade entre storages.
    pg.evaluate('window.__qaRememberFailure=true')
    pg.keyboard.press('Space')
    expect(check).not_to_be_checked()
    expect(pg.locator('#toast')).to_have_text('Não foi possível salvar. Mantenha a página aberta.')
    expect(ret).to_contain_text('só nesta aba')
    assert pg.evaluate('window.__qaRememberRejections')==1
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    # Único gesto explícito altera a preferência existente, sem nova resposta.
    pg.evaluate('window.__qaRememberFailure=false')
    pg.keyboard.press('Space');expect(check).to_be_checked()
    expect(ret).to_contain_text('Seu progresso e seus textos ficam neste aparelho.')
    proximo(foco,ret)
    local=progresso(pg)
    assert local['local']==bruto['session'] and local['session'] is None
    assert writes[n:]==['tentativa:outro','gravou:outro','removeu:outro'],writes[n:]
    assert preferencia(pg)==plano
    n=len(writes)
    pg.reload();expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    expect(check).to_be_checked();proximo(pg.locator('main .focus'),pg.locator(RET))
    assert progresso(pg)==local
    sem_escritas(writes,n)
    # Nova aba sem opener/sessionStorage: prova deste navegador somente.
    outra=ctx.new_page();observar(outra)
    try:
        outra.goto(base+'#painel');expect(outra.locator('main h1')).to_have_text('Bora estudar?')
        expect(outra.locator('#remember')).to_be_checked()
        proximo(outra.locator('main .focus'),outra.locator(RET))
        assert progresso(outra)==local and preferencia(outra)==plano
        outra.locator('main .focus').get_by_role('link',name='Retomar primeira questão',exact=True).press('Enter')
        outra.wait_for_url('**/#diagnostico')
        expect(outra.locator('input[name="choice"][value="1"]')).to_be_checked()
        expect(outra.get_by_role('button',name='Conferir',exact=True)).to_be_enabled()
        assert not outra.locator('.feedback').count()
        assert progresso(outra)==local and preferencia(outra)==plano
        sem_escritas(writes,n);sem_estouro(outra)
    finally:outra.close()


def pratica(pg,writes,ctx,base,observar):
    pg.locator('main .hero').get_by_role('link',name='Treinar por assunto',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos');expect(pg.locator('main h1')).to_have_text('Questões de exemplo')
    pg.locator('main .exercise a[href="#questao/porcentagem-1"]').press('Enter')
    pg.wait_for_url('**/#questao/porcentagem-1');expect(pg.locator('#answer')).to_be_visible()
    pg.locator('label.option').nth(1).click()
    pg.get_by_role('button',name='Pedir uma dica',exact=True).press('Enter')
    expect(pg.locator('#hint')).to_be_visible()
    bruto=progresso(pg);n=len(writes)
    ir(pg,'Painel','painel','Bora estudar?')
    bloco=pg.locator('main section.panel').filter(has=pg.locator(PRATICAS))
    ret=pg.locator(RET);assert ret.count()==pg.locator('#remember').count()==1
    proximo(bloco,ret)
    alvo=bloco.locator('a[href="#questao/porcentagem-1"]');alvo.focus()
    pg.keyboard.press('Tab');expect(pg.locator('#remember')).to_be_focused()
    expect(pg.locator('#remember')).not_to_be_checked()
    expect(ret).to_contain_text('só nesta aba')
    alvo.press('Enter');pg.wait_for_url('**/#questao/porcentagem-1')
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    expect(pg.locator('#hint')).to_be_visible()
    assert progresso(pg)==bruto and preferencia(pg) is None
    sem_escritas(writes,n);sem_estouro(pg)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        base='http://127.0.0.1:'+str(srv.server_port)+'/'
        try:
            for largura in (320,390,768,1280):
                for ensaio in (rodada,pratica):
                    writes,erros,reqs,externos=[],[],[],[]
                    ctx=browser.new_context(viewport=dict(width=largura,height=844),
                        is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
                    ctx.add_init_script(MONITOR+FALHA)
                    def route(r):
                        if not r.request.url.startswith(base):externos.append(r.request.url);r.abort()
                        else:r.continue_()
                    ctx.route('**/*',route)
                    def observar(pg):
                        pg.set_default_timeout(8000)
                        pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
                        pg.on('pageerror',lambda e:erros.append(str(e)))
                        pg.on('request',lambda r:reqs.append((r.url,r.method)))
                    pg=ctx.new_page();observar(pg)
                    try:
                        pg.goto(base);ensaio(pg,writes,ctx,base,observar)
                        assert not erros,erros
                        assert not externos,externos
                        assert all(u.startswith(base) and '/v1/' not in u and m=='GET' for u,m in reqs),reqs
                        print('Retenção local',ensaio.__name__,largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',ensaio.__name__,largura,pg.url.split('#')[-1],erros,flush=True);raise
                    finally:ctx.close()
        finally:browser.close();srv.shutdown()
