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
const acoesPrioridade=Object.freeze({
  rever_erro_observado:'Rever o passo que ficou difícil',
  estudar_conteudo_informado:'Estudar o conteúdo sinalizado',
  tentar_exemplo_novo_sem_ajuda:'Tentar outro exemplo sem ajuda',
  revisar_em_exemplo_novo:'Revisar em um exemplo novo',
  aplicar_a_ideia_em_outro_contexto:'Aplicar a ideia em outro contexto',
  retomar_conteudo_pulado:'Retomar o conteúdo pulado',
  coletar_evidencia:'Tentar um exemplo para verificar',
  agendar_nova_pratica:'Voltar a praticar em outro momento',
  escolher_proxima_pratica:'Escolher a próxima prática'
});
const estadosPrioridade=new Set(['sem_sessao','sem_eventos','sem_evidencia','ambiguo','indisponivel']);
const sinaisPrioridade=['naoEstudei','assistida','insuficiente','pulo','erroObservado','repetida'];
const textoCurto=x=>typeof x==='string'&&x.length>0&&x.length<=200&&x===x.trim()&&!/[\u0000-\u001f\u007f]/u.test(x);
export function validarPrioridades(d){
  if(exato(d,['fixture','situacao'])&&d.fixture===true&&estadosPrioridade.has(d.situacao))return d;
  if(!exato(d,['fixture','situacao','origem','prioridades'])||d.fixture!==true||d.situacao!=='confirmada'||
    !['treino_em_andamento','ultimo_encerrado'].includes(d.origem)||!Array.isArray(d.prioridades)||
    d.prioridades.length<1||d.prioridades.length>3)throw TypeError('Prioridades incompatíveis');
  for(const p of d.prioridades){
    if(!exato(p,['disciplina','assunto','acao','sinais'])||!textoCurto(p.disciplina)||!textoCurto(p.assunto)||
      !Object.hasOwn(acoesPrioridade,p.acao)||!exato(p.sinais,sinaisPrioridade)||
      !sinaisPrioridade.every(k=>typeof p.sinais[k]==='boolean'))throw TypeError('Prioridade incompatível');
  }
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
  // A prioridade é uma consulta distinta, sem repetir resumo nem iniciar
  // treino. Quando a base já mostra o fechamento, este cartão continua útil.
  let prioridadeAtual=null,prioridadeSeq=0;
  function destinoPrioridade(){
    if(!['painel','progresso','resultado'].includes(rota()))return null;
    const titulo=main.querySelector('h1')?.textContent;
    return ['Meu painel','Meu progresso','Nenhum treino ativo'].includes(titulo)?main.querySelector('.wrap .narrow'):null;
  }
  function desmontarPrioridade(){++prioridadeSeq;prioridadeAtual?.card.remove();prioridadeAtual=null;}
  const prioridadeVigente=(v,n)=>prioridadeAtual===v&&prioridadeSeq===n&&v.card.isConnected&&rota()===v.rota;
  function razoes(s){
    const r=[];
    if(s.naoEstudei)r.push('Você sinalizou que ainda não estudou esse conteúdo.');
    if(s.assistida)r.push('Houve resposta com ajuda ou chute declarado; não tratamos isso como evidência independente.');
    if(s.insuficiente)r.push('A evidência ainda é insuficiente para avaliar este assunto.');
    if(s.erroObservado)r.push('Houve um erro observado em um exemplo.');
    if(s.repetida)r.push('Houve questão já vista; isso não conta como nova evidência.');
    if(s.pulo&&!s.naoEstudei)r.push('Há pulo registrado nesta sessão; não inferimos o motivo.');
    return r.length?r:['Há registros desta sessão. Esta é uma sugestão, não uma medida de domínio.'];
  }
  async function consultarPrioridades(v){
    if(prioridadeAtual!==v||v.ocupado||main.getAttribute('aria-busy')==='true')return;
    const n=++prioridadeSeq;v.ocupado=true;v.btn.disabled=true;
    v.status.textContent='Consultando as evidências desta sessão…';v.detalhe.replaceChildren();v.status.focus({preventScroll:true});
    let d=null;
    try{
      const r=await fetch('/v1/local/treino/prioridades',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:'{}'});
      if(r.ok)d=validarPrioridades(await r.json());
    }catch{}
    if(!prioridadeVigente(v,n))return;
    v.ocupado=false;v.btn.disabled=main.getAttribute('aria-busy')==='true';
    if(d?.situacao==='confirmada'){
      v.status.textContent=d.origem==='treino_em_andamento'?'Prioridades da sessão ativa confirmada nesta bancada.':'Prioridades do último treino encerrado confirmado nesta bancada.';
      for(const p of d.prioridades){
        const sec=h('section','','stack');
        sec.append(h('h4',p.disciplina+' · '+p.assunto),h('strong',acoesPrioridade[p.acao]));
        for(const r of razoes(p.sinais))sec.append(h('p',r,'fine'));
        v.detalhe.append(sec);
      }
    }else if(d?.situacao==='sem_sessao')v.status.textContent='Nenhuma sessão confirmada nesta bancada.';
    else if(d?.situacao==='sem_eventos')v.status.textContent='Ainda não há respostas ou pulos confirmados nesta sessão. Nenhuma prioridade inferida.';
    else if(d?.situacao==='sem_evidencia')v.status.textContent='Há registros, mas ainda não há evidência adequada para sugerir uma prioridade.';
    else if(d?.situacao==='ambiguo')v.status.textContent='Não foi possível identificar uma sessão única. Nenhuma prioridade inferida.';
    else v.status.textContent='Não foi possível confirmar as prioridades. Nenhuma conclusão sobre seu estudo.';
  }
  function atualizarPrioridade(){
    const d=destinoPrioridade();
    if(!d){if(prioridadeAtual)desmontarPrioridade();return;}
    if(prioridadeAtual?.card.isConnected&&prioridadeAtual.destino===d&&prioridadeAtual.rota===rota()){
      prioridadeAtual.btn.disabled=prioridadeAtual.ocupado||main.getAttribute('aria-busy')==='true';return;
    }
    if(prioridadeAtual)desmontarPrioridade();
    const card=h('section','','panel');card.dataset.fixturePrioridades='';card.setAttribute('aria-labelledby','prioridades-fixture-titulo');
    const titulo=h('h3','Prioridades de revisão');titulo.id='prioridades-fixture-titulo';
    const btn=h('button','Consultar prioridades de revisão','btn outline full');btn.type='button';
    const status=h('p','');status.dataset.situacaoPrioridades='';status.setAttribute('role','status');status.tabIndex=-1;
    const detalhe=h('div','','stack');
    card.append(h('small','Somente evidências da sessão de teste','fine'),titulo,
      h('p','Uma sugestão de próximo passo baseada apenas em registros confirmados. Não é nota nem medição de domínio.'),btn,status,detalhe);
    const v={card,btn,status,detalhe,destino:d,rota:rota(),ocupado:false};prioridadeAtual=v;
    btn.disabled=main.getAttribute('aria-busy')==='true';
    btn.addEventListener('click',()=>consultarPrioridades(v));d.append(card);
  }
  // A base desenha todo o conteúdo de main por substituição direta.
  // Observar apenas sua superfície e aria-busy. Nenhuma consulta ocorre
  // ao montar/navegar, e a resposta atrasada não restaura cartões antigos.
  const atualizarCartoes=()=>{atualizar();atualizarPrioridade();};
  new MutationObserver(atualizarCartoes).observe(main,{childList:true,attributes:true,attributeFilter:['aria-busy']});
  atualizarCartoes();
}
