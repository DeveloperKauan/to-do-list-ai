// Somente a bancada de conversão: nunca importado pelo boot público.
// Nenhum campo pessoal, token, preço real, acesso pago ou transferência dos
// dados de estudo. A situação vem de leitura da autoridade fixture existente.
const rotulos=Object.freeze({
  nao_iniciada_fixture:'Nenhuma intenção de teste iniciada.',
  pendente_fixture:'Intenção de teste registrada. Aguardando confirmação da bancada.',
  pendente_limite_fixture:'A intenção de teste aguarda conciliação; consulte a situação.',
  confirmado_fixture:'A bancada confirmou a intenção de teste. Nenhuma conta ou cobrança real foi criada.',
  falhou_fixture:'A intenção de teste falhou. Você pode seguir estudando sem conta.',
  cancelado_fixture:'A intenção de teste foi cancelada. Você pode seguir estudando sem conta.',
  revogado_fixture:'A confirmação de teste foi revogada. Seu estudo local continua disponível.',
  revisao_necessaria_fixture:'A situação de teste precisa de conciliação; nenhuma confirmação atual.'
});
const descricaoConfirmacao='checkout-fixture-oferta checkout-fixture-escopo';
const reiniciaveis=new Set(['nao_iniciada_fixture','falhou_fixture','cancelado_fixture','revogado_fixture']);
const campos=['fixture','estado','valorMenorFixture','moedaFixture','acessoSimulado','contaCriadaReal','cobrancaReal','acessoPagoReal'];
export function validarSituacaoFixture(d){
  if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).length!==campos.length||
    !campos.every(k=>Object.hasOwn(d,k))||d.fixture!==true||!Object.hasOwn(rotulos,d.estado)||
    !Number.isSafeInteger(d.valorMenorFixture)||d.valorMenorFixture<1||d.valorMenorFixture>10000000||
    d.moedaFixture!=='XTS'||d.acessoSimulado!==(d.estado==='confirmado_fixture')||
    d.contaCriadaReal!==false||d.cobrancaReal!==false||d.acessoPagoReal!==false)
    throw TypeError('Situação de teste incompatível');
  return d;
}
const texto=(tag,t,classe)=>{const n=document.createElement(tag);n.textContent=t;if(classe)n.className=classe;return n;};
const botao=(t,a,classe='outline')=>{const b=texto('button',t,'btn '+classe+' full');b.type='button';b.addEventListener('click',a);return b;};
const valor=n=>new Intl.NumberFormat('pt-BR').format(n)+' unidades menores XTS · moeda de teste, sem dinheiro real.';
async function ler(){
  try{
    const r=await fetch('/qa/checkout/consultar',{cache:'no-store'});
    if(!r.ok)throw Error('Leitura de teste recusada');
    return validarSituacaoFixture(await r.json());
  }catch{return null;}
}

export function montarConversaoFixture(){
  let atual=null,seq=0;
  const vigente=(v,n)=>atual===v&&seq===n&&v.card.isConnected;
  function sair(){
    ++seq;
    if(atual)atual.card.remove();
    atual=null;
  }
  function fechado(v,focar=false){
    ++seq;v.aberto=false;
    v.area.replaceChildren();
    const abrir=botao('Conhecer o fluxo simulado',()=>abrirConsulta(v),'outline');
    v.controles.replaceChildren(abrir);
    if(focar)abrir.focus({preventScroll:true});
  }
  function ocupar(v,rotulo){
    v.estado=null;
    v.status.textContent=rotulo;
    v.controles.replaceChildren();
    v.status.focus({preventScroll:true});
  }
  function mostrar(v,d){
    v.estado=d?.estado??null;
    v.status.textContent=d?rotulos[d.estado]:'Não foi possível confirmar a situação de teste. Seu estudo continua sem conta.';
    v.oferta.textContent=d?valor(d.valorMenorFixture):'Valor de teste não confirmado.';
    const acoes=[];
    if(d&&reiniciaveis.has(d.estado)){
      const confirmarBtn=botao(d.estado==='nao_iniciada_fixture'?'Confirmar intenção de teste':'Iniciar outra intenção de teste',()=>confirmar(v),'primary');
      confirmarBtn.setAttribute('aria-describedby',descricaoConfirmacao);acoes.push(confirmarBtn);
    }
    acoes.push(botao('Consultar situação de teste',()=>consultar(v),'outline'),botao('Fechar simulação',()=>fechado(v,true),'plain'));
    v.controles.replaceChildren(...acoes);
  }
  async function consultar(v){
    if(atual!==v||!v.aberto)return;
    const n=++seq;
    ocupar(v,'Consultando situação de teste…');
    const d=await ler();
    if(vigente(v,n)&&v.aberto)mostrar(v,d);
  }
  function abrirConsulta(v){
    if(atual!==v||v.aberto)return;
    v.aberto=true;
    v.oferta=texto('p','Consultando oferta fictícia.','fine');v.oferta.id='checkout-fixture-oferta';
    v.status=texto('p','');v.status.dataset.situacaoCheckout='';v.status.setAttribute('role','status');v.status.tabIndex=-1;
    v.area.replaceChildren(texto('h4','Intenção de checkout de teste'),v.oferta,v.status);
    consultar(v);
  }
  async function confirmar(v){
    if(atual!==v||!v.aberto||!reiniciaveis.has(v.estado))return;
    const n=++seq;ocupar(v,'Verificando a intenção de teste…');
    try{
      const r=await fetch('/qa/checkout/iniciar',{method:'POST',headers:{'Content-Type':'application/json'},
        cache:'no-store',body:JSON.stringify({confirmacaoExplicita:true})});
      // Mesmo depois de 2xx ou de perda da resposta, somente a nova
      // consulta vinculada confirma o estado. Não interpretar o corpo como
      // sucesso e não repetir intenção automaticamente.
      await r.text();
    }catch{/* readback, sem repetir a mutação */}
    if(!vigente(v,n)||!v.aberto)return;
    const d=await ler();
    if(vigente(v,n)&&v.aberto)mostrar(v,d);
  }
  function montar({raiz}){
    sair();
    const destino=raiz.querySelector('aside.stack');
    if(!destino)return;
    const card=texto('section','','panel');card.dataset.fixtureCheckout='';card.setAttribute('aria-labelledby','checkout-fixture-titulo');
    const h=texto('h3','Como seria continuar com uma conta?');h.id='checkout-fixture-titulo';
    const area=texto('div',''),controles=texto('div','','stack');
    const continuar=texto('a','Continuar sem conta','btn plain full');continuar.href='#painel';
    const escopo=texto('p','Você pode continuar a demonstração sem conta. Esta opção apenas ensaia uma intenção de checkout com identidade preparada pela bancada; não cria cadastro, não coleta dados e não cobra.');
    escopo.id='checkout-fixture-escopo';
    card.append(texto('small','Somente bancada sintética · simulação','fine'),h,escopo,area,controles,continuar);
    destino.append(card);
    const v={card,area,controles,aberto:false,estado:null};atual=v;fechado(v);
  }
  return Object.freeze({montar,sair});
}
