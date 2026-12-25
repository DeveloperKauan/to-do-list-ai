// Interface EXCLUSIVA da bancada sintética. Não importada pelo app público.
// Toda exibição de metadados usa textContent; nenhuma mutação, Storage ou raw.
const $=s=>document.querySelector(s);
const modo='fixture_sintetica_sem_recebimento', nf=new Intl.NumberFormat('pt-BR');
const estados=Object.freeze({candidata_privada_retida:'Candidata privada retida',reserva_privada:'Reserva privada',
  consulta_sem_projecao:'Referência sem projeção'});
const tipos=Object.freeze({texto_conferido:'Texto declarado',recorte_integral_texto_auxiliar:'Recorte integral + texto auxiliar',
  texto_com_recorte_contexto:'Texto + recorte de contexto'});
const camposBase=Object.freeze([
  ['edicao','Edição',true],['serie','Série',false],['aplicacao','Aplicação',false],['dia','Dia',false],
  ['cadernoId','Identidade do caderno',false],['disciplina','Disciplina sugerida',false],
  ['idiomaDocumentado','Idioma documentado',false],['assunto','Assunto sugerido no índice',false],
  ['habilidade','Habilidade sugerida no índice',false],['estado','Estado da projeção',true],['tipoConteudo','Tipo declarado',false],
]);
const estadosEtiqueta=Object.freeze({
  sugerida_pendente:'Sugestão pendente',revisao_editorial_declarada:'Revisão declarada, não verificada',
  retida:'Etiqueta retida',sem_registro:'Sem registro de etiqueta',nao_aplicada_neste_recorte:'Não aplicada neste recorte'
});
const camposComEtiquetas=Object.freeze([...camposBase,['codigoAssunto','Etiqueta de assunto simulada',true],
  ['estadoEtiqueta','Estado de etiqueta simulada',true]]);
let comEtiquetas=false,campos=camposBase;
const modoEtiqueta='fixture_sintetica_sem_efeito', vocabularioId='prepara.provao-assuntos-privados';
const resumoEtiquetaCampos=['vocabularioId','vocabularioVersao','modo','registrosManifesto','registrosCandidatas',
  'candidatasPendentes','candidatasRevisaoDeclarada','candidatasRetidas','candidatasSemRegistro','registrosForaCandidatas',
  'vinculosAssuntoCandidatas','revisoesVerificadas','qaHumanaVerificada','publicaveis','pontuaveis'];
const etiquetaCampos=['estado','assuntos','vocabularioId','vocabularioVersao','modo','classificacao','revisaoEditorialDeclarada',
  'revisaoVerificada','qaHumana','publicavel','treinoAtivo','pontuavel'];
// Whitelist EXATA das quatro etiquetas do manifesto artificial desta
// bancada; não é a taxonomia integral nem um filtro editorial real.
const rotulosFixture=Object.freeze({
  'lp.compreensao-textual':'Compreensão textual',
  'lp.generos-discursivos':'Gêneros discursivos',
  'lit.analise-literaria':'Análise literária',
  'lit.historia-literaria':'História literária'
});
const etiquetaExata=(codigo,rotulo)=>typeof codigo==='string'&&Object.hasOwn(rotulosFixture,codigo)&&rotulosFixture[codigo]===rotulo;
const gates=Object.freeze({
  conteudoDisponivel:'Conteúdo disponível',respostaDisponivel:'Resposta disponível',
  estruturaVerificada:'Estrutura verificada',apoioVerificado:'Apoio verificado',folhaDefinitiva:'Folha definitiva confirmada',
  direitosVerificados:'Direitos verificados',qaHumana:'Revisão humana confirmada',treinoAtivo:'Treino ativo',
  pontuavel:'Pontuável',publicado:'Publicado'
});
const resumoCampos=['referenciasConsulta','cadernosProjetados','posicoesNominaisProjetadas','reservasForaIndice',
  'candidatasPrivadas','reservasReferenciadas','referenciasSemProjecao','completas','aptas','liberadas','pontuaveis','publicadas'];
const fichaCampos=['id','edicao','serie','aplicacao','dia','cadernoId','codigoCaderno','versao','numero','paginaPdf','disciplina',
  'idiomaDocumentado','assunto','habilidade','classificacao','estado','tipoConteudo','vinculosMidiaDeclarados','modo','escopo',...Object.keys(gates)];
