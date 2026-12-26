// Bancada de adoção de visitante, opt-in pelo launcher. Não é cadastro,
// autenticação, sincronização de tentativas ou pagamento real.
import {state,tentativaHistorica,REVISAO_DEMO} from './state.js';
import {lerPlano,OBJETIVOS_PLANO} from './plano-semanal.js';

const estados=new Set(['sem_copia','confirmada','conflito','nao_confirmada','apenas_resumo']);
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
export function validarResumoAdocao(d){
  if(!exato(d,['fixture','situacao','quantidade','objetivo','minutosSemana'])||d.fixture!==true||
    !estados.has(d.situacao)||!Number.isSafeInteger(d.quantidade)||d.quantidade<0||d.quantidade>512||
    !(d.objetivo===null&&d.minutosSemana===null||OBJETIVOS_PLANO.includes(d.objetivo)&&
      Number.isSafeInteger(d.minutosSemana)&&d.minutosSemana>=0&&d.minutosSemana<=10080))
    throw TypeError('Resumo de cópia incompatível');
  return d;
}
export function fotoLocal(){
  try{
    const p=lerPlano(localStorage);
    if(p.estado==='inconclusivo')return null;
    const marcacoes=[];
    for(const a of state.answers){
      if(tentativaHistorica(a.historicoId)!==a)continue;
      marcacoes.push({historicoId:a.historicoId,itemId:a.id,demoRevisao:REVISAO_DEMO});
    }
    if(marcacoes.length>512)return null;
    marcacoes.sort((a,b)=>a.historicoId.localeCompare(b.historicoId));
    return {plano:p.plano,marcacoes};
  }catch{return null}
}
const h=(tag,t,classe)=>{const n=document.createElement(tag);n.textContent=t;if(classe)n.className=classe;return n};
const b=(t,a,classe='outline')=>{const n=h('button',t,'btn '+classe+' full');n.type='button';n.addEventListener('click',a);return n};
const total=p=>p.semana.reduce((s,d)=>s+d.minutos,0);
const q=n=>n+' '+(n===1?'marcação local não verificada':'marcações locais não verificadas');
const plano=(o,m)=>o===null?'Sem plano guardado':o+' · '+m+' min/semana';
const fotoTexto=f=>plano(f.plano?.objetivo??null,f.plano?total(f.plano):null)+' · '+q(f.marcacoes.length);
const botaoConfirmacao=(t,a,desc)=>{const btn=b(t,a,'primary');btn.setAttribute('aria-describedby',desc+' adocao-fixture-escopo');return btn};
const rotulos=Object.freeze({
  sem_copia:'Nenhuma cópia de teste confirmada por esta operação.',
  confirmada:'Cópia de teste confirmada. Seus dados locais continuam neste navegador.',
  conflito:'O destino de teste mudou ou tem plano diferente. Nenhum plano anterior foi sobrescrito.',
  nao_confirmada:'A cópia ainda não foi confirmada. Consulte a situação antes de tentar de novo.',
  apenas_resumo:'Resumo do destino de teste, sem vincular uma operação deste visitante.'
});
async function consultar(){
  try{const r=await fetch('/qa/adocao/situacao',{cache:'no-store'});if(!r.ok)throw Error();return validarResumoAdocao(await r.json())}catch{return null}
}
export function montarConversaoFixture(){
  let atual=null,seq=0;
  const vigente=(v,n)=>atual===v&&v.card.isConnected&&seq===n;
  function sair(){++seq;atual?.card.remove();atual=null}
  function visao(v,t,acoes=[],detalhe='',origem=''){
    v.status.textContent=t;v.detalhe.textContent=detalhe;
    v.origem.textContent=origem;v.origem.hidden=!origem;v.controles.replaceChildren(...acoes);
    v.status.focus({preventScroll:true});
  }
  function fechado(v,foco=false){
    ++seq;v.foto=null;v.status.textContent='';v.detalhe.textContent='';v.origem.textContent='';v.origem.hidden=true;
    const abrir=b('Testar continuidade em outro dispositivo',()=>preview(v));
    v.controles.replaceChildren(abrir,b('Consultar cópia de teste',()=>ler(v)));
    if(foco)abrir.focus({preventScroll:true});
  }
  function preview(v){
    if(atual!==v)return;
    ++seq;v.foto=fotoLocal();
    const f=v.foto,fechar=b('Fechar simulação',()=>fechado(v,true),'plain');
    if(!f)return visao(v,'Não foi possível ler os dados elegíveis nesta visita.',[fechar]);
    if(!f.plano&&!f.marcacoes.length)return visao(v,'Não há plano ou marcações elegíveis para copiar.',[fechar]);
    visao(v,'Confira o que deseja copiar para o destino de teste.',[
      botaoConfirmacao('Confirmar cópia de teste',()=>confirmar(v),'adocao-fixture-detalhe'),fechar
    ],fotoTexto(f));
  }
  function resultado(v,d){
    const a=[b('Consultar cópia de teste',()=>ler(v)),b('Fechar simulação',()=>fechado(v,true),'plain')];
    const repetir=d?.situacao==='nao_confirmada'&&v.foto;
    if(repetir)a.unshift(botaoConfirmacao('Tentar confirmar a mesma cópia',()=>confirmar(v),'adocao-fixture-origem'));
    visao(v,d?rotulos[d.situacao]:'Não foi possível confirmar a cópia de teste. Seus dados locais continuam neste navegador.',
      a,d?'Destino de teste: '+plano(d.objetivo,d.minutosSemana)+' · '+q(d.quantidade):'',
      repetir?'Cópia a confirmar: '+fotoTexto(v.foto):'');
  }
  async function ler(v){
    if(atual!==v)return;
    const n=++seq;visao(v,'Consultando a autoridade de teste…');
    const d=await consultar();if(vigente(v,n))resultado(v,d);
  }
  async function confirmar(v){
    if(atual!==v||!v.foto)return;
    const f=fotoLocal();
    if(!f||JSON.stringify(f)!==JSON.stringify(v.foto)){
      v.foto=null;
      return visao(v,'A seleção local mudou. Confira novamente antes de confirmar.',[
        b('Rever dados elegíveis',()=>preview(v)),b('Consultar cópia de teste',()=>ler(v))
      ]);
    }
    const n=++seq;visao(v,'Verificando a cópia de teste…');
    let respostaValida=false;
    try{
      const r=await fetch('/qa/adocao/confirmar',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({confirmacaoExplicita:true,plano:f.plano,marcacoes:f.marcacoes})});
      await r.text();respostaValida=r.status===204;
    }catch{}
    if(!vigente(v,n))return;
    if(!respostaValida)return resultado(v,null);
    const d=await consultar();if(vigente(v,n))resultado(v,d);
  }
  function montar({raiz}){
    sair();const destino=raiz.querySelector('aside.stack');if(!destino)return;
    const card=h('section','','panel');card.dataset.fixtureAdocao='';card.setAttribute('aria-labelledby','adocao-fixture-titulo');
    const titulo=h('h3','Leve seu plano para outro dispositivo');titulo.id='adocao-fixture-titulo';
    const status=h('p','');status.dataset.situacaoAdocao='';status.setAttribute('role','status');status.tabIndex=-1;
    const detalhe=h('p','','fine'),origem=h('p','','fine'),controles=h('div','','stack');
    detalhe.id='adocao-fixture-detalhe';origem.id='adocao-fixture-origem';origem.hidden=true;
    const continuar=h('a','Continuar sem conta','btn plain full');continuar.href='#painel';
    const escopo=h('p','Apenas uma cópia de teste, não uma conta real. Inclui o plano local guardado e referências de demonstrações elegíveis, sem enviar respostas, dicas, notas, rascunhos ou redação. Não cria login, cobrança ou progresso de domínio.');
    escopo.id='adocao-fixture-escopo';
    card.append(h('small','Somente bancada sintética · simulação','fine'),titulo,escopo,
      status,detalhe,origem,controles,continuar);destino.append(card);
    const v={card,status,detalhe,origem,controles,foto:null};atual=v;fechado(v);
  }
  return Object.freeze({montar,sair});
}
