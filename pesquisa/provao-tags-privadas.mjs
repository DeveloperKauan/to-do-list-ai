// Contrato preparatório de etiquetas de assunto do Provão, para revisão
// editorial privada. Não é matriz oficial, publicação, prova de QA, treino,
// correção ou fonte de questões. Sem leitura de DB, arquivo ou rede.
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {selarArtefatoEditorial} from '../motor/conteudo.mjs';

// Proposta mínima controlada V1. Assunto amplo, não habilidade fina nem
// competência oficial. Não modificar V1 depois de selada para reusar revisão:
// nova versão explícita e novos vínculos cotejados. Nenhuma atribuição real.
const grupos=[
  ['mat',['Matemática'],[['numeros-proporcionalidade','Números e proporcionalidade'],
    ['algebra-funcoes','Álgebra e funções'],['geometria-medidas','Geometria e medidas'],
    ['estatistica-probabilidade','Estatística e probabilidade']]],
  ['fis',['Física'],[['movimento-forcas','Movimento e forças'],['energia-calor','Energia e calor'],
    ['ondas-optica','Ondas e óptica'],['eletricidade','Eletricidade']]],
  ['qui',['Química'],[['materia-transformacoes','Matéria e transformações'],
    ['quantidade-substancia','Quantidade de substância'],['solucoes','Soluções'],
    ['quimica-ambiente','Química e ambiente']]],
  ['bio',['Biologia'],[['ecologia','Ecologia'],['evolucao','Evolução'],['celulas','Biologia celular'],
    ['genetica','Genética'],['fisiologia','Fisiologia geral']]],
  ['lp',['Língua Portuguesa'],[['compreensao-textual','Compreensão textual'],
    ['gramatica-uso','Gramática em uso'],['generos-discursivos','Gêneros discursivos']]],
  ['lit',['Literatura'],[['analise-literaria','Análise literária'],['historia-literaria','História literária']]],
  ['en',['Inglês','Língua Inglesa'],[['compreensao-textual','Compreensão textual em inglês'],
    ['generos-multimodais','Gêneros multimodais em inglês']]],
  ['geo',['Geografia'],[['cartografia','Cartografia'],['populacao-espaco','População e espaço'],
    ['ambiente','Geografia ambiental'],['economia','Geografia econômica']]],
  ['his',['História'],[['tempo-historico','Tempo histórico'],['instituicoes-sociedades','Instituições e sociedades'],
    ['cultura','História cultural']]],
  ['fil',['Filosofia'],[['argumentacao','Argumentação'],['etica-politica','Ética e política'],
    ['conhecimento','Conhecimento']]],
  ['soc',['Sociologia'],[['relacoes-sociais','Relações sociais'],['cultura-identidade','Cultura e identidade'],
    ['trabalho-instituicoes','Trabalho e instituições']]]
];
const entradas=Object.freeze(grupos.flatMap(([prefixo,disciplinas,assuntos])=>
  assuntos.map(([id,rotulo])=>Object.freeze({codigo:prefixo+'.'+id,rotulo,
    disciplinas:Object.freeze([...disciplinas])}))));
const vocabulario=Object.freeze({
  id:'prepara.provao-assuntos-privados',versao:1,
  estado:'proposta_documental_nao_oficial',entradas
});
export const vocabularioTagsProvaoV1=vocabulario;
export const pinoVocabularioTagsProvaoV1=Object.freeze({
  id:vocabulario.id,versao:vocabulario.versao,sha256:selarArtefatoEditorial(vocabulario)
});

const modos=['fixture_sintetica_sem_efeito','projecao_privada_declarada'];
const estados=['sugerida_pendente','revisao_editorial_declarada','retida'];
const motivos=['sem_evidencia','divergencia_identidade','divergencia_disciplina',
  'visual_pendente','reserva_seguranca','reserva_editorial'];
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const idOk=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9._-]{0,95}$/.test(x);
const codigoOk=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9.-]{0,95}$/.test(x);
const registroOk=x=>typeof x==='string'&&/^rev-[a-f0-9]{16,64}$/.test(x);
function exigir(ok){if(!ok)throw new TypeError('Vínculo privado de assunto inválido.');}
function campos(x,nomes){
  exigir(x && Object.getPrototypeOf(x)===Object.prototype &&
    Reflect.ownKeys(x).length===nomes.length && nomes.every(k=>{
      const d=Object.getOwnPropertyDescriptor(x,k);
      return d && d.enumerable && Object.hasOwn(d,'value');
    }));
}
function lista(x,min,max){
  exigir(Array.isArray(x)&&Object.getPrototypeOf(x)===Array.prototype &&
    x.length>=min&&x.length<=max&&Reflect.ownKeys(x).length===x.length+1);
  for(let i=0;i<x.length;i++){
    const d=Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d&&d.enumerable&&Object.hasOwn(d,'value'));
  }
}
const porCodigo=new Map(entradas.map(t=>[t.codigo,t]));
const chavesRef=['id','cadernoId','numero','paginaPdf','disciplina','idiomaDocumentado'];
function refDe(r){
  return {id:r.id,cadernoId:r.cadernoId,numero:r.numero,paginaPdf:r.pagina,
    disciplina:r.disciplina,idiomaDocumentado:r.idiomaDocumentado};
}
function validarRef(r,porId){
  campos(r,chavesRef);
  exigir(idOk(r.id));
  const real=porId.get(r.id);
  exigir(real&&chavesRef.every(k=>r[k]===real[k]));
  return real;
}
function validarPino(p){
  campos(p,['id','versao','sha256']);
  exigir(Object.keys(pinoVocabularioTagsProvaoV1).every(k=>p[k]===pinoVocabularioTagsProvaoV1[k]));
}
function seloVinculo(m,ref,codigos,revisao){
  // Selo V2 vincula revisão declarada, alias/tipo, metadados exatos e modo.
  // V1 sem alias/tipo na preimagem é recusada, não migrada automaticamente.
  // Não inventa prova de autoria, competência ou revisão humana.
  return selarArtefatoEditorial({schema:'prepara.vinculo-assunto-provao/2',
    modo:m.modo,indiceSha256:m.indiceSha256,vocabulario:m.vocabulario,
    versaoLote:m.versaoLote,referencia:ref,codigos:[...codigos].sort(),
    revisao:{registro:revisao.registro,tipo:revisao.tipo}});
}
function ficha(r,modo){
  const codigos=Object.freeze(r.codigos.map(c=>{
    const t=porCodigo.get(c);
    return Object.freeze({codigo:t.codigo,rotulo:t.rotulo});
  }));
  return Object.freeze({referenciaId:r.referencia.id,modo,
    vocabularioId:vocabulario.id,vocabularioVersao:vocabulario.versao,
    classificacao:'sugerida',escopo:'revisao_editorial_privada',
    estado:r.estado,assuntos:codigos,motivoRetencao:r.motivoRetencao,
    revisaoEditorialDeclarada:r.estado===estados[1],revisaoVerificada:false,
    qaHumana:false,publicavel:false,treinoAtivo:false,pontuavel:false});
}

