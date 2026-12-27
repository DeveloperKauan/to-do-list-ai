"""Aceite físico das etiquetas opt-in, projeção sintética exclusivamente; não atribuição editorial."""
import json
import os
import select
import subprocess
from playwright.sync_api import sync_playwright,expect
from browser_provao_revisao_fixture import ROOT,MONITOR,C101,ids,aplicar,esperar_resultado,limpar,ficha,back
from browser_acervo_publico import sem_estouro

LAUNCH="""
import {once} from 'node:events';
import {iniciarRevisaoFixture} from './tests/provao-revisao-fixture.mjs';
const lab=await iniciarRevisaoFixture(true);
try{console.log(JSON.stringify({url:lab.url,pinos:lab.pinos}));process.stdin.resume();await once(process.stdin,'end')}
finally{await lab.fechar()}
"""
C011='provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011'


def selecionar(pg,nome,valor):
    pg.locator('input[name="'+nome+'"][value="'+valor+'"]').check()


def percurso(pg,base):
    pg.goto(base+'/');esperar_resultado(pg,'2.107 referência(s)')
    expect(pg.locator('#resumo-etiquetas')).to_contain_text('7 registros simulados')
    expect(pg.locator('#resumo-etiquetas')).to_contain_text('5 em candidatas fictícias')
    expect(pg.locator('#resumo-etiquetas')).to_contain_text('2 fora do recorte')
    expect(pg.locator('#resumo-etiquetas')).to_contain_text('Nenhuma revisão verificada ou etiqueta real.')
    expect(pg.locator('#aviso-etiquetas')).to_contain_text('Não representam cobertura real')
    assert pg.locator('input[name="codigoAssunto"]').count()==4
    sem_estouro(pg)
    # Multi-código OR deduplica posição; AND edição; facetas e etiquetas novas
    # não substituem assunto original nem status da candidata.
    selecionar(pg,'codigoAssunto','lp.compreensao-textual')
    selecionar(pg,'codigoAssunto','lp.generos-discursivos')
    aplicar(pg,'2 referência(s)')
    assert set(ids(pg))=={C101+'-q01',C011+'-q01'}
    selecionar(pg,'edicao','2026');aplicar(pg,'1 referência(s)')
    assert ids(pg)==[C101+'-q01']
    ficha(pg,C101+'-q01','Candidata privada retida')
    expect(pg.locator('#ficha')).to_contain_text('Tirinha')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Sugestão pendente')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Compreensão textual')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Gêneros discursivos')
    back(pg,C101+'-q01')
    expect(pg.locator('input[name="codigoAssunto"][value="lp.compreensao-textual"]')).to_be_checked()
    expect(pg.locator('input[name="codigoAssunto"][value="lp.generos-discursivos"]')).to_be_checked()
    expect(pg.locator('input[name="edicao"][value="2026"]')).to_be_checked()
    limpar(pg)
    selecionar(pg,'estadoEtiqueta','revisao_editorial_declarada');aplicar(pg,'1 referência(s)')
    assert ids(pg)==[C101+'-q02'];ficha(pg,C101+'-q02','Candidata privada retida')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Revisão declarada, não verificada')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('revisão verificada: não')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('publicável: não')
    assert 'rev-f1c7' not in pg.locator('#ficha').inner_text() and 'seloVinculo' not in pg.locator('#ficha').inner_text()
    back(pg,C101+'-q02');limpar(pg)
    selecionar(pg,'estadoEtiqueta','retida');aplicar(pg,'1 referência(s)')
    ficha(pg,C101+'-q03','Candidata privada retida')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Etiqueta retida')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Nenhuma etiqueta aplicada')
    back(pg,C101+'-q03');limpar(pg)
    selecionar(pg,'estadoEtiqueta','sem_registro');aplicar(pg,'1 referência(s)')
    ficha(pg,C011+'-q03','Candidata privada retida')
    expect(pg.locator('#ficha')).to_contain_text('Não documentado')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Sem registro de etiqueta')
    back(pg,C011+'-q03');limpar(pg)
    selecionar(pg,'codigoAssunto','lit.analise-literaria')
    selecionar(pg,'estado','reserva_privada');aplicar(pg,'0 referência(s)')
    assert ids(pg)==[]
    expect(pg.locator('input[name="codigoAssunto"][value="lit.analise-literaria"]')).to_be_checked()
    limpar(pg)
    selecionar(pg,'estadoEtiqueta','nao_aplicada_neste_recorte')
    selecionar(pg,'estado','reserva_privada')
    pg.locator('#f-cadernoId').select_option(C011);pg.locator('#termo').fill('Q04');aplicar(pg,'1 referência(s)')
    ficha(pg,C011+'-q04','Reserva privada')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Não aplicada neste recorte')
    assert pg.locator('#ficha-etiquetas li').count()==0
    back(pg,C011+'-q04');limpar(pg)
    selecionar(pg,'estadoEtiqueta','nao_aplicada_neste_recorte')
    selecionar(pg,'estado','consulta_sem_projecao');aplicar(pg,'2.012 referência(s)')
    x=ids(pg)[0];ficha(pg,x,'Referência sem projeção')
    expect(pg.locator('#ficha-etiquetas')).to_contain_text('Não aplicada neste recorte')
    assert pg.locator('#ficha-etiquetas li').count()==0
    back(pg,x);sem_estouro(pg)
    assert pg.evaluate('window.__writes')==0
    assert pg.evaluate('Object.keys(localStorage).length+Object.keys(sessionStorage).length')==0


if __name__=='__main__':
    proc=subprocess.Popen(['node','--input-type=module','-e',LAUNCH],cwd=ROOT,stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        if not select.select([proc.stdout],[],[],20)[0]:raise RuntimeError('Fixture não iniciou')
        line=proc.stdout.readline()
        if not line:raise RuntimeError('Fixture interrompida, verificar pinos')
        f=json.loads(line);base=f['url'];assert f['pinos']==12 and base.startswith('http://127.0.0.1:')
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv('PREPARA_BROWSER'),args=['--disable-dev-shm-usage'])
            try:
                for largura in (320,390,640,768,1280):
                    erros=[];reqs=[];externos=[]
                    ctx=browser.new_context(viewport=dict(width=largura,height=844),
                        is_mobile=largura<=390,has_touch=largura<=390,reduced_motion='reduce')
                    ctx.add_init_script(MONITOR)
                    def route(r):
                        if not r.request.url.startswith(base+'/'):externos.append(r.request.url);r.abort()
                        else:r.continue_()
                    ctx.route('**/*',route)
                    pg=ctx.new_page();pg.set_default_timeout(10000)
                    pg.on('pageerror',lambda e:erros.append(str(e)))
                    pg.on('request',lambda r:reqs.append((r.url,r.method)))
                    try:
                        percurso(pg,base)
                        assert not erros,erros
                        assert not externos,externos
                        assert all(u.startswith(base+'/') and m=='GET' for u,m in reqs),reqs
                        print('Etiquetas fictícias',largura,'ok',flush=True)
                    except Exception:
                        print('Falhou',largura,pg.url.split('#')[-1],erros,flush=True);raise
                    finally:ctx.close()
            finally:browser.close()
    finally:
        if proc.stdin:proc.stdin.close()
        try:proc.wait(timeout=10)
        except subprocess.TimeoutExpired:proc.terminate();proc.wait(timeout=5)
