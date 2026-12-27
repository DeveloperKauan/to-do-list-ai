// Controle de progresso da CONTA de QA; não reutiliza rascunho do convidado como
// estado de conta. O Worker continua sendo a autoridade de todas as operações.
import {criarTransicaoContaFixture,LOCK_NAME,GUARD_KEY} from '../pesquisa/cloudflare-conta-transicao-fixture/controller-v2.mjs';
import {criarProgressoConvidado} from '../motor/progresso-convidado.mjs';
import {criarJornadaConvidada} from '../motor/jornada-convidado.mjs';
const chaveLocal='prepara-convidado-v3:questoes';
export {chaveLocal};
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const code=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(x);
const iguais=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function rascunho(x){
 if(!exact(x,['ref','tentativa','versaoLote','perfilAlternativas','escolha','dica'])||
    !exact(x.ref,['id','versao','ocorrencia'])||!Object.values(x.ref).every(code)||
    !Number.isSafeInteger(x.tentativa)||x.tentativa<1||!code(x.versaoLote)||typeof x.dica!=='boolean')throw Error('Rascunho indisponível');
 const letras=x.perfilAlternativas==='A-D'?'ABCD':x.perfilAlternativas==='A-E'?'ABCDE':'';
 if(!letras||!(x.escolha===null||typeof x.escolha==='string'&&x.escolha.length===1&&letras.includes(x.escolha)))throw Error('Rascunho indisponível');
 const {ref:{id,versao,ocorrencia},tentativa,versaoLote,perfilAlternativas,escolha,dica}=x;
 return {ref:{id,versao,ocorrencia},tentativa,versaoLote,perfilAlternativas,escolha,dica};
}
function lerEstado(r){
 const x=r?.body;
 if(r?.status!==200||!exact(x,['revisao','rascunho'])||!Number.isSafeInteger(x.revisao)||x.revisao<0)throw Error('Leitura indisponível');
 return {revisao:x.revisao,rascunho:x.rascunho===null?null:rascunho(x.rascunho)};
}
const atual=r=>r?.status===200&&exact(r.body,['status'])&&['admissao_confirmada','sem_concessao_corrente'].includes(r.body.status)?r.body.status:
 r?.status===403?'acesso_nao_confirmado_403':'indisponivel';

