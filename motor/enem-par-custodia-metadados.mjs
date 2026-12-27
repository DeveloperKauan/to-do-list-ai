// Ponte documental Enem regular nacional C1/C7 Azul, sem I/O.
// O chamador projeta o catálogo versionado e declara o resultado de uma
// custódia fora deste módulo. Uma observação RAM pode ser histórica e não
// significa arquivo atualmente disponível. Comparar SHA declarado com SHA do catálogo não
// é ler bytes, comprovar procedência, validar gabarito ou habilitar um item.
// Reaplicação, outras cores, redação e prova digital ficam fora deste contrato.
import {selarArtefatoEditorial} from './conteudo.mjs';
import {inspecionarRecebimentoCaderno} from './recebimento-caderno.mjs';

const tipo = 'enem-par-custodia-metadados-v1';
const falha = () => { throw new TypeError('Reconciliação documental Enem Azul inválida.'); };
const exigir = ok => { if (!ok) falha(); };
const inteiro = (x,min,max) => Number.isSafeInteger(x) && x>=min && x<=max;
const hash = x => typeof x==='string' && /^[a-f0-9]{64}$/.test(x);
const campos = (x,nomes) => {
  exigir(x && Object.getPrototypeOf(x)===Object.prototype);
  exigir(Reflect.ownKeys(x).length===nomes.length && nomes.every(k=>{
    const d=Object.getOwnPropertyDescriptor(x,k);
    return d && d.enumerable && Object.hasOwn(d,'value');
  }));
};
const lista = (x,min,max) => {
  exigir(Array.isArray(x) && Object.getPrototypeOf(x)===Array.prototype &&
    inteiro(x.length,min,max) && Reflect.ownKeys(x).length===x.length+1);
  for(let i=0;i<x.length;i++) {
    const d=Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d && d.enumerable && Object.hasOwn(d,'value'));
  }
};
const chave = r => String(r.numero).padStart(3,'0')+':'+(r.idioma??'-');
const ordem = (a,b) => chave(a)<chave(b)?-1:chave(a)>chave(b)?1:0;

function identidade(i) {
  campos(i,['lote','edicao','anoAplicacao','aplicacao','dia','caderno']);
  exigir(inteiro(i.edicao,2017,2026) && i.anoAplicacao===(i.edicao===2020?2021:i.edicao) &&
    i.aplicacao==='regular' && (i.dia===1 || i.dia===2) &&
    i.caderno===(i.dia===1?'1 Azul':'7 Azul') &&
    i.lote==='enem-'+i.edicao+'-regular-d'+i.dia+'-c'+(i.dia===1?1:7));
  return {...i};
}
function posicao(r,dia,comPagina) {
  campos(r,comPagina?['numero','idioma','pagina']:['numero','idioma']);
  const n=r.numero;
  exigir(dia===1 ? inteiro(n,1,90) && (n<=5?['en','es'].includes(r.idioma):r.idioma===null)
    : inteiro(n,91,180) && r.idioma===null);
  if(comPagina) exigir(inteiro(r.pagina,2,31));
  return {...r};
}
function mapaPosicoes(x,dia,comPagina,max=95) {
  lista(x,0,max);
  const mapa=new Map();
  for(const a of x) {
    const r=posicao(a,dia,comPagina), k=chave(r);
    exigir(!mapa.has(k)); mapa.set(k,r);
  }
  return mapa;
}
function nominal(dia) {
  const p=[];
  if(dia===1) {
    for(let numero=1;numero<=5;numero++)
      for(const idioma of ['en','es']) p.push({numero,idioma});
    for(let numero=6;numero<=90;numero++) p.push({numero,idioma:null});
  } else for(let numero=91;numero<=180;numero++) p.push({numero,idioma:null});
  return p;
}
function referencia(r) {
  campos(r,['schema','identidade','sha256Prova','sha256Folha','posicoesCatalogo','exclusoesCatalogo']);
  exigir(r.schema==='prepara.enem-azul-referencia-documental/1' &&
    hash(r.sha256Prova) && hash(r.sha256Folha) && r.sha256Prova!==r.sha256Folha);
  const i=identidade(r.identidade), dia=i.dia;
  const validas=mapaPosicoes(r.posicoesCatalogo,dia,true);
  const excluidas=mapaPosicoes(r.exclusoesCatalogo,dia,false,90);
  const esperadas=new Set(nominal(dia).map(chave));
  if(dia===1) exigir(excluidas.size===0);
  exigir(validas.size>0 && validas.size+excluidas.size===esperadas.size &&
    [...validas.keys()].every(k=>esperadas.has(k) && !excluidas.has(k)) &&
    [...excluidas.keys()].every(k=>esperadas.has(k)));
  const canonical={schema:r.schema,identidade:i,sha256Prova:r.sha256Prova,sha256Folha:r.sha256Folha,
    posicoesCatalogo:[...validas.values()].sort(ordem),exclusoesCatalogo:[...excluidas.values()].sort(ordem)};
  return {i,validas,excluidas,esperadas,hash:selarArtefatoEditorial({tipo:'referencia-enem-azul-v1',documento:canonical})};
}

