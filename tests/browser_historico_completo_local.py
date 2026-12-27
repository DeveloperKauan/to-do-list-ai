"""Histórico completo da demonstração: oito respostas reais e retorno ao registro antigo, somente leitura."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro
from browser_plano_semanal import MONITOR, PROGRESSO, progresso, preferencia, sem_escritas, nav, preencher, salvar, conferir_salvo
from browser_historico_local import ler

Q='porcentagem-1'
DET='#historico-anteriores'


def estado(pg):
    return pg.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')",PROGRESSO)


def tela(pg, nome, rota, titulo):
    nav(pg,nome).press('Enter')
    pg.wait_for_url('**/#'+rota)
    expect(pg.locator('main h1')).to_have_text(titulo)
    expect(nav(pg,nome)).to_have_attribute('aria-current','page')


def rodada(pg,writes):
    pg.locator('main .hero').get_by_role('link',name='Planejar minha semana',exact=True).press('Enter')
    pg.wait_for_url('**/#planejar');expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    preencher(pg,'ENEM',[25]*7);salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
    plano=preferencia(pg)
    tela(pg,'Painel','painel','Bora estudar?')
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico')
    esperado=pg.evaluate("""async id=>{
      const {questions}=await import('/demo.js'),q=questions[id];
      return {correta:'ABCD'[q.correct]+' · '+q.choices[q.correct].text,solucao:q.solution,motivo:q.choices[1].reason};
    }""",Q)
    for i in range(8):
        expect(pg.locator('main [role="progressbar"]')).to_have_attribute('aria-valuenow',str(i))
        expect(pg.get_by_role('button',name='Conferir',exact=True)).to_be_visible()
        if i==0:
            pg.get_by_role('button',name='Pedir uma dica',exact=True).press('Enter')
            expect(pg.locator('#hint')).to_be_visible()
        escolha=1 if i==0 else 0
        pg.locator('label.option').nth(escolha).click()
        pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
        expect(pg.locator('.feedback')).to_be_visible()
        if i==0: expect(pg.locator('.feedback h3')).to_have_text('Vamos rever?')
        pg.get_by_role('button',name='Ver meu resultado' if i==7 else 'Próxima questão',exact=True).press('Enter')
    pg.wait_for_url('**/#resultado');expect(pg.locator('main h1')).to_contain_text('de 8 exemplos.')
    s=estado(pg);assert len(s['answers'])==len(s['run'])==8 and s['pending'] is None
    assert s['answers'][0]['id']==Q and s['answers'][0]['choice']==1 and s['answers'][0]['hint'] is True
    ordem=['#historico/'+a['historicoId'] for a in reversed(s['answers'])]
    assert len(set(ordem))==8
    tela(pg,'Progresso','progresso','Seu progresso')
    pg.locator('main a.item[href="#questao/'+Q+'"]').press('Enter')
    pg.wait_for_url('**/#questao/'+Q);expect(pg.locator('#answer')).to_be_visible()
    pg.locator('label.option').nth(2).click()
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    tela(pg,'Progresso','progresso','Seu progresso')
    bruto=progresso(pg);n=len(writes)
    det=pg.locator(DET);summary=det.locator('summary')
    expect(summary).to_have_text('Ver 3 respostas anteriores')
    assert not det.evaluate('d=>d.open')
    links=pg.locator('main a[href^="#historico/"]')
    assert links.evaluate_all("as=>as.map(a=>a.getAttribute('href'))")==ordem
    assert pg.locator('main a[href^="#historico/"]:visible').count()==5
    summary.press('Enter');assert det.evaluate('d=>d.open')
    expect(summary).to_be_focused();sem_estouro(pg)
    for href in ordem[5:]:
        pg.keyboard.press('Tab')
        expect(pg.locator('main a[href="'+href+'"]')).to_be_focused()
    alvo=ordem[-1]
    pg.keyboard.press('Enter');pg.wait_for_url('**/'+alvo)
    ler(pg,1,'Vamos rever?',esperado,True)
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    pg.go_back();pg.wait_for_url('**/#progresso')
    expect(pg.locator('main h1')).to_have_text('Seu progresso')
    expect(det.locator('a[href="'+alvo+'"]')).to_be_focused()
    assert det.evaluate('d=>d.open')
    det.locator('a[href="'+alvo+'"]').press('Enter');pg.wait_for_url('**/'+alvo)
    ler(pg,1,'Vamos rever?',esperado,True)
    pg.get_by_role('link',name='Voltar ao histórico',exact=True).press('Enter')
    pg.wait_for_url('**/#progresso');expect(det.locator('a[href="'+alvo+'"]')).to_be_focused()
    assert det.evaluate('d=>d.open')
    pg.reload();expect(pg.locator('main h1')).to_have_text('Seu progresso')
    assert not det.evaluate('d=>d.open')
    assert pg.locator('main a[href^="#historico/"]:visible').count()==5
    s2=estado(pg)
    assert s2['answers']==s['answers'] and s2['run']==s['run'] and s2['pending'] is None
    assert s2['drafts']['practice:'+Q]['choice']==2
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)


def legados(pg,writes):
    ids=pg.evaluate("""async ([k,id])=>{
      const {fresh,REVISAO_DEMO}=await import('/state.js');
      const s=fresh(),velho=crypto.randomUUID(),dup=crypto.randomUUID();
      s.answers=[
        {id,choice:1,time:100,historicoId:velho,demoRevisao:'velha'},
        {id,choice:1,time:101,historicoId:dup,demoRevisao:REVISAO_DEMO},
        {id,choice:2,time:102,historicoId:dup,demoRevisao:REVISAO_DEMO},
        ...Array.from({length:5},(_,i)=>({id,choice:i%4,time:103+i,historicoId:crypto.randomUUID(),demoRevisao:REVISAO_DEMO}))
      ];sessionStorage.setItem(k,JSON.stringify(s));return [velho,dup];
    }""",[PROGRESSO,Q])
    pg.reload();expect(pg.locator('main .hero')).to_be_visible()
    pg.locator('header').get_by_role('link',name='Meu painel',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    tela(pg,'Progresso','progresso','Seu progresso')
    bruto=progresso(pg);n=len(writes)
    det=pg.locator(DET);det.locator('summary').press('Enter')
    assert det.evaluate('d=>d.open')
    assert det.locator('a[href^="#historico/"]').count()==0
    expect(det.get_by_text('Correção histórica indisponível',exact=True)).to_have_count(3)
    base=pg.url.split('#')[0]
    for ident in ids:
        pg.goto(base+'#historico/'+ident)
        expect(pg.locator('main h1')).to_have_text('Tentativa indisponível')
        assert pg.locator('#answer,.feedback').count()==0
    assert progresso(pg)==bruto;sem_escritas(writes,n);sem_estouro(pg)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        origem='http://127.0.0.1:'+str(srv.server_port)+'/'
        try:
            for largura in (320,390,768,1280):
                for ensaio in (rodada,legados):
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
                        pg.goto(origem);ensaio(pg,writes)
                        assert not erros,erros
                        assert all(u.startswith(origem) and '/v1/' not in u and m=='GET' for u,m in reqs),reqs
                        print('Histórico completo',ensaio.__name__,largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',ensaio.__name__,largura,pg.url.split('#')[-1],erros,flush=True);raise
                    finally:ctx.close()
        finally:browser.close();srv.shutdown()
