"""Green real + Jornada P0 V2: escolha de amostras fixas, sem upload de usuário."""
import json
import os
import select
import subprocess
import threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
from browser_acervo_publico import Arquivos,sem_estouro
from browser_plano_semanal import MONITOR,PROGRESSO,progresso,preferencia,sem_escritas,nav,preencher,salvar,conferir_salvo

ROOT=Path(__file__).resolve().parents[1]
CARD='[data-fixture-redacao-jornada]'
STATUS=CARD+' [data-fixture-redacao-transacao-status]'
LEITURA='[data-fixture-redacao] [data-fixture-redacao-status]'
TRANS='/qa/redacao/transacao'
LAUNCH="""
import {createInterface} from 'node:readline';
import {iniciarRedacaoGreenJornadaFixture} from './tests/redacao-green-jornada-fixture.mjs';
const lab=await iniciarRedacaoGreenJornadaFixture();
let primeiro=null;
try{
 console.log(JSON.stringify({url:lab.url,pinos:lab.pinos}));
 for await(const l of createInterface({input:process.stdin})){
  if(l==='prova'){
   const r=lab.estadoTransacaoFixture(),d=r.dados??{};
   if(d.recibo&&!primeiro)primeiro=d.recibo;
   console.log(JSON.stringify({estado:d.estado??null,recibo:!!d.recibo,mesmo:!!d.recibo&&d.recibo===primeiro,retirada:!!d.comprovante}));
  }else if(l==='B')console.log(JSON.stringify(await lab.trocarPerfil('alunoB')));
  else console.log('ERRO');
 }
}finally{await lab.fechar()}
"""
OBS="""
window.__qaRotaRetida=false;window.__qaParsed=[];
const j=Response.prototype.json;
Response.prototype.json=function(...a){
 const u=this.url;return j.apply(this,a).then(v=>{setTimeout(()=>window.__qaParsed.push(u),0);return v});
};
"""


def cmd(proc,acao):
    proc.stdin.write(acao+'\n');proc.stdin.flush()
    if not select.select([proc.stdout],[],[],15)[0]:raise RuntimeError('Bancada sem resposta')
    return json.loads(proc.stdout.readline())


def ir(pg,nome,rota,titulo):
    nav(pg,nome).press('Enter')
    pg.wait_for_url('**/#'+rota);expect(pg.locator('main h1')).to_have_text(titulo)
    expect(nav(pg,nome)).to_have_attribute('aria-current','page')


def status(pg,t):
    expect(pg.locator(STATUS)).to_have_text(t)


def ler_status(pg,t):
    expect(pg.locator(LEITURA)).to_have_text(t)


def posts(reqs):
    return [p for u,m,p in reqs if u.endswith(TRANS) and m=='POST']


def prepara_reter(pg,controle,chave):
    pg.evaluate("window.__qaRotaRetida=false")
    controle['segurar']=chave


def capturar(pg,controle,codigo):
    # Esperar handler capturar a rota, buscar resposta real fora do callback
    # e dispor APIResponse antes de qualquer mudança/teardown.
    pg.wait_for_function("window.__qaRotaRetida===true")
    r=controle['retido'];assert r is not None
    resp=r.fetch(timeout=10000)
    try:
        assert resp.status==codigo
        b=resp.body()
    finally:resp.dispose()
    return r,b


def perda(pg,proc,controle,botao,acao,prova):
    prepara_reter(pg,controle,'POST:'+acao)
    with pg.expect_request(lambda r:r.url.endswith(TRANS) and r.method=='POST'):
        botao.press('Enter')
    expect(pg.locator(STATUS)).to_have_text('Verificando ação de teste…')
    assert pg.locator('[data-fixture-redacao]').count()==0
    r,b=capturar(pg,controle,204);assert b==b''
    assert cmd(proc,'prova')==prova
    r.fulfill(status=503,content_type='application/json',body='{"erro":"resposta_perdida_fixture"}')
    controle['retido']=None
    status(pg,'Não foi possível confirmar a ação nesta página. Confira a situação de teste.')
    pg.locator(CARD).get_by_role('button',name='Conferir situação de teste',exact=True).press('Enter')