// Selo da projeção de referência, não atestação de autoridade/arquivo.
export function selarReferenciaEnemAzul(r) {
  return referencia(r).hash;
}
function artefato(a,esperado,papel,maxPagina) {
  if(a===null) return null;
  campos(a,['estado','sha256','bytes','paginas']);
  exigir(['ram_declarado','local_declarado'].includes(a.estado) &&
    hash(a.sha256) && a.sha256===esperado &&
    inteiro(a.bytes,1,50*1024*1024) &&
    inteiro(a.paginas,papel==='prova'?maxPagina:1,papel==='prova'?200:8));
  return {...a};
}
function projArtefato(id,papel,a) {
  return {id,papel,localRef:a?'declarado-'+id:null,
    sha256Declarado:a?.sha256??null,bytesDeclarados:a?.bytes??null,
    estadoRecebimento:a?'declarado_sem_verificacao':'ausente',
    vigenciaDeclarada:papel==='folha_objetiva'?'nao_confirmada':null};
}

// Referência: apenas identidade, SHA esperado e posições do catálogo
// (exclusões em lista separada). Recebimento: declaração de arquivos e
// localizadores observados SEM letras/chaves. Ausência não é anulação.
// Não consome o catálogo global, não abre PDF/arquivo, não recebe chave.
export function inspecionarParEnemAzul(ref,entrada) {
  const r=referencia(ref);
  campos(entrada,['schema','modo','identidade','sha256Referencia','versaoRecebimento',
    'prova','folha','posicoesProva','posicoesFolha']);
  exigir(entrada.schema==='prepara.enem-azul-recebimento-documental/1' &&
    ['fixture_sintetica_sem_recebimento','recebimento_privado_declarado'].includes(entrada.modo) &&
    entrada.sha256Referencia===r.hash && inteiro(entrada.versaoRecebimento,1,Number.MAX_SAFE_INTEGER));
  const i=identidade(entrada.identidade);
  exigir(Object.keys(r.i).every(k=>i[k]===r.i[k]));
  const dia=i.dia, maxPagina=Math.max(...[...r.validas.values()].map(p=>p.pagina));
  const prova=artefato(entrada.prova,ref.sha256Prova,'prova',maxPagina);
  const folha=artefato(entrada.folha,ref.sha256Folha,'folha',1);
  const p=mapaPosicoes(entrada.posicoesProva,dia,true);
  const f=mapaPosicoes(entrada.posicoesFolha,dia,false);
  exigir((prova!==null || p.size===0) && (folha!==null || f.size===0));
  // Não reintroduzir exclusão sob aparência de recorte. Sua posição nominal
  // pode constar da folha, mas a exclusão não vira anulação confirmada.
  for(const [k,x] of p) exigir(r.validas.has(k) && r.validas.get(k).pagina===x.pagina &&
    x.pagina<=prova.paginas);
  for(const k of f.keys()) exigir(r.esperadas.has(k));

  const ocorrencias=[...nominal(dia)].sort(ordem).map(x=>{
    const k=chave(x), retida=r.excluidas.has(k);
    return {
      idLocal:'q'+String(x.numero).padStart(3,'0')+(x.idioma?'-'+x.idioma:''),
      idCanonico:null,ocorrencia:null,posicao:x.numero,idioma:x.idioma,alinea:null,
      pagina:r.validas.get(k)?.pagina??null,tipo:'objetiva',
      estado:retida?'retida_preventiva':'somente_consulta',situacaoOficial:'nao_confirmada',
      componentes:{estruturaRef:null,textoBaseRefs:[],visualEstado:'nao_verificado',visualRefs:[],apoioEditorialRef:null},
      folhaVinculo:!retida&&f.has(k)?{folhaRef:'folha',localizador:{posicao:x.numero,idioma:x.idioma,alinea:null},
        estado:'pendente_cotejo'}:null,atoRef:null
    };
  });
  const envelope={schema:'prepara.recebimento-caderno-metadados/1',modo:entrada.modo,estado:'quarentena',
    comprovantes:{direitos:null,revisao:null},
    nota:entrada.modo==='fixture_sintetica_sem_recebimento'?'Fixture documental Enem sem arquivo ou chave.':null,
    manifesto:{identidade:{prova:'enem',edicao:i.edicao,anoAplicacao:i.anoAplicacao,aplicacao:i.aplicacao,
      fase:null,serie:null,dia,caderno:dia===1?'c1':'c7',variante:'azul'},
      referenciaConsulta:{lote:i.lote,sha256Manifesto:r.hash},versaoRecebimento:entrada.versaoRecebimento,
      provaRef:'prova',contagens:{posicoesPorParticipante:90,ocorrenciasNominais:r.esperadas.size,
        somenteConsulta:r.validas.size,candidatoEstruturadoDeclarado:0,retidasVisual:0,
        retidasPreventivas:r.excluidas.size,anuladasConfirmadas:0,completas:0,aptas:0},
      artefatos:[projArtefato('prova','prova',prova),projArtefato('folha','folha_objetiva',folha)],
      ocorrencias}};
  const base=inspecionarRecebimentoCaderno(envelope);
  const parDeclarado=prova!==null && folha!==null;
  const coberturaDeclarada=parDeclarado && p.size===r.validas.size && f.size===r.esperadas.size;
  const relatorio=selarArtefatoEditorial({tipo,modo:entrada.modo,sha256Referencia:r.hash,
    sha256Manifesto:base.sha256Manifesto,versaoRecebimento:entrada.versaoRecebimento,
    prova,folha,posicoesProva:[...p.values()].sort(ordem),posicoesFolha:[...f.values()].sort(ordem)});
  // Sem arquivo, localizador, conteúdo, chave, PII ou hash individual no
  // retorno. Todos os estados continuam em quarentena. Uma folha isolada
  // ou um SHA coincidindo com uma referência não comprova par correto.
  return Object.freeze({tipo,modo:entrada.modo,estado:'quarentena',
    sha256Referencia:r.hash,sha256Manifesto:base.sha256Manifesto,sha256Relatorio:relatorio,
    versaoRecebimento:entrada.versaoRecebimento,
    provaDeclarada:prova!==null,folhaDeclarada:folha!==null,
    provaLocalDeclarada:prova?.estado==='local_declarado',folhaLocalDeclarada:folha?.estado==='local_declarado',
    parShaDeclarado:parDeclarado,coberturaNominalDeclarada:coberturaDeclarada,
    posicoesPorParticipante:90,ocorrenciasNominais:r.esperadas.size,
    referenciasCatalogo:r.validas.size,exclusoesCatalogo:r.excluidas.size,
    localizadoresProvaDeclarados:p.size,localizadoresFolhaDeclarados:f.size,
    localizadoresProvaPendentes:r.validas.size-p.size,localizadoresFolhaPendentes:r.esperadas.size-f.size,
    custodiaRealVerificada:false,folhaDefinitivaVerificada:false,comprovantesVerificados:0,
    anuladasConfirmadas:0,completas:0,aptas:0,liberados:0,pontuaveis:0,publicados:0});
}