export function criarControleContaGreenQa({transport,locks,storage,banco,publicar=()=>{}}){
 const trans=criarTransicaoContaFixture({locks,storage,transport});
 const material=criarJornadaConvidada({banco,armazenamento:storage});
 const local=criarProgressoConvidado({armazenamento:storage,autorizar:r=>banco.autorizar(r)});
 let geracao=0,ocupado=false;
 const vazio=()=>({status:'rever',remoto:null,questao:null,editado:null,aberto:false,dicaTexto:null,foto:null,rascunhosLocais:[],temChave:false,mensagem:null,historico:null});
 let v=vazio();
 const vista=()=>structuredClone({...v,ocupado});
 const pintar=()=>publicar(vista());
 function estado(s,msg){v={...vazio(),status:s,mensagem:msg};pintar();return false;}
 function sair(){geracao++;trans.invalidar();v=vazio();}
 function invalidar(){sair();pintar();}
 const vigente=g=>g===geracao;
 function fotografia(){try{return local.fotografiaImportavel();}catch{return null;}}
 function questao(x){
  if(!x)return null;
  try{
   const q=material.detalhe(x.ref);
   return q.somenteConsulta===false&&q.versaoLote===x.versaoLote&&q.perfilAlternativas===x.perfilAlternativas?q:null;
  }catch{return null;}
 }
 function aplicar(remoto,abrir=false,msg=null){
  const foto=fotografia(),q=questao(remoto.rascunho);
  v={status:'admissao_confirmada',remoto,questao:q,
    editado:remoto.rascunho?structuredClone(remoto.rascunho):null,aberto:!!q&&abrir,dicaTexto:null,
    foto,rascunhosLocais:foto?foto.rascunhos.map(x=>({tentativa:x.tentativa,titulo:questao(x)?.titulo??'Material não confirmado'})):[],
    temChave:transport.temChave(),mensagem:msg,historico:null};
  pintar();return true;
 }
 async function sobLock(fn){
  if(ocupado)return false;
  if(!locks||typeof locks.request!=='function')return estado('sem_coordenacao','Verificação entre abas indisponível.');
  const g=geracao;ocupado=true;pintar();
  try{return await locks.request(LOCK_NAME,{mode:'exclusive',ifAvailable:true},async lock=>{
   if(!vigente(g))return false;
   if(!lock)return estado('ocupado','Outra aba está verificando a conta. Tente novamente depois.');
   if(storage.getItem(GUARD_KEY)!==null)return estado('transicao_inconclusiva','A mudança de acesso anterior não foi confirmada.');
   const s=atual(await transport.current());if(!vigente(g))return false;
   if(s!=='admissao_confirmada')return estado(s,s==='acesso_nao_confirmado_403'?'Acesso não confirmado. Nenhum progresso foi inferido.':null);
   return await fn(g);
  });}
  catch{return vigente(g)?estado('indisponivel','Não foi possível confirmar esta operação. Verifique novamente; não houve nova tentativa automática.'):false;}
  finally{ocupado=false;pintar();}
 }
 async function resume(g){
  const r=await transport.progresso('resume');if(!vigente(g))return null;
  if(r.status===403){estado('acesso_nao_confirmado_403','Acesso não confirmado. Nenhum progresso foi inferido.');return null;}
  return lerEstado(r);
 }
 function consultar(abrir=false){return sobLock(async g=>{const x=await resume(g);return x?aplicar(x,abrir):false;});}
 async function transicao(acao){
  if(ocupado)return false;const g=geracao;
  ocupado=true;pintar();
  try{
   const s=await trans.verificar();
   if(!vigente(g))return false;
   if(s!==(acao==='admit'?'sem_concessao_corrente':'admissao_confirmada'))return estado(s,'Verifique o acesso para continuar.');
   const r=await trans.agir(acao);
   if(!vigente(g))return false;
   if(r!==(acao==='revoke'?'sem_concessao_corrente':'admissao_confirmada'))return estado(r,'Mudança de acesso não confirmada.');
  }finally{ocupado=false;pintar();}
  return vigente(g)?consultar(false):false;
 }
 function editar(letra){
  if(ocupado||!v.aberto||!v.questao?.opcoes.some(x=>x.id===letra))return false;
  v.editado={...v.editado,escolha:letra};pintar();return true;
 }
 function dica(){
  if(ocupado||!v.aberto||!v.editado)return false;
  const q=questao(v.editado);
  if(!q)return false;
  const a=banco.lerApoio(v.editado.ref,v.editado.versaoLote,'dica_1');
  if(!a||!iguais(a.ref,v.editado.ref)||a.versaoLote!==v.editado.versaoLote||a.etapa!=='dica_1'||typeof a.texto!=='string')return false;
  v.editado={...v.editado,dica:true};v.dicaTexto=a.texto;pintar();return true;
 }
 async function trocar(acao){
  if(ocupado||!v.aberto||!v.remoto?.rascunho||!v.editado||!questao(v.editado))return false;
  const antes=structuredClone(v.remoto),editado=structuredClone(v.editado);
  if(acao==='complete'&&(!iguais(editado,antes.rascunho)||editado.escolha===null))return false;
  return sobLock(async g=>{
   const corrente=await resume(g);if(!corrente)return false;
   if(!iguais(corrente,antes))return aplicar(corrente,false,'A conta mudou. Nenhuma nova escrita foi feita. Retome o estado lido e confirme novamente.');
   const r=await transport.progresso(acao,{revisao:antes.revisao,rascunho:editado});if(!vigente(g))return false;
   return confirmar(g,r,acao==='save'?'Rascunho salvo e confirmado na conta de teste.':'Resposta registrada e confirmada na conta de teste. Sem pontuação.',acao==='save');
  });
 }
 async function confirmar(g,r,msg,abrir=false){
  if(!vigente(g))return false;
  if(r?.status===403)return estado('acesso_nao_confirmado_403','Acesso não confirmado. Nenhum progresso foi inferido.');
  if(r?.status===409){
   const novo=await resume(g);return novo?aplicar(novo,false,'Conflito. Este pedido não foi aplicado. Confira o estado da conta e confirme uma nova ação.'):false;
  }
  if(r?.status!==200)return estado('indisponivel','Resultado não confirmado. Verifique a conta; não vamos reenviar automaticamente.');
  const gravado=lerEstado(r),atual=await resume(g);
  if(!atual)return false;
  if(!iguais(atual,gravado))return aplicar(atual,false,'O servidor respondeu, mas o estado corrente mudou. Confira a leitura nova.');
  return aplicar(atual,abrir,msg);
 }
 async function importar(tentativa){
  if(ocupado||v.status!=='admissao_confirmada'||!v.remoto||!v.foto||!transport.temChave())return false;
  const antes=structuredClone(v.remoto),foto=structuredClone(v.foto),g=geracao;
  const pendente=tentativa===null?[]:foto.rascunhos.filter(x=>x.tentativa===tentativa);
  if((tentativa!==null&&pendente.length!==1)||(!pendente.length&&!foto.historico.length))return false;
  // A pessoa escolheu o rascunho (ou somente respostas) e acionou a cópia.
  // Renovação, quando necessária, é a MESMA admissão, serializada no controller.
  if(transport.precisaRenovar()){
   ocupado=true;pintar();
   try{
    const s=await trans.verificar();if(!vigente(g))return false;
    if(s!=='admissao_confirmada')return estado(s,'Acesso não confirmado antes de renovar a prova.');
    const r=await trans.agir('renovar');
    if(!vigente(g))return false;
    if(r!=='admissao_confirmada')return estado(r,'Não foi possível renovar a prova desta mesma admissão.');
   }finally{ocupado=false;pintar();}
  }
  if(!vigente(g))return false;
  return sobLock(async g2=>{
   const corrente=await resume(g2);if(!corrente)return false;
   if(!iguais(corrente,antes)||!iguais(foto,fotografia()))
    return aplicar(corrente,false,'O progresso mudou antes da cópia. Nada foi enviado. Confira e confirme a seleção novamente.');
   const corpo={consentimento:true,revisao:antes.revisao,progresso:{v:3,sequencia:foto.sequencia,rascunhos:pendente,historico:foto.historico}};
   const r=await transport.importar(corpo);
   return confirmar(g2,r,'Cópia confirmada na conta de teste. O progresso deste navegador permanece intacto.');
  });
 }
 function historico(){
  return sobLock(async g=>{
   const r=await transport.progresso('history');if(!vigente(g))return false;
   if(r.status===403)return estado('acesso_nao_confirmado_403','Acesso não confirmado. Nenhum progresso foi inferido.');
   const x=r.body;if(r.status!==200||!exact(x,['proveniencia','historico'])||x.proveniencia!=='convidado_nao_verificado'||
    !Array.isArray(x.historico)||x.historico.length>160)throw Error('Histórico indisponível');
   const lista=x.historico.map(({revisao,...rest})=>{
    if(!Number.isSafeInteger(revisao)||revisao<1)throw Error('Histórico indisponível');
    const item=rascunho(rest);if(item.escolha===null)throw Error('Histórico indisponível');
    return {titulo:questao(item)?.titulo??'Referência não disponível nesta bancada',escolha:item.escolha,dica:item.dica};
   });
   const xAtual=await resume(g);if(!xAtual)return false;
   aplicar(xAtual,false,'Histórico da conta de teste consultado. Não indica desempenho.');
   v.historico=lista;pintar();return true;
  });
 }
 return Object.freeze({estado:vista,sair,invalidar,consultar,ativar:()=>transicao('admit'),revogar:()=>transicao('revoke'),historico,
  retomar:()=>consultar(true),editar,dica,salvar:()=>trocar('save'),concluir:()=>trocar('complete'),importar});
}
