"""Histórico autoral local: ler tentativa exata sem começar outra."""
import os
import re
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro
from browser_plano_semanal import MONITOR, PROGRESSO, CHAVE, preferencia, progresso, sem_escritas, nav

UUID=r'[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
Q='porcentagem-1'
AGORA=1710000000000


def demo(pg):
    return pg.evaluate("(k) => JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')", PROGRESSO)


def abrir_exemplo(pg):
    pg.locator('main .exercise a[href="#questao/'+Q+'"]').press('Enter')
    pg.wait_for_url('**/#questao/'+Q)
    expect(pg.locator('#answer')).to_be_visible()


def responder(pg, escolha, titulo):
    pg.locator('label.option').nth(escolha).click()
    expect(pg.locator(f'input[name="choice"][value="{escolha}"]')).to_be_checked()
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
    expect(pg.locator('.feedback h3')).to_have_text(titulo)


def progresso_tela(pg):
    nav(pg,'Progresso').press('Enter')
    pg.wait_for_url('**/#progresso')
    expect(pg.locator('main h1')).to_have_text('Seu progresso')
    expect(nav(pg,'Progresso')).to_have_attribute('aria-current','page')


def ler(pg, escolha, titulo, esperado, dica=False):
    expect(pg.locator('main .question h1')).to_be_focused()
    expect(nav(pg,'Progresso')).to_have_attribute('aria-current','page')
    expect(pg.locator('.feedback h3')).to_have_text(titulo)
    expect(pg.locator('.feedback .talk b')).to_have_text(esperado['correta'])
    expect(pg.locator('.feedback .talk')).to_contain_text(esperado['solucao'])
    if titulo=='Vamos rever?':
        expect(pg.locator('.feedback .talk')).to_contain_text(esperado['motivo'])
    assert pg.locator('#answer').count()==0
    assert pg.get_by_role('button',name='Conferir',exact=True).count()==0
    assert pg.get_by_role('button',name='Salvar questão',exact=True).count()==0
    assert pg.get_by_role('button',name='Miolo',exact=True).count()==0
    expect(pg.locator('main .question')).to_contain_text('Nenhuma nova tentativa é registrada aqui.')
    expect(pg.locator('main .question')).to_contain_text('Correção da resposta anterior: '+('acerto' if titulo=='Acertou!' else 'erro'))
    rotulos={True:'Dica registrada nesta tentativa.',False:'Nenhuma dica registrada.',None:'Registro de dica indisponível.'}
    for valor,rotulo in rotulos.items():
        assert pg.get_by_text(rotulo,exact=True).count()==int(valor is dica)
    radios=pg.locator('main input[name="choice"]')
    assert radios.count()==4
    for i in range(4):
        expect(radios.nth(i)).to_be_disabled()
    expect(pg.locator(f'input[name="choice"][value="{escolha}"]')).to_be_checked()
    assert pg.locator('input[name="choice"]:checked').count()==1
    sem_estouro(pg)


