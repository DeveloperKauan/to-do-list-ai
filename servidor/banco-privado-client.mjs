// Cliente da consulta editorial local, sem escrita ou estado de aluno.
// Os textos do banco entram somente por textContent. Nunca HTML/links vindos da base.
const rotulos=Object.freeze({exame:'Exame',edicao:'Edição',fase:'Fase',dia:'Dia',variante:'Caderno / variante',disciplina:'Disciplina',tipo_representacao:'Material'});
const tipos=Object.freeze({FATUAL_HOLD:'Apoio factual · privado',PEDAGOGIA_HOLD_SEM_ENUNCIADO:'Apoio pedagógico · sem enunciado',
 CONDICIONAL_HOLD:'Apoio condicionado · não é exercício',META_HOLD:'Só metadados',VISUAL_HOLD:'Visual indisponível',ANULADA_HOLD:'Anulação / exclusão documental',
 TEXTO_PRIVADO_HOLD_DECLARADO:'Texto local · não atestado integral'});
const nomes={UNICAMP:'Unicamp',ENEM:'Enem',FUVEST:'Fuvest',PROVAO:'Provão Paulista',PROVAO_PAULISTA:'Provão Paulista'};
const nome=(k,v)=>k==='tipo_representacao'?(tipos[v]||'Material não identificado'):k==='exame'?(nomes[v]||v):v;
const el=(tag,classe='',txt)=>{const n=document.createElement(tag);if(classe)n.className=classe;if(txt!=null)n.textContent=String(txt);return n;};
const botao=(txt,fn,cls='outline')=>{const b=el('button','btn '+cls,txt);b.type='button';b.addEventListener('click',fn);return b;};
const focar=n=>{n.tabIndex=-1;n.focus({preventScroll:true});n.scrollIntoView({block:'nearest'});};
const texto=(n,rotulo,valor)=>{
 if(typeof valor==='string'&&valor.trim()){
  const sec=el('div','stack');sec.append(el('h3','',rotulo));const p=el('p','',valor);p.style.whiteSpace='pre-wrap';sec.append(p);n.append(sec);
 }
};
const identidade=m=>[nome('exame',m.exame),m.edicao,m.fase==null?null:m.fase+'ª fase',m.dia==null?null:m.dia+'º dia',m.variante,m.grupo,m.idioma].filter(v=>v!==null&&v!==undefined&&v!=='').join(' · ');
const titulo=m=>'Q'+m.posicao+' · '+(m.tema||m.disciplina||'Referência documental');
const endpoint='/api/banco-privado';
// Sem localStorage/cookies, sem acesso ao estado do treinamento.
export function montarBancoPrivado(){
 let raiz, geracao=0, abortador, limparPendente;
 function sair(){
  geracao++;abortador?.abort();limparPendente=null;abortador=null;raiz=null;
 }
 function montar(cont){
  sair();raiz=cont;
  const h=el('h1','','Banco de questões');
  const intro=el('div','entreTitulo');intro.append(h);
  const voltar=el('a','btn plain small','Voltar às referências');voltar.href='#questoes';intro.append(voltar);
  cont.replaceChildren(intro,el('p','fine','Consulta editorial privada. As fichas têm estados diferentes: apoio, referência, visual pendente ou anulação. Nenhuma está liberada para treino, nota ou publicação.'));
  const form=el('form','consulta panel'), linha=el('div','linhaBusca'), lb=el('label','search'), entrada=el('input');
  entrada.type='search';entrada.name='q';entrada.maxLength=200;entrada.autocomplete='off';entrada.placeholder='Tema, disciplina ou número';
  entrada.setAttribute('aria-label','Buscar questões por metadados');lb.append(entrada);
  const buscar=el('button','btn primary','Buscar');buscar.type='submit';linha.append(lb,buscar);form.append(linha);
  const refinamento=el('div','refinar'), controles={};
  for(const [k,v] of Object.entries(rotulos)){
   const l=el('label','stack'),label=el('span','',v),sel=el('select');
   sel.name=k;sel.setAttribute('aria-label',v);sel.add(new Option('Todos',''));
   l.append(label,sel);refinamento.append(l);controles[k]=sel;
  }
  const extras=el('details');extras.append(el('summary','','Filtros'),refinamento);
  const aplicar=el('button','btn soft small','Aplicar filtros');aplicar.type='submit';
  const acoes=el('div','row');acoes.append(aplicar,botao('Limpar filtros',()=>{form.reset();listar(0);},'plain small'));extras.append(acoes);form.append(extras);
  const resposta=el('section','respostas stack'),status=el('p','fine');status.setAttribute('role','status');
  const cards=el('div','fichas'), pag=el('div','row');
  resposta.append(status,cards,pag);
  const ficha=el('section','stack');
  const visivel=(n,on)=>{n.hidden=!on;n.style.display=on?'':'none';};visivel(ficha,false);
  cont.append(form,resposta,ficha);
  form.addEventListener('submit',e=>{e.preventDefault();listar(0);});
  let origem=null, consultaPagina=null, filtrosCarregados=false;
  const esconderFicha=()=>{visivel(ficha,false);ficha.replaceChildren();visivel(form,true);visivel(resposta,true);};
  function vigente(g){return raiz===cont&&cont.isConnected&&geracao===g;}
  async function pedir(p, fn, falha, cancelado=()=>{}){
   abortador?.abort();limparPendente?.();limparPendente=cancelado;abortador=new AbortController();const ac=abortador,g=++geracao;
   try{
    const r=await fetch(endpoint+'?'+new URLSearchParams(p),{method:'GET',credentials:'omit',cache:'no-store',
     headers:{'X-Prepara-Consulta':'1'},signal:ac.signal});
    if(!r.ok)throw Error();
    const d=await r.json();
    if(vigente(g))fn(d);
   }catch(e){if(vigente(g)&&!ac.signal.aborted)falha();}
   finally{if(vigente(g))limparPendente=null;}
  }
  function parametros(){
   const p={acao:'listar'};
   for(const [k,v] of new FormData(form))if(v.trim())p[k]=v.trim();
   return p;
  }
  function listar(offset=0, manter=false){
   esconderFicha();cards.replaceChildren();pag.replaceChildren();status.textContent='Consultando banco privado…';
   if(!manter)consultaPagina=parametros();
   pedir({...consultaPagina,offset:String(offset)},d=>{
    if(!filtrosCarregados){
     for(const k of Object.keys(controles))for(const v of d.facetas[k]||[])controles[k].add(new Option(nome(k,v),String(v)));
     filtrosCarregados=true;
    }
    status.textContent=d.total===0?'Nenhuma referência com esses filtros.':
      d.total.toLocaleString('pt-BR')+(d.total===1?' posição · ':' posições · ')+(d.offset+1)+'–'+(d.offset+d.linhas.length)+' nesta página';
    for(const m of d.linhas){
     const card=el('article','panel ficha'), top=el('div','row');
     top.append(el('span','numero','Q'+m.posicao));
     const label=el('div');label.append(el('small','',identidade(m)),el('h3','',m.tema||m.disciplina||'Referência documental'));
     top.append(label);card.append(top,el('p','fine',tipos[m.tipo_representacao]||'Material não identificado'));
     const b=botao('Abrir ficha',()=>abrir(m.id,b),'plain small');
     card.append(b);cards.append(card);
    }
    const anterior=botao('Anterior',()=>listar(Math.max(0,d.offset-d.limite),true),'outline small');
    const proxima=botao('Próxima',()=>listar(d.offset+d.limite,true),'outline small');
    anterior.disabled=d.offset===0;proxima.disabled=d.offset+d.limite>=d.total;
    if(d.total>d.limite)pag.append(anterior,proxima);
    if(manter)focar(status);
   },()=>{status.textContent='Não foi possível consultar o banco privado. Tente novamente.';});
  }
  function apoio(sec,d,id,alinea=null){
   texto(sec,'Enunciado / representação disponível',d.prompt);
   if(d.alternativas?.length){
    const box=el('div','stack');box.append(el('h3','','Alternativas disponíveis'));
    for(const o of d.alternativas)box.append(el('p','',o.rotulo+' · '+o.texto));
    sec.append(box);
   }
   for(const [k,rotulo] of [['como_comecar','Como começar'],['dica1','Dica 1'],['dica2','Dica 2']])texto(sec,rotulo,d[k]);
   if(d.resolucao_disponivel){
    const sol=el('div','stack');sol.setAttribute('aria-live','polite');
    const revele=botao('Mostrar resolução / erro comum',()=>{
     revele.disabled=true;sol.textContent='Abrindo apoio…';
     const p={acao:'resolucao',id};if(alinea!==null)p.alinea=alinea;
     pedir(p,r=>{
      sol.replaceChildren();texto(sol,'Resolução disponível',r.solucao);texto(sol,'Erro comum',r.erro_comum);
      if(!sol.hasChildNodes())sol.textContent='Explicação textual indisponível.';
     },()=>{sol.textContent='Não foi possível abrir a resolução.';revele.disabled=false;},()=>{sol.textContent='';revele.disabled=false;});
    });
    sec.append(revele,sol);
   }
  }
  function abrir(id,b){
   origem=b;visivel(form,false);visivel(resposta,false);visivel(ficha,true);
   const back=botao('Voltar aos resultados',()=>{
    // Uma resposta atrasada não pode recolocar a ficha ou revelar resolução.
    geracao++;abortador?.abort();limparPendente=null;esconderFicha();origem?.focus();
   },'plain small');
   const espera=el('p','fine','Abrindo ficha…');espera.setAttribute('role','status');
   ficha.replaceChildren(back,espera);
   pedir({acao:'detalhe',id},d=>{
    const m=d.questao,card=el('article','panel stack'),h2=el('h2','',titulo(m));
    card.append(el('small','',identidade(m)),h2,el('p','fine',tipos[m.tipo_representacao]||'Material não identificado'));
    if(!d.prompt)card.append(el('p','fine','Enunciado textual não disponível nesta consulta. Não substitui o original.'));
    card.append(el('p','fine','Figuras, contextos documentais e fontes internas não são exibidos nesta tela.'));
    apoio(card,d,m.id);
    for(const a of d.alineas){
     const sec=el('section','panel stack');sec.append(el('h3','','Alínea '+a.rotulo));apoio(sec,a,m.id,a.id);card.append(sec);
    }
    ficha.replaceChildren(back,card);focar(h2);
   },()=>{espera.textContent='Ficha indisponível. Volte aos resultados e tente outra vez.';});
  }
  listar();
 }
 return Object.freeze({montar,sair});
}
