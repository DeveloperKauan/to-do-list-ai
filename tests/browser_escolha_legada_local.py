"""Escolha inválida em rascunho legado sintético: leitura e submit sem resposta são no-op."""
import os
import threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from browser_acervo_publico import Arquivos, sem_estouro
from browser_plano_semanal import MONITOR, PROGRESSO, progresso, preferencia, sem_escritas, nav

Q='porcentagem-1'
BLOCO='[data-praticas-em-andamento]'


def demo(pg):
    return pg.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')",PROGRESSO)


def escolher(pg,idx):
    pg.locator('label.option').nth(idx).click()
    expect(pg.locator('input[name="choice"][value="'+str(idx)+'"]')).to_be_checked()


def bloqueado(pg):
    assert pg.locator('input[name="choice"]:checked').count()==0
    expect(pg.get_by_role('button',name='Conferir',exact=True)).to_be_disabled()
    assert pg.locator('.feedback').count()==0


def solicitar(pg):
    # Confirma que o submit chegou ao listener, não só ao botão disabled.
    assert pg.locator('#answer').evaluate("""f=>{
      let evento;f.addEventListener('submit',e=>{evento=e},{once:true});
      f.requestSubmit();return !!evento&&evento.defaultPrevented;
    }""")


def submissao_sem_escolha(pg,writes,antes,n):
    bloqueado(pg)
    solicitar(pg)
    bloqueado(pg)
    assert progresso(pg)==antes
    sem_escritas(writes,n)
    # Evento de seleção sintético inválido também não vira zero ou tentativa.
    pg.locator('input[name="choice"]').first.evaluate("""r=>{
      const v=r.value;r.value='99';
      r.dispatchEvent(new Event('change',{bubbles:true}));r.value=v;
    }""")
    bloqueado(pg)
    assert progresso(pg)==antes
    sem_escritas(writes,n)
    # Radio do formulário atual, mas desmarcado, e radio avulso em ambos estados.
    pg.locator('#answer input[name="choice"][value="1"]').evaluate("""r=>{
      r.checked=false;r.dispatchEvent(new Event('change',{bubbles:true}));
    }""")
    pg.evaluate("""()=>{
      const r=document.createElement('input');r.type='radio';r.name='choice';r.value='1';
      document.body.append(r);
      try { for(const marcado of [false,true]) {
        r.checked=marcado;r.dispatchEvent(new Event('change',{bubbles:true}));
      }} finally {r.remove();}
    }""")
    bloqueado(pg);solicitar(pg);bloqueado(pg)
    assert progresso(pg)==antes
    sem_escritas(writes,n)


def historico(pg,locator,retomar):
    nav(pg,'Progresso').press('Enter')
    pg.wait_for_url('**/#progresso');expect(pg.locator('main h1')).to_have_text('Seu progresso')
    pg.locator('main a[href="#historico/'+locator+'"]').press('Enter')
    pg.wait_for_url('**/#historico/'+locator)
    expect(pg.locator('.feedback h3')).to_have_text('Vamos rever?')
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    nome='Retomar rascunho do exemplo' if retomar else 'Refazer exemplo'
    outro='Refazer exemplo' if retomar else 'Retomar rascunho do exemplo'
    expect(pg.get_by_role('link',name=nome,exact=True)).to_have_attribute('href','#questao/'+Q)
    assert pg.get_by_role('link',name=outro,exact=True).count()==0
    pg.get_by_role('link',name=nome,exact=True).press('Enter')
    pg.wait_for_url('**/#questao/'+Q);expect(pg.locator('#answer')).to_be_visible()