def default(pg,writes,reqs):
    expect(pg.locator('main .hero')).to_be_visible()
    pg.locator('main a[href="#redacao"]').press('Enter');pg.wait_for_url('**/#redacao')
    expect(pg.locator('#essay')).to_be_visible()
    assert pg.locator(CARD).count()==0 and pg.locator('[data-fixture-redacao]').count()==0
    n=len(writes)
    pg.locator('#essay').fill('Prática local sintética.')
    expect(pg.locator('#essay')).to_have_value('Prática local sintética.')
    assert len(writes)>n
    assert not [1 for u,_,_ in reqs if '/qa/' in u]
    sem_estouro(pg)


def percurso(pg,proc,writes,reqs,controle,base):
    expect(pg.locator('main .hero')).to_be_visible()
    pg.locator('main .hero').get_by_role('link',name='Planejar minha semana',exact=True).press('Enter')
    pg.wait_for_url('**/#planejar');expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    preencher(pg,'ENEM',[25]*7);salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
    plano=preferencia(pg)
    ir(pg,'Painel','painel','Bora estudar?')
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
    pg.locator('label.option').nth(1).click()
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    ir(pg,'Redação','redacao','Redação')
    card=pg.locator(CARD)
    status(pg,'Nenhum documento de teste selecionado.')
    ler_status(pg,'Nenhum envio registrado nesta bancada.')
    expect(card).to_contain_text('Somente bancada sintética')
    assert card.locator('input,textarea,select').count()==0
    pg.locator('#essay').fill('Rascunho local de teste, não destinado à revisão.')
    pg.locator('input[data-check="0"]').check()
    bruto=progresso(pg);n=len(writes)
    card.get_by_role('button',name='Escolher PDF sintético',exact=True).press('Enter')
    status(pg,'PDF sintético selecionado. Ainda não enviado.')
    ler_status(pg,'Nenhum envio registrado nesta bancada.')
    assert cmd(proc,'prova')['estado']=='selecionada'
    assert len(posts(reqs))==1
    ir(pg,'Painel','painel','Bora estudar?')
    ir(pg,'Redação','redacao','Redação')
    status(pg,'PDF sintético selecionado. Ainda não enviado.')
    assert len(posts(reqs))==1
    sem_escritas(writes,n)
    prova_envio={'estado':'envio_confirmado','recibo':True,'mesmo':True,'retirada':False}
    perda(pg,proc,controle,card.get_by_role('button',name='Confirmar envio de teste',exact=True),'enviar',prova_envio)
    status(pg,'Documento de teste recebido. Recibo de teste confirmado.')
    ler_status(pg,'Envio de teste aguardando revisão manual.')
    assert cmd(proc,'prova')==prova_envio
    assert [p['acao'] for p in posts(reqs)]==['selecionar_pdf','enviar']

    # Uma retirada só por gesto confirmado; cancelar não toca autoridade.
    card.get_by_role('button',name='Retirar documento de teste',exact=True).press('Enter')
    expect(card.get_by_role('button',name='Cancelar retirada',exact=True)).to_be_focused()
    card.get_by_role('button',name='Cancelar retirada',exact=True).press('Enter')
    status(pg,'Documento de teste recebido. Recibo de teste confirmado.')
    assert cmd(proc,'prova')==prova_envio and len(posts(reqs))==2
    card.get_by_role('button',name='Retirar documento de teste',exact=True).press('Enter')
    perda(pg,proc,controle,card.get_by_role('button',name='Confirmar retirada de teste',exact=True),'retirar',
        {'estado':'removida_no_registro_ativo','recibo':False,'mesmo':False,'retirada':True})
    status(pg,'Documento de teste removido do registro ativo. Comprovante de teste confirmado.')
    ler_status(pg,'Nenhum envio registrado nesta bancada.')
    assert [p['acao'] for p in posts(reqs)]==['selecionar_pdf','enviar','retirar']
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)

    # Uma resposta GET já obtida de A chega depois da troca para B.
    prepara_reter(pg,controle,'GET:transacao')
    with pg.expect_request(lambda r:r.url.endswith(TRANS) and r.method=='GET'):
        card.get_by_role('button',name='Conferir situação de teste',exact=True).press('Enter')
    r,b=capturar(pg,controle,200);antigo=json.loads(b)
    assert antigo['estado']=='removida_no_registro_ativo' and antigo['retiradaConfirmada']
    assert cmd(proc,'B')=={'estado':'admitida'}
    pg.evaluate("window.dispatchEvent(new Event('prepara-fixture-redacao-contexto-mudou'))")
    status(pg,'Nenhum documento de teste selecionado.')
    ler_status(pg,'Nenhum envio registrado nesta bancada.')
    antes=pg.evaluate("u=>window.__qaParsed.filter(x=>x===u).length",base+TRANS)
    r.fulfill(status=200,content_type='application/json',body=b);controle['retido']=None
    pg.wait_for_function("a=>window.__qaParsed.filter(x=>x===a[0]).length>a[1]",arg=[base+TRANS,antes])
    status(pg,'Nenhum documento de teste selecionado.')
    # Controle de revisão antiga na borda, sem simular credencial:
    # o browser não consegue usar um botão/estado velho após a troca.
    code=pg.evaluate("""async a=>{const r=await fetch('/qa/redacao/transacao',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)});await r.text();return r.status}""",
        {'ciclo':antigo['ciclo'],'acao':'selecionar_pdf'})
    assert code==409
    assert cmd(proc,'prova')=={'estado':'sem_selecao','recibo':False,'mesmo':False,'retirada':False}
    status(pg,'Nenhum documento de teste selecionado.')
    assert all(set(p)=={'ciclo','acao'} for p in posts(reqs))
    assert [p['acao'] for p in posts(reqs)]==['selecionar_pdf','enviar','retirar','selecionar_pdf']
    expect(pg.locator('#essay')).to_have_value('Rascunho local de teste, não destinado à revisão.')
    expect(pg.locator('input[data-check="0"]')).to_be_checked()
    ir(pg,'Painel','painel','Bora estudar?')
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico')
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    assert pg.locator('.feedback').count()==0 and pg.locator(CARD).count()==0
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)


