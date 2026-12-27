// Composição visual SOMENTE fixture do green: reutiliza leitura existente.
// A escolha é de uma amostra fixa no processo Node, não upload de usuário.
import {montarRedacaoFixture as montarLeitura} from './redacao-green-client.js';
const estados=new Set(['sem_selecao','selecionada','ocupada','envio_inconclusivo','envio_confirmado',
  'retirada_inconclusiva','removida_no_registro_ativo','indisponivel']);
const comFormato=new Set(['selecionada','envio_inconclusivo','envio_confirmado']);
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
export function validarTransacaoRedacaoFixture(d){
  if(!exato(d,['fixture','ciclo','estado','formato','reciboConfirmado','retiradaConfirmada'])||
    d.fixture!==true||!Number.isSafeInteger(d.ciclo)||d.ciclo<1||!estados.has(d.estado)||
    (comFormato.has(d.estado)?!['pdf','foto'].includes(d.formato):d.formato!==null)||
    d.reciboConfirmado!==(d.estado==='envio_confirmado')||d.retiradaConfirmada!==(d.estado==='removida_no_registro_ativo'))
    throw TypeError('Transação de teste incompatível');
  return d;
}
const texto=(tag,t,classe)=>{const n=document.createElement(tag);n.textContent=t;if(classe)n.className=classe;return n;};
const botao=(t,a,classe='outline')=>{const b=texto('button',t,'btn '+classe+' full');b.type='button';b.addEventListener('click',a);return b;};
function rotulo(d){
  switch(d.estado){
    case 'sem_selecao':return 'Nenhum documento de teste selecionado.';
    case 'selecionada':return d.formato==='pdf'?'PDF sintético selecionado. Ainda não enviado.':'Foto sintética selecionada. Ainda não enviada.';
    case 'ocupada':return 'Ação de teste em andamento. Confira a situação antes de continuar.';
    case 'envio_inconclusivo':return 'Envio de teste não confirmado nesta página. Confira a mesma operação.';
    case 'envio_confirmado':return 'Documento de teste recebido. Recibo de teste confirmado.';
    case 'retirada_inconclusiva':return 'Retirada de teste não confirmada nesta página. Confira a mesma operação.';
    case 'removida_no_registro_ativo':return 'Documento de teste removido do registro ativo. Comprovante de teste confirmado.';
    case 'indisponivel':return 'Não foi possível verificar a transação de teste.';
  }
}
async function consultarEstado(){
  try{
    const r=await fetch('/qa/redacao/transacao',{cache:'no-store'});
    if(!r.ok)throw Error('Leitura recusada');
    return validarTransacaoRedacaoFixture(await r.json());
  }catch{return null;}
}

