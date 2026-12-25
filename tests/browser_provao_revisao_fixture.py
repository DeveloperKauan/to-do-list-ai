"""Browser físico da revisão metadata-only, somente fixture loopback; não app do aluno."""
import json
import os
from pathlib import Path
import select
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect,Error
from browser_acervo_publico import sem_estouro

ROOT=Path(__file__).resolve().parents[1]
LAUNCH="""
import {once} from 'node:events';
import {iniciarRevisaoFixture} from './tests/provao-revisao-fixture.mjs';
const lab=await iniciarRevisaoFixture();
try{console.log(JSON.stringify({url:lab.url,pinos:lab.pinos}));process.stdin.resume();await once(process.stdin,'end')}
finally{await lab.fechar()}
"""
MONITOR="""
window.__writes=0;window.__qaParsed=[];
const jsonReal=Response.prototype.json;
Response.prototype.json=function(...args){
 const origin=this.url;
 return jsonReal.apply(this,args).then(body=>{
  // Event after parse and the click-path microtasks, not a timer-based wait.
  setTimeout(()=>window.__qaParsed.push(origin),0);return body;
 });
};
for(const k of ['setItem','removeItem','clear']){
 const f=Storage.prototype[k];Storage.prototype[k]=function(...a){window.__writes++;return f.apply(this,a)};
}
"""
C101='provao-sp-2026-seed2602-serie1-principal-v1-d1-c101'
MODO='Bancada sintética'
GATES=('conteudoDisponivel','respostaDisponivel','estruturaVerificada','apoioVerificado','folhaDefinitiva',
       'direitosVerificados','qaHumana','treinoAtivo','pontuavel','publicado')

def ids(pg):
    return pg.locator('#resultados article[data-id]').evaluate_all("as=>as.map(a=>a.dataset.id)")

def aplicar(pg, esperado):
    pg.locator('#aplicar').press('Enter')
    expect(pg.locator('#quantidade')).to_contain_text(esperado)

def esperar_resultado(pg, esperado):
    expect(pg.locator('#quantidade')).to_contain_text(esperado)
    expect(pg.locator('#aplicar')).to_be_enabled()

def limpar(pg):
    pg.locator('#limpar').press('Enter')
    esperar_resultado(pg,'2.107 referência(s)')

def ficha(pg, ident, estado):
    alvo=pg.locator('#resultados article[data-id="'+ident+'"] a')
    expect(alvo).to_be_visible()
    alvo.press('Enter')
    pg.wait_for_url('**/#ficha/'+ident)
    expect(pg.locator('#detalhe')).to_be_visible()
    expect(pg.locator('#detalhe-titulo')).to_be_focused()
    expect(pg.locator('#ficha')).to_contain_text(ident)
    expect(pg.locator('#ficha .review-badge')).to_have_text(estado)
    assert pg.locator('#ficha [data-gate]').count()==len(GATES)
    for k in GATES: expect(pg.locator('#ficha [data-gate="'+k+'"]')).to_contain_text(': não')
    assert pg.locator('#ficha img,#ficha form,#ficha input,#ficha button').count()==0
    assert 'SENTINELA' not in pg.locator('#ficha').inner_text()
    assert 'fixture-alias' not in pg.locator('#ficha').inner_text()
    sem_estouro(pg)

def back(pg, ident):
    pg.go_back()
    expect(pg.locator('#lista')).to_be_visible()
    expect(pg.locator('#resultados article[data-id="'+ident+'"] a')).to_be_focused()

