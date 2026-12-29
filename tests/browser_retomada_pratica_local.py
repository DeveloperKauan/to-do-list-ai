"""Retomada de práticas autorais no mesmo navegador, zero eventos por navegação."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro
from browser_plano_semanal import (
    MONITOR, PROGRESSO, preferencia, progresso, sem_escritas, nav,
    preencher, salvar, conferir_salvo,
)

P,F='porcentagem-1','funcao-1'
BLOCO='[data-praticas-em-andamento]'


def demo(pg):
    return pg.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')",PROGRESSO)


def entrada(pg):
    pg.locator('header a.brand').press('Enter')
    pg.wait_for_url('**/#inicio')
    expect(pg.locator('main .hero')).to_be_visible()


def painel(pg):
    nav(pg,'Hoje').press('Enter')
    pg.wait_for_url('**/#painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')


def planejar(pg):
    nav(pg,'Planejar').press('Enter');pg.wait_for_url('**/#planejamento')
    expect(pg.locator('main h1')).to_have_text('Planejamento')
    pg.get_by_role('link',name='Planejar minha semana',exact=True).press('Enter')
    pg.wait_for_url('**/#planejar')
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')


def catalogo(pg):
    pg.locator('main').get_by_role('link',name='Questões',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos')
    expect(pg.locator('main h1')).to_have_text('Questões de exemplo')


def card(pg,id):
    return pg.locator('main .exercise').filter(has=pg.locator('a[href="#questao/'+id+'"]'))


def abrir(pg,id):
    card(pg,id).locator('a').press('Enter')
    pg.wait_for_url('**/#questao/'+id)
    expect(pg.locator('#answer')).to_be_visible()


def retomar(pg,id):
    alvo=pg.locator(BLOCO+' a[href="#questao/'+id+'"]')
    expect(alvo).to_be_visible()
    alvo.press('Enter')
    pg.wait_for_url('**/#questao/'+id)
    expect(pg.locator('#answer')).to_be_visible()


def escolha(pg,n):
    pg.locator('label.option').nth(n).click()
    expect(pg.locator('input[name="choice"][value="'+str(n)+'"]')).to_be_checked()


def dica_ocultada(pg):
    pg.get_by_role('button',name='Pedir uma dica',exact=True).press('Enter')
    expect(pg.locator('#hint')).to_be_visible()
    pg.get_by_role('button',name='Ocultar dica',exact=True).press('Enter')
    expect(pg.locator('#hint')).to_be_hidden()


def retoma_b(pg):
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    expect(pg.locator('#hint')).to_be_hidden()
    expect(pg.get_by_role('button',name='Conferir',exact=True)).to_be_enabled()
    assert pg.locator('.feedback').count()==0


def antes_de(pg, primeiro, segundo):
    assert pg.evaluate("""([a,b])=>!!(document.querySelector(a).compareDocumentPosition(document.querySelector(b))&Node.DOCUMENT_POSITION_FOLLOWING)""",[primeiro,segundo])


def unico(pg,writes):
    assert pg.locator(BLOCO).count()==0
    pg.locator('main .hero').get_by_role('link',name='Treinar por assunto',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos');expect(pg.locator('main h1')).to_have_text('Questões de exemplo')
    abrir(pg,P);escolha(pg,1);dica_ocultada(pg)
    d=demo(pg);assert d['answers']==d['run']==[] and d['pending'] is None
    assert d['drafts']['practice:'+P]=={'choice':1,'hint':True,'showHint':False}
    bruto=progresso(pg);n=len(writes)
    planejar(pg)
    expect(pg.locator(BLOCO+' a')).to_have_attribute('href','#questao/'+P)
    sem_escritas(writes,n)
    preencher(pg,'ENEM',[25]*7);sem_escritas(writes,n)
    salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
    assert writes[n:]==['tentativa:plano','gravou:plano'],writes[n:]
    assert progresso(pg)==bruto
    plano=preferencia(pg);n=len(writes)
    retomar(pg,P);retoma_b(pg)
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    pg.go_back();pg.wait_for_url('**/#planejar')
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    conferir_salvo(pg,'ENEM',[25]*7)
    entrada(pg)
    antes_de(pg,BLOCO,'main .hero a[href="#diagnostico"]')
    expect(pg.locator('main .hero').get_by_role('link',name='Experimentar agora',exact=True)).to_be_visible()
    retomar(pg,P);retoma_b(pg)
    pg.reload();retoma_b(pg)
    painel(pg)
    antes_de(pg,BLOCO,'main .focus')
    retomar(pg,P);retoma_b(pg)
    catalogo(pg)
    expect(card(pg,P).locator('strong')).to_have_text('Retomar')
    pg.locator('#status').select_option('Não resolvidas')
    expect(card(pg,P).locator('strong')).to_have_text('Retomar')
    pg.locator('#status').select_option('Resolvidas')
    assert card(pg,P).count()==0
    pg.locator('#status').select_option('')
    abrir(pg,P);retoma_b(pg)
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    # A única resposta acontece no gesto explícito; a sessão de rodada continua vazia.
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
    expect(pg.locator('.feedback')).to_be_visible()
    d=demo(pg)
    assert len(d['answers'])==1 and d['answers'][0]['id']==P and d['answers'][0]['choice']==1
    assert d['answers'][0]['hint'] is True and d['run']==[] and d['pending'] is None
    assert 'practice:'+P not in d['drafts']
    assert writes[n:]==['tentativa:outro','gravou:outro'],writes[n:]
    catalogo(pg);expect(card(pg,P).locator('strong')).to_have_text('Refazer')
    abrir(pg,P);escolha(pg,2)
    bruto=progresso(pg);n=len(writes)
    painel(pg)
    foco=pg.locator('main .focus')
    expect(foco.get_by_role('link',name='Retomar exemplo',exact=True)).to_have_attribute('href','#questao/'+P)
    expect(foco).to_contain_text('prática deste exemplo ainda não conferida')
    assert foco.get_by_role('link',name='Refazer exemplo',exact=True).count()==0
    foco.get_by_role('link',name='Retomar exemplo',exact=True).press('Enter')
    pg.wait_for_url('**/#questao/'+P)
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    assert pg.locator('.feedback').count()==0
    catalogo(pg)
    pg.locator('#status').select_option('Resolvidas')
    expect(card(pg,P).locator('strong')).to_have_text('Retomar')
    abrir(pg,P);expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    assert progresso(pg)==bruto and preferencia(pg)==plano and len(demo(pg)['answers'])==1
    sem_escritas(writes,n)
    sem_estouro(pg)


def escolher_duas(pg):
    resumo=pg.locator(BLOCO+' summary')
    expect(resumo).to_have_text('Escolher entre 2 práticas em andamento')
    expect(pg.locator(BLOCO+' a').first).not_to_be_visible()
    resumo.press('Enter')
    expect(pg.locator(BLOCO+' a').first).to_be_visible()
    links=pg.locator(BLOCO+' a')
    assert links.evaluate_all("as=>as.map(a=>a.getAttribute('href'))")==['#questao/'+P,'#questao/'+F]
    expect(resumo).to_be_focused()
    pg.keyboard.press('Tab');expect(links.nth(0)).to_be_focused()
    pg.keyboard.press('Tab');expect(links.nth(1)).to_be_focused()
    sem_estouro(pg)


def multiplas(pg,writes):
    pg.locator('main .hero').get_by_role('link',name='Treinar por assunto',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos');expect(pg.locator('main h1')).to_have_text('Questões de exemplo')
    abrir(pg,P);escolha(pg,1)
    catalogo(pg);abrir(pg,F);dica_ocultada(pg)
    d=demo(pg);assert d['answers']==d['run']==[] and d['pending'] is None
    assert d['drafts']['practice:'+F]=={'hint':True,'showHint':False}
    bruto=progresso(pg);n=len(writes)
    painel(pg);escolher_duas(pg)
    planejar(pg);escolher_duas(pg)
    entrada(pg);escolher_duas(pg)
    assert progresso(pg)==bruto
    sem_escritas(writes,n)
    # A rodada continua com identidade separada; somente nela usar Conferir.
    pg.locator('main .hero').get_by_role('link',name='Experimentar agora',exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
    escolha(pg,2)
    bruto=progresso(pg);n=len(writes)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    antes_de(pg,'main .focus',BLOCO)
    escolher_duas(pg)
    entrada(pg)
    antes_de(pg,'main .hero a[href="#diagnostico"]',BLOCO)
    expect(pg.locator('main .hero').get_by_role('link',name='Retomar primeira questão',exact=True)).to_be_visible()
    pg.locator('main .hero').get_by_role('link',name='Retomar primeira questão',exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico')
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    assert progresso(pg)==bruto
    sem_escritas(writes,n)
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter');expect(pg.locator('.feedback')).to_be_visible()
    d=demo(pg);assert len(d['answers'])==len(d['run'])==1 and d['pending'] is not None
    assert d['drafts']['practice:'+P]['choice']==1 and d['drafts']['practice:'+F]['hint'] is True
    bruto=progresso(pg);n=len(writes)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    antes_de(pg,'main .focus',BLOCO)
    planejar(pg)
    antes_de(pg,'main a[href="#diagnostico"]',BLOCO)
    expect(pg.get_by_role('link',name='Retomar demonstração',exact=True)).to_be_visible()
    escolher_duas(pg);retomar(pg,F)
    assert pg.locator('input[name="choice"]:checked').count()==0
    expect(pg.locator('#hint')).to_be_hidden()
    expect(pg.get_by_role('button',name='Conferir',exact=True)).to_be_disabled()
    painel(pg)
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('.feedback')).to_be_visible()
    assert progresso(pg)==bruto and preferencia(pg) is None
    sem_escritas(writes,n)
    sem_estouro(pg)


def legados_e_concluida(pg,writes):
    pg.evaluate("""async k=>{
      const {fresh}=await import('/state.js'),s=fresh();
      s.drafts={
       'practice:porcentagem-1':{},
       'practice:funcao-1':{choice:99,hint:true},
       'practice:chance-1':{showHint:true},
       'practice:desconhecido':{choice:1},
       'practice:velocidade-1':{choice:'1'},
       'practice:energia-1':{hint:'true'}
      };
      sessionStorage.setItem(k,JSON.stringify(s));
    }""",PROGRESSO)
    pg.reload();expect(pg.locator('main .hero')).to_be_visible()
    bruto=progresso(pg);n=len(writes)
    assert pg.locator(BLOCO).count()==0
    pg.locator('main .hero').get_by_role('link',name='Treinar por assunto',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos');expect(pg.locator('main h1')).to_have_text('Questões de exemplo')
    assert all(t.strip()!='Retomar' for t in pg.locator('main .exercise strong').all_text_contents())
    painel(pg);assert pg.locator(BLOCO).count()==0
    planejar(pg);assert pg.locator(BLOCO).count()==0
    assert progresso(pg)==bruto
    sem_escritas(writes,n)
    # Foto sintética separada da rodada concluída: sem refazer/nova sessão por navegação.
    pg.evaluate("""async k=>{
      const {fresh,diagnostic}=await import('/state.js'),s=fresh();
      s.run=diagnostic.map(q=>({id:q.id,choice:0,hint:false,time:1}));
      s.answers=[...s.run];s.drafts={'practice:funcao-1':{choice:2}};
      sessionStorage.setItem(k,JSON.stringify(s));
    }""",PROGRESSO)
    pg.reload();expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    expect(pg.get_by_text('Você concluiu a rodada de exemplos.',exact=True)).to_be_visible()
    expect(pg.get_by_role('link',name='Escolher outro exemplo',exact=True)).to_be_visible()
    bruto=progresso(pg);n=len(writes)
    retomar(pg,F);expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    painel(pg);assert pg.locator(BLOCO+' a[href="#questao/'+F+'"]').count()==1
    entrada(pg);retomar(pg,F);expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    d=demo(pg);assert len(d['run'])==len(d['answers'])==8 and d['pending'] is None
    assert progresso(pg)==bruto
    sem_escritas(writes,n)
    sem_estouro(pg)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        origem='http://127.0.0.1:'+str(srv.server_port)+'/'
        try:
            for largura in (320,390,768,1280):
                for ensaio in (unico,multiplas,legados_e_concluida):
                    writes,erros,reqs=[],[],[]
                    ctx=browser.new_context(viewport=dict(width=largura,height=844),
                        is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
                    ctx.add_init_script(MONITOR)
                    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origem) else r.abort())
                    pg=ctx.new_page();pg.set_default_timeout(7000)
                    pg.on('console',lambda msg:writes.append(msg.text.split(':',1)[1]) if msg.text.startswith('__QA_PLANO__:') else None)
                    pg.on('pageerror',lambda e:erros.append(str(e)))
                    pg.on('request',lambda r:reqs.append((r.url,r.method)))
                    try:
                        pg.goto(origem);ensaio(pg,writes)
                        assert not erros,erros
                        assert all(u.startswith(origem) and '/v1/' not in u and m=='GET' for u,m in reqs),reqs
                        print('Retomada prática',ensaio.__name__,largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',ensaio.__name__,largura,pg.url.split('#')[-1],erros,flush=True)
                        raise
                    finally:ctx.close()
        finally:browser.close();srv.shutdown()
