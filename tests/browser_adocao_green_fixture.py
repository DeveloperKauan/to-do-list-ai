"""Adoção sintética na jornada green real. Não cria conta ou sincroniza tentativas."""
import json
import os
import select
import subprocess
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from browser_acervo_publico import Arquivos,sem_estouro
from browser_plano_semanal import MONITOR,progresso,preferencia,sem_escritas,preencher,salvar,conferir_salvo
from browser_conversao_green_fixture import etapa_inicial,retomar,painel,planejar

ROOT=Path(__file__).resolve().parents[1]
CARD='[data-fixture-adocao]'
STATUS=CARD+' [data-situacao-adocao]'
LAUNCH="""
import {createInterface} from 'node:readline';
import {iniciarAdocaoGreenFixture} from './tests/adocao-green-fixture.mjs';
const lab=await iniciarAdocaoGreenFixture({modo:'somente-fixture-adocao-green-v1',contaEmConflito:process.argv[1]==='conflito'});
try{
 console.log(JSON.stringify({urls:lab.urls,pinos:lab.pinos}));
 for await(const l of createInterface({input:process.stdin})){
  if(l==='contagens')console.log(JSON.stringify(lab.contagens()));
  else if(l==='revogar'){lab.revogarOrigem();console.log('OK revogar');}
  else console.log('ERRO');
 }
}finally{await lab.fechar()}
"""
ZERO={'concessoes':0,'consumidas':0,'revisoes':0}
UMA={'concessoes':1,'consumidas':1,'revisoes':1}
OK='Cópia de teste confirmada. Seus dados locais continuam neste navegador.'
FOTO="ENEM · 175 min/semana · 1 marcação local não verificada"
ESCOPO="Apenas uma cópia de teste, não uma conta real. Inclui o plano local guardado e referências de demonstrações elegíveis, sem enviar respostas, dicas, notas, rascunhos ou redação. Não cria login, cobrança ou progresso de domínio."
DESCRICAO_ADOCAO=FOTO+' '+ESCOPO
NEUTRO='Não foi possível confirmar a cópia de teste. Seus dados locais continuam neste navegador.'


def cmd(proc,acao):
    proc.stdin.write(acao+'\n');proc.stdin.flush()
    if not select.select([proc.stdout],[],[],15)[0]:raise RuntimeError('Autoridade sintética sem resposta')
    linha=proc.stdout.readline().strip()
    if acao=='contagens':return json.loads(linha)
    assert linha=='OK '+acao


def apis(reqs):
    return [(u,m) for u,m in reqs if '/qa/adocao/' in u]


def resumo_segundo(browser,urls):
    # Dois contextos limpos e portas de leitura fixadas pela autoridade
    # Node. Este controle não alega tela de login/conta em outro dispositivo.
    saida=[]
    for c in ('segundo','outro'):
        ctx=browser.new_context()
        try:
            r=ctx.request.get(urls[c]+'/qa/adocao/situacao',timeout=10000)
            try:
                assert r.status==200
                saida.append(r.json())
            finally:r.dispose()
        finally:ctx.close()
    return saida


