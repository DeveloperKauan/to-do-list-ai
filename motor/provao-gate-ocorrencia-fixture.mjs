// Gate DOCUMENTAL em quarentena para uma ocorrência do Provão Paulista.
// Somente fixture sintética simula completude das evidências. Não autentica
// autorização, titular, ato, revisão humana ou vigência; não lê/serve conteúdo.
// Recebimento real declarado permanece bloqueado até existir autoridade de
// comprovantes. Nenhuma saída deste módulo é um recibo de liberação.
import {inspecionarRecebimentoCaderno} from './recebimento-caderno.mjs';
import {selarArtefatoEditorial} from './conteudo.mjs';

const tipo='provao-gate-ocorrencia-fixture-v1';
const erro=()=>{throw new TypeError('Gate documental Provão inválido.');};
const exigir=x=>{if(!x)erro();};
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const data=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
  Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const fixtureId=x=>typeof x==='string'&&/^fixture-[a-z0-9][a-z0-9._-]{0,80}$/.test(x);
const inteiro=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const modalidades=['exibicao_gratuita','exibicao_paga','treino_gratuito','treino_pago'];
const ordena=(a,b)=>a<b?-1:a>b?1:0;
function campos(x,ks) {
  exigir(x&&Object.getPrototypeOf(x)===Object.prototype);
  exigir(Reflect.ownKeys(x).length===ks.length&&ks.every(k=>{
    const d=Object.getOwnPropertyDescriptor(x,k);
    return d&&d.enumerable&&Object.hasOwn(d,'value');
  }));
}
function lista(x,min,max) {
  exigir(Array.isArray(x)&&Object.getPrototypeOf(x)===Array.prototype&&
    inteiro(x.length,min,max)&&Reflect.ownKeys(x).length===x.length+1);
  for(let n=0;n<x.length;n++) {
    const d=Object.getOwnPropertyDescriptor(x,String(n));
    exigir(d&&d.enumerable&&Object.hasOwn(d,'value'));
  }
}
const completo=a=>a?.estadoRecebimento==='declarado_sem_verificacao'&&
  hash(a.sha256Declarado)&&inteiro(a.bytesDeclarados,1,Number.MAX_SAFE_INTEGER)&&
  typeof a.localRef==='string';

// Contrato restrito aos cadernos V1 conciliados 2023–26, não alias de outra
// série/dia/aplicação. C201/000 de 2026 continua fora mesmo numa declaração.
function identidadeProvao(i) {
  exigir(i.prova==='provao-paulista'&&inteiro(i.edicao,2023,2026)&&
    i.anoAplicacao===i.edicao&&i.fase===null&&inteiro(i.serie,1,3)&&
    inteiro(i.dia,1,2)&&i.variante==='v1');
  const ano=i.edicao, codEd={2023:'2303',2024:'2405',2025:'2503',2026:'2602'}[ano];
  const tabela=ano===2023?['principal','reaplicacao']:['principal','extra'];
  exigir(tabela.includes(i.aplicacao));
  const princ=i.aplicacao==='principal';
  const nome=ano===2023?(princ?'primeira':'segunda'):i.aplicacao;
  // 2023 tem uma lacuna documental entre C018 e C020: a 3ª série
  // reaplicação usa C020/C021, não C019/C020. Não deduzir por aritmética.
  const cod2023={1:[9,10,11,12],2:[13,14,15,16],3:[17,18,20,21]};
  const cod=ano===2023?cod2023[i.serie][(princ?0:2)+(i.dia-1)]
    :i.serie*100+(i.dia===1?(princ?1:11):(princ?51:61));
  exigir(!(ano===2026&&cod===201)&&
    i.caderno==='provao-sp-'+ano+'-seed'+codEd+'-serie'+i.serie+'-'+nome+
      '-v1-d'+i.dia+'-c'+String(cod).padStart(3,'0'));
}

