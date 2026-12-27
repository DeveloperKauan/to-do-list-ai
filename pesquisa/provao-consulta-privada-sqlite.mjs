// Adaptador de metadados offline. A conexão é aberta e autorizada pelo
// chamador; não aceita path/URL, não lê payload e não constitui controle
// de acesso. A transação é somente leitura, para um snapshot coerente.
import {DatabaseSync,StatementSync} from 'node:sqlite';
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {criarConsultaPrivadaProvao} from './provao-consulta-privada.mjs';

const preparar=DatabaseSync.prototype.prepare;
const executar=DatabaseSync.prototype.exec;
const todos=StatementSync.prototype.all;
const fechar=StatementSync.prototype.close;
const modos=['fixture_sintetica_sem_recebimento','recebimento_privado_declarado'];
const falha=()=>new TypeError('Consulta privada SQLite inválida.');
const exigir=ok=>{if(!ok) throw falha();};
const campos=['db','indicePublico','modo','versaoRecebimento'];
const camposOpcionais=['manifestoTags'];
function argumento(a){
  exigir(a && Object.getPrototypeOf(a)===Object.prototype &&
    campos.every(k=>Object.hasOwn(a,k)) && Reflect.ownKeys(a).every(k=>{
      const d=Object.getOwnPropertyDescriptor(a,k);
      return (campos.includes(k)||camposOpcionais.includes(k)) &&
        d && d.enumerable && Object.hasOwn(d,'value');
    }));
}
function ler(db,sql,...p){
  const stmt=preparar.call(db,sql);
  try{return todos.call(stmt,...p).map(r=>({...r}));}
  finally{fechar.call(stmt);}
}
const chaveFonte=(ano,app,serie,dia,papel)=>JSON.stringify([ano,app,serie,dia,papel]);
const idFonteValido=id=>typeof id==='string' && id.length>0 && id.length<=256 &&
  !/[\u0000-\u001f\u007f]/u.test(id);
const APP=v=>v==='principal'?'principal':'reaplicacao';
const DIA=v=>v===1?'ling-nat':'mat-hum';

// Somente listas fechadas: jamais texto, alternativas, resposta, solução,
// dica, pacote_json, arquivo, alt, motivo ou BLOB. length(bytes) é metadado
// de tamanho declarado no SQLite, não leitura/validação de mídia.
const SQL=Object.freeze({
  fontes:'SELECT fonte_id,edicao,aplicacao,serie,dia,papel,sha256,tamanho_bytes,paginas,custodia_verificada FROM main.fonte LIMIT ?',
  questoes:'SELECT id,caderno_id,posicao,pagina_pdf,prova_fonte,folha_fonte,tipo_conteudo,revisao_status,folha_definitiva,treino_ativo,pontuavel,publicado FROM main.questao LIMIT ?',
  reservas:'SELECT caderno_id,posicao,pagina_pdf FROM main.reserva LIMIT ?',
  imagens:'SELECT questao_id,asset_id,tipo,sha256,length(bytes) AS tamanho_bytes FROM main.imagem LIMIT ?'
});