def percurso(browser,pg,proc,urls,writes,reqs,controle,conflito=False):
    s=etapa_inicial(pg,False)
    bruto=progresso(pg);plano=preferencia(pg);n=len(writes);card=pg.locator(CARD)
    expect(card).to_be_visible()
    expect(card).to_contain_text('Somente bancada sintética')
    assert card.locator('input,textarea,select').count()==0
    assert not apis(reqs) and cmd(proc,'contagens')==ZERO
    abrir=card.get_by_role('button',name='Testar continuidade em outro dispositivo',exact=True)
    abrir.press('Enter')
    expect(pg.locator(STATUS)).to_have_text('Confira o que deseja copiar para o destino de teste.')
    expect(pg.locator(STATUS)).to_be_focused()
    expect(card).to_contain_text(FOTO)
    confirmar=card.get_by_role('button',name='Confirmar cópia de teste',exact=True)
    pg.keyboard.press('Tab');expect(confirmar).to_be_focused()
    expect(confirmar).to_have_accessible_description(DESCRICAO_ADOCAO)
    assert not apis(reqs) and cmd(proc,'contagens')==ZERO
    card.get_by_role('button',name='Fechar simulação').press('Enter');expect(abrir).to_be_focused()
    assert not apis(reqs)
    card.get_by_role('link',name='Continuar sem conta',exact=True).press('Enter')
    retomar(pg,s,bruto,plano,writes,n)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter');painel(pg);planejar(pg)
    abrir.press('Enter')
    confirmar=card.get_by_role('button',name='Confirmar cópia de teste',exact=True)
    expect(confirmar).to_be_visible()
    expect(confirmar).to_have_accessible_description(DESCRICAO_ADOCAO)
    if not conflito and pg.viewport_size['width']==390:
        # Editar e salvar nova preferência depois do preview é gesto normal.
        # A confirmação da foto anterior deve abster-se, sem POST.
        preencher(pg,'ENEM',[26]*7);salvar(pg);conferir_salvo(pg,'ENEM',[26]*7)
        confirmar.press('Enter')
        expect(pg.locator(STATUS)).to_have_text('A seleção local mudou. Confira novamente antes de confirmar.')
        assert not apis(reqs) and cmd(proc,'contagens')==ZERO
        preencher(pg,'ENEM',[25]*7);salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
        card.get_by_role('button',name='Rever dados elegíveis').press('Enter')
        expect(confirmar).to_be_visible()
        expect(confirmar).to_have_accessible_description(DESCRICAO_ADOCAO)
        bruto=progresso(pg);plano=preferencia(pg);n=len(writes)
    if conflito:
        confirmar.press('Enter')
        expect(pg.locator(STATUS)).to_contain_text('Nenhum plano anterior foi sobrescrito.')
        expect(card).to_contain_text('Fuvest · 280 min/semana')
        assert cmd(proc,'contagens')=={'concessoes':1,'consumidas':0,'revisoes':0}
        a,b=resumo_segundo(browser,urls)
        assert a['objetivo']=='Fuvest' and a['quantidade']==0 and b['objetivo'] is None
    else:
        # Segurar a RESPOSTA depois de HTTP real e commit SQLite;
        # nenhuma espera fixa nem evento request tratado como conclusão.
        controle['segurar']=True
        with pg.expect_request(lambda r:r.url.endswith('/qa/adocao/confirmar') and r.method=='POST'):
            confirmar.press('Enter')
        pg.wait_for_function("window.__qaAdocaoPostRetido===true")
        rota=controle['retido'];assert rota is not None
        corpo=json.loads(rota.request.post_data)
        assert sorted(corpo)==['confirmacaoExplicita','marcacoes','plano'] and corpo['confirmacaoExplicita'] is True
        assert len(corpo['marcacoes'])==1 and sorted(corpo['marcacoes'][0])==['demoRevisao','historicoId','itemId']
        resp=rota.fetch(timeout=10000)
        try:assert resp.status==204 and resp.body()==b''
        finally:resp.dispose()
        assert cmd(proc,'contagens')==UMA
        rota.fulfill(status=503,content_type='application/json',body='{"erro":"resposta_perdida_fixture"}')
        controle['retido']=None
        expect(pg.locator(STATUS)).to_have_text(NEUTRO)
        assert confirmar.count()==0
        assert len(apis(reqs))==1
        card.get_by_role('button',name='Consultar cópia de teste',exact=True).press('Enter')
        expect(pg.locator(STATUS)).to_have_text(OK)
        expect(card).to_contain_text('ENEM · 175 min/semana · 1 marcação local não verificada')
        a,b=resumo_segundo(browser,urls)
        assert a=={'fixture':True,'situacao':'apenas_resumo','quantidade':1,'objetivo':'ENEM','minutosSemana':175}
        assert b=={'fixture':True,'situacao':'apenas_resumo','quantidade':0,'objetivo':None,'minutosSemana':None}
        assert cmd(proc,'contagens')==UMA
        # Reload não grava nem consulta por conta própria. A consulta explícita
        # da MESMA autoridade recupera a confirmação sem novo evento.
        anterior=len(apis(reqs));pg.reload();expect(abrir).to_be_visible()
        assert len(apis(reqs))==anterior
        card.get_by_role('button',name='Consultar cópia de teste',exact=True).press('Enter')
        expect(pg.locator(STATUS)).to_have_text(OK)
        assert cmd(proc,'contagens')==UMA
        cmd(proc,'revogar')
        card.get_by_role('button',name='Consultar cópia de teste',exact=True).press('Enter')
        expect(pg.locator(STATUS)).to_have_text(NEUTRO)
        assert cmd(proc,'contagens')==UMA
        assert resumo_segundo(browser,urls)==[a,b]
    assert progresso(pg)==bruto and preferencia(pg)==plano;sem_escritas(writes,n);sem_estouro(pg)
    assert len([1 for _,m in apis(reqs) if m=='POST'])==1
    card.get_by_role('link',name='Continuar sem conta',exact=True).press('Enter')
    retomar(pg,s,bruto,plano,writes,n)


