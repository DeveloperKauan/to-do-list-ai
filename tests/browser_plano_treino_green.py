"""Composição Plano→treino canônico à prova local, não conta nem produção."""
import json
import os
import select
import socket
import subprocess
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
from browser_conversao_green_fixture import etapa_inicial
from browser_plano_semanal import MONITOR,progresso,preferencia,sem_escritas,preencher,salvar,conferir_salvo
from browser_acervo_publico import sem_estouro
ROOT=Path(__file__).resolve().parents[1]
CARD='[data-fixture-plano-treino]'
STATUS=CARD+' [data-situacao-plano-treino]'
LAUNCH="""
import {createInterface} from 'node:readline';
import {iniciarPlanoTreinoGreenFixture} from './tests/plano-treino-green-fixture.mjs';
const lab=await iniciarPlanoTreinoGreenFixture({modo:'somente-fixture-plano-treino-v1',repo:process.cwd(),porta:Number(process.argv[1])});
try{
 console.log(JSON.stringify({url:lab.url,pinos:lab.pinos,token:lab.credencialDeTeste(0)}));
 for await(const l of createInterface({input:process.stdin})){
  if(l==='contagens')console.log(JSON.stringify(lab.contagensDeTeste()));else console.log('ERRO');
 }
}finally{await lab.fechar()}
"""
ZERO={'treinos':0,'etapas':0,'terminais':0,'tentativas':0}
def contagens(proc):
    proc.stdin.write('contagens\n');proc.stdin.flush()
    if not select.select([proc.stdout],[],[],15)[0]:raise RuntimeError('Autoridade sintética sem resposta')
    return json.loads(proc.stdout.readline())
def origem(u):
    p=urlsplit(u);return f'{p.scheme}://{p.netloc}'
def escolher(pg,objetivo,minutos,abrir=True):
    c=pg.locator(CARD)
    if abrir:c.get_by_role('button',name='Preparar bloco de treino de teste',exact=True).press('Enter')
    c.get_by_label('Dia do bloco',exact=True).select_option('seg')
    c.get_by_label('Objetivo de teste',exact=True).select_option(objetivo)
    c.get_by_label('Minutos deste bloco',exact=True).fill(str(minutos))
    c.get_by_role('button',name='Conferir proposta de teste',exact=True).press('Enter')
def plano(pg,objetivo,minutos):
    pg.wait_for_url('**/#planejar');expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    preencher(pg,objetivo,[minutos]*7);salvar(pg);conferir_salvo(pg,objetivo,[minutos]*7)
def caminho(pg,base,rota):
    pg.wait_for_url(base+'/treino/#'+rota)
def resumo(pg,prova,minutos):
    expect(pg.get_by_role('region',name='Resumo do treino')).to_contain_text('objetivo '+prova+' · '+str(minutos)+' min planejados.')
def marcar(pg,valor):
    seletor='input[name="choice"][value="'+valor+'"]'
    rotulo=pg.locator('label.option').filter(has=pg.locator(seletor))
    expect(rotulo).to_be_visible();rotulo.click();expect(pg.locator(seletor)).to_be_checked()