// O catálogo é o JSON estático confiável, previamente obtido e verificado
// pelo operador, não input externo. O selo do catálogo cria uma preimagem
// documental, NÃO é prova de proveniência nem substitui custódia de bytes.
export function criarTagsPrivadasProvao(arg){
  campos(arg,['indicePublico','manifesto']);
  const {indicePublico,manifesto}=arg;
  campos(manifesto,['schema','modo','estado','indiceSha256','vocabulario','versaoLote','vinculos']);
  exigir(manifesto.schema==='prepara.tags-provao-privadas/2'&&modos.includes(manifesto.modo)&&
    manifesto.estado==='quarentena'&&hash(manifesto.indiceSha256)&&
    Number.isSafeInteger(manifesto.versaoLote)&&manifesto.versaoLote>0&&
    manifesto.indiceSha256===selarArtefatoEditorial(indicePublico));
  validarPino(manifesto.vocabulario);
  const indice=abrirIndiceProvao(indicePublico);
  lista(manifesto.vinculos,0,indice.itens.length);
  const porId=new Map(indice.itens.map(r=>[r.id,refDe(r)]));
  const fichas=new Map(), registros=new Set();
  for(const v of manifesto.vinculos){
    campos(v,['referencia','codigos','estado','motivoRetencao','revisao']);
    const ref=validarRef(v.referencia,porId);
    exigir(estados.includes(v.estado)&&!fichas.has(ref.id));
    lista(v.codigos,0,6);
    exigir(v.codigos.every(c=>codigoOk(c)&&porCodigo.has(c))&&
      new Set(v.codigos).size===v.codigos.length);
    const codigos=[...v.codigos].sort();
    if(v.estado===estados[2]){
      exigir(codigos.length===0&&motivos.includes(v.motivoRetencao)&&v.revisao===null);
    }else{
      exigir(codigos.length>0&&v.motivoRetencao===null&&
        codigos.every(c=>porCodigo.get(c).disciplinas.includes(ref.disciplina)));
      if(v.estado===estados[0]) exigir(v.revisao===null);
      else{
        campos(v.revisao,['registro','tipo','seloVinculo']);
        exigir(registroOk(v.revisao.registro)&&!registros.has(v.revisao.registro)&&
          v.revisao.tipo==='editorial_declarada_sem_verificacao'&&hash(v.revisao.seloVinculo)&&
          v.revisao.seloVinculo===seloVinculo(manifesto,ref,codigos,v.revisao));
        registros.add(v.revisao.registro);
      }
    }
    fichas.set(ref.id,ficha({referencia:ref,codigos,estado:v.estado,motivoRetencao:v.motivoRetencao},manifesto.modo));
  }
  const modo=manifesto.modo, valores=[...fichas.values()];
  const resumo=Object.freeze({
    modo,vocabularioId:vocabulario.id,vocabularioVersao:vocabulario.versao,
    versaoLote:manifesto.versaoLote,referenciasConsulta:porId.size,registros:valores.length,
    pendentes:valores.filter(f=>f.estado===estados[0]).length,
    revisoesDeclaradas:valores.filter(f=>f.estado===estados[1]).length,
    retidas:valores.filter(f=>f.estado===estados[2]).length,
    semRegistro:porId.size-valores.length,
    vinculosAssunto:valores.reduce((s,f)=>s+f.assuntos.length,0),
    revisoesVerificadas:0,qaHumanaVerificada:0,publicaveis:0,treinoAtivo:0,pontuaveis:0
  });
  return Object.freeze({resumo,
    // Lookup exato, apenas editorial. Sem equivalência por número, assunto,
    // caderno semelhante ou outra edição. Ausência não recebe label default.
    consultar(id){
      exigir(idOk(id));
      const f=fichas.get(id);
      if(f) return Object.freeze({modo,estado:f.estado,ficha:f});
      return Object.freeze({modo,estado:porId.has(id)?'sem_registro':'indisponivel',ficha:null});
    }
  });
}
