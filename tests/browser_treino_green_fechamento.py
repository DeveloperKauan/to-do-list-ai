#!/usr/bin/env python3
"""Fechamento de treino sintético no entrypoint green real; sem histórico de conta."""
import json
import os
import select
import socket
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from browser_treino_green_fixture import INIT,origin,path,git_blob,APP_SHA,CLIENT_SHA

ROOT=Path(__file__).resolve().parents[1]
CARD='[data-fixture-fechamento]'
STATUS=CARD+' [data-situacao-fechamento]'
API='/v1/local/treino/ultimo-encerrado'
OK='Último treino encerrado confirmado nesta bancada.'
SEM='Nenhum treino encerrado nesta bancada.'
LAUNCH="""
import {createInterface} from 'node:readline';
import {iniciarGreenFechamentoFixture} from './tests/treino-green-fechamento-fixture.mjs';
const lab=await iniciarGreenFechamentoFixture({modo:'somente-fixture-green-fechamento-v1',repo:process.cwd(),porta:Number(process.argv[1])});
try{
 console.log(JSON.stringify({url:lab.url,pinos:lab.pinos,tokens:[lab.credencialDeTeste(0),lab.credencialDeTeste(1)]}));
 for await(const l of createInterface({input:process.stdin})){
  if(l==='contagens')console.log(JSON.stringify(lab.contagensDeTeste()));else console.log('ERRO');
 }
}finally{await lab.fechar()}
"""


def contagens(proc):
    proc.stdin.write('contagens\n');proc.stdin.flush()
    if not select.select([proc.stdout],[],[],15)[0]:raise RuntimeError('Autoridade sem resposta')
    return json.loads(proc.stdout.readline())