// Exclusões preventivas/nominais do catálogo V1 conciliado, distintas de
// confirmação de anulação. Não ler, montar ou cotar uma dessas posições.
const retidasCatalogo=new Set([
  'provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011:48',
  'provao-sp-2025-seed2503-serie2-principal-v1-d2-c251:5',
  'provao-sp-2025-seed2503-serie2-principal-v1-d2-c251:34',
  'provao-sp-2025-seed2503-serie3-principal-v1-d1-c301:42',
  'provao-sp-2025-seed2503-serie3-principal-v1-d1-c301:47'
]);
function preparar(envelope,alvo) {
  const geral=inspecionarRecebimentoCaderno(envelope);
  const m=envelope.manifesto,i=m.identidade;
  identidadeProvao(i);
  campos(alvo,['idLocal','posicao','pagina']);
  exigir(inteiro(alvo.posicao,1,i.dia===1?48:42)&&
    (alvo.pagina===null||inteiro(alvo.pagina,1,1000))&&
    alvo.idLocal===i.caderno+'-q'+String(alvo.posicao).padStart(2,'0'));
  const o=m.ocorrencias.find(x=>x.idLocal===alvo.idLocal);
  exigir(o&&o.posicao===alvo.posicao&&o.pagina===alvo.pagina&&
    o.tipo==='objetiva'&&o.idioma===null&&o.alinea===null);
  const fontes=new Map(m.artefatos.map(a=>[a.id,a]));
  const c=o.componentes;
  if(retidasCatalogo.has(i.caderno+':'+alvo.posicao))
    exigir(o.estado==='retida_preventiva'&&c.estruturaRef===null&&c.textoBaseRefs.length===0&&
      c.visualEstado==='nao_verificado'&&c.visualRefs.length===0&&c.apoioEditorialRef===null&&
      o.folhaVinculo===null);
  const componentes=[c.estruturaRef,...c.textoBaseRefs,...c.visualRefs,c.apoioEditorialRef]
    .filter(x=>x!==null).map(id=>fontes.get(id)).sort((a,b)=>ordena(a.id,b.id));
  const p=fontes.get(m.provaRef),f=o.folhaVinculo?fontes.get(o.folhaVinculo.folhaRef):null;
  const elegivelMontagem=o.estado==='candidato_estruturado_declarado'&&
    o.situacaoOficial==='nao_confirmada'&&o.pagina!==null&&
    c.estruturaRef!==null&&c.visualEstado!=='necessario_pendente'&&
    completo(p)&&componentes.length>0&&componentes.every(completo);
  // A cadeia de preparação é selada, incluindo manifesto inteiro, escopo,
  // versão, posição, componente(s) e folha própria. Um hash sozinho não
  // acredita autoridade nem transfere direitos para outra ocorrência.
  const vinculo=selarArtefatoEditorial({tipo:'provao-ocorrencia-declarada-v1',
    dominio:envelope.modo,sha256Manifesto:geral.sha256Manifesto,alvo});
  return {geral,i,o,p,f,componentes,elegivelMontagem,vinculo};
}
export function selarOcorrenciaDocumentalProvao(envelope,alvo) {
  return preparar(envelope,alvo).vinculo;
}

