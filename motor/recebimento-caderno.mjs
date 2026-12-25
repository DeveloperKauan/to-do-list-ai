// Pré-validação de metadados JSON DECLARADOS por caderno, sem fonte runtime.
// Não lê armazenamento/arquivos, não verifica custódia, direitos ou QA, nem
// materializa questão, chave, correção, autorização ou conteúdo público.
import {selarArtefatoEditorial} from './conteudo.mjs';

const codigo = x => typeof x === 'string' && /^[a-z0-9][a-z0-9._-]{0,95}$/.test(x);
const hash = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const inteiro = (x,min,max=Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(x) && x >= min && x <= max;
const idioma = x => x === null || (typeof x === 'string' && x.length <= 16 &&
  /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(x));
const alinea = x => x === null || (typeof x === 'string' && /^[a-z]$/.test(x));
const papeis = ['prova','folha_objetiva','grade_discursiva','ato','questao_estruturada',
  'texto_base','visual','apoio_editorial'];
const tipos = ['objetiva','discursiva','somatoria','numerica'];
const estados = ['somente_consulta','candidato_estruturado_declarado','retida_visual','retida_preventiva'];
const chavesContagens = ['posicoesPorParticipante','ocorrenciasNominais','somenteConsulta',
  'candidatoEstruturadoDeclarado','retidasVisual','retidasPreventivas','anuladasConfirmadas','completas','aptas'];

function exigir(ok) {
  if (!ok) throw new TypeError('Manifesto de recebimento inválido.');
}
function campos(x, nomes) {
  exigir(x && Object.getPrototypeOf(x) === Object.prototype);
  exigir(Reflect.ownKeys(x).length === nomes.length && nomes.every(k => {
    const d = Object.getOwnPropertyDescriptor(x,k);
    return d && d.enumerable && Object.hasOwn(d,'value');
  }));
}
function lista(x,min,max) {
  exigir(Array.isArray(x) && Object.getPrototypeOf(x) === Array.prototype &&
    x.length >= min && x.length <= max && Reflect.ownKeys(x).length === x.length+1);
  for (let i=0;i<x.length;i++) {
    const d=Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d && d.enumerable && Object.hasOwn(d,'value'));
  }
}
const opcionalCodigo = x => x === null || codigo(x);
function identidade(x) {
  campos(x,['prova','edicao','anoAplicacao','aplicacao','fase','serie','dia','caderno','variante']);
  exigir(codigo(x.prova) && !x.prova.startsWith('autoral-') &&
    inteiro(x.edicao,2000,2100) && inteiro(x.anoAplicacao,2000,2100) &&
    codigo(x.aplicacao) && opcionalCodigo(x.fase) && (x.serie===null || inteiro(x.serie,1,3)) &&
    inteiro(x.dia,1,10) && codigo(x.caderno) && opcionalCodigo(x.variante));
  // Só para o recorte regular já conhecido; não inferir outras aplicações.
  if (x.prova==='enem' && x.aplicacao==='regular')
    exigir(x.anoAplicacao===(x.edicao===2020?2021:x.edicao) && x.dia<=2);
}
function ponteConsulta(x) {
  if (x===null) return;
  campos(x,['lote','sha256Manifesto']);
  exigir(codigo(x.lote) && hash(x.sha256Manifesto));
}
function artefatos(x) {
  lista(x,1,1500);
  const mapa=new Map(), locs=new Set(), hashes=new Set();
  for (const a of x) {
    campos(a,['id','papel','localRef','sha256Declarado','bytesDeclarados','estadoRecebimento','vigenciaDeclarada']);
    exigir(codigo(a.id) && !mapa.has(a.id) && papeis.includes(a.papel) &&
      ['ausente','declarado_sem_verificacao'].includes(a.estadoRecebimento));
    const semMetadados=a.localRef===null && a.sha256Declarado===null && a.bytesDeclarados===null;
    const comMetadados=codigo(a.localRef) && hash(a.sha256Declarado) && inteiro(a.bytesDeclarados,1);
    exigir(semMetadados || comMetadados);
    if (a.estadoRecebimento==='ausente') exigir(semMetadados);
    if (comMetadados) {
      exigir(!locs.has(a.localRef) && !hashes.has(a.sha256Declarado));
      locs.add(a.localRef); hashes.add(a.sha256Declarado);
    }
    if (['folha_objetiva','grade_discursiva','ato'].includes(a.papel)) {
      exigir(a.vigenciaDeclarada===null ||
        ['nao_confirmada','preliminar','definitiva','retificada'].includes(a.vigenciaDeclarada));
      if (a.estadoRecebimento==='ausente')
        exigir(a.vigenciaDeclarada===null || a.vigenciaDeclarada==='nao_confirmada');
    } else exigir(a.vigenciaDeclarada===null);
    mapa.set(a.id,a);
  }
  return mapa;
}

