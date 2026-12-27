// Cliente exclusivo da bancada green. O launcher opt-in injeta o mesmo
// motor de jornada convidada e a fonte de textos sintéticos já testados.
import { criarJornadaConvidada } from '../motor/jornada-convidado.mjs';
import { bancoConvidadoFixture } from './banco-convidado-fixture.mjs';

const seguro = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const mesma = (a,b) => a?.id===b?.id && a?.versao===b?.versao && a?.ocorrencia===b?.ocorrencia;
const acao = (nome,rotulo,estilo='outline',extra='') => '<button type="button" class="btn '+estilo+'" data-guest-action="'+nome+'" '+extra+'>'+rotulo+'</button>';
const aviso = 'Bancada de convidado · Questões inventadas. Sem nota, acerto ou medição de domínio. As escolhas ficam neste navegador, separadas do diagnóstico de demonstração.';
const recusa = 'Não foi possível confirmar a ação. Verifique o registro neste navegador antes de continuar.';

// Estado efêmero da apresentação; a única gravação fica no motor.
// Não interpreta a autorização da questão nem duplica o histórico local.
export function criarControleJornadaConvidada(jornada) {
  let v;
  function vazio() {return {tela:'lista',termo:'',lista:[],detalhe:null,sessao:null,dica:null,resultado:null,eventos:[],historicoDisponivel:null,erro:null};}
  v=vazio();
  const erro=()=>{v.erro=recusa;return false;};
  const limpar=()=>{v.erro=null;};
  function buscar(termo='') {
    if(v.sessao || typeof termo!=='string' || termo.length>80)return erro();
    try {
      const lista=jornada.buscar(termo);
      v={...vazio(),termo,lista};return true;
    }catch{return erro();}
  }
  function entrar() {sair();return buscar();}
  function detalhe(i) {
    if(v.tela!=='lista'||!Number.isInteger(i)||i<0||i>=v.lista.length)return erro();
    limpar();
    try {v.detalhe=jornada.detalhe(v.lista[i].ref);v.tela='detalhe';return true;}
    catch{return erro();}
  }
  function abrir(x) {
    if(!x)return false;
    v.sessao=x;v.tela='questao';v.detalhe=null;v.dica=null;v.resultado=null;
    limpar();return true;
  }
  function iniciar() {
    if(v.tela!=='detalhe'||!v.detalhe||v.detalhe.somenteConsulta)return erro();
    try{return abrir(jornada.iniciar(v.detalhe.ref));}
    catch{return erro();}
  }
  function retomar() {
    if(v.tela!=='lista'||v.sessao)return erro();
    limpar();
    try {
      const x=jornada.retomar();
      if(!x){v.erro='Nenhuma prática pausada disponível nesta bancada.';return false;}
      return abrir(x);
    }catch{return erro();}
  }
  function escolher(letra) {
    const x=v.sessao;
    if(v.tela!=='questao'||!x||!x.questao.opcoes.some(o=>o.id===letra))return erro();
    limpar();
    try {x.progresso=jornada.selecionar(x.progresso.tentativa,letra);return true;}
    catch{return erro();}
  }
  function dica() {
    const x=v.sessao;
    if(v.tela!=='questao'||!x)return erro();
    limpar();
    if(v.dica!==null){v.dica=null;return true;}
    try {const a=jornada.pedirDica(x.progresso.tentativa);x.progresso=a.progresso;v.dica=a.dica;return true;}
    catch{return erro();}
  }
  function pausar() {
    if(v.tela!=='questao'||!v.sessao)return erro();
    limpar();
    try {jornada.pausar(v.sessao.progresso.tentativa);v.sessao=null;v.dica=null;v.tela='lista';return true;}
    catch{return erro();}
  }
  function lista() {
    if(v.sessao&&!pausar())return false;
    const termo=v.termo;
    return buscar(termo);
  }
  function confirmar(letra) {
    const x=v.sessao;
    if(v.tela!=='questao'||!x||letra===null||letra!==x.progresso.escolha)return erro();
    limpar();
    try {
      const resultado=jornada.confirmar(x.progresso.tentativa);
      v.resultado={...resultado,titulo:x.questao.titulo};
      v.sessao=null;v.dica=null;v.tela='resultado';return true;
    }catch{
      // Não repetir a confirmação. Se o histórico provar o mesmo
      // evento, só mostrar o registro, nunca reler uma resolução.
      let evento=null;
      try {evento=jornada.historico().find(y=>mesma(y.ref,x.progresso.ref)&&
        y.tentativa===x.progresso.tentativa&&y.versaoLote===x.progresso.versaoLote&&
        y.perfilAlternativas===x.progresso.perfilAlternativas&&y.escolha===x.progresso.escolha&&y.dica===x.progresso.dica)??null;}
      catch{}
      // Uma resposta incerta não pode ser reenviada por este formulário.
      try{jornada.pausar(x.progresso.tentativa);}catch{}
      v.sessao=null;v.dica=null;
      if(evento){v.resultado={evento,resolucao:null,titulo:x.questao.titulo};v.tela='resultado';return true;}
      v.tela='inconclusiva';return erro();
    }
  }
  function historico() {
    if(v.sessao)return erro();
    limpar();
    try {
      const resultados=jornada.historico(), titulos=jornada.buscar('');
      v.eventos=resultados.map(e=>({escolha:e.escolha,dica:e.dica,titulo:titulos.find(f=>mesma(f.ref,e.ref))?.titulo??'Referência de exemplo'}));
      v.historicoDisponivel=true;v.tela='historico';v.resultado=null;return true;
    }catch{v.eventos=[];v.historicoDisponivel=false;v.tela='historico';v.resultado=null;return erro();}
  }
  function contarRegistros(){
    try{return {disponivel:true,total:jornada.historico().length};}
    catch{return {disponivel:false,total:null};}
  }
  function sair() {
    // Navegação/back: nenhuma resposta é registrada, a pausa apenas
    // invalida a sessão em memória. O rascunho já foi guardado pelo motor.
    if(v.sessao){try{jornada.pausar(v.sessao.progresso.tentativa);}catch{}}
    v=vazio();
  }
  return Object.freeze({entrar,buscar,detalhe,iniciar,retomar,escolher,dica,pausar,lista,confirmar,historico,contarRegistros,sair,
    estado:()=>structuredClone(v)});
}

