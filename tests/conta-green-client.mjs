// Montagem opt-in no Painel verde. Conta sintética de QA em Workerd, não login real.
import {criarControleContaGreenQa,chaveLocal} from './conta-green-sync-controller.mjs';
import {criarTransporteContaQa} from './conta-green-sync-transport.mjs';
import {bancoConvidadoFixture} from './banco-convidado-fixture.mjs';
import {GUARD_KEY} from '../pesquisa/cloudflare-conta-transicao-fixture/controller-v2.mjs';
const safe=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const btn=(acao,texto,disabled=false,tipo='outline')=>'<button type="button" class="btn '+tipo+' small" data-conta-acao="'+acao+'" '+(disabled?'disabled':'')+'>'+texto+'</button>';
const statusText={
 rever:'Verifique o estado da conta de teste antes de continuar.',
 admissao_confirmada:'Acesso de teste confirmado nesta leitura.',
 sem_concessao_corrente:'Nenhuma concessão foi apresentada nesta leitura. O progresso local não é uma conta.',
 acesso_nao_confirmado_403:'Acesso não confirmado. Não podemos inferir que a conta esteja vazia.',
 sem_coordenacao:'Este navegador não permite coordenar a sessão de teste entre abas.',
 transicao_inconclusiva:'Uma mudança anterior de acesso não foi confirmada. Não tente novamente nesta sessão.',
 ocupado:'Outra aba está verificando o acesso. Verifique novamente.',
 indisponivel:'Consulta de conta de teste indisponível.'
};
export function desenharContaGreenQa(v){
 const b=v.ocupado;
 let html='<h2 id="conta-qa-titulo">Conta de teste · Retomar estudo</h2><p class="fine">Bancada privada: sessão e questões fictícias. O progresso da conta fica separado do que está neste navegador. Não há nota, cadastro real ou correção.</p>'+
 '<p role="status" data-conta-status>'+safe(v.mensagem||(b?'Consultando conta de teste…':statusText[v.status]||'Verificação em andamento.'))+'</p>';
 html+='<div class="row">'+btn('verificar','Verificar conta',b,'plain');
 if(v.status==='sem_concessao_corrente')html+=btn('ativar','Ativar acesso QA neste navegador',b,'primary');
 if(v.status==='admissao_confirmada')html+=btn('revogar','Revogar acesso deste aparelho QA',b,'plain');
 html+='</div>';
 if(v.status!=='admissao_confirmada'||!v.remoto)return html;
 const d=v.remoto.rascunho,q=v.questao;
 if(d){
  html+='<p class="fine">Rascunho confirmado nesta leitura da conta.</p>';
  if(!q)html+='<p>Há um rascunho, mas o material da tentativa não está disponível nesta bancada. Não será substituído por outro.</p>';
  else{
   html+='<h3>'+safe(q.titulo)+'</h3><p>'+safe(d.escolha===null?'Nenhuma alternativa registrada.':'Alternativa '+d.escolha+' registrada na conta.')+'</p>';
   if(!v.aberto)html+=btn('retomar','Retomar estudo da conta',b,'primary');
   else{
    const editado=v.editado,sujo=JSON.stringify(editado)!==JSON.stringify(d);
    html+='<section class="question stack" aria-label="Prática fictícia da conta"><p>'+safe(q.enunciado)+'</p><fieldset><legend>Escolha uma alternativa</legend>'+
     q.opcoes.map(o=>'<label class="option"><input type="radio" name="conta-qa-choice" value="'+safe(o.id)+'" '+(editado.escolha===o.id?'checked ':'')+(b?'disabled':'')+'><span>'+safe(o.id)+'</span>'+safe(o.texto)+'</label>').join('')+
     '</fieldset>'+(v.dicaTexto?'<p class="talk" role="status">'+safe(v.dicaTexto)+'</p>':'')+
     '<p class="fine">'+(sujo?'Alterações nesta tela ainda não foram salvas.':'Esta escolha corresponde ao último rascunho confirmado.')+'</p><div class="row">'+
     btn('dica','Ver dica',b)+btn('salvar','Salvar na conta QA',b||!sujo,'primary')+
     btn('concluir','Concluir resposta na conta QA',b||sujo||d.escolha===null)+btn('verificar',sujo?'Voltar sem salvar':'Voltar ao resumo',b,'plain')+'</div></section>';
   }
  }
 }else html+='<p>Não há rascunho ativo nesta leitura confirmada da conta de teste.</p>';
 const f=v.foto;
 html+='<section class="panel stack" aria-label="Cópia do progresso local"><h3>Progresso deste navegador</h3>';
 if(!f)html+='<p>Não foi possível validar o progresso local para cópia. Nenhum dado foi enviado.</p>';
 else if(!f.rascunhos.length&&!f.historico.length)html+='<p>Nenhum registro local da bancada convidada está disponível para copiar.</p>';
 else{
  html+='<p>'+f.historico.length+' respostas locais e '+f.rascunhos.length+' rascunhos disponíveis. Copiar não apaga nem altera a versão local. A conta admite apenas um rascunho ativo.</p>';
  if(!v.temChave)html+='<p>Para copiar é necessária a chave de admissão desta mesma aba de QA. Ela não está disponível; a consulta da conta continua separada.</p>';
  else{
   html+='<label>O que deseja copiar explicitamente?<select data-conta-selecao '+(b?'disabled':'')+'><option value="">Escolha o conteúdo</option>'+
    (f.historico.length?'<option value="historico">Somente '+f.historico.length+' respostas locais</option>':'')+
    v.rascunhosLocais.map(x=>'<option value="'+x.tentativa+'">'+(f.historico.length?f.historico.length+' respostas e ':'')+'rascunho: '+safe(x.titulo)+'</option>').join('')+'</select></label>'+
    btn('importar','Confirmar cópia para conta QA',true,'primary')+'<p class="fine">Nenhum progresso é copiado automaticamente. Se houver conflito, será preciso conferir e confirmar de novo.</p>';
  }
 }
 html+='</section><div class="row">'+btn('historico','Consultar histórico da conta QA',b,'plain')+'</div>';
 if(v.historico!==null)html+='<section class="panel stack"><h3>Histórico declarado da conta QA</h3>'+
 (v.historico.length?'<ul>'+v.historico.map(x=>'<li>'+safe(x.titulo)+' · Alternativa '+safe(x.escolha)+(x.dica?' · Dica registrada':'')+'</li>').join('')+'</ul>':'<p>Nenhum registro nesta consulta confirmada.</p>')+
 '<p class="fine">Sem correção ou inferência de domínio.</p></section>';
 return html;
}
export function montarContaQa(){
 let sec=null, armazenamento;
 try{armazenamento=window.localStorage;}catch{armazenamento={getItem(){throw Error();},setItem(){throw Error();},removeItem(){throw Error();}};}
 const controle=criarControleContaGreenQa({
  transport:criarTransporteContaQa(),locks:navigator.locks,storage:armazenamento,banco:bancoConvidadoFixture,
  publicar:v=>{if(sec?.isConnected){sec.innerHTML=desenharContaGreenQa(v);}}
 });
 function clicar(e){
  const b=e.target.closest('[data-conta-acao]');
  if(!b||!sec?.contains(b)||b.disabled)return;
  const ac=b.dataset.contaAcao;
  if(ac==='importar'){
   const s=sec.querySelector('[data-conta-selecao]')?.value;
   if(s==='historico')controle.importar(null);
   else if(/^[1-9][0-9]*$/.test(s??'')&&Number.isSafeInteger(Number(s)))controle.importar(Number(s));
  }else if(ac==='verificar')controle.consultar();
  else if(['ativar','revogar','retomar','dica','salvar','concluir','historico'].includes(ac))controle[ac]();
 }
 function mudar(e){
  const t=e.target;
  if(!sec?.contains(t))return;
  if(t.matches('[data-conta-selecao]')){
   const b=sec.querySelector('[data-conta-acao="importar"]');if(b)b.disabled=!t.value;
  }else if(t.matches('input[name="conta-qa-choice"]:checked')){
   const letra=t.value;if(controle.editar(letra))sec.querySelector('input[name="conta-qa-choice"][value="'+letra+'"]')?.focus({preventScroll:true});
  }
 }
 function storageMudou(e){if(sec?.isConnected&&(e.key===GUARD_KEY||e.key===chaveLocal||e.key===null))controle.invalidar();}
 function sair(){
  if(sec){sec.removeEventListener('click',clicar);sec.removeEventListener('change',mudar);}
  window.removeEventListener('storage',storageMudou);sec=null;controle.sair();
 }
 function montarEntrada({raiz}){
  sair();
  const alvo=raiz.querySelector('.workspace .lead');
  if(!alvo)return;
  sec=document.createElement('section');sec.className='panel stack';sec.dataset.contaQa='';sec.setAttribute('aria-labelledby','conta-qa-titulo');
  alvo.insertAdjacentElement('afterend',sec);
  sec.addEventListener('click',clicar);sec.addEventListener('change',mudar);window.addEventListener('storage',storageMudou);
  sec.innerHTML=desenharContaGreenQa(controle.estado());controle.consultar();
 }
 return Object.freeze({montarEntrada,sair});
}