def executar(browser,base,largura,fixture=False,proc=None):
    writes,reqs,erros,externos=[],[],[],[]
    controle={'segurar':None,'retido':None,'fechando':False}
    ctx=browser.new_context(viewport=dict(width=largura,height=844),is_mobile=largura<=390,
        has_touch=largura<=390,reduced_motion='reduce')
    ctx.add_init_script(MONITOR+OBS)
    def route(r):
        if controle['fechando']:r.abort();return
        if not r.request.url.startswith(base+'/'):externos.append(r.request.url);r.abort();return
        chave=None
        if r.request.url.endswith(TRANS):
            if r.request.method=='GET':chave='GET:transacao'
            elif r.request.method=='POST':chave='POST:'+r.request.post_data_json['acao']
        if chave and controle['segurar']==chave:
            controle['segurar']=None;controle['retido']=r;pg.evaluate("window.__qaRotaRetida=true");return
        r.continue_()
    ctx.route('**/*',route)
    pg=ctx.new_page();pg.set_default_timeout(10000)
    pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
    pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.on('request',lambda r:reqs.append((r.url,r.method,r.post_data_json if r.method=='POST' else None)))
    try:
        pg.goto(base+'/')
        if fixture:percurso(pg,proc,writes,reqs,controle,base)
        else:default(pg,writes,reqs)
        assert not erros,erros
        assert not externos,externos
        assert all(u.startswith(base+'/') and (m=='GET' or (fixture and u.endswith(TRANS) and m=='POST')) for u,m,p in reqs),reqs
        print('Redação green jornada',('fixture' if fixture else 'default'),largura,'ok',flush=True)
    except Exception:
        print('Falhou',largura,fixture,pg.url.split('#')[-1],erros,flush=True);raise
    finally:
        controle['fechando']=True
        try:
            if controle['retido'] is not None:controle['retido'].abort()
        finally:
            try:ctx.unroute_all(behavior='wait')
            finally:ctx.close()


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        base='http://127.0.0.1:'+str(srv.server_port)
        try:
            for largura in (320,390,768,1280):
                executar(browser,base,largura)
                proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH],cwd=ROOT,
                    stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
                try:
                    if not select.select([proc.stdout],[],[],20)[0]:raise RuntimeError('Bancada não iniciou')
                    f=json.loads(proc.stdout.readline());assert f['pinos']==27 and f['url'].startswith('http://127.0.0.1:')
                    executar(browser,f['url'],largura,True,proc)
                finally:
                    if proc.stdin:proc.stdin.close()
                    try:proc.wait(timeout=10)
                    except subprocess.TimeoutExpired:proc.terminate();proc.wait(timeout=5)
        finally:browser.close();srv.shutdown()
