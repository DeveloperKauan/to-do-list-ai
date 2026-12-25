// Consulta offline de revisão documental privada do Provão. Não é catálogo
// do aluno, runtime de treino, autorização ou armazenamento. Só recebe a
// projeção fechada já usada pela ponte editorial; nenhum acesso a arquivo/DB.
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {buscar as buscarIndice, normal} from '../prepara/acervo-indice.js';
import {inspecionarProjecaoRascunhoProvao} from './provao-rascunho-metadados.mjs';

const modos=['fixture_sintetica_sem_recebimento','recebimento_privado_declarado'];
const estados=['candidata_privada_retida','reserva_privada','consulta_sem_projecao'];
const filtrosConsulta=Object.freeze(Object.fromEntries([
  'edicao','serie','aplicacao','dia','cadernoId','disciplina','idiomaDocumentado',
  'assunto','habilidade','estado','tipoConteudo'].map(k=>[k,k])));
const idOk=x=>typeof x==='string' && /^[a-z0-9][a-z0-9._-]{0,95}$/.test(x);
const txt=(v,n)=>typeof v==='string' && v.length<=n &&
  !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(v);
function exigir(ok) {if(!ok) throw new TypeError('Consulta privada de revisão inválida.');}
function objeto(x,permitidas,obrigatorias=permitidas) {
  exigir(x && Object.getPrototypeOf(x)===Object.prototype &&
    Reflect.ownKeys(x).every(k=>{
      const d=Object.getOwnPropertyDescriptor(x,k);
      return permitidas.includes(k) && d.enumerable && Object.hasOwn(d,'value');
    }) && obrigatorias.every(k=>Object.hasOwn(x,k)));
}
function lista(x,min,max) {
  exigir(Array.isArray(x) && Object.getPrototypeOf(x)===Array.prototype &&
    x.length>=min && x.length<=max && Reflect.ownKeys(x).length===x.length+1);
  for(let i=0;i<x.length;i++){
    const d=Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d && d.enumerable && Object.hasOwn(d,'value'));
  }
}
// Só fatos de identidade e classificação sugerida do índice público,
// status/contagem declarada da projeção privada. Nunca espalhar o registro
// de entrada: nenhuma URL, chave, hash, alias, path, texto ou asset local.
function ficha(ref,privada,modo){
  return Object.freeze({
    id:ref.id,edicao:ref.edicao,serie:ref.serie,aplicacao:ref.aplicacao,dia:ref.dia,
    cadernoId:ref.cadernoId,codigoCaderno:ref.codigo,versao:ref.versao,
    numero:ref.numero,paginaPdf:ref.pagina,disciplina:ref.disciplina,
    idiomaDocumentado:ref.idiomaDocumentado,assunto:ref.assunto??null,
    habilidade:ref.habilidade??null,classificacao:'sugerida',
    estado:privada?.estado??estados[2],tipoConteudo:privada?.tipoConteudo??null,
    vinculosMidiaDeclarados:privada?(privada.vinculosMidiaDeclarados??0):null,
    modo,escopo:'revisao_documental_privada_somente_metadados',
    conteudoDisponivel:false,respostaDisponivel:false,
    estruturaVerificada:false,apoioVerificado:false,folhaDefinitiva:false,
    direitosVerificados:false,qaHumana:false,treinoAtivo:false,
    pontuavel:false,publicado:false
  });
}
function paraBusca(f){
  const valores=Object.fromEntries(Object.keys(filtrosConsulta).map(k=>[k,
    k==='idiomaDocumentado'&&f[k]===null?'nao_documentado':String(f[k]??'')]));
  return {f,termos:normal(['Provão Paulista',f.numero,'Q'+f.numero,
    'Q'+String(f.numero).padStart(2,'0'),'C'+f.codigoCaderno,...Object.values(valores)].join(' ')),
    campos:Object.fromEntries(Object.entries(valores).map(([k,v])=>[k,[normal(v),v]]))};
}
function consulta(q){
  objeto(q,['termo','filtros','cursor'],[]);
  const termo=Object.hasOwn(q,'termo')?q.termo:'';
  const filtros=Object.hasOwn(q,'filtros')?q.filtros:{};
  const cursor=Object.hasOwn(q,'cursor')?q.cursor:0;
  exigir(txt(termo,200) && Number.isSafeInteger(cursor) && cursor>=0 && cursor<=10000);
  objeto(filtros,Object.keys(filtrosConsulta),[]);
  const p=new URLSearchParams();
  if(termo.trim()) p.set('q',termo);
  let total=0;
  for(const [k,vs] of Object.entries(filtros)){
    lista(vs,1,50);total+=vs.length;
    for(const v of vs) {
      exigir(txt(v,280) && v.length>0 && v.trim()===v);
      p.append(k,v);
    }
  }
  exigir(total<=50);
  return {p,cursor};
}