def duas_respostas(pg,writes):
    # Planejamento permanece separado, inclusive após reset do histórico.
    pg.evaluate("(k)=>localStorage.setItem(k,JSON.stringify({versao:1,objetivo:'ENEM',semana:['seg','ter','qua','qui','sex','sab','dom'].map(dia=>({dia,minutos:25}))}))",CHAVE)
    plano=preferencia(pg)
    pg.locator('main .hero').get_by_role('link',name='Treinar por assunto',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos')
    expect(pg.locator('main h1')).to_have_text('Questões de exemplo')
    esperado=pg.evaluate("""async id=>{
     const {questions}=await import('/demo.js'),q=questions[id];
     return {correta:'ABCD'[q.correct]+' · '+q.choices[q.correct].text,
       solucao:q.solution,motivo:q.choices[1].reason};
    }""",Q)
    pg.evaluate("(t)=>{window.__qaOldNow=Date.now;Date.now=()=>t}",AGORA)
    abrir_exemplo(pg)
    pg.get_by_role('button',name='Pedir uma dica',exact=True).press('Enter')
    expect(pg.locator('#hint')).to_be_visible()
    responder(pg,1,'Vamos rever?')
    pg.get_by_role('link',name='Mais exemplos',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos')
    abrir_exemplo(pg);responder(pg,0,'Acertou!')
    pg.evaluate("Date.now=window.__qaOldNow")
    d=demo(pg)
    assert len(d['answers'])==2 and d['run']==[] and d['pending'] is None
    a,b=d['answers']
    assert a['id']==b['id']==Q and a['time']==b['time']==AGORA
    assert a['choice']==1 and b['choice']==0
    assert a['hint'] is True and b['hint'] is False
    assert re.fullmatch(UUID,a['historicoId']) and re.fullmatch(UUID,b['historicoId'])
    assert a['historicoId']!=b['historicoId']
    antigo='#historico/'+a['historicoId'];novo='#historico/'+b['historicoId']
    pg.get_by_role('link',name='Mais exemplos',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos')
    abrir_exemplo(pg)
    pg.locator('label.option').nth(2).click()
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    progresso_tela(pg)
    assert demo(pg)['drafts']['practice:'+Q]['choice']==2
    antes=progresso(pg);n=len(writes)
    links=pg.locator('main a[href^="#historico/"]')
    assert links.count()==2
    expect(links.nth(0)).to_have_attribute('href',novo)
    expect(links.nth(1)).to_have_attribute('href',antigo)
    expect(links.nth(0)).to_contain_text('Acerto')
    expect(links.nth(1)).to_contain_text('Erro')
    links.nth(1).press('Enter');pg.wait_for_url('**/'+antigo)
    ler(pg,1,'Vamos rever?',esperado,True)
    assert progresso(pg)==antes and preferencia(pg)==plano
    sem_escritas(writes,n)
    pg.go_back()
    pg.wait_for_url('**/#progresso')
    expect(pg.locator('main a[href="'+antigo+'"]')).to_be_focused()
    pg.locator('main a[href="'+novo+'"]').press('Enter')
    pg.wait_for_url('**/'+novo)
    ler(pg,0,'Acertou!',esperado)
    pg.reload()
    ler(pg,0,'Acertou!',esperado)
    assert progresso(pg)==antes and preferencia(pg)==plano
    sem_escritas(writes,n)
    pg.get_by_role('link',name='Voltar ao histórico',exact=True).press('Enter')
    pg.wait_for_url('**/#progresso')
    expect(pg.locator('main a[href="'+novo+'"]')).to_be_focused()
    pg.locator('main a[href="'+antigo+'"]').press('Enter')
    pg.wait_for_url('**/'+antigo);ler(pg,1,'Vamos rever?',esperado,True)
    pg.get_by_role('link',name='Retomar rascunho do exemplo',exact=True).press('Enter')
    pg.wait_for_url('**/#questao/'+Q)
    expect(pg.locator('input[name="choice"][value="2"]')).to_be_checked()
    expect(pg.get_by_role('button',name='Conferir',exact=True)).to_be_enabled()
    assert not pg.locator('.feedback').count()
    assert progresso(pg)==antes
    sem_escritas(writes,n)
    # Reset legítimo do progresso sintético: até uma nova resposta do mesmo
    # exemplo e horário não pode ressuscitar o link da ocorrência anterior.
    progresso_tela(pg)
    pg.get_by_role('button',name='Apagar progresso da demonstração',exact=True).press('Enter')
    pg.get_by_role('dialog').get_by_role('button',name='Apagar progresso',exact=True).press('Enter')
    expect(pg.get_by_role('dialog')).not_to_be_visible()
    assert demo(pg)['answers']==[] and preferencia(pg)==plano
    base=pg.url.split('#')[0]
    n=len(writes);antes=progresso(pg)
    pg.goto(base+antigo)
    expect(pg.locator('main h1')).to_have_text('Tentativa indisponível')
    assert not pg.locator('#answer,.feedback').count()
    assert progresso(pg)==antes
    sem_escritas(writes,n)
    pg.goto(base+'#questao/'+Q)
    expect(pg.locator('#answer')).to_be_visible()
    pg.evaluate("(t)=>{window.__qaOldNow=Date.now;Date.now=()=>t}",AGORA)
    responder(pg,1,'Vamos rever?')
    pg.evaluate("Date.now=window.__qaOldNow")
    c=demo(pg)['answers'][0]
    assert c['id']==a['id'] and c['time']==a['time'] and c['choice']==a['choice']
    assert c['historicoId'] not in (a['historicoId'],b['historicoId'])
    antes=progresso(pg);n=len(writes)
    pg.goto(base+antigo)
    expect(pg.locator('main h1')).to_have_text('Tentativa indisponível')
    pg.goto(base+'#historico/'+c['historicoId'])
    ler(pg,1,'Vamos rever?',esperado)
    expect(pg.get_by_role('link',name='Refazer exemplo',exact=True)).to_be_visible()
    assert progresso(pg)==antes and preferencia(pg)==plano
    sem_escritas(writes,n)


def legados(pg,writes):
    # Snapshot fictício válido para o estado legado, mas sem pin/ID histórico,
    # pin antigo ou duas ocorrências com ID duplicado. Nunca migrar na leitura.
    ids=pg.evaluate("""async ([k,id])=>{
      const {fresh,REVISAO_DEMO}=await import('/state.js');
      const s=fresh(),velho=crypto.randomUUID(),dup=crypto.randomUUID(),semDica=crypto.randomUUID();
      s.answers=[
        {id,choice:1,hint:false,time:100},
        {id,choice:0,hint:false,time:101,historicoId:velho,demoRevisao:'outra-revisao'},
        {id,choice:1,hint:false,time:102,historicoId:dup,demoRevisao:REVISAO_DEMO},
        {id,choice:0,hint:false,time:103,historicoId:dup,demoRevisao:REVISAO_DEMO},
        {id,choice:0,time:104,historicoId:semDica,demoRevisao:REVISAO_DEMO}
      ];
      sessionStorage.setItem(k,JSON.stringify(s));
      return [velho,dup,semDica];
    }""",[PROGRESSO,Q])
    pg.reload()
    expect(pg.locator('main .hero')).to_be_visible()
    antes=progresso(pg);n=len(writes)
    pg.locator('main .hero').get_by_role('link',name='Continuar estudando',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    progresso_tela(pg)
    links=pg.locator('main a[href^="#historico/"]')
    assert links.count()==1
    expect(links).to_have_attribute('href','#historico/'+ids[2])
    expect(pg.get_by_text('Correção histórica indisponível',exact=True)).to_have_count(4)
    links.press('Enter');pg.wait_for_url('**/#historico/'+ids[2])
    expect(pg.locator('.feedback h3')).to_have_text('Acertou!')
    expect(pg.get_by_text('Registro de dica indisponível.',exact=True)).to_be_visible()
    assert pg.get_by_text('Dica registrada nesta tentativa.',exact=True).count()==0
    assert pg.get_by_text('Nenhuma dica registrada.',exact=True).count()==0
    base=pg.url.split('#')[0]
    for locator in ids[:2]+[ids[0]+'/outro','invalido']:
        pg.goto(base+'#historico/'+locator)
        expect(pg.locator('main h1')).to_have_text('Tentativa indisponível')
        assert not pg.locator('.feedback,#answer').count()
    assert progresso(pg)==antes
    sem_escritas(writes,n)
    sem_estouro(pg)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        origem='http://127.0.0.1:'+str(srv.server_port)+'/'
        try:
            for largura in (320,390,768,1280):
                for ensaio in (duas_respostas,legados):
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
                        pg.goto(origem)
                        ensaio(pg,writes)
                        assert not erros,erros
                        assert all(u.startswith(origem) and '/v1/' not in u and m=='GET' for u,m in reqs),reqs
                        print('Histórico',ensaio.__name__,largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',ensaio.__name__,largura,pg.url.split('#')[-1],erros,flush=True)
                        raise
                    finally:ctx.close()
        finally:browser.close();srv.shutdown()
