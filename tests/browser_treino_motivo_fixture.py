"""Aceite da ação opcional de motivo, na bancada green SQLite/HTTP sintética."""
import json
import os
from pathlib import Path
import select
import socket
import subprocess
from playwright.sync_api import sync_playwright, expect
from browser_treino_green_fixture import LAUNCH, APP_SHA, CLIENT_SHA, git_blob, origin, path

PREFIXO='/v1/local/treino/'
MOTIVO='nao-estudei-conteudo'
INIT = """
window.__qaMotCalls=[];
window.__qaMotWrites=0;
const fetchReal=window.fetch;
window.fetch=function(input,...args){
 const p=new URL(typeof input==='string'?input:input.url,location.href).pathname;
 if(p.startsWith('/v1/local/treino/')){
   window.__qaMotCalls.push({acao:p.slice('/v1/local/treino/'.length),corpo:JSON.parse(args[0].body)});
 }
 return fetchReal.call(this,input,...args);
};
for(const k of ['setItem','removeItem','clear']){
 const f=Storage.prototype[k];
 Storage.prototype[k]=function(...args){window.__qaMotWrites++;return f.apply(this,args)};
}
"""


def rodar(browser,repo,largura,altura,ensaio):
    with socket.socket() as s:
        s.bind(('127.0.0.1',0));porta=s.getsockname()[1]
    proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH,str(porta)],cwd=repo,
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        if not select.select([proc.stdout],[],[],15)[0]: raise RuntimeError('Fixture não iniciou')
        linha=proc.stdout.readline()
        if not linha: raise RuntimeError('Fixture interrompida: verificar pins')
        f=json.loads(linha);base='http://127.0.0.1:'+str(porta)
        assert f['url']==base and f['pinos']==29
        token=f['token']  # credencial sintética do próprio harness, nunca exposta
        controle={'modo':'normal','retido':None,'replay':None,'perda':None}
        externos,erros,reqs=[],[],[]
        ctx=browser.new_context(viewport={'width':largura,'height':altura})
        try:
            ctx.add_init_script(INIT)
            def route(r):
                if origin(r.request.url)!=base:
                    externos.append(True);r.abort();return
                if not path(r.request.url).startswith(PREFIXO):
                    r.continue_();return
                h={**r.request.headers,'Authorization':'Bearer '+token}
                if path(r.request.url)==PREFIXO+'motivo-pulo':
                    modo=controle['modo'];controle['modo']='normal'
                    if modo=='antes':
                        r.fulfill(status=503,content_type='application/json',body='{}');return
                    if modo=='depois':
                        original=r.fetch(headers=h)
                        controle['perda']=(original.status,original.json().get('situacao'))
                        r.fulfill(status=503,content_type='application/json',body='{}');return
                    if modo=='duplo':
                        primeiro=r.fetch(headers=h);segundo=r.fetch(headers=h)
                        controle['replay']=[(primeiro.status,primeiro.json().get('situacao')),
                            (segundo.status,segundo.json().get('situacao'))]
                        r.fulfill(response=segundo);return
                    if modo=='reter':
                        controle['retido']=(r,h);return
                r.continue_(headers=h)
            ctx.route('**/*',route)
            pg=ctx.new_page()
            pg.set_default_timeout(10000)
            pg.on('pageerror',lambda _:erros.append(True))
            pg.on('request',lambda r:reqs.append(r) if origin(r.url)==base else None)
            def acao(t):return pg.get_by_role('button',name=t,exact=True)
            def barra(n):expect(pg.get_by_role('progressbar')).to_have_attribute('aria-valuenow',str(n))
            def chamadas(acao=None):
                todas=pg.evaluate('window.__qaMotCalls')
                return [x for x in todas if acao is None or x['acao']==acao]
            def motivos():
                return [x for x in chamadas() if x['acao'].startswith('motivo-pulo')]
            def esperar(acao,status=200):
                return pg.expect_response(lambda r:origin(r.url)==base and path(r.url)==PREFIXO+acao and r.status==status)
            def estado(txt):
                expect(pg.locator('#motivo-estado')).to_contain_text(txt)
                expect(pg.locator('main')).to_have_attribute('aria-busy','false')
            def foco():
                expect(pg.locator('#motivo-estado')).to_be_focused()
            def pular(n):
                antes=len(motivos())
                with esperar('terminar') as r:acao('Pular').press('Enter')
                t=r.value.json()['treino']
                assert t['cursor']==n and t['resumo']['puladas']==n and t['resumo']['erros']==0
                expect(pg.get_by_role('heading',name='Atividade concluída')).to_be_visible()
                estado('O pulo foi confirmado.')
                barra(n);foco()
                assert len(motivos())==antes
                ultimo=chamadas('terminar')[-1]['corpo']
                assert set(ultimo)=={'treinoId','posicao','recibo','operacao','tipo'}
                assert ultimo['tipo']=='pulo' and ultimo['posicao']==n-1
                return {k:ultimo[k] for k in ('treinoId','posicao','recibo')},t['segundosRestantes']
            def proxima(n):
                acao('Próxima questão').press('Enter')
                expect(pg.locator('#answer-qa')).to_be_visible()
                barra(n)
                assert pg.locator('#motivo-estado').count()==0
            def painel(n,concluido=False):
                nome='Ver meu resultado' if concluido else 'Pausar e sair'
                pg.get_by_role('link',name=nome,exact=True).press('Enter')
                expect(pg.get_by_role('heading',name='Meu progresso' if concluido else 'Meu painel')).to_be_visible()
                resumo=pg.get_by_role('region',name='Resumo do treino')
                for s in ('0 respostas',f'{n} pulos','0 acertos','0 erros','0 sem correção'):
                    expect(resumo).to_contain_text(s)
                assert pg.locator('#motivo-estado').count()==0
            def voltar(n):
                antes=len(motivos())
                pg.get_by_role('link',name='Consultar última atividade',exact=True).press('Enter')
                expect(pg.get_by_role('heading',name='Atividade concluída')).to_be_visible()
                estado('O motivo é opcional.')
                barra(n)
                assert len(motivos())==antes
                assert not acao('Ainda não estudei esse conteúdo').count()
            def informar(ref,n,modo='normal'):
                antes=len(motivos());controle['modo']=modo
                acao('Ainda não estudei esse conteúdo').press('Enter')
                if modo in ('antes','depois'):
                    estado('Não foi possível confirmar o motivo.')
                    assert motivos()[antes:]==[{'acao':'motivo-pulo','corpo':{**ref,'motivo':MOTIVO}}]
                    expect(acao('Próxima questão')).to_be_enabled()
                else:
                    estado('Motivo registrado: Ainda não estudei esse conteúdo.')
                    assert motivos()[antes:]==[
                        {'acao':'motivo-pulo','corpo':{**ref,'motivo':MOTIVO}},
                        {'acao':'motivo-pulo/consultar','corpo':ref}]
                barra(n);foco()
            def consultar(ref,n,confirmado):
                antes=len(motivos())
                with esperar('motivo-pulo/consultar') as r:acao('Consultar motivo do pulo').press('Enter')
                resp=r.value.json()
                if confirmado:
                    assert resp=={'fixture':True,'situacao':'confirmado','motivo':MOTIVO}
                    estado('Motivo registrado: Ainda não estudei esse conteúdo.')
                else:
                    assert resp=={'fixture':True,'situacao':'sem_registro_de_motivo'}
                    estado('Ainda não há motivo registrado para este pulo.')
                    expect(acao('Ainda não estudei esse conteúdo')).to_be_visible()
                barra(n);foco()
                assert motivos()[antes:]==[{'acao':'motivo-pulo/consultar','corpo':ref}]
            def limpar():
                assert pg.evaluate('() => [localStorage.length,sessionStorage.length,window.__qaMotWrites]')==[0,0,0]
                assert pg.evaluate('() => document.documentElement.scrollWidth <= innerWidth')
            assert git_blob(pg.request.get(base+'/app.js').body())==APP_SHA
            assert git_blob(pg.request.get(base+'/qa-treino-controller.js').body())==CLIENT_SHA
            pg.goto(base+'/')
            expect(acao('Experimentar agora')).to_be_visible()
            acao('Experimentar agora').press('Enter')
            expect(pg.locator('#answer-qa')).to_be_visible();barra(0)
            assert not pg.locator('#motivo-estado').count()
            inicio=chamadas()
            print(f'QA motivo {largura} {ensaio}: começou',flush=True)
            if ensaio=='normal':
                ref,saldo=pular(1);informar(ref,1)
                painel(1);voltar(1);consultar(ref,1,True)
                proxima(1);ref2,s2=pular(2);assert s2==saldo
                antes=len(motivos())
                acao('Agora não').press('Enter')
                estado('O motivo é opcional.')
                expect(acao('Próxima questão')).to_be_focused()
                assert len(motivos())==antes
                painel(2);voltar(2);consultar(ref2,2,False)
                acao('Agora não').press('Enter')
                assert len(motivos())==antes+1
                proxima(2);_,s3=pular(3);assert s3==saldo
                expect(pg.get_by_role('link',name='Ver meu resultado',exact=True)).to_be_enabled()
                painel(3,True)
                assert len(chamadas('motivo-pulo'))==1
            else:
                ref,saldo=pular(1)
                informar(ref,1,'depois')
                assert controle['perda']==(200,'registrada')
                consultar(ref,1,True)
                assert len(chamadas('motivo-pulo'))==1
                proxima(1);ref2,s2=pular(2);assert s2==saldo
                informar(ref2,2,'antes')
                consultar(ref2,2,False)
                # Reenvio explícito, mesmo recibo, com duplicação sintética de
                # transporte: a segunda execução do writer é repetida.
                informar(ref2,2,'duplo')
                assert controle['replay']==[(200,'registrada'),(200,'repetida')]
                proxima(2);ref3,s3=pular(3);assert s3==saldo
                # Navegação durante a própria gravação do motivo. Não ler
                # foto pré-commit, não pintar motivo na nova superfície.
                controle['modo']='reter';antes=len(chamadas('retomar'))
                antesMotivo=len(motivos())
                with pg.expect_request(lambda r:path(r.url)==PREFIXO+'motivo-pulo'):
                    acao('Ainda não estudei esse conteúdo').press('Enter')
                expect(pg.locator('main')).to_have_attribute('aria-busy','true')
                pg.evaluate("""() => new Promise((resolve,reject)=>{
                    const timer=setTimeout(()=>reject(new Error('hashchange não observado')),8000);
                    window.addEventListener('hashchange',()=>{clearTimeout(timer);resolve()},{once:true});
                    location.hash='painel';
                })""")
                assert len(chamadas('retomar'))==antes
                assert controle['retido'] is not None
                r,h=controle['retido']
                with esperar('motivo-pulo'):r.continue_(headers=h)
                expect(pg.get_by_role('heading',name='Meu painel')).to_be_visible()
                expect(pg.get_by_role('region',name='Resumo do treino')).to_contain_text('3 pulos')
                expect(pg.get_by_role('region',name='Resumo do treino')).to_contain_text('0 erros')
                expect(pg.locator('main')).to_have_attribute('aria-busy','false')
                assert pg.locator('#motivo-estado').count()==0
                assert len(chamadas('retomar'))>antes
                assert motivos()[antesMotivo:]==[{'acao':'motivo-pulo','corpo':{**ref3,'motivo':MOTIVO}}]
                voltar(3);consultar(ref3,3,True);painel(3,True)
            assert len(chamadas('terminar'))==3 and len(chamadas('abrir'))==3
            assert all(x['corpo']['tipo']=='pulo' for x in chamadas('terminar'))
            assert all(r.method=='POST' for r in reqs if path(r.url).startswith(PREFIXO))
            assert not externos and not erros
            limpar()
            print(f'QA motivo {largura} {ensaio}: PASS, 3 pulos/0 erros/0 writes, fixture apenas',flush=True)
        finally:ctx.close()
    finally:
        if proc.poll() is None:
            proc.stdin.close()
            try:proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.terminate();proc.wait(timeout=5)
        proc.stdout.close();proc.stderr.close()


if __name__=='__main__':
    repo=Path(__file__).resolve().parents[1]
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        try:
            for largura,altura in ((390,844),(1280,800)):
                for ensaio in ('normal','falhas'):
                    rodar(browser,repo,largura,altura,ensaio)
        finally:browser.close()