export function desenharJornadaConvidada(v) {
  const cab = '<p class="fine">'+aviso+'</p>'+(v.erro?'<p data-guest-message role="alert">'+seguro(v.erro)+'</p>':'');
  const fundo = '<div class="row"><a class="btn plain" href="#painel">Voltar ao painel</a>'+acao('lista','Ver lista','plain')+acao('historico','Histórico local','plain')+'</div>';
  let corpo='';
  if(v.tela==='lista'){
    corpo='<h1>Pratique como convidado</h1>'+cab+'<form id="guest-search" class="row"><label class="search">Buscar exemplo <input type="search" name="guest-term" maxlength="80" value="'+seguro(v.termo)+'"></label><button class="btn outline" type="submit">Buscar</button></form><div class="row">'+acao('retomar','Retomar última prática pausada','primary')+acao('historico','Histórico local','plain')+'</div><p class="fine" role="status">'+v.lista.length+' referência(s) nesta bancada.</p><div class="stack">'+(v.lista.map((x,i)=>'<article class="panel"><h2>'+seguro(x.titulo)+'</h2><p class="fine">'+(x.somenteConsulta?'Só consulta · Não disponível para prática':'Exemplo fictício disponível para prática')+'</p>'+acao('detalhe',x.somenteConsulta?'Ver referência':'Ver exemplo','outline','data-guest-index="'+i+'"')+'</article>').join('')||'<p>Nenhum exemplo encontrado.</p>')+'</div><a class="btn plain" href="#painel">Voltar ao painel</a>';
  } else if(v.tela==='detalhe'){
    const d=v.detalhe;
    corpo='<h1>'+seguro(d.titulo)+'</h1>'+cab+(d.somenteConsulta?'<p role="status">Referência somente documental. Não há questão, dica ou treino disponível.</p>':'<p>'+seguro(d.enunciado)+'</p><ol class="stack" aria-label="Alternativas de exemplo">'+d.opcoes.map(o=>'<li><b>'+seguro(o.id)+'.</b> '+seguro(o.texto)+'</li>').join('')+'</ol>'+acao('iniciar','Começar ou retomar este exemplo','primary'))+fundo;
  } else if(v.tela==='questao'){
    const {questao:q,progresso:p}=v.sessao;
    corpo='<h1>'+seguro(q.titulo)+'</h1>'+cab+'<p>'+seguro(q.enunciado)+'</p><p class="fine">Alternativas '+seguro(p.perfilAlternativas)+' · Prática em andamento</p><form id="guest-answer"><fieldset><legend>Escolha uma alternativa</legend>'+q.opcoes.map(o=>'<label class="option"><input type="radio" name="guest-choice" value="'+seguro(o.id)+'" '+(p.escolha===o.id?'checked':'')+'><span>'+seguro(o.id)+'</span>'+seguro(o.texto)+'</label>').join('')+'</fieldset>'+(p.dica&&v.dica===null?'<p class="fine">Dica registrada nesta tentativa. Você pode consultá-la novamente.</p>':'')+'<div class="talk" id="guest-hint" role="status" '+(v.dica===null?'hidden':'')+'>'+(v.dica===null?'':seguro(v.dica))+'</div>'+'<div class="row">'+acao('dica',v.dica!==null?'Ocultar dica':p.dica?'Ver dica novamente':'Pedir dica','outline','aria-controls="guest-hint" aria-expanded="'+String(v.dica!==null)+'"')+'<button type="submit" class="btn primary" '+(p.escolha===null?'disabled':'')+'>Registrar resposta</button></div><p class="fine">A resposta será registrada sem pontuação. A explicação, quando disponível, aparece depois.</p></form>'+acao('pausar','Pausar e voltar ao painel','plain');
  } else if(v.tela==='resultado'){
    const r=v.resultado;
    corpo='<h1>Resposta registrada</h1>'+cab+'<p>'+seguro(r.titulo)+'</p><p>Alternativa registrada: <b>'+seguro(r.evento.escolha)+'</b>. '+(r.evento.dica?'Dica registrada.':'Nenhuma dica registrada.')+'</p>'+(r.resolucao===null?'<p role="status">Registro confirmado. A explicação não está disponível nesta consulta.</p>':'<section class="panel"><h2>Explicação do exemplo</h2><p>'+seguro(r.resolucao)+'</p></section>')+fundo;
  } else if(v.tela==='historico'){
    corpo='<h1>Histórico local de exemplos fictícios</h1>'+cab+'<p class="fine">Somente registros disponíveis nesta bancada. Não indica desempenho ou acertos.</p>'+(v.historicoDisponivel!==true?'<p>Consulta não confirmada. Nenhum registro foi inferido.</p>':v.eventos.length?'<ul class="stack">'+v.eventos.map(e=>'<li><b>'+seguro(e.titulo)+'</b> · Alternativa '+seguro(e.escolha)+' · '+(e.dica?'Dica registrada':'Sem dica registrada')+'</li>').join('')+'</ul>':'<p>Nenhuma resposta registrada nesta bancada.</p>')+'<div class="row"><a class="btn outline" href="#progresso">Voltar ao progresso</a>'+acao('lista','Ver lista','plain')+'</div>';
  } else {
    corpo='<h1>Registro não confirmado</h1>'+cab+'<p>Não vamos repetir a confirmação automaticamente. Consulte o histórico ou tente retomar a prática pela lista.</p>'+fundo;
  }
  return '<div class="narrow stack"><section class="panel question">'+corpo+'</section></div>';
}