def percurso(pg, base, controle):
    pg.goto(base+'/')
    expect(pg.locator('.review-mode')).to_have_text(MODO)
    assert pg.locator('#resumo-etiquetas,input[name="codigoAssunto"],input[name="estadoEtiqueta"]').count()==0
    expect(pg.locator('#resumo')).to_contain_text('Candidatas simuladas retidas')
    expect(pg.locator('#resumo')).to_contain_text('Cadernos com projeção fictícia')
    expect(pg.locator('#resumo')).to_contain_text('2.107')
    esperar_resultado(pg,'2.107 referência(s)')
    assert len(ids(pg))==12 and len(set(ids(pg)))==12
    assert pg.locator('#resumo').get_by_text('6',exact=True).count()==1
    assert pg.locator('#resumo').get_by_text('2',exact=True).count()==1
    assert pg.locator('#resumo').get_by_text('0',exact=True).count()==1
    assert pg.get_by_text('Etiquetas editoriais privadas ainda não integram esta busca.',exact=False).count()==1
    sem_estouro(pg)
    pg.keyboard.press('Tab');expect(pg.locator('.skip-review')).to_be_focused()
    pg.keyboard.press('Enter');expect(pg.locator('#conteudo')).to_be_focused()
    assert pg.url==base+'/'
    # Paginação do DTO real, 12 exatos sem repetir e retorno à mesma ordem.
    primeira=ids(pg)
    pg.locator('#proxima').press('Enter')
    expect(pg.locator('#pagina')).to_have_text('Página 2')
    segunda=ids(pg)
    assert len(segunda)==12 and not set(primeira)&set(segunda)
    pg.locator('#anterior').press('Enter');expect(pg.locator('#pagina')).to_have_text('Página 1')
    assert ids(pg)==primeira
    # OR entre 2023/2026; AND com o estado. Cenário de projeção FICTÍCIA.
    pg.locator('input[name="edicao"][value="2023"]').check()
    pg.locator('input[name="edicao"][value="2026"]').check()
    pg.locator('input[name="estado"][value="candidata_privada_retida"]').check()
    aplicar(pg,'6 referência(s)')
    assert len(ids(pg))==6
    assert pg.locator('#resultados article[data-id*="2023"]').count()==3
    assert pg.locator('#resultados article[data-id*="2026"]').count()==3
    # ID canônico, filtro retido, Back real e retorno de foco.
    pg.locator('#f-cadernoId').select_option(C101)
    pg.locator('#termo').fill('Q01');aplicar(pg,'1 referência(s)')
    ident=C101+'-q01';assert ids(pg)==[ident]
    ficha(pg,ident,'Candidata privada retida')
    expect(pg.locator('#ficha')).to_contain_text('1 vínculo(s) declarado(s)')
    expect(pg.locator('#ficha')).to_contain_text('Não documentado')
    back(pg,ident)
    expect(pg.locator('#termo')).to_have_value('Q01')
    expect(pg.locator('#f-cadernoId')).to_have_value(C101)
    expect(pg.locator('input[name="edicao"][value="2023"]')).to_be_checked()
    expect(pg.locator('input[name="edicao"][value="2026"]')).to_be_checked()
    # Vazio real sem alargar o filtro.
    pg.locator('#termo').fill('xzz-sem-correspondencia-qa');aplicar(pg,'0 referência(s)')
    expect(pg.locator('#resultados')).to_contain_text('Nenhuma referência')
    expect(pg.locator('#f-cadernoId')).to_have_value(C101)
    expect(pg.locator('#termo')).to_have_value('xzz-sem-correspondencia-qa')
    limpar(pg)
    # Reserva e sem projeção são estados distintos; mídia 0 != null.
    pg.locator('input[name="estado"][value="reserva_privada"]').check()
    pg.locator('#f-cadernoId').select_option(C101)
    aplicar(pg,'45 referência(s)')
    ficha(pg,C101+'-q04','Reserva privada')
    expect(pg.locator('#ficha')).to_contain_text('0 vínculo(s) declarado(s)')
    pg.locator('#voltar').press('Enter');expect(pg.locator('#resultados article[data-id="'+C101+'-q04"] a')).to_be_focused()
    limpar(pg)
    pg.locator('input[name="estado"][value="consulta_sem_projecao"]').check()
    aplicar(pg,'2.012 referência(s)')
    sem=ids(pg)[0];ficha(pg,sem,'Referência sem projeção')
    expect(pg.locator('#ficha')).to_contain_text('Sem projeção de mídia')
    back(pg,sem)
    limpar(pg)
    # Consulta anterior retida enquanto navega à ficha: não pode
    # substituir detalhe/foco quando a resposta atrasada chegar.
    controle['segurar']=True
    pg.locator('#termo').fill('Q02')
    with pg.expect_request(lambda r:'/fixture/buscar?' in r.url and 'q=Q02' in r.url):
        pg.locator('#aplicar').press('Enter')
    expect(pg.locator('#status')).to_have_text('Buscando referências…')
    assert controle['retida'] is not None
    pg.evaluate("id=>location.hash='#ficha/'+id",C101+'-q02')
    expect(pg.locator('#detalhe-titulo')).to_be_focused()
    expect(pg.locator('#ficha')).to_contain_text(C101+'-q02')
    retida=controle.pop('retida');controle['retida']=None
    atrasada=retida.request.url
    retida.continue_()
    pg.wait_for_function("url=>window.__qaParsed.includes(url)",arg=atrasada)
    # Não há fallback para ID ausente ou versão inexistente, e o
    # resultado atrasado não toma a tela de volta.
    expect(pg.locator('#detalhe')).to_be_visible()
    expect(pg.locator('#lista')).to_be_hidden()
    expect(pg.locator('#ficha')).to_contain_text(C101+'-q02')
    expect(pg.locator('#detalhe-titulo')).to_be_focused()
    pg.evaluate("location.hash='#ficha/nao-existe'")
    expect(pg.locator('#detalhe-titulo')).to_have_text('Ficha indisponível')
    expect(pg.locator('#ficha')).to_contain_text('Nenhuma referência foi substituída')
    assert pg.locator('#ficha [data-gate]').count()==0
    pg.locator('#voltar').press('Enter')
    expect(pg.locator('#lista')).to_be_visible()
    expect(pg.locator('#aplicar')).to_be_enabled()
    # Falha de transporte da consulta: nenhum dado antigo substitui.
    controle['falhar']=True
    pg.locator('#termo').fill('Matemática');pg.locator('#aplicar').press('Enter')
    expect(pg.locator('#status')).to_contain_text('Não foi possível abrir esta fotografia')
    assert ids(pg)==[] and pg.locator('#proxima').is_disabled()
    expect(pg.locator('#termo')).to_have_value('Matemática')
    limpar(pg);assert len(ids(pg))==12
    assert pg.evaluate('window.__writes')==0
    assert pg.evaluate('Object.keys(localStorage).length+Object.keys(sessionStorage).length')==0
    sem_estouro(pg)

