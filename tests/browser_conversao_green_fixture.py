"""Entry point green real em loopback. Checkout é somente fixture XTS, não cadastro/pagamento."""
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
CARD='[data-fixture-checkout]'
STATUS=CARD+' [data-situacao-checkout]'
DESCRICAO_CHECKOUT="1.234 unidades menores XTS · moeda de teste, sem dinheiro real. Você pode continuar a demonstração sem conta. Esta opção apenas ensaia uma intenção de checkout com identidade preparada pela bancada; não cria cadastro, não coleta dados e não cobra."
LAUNCH="""
import {createInterface} from 'node:readline';
import {iniciarConversaoGreenFixture} from './tests/conversao-green-fixture.mjs';
const lab=await iniciarConversaoGreenFixture();
try{
 console.log(JSON.stringify({url:lab.url,pinos:lab.pinos}));
 for await(const l of createInterface({input:process.stdin})){
  try{
   if(l==='resumo'){console.log(JSON.stringify(lab.resumo()));continue}
   if(!['pago_fixture','estorno_fixture'].includes(l))throw Error('teste');
   lab.eventoSintetico(l);console.log('OK '+l);
  }catch{console.log('ERRO');}
 }
}finally{await lab.fechar()}
"""


def cmd(proc,acao):
    proc.stdin.write(acao+'\n');proc.stdin.flush()
    if not select.select([proc.stdout],[],[],15)[0]:raise RuntimeError('Autoridade sintética sem resposta')
    linha=proc.stdout.readline().strip()
    if acao=='resumo':return json.loads(linha)
    assert linha=='OK '+acao


def estado(pg):
    return pg.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')",PROGRESSO)


def painel(pg):
    pg.wait_for_url('**/#painel')
    expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    expect(nav(pg,'Painel')).to_have_attribute('aria-current','page')


def planejar(pg):
    nav(pg,'Planejar').press('Enter')
    pg.wait_for_url('**/#planejar')
    expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    expect(nav(pg,'Planejar')).to_have_attribute('aria-current','page')


def apis(reqs):
    return [(u,m) for u,m in reqs if '/qa/checkout/' in u]


def etapa_inicial(pg,fixture):
    expect(pg.locator('main .hero')).to_be_visible()
    assert pg.locator(CARD).count()==0
    # Primeiro contato: experiência sem conta, não exigência de checkout.
    pg.locator('main .hero').get_by_role('link',name='Experimentar agora',exact=True).press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
    assert pg.locator(CARD).count()==0
    pg.locator('label.option').nth(1).click()
    pg.get_by_role('button',name='Conferir',exact=True).press('Enter')
    expect(pg.locator('.feedback')).to_be_visible()
    s=estado(pg);assert len(s['answers'])==len(s['run'])==1 and s['pending'] is not None
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter');painel(pg)
    planejar(pg)
    preencher(pg,'ENEM',[25]*7);salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
    assert pg.locator(CARD).count()==(1 if fixture else 0)
    return s


def retomar(pg,s,bruto,plano,writes,n):
    painel(pg)
    expect(pg.locator('main .focus')).to_contain_text('Sua correção está aberta')
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('.feedback')).to_be_visible()
    assert estado(pg)==s and progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)


def default(pg,writes,reqs):
    s=etapa_inicial(pg,False);bruto=progresso(pg);plano=preferencia(pg);n=len(writes)
    pg.get_by_role('link',name='Voltar ao painel',exact=True).press('Enter')
    retomar(pg,s,bruto,plano,writes,n)
    assert not apis(reqs) and not pg.locator(CARD).count()
    sem_estouro(pg)