// Apenas o launcher de teste exporta este hook para o app existente.
export function montarJornadaConvidadaFixture() {
  const armazenamento={getItem:k=>window.localStorage.getItem(k),setItem:(k,v)=>window.localStorage.setItem(k,v)};
  const controle=criarControleJornadaConvidada(criarJornadaConvidada({banco:bancoConvidadoFixture,armazenamento}));
  let raiz=null;
  function pintar(foco='heading',letra=null) {
    if(!raiz?.isConnected)return;
    raiz.innerHTML=desenharJornadaConvidada(controle.estado());
    const destino=foco==='radio'?raiz.querySelector('input[name="guest-choice"][value="'+letra+'"]'):
      foco==='dica'?raiz.querySelector('[data-guest-action="dica"]'):
      foco==='busca'?raiz.querySelector('input[name="guest-term"]'):
      raiz.querySelector('[data-guest-message]')??raiz.querySelector('h1');
    if(destino){if(!destino.matches('input,button,a'))destino.tabIndex=-1;destino.focus({preventScroll:true});}
    if(foco==='heading')window.scrollTo(0,0);
  }
  function clique(e) {
    const b=e.target.closest('[data-guest-action]');
    if(!b||!raiz?.contains(b))return;
    e.preventDefault();
    const nome=b.dataset.guestAction;
    if(nome==='pausar'){
      if(controle.pausar()){location.hash='painel';return;}
      pintar();return;
    }
    if(nome==='historico'&&location.hash!=='#pratica-convidado/historico'){
      if(!controle.estado().sessao)location.hash='pratica-convidado/historico';
      return;
    }
    if(nome==='lista'&&location.hash==='#pratica-convidado/historico'){
      location.hash='pratica-convidado';return;
    }
    if(nome==='detalhe'){const i=b.dataset.guestIndex;if(!/^\d+$/.test(i??''))return;controle.detalhe(Number(i));}
    else if(['iniciar','retomar','historico','lista','dica'].includes(nome))controle[nome]();
    else return;
    pintar(nome==='dica'?'dica':'heading');
  }
  function mudar(e) {
    const t=e.target,form=raiz?.querySelector('#guest-answer');
    if(!form||!(t instanceof HTMLInputElement)||t.type!=='radio'||t.name!=='guest-choice'||t.form!==form||!t.checked)return;
    const marcados=form.querySelectorAll('input[name="guest-choice"]:checked');
    if(marcados.length!==1||marcados[0]!==t)return;
    const letra=t.value;if(!/^[A-E]$/.test(letra))return;
    controle.escolher(letra);pintar('radio',letra);
  }
  function enviar(e) {
    const form=e.target;
    if(!raiz?.contains(form))return;
    if(form.id==='guest-search'){
      e.preventDefault();const t=form.querySelector('input[name="guest-term"]');
      controle.buscar(t.value);pintar('busca');return;
    }
    if(form.id!=='guest-answer')return;
    e.preventDefault();
    const marcados=form.querySelectorAll('input[name="guest-choice"]:checked');
    if(marcados.length!==1||marcados[0].form!==form)return;
    controle.confirmar(marcados[0].value);pintar();
  }
  function sair(){
    if(raiz){raiz.removeEventListener('click',clique);raiz.removeEventListener('change',mudar);raiz.removeEventListener('submit',enviar);}
    raiz=null;controle.sair();
  }
  function montar({raiz:r,historico=false}){
    sair();raiz=r;if(historico)controle.historico();else controle.entrar();
    raiz.addEventListener('click',clique);raiz.addEventListener('change',mudar);raiz.addEventListener('submit',enviar);
    pintar();
  }
  function montarEntrada({pagina,raiz:r}){
    const alvo=pagina==='inicio'?r.querySelector('.hero .copy'):r.querySelector(pagina==='painel'?'.workspace .lead':'.workspace .intro');
    if(!alvo||r.querySelector('[data-guest-entry]'))return;
    let bloco='<div class="row" data-guest-entry><a class="btn outline small" href="#pratica-convidado">Praticar como convidado · Bancada fictícia</a></div>';
    if(pagina==='progresso'){
      const leitura=controle.contarRegistros();
      const texto=leitura.disponivel
        ? leitura.total+' '+(leitura.total===1?'registro local disponível':'registros locais disponíveis')+' nesta bancada.'
        : 'Não foi possível consultar os registros da prática fictícia.';
      bloco='<section class="panel" data-guest-entry data-guest-progress aria-labelledby="guest-progress-title"><h2 id="guest-progress-title">Histórico da prática fictícia</h2><p role="status">'+seguro(texto)+'</p><p class="fine">Separado dos resultados do diagnóstico. Não indica acertos, nota ou domínio.</p><a class="btn outline small" href="#pratica-convidado/historico">Ver histórico da prática fictícia</a></section>';
    }
    alvo.insertAdjacentHTML(pagina==='inicio'?'beforeend':'afterend',bloco);
  }
  return Object.freeze({montar, montarEntrada, sair});
}