def pratica(pg,writes):
    pg.locator('main .hero').get_by_role('link',name='Treinar por assunto',exact=True).press('Enter')
    pg.wait_for_url('**/#exemplos');expect(pg.locator('main h1')).to_have_text('Questões de exemplo')
    pg.locator('main .exercise a[href="#questao/'+Q+'"]').press('Enter')
    pg.wait_for_url('**/#questao/'+Q);expect(pg.locator('#answer')).to_be_visible()
    escolher(pg,1)
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
    expect(pg.locator('.feedback h3')).to_have_text('Vamos rever?')
    d=demo(pg);assert len(d['answers'])==1 and d['answers'][0]['choice']==1
    locator=d['answers'][0]['historicoId']
    # Seed legado comprovado, sem mexer na resposta histórica.
    pg.evaluate("""([k,id])=>{
      const s=JSON.parse(sessionStorage.getItem(k));s.drafts['practice:'+id]={choice:99,hint:true,showHint:false};
      sessionStorage.setItem(k,JSON.stringify(s));
    }""",[PROGRESSO,Q])
    pg.reload();expect(pg.locator('#answer')).to_be_visible()
    bruto=progresso(pg);n=len(writes)
    submissao_sem_escolha(pg,writes,bruto,n)
    historico(pg,locator,False);bloqueado(pg)
    assert progresso(pg)==bruto and len(demo(pg)['answers'])==1
    sem_escritas(writes,n)
    # Um gesto válido corrige a escolha, sem nova tentativa ou perda da ajuda registrada.
    escolher(pg,0)
    expect(pg.get_by_role('button',name='Conferir',exact=True)).to_be_enabled()
    d=demo(pg);assert len(d['answers'])==1 and d['drafts']['practice:'+Q]=={'choice':0,'hint':True,'showHint':False}
    assert writes[n:]==['tentativa:outro','gravou:outro'],writes[n:]
    bruto=progresso(pg);n=len(writes)
    historico(pg,locator,True)
    expect(pg.locator('input[name="choice"][value="0"]')).to_be_checked()
    assert progresso(pg)==bruto
    sem_escritas(writes,n)
    # DOM divergente sem change não substitui a escolha legítima outorgada.
    pg.locator('#answer input[value="1"]').evaluate('r=>{r.checked=true}')
    solicitar(pg)
    assert pg.locator('.feedback').count()==0 and progresso(pg)==bruto
    sem_escritas(writes,n)
    # Agora a escolha marcada coincide com o rascunho realmente salvo.
    pg.locator('#answer input[value="0"]').evaluate('r=>{r.checked=true}')
    solicitar(pg)
    expect(pg.locator('.feedback h3')).to_have_text('Acertou!')
    d=demo(pg)
    assert [a['choice'] for a in d['answers']]==[1,0] and d['answers'][1]['hint'] is True
    assert d['run']==[] and d['pending'] is None and 'practice:'+Q not in d['drafts']
    assert writes[n:]==['tentativa:outro','gravou:outro'],writes[n:]
    bruto=progresso(pg);n=len(writes)
    nav(pg,'Painel').press('Enter');pg.wait_for_url('**/#painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    assert pg.locator(BLOCO).count()==0 and progresso(pg)==bruto and preferencia(pg) is None
    sem_escritas(writes,n)
    sem_estouro(pg)


def rodada(pg,writes):
    # Foto de rodada sintética com outro tipo inválido: string não vira número.
    id=pg.evaluate("""async k=>{
      const {fresh,diagnostic}=await import('/state.js'),s=fresh(),id=diagnostic[0].id;
      s.drafts['exam:'+id]={choice:'1',hint:true,showHint:false};
      sessionStorage.setItem(k,JSON.stringify(s));return id;
    }""",PROGRESSO)
    base=pg.url.split('#')[0]
    pg.goto(base+'#diagnostico');pg.reload()
    expect(pg.locator('#answer')).to_be_visible()
    bruto=progresso(pg);n=len(writes)
    submissao_sem_escolha(pg,writes,bruto,n)
    escolher(pg,1)
    d=demo(pg);assert d['answers']==d['run']==[] and d['pending'] is None
    assert d['drafts']['exam:'+id]['choice']==1
    assert writes[n:]==['tentativa:outro','gravou:outro'],writes[n:]
    n=len(writes)
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
    expect(pg.locator('.feedback')).to_be_visible()
    d=demo(pg);assert len(d['answers'])==len(d['run'])==1 and d['pending'] is not None
    assert d['answers'][0]['id']==id and d['run'][0]['choice']==d['answers'][0]['choice']==d['pending']['choice']==1
    assert d['answers'][0]['hint'] is True and 'exam:'+id not in d['drafts']
    assert writes[n:]==['tentativa:outro','gravou:outro'],writes[n:]
    bruto=progresso(pg);n=len(writes)
    pg.reload();expect(pg.locator('.feedback')).to_be_visible()
    assert progresso(pg)==bruto
    sem_escritas(writes,n)
    sem_estouro(pg)


def formatos_legados(pg,writes):
    F,S='funcao-1','chance-1'
    pg.evaluate("""async ([k,p,f,s])=>{
      const {fresh}=await import('/state.js'),st=fresh();
      st.drafts['practice:'+p]='legacy';
      st.drafts['practice:'+f]=[1,true];
      st.drafts['practice:'+s]={choice:2,hint:true,showHint:false};
      sessionStorage.setItem(k,JSON.stringify(st));
    }""",[PROGRESSO,Q,F,S])
    pg.reload();expect(pg.locator('main .hero')).to_be_visible()
    assert pg.locator(BLOCO+' a').evaluate_all("as=>as.map(a=>a.getAttribute('href'))")==['#questao/'+S]
    bruto=progresso(pg);n=len(writes)
    base=pg.url.split('#')[0]
    pg.goto(base+'#questao/'+Q)
    expect(pg.locator('#answer')).to_be_visible();bloqueado(pg)
    expect(pg.locator('#hint')).to_be_hidden()
    assert progresso(pg)==bruto
    sem_escritas(writes,n)
    # Um reload não corrige, nem o requestSubmit sem escolha.
    pg.reload();expect(pg.locator('#answer')).to_be_visible()
    submissao_sem_escolha(pg,writes,bruto,n)
    escolher(pg,0)
    d=demo(pg)
    assert d['answers']==d['run']==[] and d['pending'] is None
    assert d['drafts']=={'practice:'+Q:{'choice':0},'practice:'+F:[1,True],
                          'practice:'+S:{'choice':2,'hint':True,'showHint':False}}
    assert writes[n:]==['tentativa:outro','gravou:outro'],writes[n:]
    bruto=progresso(pg);n=len(writes)
    pg.goto(base+'#questao/'+F);expect(pg.locator('#answer')).to_be_visible()
    bloqueado(pg);expect(pg.locator('#hint')).to_be_hidden()
    pg.reload();expect(pg.locator('#answer')).to_be_visible()
    submissao_sem_escolha(pg,writes,bruto,n)
    escolher(pg,1)
    d=demo(pg)
    assert d['answers']==d['run']==[] and d['pending'] is None
    assert d['drafts']=={'practice:'+Q:{'choice':0},'practice:'+F:{'choice':1},
                          'practice:'+S:{'choice':2,'hint':True,'showHint':False}}
    assert writes[n:]==['tentativa:outro','gravou:outro'],writes[n:]
    n=len(writes)
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
    expect(pg.locator('.feedback')).to_be_visible()
    d=demo(pg);assert len(d['answers'])==1 and d['answers'][0]['id']==F
    assert d['answers'][0]['choice']==1 and d['answers'][0]['hint'] is False
    assert d['drafts']=={'practice:'+Q:{'choice':0},'practice:'+S:{'choice':2,'hint':True,'showHint':False}}
    assert writes[n:]==['tentativa:outro','gravou:outro'],writes[n:]
    bruto=progresso(pg);n=len(writes)
    nav(pg,'Painel').press('Enter');pg.wait_for_url('**/#painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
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
                for ensaio in (pratica,rodada,formatos_legados):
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
                        print('Escolha legada',ensaio.__name__,largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',ensaio.__name__,largura,pg.url.split('#')[-1],erros,flush=True)
                        raise
                    finally:ctx.close()
        finally:browser.close();srv.shutdown()