function projetar(db,indice,modo,versaoRecebimento){
  const cs=new Map();
  for(const r of indice.itens){
    if(!cs.has(r.cadernoId)) cs.set(r.cadernoId,{ref:r,questoes:[],reservas:[],imagens:[]});
  }
  // Escopo fechado da base V1 inteira. Um subconjunto ou qualquer linha
  // além desse universo causa falha, em vez de uma leitura "completa" falsa.
  exigir(cs.size===47 && indice.itens.length===2107);
  const nominal=[...cs.values()].reduce((s,c)=>s+(c.ref.dia===1?48:42),0);
  exigir(nominal===2112);
  const tabelas=ler(db,'PRAGMA main.table_list').filter(t=>
    t.schema==='main' && ['fonte','questao','reserva','imagem'].includes(t.name));
  // O contrato exige tabelas físicas main; não aceitar view, tabela
  // virtual ou resolução por sombra temporária como fonte da projeção.
  exigir(tabelas.length===4 && tabelas.every(t=>t.type==='table'));
  const fontes=ler(db,SQL.fontes,2*cs.size+1);
  const questoes=ler(db,SQL.questoes,nominal+1);
  const reservas=ler(db,SQL.reservas,nominal+1);
  const maxImagens=cs.size*1000;
  const imagens=ler(db,SQL.imagens,maxImagens+1);
  exigir(fontes.length===2*cs.size && questoes.length+reservas.length===nominal &&
    imagens.length<=maxImagens);

  const porTupla=new Map(), idsFontes=new Set(), shaFontes=new Set();
  for(const f of fontes){
    const k=chaveFonte(f.edicao,f.aplicacao,f.serie,f.dia,f.papel);
    // Não usar número de questão, nome de arquivo ou hash como alias de
    // identidade. Duplicatas de fonte são recusadas neste universo fechado.
    exigir(idFonteValido(f.fonte_id) && !idsFontes.has(f.fonte_id) &&
      !porTupla.has(k) && typeof f.sha256==='string' &&
      /^[a-f0-9]{64}$/.test(f.sha256) && !shaFontes.has(f.sha256));
    idsFontes.add(f.fonte_id);shaFontes.add(f.sha256);porTupla.set(k,f);
  }

  const porQuestao=new Map();
  for(const q of questoes){
    const c=cs.get(q.caderno_id);
    exigir(c && typeof q.id==='string' && !porQuestao.has(q.id));
    c.questoes.push(q);porQuestao.set(q.id,c);
  }
  for(const r of reservas){
    const c=cs.get(r.caderno_id);exigir(c);c.reservas.push(r);
  }
  for(const a of imagens){
    const c=porQuestao.get(a.questao_id);exigir(c);c.imagens.push(a);
  }

  const usados=new Set(),proj=[];
  for(const [caderno_id,c] of cs){
    const {edicao,aplicacao,serie,dia}=c.ref;
    const fonte=papel=>porTupla.get(chaveFonte(edicao,APP(aplicacao),serie,DIA(dia),papel));
    const prova=fonte('prova'),folha=fonte('gabarito');
    exigir(prova && folha && !usados.has(prova.fonte_id) && !usados.has(folha.fonte_id));
    usados.add(prova.fonte_id);usados.add(folha.fonte_id);
    // O vínculo é no caderno e tupla exatos; só depois da conferência se
    // substituem os IDs originais por aliases locais sem significado externo.
    const alias=(f,fonte_id)=>({fonte_id,caderno_id,edicao:f.edicao,aplicacao:f.aplicacao,
      serie:f.serie,dia:f.dia,papel:f.papel,sha256:f.sha256,tamanho_bytes:f.tamanho_bytes,
      paginas:f.paginas,custodia_verificada:f.custodia_verificada});
    const qs=c.questoes.map(q=>{
      exigir(q.prova_fonte===prova.fonte_id && q.folha_fonte===folha.fonte_id);
      return {...q,prova_fonte:'fonte-prova',folha_fonte:'fonte-folha'};
    });
    exigir(qs.length+c.reservas.length===(dia===1?48:42));
    proj.push({schema:'prepara.provao-rascunho-metadados/1',modo,caderno_id,
      anoAplicacao:edicao,versaoRecebimento,
      fontes:[alias(prova,'fonte-prova'),alias(folha,'fonte-folha')],
      questoes:qs.sort((a,b)=>a.posicao-b.posicao),
      reservas:c.reservas.sort((a,b)=>a.posicao-b.posicao),
      imagens:c.imagens});
  }
  exigir(usados.size===fontes.length);
  return proj;
}

// O chamador deve fornecer uma conexão nativa dedicada, configurada
// query_only, sem transação anterior. BEGIN/COMMIT apenas delimitam uma
// leitura coerente; se qualquer metadado divergir, abortar sem resultado.
// O snapshot devolvido não contém projeções/aliases e não concede acesso.
export function criarConsultaPrivadaProvaoSQLite(arg){
  let db,aberta=false;
  try{
    argumento(arg);const {indicePublico,modo,versaoRecebimento}=arg;db=arg.db;
    exigir(db && Object.getPrototypeOf(db)===DatabaseSync.prototype &&
      db.isOpen && !db.isTransaction && modos.includes(modo) &&
      Number.isSafeInteger(versaoRecebimento) && versaoRecebimento>=1);
    exigir(ler(db,'PRAGMA query_only')[0]?.query_only===1);
    const indice=abrirIndiceProvao(indicePublico);
    executar.call(db,'BEGIN DEFERRED');aberta=true;
    const projecoes=projetar(db,indice,modo,versaoRecebimento);
    // Opt-in explícito: encaminhar exclusivamente o manifesto V2 fechado
    // ao mesmo validador/consulta em RAM. A omissão mantém a interface e
    // a seleção SQL anteriores. Nenhuma tag é inferida da linha privada.
    const comEtiquetas=Object.hasOwn(arg,'manifestoTags');
    const consulta=criarConsultaPrivadaProvao({indicePublico,modo,projecoes,
      ...(comEtiquetas?{manifestoTags:arg.manifestoTags}:{})});
    const r=consulta.resumo;
    exigir(r.cadernosProjetados===47 && r.posicoesNominaisProjetadas===2112 &&
      r.referenciasConsulta===2107 && r.reservasForaIndice===5 &&
      r.referenciasSemProjecao===0 && r.completas===0 && r.aptas===0 &&
      r.liberadas===0 && r.pontuaveis===0 && r.publicadas===0);
    exigir(Object.hasOwn(r,'etiquetas')===comEtiquetas);
    if(comEtiquetas){
      const t=r.etiquetas;
      exigir(t.registrosCandidatas+t.registrosForaCandidatas===t.registrosManifesto &&
        t.candidatasPendentes+t.candidatasRevisaoDeclarada+t.candidatasRetidas+t.candidatasSemRegistro===r.candidatasPrivadas &&
        t.revisoesVerificadas===0 && t.qaHumanaVerificada===0 && t.publicaveis===0 && t.pontuaveis===0);
    }
    executar.call(db,'COMMIT');aberta=false;
    return consulta;
  }catch{
    if(aberta){
      try{executar.call(db,'ROLLBACK');}catch{/* sem detalhe privado no erro */}
    }
    throw falha();
  }
}
