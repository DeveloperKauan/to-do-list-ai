// Consulta offline de revisão documental privada do Provão. Não é catálogo
// do aluno, runtime de treino, autorização ou armazenamento. Só recebe a
// projeção fechada já usada pela ponte editorial; nenhum acesso a arquivo/DB.
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {buscar as buscarIndice, normal} from '../prepara/acervo-indice.js';
import {inspecionarProjecaoRascunhoProvao} from './provao-rascunho-metadados.mjs';
import {criarTagsPrivadasProvao,vocabularioTagsProvaoV1} from './provao-tags-privadas.mjs';

const modos=['fixture_sintetica_sem_recebimento','recebimento_privado_declarado'];
const estados=['candidata_privada_retida','reserva_privada','consulta_sem_projecao'];
const filtrosConsulta=Object.freeze(Object.fromEntries([
  'edicao','serie','aplicacao','dia','cadernoId','disciplina','idiomaDocumentado',
  'assunto','habilidade','estado','tipoConteudo'].map(k=>[k,k])));
const camposComEtiquetas=Object.freeze({...filtrosConsulta,estadoEtiqueta:'estadoEtiqueta'});
const estadosEtiqueta=['sugerida_pendente','revisao_editorial_declarada','retida','sem_registro','nao_aplicada_neste_recorte'];
const vocabularioPorCodigo=new Map(vocabularioTagsProvaoV1.entradas.map(t=>[t.codigo,t.rotulo]));
const modoEtiqueta=Object.freeze({fixture_sintetica_sem_recebimento:'fixture_sintetica_sem_efeito',
  recebimento_privado_declarado:'projecao_privada_declarada'});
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
function etiquetasDe(ref,privada,indiceTags){
  if(!indiceTags) return undefined;
  const t=indiceTags.consultar(ref.id);
  exigir(t.estado!=='indisponivel'); // mesmo índice exato, sem alias
  const candidata=privada?.estado===estados[0];
  // Tag documental não muda estado de recebimento. Não expor nem tornar
  // pesquisáveis tags positivas em reservas ou referências sem projeção.
  const f=candidata?t.ficha:null;
  const estado=candidata?t.estado:'nao_aplicada_neste_recorte';
  return Object.freeze({estado,assuntos:Object.freeze(f?f.assuntos.map(a=>Object.freeze({codigo:a.codigo,rotulo:a.rotulo})):[]),
    vocabularioId:indiceTags.resumo.vocabularioId,vocabularioVersao:indiceTags.resumo.vocabularioVersao,
    modo:indiceTags.resumo.modo,classificacao:f?'sugerida':null,
    revisaoEditorialDeclarada:f?.revisaoEditorialDeclarada??false,
    revisaoVerificada:false,qaHumana:false,publicavel:false,treinoAtivo:false,pontuavel:false});
}
function ficha(ref,privada,modo,indiceTags){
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
    pontuavel:false,publicado:false,
    ...(indiceTags?{etiquetas:etiquetasDe(ref,privada,indiceTags)}:{})
  });
}
function paraBusca(f,campos){
  const valores=Object.fromEntries(Object.keys(campos).map(k=>[k,
    k==='estadoEtiqueta'?f.etiquetas.estado:
    k==='idiomaDocumentado'&&f[k]===null?'nao_documentado':String(f[k]??'')]));
  const tags=f.etiquetas?.assuntos.flatMap(a=>[a.codigo,a.rotulo])??[];
  return {f,termos:normal(['Provão Paulista',f.numero,'Q'+f.numero,
    'Q'+String(f.numero).padStart(2,'0'),'C'+f.codigoCaderno,...Object.values(valores),...tags].join(' ')),
    campos:Object.fromEntries(Object.entries(valores).map(([k,v])=>[k,[normal(v),v]]))};
}
function consulta(q,campos,comEtiquetas){
  objeto(q,['termo','filtros','cursor'],[]);
  const termo=Object.hasOwn(q,'termo')?q.termo:'';
  const filtros=Object.hasOwn(q,'filtros')?q.filtros:{};
  const cursor=Object.hasOwn(q,'cursor')?q.cursor:0;
  exigir(txt(termo,200) && Number.isSafeInteger(cursor) && cursor>=0 && cursor<=10000);
  objeto(filtros,[...Object.keys(campos),...(comEtiquetas?['codigoAssunto']:[])],[]);
  const p=new URLSearchParams();
  if(termo.trim()) p.set('q',termo);
  let total=0;const codigos=[];
  for(const [k,vs] of Object.entries(filtros)){
    lista(vs,1,50);total+=vs.length;
    for(const v of vs) {
      exigir(txt(v,280) && v.length>0 && v.trim()===v);
      if(k==='codigoAssunto'){
        exigir(vocabularioPorCodigo.has(v)&&!codigos.includes(v));
        codigos.push(v);
      }else{
        if(k==='estadoEtiqueta') exigir(estadosEtiqueta.includes(v));
        p.append(k,v);
      }
    }
  }
  exigir(total<=50);
  return {p,cursor,codigos};
}

