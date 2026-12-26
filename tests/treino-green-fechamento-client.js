// Composição exclusiva do boot de QA. Não altera o controller green
// existente nem o app. Acrescenta uma leitura voluntária de fechamento.
import {montarTreinoFixture as montarBase} from './qa-treino-controller.js';
const simples=new Set(['sem_encerrado','ambiguo','indisponivel']);
const chaves=['respondidas','puladas','acertos','erros','semCorrecao'];
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const inteiro=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function validarFechamento(d){
  if(exato(d,['fixture','situacao'])&&d.fixture===true&&simples.has(d.situacao))return d;
  if(!exato(d,['fixture','situacao','total',...chaves])||d.fixture!==true||d.situacao!=='encerrado'||
    !inteiro(d.total,1,20)||!chaves.every(k=>inteiro(d[k],0,d.total))||
    d.respondidas+d.puladas!==d.total||d.acertos+d.erros+d.semCorrecao!==d.respondidas)
    throw TypeError('Fechamento de teste incompatível');
  return d;
}
const h=(tag,t,classe)=>{const n=document.createElement(tag);n.textContent=t;if(classe)n.className=classe;return n};
let montado=false;
export function montarTreinoFixture(){
  if(montado)throw TypeError('Composição já montada');
  montado=true;
  montarBase();
  const main=document.querySelector('main');
  let atual=null,seq=0;
  const rota=()=>location.hash.slice(1)||'inicio';
  function destino(){
    const r=rota();
    if(r==='inicio')return main.querySelector('.hero .copy');
    if(r==='painel'||r==='progresso'||r==='resultado'){
      const titulo=main.querySelector('h1')?.textContent;
      // Não duplicar um resultado encerrado que a base já está mostrando.
      if(main.querySelector('[data-act="iniciar-B"]'))return null;
      if(['Meu painel','Meu progresso','Nenhum treino ativo'].includes(titulo))return main.querySelector('.wrap .narrow');
    }
    return null;
  }
  function desmontar(){++seq;atual?.card.remove();atual=null}
  const vigente=(v,n)=>atual===v&&seq===n&&v.card.isConnected&&rota()===v.rota;
  async function consultar(v){
    if(atual!==v||main.getAttribute('aria-busy')==='true'||v.ocupado)return;
    const n=++seq;v.ocupado=true;v.btn.disabled=true;v.status.textContent='Consultando o histórico de teste…';
    v.detalhe.replaceChildren();v.status.focus({preventScroll:true});
    let d=null;
    try{const r=await fetch('/v1/local/treino/ultimo-encerrado',{method:'POST',cache:'no-store',
      headers:{'Content-Type':'application/json'},body:'{}'});if(r.ok)d=validarFechamento(await r.json())}catch{}
    if(!vigente(v,n))return;
    v.ocupado=false;v.btn.disabled=main.getAttribute('aria-busy')==='true';
    if(d?.situacao==='encerrado'){
      v.status.textContent='Último treino encerrado confirmado nesta bancada.';
      const dl=h('dl','','stack');
      for(const [k,label] of [['total','Atividades concluídas'],['respondidas','Respostas'],['puladas','Pulos'],
        ['acertos','Acertos'],['erros','Erros'],['semCorrecao','Sem correção']]){
        const linha=h('div','','between');linha.append(h('dt',label),h('dd',String(d[k])));dl.append(linha);
      }
      v.detalhe.append(dl);
    } else if(d?.situacao==='sem_encerrado')v.status.textContent='Nenhum treino encerrado nesta bancada.';
    else if(d?.situacao==='ambiguo')v.status.textContent='Mais de um fechamento tem o mesmo horário registrado. Não foi possível identificar o último.';
    else v.status.textContent='Fechamento indisponível no momento. Nenhum novo treino foi iniciado.';
  }
  function atualizar(){
    const d=destino();
    if(!d){if(atual)desmontar();return}
    if(atual?.card.isConnected&&atual.destino===d&&atual.rota===rota()){
      atual.btn.disabled=atual.ocupado||main.getAttribute('aria-busy')==='true';return;
    }
    if(atual)desmontar();
    const card=h('section','','panel');card.dataset.fixtureFechamento='';card.setAttribute('aria-labelledby','fechamento-fixture-titulo');
    const t=h('h3','Último treino encerrado');t.id='fechamento-fixture-titulo';
    const status=h('p','');status.dataset.situacaoFechamento='';status.setAttribute('role','status');status.tabIndex=-1;
    const detalhe=h('div',''),btn=h('button','Consultar último treino encerrado','btn outline full');
    btn.type='button';
    card.append(h('small','Somente histórico sintético desta bancada','fine'),t,
      h('p','Consulte o resumo sem iniciar outra atividade ou alterar o treino atual. Não é histórico de uma conta real.'),
      btn,status,detalhe);
    const v={card,status,detalhe,btn,destino:d,rota:rota(),ocupado:false};atual=v;
    btn.disabled=main.getAttribute('aria-busy')==='true';
    btn.addEventListener('click',()=>consultar(v));d.append(card);
  }
  // A base desenha todo o conteúdo de main por substituição direta.
  // Observar apenas essa superfície e aria-busy, não a árvore de todo o app
  // ou os filhos do cartão. Nenhuma consulta ocorre ao montar/navegar.
  new MutationObserver(atualizar).observe(main,{childList:true,attributes:true,attributeFilter:['aria-busy']});
  atualizar();
}