def rodar(browser,largura):
    with socket.socket() as s:
        s.bind(('127.0.0.1',0));porta=s.getsockname()[1]
    proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH,str(porta)],cwd=ROOT,
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    ctx=None;retido={'rota':None,'segurar':False,'fechando':False}
    try:
        if not select.select([proc.stdout],[],[],20)[0]:raise RuntimeError('Fixture não iniciou')
        linha=proc.stdout.readline()
        if not linha:raise RuntimeError('Fixture interrompida (verificar blobs/porta)')
        f=json.loads(linha);base=f['url'];assert f['pinos']==32 and base=='http://127.0.0.1:'+str(porta)
        tokenA,tokenB=f['tokens']
        externos,erros,reqs=[],[],[]
        ctx=browser.new_context(viewport={'width':largura,'height':844},is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
        ctx.add_init_script(INIT+"\nwindow.__qaFechamentoRetido=false;")
        pg=ctx.new_page();pg.set_default_timeout(10000)
        def route(r):
            if retido['fechando']:r.abort();return
            if origin(r.request.url)!=base:externos.append(True);r.abort();return
            p=path(r.request.url)
            if p.startswith('/v1/local/treino/'):
                h={**r.request.headers,'Authorization':'Bearer '+tokenA}
                if retido['segurar'] and p==API:
                    retido['segurar']=False;retido['rota']=(r,h);pg.evaluate("window.__qaFechamentoRetido=true");return
                r.continue_(headers=h)
            else:r.continue_()
        ctx.route('**/*',route)
        pg.on('request',lambda r:reqs.append(path(r.url)) if origin(r.url)==base else None)
        pg.on('pageerror',lambda _:erros.append(True))
        def acao(t):return pg.get_by_role('button',name=t,exact=True)
        def marcar(v):
            seletor='input[name="choice"][value="'+v+'"]'
            radio=pg.locator(seletor)
            rotulo=pg.locator('label.option').filter(has=pg.locator(seletor))
            expect(rotulo).to_be_visible()
            rotulo.click()
            expect(radio).to_be_checked()
        def consulta():return pg.locator(CARD).get_by_role('button',name='Consultar último treino encerrado',exact=True)
        def mutacoes():return [p for p in reqs if p in ['/v1/local/treino/'+x for x in ('iniciar','abrir','terminar')]]
        def tela():
            assert pg.evaluate("() => [localStorage.length,sessionStorage.length,window.__qaStorageWrites]")==[0,0,0]
            assert pg.evaluate("() => document.documentElement.scrollWidth<=innerWidth")
        def ler(esperado):
            expect(consulta()).to_be_enabled();consulta().press('Enter')
            expect(pg.locator(STATUS)).to_have_text(esperado);expect(pg.locator(STATUS)).to_be_focused();tela()
        def textoResumo():
            t=pg.locator(CARD)
            for k,v in [('Atividades concluídas','3'),('Respostas','2'),('Pulos','1'),('Acertos','1'),('Erros','1'),('Sem correção','0')]:
                expect(t.locator('div.between').filter(has=pg.get_by_text(k,exact=True)).locator('dd')).to_have_text(v)
        # Pinagem observável dos assets originais e do boot opt-in.
        r=pg.request.get(base+'/app.js')
        try:assert git_blob(r.body())==APP_SHA
        finally:r.dispose()
        r=pg.request.get(base+'/qa-treino-controller.js')
        try:assert git_blob(r.body())==CLIENT_SHA
        finally:r.dispose()
        pg.goto(base+'/')
        expect(acao('Experimentar agora')).to_be_visible()
        assert API not in reqs and mutacoes()==[]
        ler(SEM);assert mutacoes()==[] and contagens(proc)=={'treinos':0,'etapas':0,'terminais':0,'tentativas':0}
        acao('Experimentar agora').press('Enter')
        expect(pg.get_by_role('heading',name='Qual é a soma de 4 e 3?')).to_be_visible()
        marcar('B');acao('Conferir').press('Enter')
        expect(pg.get_by_role('heading',name='Atividade concluída')).to_be_visible();acao('Próxima questão').press('Enter')
        expect(pg.get_by_role('heading',name='Qual é o dobro de 9?')).to_be_visible()
        acao('Pular').press('Enter');expect(pg.get_by_role('heading',name='Atividade concluída')).to_be_visible()
        acao('Próxima questão').press('Enter');expect(pg.get_by_role('heading',name='Qual é a diferença entre 12 e 5?')).to_be_visible()
        marcar('B');acao('Conferir').press('Enter')
        pg.get_by_role('link',name='Ver meu resultado',exact=True).press('Enter')
        expect(pg.get_by_role('heading',name='Meu progresso',exact=True)).to_be_visible()
        expect(pg.get_by_role('region',name='Resumo do treino')).to_contain_text('2 respostas')
        assert not pg.locator(CARD).count() # a base já tem este resultado
        # Foco de revisão usa a mesma sessão confirmada, mesmo quando o
        # resultado base já aparece. Não inicia nova atividade.
        pri=pg.locator('[data-fixture-prioridades]')
        expect(pri.get_by_role('button',name='Consultar prioridades de revisão',exact=True)).to_be_visible()
        antes=contagens(proc);m=mutacoes()
        pri.get_by_role('button',name='Consultar prioridades de revisão',exact=True).press('Enter')
        expect(pri.locator('[data-situacao-prioridades]')).to_have_text('Prioridades do último treino encerrado confirmado nesta bancada.')
        expect(pri).to_contain_text('Operações de exemplo')
        expect(pri).to_contain_text('Rever o passo que ficou difícil')
        expect(pri).to_contain_text('A evidência ainda é insuficiente')
        assert contagens(proc)==antes and mutacoes()==m;tela()
        antes=contagens(proc);m=mutacoes()
        assert antes=={'treinos':1,'etapas':3,'terminais':3,'tentativas':3}
        assert len(m)==7
        # Novo documento perde somente o ponteiro RAM da UI base, não a
        # verdade no arquivo. Nenhuma consulta de histórico automática.
        q=reqs.count(API);pg.reload()
        expect(pg.get_by_role('heading',name='Nenhum treino ativo')).to_be_visible()
        expect(consulta()).to_be_visible();assert reqs.count(API)==q and mutacoes()==m
        ler(OK);textoResumo();assert contagens(proc)==antes and mutacoes()==m
        pg.locator('header a[href="#inicio"]').first.press('Enter')
        expect(acao('Experimentar agora')).to_be_visible()
        expect(consulta()).to_be_visible();q=reqs.count(API)
        assert mutacoes()==m;ler(OK);textoResumo();assert reqs.count(API)==q+1 and contagens(proc)==antes
        # Só outro gesto explícito cria outra sessão. O resumo encerrado é
        # separado da nova sessão ativa, que pode ser retomada normalmente.
        acao('Experimentar agora').press('Enter')
        expect(pg.get_by_role('heading',name='Qual é a soma de 4 e 3?')).to_be_visible()
        marcar('B')
        pg.get_by_role('link',name='Pausar e sair').press('Enter')
        expect(pg.get_by_role('heading',name='Meu painel',exact=True)).to_be_visible()
        ler(OK);textoResumo()
        novo=contagens(proc);m2=mutacoes();assert novo=={'treinos':2,'etapas':4,'terminais':3,'tentativas':4}
        assert len(m2)==len(m)+2
        if largura==390:
            # Resposta de histórico realmente obtida, mas entregue após sair:
            # não restaurar cartão sobre a atividade retomada.
            antesResposta=pg.evaluate("window.__qaRespostas.filter(r=>r[0]==='ultimo-encerrado').length")
            retido['segurar']=True
            with pg.expect_request(lambda r:path(r.url)==API):
                consulta().press('Enter')
            pg.wait_for_function('window.__qaFechamentoRetido===true')
            r,h=retido['rota'];resp=r.fetch(headers=h,timeout=10000)
            try:
                assert resp.status==200 and resp.json()['situacao']=='encerrado';body=resp.body()
            finally:resp.dispose()
            pg.get_by_role('link',name='Retomar estudo',exact=True).press('Enter')
            expect(pg.get_by_role('heading',name='Qual é a soma de 4 e 3?')).to_be_visible()
            r.fulfill(status=200,content_type='application/json',body=body);retido['rota']=None
            pg.wait_for_function("n=>window.__qaRespostas.filter(r=>r[0]==='ultimo-encerrado').length>n",arg=antesResposta)
        else:
            pg.get_by_role('link',name='Retomar estudo',exact=True).press('Enter')
            expect(pg.get_by_role('heading',name='Qual é a soma de 4 e 3?')).to_be_visible()
        assert not pg.locator(CARD).count()
        expect(pg.locator('input[name="choice"][value="B"]')).to_be_checked()
        assert contagens(proc)==novo and mutacoes()==m2;tela()
        # Segunda admissão sintética não pode ver os fechamentos A.
        ctxB=browser.new_context(viewport={'width':largura,'height':844})
        try:
            ctxB.add_init_script(INIT)
            def routeB(r):
                if origin(r.request.url)!=base:externos.append(True);r.abort();return
                if path(r.request.url).startswith('/v1/local/treino/'):
                    r.continue_(headers={**r.request.headers,'Authorization':'Bearer '+tokenB})
                else:r.continue_()
            ctxB.route('**/*',routeB);b=ctxB.new_page();b.on('pageerror',lambda _:erros.append(True))
            b.goto(base+'/#progresso')
            expect(b.get_by_role('heading',name='Nenhum treino ativo')).to_be_visible()
            b.locator(CARD).get_by_role('button',name='Consultar último treino encerrado',exact=True).press('Enter')
            expect(b.locator(STATUS)).to_have_text(SEM)
            assert b.evaluate("() => [localStorage.length,sessionStorage.length,window.__qaStorageWrites]")==[0,0,0]
        finally:
            try:ctxB.unroute_all(behavior='wait')
            finally:ctxB.close()
        assert contagens(proc)==novo and not externos and not erros
        print('Fechamento green',largura,'ok',flush=True)
    finally:
        retido['fechando']=True
        if ctx:
            try:
                if retido['rota'] is not None:retido['rota'][0].abort()
            finally:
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