// O índice público é o artefato de catálogo confiável, já decodificado,
// nunca fornecido por estudante. As projeções são JSON fechados obtidos
// offline, um por caderno completo nominal (inclusive reservas). Não
// recebe DB/credenciais, não verifica bytes/autorizações, não expõe
// detalhes de fontes. Abrir em RAM, reaplicar a cada revisão nova.
export function criarConsultaPrivadaProvao(arg){
  objeto(arg,['indicePublico','modo','projecoes','manifestoTags'],['indicePublico','modo','projecoes']);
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
  let indiceTags=null;
  if(Object.hasOwn(arg,'manifestoTags')){
    const mt=arg.manifestoTags;
    const schema=mt&&Object.getOwnPropertyDescriptor(mt,'schema');
    // Opt-in exige contrato de selo V2, mesmo se instalado fora de ordem.
    exigir(schema&&schema.enumerable&&Object.hasOwn(schema,'value')&&schema.value==='prepara.tags-provao-privadas/2');
    indiceTags=criarTagsPrivadasProvao({indicePublico,manifesto:mt});
    exigir(indiceTags.resumo.modo===modoEtiqueta[modo]);
  }
  const campos=indiceTags?camposComEtiquetas:filtrosConsulta;
  const fichas=indice.itens.map(r=>ficha(r,privados.get(r.id),modo,indiceTags));
  const porId=new Map(fichas.map(f=>[f.id,f]));
  const indiceBusca={itens:fichas.map(f=>paraBusca(f,campos))};
  const porCodigo=new Map();
  if(indiceTags) for(const o of indiceBusca.itens) for(const a of o.f.etiquetas.assuntos){
    if(!porCodigo.has(a.codigo)) porCodigo.set(a.codigo,[]);
    porCodigo.get(a.codigo).push(o);
  }
  let resumoEtiquetas;
  if(indiceTags){
    const candidato=fichas.filter(f=>f.estado===estados[0]);
    const conta=e=>candidato.filter(f=>f.etiquetas.estado===e).length;
    const registrados=candidato.length-conta('sem_registro');
    exigir(registrados<=indiceTags.resumo.registros);
    resumoEtiquetas=Object.freeze({vocabularioId:indiceTags.resumo.vocabularioId,
      vocabularioVersao:indiceTags.resumo.vocabularioVersao,modo:indiceTags.resumo.modo,
      registrosManifesto:indiceTags.resumo.registros,registrosCandidatas:registrados,
      candidatasPendentes:conta('sugerida_pendente'),candidatasRevisaoDeclarada:conta('revisao_editorial_declarada'),
      candidatasRetidas:conta('retida'),candidatasSemRegistro:conta('sem_registro'),
      registrosForaCandidatas:indiceTags.resumo.registros-registrados,
      vinculosAssuntoCandidatas:candidato.reduce((s,f)=>s+f.etiquetas.assuntos.length,0),
      revisoesVerificadas:0,qaHumanaVerificada:0,publicaveis:0,pontuaveis:0});
  }
  const resumo=Object.freeze({
    modo,referenciasConsulta:fichas.length,cadernosProjetados:recebidos.size,
    posicoesNominaisProjetadas,reservasForaIndice,
    candidatasPrivadas:fichas.filter(f=>f.estado===estados[0]).length,
    reservasReferenciadas:fichas.filter(f=>f.estado===estados[1]).length,
    referenciasSemProjecao:fichas.filter(f=>f.estado===estados[2]).length,
    completas:0,aptas:0,liberadas:0,pontuaveis:0,publicadas:0,
    ...(indiceTags?{etiquetas:resumoEtiquetas}:{})
  });
  exigir(resumo.candidatasPrivadas+resumo.reservasReferenciadas+reservasForaIndice===
    posicoesNominaisProjetadas);
  // Mesmo buscador local usado na consulta pública: AND entre campos,
  // OR entre valores selecionados, 12 por página e facetas consistentes.
  // É vedado filtrar por enunciado, chave, dados reais ou avaliação.
  return Object.freeze({
    resumo,
    buscar(q={}){
      const {p,cursor,codigos}=consulta(q,campos,Boolean(indiceTags));
      // OR entre códigos da mesma faceta; cada posição conta uma vez,
      // mesmo com várias etiquetas. AND com os filtros do buscador existente.
      const selecionados=new Set(codigos.flatMap(c=>porCodigo.get(c)??[]));
      const sub=codigos.length?{itens:indiceBusca.itens.filter(o=>selecionados.has(o))}:indiceBusca;
      const r=buscarIndice(sub,p,cursor,campos);
      const fs=Object.fromEntries(Object.entries(r.facetas).map(([k,vs])=>
        [k,Object.freeze(vs.map(v=>Object.freeze({valor:v.valor,total:v.total})))]));
      if(indiceTags){
        // Faceta de código ignora apenas sua própria seleção. Reutiliza o
        // buscador real sobre cada subconjunto; sem duplicar algoritmo nem
        // percorrer páginas. Labels sempre do vocabulário fixo.
        fs.codigoAssunto=Object.freeze([...vocabularioPorCodigo].flatMap(([valor,rotulo])=>{
          const total=buscarIndice({itens:porCodigo.get(valor)??[]},p,0,campos).total;
          return total>0||codigos.includes(valor)?[Object.freeze({valor,rotulo,total})]:[];
        }));
      }
      const facetas=Object.freeze(fs);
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