const nat=v=>Number.isSafeInteger(v)&&v>=0;
const idOk=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9._-]{0,95}$/.test(v);
const texto=v=>typeof v==='string'&&v.length>0&&v.length<=280;
const obj=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
function exigir(ok){if(!ok)throw new TypeError('Fotografia incompatível');}
function el(tag,conteudo,classe){
  const e=document.createElement(tag);
  if(conteudo!==undefined)e.textContent=String(conteudo);
  if(classe)e.className=classe;
  return e;
}
function fmt(k,v){
  if(v===null)return 'Não documentado';
  if(k==='estado')return estados[v]??v;
  if(k==='estadoEtiqueta')return estadosEtiqueta[v]??v;
  if(k==='tipoConteudo')return tipos[v]??v;
  if(k==='idiomaDocumentado')return v==='nao_documentado'?'Não documentado':v==='en'?'Inglês':v;
  if(k==='serie')return v+'ª série';
  if(k==='dia')return v+'º dia';
  if(k==='aplicacao')return {principal:'Principal',extra:'Extra',reaplicacao:'Reaplicação'}[v]??v;
  return String(v);
}
function validarResumo(r){
  const tem=!!r&&Object.hasOwn(r,'etiquetas');
  exigir(obj(r,['modo',...resumoCampos,...(tem?['etiquetas']:[])])&&r.modo===modo&&resumoCampos.every(k=>nat(r[k]))&&
    ['completas','aptas','liberadas','pontuaveis','publicadas'].every(k=>r[k]===0));
  exigir(r.candidatasPrivadas+r.reservasReferenciadas+r.referenciasSemProjecao===r.referenciasConsulta&&
    r.candidatasPrivadas+r.reservasReferenciadas+r.reservasForaIndice===r.posicoesNominaisProjetadas);
  if(tem){
    const e=r.etiquetas;
    exigir(obj(e,resumoEtiquetaCampos)&&e.vocabularioId===vocabularioId&&e.vocabularioVersao===1&&e.modo===modoEtiqueta&&
      resumoEtiquetaCampos.slice(3).every(k=>nat(e[k]))&&
      ['revisoesVerificadas','qaHumanaVerificada','publicaveis','pontuaveis'].every(k=>e[k]===0)&&
      e.registrosManifesto===e.registrosCandidatas+e.registrosForaCandidatas&&
      e.registrosCandidatas===e.candidatasPendentes+e.candidatasRevisaoDeclarada+e.candidatasRetidas&&
      r.candidatasPrivadas===e.registrosCandidatas+e.candidatasSemRegistro);
  }
  return r;
}
function validarEtiquetas(e,f){
  exigir(obj(e,etiquetaCampos)&&e.modo===modoEtiqueta&&e.vocabularioId===vocabularioId&&e.vocabularioVersao===1&&
    Object.hasOwn(estadosEtiqueta,e.estado)&&Array.isArray(e.assuntos)&&e.assuntos.length<=6&&
    e.assuntos.every(a=>obj(a,['codigo','rotulo'])&&etiquetaExata(a.codigo,a.rotulo))&&
    new Set(e.assuntos.map(a=>a.codigo)).size===e.assuntos.length&&
    ['revisaoVerificada','qaHumana','publicavel','treinoAtivo','pontuavel'].every(k=>e[k]===false)&&
    e.revisaoEditorialDeclarada===(e.estado==='revisao_editorial_declarada'));
  const candidata=f.estado==='candidata_privada_retida', aplicada=e.estado!=='nao_aplicada_neste_recorte',
    comAssuntos=['sugerida_pendente','revisao_editorial_declarada'].includes(e.estado),
    classificada=comAssuntos||e.estado==='retida';
  exigir(candidata===aplicada&&(comAssuntos?e.assuntos.length>0:e.assuntos.length===0)&&
    e.classificacao===(classificada?'sugerida':null));
}
function validarFicha(f){
  exigir(obj(f,[...fichaCampos,...(comEtiquetas?['etiquetas']:[])])&&f.modo===modo&&f.escopo==='revisao_documental_privada_somente_metadados'&&
    f.classificacao==='sugerida'&&idOk(f.id)&&idOk(f.cadernoId)&&f.id===f.cadernoId+'-q'+String(f.numero).padStart(2,'0')&&
    [2023,2024,2025,2026].includes(f.edicao)&&[1,2,3].includes(f.serie)&&[1,2].includes(f.dia)&&
    ['principal','extra','reaplicacao'].includes(f.aplicacao)&&f.versao===1&&/^\d{3}$/.test(f.codigoCaderno)&&
    nat(f.numero)&&f.numero>0&&nat(f.paginaPdf)&&f.paginaPdf>0&&texto(f.disciplina)&&
    (f.idiomaDocumentado===null||f.idiomaDocumentado==='en')&&['assunto','habilidade'].every(k=>f[k]===null||texto(f[k]))&&
    Object.hasOwn(estados,f.estado)&&(f.tipoConteudo===null||Object.hasOwn(tipos,f.tipoConteudo))&&
    (f.vinculosMidiaDeclarados===null||nat(f.vinculosMidiaDeclarados))&&Object.keys(gates).every(k=>f[k]===false));
  const candidata=f.estado==='candidata_privada_retida',reserva=f.estado==='reserva_privada';
  exigir(candidata
    ? f.tipoConteudo!==null&&nat(f.vinculosMidiaDeclarados)
    : f.tipoConteudo===null&&f.vinculosMidiaDeclarados===(reserva?0:null));
  if(comEtiquetas)validarEtiquetas(f.etiquetas,f);
  return f;
}
function validarBusca(r,cursor){
  exigir(obj(r,['modo','itens','total','proximo','facetas'])&&r.modo===modo&&Array.isArray(r.itens)&&r.itens.length<=12&&nat(r.total)&&
    (r.proximo===null||r.proximo===cursor+12)&&obj(r.facetas,campos.map(([k])=>k)));
  exigir(r.itens.length===Math.max(0,Math.min(12,r.total-cursor))&&
    r.proximo===(cursor+12<r.total?cursor+12:null));
  r.itens.forEach(validarFicha);
  exigir(new Set(r.itens.map(f=>f.id)).size===r.itens.length);
  for(const [k] of campos){
    const vs=r.facetas[k],codigo=k==='codigoAssunto';
    exigir(Array.isArray(vs)&&vs.every(v=>obj(v,codigo?['valor','rotulo','total']:['valor','total'])&&
      texto(v.valor)&&nat(v.total)&&(!codigo||etiquetaExata(v.valor,v.rotulo))&&
      (k!=='estadoEtiqueta'||Object.hasOwn(estadosEtiqueta,v.valor))));
    exigir(new Set(vs.map(v=>v.valor)).size===vs.length);
  }
  if(comEtiquetas){
    const rotulos=new Map(r.facetas.codigoAssunto.map(v=>[v.valor,v.rotulo]));
    for(const f of r.itens)for(const a of f.etiquetas.assuntos)exigir(rotulos.get(a.codigo)===a.rotulo);
  }
  return r;
}
async function json(url){
  const r=await fetch(url,{cache:'no-store',headers:{Accept:'application/json'}});
  exigir(r.ok);return r.json();
}
function status(t,erro=false){
  const n=$('#status');n.setAttribute('role',erro?'alert':'status');n.textContent=t;
}
const resumoLabels={
 referenciasConsulta:'Referências do índice público',cadernosProjetados:'Cadernos com projeção fictícia',
 posicoesNominaisProjetadas:'Posições em projeções fictícias',candidatasPrivadas:'Candidatas simuladas retidas',
 reservasReferenciadas:'Reservas simuladas no índice',referenciasSemProjecao:'Referências sem projeção de teste',
 reservasForaIndice:'Reservas nominais fora do índice',liberadas:'Liberadas para treino (nenhuma)'
};
function mostrarResumo(r){
  $('#resumo').replaceChildren(...Object.entries(resumoLabels).map(([k,rotulo])=>{
    const d=el('div');d.append(el('strong',nf.format(r[k])),el('span',rotulo));return d;
  }));
  if(comEtiquetas){
    const e=r.etiquetas,box=el('div',undefined,'review-notice');box.id='resumo-etiquetas';
    box.append(el('strong','Etiquetas editoriais fictícias · vocabulário V'+e.vocabularioVersao),
      el('p',nf.format(e.registrosManifesto)+' registros simulados; '+nf.format(e.registrosCandidatas)+
        ' em candidatas fictícias e '+nf.format(e.registrosForaCandidatas)+' fora do recorte, não pesquisáveis como etiquetas.'),
      el('small','Pendentes: '+e.candidatasPendentes+' · revisão declarada não verificada: '+e.candidatasRevisaoDeclarada+
        ' · retidas: '+e.candidatasRetidas+' · candidatas sem registro: '+e.candidatasSemRegistro+'. Nenhuma revisão verificada ou etiqueta real.'));
    $('#resumo').after(box);
    $('#aviso-etiquetas').textContent='Etiquetas privadas aqui são somente artificiais, distintas de assunto e habilidade sugeridos no índice. Não representam cobertura real.';
  }
}

