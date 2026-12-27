// Uma aceitação real e focal da consulta local de imagens (somente operador).
// Uso: PREPARA_CHROMIUM=/usr/bin/chromium node tests/browser-banco-privado-imagens-local.mjs [/caminho/banco.sqlite3]
// Sem argumento usa a mesma fixture sintética do teste de API; com argumento, somente a base local autorizada.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {iniciarBancoPrivado} from '../servidor/banco-privado-local.mjs';

let arquivo=process.argv[2], executavel=process.env.PREPARA_CHROMIUM, dir=null;
if(!executavel)throw Error('Informe PREPARA_CHROMIUM.');
if(!arquivo){
 const {fixture}=await import('./banco-privado-imagens-fixture.mjs');
 dir=mkdtempSync(join(tmpdir(),'prepara-img-ui-'));arquivo=join(dir,'banco.sqlite3');
 const d=fixture({caminho:arquivo});d.close();chmodSync(arquivo,0o600);
}
const db=new DatabaseSync(arquivo,{readOnly:true});
let raster,solucao;
try{
 if(dir){raster={id:'q1'};solucao={id:'q1',alinea:'q1-a',rotulo:'a'};}
 else{
 raster=db.prepare("SELECT i.questao_id id FROM imagens i WHERE i.tipo='ENUNCIADO_RASTER_PRIVADO' AND i.publicado=0 AND i.treino=0 AND i.pontuavel=0 ORDER BY i.id LIMIT 1").get();
 solucao=db.prepare("SELECT i.questao_id id,i.alinea_id alinea,a.rotulo FROM imagens i JOIN alineas a ON a.id=i.alinea_id AND a.questao_id=i.questao_id WHERE i.tipo='SVG_AUTORAL_RESOLUCAO' AND i.publicado=0 AND i.treino=0 AND i.pontuavel=0 ORDER BY i.id LIMIT 1").get();
 assert.ok(raster&&solucao,'Banco precisa conter recorte e SVG autoral de alínea aprovados.');
 }
}finally{db.close();}
let lab,browser;
try{
 lab=await iniciarBancoPrivado({repo:fileURLToPath(new URL('../',import.meta.url)),arquivo,modo:'consulta-editorial-privada'});
 const base=new URL(lab.url).origin;
 const {chromium}=createRequire(import.meta.url)('playwright');
 browser=await chromium.launch({executablePath:executavel,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const erros=[],externas=[],pedidos=[];
 page.on('pageerror',()=>erros.push(true));
 page.on('request',r=>{
  if(!r.url().startsWith(base+'/')&&!r.url().startsWith('blob:'+base+'/'))externas.push(true);
  const u=new URL(r.url());
  if(u.pathname==='/api/banco-privado'&&u.searchParams.get('acao')==='imagem')
   pedidos.push({escopo:u.searchParams.get('escopo'),alinea:u.searchParams.get('alinea'),header:r.headers()['x-prepara-consulta'],method:r.method()});
 });
 await page.addInitScript(()=>{
  const criar=URL.createObjectURL.bind(URL),revogar=URL.revokeObjectURL.bind(URL);
  const vivos=new Set();window.__contagemVisual=()=>vivos.size;
  URL.createObjectURL=b=>{const u=criar(b);vivos.add(u);return u;};
  URL.revokeObjectURL=u=>{vivos.delete(u);return revogar(u);};
 });
 await page.goto(lab.url);
 const buscar=page.getByRole('searchbox',{name:'Buscar questões por metadados'});
 await page.getByRole('button',{name:'Abrir ficha'}).first().waitFor();
 const tamanho=await page.evaluate(()=>localStorage.length+sessionStorage.length);
 async function abrir(id){
  await buscar.fill(id);
  await page.getByRole('button',{name:'Buscar',exact:true}).click();
  await page.getByText('1 posição · 1–1 nesta página',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Abrir ficha'}).click();
 }
 assert.equal(pedidos.length,0);
 await abrir(raster.id);
 await page.getByText('Recorte visual privado do enunciado',{exact:false}).first().waitFor();
 await page.waitForFunction(()=>[...document.querySelectorAll('main figure img')].some(i=>i.complete&&i.naturalWidth>0&&i.src.startsWith('blob:')));
 assert.ok(pedidos.some(r=>r.escopo==='enunciado'&&r.method==='GET'&&r.header==='1'));
 assert.ok(!pedidos.some(r=>r.escopo==='resolucao'));
 assert.ok((await page.locator('main figure img').first().getAttribute('alt')).length>0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.getByRole('button',{name:'Voltar aos resultados'}).click();
 assert.equal(await page.evaluate(()=>window.__contagemVisual()),0);
 assert.equal(await page.locator('main figure img').count(),0);
 await abrir(solucao.id);
 const alinea=page.locator('section.panel.stack').filter({has:page.getByRole('heading',{name:'Alínea '+solucao.rotulo,exact:true})});
 await alinea.waitFor();
 assert.ok(!pedidos.some(r=>r.escopo==='resolucao'));
 await alinea.getByRole('button',{name:'Mostrar resolução / erro comum'}).click();
 const figura=alinea.locator('figure').filter({hasText:'Esquema autoral de resolução'});
 await figura.locator('img').waitFor();
 await page.waitForFunction(()=>[...document.querySelectorAll('main figure img')].some(i=>i.complete&&i.naturalWidth>0&&i.closest('figure')?.textContent.includes('Esquema autoral de resolução')));
 assert.ok(pedidos.some(r=>r.escopo==='resolucao'&&r.alinea===solucao.alinea&&r.method==='GET'&&r.header==='1'));
 assert.ok(pedidos.filter(r=>r.escopo==='resolucao').every(r=>r.alinea===solucao.alinea));
 // Sair da rota também revoga toda URL de objeto; nenhuma resposta ou nota persiste.
 await page.locator('header a[href="#painel"]').click();
 await page.waitForFunction(()=>window.__contagemVisual()===0);
 assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),tamanho);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(erros,[]);assert.deepEqual(externas,[]);
 console.log('Consulta local: recorte visual, SVG de alínea após gesto e revogação ao voltar/sair — GO.');
}finally{await browser?.close();await lab?.fechar();if(dir)rmSync(dir,{recursive:true,force:true});}
