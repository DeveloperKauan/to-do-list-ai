// Cliente da consulta editorial local, sem escrita ou estado de aluno.
// Os textos do banco entram somente por textContent. Nunca HTML/links vindos da base.
const rotulos=Object.freeze({exame:'Exame',edicao:'Edição',fase:'Fase',dia:'Dia',variante:'Caderno / variante',disciplina:'Disciplina',tipo_representacao:'Material'});
const tipos=Object.freeze({FATUAL_HOLD:'Apoio factual · privado',PEDAGOGIA_HOLD_SEM_ENUNCIADO:'Apoio pedagógico · sem enunciado',
 CONDICIONAL_HOLD:'Apoio condicionado · não é exercício',META_HOLD:'Só metadados',VISUAL_HOLD:'Visual indisponível',ANULADA_HOLD:'Anulação / exclusão documental',
 TEXTO_PRIVADO_HOLD_DECLARADO:'Texto local · não atestado integral',MODELO_AUTORAL:'Modelo autoral · consulta'});
const nomes={UNICAMP:'Unicamp',ENEM:'Enem',FUVEST:'Fuvest',PROVAO:'Provão Paulista',PROVAO_PAULISTA:'Provão Paulista',AUTORAL_PREPARACAO:'Autorais Prepara'};
const nome=(k,v)=>k==='tipo_representacao'?(tipos[v]||'Material não identificado'):k==='exame'?(nomes[v]||v):k==='edicao'&&String(v)==='0'?'Não se aplica':v;
const el=(tag,classe='',txt)=>{const n=document.createElement(tag);if(classe)n.className=classe;if(txt!=null)n.textContent=String(txt);return n;};
const botao=(txt,fn,cls='outline')=>{const b=el('button','btn '+cls,txt);b.type='button';b.addEventListener('click',fn);return b;};
const focar=n=>{n.tabIndex=-1;n.focus({preventScroll:true});n.scrollIntoView({block:'nearest'});};
const texto=(n,rotulo,valor)=>{
 if(typeof valor==='string'&&valor.trim()){
  const sec=el('div','stack');sec.append(el('h3','',rotulo));const p=el('p','',valor);p.style.whiteSpace='pre-wrap';sec.append(p);n.append(sec);
 }
};
const eAutoral=m=>m.tipo_representacao==='MODELO_AUTORAL'||m.exame==='AUTORAL_PREPARACAO';
const identidade=m=>m.exame==='AUTORAL_PREPARACAO'?[nome('exame',m.exame),m.grupo,'Coleção autoral'].filter(Boolean).join(' · '):m.tipo_representacao==='MODELO_AUTORAL'?[nome('exame',m.exame),m.grupo,'Estilo de prova'].join(' · '):[nome('exame',m.exame),m.edicao,m.fase==null?null:m.fase+'ª fase',m.dia==null?null:m.dia+'º dia',m.variante,m.grupo,m.idioma].filter(v=>v!==null&&v!==undefined&&v!=='').join(' · ');
const titulo=m=>(eAutoral(m)?'Modelo ':'Q')+m.posicao+' · '+(m.tema||m.disciplina||'Referência documental');
const endpoint='/api/banco-privado';
// A letra só pertence ao DTO de revelação do pai. Não é correção de tentativa.
export function respostaEditorial(dto){
 const r=dto?.resposta;
 if(dto?.alinea!==null||!r||typeof r.letra!=='string'||!/^[A-E]$/.test(r.letra))return null;
 if(r.tipo==='RESPOSTA_MODELO_AUTORAL_GO'&&r.validade==='MODELO_AUTORAL_NAO_OFICIAL')return {titulo:'Resposta do modelo autoral',letra:r.letra,nota:'Não é gabarito oficial. Somente consulta.'};
 if(r.tipo==='GABARITO_PUBLICADO_FINALIDADE_NAO_CONFIRMADA'&&r.validade==='PRELIMINAR_NAO_DEFINITIVA')return {titulo:'Gabarito preliminar',letra:r.letra,nota:'Preliminar — não definitiva. Somente consulta.'};
 if(r.tipo==='GABARITO_PUBLICADO_FINALIDADE_NAO_CONFIRMADA'&&r.validade==='DEFINITIVIDADE_NAO_CONFIRMADA')return {titulo:'Letra publicada',letra:r.letra,nota:'Definitividade não confirmada. Somente consulta.'};
 return null;
}
// Sem localStorage/cookies, sem acesso ao estado do treinamento.
// A mesma consulta visual pode receber uma amostra AUTORAL fixa, sem API,
// sem IDs de provas e sem carregar o banco. Solução por gesto é apresentação,
// não autenticação: os textos próprios estão no arquivo estático da amostra.
export function criarConsultaAmostraAutoral(modelos){
 const limpar=x=>String(x??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const linhas=modelos.map((m,i)=>({
  id:'modelo-'+String(i+1).padStart(2,'0'),posicao:i+1,exame:m.estilo,disciplina:m.disciplina,
  tema:m.tema,grupo:m.formato,tipo_representacao:'MODELO_AUTORAL',edicao:null,fase:null,dia:null,variante:null,idioma:null
 }));
 const facetas=Object.fromEntries(['exame','disciplina','grupo'].map(k=>[k,[...new Set(linhas.map(m=>m[k]))].sort()]));
 const apoio=m=>({prompt:m.prompt,como_comecar:m.como_comecar,dica1:m.dica1,dica2:m.dica2,resolucao_disponivel:!!(m.solucao||m.erro_comum)});
 return p=>{
  if(p.acao==='listar'){
   const q=limpar(p.q).trim(),offset=Number(p.offset||0),limite=24;
   if(!Number.isSafeInteger(offset)||offset<0)throw Error('Consulta inválida');
   const resultados=linhas.filter(m=>['exame','disciplina','grupo'].every(k=>!p[k]||p[k]===m[k])&&
    (!q||limpar([m.tema,m.disciplina,nome('exame',m.exame),m.grupo,m.posicao].join(' ')).includes(q)));
   return {total:resultados.length,limite,offset,linhas:resultados.slice(offset,offset+limite),facetas};
  }
  const i=linhas.findIndex(m=>m.id===p.id);
  if(i<0)throw Error('Modelo indisponível');
  const m=modelos[i],questao=linhas[i];
  if(p.acao==='detalhe')return {questao,...apoio(m),alternativas:m.opcoes.map(o=>({rotulo:o.rotulo,texto:o.texto})),
   alineas:m.alineas.map(a=>({id:questao.id+'-'+a.rotulo,rotulo:a.rotulo,...apoio(a)}))};
  if(p.acao==='resolucao'){
   const a=p.alinea==null?m:m.alineas.find(a=>questao.id+'-'+a.rotulo===p.alinea);
   if(!a||(!a.solucao&&!a.erro_comum))throw Error('Explicação indisponível');
   return {id:questao.id,alinea:p.alinea??null,solucao:a.solucao,erro_comum:a.erro_comum};
  }
  throw Error('Consulta inválida');
 };
}
export function montarBancoPrivado({modelos=null}={}){
 const amostra=Array.isArray(modelos),consultaAmostra=amostra?criarConsultaAmostraAutoral(modelos):null;
 const tituloConsulta=amostra?'Amostra autoral — não é banco completo':'Banco de questões · Consulta privada';
 const rotulosAtivos=amostra?{exame:'Estilo de prova',disciplina:'Disciplina',grupo:'Formato'}:rotulos;
 let raiz, geracao=0, abortador, limparPendente, visual=null;
 const urlsVisuais=new Set();
 function limparImagens(){
  visual?.abort();visual=null;
  for(const url of urlsVisuais)URL.revokeObjectURL(url);
  urlsVisuais.clear();
 }
 function sair(){
  geracao++;abortador?.abort();limparPendente=null;abortador=null;limparImagens();raiz=null;
 }
 function montar(cont){
  sair();raiz=cont;
  const h=el('h1','',amostra?tituloConsulta:'Banco de questões');
  const intro=el('div','entreTitulo');intro.append(h);
  const voltar=el('a','btn plain small','Voltar às referências');voltar.href='#questoes';intro.append(voltar);
  cont.replaceChildren(intro,el('p','fine',amostra?modelos.length+' exercícios próprios inspirados em estilos de vestibular; não são questões oficiais. As explicações são abertas por escolha. Nenhuma resposta ou nota é registrada.':'Consulta editorial privada. As fichas têm estados diferentes: apoio, referência, visual pendente ou anulação. Nenhuma está liberada para treino, nota ou publicação.'));
  const form=el('form','consulta panel'), linha=el('div','linhaBusca'), lb=el('label','search'), entrada=el('input');
  entrada.type='search';entrada.name='q';entrada.maxLength=200;entrada.autocomplete='off';entrada.placeholder=amostra?'Tema, disciplina ou estilo':'Tema, disciplina ou número';
  entrada.setAttribute('aria-label',amostra?'Buscar modelos autorais':'Buscar questões por metadados');lb.append(entrada);
  const buscar=el('button','btn primary','Buscar');buscar.type='submit';linha.append(lb,buscar);form.append(linha);
  const refinamento=el('div','refinar'), controles={};
  for(const [k,v] of Object.entries(rotulosAtivos)){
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
  const esconderFicha=()=>{limparImagens();visivel(ficha,false);ficha.replaceChildren();visivel(form,true);visivel(resposta,true);};
  function vigente(g){return raiz===cont&&cont.isConnected&&geracao===g;}
  async function pedir(p, fn, falha, cancelado=()=>{}){
   abortador?.abort();limparPendente?.();limparPendente=cancelado;abortador=new AbortController();const ac=abortador,g=++geracao;
   try{
    let d;
    if(consultaAmostra)d=consultaAmostra(p);
    else{
     const r=await fetch(endpoint+'?'+new URLSearchParams(p),{method:'GET',credentials:'omit',cache:'no-store',
      headers:{'X-Prepara-Consulta':'1'},signal:ac.signal});
     if(!r.ok)throw Error();
     d=await r.json();
    }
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
    status.textContent=d.total===0?(amostra?'Nenhum modelo com esses filtros.':'Nenhuma referência com esses filtros.'):
      d.total.toLocaleString('pt-BR')+((amostra||consultaPagina.exame==='AUTORAL_PREPARACAO')?(d.total===1?' modelo · ':' modelos · '):(d.total===1?' posição · ':' posições · '))+(d.offset+1)+'–'+(d.offset+d.linhas.length)+' nesta página';
    for(const m of d.linhas){
     const card=el('article','panel ficha'), top=el('div','row');
     top.append(el('span','numero',(eAutoral(m)?'M':'Q')+m.posicao));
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
  // Recursos visuais somente da ficha local atual, em seu pai/alínea e escopo.
  // A amostra estática nunca solicita imagens do banco.
  function adicionarImagens(sec,imagens,id,escopo,alinea=null){
   if(amostra||!visual||!Array.isArray(imagens))return;
   const tiposPermitidos=escopo==='resolucao'?['SVG_AUTORAL_RESOLUCAO']:['ENUNCIADO_RASTER_PRIVADO','FIGURA_PARCIAL_PRIVADA'];
   const rotulosImagem={ENUNCIADO_RASTER_PRIVADO:'Recorte visual privado do enunciado',FIGURA_PARCIAL_PRIVADA:'Figura parcial privada — pode faltar contexto',SVG_AUTORAL_RESOLUCAO:'Esquema autoral de resolução'};
   const mimes=['image/png','image/svg+xml'];
   const controlador=visual;
   for(const im of imagens){
    if(!im||im.alinea!==alinea||!tiposPermitidos.includes(im.tipo)||!mimes.includes(im.mime)||typeof im.id!=='string')continue;
    if((im.tipo==='SVG_AUTORAL_RESOLUCAO')!==(im.mime==='image/svg+xml'))continue;
    const fig=el('figure','stack'),cap=el('figcaption','fine',rotulosImagem[im.tipo]);
    const temAlt=typeof im.alt==='string'&&im.alt.trim().length>0;
    if(!temAlt)cap.append(el('span','',' · Descrição textual não disponível.'));
    const status=el('p','fine','Abrindo imagem privada…');status.setAttribute('role','status');
    fig.append(status,cap);sec.append(fig);
    const atual=()=>raiz===cont&&fig.isConnected&&visual===controlador&&!controlador.signal.aborted;
    async function carregar(){
     try{
      const p={acao:'imagem',id,imagem:im.id,escopo};if(alinea!==null)p.alinea=alinea;
      const r=await fetch(endpoint+'?'+new URLSearchParams(p),{method:'GET',credentials:'omit',cache:'no-store',
       headers:{'X-Prepara-Consulta':'1'},signal:controlador.signal});
      if(!r.ok||r.headers.get('content-type')?.split(';')[0].trim()!==im.mime)throw Error();
      const blob=await r.blob();
      if(!atual())return;
      if(!blob.size||blob.type.split(';')[0]!==im.mime)throw Error();
      const url=URL.createObjectURL(blob);urlsVisuais.add(url);
      const img=el('img');img.alt=temAlt?im.alt:rotulosImagem[im.tipo]+': descrição textual indisponível';
      img.decoding='async';img.style.maxWidth='100%';img.style.height='auto';img.style.display='block';
      img.addEventListener('error',()=>{
       URL.revokeObjectURL(url);urlsVisuais.delete(url);
       if(atual()){status.textContent='Não foi possível exibir esta imagem.';img.replaceWith(status);}
      },{once:true});
      status.replaceWith(img);img.src=url;
     }catch{if(atual())status.textContent='Não foi possível abrir esta imagem.';}
    }
    carregar();
   }
  }
  function apoio(sec,d,id,alinea=null){
   texto(sec,amostra?'Enunciado autoral':'Enunciado / representação disponível',d.prompt);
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
      sol.replaceChildren();
      const resposta=amostra?null:respostaEditorial(r);
      if(resposta){
       const box=el('section','panel stack');
       box.append(el('h3','',resposta.titulo),el('p','','Alternativa '+resposta.letra),el('p','fine',resposta.nota));
       sol.append(box);
      }
      texto(sol,'Resolução disponível',r.solucao);texto(sol,'Erro comum',r.erro_comum);
      adicionarImagens(sol,r.imagens,id,'resolucao',alinea);
      if(!sol.hasChildNodes())sol.textContent='Explicação textual indisponível.';
     },()=>{sol.textContent='Não foi possível abrir a resolução.';revele.disabled=false;},()=>{sol.textContent='';revele.disabled=false;});
    });
    sec.append(revele,sol);
   }
  }
  function abrir(id,b){
   limparImagens();visual=new AbortController();origem=b;visivel(form,false);visivel(resposta,false);visivel(ficha,true);
   const back=botao('Voltar aos resultados',()=>{
    // Uma resposta atrasada não pode recolocar a ficha ou revelar resolução.
    geracao++;abortador?.abort();limparPendente=null;esconderFicha();origem?.focus();
   },'plain small');
   const espera=el('p','fine','Abrindo ficha…');espera.setAttribute('role','status');
   ficha.replaceChildren(back,espera);
   pedir({acao:'detalhe',id},d=>{
    const m=d.questao,card=el('article','panel stack'),h2=el('h2','',titulo(m));
    card.append(el('small','',identidade(m)),h2,el('p','fine',tipos[m.tipo_representacao]||'Material não identificado'));
    if(!d.prompt)card.append(el('p','fine','Enunciado textual não disponível nesta consulta. Um recorte visual, quando disponível, não atesta transcrição integral.'));
    if(!amostra)card.append(el('p','fine','Fontes e contextos documentais internos não são exibidos nesta tela.'));
    adicionarImagens(card,d.imagens,m.id,'enunciado');
    apoio(card,d,m.id);
    for(const a of d.alineas){
     const sec=el('section','panel stack');sec.append(el('h3','','Alínea '+a.rotulo));adicionarImagens(sec,d.imagens,m.id,'enunciado',a.id);apoio(sec,a,m.id,a.id);card.append(sec);
    }
    ficha.replaceChildren(back,card);focar(h2);
   },()=>{espera.textContent='Ficha indisponível. Volte aos resultados e tente outra vez.';});
  }
  listar();
 }
 return Object.freeze({montar,sair,titulo:tituloConsulta,entrada:amostra?'Consultar amostra autoral':'Consultar banco privado'});
}
