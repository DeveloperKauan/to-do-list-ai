// Aceitação focal da UI com Worker, D1 e JWT de QA reais do harness local.
// PREPARA_QA_WORKER_ROOT=<work 87956> PREPARA_QA_TOOLCHAIN=<package.json> PREPARA_CHROMIUM=<executable> node tests/browser-conta-green-workerd.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {iniciarContaGreenWorkerd} from './conta-green-workerd-fixture.mjs';
const repo=fileURLToPath(new URL('../',import.meta.url)),workerRoot=process.env.PREPARA_QA_WORKER_ROOT,toolchain=process.env.PREPARA_QA_TOOLCHAIN,executavel=process.env.PREPARA_CHROMIUM;
if(!workerRoot||!toolchain||!executavel)throw Error('Informe os três caminhos de QA; nenhum serviço real é usado.');
let lab,browser;
const LOCAL='prepara-convidado-v3:questoes';
try{
 lab=await iniciarContaGreenWorkerd({repo,workerRoot,toolchain,modo:'somente-qa-conta-green-workerd'});
 const {chromium}=createRequire(import.meta.url)('playwright');
 browser=await chromium.launch({executablePath:executavel,headless:true,args:['--no-sandbox']});
 const erros=[], externas=[],base=new URL(lab.url).origin;
 async function novo(){
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
  p.on('pageerror',()=>erros.push(true));p.on('request',r=>{if(!r.url().startsWith(base+'/'))externas.push(true);});
  await p.goto(lab.url);
  await p.getByRole('button',{name:'Ativar acesso QA neste navegador'}).waitFor();
  return {ctx,p};
 }
 const A=await novo(),p=A.p;
 const card=p.locator('[data-conta-qa]');
 const local=()=>p.evaluate(k=>localStorage.getItem(k),LOCAL);
 // A prática convidada é a tela já existente, não uma gravação fabricada pelo test.
 await p.getByRole('link',{name:'Praticar como convidado · Bancada fictícia'}).click();
 const ficha=p.locator('article').filter({has:p.getByRole('heading',{name:'Horta · divisão em grupos',exact:true})});
 await ficha.getByRole('button',{name:'Ver exemplo'}).click();
 await p.getByRole('button',{name:'Começar ou retomar este exemplo'}).click();
 await p.locator('label.option').filter({has:p.locator('input[name="guest-choice"][value="E"]')}).click();
 await p.getByRole('button',{name:'Pausar e voltar ao painel'}).click();
 await card.getByRole('button',{name:'Ativar acesso QA neste navegador'}).waitFor();
 const bruto=await local();assert.ok(bruto);const foto=JSON.parse(bruto);
 assert.equal(foto.rascunhos.length,1);assert.equal(foto.rascunhos[0].escolha,'E');
 assert.ok(!lab.diagnostico().chamadas.some(x=>['progress/import','progress/save','progress/complete'].includes(x.rota)));
 await card.getByRole('button',{name:'Ativar acesso QA neste navegador'}).click();
 await card.getByText('Não há rascunho ativo nesta leitura confirmada da conta de teste.',{exact:true}).waitFor();
 assert.equal(await local(),bruto);
 // Renovação exige expiração real (opcional, uma vez, não relógio simulado).
 if(process.env.PREPARA_QA_TEST_RENOVAR==='1')await new Promise(ok=>setTimeout(ok,61000));
 const seletor=card.locator('[data-conta-selecao]');
 await seletor.selectOption(String(foto.rascunhos[0].tentativa));
 await card.getByRole('button',{name:'Confirmar cópia para conta QA'}).click();
 await card.getByText('Cópia confirmada na conta de teste. O progresso deste navegador permanece intacto.',{exact:true}).waitFor();
 assert.equal(await local(),bruto);
 assert.equal(lab.diagnostico().chamadas.filter(x=>x.rota==='progress/import'&&x.status===200).length,1);
 // Outra admissão do MESMO titular sintético, em contexto isolado.
 const B=await novo(),q=B.p,cardB=q.locator('[data-conta-qa]');
 await cardB.getByRole('button',{name:'Ativar acesso QA neste navegador'}).click();
 await cardB.getByRole('button',{name:'Retomar estudo da conta'}).waitFor();
 assert.equal(await q.evaluate(k=>localStorage.getItem(k),LOCAL),null);
 await card.getByRole('button',{name:'Retomar estudo da conta'}).click();
 await card.locator('input[name="conta-qa-choice"][value="E"]:checked').waitFor();
 await cardB.getByRole('button',{name:'Retomar estudo da conta'}).click();
 await cardB.locator('input[name="conta-qa-choice"][value="E"]:checked').waitFor();
 await cardB.locator('label.option').filter({has:cardB.locator('input[name="conta-qa-choice"][value="B"]')}).click();
 await cardB.getByRole('button',{name:'Salvar na conta QA'}).click();
 await cardB.getByText('Rascunho salvo e confirmado na conta de teste.',{exact:true}).waitFor();
 // Tentativa de salvar a foto anterior no outro dispositivo: releitura, sem mutação.
 await card.locator('label.option').filter({has:card.locator('input[name="conta-qa-choice"][value="A"]')}).click();
 await card.getByRole('button',{name:'Salvar na conta QA'}).click();
 await card.getByText('A conta mudou. Nenhuma nova escrita foi feita. Retome o estado lido e confirme novamente.',{exact:true}).waitFor();
 assert.equal(lab.diagnostico().chamadas.filter(x=>x.rota==='progress/save'&&x.status===200).length,1);
 await cardB.getByRole('button',{name:'Concluir resposta na conta QA'}).click();
 await cardB.getByText('Resposta registrada e confirmada na conta de teste. Sem pontuação.',{exact:true}).waitFor();
 await card.getByRole('button',{name:'Verificar conta'}).click();
 await card.getByText('Não há rascunho ativo nesta leitura confirmada da conta de teste.',{exact:true}).waitFor();
 await card.getByRole('button',{name:'Consultar histórico da conta QA'}).click();
 await card.getByRole('heading',{name:'Histórico declarado da conta QA'}).waitFor();
 assert.ok(await card.getByText('Horta · divisão em grupos · Alternativa B',{exact:false}).count());
 assert.equal(await local(),bruto);
 // Negativo com cookie sintético revogado (sem imprimir nem compartilhar o valor).
 const stale=(await B.ctx.cookies()).find(x=>x.name==='__Host-prepara-qa-grant');
 assert.ok(stale?.httpOnly&&stale.secure);
 await cardB.getByRole('button',{name:'Revogar acesso deste aparelho QA'}).click();
 await cardB.getByRole('button',{name:'Ativar acesso QA neste navegador'}).waitFor();
 await B.ctx.addCookies([stale]);
 await cardB.getByRole('button',{name:'Verificar conta'}).click();
 await cardB.getByText('Acesso não confirmado. Nenhum progresso foi inferido.',{exact:true}).waitFor();
 assert.equal(await cardB.getByRole('button',{name:'Retomar estudo da conta'}).count(),0);
 assert.equal(await cardB.getByRole('button',{name:'Confirmar cópia para conta QA'}).count(),0);
 await card.getByRole('button',{name:'Consultar histórico da conta QA'}).click();
 await card.getByRole('heading',{name:'Histórico declarado da conta QA'}).waitFor();
 assert.equal(await local(),bruto);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(erros,[]);assert.deepEqual(externas,[]);
 assert.equal(lab.diagnostico().egress,0);
 console.log('Workerd QA: cópia consentida/declarada, retomada em outro dispositivo, conflito sem sobrescrita, conclusão, histórico e revogação local — GO.');
}finally{await browser?.close();await lab?.fechar();}