def percurso(pg,proc,writes,reqs,controle,base):
    s=etapa_inicial(pg,True);bruto=progresso(pg);plano=preferencia(pg);n=len(writes)
    card=pg.locator(CARD)
    expect(card).to_contain_text('Somente bancada sintética')
    expect(card).to_contain_text('não cria cadastro, não coleta dados e não cobra')
    assert card.locator('input,textarea,select').count()==0
    assert not apis(reqs) and cmd(proc,'resumo')['intencoes']==0
    # O caminho sem conta funciona antes de qualquer intenção.
    card.get_by_role('link',name='Continuar sem conta',exact=True).press('Enter');painel(pg)
    planejar(pg)
    assert not apis(reqs) and progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    card.get_by_role('button',name='Conhecer o fluxo simulado',exact=True).press('Enter')
    expect(pg.locator(STATUS)).to_have_text('Nenhuma intenção de teste iniciada.')
    expect(pg.locator(STATUS)).to_be_focused()
    expect(card).to_contain_text('1.234 unidades menores XTS')
    assert len(apis(reqs))==1 and apis(reqs)[0][1]=='GET'
    assert cmd(proc,'resumo')['intencoes']==0
    pg.keyboard.press('Tab')
    confirmar=card.get_by_role('button',name='Confirmar intenção de teste',exact=True)
    expect(confirmar).to_be_focused()
    expect(confirmar).to_have_accessible_description(DESCRICAO_CHECKOUT)

    # Perda da resposta DEPOIS do commit real no checkout fixture.
    # Capture a rota, espere o marcador e obtenha resposta fora do callback.
    controle['segurar']=True
    with pg.expect_request(lambda r:r.url.endswith('/qa/checkout/iniciar') and r.method=='POST'):
        confirmar.press('Enter')
    pg.wait_for_function("window.__qaPostRetido===true")
    rota=controle['retido'];assert rota is not None
    resp=rota.fetch(timeout=10000)
    try:assert resp.status==204 and resp.body()==b''
    finally:resp.dispose()
    assert cmd(proc,'resumo')['intencoes']==1
    rota.fulfill(status=503,content_type='application/json',body='{"erro":"resposta_perdida_fixture"}')
    controle['retido']=None
    expect(pg.locator(STATUS)).to_have_text('Intenção de teste registrada. Aguardando confirmação da bancada.')
    assert confirmar.count()==0
    assert len([1 for _,m in apis(reqs) if m=='POST'])==1
    consultar=card.get_by_role('button',name='Consultar situação de teste',exact=True)
    consultar.press('Enter')
    expect(pg.locator(STATUS)).to_have_text('Intenção de teste registrada. Aguardando confirmação da bancada.')
    assert cmd(proc,'resumo')['intencoes']==1
    # Somente evento sintético interno pode mudar a situação. A UI não
    # assume sucesso por retorno 2xx, estado visual ou URL.
    cmd(proc,'pago_fixture')
    expect(pg.locator(STATUS)).to_have_text('Intenção de teste registrada. Aguardando confirmação da bancada.')
    consultar.press('Enter')
    expect(pg.locator(STATUS)).to_have_text('A bancada confirmou a intenção de teste. Nenhuma conta ou cobrança real foi criada.')
    assert cmd(proc,'resumo')['eventosUnicos']==1
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)
    for privado in ('fixture-intencao-','fixture-titular-','fixture-transacao-','assinatura'):
        assert privado not in card.inner_text()

    # O aluno permanece visitante e retoma a atividade anterior.
    card.get_by_role('link',name='Continuar sem conta',exact=True).press('Enter')
    retomar(pg,s,bruto,plano,writes,n)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter');painel(pg)
    a=len(apis(reqs));planejar(pg)
    assert len(apis(reqs))==a
    pg.reload();expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    expect(card.get_by_role('button',name='Conhecer o fluxo simulado')).to_be_visible()
    assert len(apis(reqs))==a
    card.get_by_role('button',name='Conhecer o fluxo simulado').press('Enter')
    expect(pg.locator(STATUS)).to_have_text('A bancada confirmou a intenção de teste. Nenhuma conta ou cobrança real foi criada.')
    cmd(proc,'estorno_fixture')
    card.get_by_role('button',name='Consultar situação de teste').press('Enter')
    expect(pg.locator(STATUS)).to_have_text('A confirmação de teste foi revogada. Seu estudo local continua disponível.')
    expect(card.get_by_role('button',name='Iniciar outra intenção de teste',exact=True)).to_have_accessible_description(DESCRICAO_CHECKOUT)
    resumo=cmd(proc,'resumo')
    assert resumo['intencoes']==1 and resumo['eventosUnicos']==2 and resumo['revogadasFixture']==1
    assert resumo['contasReais']==resumo['cobrancasReais']==resumo['acessosPagosReais']==0
    assert len([1 for _,m in apis(reqs) if m=='POST'])==1
    card.get_by_role('button',name='Fechar simulação').press('Enter')
    expect(card.get_by_role('button',name='Conhecer o fluxo simulado')).to_be_focused()
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)


def executar(browser,base,largura,fixture=False,proc=None):
    writes,reqs,erros,externos=[],[],[],[]
    controle={'segurar':False,'retido':None,'fechando':False}
    ctx=browser.new_context(viewport=dict(width=largura,height=844),is_mobile=largura<=390,
        has_touch=largura<=390,reduced_motion='reduce')
    ctx.add_init_script(MONITOR+"\nwindow.__qaPostRetido=false;")
    def route(r):
        if controle['fechando']:r.abort();return
        if not r.request.url.startswith(base+'/'):externos.append(r.request.url);r.abort();return
        if controle['segurar'] and r.request.url.endswith('/qa/checkout/iniciar') and r.request.method=='POST':
            controle['segurar']=False;controle['retido']=r;pg.evaluate("window.__qaPostRetido=true");return
        r.continue_()
    ctx.route('**/*',route)
    pg=ctx.new_page();pg.set_default_timeout(10000)
    pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
    pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.on('request',lambda r:reqs.append((r.url,r.method)))
    try:
        pg.goto(base+'/')
        if fixture:percurso(pg,proc,writes,reqs,controle,base)
        else:default(pg,writes,reqs)
        assert not erros,erros
        assert not externos,externos
        assert all(u.startswith(base+'/') and (m=='GET' or (fixture and u.endswith('/qa/checkout/iniciar') and m=='POST')) for u,m in reqs),reqs
        print('Green conversão',('fixture' if fixture else 'default'),largura,'ok',flush=True)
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
                    f=json.loads(proc.stdout.readline());assert f['pinos']==21 and f['url'].startswith('http://127.0.0.1:')
                    executar(browser,f['url'],largura,True,proc)
                finally:
                    if proc.stdin:proc.stdin.close()
                    try:proc.wait(timeout=10)
                    except subprocess.TimeoutExpired:proc.terminate();proc.wait(timeout=5)
        finally:browser.close();srv.shutdown()