def reapresentacao_sintetica(pg,proc,writes,reqs,controle):
    # Somente teste de APRESENTAÇÃO do DTO previsto que pede retry.
    # Intercepta POST antes de qualquer HTTP ao writer; não simula commit
    # nem executa o retry. O primário permanece vazio.
    s=etapa_inicial(pg,False);bruto=progresso(pg);plano=preferencia(pg);n=len(writes)
    card=pg.locator(CARD);card.get_by_role('button',name='Testar continuidade em outro dispositivo').press('Enter')
    confirmar=card.get_by_role('button',name='Confirmar cópia de teste',exact=True)
    expect(confirmar).to_have_accessible_description(DESCRICAO_ADOCAO)
    controle['simular_retry']=True
    confirmar.press('Enter')
    expect(pg.locator(STATUS)).to_have_text('A cópia ainda não foi confirmada. Consulte a situação antes de tentar de novo.')
    expect(card).to_contain_text('Destino de teste: Sem plano guardado · 0 marcações locais não verificadas')
    origem=card.locator('#adocao-fixture-origem')
    expect(origem).to_have_text('Cópia a confirmar: '+FOTO);expect(origem).to_be_visible()
    retry=card.get_by_role('button',name='Tentar confirmar a mesma cópia',exact=True)
    pg.keyboard.press('Tab');expect(retry).to_be_focused()
    expect(retry).to_have_accessible_description('Cópia a confirmar: '+FOTO+' '+ESCOPO)
    assert controle['interceptados']==['POST','GET'] and len(apis(reqs))==2
    assert cmd(proc,'contagens')==ZERO and progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)
    # Não acionar retry. Fechar/continuar é voluntário e mantém autoridade vazia.
    card.get_by_role('button',name='Fechar simulação').press('Enter')
    expect(retry).to_have_count(0);expect(origem).to_be_hidden()
    card.get_by_role('link',name='Continuar sem conta',exact=True).press('Enter')
    retomar(pg,s,bruto,plano,writes,n)
    assert cmd(proc,'contagens')==ZERO and len(apis(reqs))==2


def executar(browser,base,largura,proc=None,urls=None,conflito=False,reapresentacao=False):
    writes,reqs,erros,externos=[],[],[],[]
    controle={'segurar':False,'retido':None,'fechando':False,'simular_retry':False,'interceptados':[]}
    ctx=browser.new_context(viewport=dict(width=largura,height=844),is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
    ctx.add_init_script(MONITOR+"\nwindow.__qaAdocaoPostRetido=false;")
    def route(r):
        if controle['fechando']:r.abort();return
        if not r.request.url.startswith(base+'/'):externos.append(r.request.url);r.abort();return
        if controle['simular_retry']:
            if r.request.method=='POST' and r.request.url.endswith('/qa/adocao/confirmar'):
                controle['interceptados'].append('POST');r.fulfill(status=204,body='');return
            if r.request.method=='GET' and r.request.url.endswith('/qa/adocao/situacao'):
                controle['interceptados'].append('GET')
                dto={'fixture':True,'situacao':'nao_confirmada','quantidade':0,'objetivo':None,'minutosSemana':None}
                r.fulfill(status=200,content_type='application/json',body=json.dumps(dto));return
        if controle['segurar'] and r.request.url.endswith('/qa/adocao/confirmar') and r.request.method=='POST':
            controle['segurar']=False;controle['retido']=r;pg.evaluate("window.__qaAdocaoPostRetido=true");return
        r.continue_()
    ctx.route('**/*',route);pg=ctx.new_page();pg.set_default_timeout(10000)
    pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
    pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.on('request',lambda r:reqs.append((r.url,r.method)))
    try:
        pg.goto(base+'/')
        if reapresentacao:reapresentacao_sintetica(pg,proc,writes,reqs,controle)
        elif proc:percurso(browser,pg,proc,urls,writes,reqs,controle,conflito)
        else:
            s=etapa_inicial(pg,False);bruto=progresso(pg);plano=preferencia(pg);n=len(writes)
            assert not pg.locator(CARD).count()
            pg.get_by_role('link',name='Voltar ao painel',exact=True).press('Enter')
            retomar(pg,s,bruto,plano,writes,n);assert not apis(reqs)
        assert not erros,erros;assert not externos,externos
        assert all(u.startswith(base+'/') and (m=='GET' or proc and m=='POST' and u.endswith('/qa/adocao/confirmar')) for u,m in reqs)
        print('Adoção green',largura,('DTO sintético retry, sem POST ao writer' if reapresentacao else 'conflito' if conflito else 'fixture' if proc else 'default'),'ok',flush=True)
    except Exception:
        print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True);raise
    finally:
        controle['fechando']=True
        try:
            if controle['retido'] is not None:controle['retido'].abort()
        finally:
            try:ctx.unroute_all(behavior='wait')
            finally:ctx.close()


def fixture(browser,largura,conflito=False,reapresentacao=False):
    proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH,'conflito' if conflito else 'normal'],cwd=ROOT,
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        if not select.select([proc.stdout],[],[],20)[0]:raise RuntimeError('Fixture não iniciou')
        f=json.loads(proc.stdout.readline())
        assert f['pinos']==27 and set(f['urls'])=={'origem','segundo','outro'}
        assert all(u.startswith('http://127.0.0.1:') for u in f['urls'].values())
        executar(browser,f['urls']['origem'],largura,proc,f['urls'],conflito,reapresentacao)
    finally:
        if proc.stdin:proc.stdin.close()
        try:proc.wait(timeout=10)
        except subprocess.TimeoutExpired:proc.terminate();proc.wait(timeout=5)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Arquivos) as srv,sync_playwright() as p:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        base='http://127.0.0.1:'+str(srv.server_port)
        try:
            for w in (320,390,768,1280):
                executar(browser,base,w);fixture(browser,w)
            fixture(browser,390,True)
            fixture(browser,390,reapresentacao=True)
        finally:browser.close();srv.shutdown()
