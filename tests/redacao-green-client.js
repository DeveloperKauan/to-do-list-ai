// Controller somente da leitura Redação P0 na bancada. Não importado
// pelo boot estático, não recebe identidade, não grava ou lê Storage.
const estados=new Set(['sem_envio','aguardando_revisao','devolutiva_disponivel','indisponivel']);
const criterios=new Set(['Argumentação','Coesão','Proposta de intervenção']);
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
function validar(tipo,r){
  if(!exato(r,['situacao','dados'])||!['ok','indisponivel','descartada'].includes(r.situacao))throw Error('Leitura incompatível');
  if(r.situacao==='descartada'){
    if(r.dados!==null)throw Error('Descarte incompatível');
    return r;
  }
  const d=r.dados,estado=tipo==='resumo'?d?.redacao?.estado:d?.estado;
  if(!estados.has(estado)||(r.situacao==='indisponivel')!==(estado==='indisponivel'))throw Error('Estado incompatível');
  if(tipo==='resumo'){
    if(!exato(d,['redacao'])||!exato(d.redacao,['estado']))throw Error('Resumo incompatível');
  }else if(estado==='devolutiva_disponivel'){
    if(!exato(d,['estado','criterio','comentario'])||!criterios.has(d.criterio)||typeof d.comentario!=='string'||
      d.comentario.length<12||d.comentario.length>700||/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(d.comentario))
      throw Error('Devolutiva incompatível');
  }else if(!exato(d,['estado']))throw Error('Leitura incompatível');
  return r;
}
const texto=(tag,t,classe)=>{
  const n=document.createElement(tag);n.textContent=t;if(classe)n.className=classe;return n;
};
const rotulos=Object.freeze({
  sem_envio:'Nenhum envio registrado nesta bancada.',
  aguardando_revisao:'Envio de teste aguardando revisão manual.',
  devolutiva_disponivel:'Há uma devolutiva manual disponível nesta bancada.',
  indisponivel:'Não foi possível verificar a situação da redação.'
});
async function consultar(tipo){
  try{
    const r=await fetch('/qa/redacao/'+(tipo==='resumo'?'resumo':'devolutiva'),{cache:'no-store'});
    if(!r.ok)throw Error('Leitura indisponível');
    return validar(tipo,await r.json());
  }catch{return {situacao:'indisponivel',dados:tipo==='resumo'?{redacao:{estado:'indisponivel'}}:{estado:'indisponivel'}}}
}
function botao(rotulo,acao,classe='outline'){
  const b=texto('button',rotulo,'btn '+classe+' full');b.type='button';b.addEventListener('click',acao);return b;
}
export function montarRedacaoFixture(){
  let atual=null,sequencia=0;
  const vigente=(v,n)=>atual===v&&sequencia===n&&v.raiz.isConnected;
  function sair(){
    ++sequencia;
    if(atual)atual.raiz.remove();
    atual=null;
  }
  function preencher(v,estado){
    v.status.textContent=rotulos[estado];v.raiz.dataset.estado=estado;
    v.acoes.replaceChildren();
    if(v.pagina==='painel'){
      const l=texto('a','Abrir Redação','btn outline full');l.href='#redacao';v.acoes.append(l);
    }else if(estado==='devolutiva_disponivel'){
      v.acoes.append(botao('Ler última devolutiva',()=>ler(v),'primary'));
    }
    v.acoes.append(botao('Atualizar situação',()=>resumo(v,true),'plain'));
  }
  async function resumo(v,focar=false){
    const n=++sequencia,deveFocar=focar||v.raiz.contains(document.activeElement);
    // Somente uma nova leitura. Apagar qualquer comentário anterior ANTES
    // de solicitar dados. Não esconder rascunho/checklist local da prática.
    v.feedback.replaceChildren();v.acoes.replaceChildren();v.raiz.dataset.estado='carregando';
    v.status.textContent='Consultando situação da redação…';
    if(deveFocar){v.status.tabIndex=-1;v.status.focus({preventScroll:true});}
    const r=await consultar('resumo');
    if(!vigente(v,n)||r.situacao==='descartada')return;
    preencher(v,r.dados.redacao.estado);
  }
  async function ler(v){
    if(atual!==v||v.pagina!=='redacao'||v.raiz.dataset.estado!=='devolutiva_disponivel')return;
    const n=++sequencia;
    v.feedback.replaceChildren();v.acoes.replaceChildren();v.status.textContent='Abrindo a devolutiva manual de teste…';
    v.status.tabIndex=-1;v.status.focus({preventScroll:true});
    const r=await consultar('devolutiva');
    if(!vigente(v,n)||r.situacao==='descartada')return;
    const d=r.dados;preencher(v,d.estado);
    if(d.estado==='devolutiva_disponivel'){
      const h=texto('h3','Última devolutiva manual de teste');h.tabIndex=-1;
      v.feedback.append(h,texto('strong',d.criterio),texto('p',d.comentario));h.focus({preventScroll:true});
    }
  }
  function montar({pagina,raiz}){
    sair();
    if(!['painel','redacao'].includes(pagina))return;
    const destino=pagina==='painel'?raiz.querySelector('aside.stack'):raiz.querySelector('.workspace > .layout');
    if(!destino)return;
    const card=document.createElement('section');card.className='panel';card.dataset.fixtureRedacao=pagina;
    card.setAttribute('aria-labelledby','fixture-redacao-titulo');
    const nota=texto('small','Somente bancada sintética · leitura','fine');
    const h=texto('h3',pagina==='painel'?'Redação · revisão manual':'Entrega e devolutiva manual');h.id='fixture-redacao-titulo';
    const aviso=texto('p','A prática e o texto desta aba não são enviados à revisão. Esta situação é apenas de uma entrega sintética separada.');
    const status=texto('p','');status.dataset.fixtureRedacaoStatus='';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const acoes=document.createElement('div');acoes.className='stack';
    const feedback=document.createElement('div');feedback.dataset.fixtureDevolutiva='';
    card.append(nota,h,aviso,status,acoes,feedback);
    if(pagina==='painel')destino.append(card);else destino.before(card);
    const v={pagina,raiz:card,status,acoes,feedback};atual=v;resumo(v);
  }
  // Sinal de invalidação somente da montagem de QA. Não carrega titular,
  // geração, credencial nem concede acesso à fixture. O processo Node muda
  // sua própria autoridade; qualquer chamada manual deste sinal só relê.
  window.addEventListener('prepara-fixture-redacao-contexto-mudou',()=>{
    if(atual)resumo(atual);
  });
  return Object.freeze({montar,sair});
}