const comuns=['tipo','registro','sha256Ocorrencia','sha256Comprovante','em','ate'];
function validarEvidencias(s,r,hoje) {
  campos(s,['schema','modo','sha256Ocorrencia','evidencias','revogacoes']);
  exigir(s.schema==='prepara.provao-gate-evidencias/1'&&
    s.modo===r.geral.modo&&s.sha256Ocorrencia===r.vinculo);
  lista(s.evidencias,0,256); lista(s.revogacoes,0,256);
  const fixture=s.modo==='fixture_sintetica_sem_recebimento';
  if(!fixture) exigir(s.evidencias.length===0&&s.revogacoes.length===0);
  const ids=new Map(), papeis=new Map(), revogadas=new Map(), papeisComprovante=new Map();
  const comps=new Map(r.componentes.map(a=>[a.id,a]));
  const hashesConteudo=new Set([r.vinculo,r.p?.sha256Declarado,r.f?.sha256Declarado,
    ...r.componentes.map(a=>a.sha256Declarado)]);
  for(const e of s.evidencias) {
    // Guardar tipo antes de selecionar campos, sem executar accessor.
    const t=e&&Object.getOwnPropertyDescriptor(e,'tipo');
    exigir(t&&t.enumerable&&Object.hasOwn(t,'value'));
    const k=t.value;
    if(k==='direitos') {
      campos(e,[...comuns,'componenteRef','sha256Componente','cobertura','modalidades']);
      const a=comps.get(e.componenteRef);
      exigir(completo(a)&&e.sha256Componente===a.sha256Declarado&&
        e.cobertura==='integral_inclui_componentes_internos_fixture');
      lista(e.modalidades,1,4);
      exigir(new Set(e.modalidades).size===e.modalidades.length&&
        e.modalidades.every(v=>modalidades.includes(v)));
    } else if(k==='revisao_humana'||k==='acessibilidade') {
      campos(e,[...comuns,'escopo','resultado']);
      exigir(e.escopo==='montagem_integral_fixture'&&e.resultado==='aprovada_fixture');
    } else if(k==='folha_cotejo') {
      campos(e,[...comuns,'sha256Prova','sha256Folha','posicao','resultado']);
      exigir(completo(r.p)&&completo(r.f)&&e.sha256Prova===r.p.sha256Declarado&&
        e.sha256Folha===r.f.sha256Declarado&&e.posicao===r.o.posicao&&
        e.resultado==='cotejo_ocorrencia_fixture');
    } else if(k==='folha_vigencia') {
      campos(e,[...comuns,'sha256Prova','sha256Folha','posicao','atoRef','sha256Ato','efeito']);
      exigir(completo(r.p)&&completo(r.f)&&e.sha256Prova===r.p.sha256Declarado&&
        e.sha256Folha===r.f.sha256Declarado&&e.posicao===r.o.posicao&&fixtureId(e.atoRef)&&
        e.atoRef!==e.registro&&hash(e.sha256Ato)&&!hashesConteudo.has(e.sha256Ato)&&
        e.sha256Ato!==e.sha256Comprovante&&
        ['vigente_fixture','anulada_fixture'].includes(e.efeito));
    } else erro();
    exigir(fixture&&fixtureId(e.registro)&&e.sha256Ocorrencia===r.vinculo&&
      hash(e.sha256Comprovante)&&!hashesConteudo.has(e.sha256Comprovante)&&
      data(e.em)&&(e.ate===null||(data(e.ate)&&e.ate>=e.em))&&!ids.has(e.registro));
    // A mesma autorização pode cobrir vários componentes com escopo exato,
    // mas seu documento não vira revisão humana/ato por reutilizar hash.
    exigir(!papeisComprovante.has(e.sha256Comprovante)||papeisComprovante.get(e.sha256Comprovante)===k);
    papeisComprovante.set(e.sha256Comprovante,k);
    const slot=k==='direitos'?k+':'+e.componenteRef:k;
    // Um slot por decisão. Uma revogação do único registro não ressuscita
    // outro grant mais antigo. Um serviço futuro manterá log autenticado;
    // retirar uma revogação deste snapshot não equivale a cancelar o ato.
    exigir(!papeis.has(slot));
    ids.set(e.registro,e); papeis.set(slot,e);
  }
  const ato=papeis.get('folha_vigencia');
  if(ato) exigir(!ids.has(ato.atoRef)&&!papeisComprovante.has(ato.sha256Ato));
  for(const v of s.revogacoes) {
    campos(v,['registro','em']);
    const e=ids.get(v.registro);
    exigir(e&&data(v.em)&&v.em>=e.em&&!revogadas.has(v.registro));
    revogadas.set(v.registro,v.em);
  }
  const ativo=e=>Boolean(e&&e.em<=hoje&&(e.ate===null||hoje<=e.ate)&&
    (!revogadas.has(e.registro)||revogadas.get(e.registro)>hoje));
  return {fixture,papeis,ativo,revogadas,
    evidencias:[...ids.values()].map(x=>x.tipo==='direitos'?{...x,modalidades:[...x.modalidades].sort()}:x)
      .sort((a,b)=>ordena(a.registro,b.registro)),
    revogacoes:[...s.revogacoes].sort((a,b)=>ordena(a.registro,b.registro))};
}