export function inspecionarRecebimentoCaderno(e) {
  campos(e,['schema','modo','estado','manifesto','comprovantes','nota']);
  exigir(e.schema==='prepara.recebimento-caderno-metadados/1' && e.estado==='quarentena');
  if (e.modo==='fixture_sintetica_sem_recebimento') {
    exigir(typeof e.nota==='string' && e.nota.length>0 && e.nota.length<=400 &&
      e.nota.trim()===e.nota && !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(e.nota));
  } else exigir(e.modo==='recebimento_privado_declarado' && e.nota===null);
  // Deliberadamente não recebe pontes de prova/QA nesta versão. Sem
  // armazenamento/autoridade, nenhuma forma de recibo pode ser validada.
  campos(e.comprovantes,['direitos','revisao']);
  exigir(e.comprovantes.direitos===null && e.comprovantes.revisao===null);

  const m=e.manifesto;
  campos(m,['identidade','referenciaConsulta','versaoRecebimento','provaRef','contagens','artefatos','ocorrencias']);
  identidade(m.identidade);
  ponteConsulta(m.referenciaConsulta);
  exigir(inteiro(m.versaoRecebimento,1));
  const fontes=artefatos(m.artefatos);
  const vinculados=new Set();
  const ref=(id,papel)=>{
    exigir(codigo(id) && fontes.get(id)?.papel===papel);
    vinculados.add(id);
    return fontes.get(id);
  };
  const refs=(ids,papel)=>{
    lista(ids,0,64);
    exigir(new Set(ids).size===ids.length);
    return ids.map(id=>ref(id,papel));
  };
  const declarado=a=>a.estadoRecebimento==='declarado_sem_verificacao';
  ref(m.provaRef,'prova');
  exigir([...fontes.values()].filter(a=>a.papel==='prova').length===1);
  lista(m.ocorrencias,1,500);
  const ids=new Set(), tomadosEstrutura=new Set(), tomadosApoio=new Set(), grupos=new Map();
  const porEstado=Object.fromEntries(estados.map(k=>[k,0]));
  for (const r of m.ocorrencias) {
    campos(r,['idLocal','idCanonico','ocorrencia','posicao','idioma','alinea','pagina','tipo','estado',
      'situacaoOficial','componentes','folhaVinculo','atoRef']);
    exigir(codigo(r.idLocal) && !r.idLocal.startsWith('autoral-') && !ids.has(r.idLocal) &&
      r.idCanonico===null && r.ocorrencia===null && inteiro(r.posicao,1,1000) &&
      idioma(r.idioma) && alinea(r.alinea) && (r.pagina===null || inteiro(r.pagina,1,1000)) &&
      tipos.includes(r.tipo) && (r.alinea===null || r.tipo==='discursiva') &&
      estados.includes(r.estado) && r.situacaoOficial==='nao_confirmada');
    ids.add(r.idLocal); porEstado[r.estado]++;
    if (!grupos.has(r.posicao)) grupos.set(r.posicao,{tipo:r.tipo,idiomas:new Map()});
    const g=grupos.get(r.posicao);
    exigir(g.tipo===r.tipo);
    if (!g.idiomas.has(r.idioma)) g.idiomas.set(r.idioma,new Set());
    const sub=g.idiomas.get(r.idioma);
    exigir(!sub.has(r.alinea) && !sub.has(null) && !(r.alinea===null && sub.size>0));
    sub.add(r.alinea);

    const c=r.componentes;
    campos(c,['estruturaRef','textoBaseRefs','visualEstado','visualRefs','apoioEditorialRef']);
    const estrutura=c.estruturaRef===null ? null : ref(c.estruturaRef,'questao_estruturada');
    const textos=refs(c.textoBaseRefs,'texto_base');
    const visuais=refs(c.visualRefs,'visual');
    const apoio=c.apoioEditorialRef===null ? null : ref(c.apoioEditorialRef,'apoio_editorial');
    if (estrutura) {
      exigir(!tomadosEstrutura.has(estrutura.id));
      tomadosEstrutura.add(estrutura.id);
    }
    if (apoio) {
      exigir(!tomadosApoio.has(apoio.id));
      tomadosApoio.add(apoio.id);
    }
    exigir(['nao_verificado','necessario_pendente','declarado'].includes(c.visualEstado));
    if (c.visualEstado==='nao_verificado') exigir(visuais.length===0);
    if (c.visualEstado==='declarado') exigir(visuais.length>0 && visuais.every(declarado));
    if (r.estado==='somente_consulta')
      exigir(!estrutura && textos.length===0 && c.visualEstado==='nao_verificado' && !apoio);
    if (r.estado==='candidato_estruturado_declarado')
      exigir(estrutura && declarado(estrutura) && r.pagina!==null &&
        textos.every(declarado) && c.visualEstado!=='necessario_pendente' &&
        (!apoio || declarado(apoio)));
    if (r.estado==='retida_visual') exigir(c.visualEstado==='necessario_pendente');
    if (c.visualEstado==='necessario_pendente')
      exigir(r.estado==='retida_visual' || r.estado==='retida_preventiva');

    if (r.folhaVinculo!==null) {
      const f=r.folhaVinculo;
      campos(f,['folhaRef','localizador','estado']);
      campos(f.localizador,['posicao','idioma','alinea']);
      // Somatória e numérica ainda precisam contrato próprio da folha/grade.
      exigir((r.tipo==='objetiva' || r.tipo==='discursiva') && f.estado==='pendente_cotejo');
      const folha=ref(f.folhaRef,r.tipo==='objetiva'?'folha_objetiva':'grade_discursiva');
      exigir(declarado(folha) && f.localizador.posicao===r.posicao &&
        f.localizador.idioma===r.idioma && f.localizador.alinea===r.alinea);
    }
    if (r.atoRef!==null) exigir(r.estado==='retida_preventiva' && declarado(ref(r.atoRef,'ato')));
  }
  // Contagem interna dos números-pai declarados, não certificação de
  // cobertura oficial. Não misturar comum e idioma na mesma posição, nem
  // conjuntos de idiomas incompatíveis ou pai e alíneas duplicados.
  let conjuntoIdiomas=null;
  for (const g of grupos.values()) {
    exigir(!g.idiomas.has(null) || g.idiomas.size===1);
    // Para a mesma posição-pai, todos os idiomas precisam usar também
    // a mesma representação nominal (pai ou conjunto exato de alíneas).
    // Sem essa compatibilidade estrutural, não presumir equivalência.
    const representacoes=[...g.idiomas.values()].map(sub=>JSON.stringify([...sub].sort()));
    exigir(representacoes.every(x=>x===representacoes[0]));
    if (!g.idiomas.has(null)) {
      const conjunto=JSON.stringify([...g.idiomas.keys()].sort());
      exigir(conjuntoIdiomas===null || conjuntoIdiomas===conjunto);
      conjuntoIdiomas=conjunto;
    }
  }
  campos(m.contagens,chavesContagens);
  const contagens={posicoesPorParticipante:grupos.size,ocorrenciasNominais:m.ocorrencias.length,
    somenteConsulta:porEstado.somente_consulta,candidatoEstruturadoDeclarado:porEstado.candidato_estruturado_declarado,
    retidasVisual:porEstado.retida_visual,retidasPreventivas:porEstado.retida_preventiva,
    anuladasConfirmadas:0,completas:0,aptas:0};
  exigir(chavesContagens.every(k=>m.contagens[k]===contagens[k]));

  // Selo de MANIFESTO DECLARADO, não de conteúdo, arquivo, direito ou QA.
  // Modo sintético/domínio declarado integram o selo para não confundir
  // uma fixture com uma declaração de operação, sem atribuir autoridade.
  const sha256Manifesto=selarArtefatoEditorial({tipo:'recebimento-caderno-metadados-v1',modo:e.modo,documento:m});
  const artefatosDeclarados=[...fontes.values()].filter(declarado).length;
  // Não retornar identidade, localizadores, hashes individuais, documentos,
  // notas, referências de exercício/folha, registros privados ou conteúdo.
  return Object.freeze({estado:'quarentena',tipo:'recebimento-caderno-metadados-v1',modo:e.modo,
    sha256Manifesto,contagens:Object.freeze(contagens),artefatosListados:fontes.size,
    artefatosDeclarados,artefatosAusentes:fontes.size-artefatosDeclarados,
    artefatosSemVinculo:fontes.size-vinculados.size,comprovantesVerificados:0,
    liberados:0,pontuaveis:0,publicados:0});
}