if __name__=='__main__':
    proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH],cwd=ROOT,
      stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        if not select.select([proc.stdout],[],[],20)[0]:raise RuntimeError('Fixture não iniciou')
        line=proc.stdout.readline()
        if not line:raise RuntimeError('Fixture interrompida, verificar pinos')
        f=json.loads(line);base=f['url'];assert f['pinos']==12 and base.startswith('http://127.0.0.1:')
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
            try:
                for largura in (320,390,640,768,1280):
                    controle={'segurar':False,'retida':None,'falhar':False};erros=[];reqs=[];externos=[]
                    ctx=browser.new_context(viewport=dict(width=largura,height=844),
                        is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
                    ctx.add_init_script(MONITOR)
                    def route(r):
                        if not r.request.url.startswith(base+'/'):
                            externos.append(r.request.url);r.abort();return
                        if '/fixture/buscar?' in r.request.url:
                            if controle['segurar']:
                                controle['segurar']=False;controle['retida']=r;return
                            if controle['falhar']:
                                controle['falhar']=False;r.abort();return
                        r.continue_()
                    ctx.route('**/*',route)
                    pg=ctx.new_page();pg.set_default_timeout(10000)
                    pg.on('pageerror',lambda e:erros.append(str(e)))
                    pg.on('request',lambda r:reqs.append((r.url,r.method)))
                    try:
                        percurso(pg,base,controle)
                        assert not erros,erros
                        assert not externos,externos
                        assert all(u.startswith(base+'/') and m=='GET' for u,m in reqs),reqs
                        print('Revisão fixture',largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True);raise
                    finally:
                        if controle.get('retida') is not None:
                            try:controle['retida'].abort()
                            except Error: pass  # cleanup de rota de teste já encerrada
                        ctx.close()
            finally:browser.close()
    finally:
        if proc.stdin:proc.stdin.close()
        try:proc.wait(timeout=10)
        except subprocess.TimeoutExpired:proc.terminate();proc.wait(timeout=5)