export function montarRedacaoFixture(){
  let atual=null,seq=0,leitura;
  const vigente=(v,n)=>atual===v&&seq===n&&v.destino.isConnected;
  // Registrar ANTES do leitor existente: no sinal de troca, seu cartão
  // anterior é desmontado imediatamente, antes de aceitar nova leitura.
  window.addEventListener('prepara-fixture-redacao-contexto-mudou',()=>{
    if(atual)consultar(atual,atual.card.contains(document.activeElement)||
      !!atual.raiz.querySelector('[data-fixture-redacao]')?.contains(document.activeElement));
  });
  leitura=montarLeitura();
  function sair(){
    ++seq;
    leitura.sair();
    if(atual)atual.card.remove();
    atual=null;
  }
  function encaixar(v){
    if(v.card.isConnected)return;
    if(v.pagina==='painel')v.destino.append(v.card);else v.destino.before(v.card);
  }
  function neutro(v,t,focar){
    v.dto=null;encaixar(v);v.status.textContent=t;v.acoes.replaceChildren();
    if(focar)v.status.focus({preventScroll:true});
  }
  function painelAcesso(v){
    const a=texto('a','Abrir Redação','btn outline full');a.href='#redacao';v.acoes.append(a);
  }
  function confirmarRetirada(v,d){
    if(atual!==v||v.dto!==d||d.estado!=='envio_confirmado')return;
    v.status.textContent='Retirar do registro ativo de teste? Isso não apaga seu texto local nem confirma exclusão de histórico.';
    const cancelar=botao('Cancelar retirada',()=>mostrar(v,d,true,false),'plain');
    const confirmar=botao('Confirmar retirada de teste',()=>agir(v,d,'retirar'),'outline');
    v.acoes.replaceChildren(cancelar,confirmar);cancelar.focus({preventScroll:true});
  }
  function mostrar(v,d,focar=false,atualizarLeitura=true){
    v.dto=d;
    if(v.pagina==='painel'){
      if(d&&d.estado!=='ocupada'){
        v.card.remove();leitura.montar({pagina:v.pagina,raiz:v.raiz});
        if(focar){
          const h=v.raiz.querySelector('[data-fixture-redacao] h3');
          if(h){h.tabIndex=-1;h.focus({preventScroll:true});}
        }
      }else{
        encaixar(v);v.status.textContent=d?rotulo(d):'Situação de teste não confirmada.';
        v.acoes.replaceChildren();painelAcesso(v);
      }
      return;
    }
    encaixar(v);v.status.textContent=d?rotulo(d):'Não foi possível confirmar a ação nesta página. Confira a situação de teste.';
    const bs=[];
    if(d)switch(d.estado){
      case 'sem_selecao':
        bs.push(botao('Escolher PDF sintético',()=>agir(v,d,'selecionar_pdf')),
          botao('Escolher foto sintética',()=>agir(v,d,'selecionar_foto')));break;
      case 'selecionada':
        bs.push(botao('Confirmar envio de teste',()=>agir(v,d,'enviar'),'primary'),
          botao('Cancelar seleção',()=>agir(v,d,'cancelar_selecao'),'plain'));break;
      case 'envio_inconclusivo':
        bs.push(botao('Conferir envio de teste',()=>agir(v,d,'consultar_envio'),'primary'));break;
      case 'envio_confirmado':
        bs.push(botao('Retirar documento de teste',()=>confirmarRetirada(v,d),'outline'));break;
      case 'retirada_inconclusiva':
        bs.push(botao('Conferir retirada de teste',()=>agir(v,d,'consultar_retirada'),'primary'));break;
    }
    bs.push(botao('Conferir situação de teste',()=>consultar(v,true),'plain'));
    v.acoes.replaceChildren(...bs);
    if(focar)v.status.focus({preventScroll:true});
    // A leitura V2 não é usada para declarar recibo/retirada. Não montar
    // resumo/feedback durante ação pendente nem depois de leitura incerta.
    if(atualizarLeitura&&d&&d.estado!=='ocupada')
      leitura.montar({pagina:v.pagina,raiz:v.raiz});
  }
  async function consultar(v,focar=false){
    if(atual!==v)return;
    const n=++seq;leitura.sair();
    neutro(v,'Consultando transação de teste…',focar);
    const d=await consultarEstado();
    if(vigente(v,n))mostrar(v,d,focar);
  }
  async function agir(v,d,acao){
    if(atual!==v||v.dto!==d)return;
    const n=++seq;leitura.sair();
    neutro(v,'Verificando ação de teste…',true);
    let ok=false;
    try{
      const r=await fetch('/qa/redacao/transacao',{method:'POST',headers:{'Content-Type':'application/json'},
        cache:'no-store',body:JSON.stringify({ciclo:d.ciclo,acao})});
      await r.text();ok=r.status===204;
    }catch{}
    if(!vigente(v,n))return;
    if(!ok){mostrar(v,null,true);return;}
    // Não confiar no corpo de uma mutação. O snapshot vem de GET
    // posterior; se a resposta se perdeu, só um gesto de conferir relê.
    consultar(v,true);
  }
  function montar({pagina,raiz}){
    sair();
    if(!['painel','redacao'].includes(pagina))return;
    const destino=pagina==='painel'?raiz.querySelector('aside.stack'):raiz.querySelector('.workspace > .layout');
    if(!destino)return;
    const card=texto('section','','panel');card.dataset.fixtureRedacaoJornada='';
    const h=texto('h3',pagina==='painel'?'Transação de Redação · teste':'Envio e retirada de teste');h.id='redacao-jornada-titulo';
    card.setAttribute('aria-labelledby',h.id);
    const status=texto('p','');status.dataset.fixtureRedacaoTransacaoStatus='';status.setAttribute('role','status');status.tabIndex=-1;
    const acoes=texto('div','','stack');
    card.append(texto('small','Somente bancada sintética · sem upload de usuário','fine'),h,
      texto('p','Escolha uma amostra fixa PDF ou foto da bancada. Seu texto e checklist locais não serão enviados; nenhuma cobrança ou entrega real.'),
      status,acoes);
    const v={pagina,raiz,destino,card,status,acoes,dto:null};atual=v;consultar(v);
  }
  return Object.freeze({montar,sair});
}