let geracao=0,aplicados={termo:'',filtros:{},cursor:0},globais=null,ultimaLista=null,ultimoId=null,pronto=false;
function lerForm(){
  const dados=new FormData($('#filtros'));
  return {termo:String(dados.get('q')??''),filtros:Object.fromEntries(campos
    .map(([k])=>[k,dados.getAll(k).map(String).filter(Boolean)]).filter(([,vs])=>vs.length))};
}
function controles(facetas,rascunho){
  globais??=facetas;
  $('#termo').value=rascunho.termo;
  const blocos=campos.map(([k,rotulo,multi])=>{
    const selecionados=rascunho.filtros[k]??[],total=new Map(facetas[k].map(v=>[v.valor,v.total]));
    const valores=[...new Set([...globais[k].map(v=>v.valor),...facetas[k].map(v=>v.valor),...selecionados])];
    const rotulos=k==='codigoAssunto'?new Map([...globais[k],...facetas[k]].map(v=>[v.valor,v.rotulo])):null;
    const nome=v=>rotulos?rotulos.get(v)??v:fmt(k,v);
    const bloco=el(multi?'fieldset':'div',undefined,'review-field');
    if(multi){
      bloco.append(el('legend',rotulo));
      const linha=el('div',undefined,'multi');
      for(const [i,v] of valores.entries()){
        const inp=el('input');inp.type='checkbox';inp.name=k;inp.value=v;inp.id=k+'-'+i;inp.checked=selecionados.includes(v);
        const label=el('label');label.htmlFor=inp.id;label.append(inp,el('span',nome(v)+' · '+nf.format(total.get(v)??0)));linha.append(label);
      }
      bloco.append(linha);
    }else{
      const label=el('label',rotulo);label.htmlFor='f-'+k;
      const select=el('select');select.name=k;select.id='f-'+k;
      const todos=el('option','Todos');todos.value='';select.append(todos);
      for(const v of valores){
        const opt=el('option',nome(v)+' · '+nf.format(total.get(v)??0));opt.value=v;select.append(opt);
      }
      select.value=selecionados[0]??'';bloco.append(label,select);
    }
    return bloco;
  });
  $('#campos').replaceChildren(...blocos);
}
function ocupar(ocupado){
  for(const c of $('#filtros').querySelectorAll('button,input,select'))c.disabled=ocupado;
  if(ocupado){$('#anterior').disabled=true;$('#proxima').disabled=true;}
}
function ident(f){return f.edicao+' · '+f.serie+'ª série · '+fmt('aplicacao',f.aplicacao)+' · '+f.dia+'º dia · Cód. '+f.codigoCaderno+' · V'+f.versao;}
function rotulo(f){return 'Questão '+f.numero+' · página PDF '+f.paginaPdf;}
function midia(f){return f.vinculosMidiaDeclarados===null?'Sem projeção de mídia':
  nf.format(f.vinculosMidiaDeclarados)+' vínculo(s) declarado(s); não confirma a existência ou ausência de imagem legível.';}
