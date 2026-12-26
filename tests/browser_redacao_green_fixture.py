"""Green real + P0 leitura: percurso de aluno apenas sintético, nenhuma entrega pelo browser."""
import json
import os
from pathlib import Path
import select
import subprocess
from playwright.sync_api import sync_playwright,expect
from browser_acervo_publico import sem_estouro
from browser_plano_semanal import MONITOR,PROGRESSO,progresso,preferencia,sem_escritas,nav,preencher,salvar,conferir_salvo

ROOT=Path(__file__).resolve().parents[1]
LAUNCH="""
import {createInterface} from 'node:readline';
import {iniciarRedacaoGreenFixture} from './tests/redacao-green-fixture.mjs';
const lab=await iniciarRedacaoGreenFixture();
try{
 console.log(JSON.stringify({url:lab.url,pinos:lab.pinos}));
 for await(const l of createInterface({input:process.stdin})){
  try{
   if(!['A','B','N'].includes(l))throw Error('invalid');
   await lab.trocarPerfil(l==='N'?null:'aluno'+l);console.log('OK '+l);
  }catch{console.log('ERRO');}
 }
}finally{await lab.fechar()}
"""
OBS="""
window.__qaParsed=[];
window.__qaRotaRetida=false;
const j=Response.prototype.json;
Response.prototype.json=function(...a){
 const u=this.url;return j.apply(this,a).then(v=>{setTimeout(()=>window.__qaParsed.push(u),0);return v});
};
"""
CARD='[data-fixture-redacao]'
STATUS= CARD+' [data-fixture-redacao-status]'
COMENTARIO='<em>Comentário sintético A</em> Ligue os argumentos de seu texto de teste.'


def comando(proc, escolha, pg):
    proc.stdin.write(escolha+'\n');proc.stdin.flush()
    if not select.select([proc.stdout],[],[],15)[0]:raise RuntimeError('Troca sintética sem confirmação')
    assert proc.stdout.readline().strip()=='OK '+escolha
    # Sinal de invalidação, não identidade ou autorização no browser.
    pg.evaluate("window.dispatchEvent(new Event('prepara-fixture-redacao-contexto-mudou'))")


def ir(pg,nome,rota,titulo):
    nav(pg,nome).press('Enter');pg.wait_for_url('**/#'+rota)
    expect(pg.locator('main h1')).to_have_text(titulo)
    expect(nav(pg,nome)).to_have_attribute('aria-current','page')


def st(pg, t):
    expect(pg.locator(STATUS)).to_have_text(t)


def dados(pg):
    return pg.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k)||localStorage.getItem(k)||'null')",PROGRESSO)