// O índice público é o artefato de catálogo confiável, já decodificado,
// nunca fornecido por estudante. As projeções são JSON fechados obtidos
// offline, um por caderno completo nominal (inclusive reservas). Não
// recebe DB/credenciais, não verifica bytes/autorizações, não expõe
// detalhes de fontes. Abrir em RAM, reaplicar a cada revisão nova.
export function criarConsultaPrivadaProvao(arg){
  objeto(arg,['indicePublico','modo','projecoes']);
  const {indicePublico,modo,projecoes}=arg;
  exigir(modos.includes(modo));lista(projecoes,0,47);
  const indice=abrirIndiceProvao(indicePublico);
  const referenciadas=new Set(indice.itens.map(x=>x.id));
  const recebidos=new Set(), privados=new Map();
  let posicoesNominaisProjetadas=0,reservasForaIndice=0;
  for(const p of projecoes){
    // Validador existente impõe identidade do caderno/folha, exclusões,
    // vínculo de mídia, posição, zero gates e manifesto em quarentena.
    // Nenhum selo, alias ou manifesto interno entra no DTO.
    const validado=inspecionarProjecaoRascunhoProvao(p,indicePublico);
    exigir(p.modo===modo && !recebidos.has(p.caderno_id) &&
      validado.resumo.estado==='quarentena' && validado.resumo.modo===modo &&
      validado.resumo.comprovantesVerificados===0 &&
      validado.resumo.contagens.aptas===0 && validado.resumo.contagens.completas===0 &&
      validado.resumo.liberados===0 && validado.resumo.pontuaveis===0 &&
      validado.resumo.publicados===0);
    recebidos.add(p.caderno_id);
    posicoesNominaisProjetadas+=validado.resumo.contagens.ocorrenciasNominais;
    const imagens=new Map();
    for(const a of p.imagens) imagens.set(a.questao_id,(imagens.get(a.questao_id)??0)+1);
    for(const r of p.questoes){
      exigir(referenciadas.has(r.id) && !privados.has(r.id));
      privados.set(r.id,{estado:estados[0],tipoConteudo:r.tipo_conteudo,
        vinculosMidiaDeclarados:imagens.get(r.id)??0});
    }
    for(const r of p.reservas){
      const id=p.caderno_id+'-q'+String(r.posicao).padStart(2,'0');
      // Posição excluída do índice fica apenas na contagem documental de
      // reservas: não criar ref fictícia, não classificar como anulada.
      if(!referenciadas.has(id)){reservasForaIndice++;continue;}
      exigir(!privados.has(id));
      privados.set(id,{estado:estados[1]});
    }
  }
  const fichas=indice.itens.map(r=>ficha(r,privados.get(r.id),modo));
  const porId=new Map(fichas.map(f=>[f.id,f]));
  const indiceBusca={itens:fichas.map(paraBusca)};
  const resumo=Object.freeze({
    modo,referenciasConsulta:fichas.length,cadernosProjetados:recebidos.size,
    posicoesNominaisProjetadas,reservasForaIndice,
    candidatasPrivadas:fichas.filter(f=>f.estado===estados[0]).length,
    reservasReferenciadas:fichas.filter(f=>f.estado===estados[1]).length,
    referenciasSemProjecao:fichas.filter(f=>f.estado===estados[2]).length,
    completas:0,aptas:0,liberadas:0,pontuaveis:0,publicadas:0
  });
  exigir(resumo.candidatasPrivadas+resumo.reservasReferenciadas+reservasForaIndice===
    posicoesNominaisProjetadas);
  // Mesmo buscador local usado na consulta pública: AND entre campos,
  // OR entre valores selecionados, 12 por página e facetas consistentes.
  // É vedado filtrar por enunciado, chave, dados reais ou avaliação.
  return Object.freeze({
    resumo,
    buscar(q={}){
      const {p,cursor}=consulta(q);
      const r=buscarIndice(indiceBusca,p,cursor,filtrosConsulta);
      const facetas=Object.freeze(Object.fromEntries(Object.entries(r.facetas).map(([k,vs])=>
        [k,Object.freeze(vs.map(v=>Object.freeze({valor:v.valor,total:v.total})))])));
      return Object.freeze({modo,itens:Object.freeze(r.itens.map(o=>o.f)),
        total:r.total,proximo:r.proximo,facetas});
    },
    // Visão editorial por identidade exata. Não é preview da questão
    // completa, resposta ou mídia; ausente não é corrigível nem 404 de
    // um recurso privado. No real, visualizar bytes exigirá fronteira de
    // acesso específica, verificação de conteúdo e titular autorizado.
    previsualizar(id){
      exigir(idOk(id));
      const f=porId.get(id);
      return Object.freeze(f?{modo,estado:'somente_metadados',ficha:f}:
        {modo,estado:'indisponivel',ficha:null});
    }
  });
}