// Escopos de uso separados: consulta integral sem correção, e treino com
// devolutiva/correção. O segundo exige direito explícito de exibição + treino
// no mesmo regime, apoio editorial, folha própria e ato de fim de recursos.
// Consulta documental de metadados do site não passa por este gate de corpo.
export function inspecionarGateOcorrenciaProvao(envelope,alvo,snapshot,consulta) {
  campos(consulta,['hoje','modalidade']);
  exigir(data(consulta.hoje)&&modalidades.includes(consulta.modalidade));
  const r=preparar(envelope,alvo), e=validarEvidencias(snapshot,r,consulta.hoje);
  const treino=consulta.modalidade.startsWith('treino_');
  const exibir=consulta.modalidade.endsWith('_paga')||consulta.modalidade.endsWith('_pago')?
    'exibicao_paga':'exibicao_gratuita';
  const modos=treino?[exibir,consulta.modalidade]:[exibir];
  const direitos=e.fixture&&r.elegivelMontagem&&r.componentes.every(a=>{
    const g=e.papeis.get('direitos:'+a.id);
    return e.ativo(g)&&modos.every(v=>g.modalidades.includes(v));
  });
  const revisao=e.fixture&&r.elegivelMontagem&&e.ativo(e.papeis.get('revisao_humana'));
  const acesso=e.fixture&&r.elegivelMontagem&&e.ativo(e.papeis.get('acessibilidade'));
  const cotejo=e.fixture&&r.elegivelMontagem&&e.ativo(e.papeis.get('folha_cotejo'));
  const vig=e.papeis.get('folha_vigencia');
  const ato=e.fixture&&cotejo&&e.ativo(vig)&&vig.efeito==='vigente_fixture'&&
    r.f?.vigenciaDeclarada!=='preliminar';
  // Um ato de anulação já ocorrido nunca é revertido pela mera expiração
  // ou revogação do registro que o documentava. É preciso novo ato próprio.
  const anulacaoSimulada=e.fixture&&Boolean(vig&&vig.em<=consulta.hoje&&vig.efeito==='anulada_fixture');
  const consultaSimulada=direitos&&revisao&&acesso&&!anulacaoSimulada;
  const treinoSimulado=treino&&consultaSimulada&&cotejo&&ato&&
    r.o.componentes.apoioEditorialRef!==null;
  const relatorio=selarArtefatoEditorial({tipo,modo:snapshot.modo,sha256Ocorrencia:r.vinculo,
    consulta,evidencias:e.evidencias,revogacoes:e.revogacoes});
  return Object.freeze({tipo,estado:'quarentena',modo:snapshot.modo,
    sha256Manifesto:r.geral.sha256Manifesto,sha256Ocorrencia:r.vinculo,sha256Relatorio:relatorio,
    componentesDeclarados:r.componentes.length,evidenciasDeclaradas:e.evidencias.length,
    revogacoesDeclaradas:e.revogacoes.length,montagemDeclarada:r.elegivelMontagem,
    criteriosFixture:Object.freeze({direitos,revisaoHumana:revisao,acessibilidade:acesso,
      cotejoFolha:cotejo,atoVigencia:ato,anulacaoSimulada,
      consultaIntegralSemCorrecao:consultaSimulada,treinoComDevolutiva:treinoSimulado}),
    // Mesmo a fixture positiva não cria identidade canônica, liberação ou
    // selo de direitos real. A versão SQL v29 continua CHECK(...=0).
    direitosVerificados:false,revisaoHumanaVerificada:false,acessibilidadeVerificada:false,
    folhaPropriaVerificada:false,folhaDefinitivaVerificada:false,
    custodiaRealVerificada:false,comprovantesVerificados:0,anuladasConfirmadas:0,
    completas:0,aptas:0,liberados:0,pontuaveis:0,publicados:0});
}