def percurso(pg,base,proc,writes,reqs,controle):
    pg.goto(base+'/')
    expect(pg.locator('main .hero')).to_be_visible()
    assert pg.locator(CARD).count()==0
    assert not [u for u,m in reqs if '/qa/redacao/' in u]
    pg.locator('main .hero').get_by_role('link',name='Planejar minha semana',exact=True).press('Enter')
    pg.wait_for_url('**/#planejar');expect(pg.locator('main h1')).to_have_text('Planeje sua semana.')
    preencher(pg,'ENEM',[25]*7);salvar(pg);conferir_salvo(pg,'ENEM',[25]*7)
    plano=preferencia(pg)
    ir(pg,'Painel','painel','Bora estudar?')
    st(pg,'Há uma devolutiva manual disponível nesta bancada.')
    expect(pg.locator(CARD)).to_contain_text('Somente bancada sintética')
    assert COMENTARIO not in pg.locator('main').inner_text()
    assert not [u for u,m in reqs if u.endswith('/qa/redacao/devolutiva')]
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico');expect(pg.locator('#answer')).to_be_visible()
    pg.locator('label.option').nth(1).click();expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    bruto=progresso(pg);n=len(writes)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    st(pg,'Há uma devolutiva manual disponível nesta bancada.')
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    pg.locator(CARD).get_by_role('link',name='Abrir Redação',exact=True).press('Enter')
    pg.wait_for_url('**/#redacao')
    expect(pg.locator('#essay')).to_be_visible()
    st(pg,'Há uma devolutiva manual disponível nesta bancada.')
    expect(pg.locator(CARD)).to_contain_text('A prática e o texto desta aba não são enviados à revisão.')
    assert not [u for u,m in reqs if u.endswith('/qa/redacao/devolutiva')]
    pg.locator('#essay').fill('Rascunho sintético local, separado da entrega.')
    pg.locator('input[data-check="0"]').check()
    bruto=progresso(pg);n=len(writes)
    # Leitura explícita, texto opaco, sem nota ou recibo.
    pg.locator(CARD).get_by_role('button',name='Ler última devolutiva',exact=True).press('Enter')
    expect(pg.locator(CARD+' [data-fixture-devolutiva]')).to_contain_text(COMENTARIO)
    expect(pg.locator(CARD+' [data-fixture-devolutiva] h3')).to_be_focused()
    assert pg.locator(CARD+' [data-fixture-devolutiva] em').count()==0
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    # Receber uma resposta efetiva de A no proxy de teste e retê-la;
    # trocar B no processo Node, limpar o comentário, só então entregar A.
    controle['segurar']=True
    with pg.expect_request(lambda r:r.url.endswith('/qa/redacao/devolutiva')):
        pg.locator(CARD).get_by_role('button',name='Ler última devolutiva',exact=True).press('Enter')
    expect(pg.locator(STATUS)).to_have_text('Abrindo a devolutiva manual de teste…')
    # expect_request sinaliza a emissão, não a execução do handler.
    # Esperar a captura da rota; só então obter A fora do callback.
    pg.wait_for_function("window.__qaRotaRetida===true")
    rota=controle['retido']
    assert rota is not None
    resposta=rota.fetch(timeout=10000)
    try:
        assert resposta.status==200
        corpo=resposta.body()
        assert COMENTARIO in json.loads(corpo)['dados']['comentario']
    finally:resposta.dispose()
    assert COMENTARIO not in pg.locator(CARD).inner_text()
    comando(proc,'B',pg)
    st(pg,'Envio de teste aguardando revisão manual.')
    assert pg.locator(CARD).get_by_role('button',name='Ler última devolutiva',exact=True).count()==0
    assert COMENTARIO not in pg.locator(CARD).inner_text()
    antes=pg.evaluate("u=>window.__qaParsed.filter(x=>x===u).length",base+'/qa/redacao/devolutiva')
    rota.fulfill(status=200,content_type='application/json',body=corpo)
    controle['retido']=None
    pg.wait_for_function("a=>window.__qaParsed.filter(x=>x===a[0]).length>a[1]",arg=[base+'/qa/redacao/devolutiva',antes])
    st(pg,'Envio de teste aguardando revisão manual.')
    assert COMENTARIO not in pg.locator(CARD).inner_text()
    expect(pg.locator('#essay')).to_have_value('Rascunho sintético local, separado da entrega.')
    expect(pg.locator('input[data-check="0"]')).to_be_checked()
    ir(pg,'Painel','painel','Bora estudar?')
    st(pg,'Envio de teste aguardando revisão manual.')
    pg.locator('main .focus a[href="#diagnostico"]').press('Enter')
    pg.wait_for_url('**/#diagnostico')
    expect(pg.locator('input[name="choice"][value="1"]')).to_be_checked()
    expect(pg.get_by_role('button',name='Conferir',exact=True)).to_be_enabled()
    assert pg.locator(CARD).count()==0 and pg.locator('.feedback').count()==0
    s=dados(pg);assert s['answers']==s['run']==[] and s['pending'] is None
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n)
    pg.get_by_role('link',name='Pausar e sair',exact=True).press('Enter')
    pg.wait_for_url('**/#painel');expect(pg.locator('main h1')).to_have_text('Bora estudar?')
    st(pg,'Envio de teste aguardando revisão manual.')
    comando(proc,'N',pg)
    st(pg,'Não foi possível verificar a situação da redação.')
    assert 'Nenhum envio registrado' not in pg.locator(CARD).inner_text()
    assert progresso(pg)==bruto and preferencia(pg)==plano
    sem_escritas(writes,n);sem_estouro(pg)


if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
        try:
            for largura in (320,390,768,1280):
                proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH],cwd=ROOT,
                    stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
                try:
                    if not select.select([proc.stdout],[],[],20)[0]:raise RuntimeError('Bancada não iniciou')
                    line=proc.stdout.readline()
                    if not line:raise RuntimeError('Bancada interrompida, conferir hash')
                    f=json.loads(line);base=f['url'];assert f['pinos']==23 and base.startswith('http://127.0.0.1:')
                    writes,reqs,erros,externos=[],[],[],[]
                    controle={'segurar':False,'retido':None,'fechando':False}
                    ctx=browser.new_context(viewport=dict(width=largura,height=844),
                        is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
                    ctx.add_init_script(MONITOR+OBS)
                    def route(r):
                        if controle['fechando']:r.abort();return
                        if not r.request.url.startswith(base+'/'):externos.append(r.request.url);r.abort();return
                        if controle['segurar'] and r.request.url.endswith('/qa/redacao/devolutiva'):
                            controle['segurar']=False
                            controle['retido']=r
                            pg.evaluate("window.__qaRotaRetida=true")
                            return
                        r.continue_()
                    ctx.route('**/*',route)
                    pg=ctx.new_page();pg.set_default_timeout(10000)
                    pg.on('console',lambda m:writes.append(m.text.split(':',1)[1]) if m.text.startswith('__QA_PLANO__:') else None)
                    pg.on('request',lambda r:reqs.append((r.url,r.method)))
                    pg.on('pageerror',lambda e:erros.append(str(e)))
                    try:
                        percurso(pg,base,proc,writes,reqs,controle)
                        assert not erros,erros
                        assert not externos,externos
                        assert all(u.startswith(base+'/') and m=='GET' and '/api/redacao/' not in u for u,m in reqs),reqs
                        print('Green Redação leitura',largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True);raise
                    finally:
                        # Abortar a rota retida antes de drenar handlers:
                        # unroute(wait) também espera a resolução da rota.
                        controle['fechando']=True
                        try:
                            if controle['retido'] is not None:
                                controle['retido'].abort()
                        finally:
                            try:ctx.unroute_all(behavior='wait')
                            finally:ctx.close()
                finally:
                    if proc.stdin:proc.stdin.close()
                    try:proc.wait(timeout=10)
                    except subprocess.TimeoutExpired:proc.terminate();proc.wait(timeout=5)
        finally:browser.close()
