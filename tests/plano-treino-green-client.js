// Só boot opt-in da bancada composta. A preferência local e a demo
// permanecem suas próprias coisas; nenhuma tentativa ou identidade migra.
import {lerPlano,DIAS_PLANO} from './plano-semanal.js';
const provas=['ENEM','Provão Paulista'],dias=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
const prefixo='/v1/local/treino/';
const h=(tag,t='',classe='')=>{const n=document.createElement(tag);n.textContent=t;if(classe)n.className=classe;return n};
const b=(t,a,classe='outline')=>{const n=h('button',t,'btn '+classe+' full');n.type='button';n.addEventListener('click',a);return n};
const a=(t,url)=>{const n=h('a',t,'btn outline full');n.href=url;return n};
const exato=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const simples=(d,situacao)=>exato(d,['fixture','situacao'])&&d.fixture===true&&d.situacao===situacao;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const motivos={
  sem_tempo_planejado:'Não há minutos planejados nesse dia.',
  duracao_acima_preferencia:'A duração é maior que o tempo guardado para esse dia.',
  tempo_insuficiente:'O tempo escolhido não comporta uma atividade de exemplo.',
  sem_atividade_elegivel:'Não há atividades de exemplo elegíveis neste recorte.',
  objetivo_divergente:'O objetivo do bloco não corresponde ao plano guardado.',
  autoridade_inconclusiva:'Não foi possível confirmar o recorte de teste.'
};
async function pedir(rota,corpo){
  const r=await fetch(prefixo+rota,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(corpo)});
  if(!r.ok)throw Error('Consulta de teste indisponível');
  const d=await r.json();if(d?.fixture!==true)throw Error('Resposta fora da bancada');return d;
}
function foto(){
  try{const r=lerPlano(localStorage);return r.estado==='valido'?r.plano:null}catch{return null}
}
export function validarPropostaFixture(d){
  if(!exato(d,['fixture','situacao','propostaId','prova','minutos','quantidade','estimativaSegundos'])||
    d.fixture!==true||d.situacao!=='proposta'||!uuid(d.propostaId)||!provas.includes(d.prova)||
    !int(d.minutos,1,60)||!int(d.quantidade,1,20)||!int(d.estimativaSegundos,1,d.minutos*60))
    throw Error('Proposta incompatível');
  return d;
}
export function montarConversaoFixture(){
  let atual=null,seq=0;
  const vigente=(v,n)=>atual===v&&v.card.isConnected&&seq===n;
  function sair(){++seq;atual?.card.remove();atual=null}
  function visao(v,t,acoes=[],detalhe=''){
    v.forma.replaceChildren();v.status.textContent=t;v.detalhe.textContent=detalhe;
    v.acoes.replaceChildren(...acoes);v.status.focus({preventScroll:true});
  }
  const ativo=v=>visao(v,'Existe uma sessão de teste em andamento. O plano editado não altera esse bloco.',[
    a('Retomar sessão de teste existente','/treino/#diagnostico'),b('Fechar',()=>fechar(v,true),'plain')]);
  function fechar(v,foco=false){
    ++seq;v.proposta=null;v.forma.replaceChildren();v.status.textContent='';v.detalhe.textContent='';
    const abrir=b('Preparar bloco de treino de teste',()=>configurar(v));
    v.acoes.replaceChildren(abrir,b('Consultar treino ativo',()=>consultar(v)));
    if(foco)abrir.focus({preventScroll:true});
  }
  async function consultar(v){
    if(atual!==v)return;
    const n=++seq;v.proposta=null;visao(v,'Consultando a sessão de teste…');
    let d=null;try{d=await pedir('retomar',{})}catch{}
    if(!vigente(v,n))return;
    if(d?.situacao==='consultada'&&d.treino?.estado==='ativo')return ativo(v);
    visao(v,d?.situacao==='sem_ativa'?'Nenhum bloco ativo foi confirmado. Prepare novamente se quiser estudar.':'Não foi possível confirmar a sessão de teste.',[
      b('Preparar bloco de treino de teste',()=>configurar(v)),b('Consultar treino ativo',()=>consultar(v)),b('Fechar',()=>fechar(v,true),'plain')]);
  }
  function campo(rotulo,id,controle){const l=h('label',rotulo);l.htmlFor=id;controle.id=id;return [l,controle]}
  function selecionar(opcoes){
    const s=h('select');s.required=true;const x=h('option','Escolha uma opção');x.value='';s.append(x);
    for(const [valor,rotulo] of opcoes){const o=h('option',rotulo);o.value=valor;s.append(o)}return s;
  }
  function configurar(v){
    if(atual!==v)return;
    ++seq;v.proposta=null;const p=foto();
    if(!p)return visao(v,'Guarde ou releia uma preferência semanal válida antes de preparar um bloco.',[
      b('Fechar',()=>fechar(v,true),'plain'),b('Consultar treino ativo',()=>consultar(v))]);
    const opcoes=provas.filter(x=>p.objetivo==='Vestibulares'||p.objetivo===x);
    if(!opcoes.length)return visao(v,'Esta bancada não tem atividades sintéticas para o objetivo guardado. Seu plano continua intacto.',[
      b('Fechar',()=>fechar(v,true),'plain'),b('Consultar treino ativo',()=>consultar(v))]);
    visao(v,'Escolha um bloco de exemplo. O plano só será usado depois da confirmação.');
    const form=h('form','','stack');form.id='qa-bloco-form';
    const dia=selecionar(DIAS_PLANO.map((x,i)=>[x,dias[i]])),prova=selecionar(opcoes.map(x=>[x,x]));
    const duracao=h('input');duracao.type='number';duracao.min='1';duracao.max='60';duracao.step='1';duracao.required=true;duracao.inputMode='numeric';
    const montar=h('button','Conferir proposta de teste','btn primary full');montar.type='submit';
    form.append(h('p','Objetivo guardado: '+p.objetivo+'. Os exercícios são sintéticos, não questões oficiais.','fine'),
      ...campo('Dia do bloco','qa-bloco-dia',dia),...campo('Objetivo de teste','qa-bloco-prova',prova),
      ...campo('Minutos deste bloco','qa-bloco-minutos',duracao),montar,b('Fechar',()=>fechar(v,true),'plain'));
    v.forma.replaceChildren(form);
    form.addEventListener('submit',e=>{
      e.preventDefault();const atualFoto=foto();
      if(!atualFoto||JSON.stringify(atualFoto)!==JSON.stringify(p))return visao(v,'A preferência guardada mudou. Confira novamente.',[b('Rever plano e bloco',()=>configurar(v))]);
      if(!DIAS_PLANO.includes(dia.value)||!opcoes.includes(prova.value)||!int(Number(duracao.value),1,60))return;
      propor(v,p,{dia:dia.value,prova:prova.value,minutos:Number(duracao.value)});
    });
  }
  async function propor(v,p,escolha){
    if(atual!==v)return;
    const n=++seq;v.proposta=null;visao(v,'Conferindo o recorte sintético…');
    let d=null;try{d=await pedir('propor-bloco',{preferencia:p,escolha})}catch{}
    if(!vigente(v,n))return;
    if(simples(d,'treino_ativo'))return ativo(v);
    if(exato(d,['fixture','situacao','motivo'])&&d.fixture===true&&d.situacao==='abstencao')return visao(v,Object.hasOwn(motivos,d.motivo)?motivos[d.motivo]:'Não foi possível propor um bloco neste recorte.',[
      b('Escolher novamente',()=>configurar(v)),b('Fechar',()=>fechar(v,true),'plain')]);
    try{validarPropostaFixture(d)}catch{return visao(v,'Proposta de teste indisponível.',[b('Escolher novamente',()=>configurar(v)),b('Fechar',()=>fechar(v,true),'plain')])}
    if(d.prova!==escolha.prova||d.minutos!==escolha.minutos)return visao(v,'A proposta não corresponde à escolha.',[b('Escolher novamente',()=>configurar(v))]);
    v.proposta={d,p};
    const confirmar=b('Confirmar bloco de teste',()=>confirmarBloco(v),'primary');confirmar.setAttribute('aria-describedby','qa-bloco-detalhe qa-bloco-escopo');
    visao(v,'Confira o bloco antes de criar a sessão. Nenhuma atividade foi aberta.',[
      confirmar,b('Escolher novamente',()=>configurar(v)),b('Fechar',()=>fechar(v,true),'plain')
    ],d.prova+' · '+d.minutos+' min planejados · '+d.quantidade+' '+(d.quantidade===1?'atividade sintética':'atividades sintéticas')+' · '+d.estimativaSegundos+' segundos estimados de exercícios');
  }
  async function confirmarBloco(v){
    if(atual!==v||!v.proposta)return;
    const anterior=v.proposta,p=foto();v.proposta=null;
    if(!p||JSON.stringify(p)!==JSON.stringify(anterior.p))return visao(v,'A preferência guardada mudou. Prepare outro bloco antes de confirmar.',[
      b('Rever plano e bloco',()=>configurar(v)),b('Consultar treino ativo',()=>consultar(v))]);
    const n=++seq;visao(v,'Confirmando o bloco de teste…');
    let d=null;
    try{d=await pedir('iniciar-proposta',{propostaId:anterior.d.propostaId,operacao:crypto.randomUUID(),preferencia:p})}catch{}
    if(!vigente(v,n))return;
    if(simples(d,'pronta')){location.assign('/treino/#diagnostico');return}
    if(d?.situacao==='treino_ativo')return ativo(v);
    if(simples(d,'reconfirmar'))return visao(v,'A proposta mudou ou deixou de estar disponível. Confira um novo bloco.',[
      b('Escolher novamente',()=>configurar(v)),b('Consultar treino ativo',()=>consultar(v))]);
    visao(v,'Não foi possível confirmar o início. Consulte a sessão de teste antes de tentar novamente.',[
      b('Consultar treino ativo',()=>consultar(v)),b('Fechar',()=>fechar(v,true),'plain')]);
  }
  function montar({raiz}){
    sair();const destino=raiz.querySelector('aside.stack');if(!destino)return;
    const card=h('section','','panel');card.dataset.fixturePlanoTreino='';card.setAttribute('aria-labelledby','qa-bloco-titulo');
    const titulo=h('h3','Do plano para um treino de teste');titulo.id='qa-bloco-titulo';
    const escopo=h('p','Somente bancada sintética. As questões não são oficiais. Criar um bloco não altera sua demonstração local nem cria conta.');escopo.id='qa-bloco-escopo';
    const status=h('p');status.dataset.situacaoPlanoTreino='';status.setAttribute('role','status');status.tabIndex=-1;
    const detalhe=h('p','','fine');detalhe.id='qa-bloco-detalhe';
    const forma=h('div'),acoes=h('div','','stack');
    card.append(h('small','Prévia de integração · sem conta','fine'),titulo,escopo,status,detalhe,forma,acoes,a('Continuar na demonstração','#painel'));
    destino.append(card);
    const v={card,status,detalhe,forma,acoes,proposta:null};atual=v;fechar(v);
  }
  return Object.freeze({montar,sair});
}