def rodar(browser,w):
    with socket.socket() as s:s.bind(('127.0.0.1',0));porta=s.getsockname()[1]
    proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH,str(porta)],cwd=ROOT,
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    ctx=None;fechando=False
    try:
        if not select.select([proc.stdout],[],[],20)[0]:raise RuntimeError('Bancada não iniciou')
        linha=proc.stdout.readline()
        if not linha:raise RuntimeError('Bancada interrompida, conferir pinos/porta')
        f=json.loads(linha);base=f['url'];assert f['pinos']==37 and base=='http://127.0.0.1:'+str(porta)
        reqs,externos,erros,writes=[],[],[],[]
        ctx=browser.new_context(viewport={'width':w,'height':844},is_mobile=w<=390,has_touch=w<=390,reduced_motion='reduce')
        ctx.add_init_script(MONITOR)
        def route(r):
            if fechando:r.abort();return
            if origem(r.request.url)!=base:externos.append(True);r.abort();return
            if urlsplit(r.request.url).path.startswith('/v1/local/treino/'):
                r.continue_(headers={**r.request.headers,'Authorization':'Bearer '+f['token']})
            else:r.continue_()
        ctx.route('**/*',route);pg=ctx.new_page();pg.set_default_timeout(10000)
        pg.on('request',lambda r:reqs.append((urlsplit(r.url).path,r.method)))
        pg.on('pageerror',lambda _:erros.append(True))
        pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
        def acao(t):return pg.get_by_role('button',name=t,exact=True)
        def mut():return [r for r,m in reqs if m=='POST' and r.rsplit('/',1)[-1] in ('iniciar-proposta','abrir','terminar')]
        pg.goto(base+'/')
        s=etapa_inicial(pg,False);bruto=progresso(pg);pA=preferencia(pg);n=len(writes)
        assert contagens(proc)==ZERO
        card=pg.locator(CARD);expect(card).to_be_visible()
        escolher(pg,'ENEM',25)
        expect(pg.locator(STATUS)).to_have_text('Confira o bloco antes de criar a sessão. Nenhuma atividade foi aberta.')
        expect(card).to_contain_text('ENEM · 25 min planejados · 2 atividades sintéticas · 720 segundos estimados')
        assert contagens(proc)==ZERO and not mut();sem_escritas(writes,n)
        card.get_by_role('button',name='Fechar',exact=True).press('Enter')
        assert contagens(proc)==ZERO and not mut()
        escolher(pg,'ENEM',25)
        expect(card.get_by_role('button',name='Confirmar bloco de teste')).to_be_visible()
        # Mudar a foto local entre proposta e confirmação não abre sessão.
        plano(pg,'ENEM',26)
        card.get_by_role('button',name='Confirmar bloco de teste').press('Enter')
        expect(pg.locator(STATUS)).to_have_text('A preferência guardada mudou. Prepare outro bloco antes de confirmar.')
        assert contagens(proc)==ZERO and not mut()
        plano(pg,'ENEM',25);pA=preferencia(pg);n=len(writes)
        card.get_by_role('button',name='Rever plano e bloco').press('Enter')
        escolher(pg,'ENEM',25,abrir=False)
        expect(card.get_by_role('button',name='Confirmar bloco de teste')).to_be_visible()
        card.get_by_role('button',name='Confirmar bloco de teste').press('Enter')
        caminho(pg,base,'diagnostico')
        expect(pg.get_by_role('heading',name='Treino pronto',exact=True)).to_be_visible()
        assert contagens(proc)=={**ZERO,'treinos':1} and len(mut())==1
        assert progresso(pg)==bruto and preferencia(pg)==pA;sem_escritas(writes,n);sem_estouro(pg)
        acao('Abrir questão').press('Enter')
        expect(pg.get_by_role('heading',name='Qual é a soma de 4 e 3?')).to_be_visible()
        acao('Pular').press('Enter')
        expect(pg.get_by_role('heading',name='Atividade concluída')).to_be_visible()
        acao('Ainda não estudei esse conteúdo').press('Enter')
        expect(pg.locator('#motivo-estado')).to_have_text('Motivo registrado: Ainda não estudei esse conteúdo.')
        assert contagens(proc)=={'treinos':1,'etapas':1,'terminais':1,'tentativas':1}
        assert progresso(pg)==bruto and preferencia(pg)==pA;sem_escritas(writes,n)
        pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
        caminho(pg,base,'painel');expect(pg.get_by_role('heading',name='Meu painel',exact=True)).to_be_visible()
        resumo(pg,'ENEM',25);expect(pg.get_by_role('region',name='Resumo do treino')).to_contain_text('1 pulos')
        pg.get_by_role('link',name='Voltar ao plano semanal',exact=True).press('Enter')
        pg.wait_for_url(base+'/#planejar')
        plano(pg,'Provão Paulista',40);pB=preferencia(pg);n=len(writes)
        assert progresso(pg)==bruto
        assert contagens(proc)=={'treinos':1,'etapas':1,'terminais':1,'tentativas':1}
        m=mut();escolher(pg,'Provão Paulista',40)
        expect(pg.locator(STATUS)).to_contain_text('Existe uma sessão de teste em andamento.')
        assert mut()==m
        card.get_by_role('link',name='Retomar sessão de teste existente',exact=True).press('Enter')
        caminho(pg,base,'diagnostico');expect(pg.get_by_role('heading',name='Atividade concluída')).to_be_visible()
        # Novo documento: consulta do motivo do pulo original, nenhuma escolha
        # local ou memória de UI retorna como registro confirmado.
        acao('Consultar motivo do pulo').press('Enter')
        expect(pg.locator('#motivo-estado')).to_have_text('Motivo registrado: Ainda não estudei esse conteúdo.')
        assert mut()==m and contagens(proc)=={'treinos':1,'etapas':1,'terminais':1,'tentativas':1}
        acao('Próxima questão').press('Enter')
        expect(pg.get_by_role('heading',name='Qual é o dobro de 9?')).to_be_visible()
        marcar(pg,'C');acao('Conferir').press('Enter')
        pg.get_by_role('link',name='Ver meu resultado',exact=True).press('Enter')
        caminho(pg,base,'progresso');expect(pg.get_by_role('heading',name='Meu progresso',exact=True)).to_be_visible()
        resumo(pg,'ENEM',25)
        r=pg.get_by_role('region',name='Resumo do treino')
        for t in ('1 respostas','1 pulos','1 acertos','0 erros'):expect(r).to_contain_text(t)
        assert contagens(proc)=={'treinos':1,'etapas':2,'terminais':2,'tentativas':2}
        assert progresso(pg)==bruto and preferencia(pg)==pB;sem_escritas(writes,n);sem_estouro(pg)
        # Só agora, ação explícita no Plano B. Nenhum começo automático
        # ao abrir Evolução, sair, propor ou editar plano.
        pg.get_by_role('link',name='Planejar outro bloco de teste',exact=True).press('Enter')
        pg.wait_for_url(base+'/#planejar');expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
        escolher(pg,'Provão Paulista',40);expect(card).to_contain_text('Provão Paulista · 40 min planejados · 1 atividade sintética')
        assert contagens(proc)=={'treinos':1,'etapas':2,'terminais':2,'tentativas':2}
        card.get_by_role('button',name='Confirmar bloco de teste').press('Enter')
        caminho(pg,base,'diagnostico');expect(pg.get_by_role('heading',name='Treino pronto',exact=True)).to_be_visible()
        assert contagens(proc)=={'treinos':2,'etapas':2,'terminais':2,'tentativas':2}
        acao('Abrir questão').press('Enter')
        expect(pg.get_by_role('heading',name='Qual é o produto de 3 por 4?')).to_be_visible()
        pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
        caminho(pg,base,'painel');resumo(pg,'Provão Paulista',40)
        assert contagens(proc)=={'treinos':2,'etapas':3,'terminais':2,'tentativas':3}
        pg.get_by_role('link',name='Voltar ao plano semanal',exact=True).press('Enter')
        pg.wait_for_url(base+'/#planejar');expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
        assert progresso(pg)==bruto and preferencia(pg)==pB;sem_escritas(writes,n)
        assert not externos and not erros
        assert all(m=='GET' or (m=='POST' and p.startswith('/v1/local/treino/')) for p,m in reqs)
        print('Plano→treino canônico→motivo→retomada→mudança→Evolução→novo bloco→saída',w,'ok',flush=True)
    finally:
        fechando=True
        if ctx:
            try:ctx.unroute_all(behavior='wait')
            finally:ctx.close()
        if proc.stdin:proc.stdin.close()
        try:proc.wait(timeout=10)
        except subprocess.TimeoutExpired:proc.terminate();proc.wait(timeout=5)
if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        try:
            for w in (320,390,768,1280):rodar(browser,w)
        finally:browser.close()