function badge(f){const b=el('span',estados[f.estado],'review-badge');b.dataset.estado=f.estado;return b;}
function rotuloEtiquetas(f){
  const e=f.etiquetas;
  return 'Etiquetas simuladas: '+estadosEtiqueta[e.estado]+(e.assuntos.length?' · '+e.assuntos.map(a=>a.rotulo).join(' · '):'');
}
function cartao(f){
  const a=el('article',undefined,'review-record');a.dataset.id=f.id;
  a.append(badge(f),el('h3',rotulo(f)),el('p',ident(f),'fine'),el('p',f.disciplina+' · '+fmt('idiomaDocumentado',f.idiomaDocumentado)));
  if(f.assunto!==null)a.append(el('small','Assunto sugerido: '+f.assunto));
  if(comEtiquetas)a.append(el('small',rotuloEtiquetas(f)));
  a.append(el('small',midia(f)));
  const l=el('a','Ver ficha de revisão','btn outline');l.href='#ficha/'+encodeURIComponent(f.id);
  l.setAttribute('aria-label','Ver ficha de revisão · '+rotulo(f)+' · '+ident(f));a.append(l);
  return a;
}
function mostrarLista(r,cursor,rascunho){
  ultimaLista={r,cursor};
  controles(r.facetas,rascunho);
  const lista=$('#resultados');
  lista.replaceChildren(...(r.itens.length?r.itens.map(cartao):[el('p','Nenhuma referência corresponde aos filtros.','panel')]));
  $('#quantidade').textContent=nf.format(r.total)+' referência(s) de metadados · '+(r.itens.length?nf.format(cursor+1)+'–'+nf.format(cursor+r.itens.length):'0')+' exibidas';
  $('#pagina').textContent=r.itens.length?'Página '+nf.format(Math.floor(cursor/12)+1):'Sem resultados';
  $('#anterior').disabled=cursor===0;$('#proxima').disabled=r.proximo===null;
  ocupar(false);
  status(nf.format(r.total)+' referência(s) encontradas nesta fotografia de teste.');
}
function estaLista(){return location.hash===''||location.hash==='#lista';}
function focarLista(id=null){
  const a=id&&[...$('#resultados').querySelectorAll('article')].find(c=>c.dataset.id===id)?.querySelector('a');
  (a||$('#resultados-titulo')).focus();
}
async function buscar({rascunho=aplicados,foco=null,focar=true}={}){
  const g=++geracao,cursor=aplicados.cursor;
  ultimaLista=null;ocupar(true);status('Buscando referências…');
  $('#resultados').replaceChildren();$('#quantidade').textContent='';$('#pagina').textContent='';
  const p=new URLSearchParams({cursor:String(cursor),q:aplicados.termo});
  for(const [k,vs] of Object.entries(aplicados.filtros))for(const v of vs)p.append(k,v);
  try{
    const r=validarBusca(await json('/fixture/buscar?'+p.toString()),cursor);
    if(g!==geracao||!estaLista())return;
    mostrarLista(r,cursor,rascunho);if(focar)focarLista(foco);
  }catch{
    if(g!==geracao||!estaLista())return;
    ocupar(false);$('#anterior').disabled=true;$('#proxima').disabled=true;
    status('Não foi possível abrir esta fotografia. Aplique os filtros novamente.',true);if(focar)focarLista();
  }
}
function tituloFicha(t){
  const h=el('h2',t);h.id='detalhe-titulo';h.tabIndex=-1;return h;
}
function detalhes(f){
  const h=tituloFicha(rotulo(f)),d=el('dl');
  const linhas=[
    ['Identidade',ident(f)],['ID canônico',f.id],['Caderno',f.cadernoId],
    ['Disciplina sugerida',f.disciplina],['Idioma documentado',fmt('idiomaDocumentado',f.idiomaDocumentado)],
    ['Assunto sugerido no índice',f.assunto??'Não documentado'],['Habilidade sugerida no índice',f.habilidade??'Não documentada'],
    ['Tipo declarado',f.tipoConteudo===null?'Indisponível':fmt('tipoConteudo',f.tipoConteudo)],['Mídia',midia(f)]
  ];
  for(const [k,v] of linhas)d.append(el('dt',k),el('dd',v));
  const lista=el('ul');for(const [k,v] of Object.entries(gates)){
    const li=el('li',v+': não');li.dataset.gate=k;lista.append(li);
  }
  $('#ficha').replaceChildren(h,badge(f),el('p','Fotografia sintética de metadados. O estado não autoriza acesso ao conteúdo nem uma tentativa.'),d);
  if(comEtiquetas){
    const e=f.etiquetas,sec=el('section');sec.id='ficha-etiquetas';
    sec.append(el('h3','Etiquetas editoriais simuladas'),el('p',estadosEtiqueta[e.estado]));
    if(e.assuntos.length){
      const as=el('ul');for(const a of e.assuntos)as.append(el('li',a.rotulo+' ('+a.codigo+')'));sec.append(as);
    }else sec.append(el('p','Nenhuma etiqueta aplicada nesta ficha.'));
    sec.append(el('small','Vocabulário V'+e.vocabularioVersao+' · revisão verificada: não · QA humana: não · publicável: não.'));
    $('#ficha').append(sec);
  }
  $('#ficha').append(el('h3','Verificações independentes'),lista,
    el('p','Enunciado, alternativas, imagem, resposta e resolução indisponíveis nesta bancada. '+
      (comEtiquetas?'Etiquetas de teste não autorizam uso.':'Etiquetas privadas aguardam validação separada.')));
  h.focus();
}
function indisponivel(mensagem='Ficha indisponível nesta fotografia de teste. Nenhuma referência foi substituída.'){
  const h=tituloFicha('Ficha indisponível');$('#ficha').replaceChildren(h,el('p',mensagem));h.focus();
}
async function abrir(id){
  const g=++geracao;ultimoId=idOk(id)?id:null;
  $('#lista').hidden=true;$('#detalhe').hidden=false;
  $('#ficha').replaceChildren(tituloFicha('Abrindo ficha…'));status('Carregando ficha de metadados…');
  if(!ultimoId){indisponivel();status('Ficha indisponível.');return}
  try{
    const r=await json('/fixture/ficha?'+new URLSearchParams({id}).toString());
    exigir(obj(r,['modo','estado','ficha'])&&r.modo===modo);
    if(g!==geracao||estaLista())return;
    if(r.estado==='indisponivel'&&r.ficha===null){indisponivel();status('Ficha indisponível.');return}
    exigir(r.estado==='somente_metadados'&&validarFicha(r.ficha).id===id);detalhes(r.ficha);
    status('Ficha de metadados aberta, somente leitura.');
  }catch{
    if(g!==geracao||estaLista())return;
    indisponivel('Não foi possível ler a ficha nesta fotografia. Volte à lista para tentar novamente.');
    status('Erro ao abrir a ficha.',true);
  }
}
function rota(){
  if(!pronto)return;
  if(estaLista()){
    ++geracao;
    const id=ultimoId;ultimoId=null;$('#detalhe').hidden=true;$('#lista').hidden=false;
    if(ultimaLista){ocupar(false);status(nf.format(ultimaLista.r.total)+' referência(s) encontradas nesta fotografia de teste.');focarLista(id);}
    else buscar({foco:id,focar:id!==null});
  }else{
    const m=location.hash.match(/^#ficha\/([^/]+)$/);let id=null;
    if(m)try{id=decodeURIComponent(m[1])}catch{}
    abrir(id);
  }
}
$('#filtros').addEventListener('submit',e=>{
  e.preventDefault();if(!pronto||!estaLista())return;
  aplicados={...lerForm(),cursor:0};buscar();
});
$('#limpar').addEventListener('click',()=>{
  aplicados={termo:'',filtros:{},cursor:0};buscar();
});
$('#anterior').addEventListener('click',()=>{
  if(!ultimaLista||aplicados.cursor===0)return;
  const rascunho=lerForm();aplicados={...aplicados,cursor:Math.max(0,aplicados.cursor-12)};buscar({rascunho});
});
$('#proxima').addEventListener('click',()=>{
  if(!ultimaLista||ultimaLista.r.proximo===null)return;
  const rascunho=lerForm();aplicados={...aplicados,cursor:ultimaLista.r.proximo};buscar({rascunho});
});
$('.skip-review').addEventListener('click',e=>{
  e.preventDefault();$('#conteudo').focus();$('#conteudo').scrollIntoView();
});
window.addEventListener('hashchange',rota);
$("#resumo").setAttribute('aria-busy','true');ocupar(true);
try{
  const resumo=validarResumo(await json('/fixture/resumo'));
  comEtiquetas=Object.hasOwn(resumo,'etiquetas');campos=comEtiquetas?camposComEtiquetas:camposBase;
  mostrarResumo(resumo);pronto=true;rota();
}catch{
  $('#resumo').textContent='Fotografia sintética indisponível.';status('Não foi possível iniciar a bancada. Nenhum resultado substituto.',true);
}finally{$('#resumo').removeAttribute('aria-busy');}
