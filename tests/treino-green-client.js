// Controller montado apenas pelo boot injetado da bancada QA.
// Assets e componentes visuais green reais; não chama record()/state.run.
import {$,safe,frame,home,action,link,icon,mascot,kicker} from './ui.js';

let montada=false;
export function montarTreinoFixture({planejado=false}={}){
if(typeof planejado!=='boolean')throw new TypeError('Modo de treino inválido');
if(montada)throw new TypeError('Controller de fixture já montado');
montada=true;
const main=$('main'),prefixo='/v1/local/treino/';
const voltarPlano=(t='Voltar ao plano semanal')=>'<a class="btn outline" href="/#planejar">'+t+icon('list-checks')+'</a>';
let vista=null,rascunho=null,pendente=null,resultado=null,treinoConhecido=null,confirmacaoPropria=null;
let erro='',ocupado=false,incerto=false,reconciliado=false,seq=0,refreshPendente=false;
// Estado visual efêmero do motivo, nunca uma segunda fonte de progresso.
let motivoUi=null,puloOrigem=null;
const motivoPermitido='nao-estudei-conteudo';
const rota=()=>location.hash.slice(1)||'inicio';
const mesmo=(a,b)=>a&&b&&['id','versao','ocorrencia','recibo'].every(k=>a[k]===b[k]);
const terminalMesmo=(a,b)=>a&&b&&a.recibo===b.recibo&&a.posicao===b.posicao;
function motivoRefAtual(){
 const t=vista?.treino,u=vista?.ultimoTerminal;
 // Só a fotografia confirmada da última posição, sem questão seguinte aberta.
 if(rota()!=='diagnostico'||vista?.atividade||!t||u?.tipo!=='pulo'||
    t.cursor!==u.posicao+1||!u.item||typeof u.recibo!=='string')return null;
 return {treinoId:t.treinoId,posicao:u.posicao,recibo:u.recibo,
  item:{id:u.item.id,versao:u.item.versao,ocorrencia:u.item.ocorrencia}};
}
const mesmoMotivo=(a,b)=>a&&b&&['treinoId','posicao','recibo'].every(k=>a[k]===b[k])&&
 ['id','versao','ocorrencia'].every(k=>a.item[k]===b.item[k]);
const camposExatos=(v,ks)=>v&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
function situacaoMotivo(v,gravar){
 if(!gravar&&camposExatos(v,['fixture','situacao'])&&v.situacao==='sem_registro_de_motivo')return 'ausente';
 if(camposExatos(v,['fixture','situacao','motivo'])&&v.motivo===motivoPermitido&&
   (gravar?['registrada','repetida'].includes(v.situacao):v.situacao==='confirmado'))return 'confirmado';
 throw new Error('Motivo não confirmado');
}
class Falha extends Error{constructor(status){super('Pedido indisponível');this.status=status}}
async function pedir(acao,corpo){
 const r=await fetch(prefixo+acao,{method:'POST',headers:{'Content-Type':'application/json'},
   cache:'no-store',body:JSON.stringify(corpo)});
 if(!r.ok)throw new Falha(r.status);
 const v=await r.json();
 if(v.fixture!==true)throw new Error('Resposta fora da bancada');
 return v;
}
function ir(r){if(rota()===r)carregar();else location.hash=r}
function registrar(v){
 vista=v;
 if(v.treino)treinoConhecido=v.treino.treinoId;
 if(confirmacaoPropria&&v.treino?.treinoId!==confirmacaoPropria.treinoId)confirmacaoPropria=null;
 if(rascunho&&!mesmo(rascunho,v.atividade))rascunho=null;
 if(pendente){
  if(v.treino?.treinoId!==pendente.treinoId){pendente=null;incerto=false;reconciliado=false}
  else if(incerto){
   const aberta=v.treino.cursor===pendente.posicao&&v.atividade?.recibo===pendente.recibo;
   const terminal=v.ultimoTerminal?.posicao===pendente.posicao&&v.ultimoTerminal?.recibo===pendente.recibo&&
     v.ultimoTerminal.tipo===pendente.tipo;
   reconciliado=aberta||terminal;
   if(!reconciliado){pendente=null;incerto=false}
  }
 }
 if(resultado&&!terminalMesmo(resultado,v.ultimoTerminal))resultado=null;
 if(motivoUi&&!mesmoMotivo(motivoUi.ref,motivoRefAtual()))motivoUi=null;
}
async function lerSituacao(){
 let v=await pedir('retomar',{});
 // Sessão concluída só por referência exata ainda presente em RAM.
 if(v.situacao==='sem_ativa'&&treinoConhecido&&rota()!=='inicio'){
  v=await pedir('retomar',{treinoId:treinoConhecido});
 }
 return v;
}
async function carregar(){
 // A navegação durante envio só agenda uma leitura posterior. Não
 // iniciar readback concorrente que possa pintar uma fotografia antiga.
 if(ocupado){refreshPendente=true;++seq;return}
 const n=++seq;resultado=null;motivoUi=null;erro='';
 vista=null;pintar(false)
 try{
  const v=await lerSituacao();
  if(n!==seq)return;
  registrar(v);
  if(pendente&&incerto)erro='Situação consultada. Só o reenvio da mesma operação confirma aquele envio.';
 }catch{if(n===seq){vista=null;erro='Não foi possível consultar o treino. Tente consultar novamente.'}}
 if(n===seq)pintar();
}
function comecarAcao(){
 // Invalidar toda leitura anterior ao gesto, mesmo sem troca de hash.
 ++seq;ocupado=true;erro='';pintar(false);
}
async function encerrarAcao({destino=null,focoTerminal=false,focoMotivo=false}={}){
 const recarregar=refreshPendente;refreshPendente=false;ocupado=false;
 if(recarregar){await carregar();return}
 if(destino){ir(destino);return}
 pintar();
 if(focoTerminal)$('#resultado-terminal')?.focus();
 if(focoMotivo)$('#motivo-estado')?.focus({preventScroll:true});
}
function moldura(){
 frame(rota()==='inicio'?'inicio':rota()==='progresso'?'progresso':rota()==='painel'?'painel':'diagnostico');
 // Esta bancada cobre só a jornada de estudo. Não oferecer funções
 // de demo/consulta/redação/aulas/Miolo que não operam neste contrato.
 if(rota()==='inicio'){
   $('header nav')?.remove();$('header .menu')?.remove();
 }else{
   document.querySelectorAll('header nav a').forEach(a=>{
    if(!['#painel','#progresso'].includes(a.getAttribute('href')))a.remove();
   });
   if(planejado)$('header nav')?.insertAdjacentHTML('beforeend','<a href="/#planejar">'+icon('list-checks')+'Planejar</a>');
   $('header [data-act="tutor"]')?.remove();
 }
 $('footer span').textContent='Bancada privada de QA · Exemplos sintéticos';
 document.querySelectorAll('footer a').forEach(a=>{
  if(!['#inicio','#progresso'].includes(a.getAttribute('href')))a.remove();
  else if(a.getAttribute('href')==='#progresso')a.textContent='Progresso da bancada';
 });
 document.title='Prepara · Bancada de treino';
}
const aviso=()=>'<p class="fine">Exercícios sintéticos de teste · Sem conta real. Nenhuma questão oficial. Dicas ainda não disponíveis. Motivo do pulo é opcional.</p>';
const alerta=()=>erro?'<div class="talk review" role="alert">'+mascot+'<p>'+safe(erro)+'</p></div>':'';
const aguardando=()=>ocupado?'<p role="status">Conferindo…</p>':'';
const lerBtn=()=>action('situacao','Conferir situação','rotate-ccw','outline');
const retryBtn=()=>pendente&&incerto&&reconciliado?action('retry','Reenviar a mesma confirmação','check','outline'):'';
function progresso(t){
 return '<div class="track" role="progressbar" aria-label="Atividades concluídas" aria-valuemin="0" aria-valuenow="'+t.cursor+'" aria-valuemax="'+t.total+'">'+
  Array.from({length:t.total},(_,i)=>'<span class="'+(i<t.cursor?'complete':i===t.cursor?'now':'')+'"></span>').join('')+'</div>';
}
function resumo(t){
 const r=t.resumo;
 return '<section class="panel" aria-label="Resumo do treino">'+kicker('Resumo confirmado','chart-no-axes-column')+
 '<div class="row"><strong>'+r.respondidas+' respostas</strong><strong>'+r.puladas+' pulos</strong><strong>'+r.acertos+' acertos</strong><strong>'+r.erros+' erros</strong><strong>'+r.semCorrecao+' sem correção</strong></div><p class="fine">'+
 t.cursor+' de '+t.total+' atividades concluídas · '+t.segundosRestantes+' segundos estimados restantes</p>'+
 (planejado?'<p class="fine">Bloco sintético congelado · objetivo '+safe(t.plano.prova)+' · '+t.plano.segundos/60+' min planejados. Não é uma prova oficial.</p>':'')+'</section>';
}
function entrada(){
 // A hero e imagem são as do green; adaptar somente as frases/ações do
 // recorte (home original promete oito exemplos e ajuda que aqui não existem).
 main.innerHTML=home(false);
 main.querySelectorAll('.strip,.method,.deep,.end').forEach(e=>e.remove());
 $('.hero h1').innerHTML='Experimente<br><em>um treino.</em>';
 $('.hero .copy p').textContent=planejado?'Atividades sintéticas do bloco confirmado no seu plano, com progresso desta sessão de teste.':'Três questões de exemplo nesta bancada, com progresso confirmado pela sessão de teste.';
 $('.hero .fine').textContent='Bancada privada · Exercícios sintéticos · Sem cadastro';
 const row=$('.hero .copy .row');
 if(!vista)row.innerHTML=erro?lerBtn():'<p role="status">Consultando treino…</p>';
 else if(vista.treino?.estado==='ativo')row.innerHTML=link('diagnostico','Retomar estudo','arrow-right')+link('painel','Meu painel','house','plain');
 else row.innerHTML=planejado?voltarPlano('Planejar bloco de teste'):action('iniciar-A','Experimentar agora','arrow-right','primary');
 if(erro)row.insertAdjacentHTML('afterend',alerta());
 $('.hero .copy').insertAdjacentHTML('beforeend',aviso());
}
function paginaBase(c){
 main.innerHTML='<div class="wrap workspace"><div class="narrow">'+c+'</div></div>';
}
function blocoMotivo(){
 const ref=motivoRefAtual();if(!ref)return '';
 const estado=mesmoMotivo(motivoUi?.ref,ref)?motivoUi.estado:'desconhecido';
 const consultar=action('consultar-motivo','Consultar motivo do pulo','search','outline small');
 const fechar=action('fechar-motivo','Agora não','','plain small');
 let texto,acoes='',alerta=false;
 if(estado==='oferecido'||estado==='ausente'){
  texto=estado==='ausente'?'Ainda não há motivo registrado para este pulo.':'O pulo foi confirmado. Quer indicar um motivo?';
  texto+=' É opcional e não conta como erro.';
  acoes=action('motivo-nao-estudei','Ainda não estudei esse conteúdo','check','soft')+fechar;
 }else if(estado==='confirmado'){
  texto='Motivo registrado: Ainda não estudei esse conteúdo.';
  acoes=consultar;
 }else if(estado==='incerto'){
  texto='Não foi possível confirmar o motivo. Isso não altera o progresso. Consulte novamente ou siga.';
  acoes=consultar+fechar;alerta=true;
 }else if(estado==='consultando'||estado==='enviando'){
  texto='Conferindo o motivo…';
 }else{
  texto='O motivo é opcional. Você pode seguir ou consultar o motivo deste pulo.';
  acoes=consultar;
 }
 return '<section class="reviewBody" aria-label="Motivo opcional do pulo"><h3>Motivo opcional do pulo</h3>'+
  '<p id="motivo-estado" tabindex="-1" role="'+(alerta?'alert':'status')+'">'+texto+'</p>'+
  (acoes?'<div class="row">'+acoes+'</div>':'')+'</section>';
}
function fichaTerminal(t,u){
 let detalhe='';
 if(resultado&&terminalMesmo(resultado,u)){
  const c=resultado.correcao;
  const propria=confirmacaoPropria?.treinoId===t.treinoId&&terminalMesmo(confirmacaoPropria,u);
  const titulo=resultado.tipo==='pulo'?'Questão pulada':c?.acertou===true?
    (propria?'Acertou!':'Acerto registrado para a atividade'):
    c?.acertou===false?(propria?'Resposta incorreta':'Erro registrado para a atividade'):'Sem correção disponível';
  detalhe='<section class="feedback" aria-label="Resultado confirmado"><div class="talk '+(c?.acertou===false?'review':'')+'">'+mascot+
   '<div><h2 tabindex="-1" id="resultado-terminal">'+titulo+'</h2><p>'+
   (propria?'O mesmo envio foi confirmado.':'Resultado da atividade confirmado pelo recibo; não identifica qual envio venceu.')+
   ' A alternativa marcada e a explicação não são devolvidas nesta bancada.</p></div></div></section>';
 }
 return '<article class="panel question"><h1>Atividade concluída</h1><p>O resultado pode ser consultado sem abrir outra questão.</p>'+
  alerta()+detalhe+blocoMotivo()+'<div class="row">'+action('ver-terminal','Ver resultado','check','outline')+
  (t.estado==='ativo'?action('abrir','Próxima questão','arrow-right','primary'):link('progresso','Ver meu resultado','arrow-right'))+
  retryBtn()+link('painel','Pausar e sair','arrow-left','plain')+'</div></article>';
}
function questao(t,a){
 if(!Array.isArray(a.opcoes)||a.opcoes.length!==4||!a.opcoes.every((o,i)=>o.id==='ABCD'[i])){
  paginaBase('<h1>Atividade indisponível</h1>'+lerBtn());return;
 }
 const escolha=mesmo(rascunho,a)?rascunho.choice:null,travado=ocupado||incerto;
 const opcoes=a.opcoes.map(o=>'<label class="option"><input type="radio" name="choice" value="'+safe(o.id)+'" '+
  (escolha===o.id?'checked':'')+'><span>'+safe(o.id)+'</span>'+safe(o.texto)+'</label>').join('');
 paginaBase('<div class="between">'+link('painel','Pausar e sair','arrow-left','plain')+
  '<span class="fine">Treino de exemplo · '+(t.cursor+1)+' de '+t.total+'</span></div>'+progresso(t)+
  '<article class="panel question">'+kicker('Matemática · Exemplo','calculator')+
  '<h1>'+safe(a.enunciado)+'</h1><form id="answer-qa"><fieldset '+(travado?'disabled':'')+
  '><legend class="sr">Escolha uma alternativa</legend>'+opcoes+'</fieldset><p class="fine">Seleção é apenas rascunho até confirmar.</p><label class="fine"><input type="checkbox" id="chute-qa" '+(rascunho?.chute===true?'checked':'')+' '+(travado?'disabled':'')+'> Quero sinalizar que foi chute</label>'+
  '<div class="between actions">'+(travado?'':action('pular','Pular','arrow-right','plain'))+
  '<button class="btn primary" '+(escolha===null||travado?'disabled':'')+'>Conferir '+icon('check')+'</button></div></form>'+
  aguardando()+alerta()+(incerto?lerBtn()+retryBtn():'')+aviso()+'</article>');
}
function pintar(foco=true){
 moldura();
 if(rota()==='inicio')entrada();
 else if(!vista){
  paginaBase('<h1>Treino</h1>'+(erro?alerta()+lerBtn():'<p role="status">Consultando treino…</p>')+link('inicio','Voltar','arrow-left','plain')+aviso());
 }else if(!['painel','diagnostico','progresso','resultado'].includes(rota())){
  paginaBase('<h1>Função fora da bancada</h1>'+link('painel','Voltar ao painel')+aviso());
 }else if(!vista.treino){
  paginaBase('<h1>Nenhum treino ativo</h1><p>Você pode começar voluntariamente um treino de exemplo.</p>'+
    alerta()+(planejado?voltarPlano('Planejar bloco de teste'):action('iniciar-A','Começar treino','arrow-right','primary'))+aviso());
 }else{
  const t=vista.treino;
  if(rota()==='painel'||rota()==='progresso'||rota()==='resultado'){
   paginaBase('<h1>'+(rota()==='painel'?'Meu painel':'Meu progresso')+'</h1>'+resumo(t)+alerta()+
    '<div class="row">'+(t.estado==='ativo'?link('diagnostico','Retomar estudo'):
     (planejado?voltarPlano('Planejar outro bloco de teste'):action('iniciar-B','Começar outro treino','arrow-right','outline')))+
    (vista.ultimoTerminal?link('diagnostico','Consultar última atividade','arrow-right','plain'):'')+
    link('inicio','Voltar à entrada','arrow-left','plain')+(planejado&&t.estado==='ativo'?voltarPlano():'')+'</div>'+aviso());
  }else if(vista.atividade){questao(t,vista.atividade)}
  else{
   paginaBase(progresso(t)+(vista.ultimoTerminal?fichaTerminal(t,vista.ultimoTerminal):
    '<article class="panel"><h1>Treino pronto</h1>'+alerta()+action('abrir','Abrir questão','arrow-right','primary')+'</article>')+aviso());
  }
 }
 main.setAttribute('aria-busy',String(ocupado));
 if(ocupado)main.querySelectorAll('button').forEach(b=>{b.disabled=true});
 if(foco)main.focus({preventScroll:true});
}
async function abrirDentro(t){
 const r=await pedir('abrir',{treinoId:t.treinoId,posicao:t.cursor,operacao:crypto.randomUUID()});
 if(!['aberta','repetida','atividade_existente'].includes(r.situacao))throw new Error('Posição não vigente');
 pendente=null;incerto=false;reconciliado=false;resultado=null;motivoUi=null;puloOrigem=null;
 registrar(await lerSituacao());
}
async function abrir(){
 if(ocupado||!vista?.treino||vista.atividade||vista.treino.estado!=='ativo')return;
 const t=vista.treino;comecarAcao();
 try{await abrirDentro(t)}
 catch{erro='Não foi possível abrir a questão. Consulte a situação.'}
 await encerrarAcao();
}
async function iniciar(plano){
 if(planejado||ocupado||vista?.treino?.estado==='ativo')return;
 comecarAcao();
 try{
  const r=await pedir('iniciar',{operacao:crypto.randomUUID(),plano});
  if(!['iniciada','repetida','treino_existente'].includes(r.situacao))throw new Error('Treino não iniciado');
  treinoConhecido=r.treino.treinoId;pendente=null;rascunho=null;incerto=false;reconciliado=false;resultado=null;confirmacaoPropria=null;motivoUi=null;puloOrigem=null;
  registrar(await lerSituacao());
  // Começar é o gesto explícito de início. Se um treino já existia,
  // apenas retomar; não abrir uma etapa diferente automaticamente.
  if(!refreshPendente&&r.situacao==='iniciada'&&!vista.atividade&&vista.treino?.cursor===0)
   await abrirDentro(vista.treino);
  await encerrarAcao({destino:'diagnostico'});return;
 }catch{erro='Não foi possível iniciar. Confira a situação antes de tentar novamente.'}
 await encerrarAcao();
}
async function enviar(op){
 if(ocupado||!op)return;
 reconciliado=false;comecarAcao();
 let confirmada=false;
 try{
  const r=await pedir('terminar',op);
  if(!['confirmada','repetida'].includes(r.situacao)){
   // Outra operação ganhou. Consultar não atribui a vitória a este envio.
   incerto=true;erro='A atividade mudou. Confira a situação.';
  }else{
   confirmada=true;treinoConhecido=r.treino.treinoId;
   confirmacaoPropria={treinoId:op.treinoId,posicao:op.posicao,recibo:op.recibo};
   pendente=null;incerto=false;rascunho=null;
   registrar(await lerSituacao());
   // Não inferir a posição seguinte nem oferecer motivo antes do terminal
   // confirmado. O recibo/posição do pulo original deve continuar sendo o último.
   const ref=motivoRefAtual();
   if(!refreshPendente&&op.tipo==='pulo'&&mesmoMotivo(puloOrigem,ref)&&
     ['treinoId','posicao','recibo'].every(k=>ref[k]===op[k]))
    motivoUi={ref,estado:'oferecido'};
   if(op.tipo==='pulo')puloOrigem=null;
  }
 }catch{
  if(confirmada){
   vista=null;erro='Atividade confirmada. Não foi possível carregar a situação atual.';
  }else{
   // O 503 de QA pode chegar depois do commit: não avançar localmente.
   incerto=true;erro='Não foi possível confirmar. Confira a situação antes de reenviar.';
  }
 }
 await encerrarAcao({focoMotivo:motivoUi?.estado==='oferecido'});
}
async function consultarTerminal(){
 if(ocupado||!vista?.ultimoTerminal)return;
 const t=vista.treino,u=vista.ultimoTerminal;
 resultado=null;comecarAcao();
 try{
  const v=await pedir('terminal',{treinoId:t.treinoId,posicao:u.posicao,recibo:u.recibo});
  if(!terminalMesmo(v.terminal,u))throw new Error('Terminal alterado');
  if(!refreshPendente)resultado=v.terminal;
 }catch{if(!refreshPendente)erro='Resultado indisponível no momento.'}
 await encerrarAcao({focoTerminal:true});
}
async function agirMotivo(gravar){
 if(ocupado)return;
 const ref=motivoRefAtual();if(!ref)return;
 if(gravar&&(!mesmoMotivo(motivoUi?.ref,ref)||!['oferecido','ausente'].includes(motivoUi.estado)))return;
 // Corpo fechado: recibo/posição do pulo, nunca cursor novo, motivo junto da
 // resposta, operação adicional, identidade ou trio fornecido pelo cliente.
 const {treinoId,posicao,recibo}=ref,corpo={treinoId,posicao,recibo};
 motivoUi={ref,estado:gravar?'enviando':'consultando'};
 comecarAcao();
 try{
  if(gravar){
   situacaoMotivo(await pedir('motivo-pulo',{...corpo,motivo:motivoPermitido}),true);
   // Se a navegação mudou, não pintar motivo de outra atividade nem iniciar
   // leitura paralela. O próximo carregar relê o treino e o motivo sob gesto.
   if(refreshPendente||!mesmoMotivo(ref,motivoRefAtual())){
    await encerrarAcao();return;
   }
  }
  const lido=situacaoMotivo(await pedir('motivo-pulo/consultar',corpo),false);
  if(gravar&&lido!=='confirmado')throw new Error('Registro não confirmado');
  if(!refreshPendente&&mesmoMotivo(ref,motivoRefAtual()))motivoUi={ref,estado:lido};
 }catch{
  if(!refreshPendente&&mesmoMotivo(ref,motivoRefAtual()))motivoUi={ref,estado:'incerto'};
 }
 await encerrarAcao({focoMotivo:true});
}
function fecharMotivo(){
 const ref=motivoRefAtual();if(!ref||ocupado||!mesmoMotivo(ref,motivoUi?.ref))return;
 // Fechar só é um gesto de interface. Não gravar null, não avançar cursor.
 motivoUi={ref,estado:'fechado'};
 pintar(false);
 (main.querySelector('[data-act="abrir"]')||main.querySelector('a[href="#progresso"]'))?.focus({preventScroll:true});
}
document.addEventListener('change',e=>{
 if(ocupado||incerto||!vista?.atividade)return;
 const a=vista.atividade;
 if(e.target.id==='chute-qa'){
  if(mesmo(rascunho,a))rascunho.chute=e.target.checked;
  return;
 }
 if(e.target.name!=='choice')return;
 if(!a.opcoes.some(o=>o.id===e.target.value))return;
 rascunho={id:a.id,versao:a.versao,ocorrencia:a.ocorrencia,recibo:a.recibo,choice:e.target.value,chute:$('#chute-qa').checked};
 $('#answer-qa button.primary').disabled=false;
});
document.addEventListener('submit',e=>{
 if(e.target.id!=='answer-qa')return;
 e.preventDefault();
 const a=vista?.atividade,t=vista?.treino;
 if(ocupado||incerto||!mesmo(rascunho,a))return;
 pendente={treinoId:t.treinoId,posicao:t.cursor,recibo:a.recibo,operacao:crypto.randomUUID(),
  tipo:'resposta',alternativa:rascunho.choice,chute:rascunho.chute===true};
 enviar(pendente);
});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');
 if(!b||ocupado)return;
 switch(b.dataset.act){
  case 'iniciar-A':iniciar('A');break;
  case 'iniciar-B':iniciar('B');break;
  case 'abrir':abrir();break;
  case 'situacao':carregar();break;
  case 'retry':if(incerto&&reconciliado&&pendente)enviar(pendente);break;
  case 'ver-terminal':consultarTerminal();break;
  case 'consultar-motivo':agirMotivo(false);break;
  case 'motivo-nao-estudei':agirMotivo(true);break;
  case 'fechar-motivo':fecharMotivo();break;
  case 'pular':{
   const a=vista?.atividade,t=vista?.treino;
   if(!a||incerto)return;
   puloOrigem={treinoId:t.treinoId,posicao:t.cursor,recibo:a.recibo,
    item:{id:a.id,versao:a.versao,ocorrencia:a.ocorrencia}};
   pendente={treinoId:t.treinoId,posicao:t.cursor,recibo:a.recibo,operacao:crypto.randomUUID(),tipo:'pulo'};
   enviar(pendente);break;
  }
 }
});
window.addEventListener('hashchange',carregar);
carregar();
}
