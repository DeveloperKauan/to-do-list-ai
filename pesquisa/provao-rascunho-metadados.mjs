// Pré-triagem offline de uma projeção de METADADOS de um caderno V1 do
// Provão 2023–26. Nunca recebe a DB, BLOBs, texto, alternativa ou resposta.
// Operação privada: aliases e vínculo prova/folha-caderno são declarados,
// não provas de origem. Não é fonte de catálogo, correção ou treino.
//
// O índice público fornecido é o JSON local previamente decodificado. A
// função usa o leitor oficial do projeto, não replica o modelo de cadernos.
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {inspecionarRecebimentoCaderno} from '../motor/recebimento-caderno.mjs';

const codigo = x => typeof x === 'string' && /^[a-z0-9][a-z0-9._-]{0,95}$/.test(x);
const codigoVisual = x => typeof x === 'string' && /^[a-z0-9][a-zA-Z0-9._-]{0,95}$/.test(x);
const hash = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const inteiro = (x,min,max=Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(x) && x >= min && x <= max;
const formatos = ['texto_conferido','recorte_integral_texto_auxiliar','texto_com_recorte_contexto'];
const tiposImagem = ['figura','recorte_contexto','recorte_integral','recorte_continuacao'];
const idDaPosicao = (c,p) => c+'-q'+String(p).padStart(2,'0');
const chavesFonte = ['fonte_id','caderno_id','edicao','aplicacao','serie','dia','papel',
  'sha256','tamanho_bytes','paginas','custodia_verificada'];
const chavesQuestao = ['id','caderno_id','posicao','pagina_pdf','prova_fonte','folha_fonte',
  'tipo_conteudo','revisao_status','folha_definitiva','treino_ativo','pontuavel','publicado'];

function exigir(ok) {
  if (!ok) throw new TypeError('Projeção documental de rascunho inválida.');
}
function campos(x, nomes) {
  exigir(x && Object.getPrototypeOf(x) === Object.prototype &&
    Reflect.ownKeys(x).length === nomes.length && nomes.every(k => {
      const d=Object.getOwnPropertyDescriptor(x,k);
      return d && d.enumerable && Object.hasOwn(d,'value');
    }));
}
function lista(x,min,max) {
  exigir(Array.isArray(x) && Object.getPrototypeOf(x) === Array.prototype &&
    x.length>=min && x.length<=max && Reflect.ownKeys(x).length===x.length+1);
  for(let i=0;i<x.length;i++){
    const d=Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d && d.enumerable && Object.hasOwn(d,'value'));
  }
}
function doc(id,papel,localRef,sha256Declarado,bytesDeclarados,vigenciaDeclarada=null) {
  return {id,papel,localRef,sha256Declarado,bytesDeclarados,
    estadoRecebimento:'declarado_sem_verificacao',vigenciaDeclarada};
}

// Projeção JSON fechada, selecionada fora desta função por operação editorial
// privada. Alias fonte_id substitui o ID real; caderno_id na fonte é vínculo
// externo ainda declarado, não dedução baseada em nome de arquivo.
export function inspecionarProjecaoRascunhoProvao(e,indicePublico) {
  campos(e,['schema','modo','caderno_id','anoAplicacao','versaoRecebimento','fontes','questoes','imagens','reservas']);
  exigir(e.schema==='prepara.provao-rascunho-metadados/1' &&
    ['fixture_sintetica_sem_recebimento','recebimento_privado_declarado'].includes(e.modo) &&
    codigo(e.caderno_id) && inteiro(e.anoAplicacao,2000,2100) && inteiro(e.versaoRecebimento,1));
  // Este argumento é o artefato de consulta estático confiável, não input
  // do navegador, nem JSON arbitrário da DB. Sem ler usuário/arquivo/rede.
  const refs=abrirIndiceProvao(indicePublico).itens.filter(r=>r.cadernoId===e.caderno_id);
  exigir(refs.length>0);
  const c=refs[0];
  exigir([2023,2024,2025,2026].includes(c.edicao) && c.versao===1 && e.anoAplicacao===c.edicao);
  const porPos=new Map(refs.map(r=>[r.numero,r]));
  const total=c.dia===1 ? 48 : 42;
  // Convenção de origem privada: a segunda aplicação 2024 aparece como
  // reaplicacao no inventário e extra no catálogo. É só um join declarado
  // deste recorte V1, nunca permissão de trocar variante/folha.
  const aplicacaoFonte=c.aplicacao==='principal'?'principal':'reaplicacao';
  const diaFonte=c.dia===1?'ling-nat':'mat-hum';
  const caderno=indicePublico.edicoes.find(x=>x.edicao===c.edicao).cadernos.find(x=>x.id===e.caderno_id);
  lista(e.fontes,2,2);
  for(const f of e.fontes){
    campos(f,chavesFonte);
    exigir(codigo(f.fonte_id) && f.caderno_id===e.caderno_id &&
      f.edicao===c.edicao && f.aplicacao===aplicacaoFonte && f.serie===c.serie && f.dia===diaFonte &&
      ['prova','gabarito'].includes(f.papel) && hash(f.sha256) && inteiro(f.tamanho_bytes,1) &&
      inteiro(f.paginas,1,1000) && f.custodia_verificada===1);
  }
  const prova=e.fontes.find(f=>f.papel==='prova'), folha=e.fontes.find(f=>f.papel==='gabarito');
  exigir(prova && folha && prova.fonte_id!==folha.fonte_id && prova.sha256!==folha.sha256 &&
    (c.edicao===2026
      ? prova.paginas>=Math.max(...refs.map(r=>r.pagina))
      : prova.paginas===caderno.paginas_pdf));
  // Em 2026 o DTO histórico não declara total de páginas; o limite
  // inferior é a maior página referenciada, não um selo físico. Exigir
  // comprovação de bytes fora desta pré-triagem, sem confirmar vigência.
  // Os aliases/fontes nunca são devolvidos. A flag da DB não certifica
  // os bytes aqui; gabarito provisório não define vigência.
  const artefatos=[doc('prova','prova',prova.fonte_id,prova.sha256,prova.tamanho_bytes),
    doc('folha','folha_objetiva',folha.fonte_id,folha.sha256,folha.tamanho_bytes,'nao_confirmada')];

  lista(e.questoes,0,total); lista(e.reservas,0,total); lista(e.imagens,0,1000);
  exigir(e.questoes.length+e.reservas.length===total);
  const porId=new Map(), ocupadas=new Set(), porQuestao=new Map();
  const pos=(r,refObrigatoria)=>{
    exigir(r.caderno_id===e.caderno_id && inteiro(r.posicao,1,total) && !ocupadas.has(r.posicao));
    const original=porPos.get(r.posicao);
    // Omitida do catálogo não é automaticamente anulada; permanece reserva.
    if(refObrigatoria) exigir(original && r.pagina_pdf===original.pagina);
    else exigir(r.pagina_pdf===null || (inteiro(r.pagina_pdf,1,prova.paginas) &&
      (!original || r.pagina_pdf===original.pagina)));
    ocupadas.add(r.posicao);
  };
  for(const q of e.questoes){
    campos(q,chavesQuestao);
    pos(q,true);
    exigir(q.id===idDaPosicao(e.caderno_id,q.posicao) && !porId.has(q.id) &&
      q.prova_fonte===prova.fonte_id && q.folha_fonte===folha.fonte_id &&
      formatos.includes(q.tipo_conteudo) && q.revisao_status==='privada_pendente' &&
      ['folha_definitiva','treino_ativo','pontuavel','publicado'].every(k=>q[k]===0));
    porId.set(q.id,q); porQuestao.set(q.id,{ids:new Set(),refs:new Set(),tipos:new Set()});
  }
  for(const r of e.reservas){
    campos(r,['caderno_id','posicao','pagina_pdf']); pos(r,false);
  }
  // Recorte de continuação é somente um componente suplementar, nunca
  // substitui o recorte integral inicial nem cria outra questão.
  // O manifesto registra bytes declarados únicos e relações visual-questão.
  // Contexto compartilhado não vira ocorrência duplicada. Asset ID é local
  // ao par questao_id/asset_id, não uma identidade global.
  const visuais=new Map();
  for(const a of e.imagens){
    campos(a,['questao_id','asset_id','tipo','sha256','tamanho_bytes']);
    const q=porQuestao.get(a.questao_id);
    exigir(q && codigoVisual(a.asset_id) && !q.ids.has(a.asset_id) && tiposImagem.includes(a.tipo) &&
      hash(a.sha256) && inteiro(a.tamanho_bytes,1));
    q.ids.add(a.asset_id);
    const anterior=visuais.get(a.sha256);
    exigir(!anterior || anterior.bytesDeclarados===a.tamanho_bytes);
    if(!anterior){
      const id='visual-'+a.sha256;
      const v=doc(id,'visual',id,a.sha256,a.tamanho_bytes);
      visuais.set(a.sha256,v); artefatos.push(v);
    }
    q.refs.add(visuais.get(a.sha256).id); q.tipos.add(a.tipo);
  }
  let retidasVisual=0;
  const ocorrencias=e.questoes.map(q=>{
    const m=porQuestao.get(q.id);
    const necessita=q.tipo_conteudo==='recorte_integral_texto_auxiliar'?'recorte_integral':
      q.tipo_conteudo==='texto_com_recorte_contexto'?'recorte_contexto':null;
    const faltaVisual=necessita!==null && !m.tipos.has(necessita);
    retidasVisual+=Number(faltaVisual);
    // A DB não traz selo/tamanho verificáveis de um artefato estruturado
    // ou apoio. Não inventar hash de conteúdo, nem reclassificar como
    // estruturada/corrigível. Recorte integral continua retido mesmo se os
    // cinco campos forem visíveis, sem fingir transcrição/literalidade.
    return {idLocal:q.id,idCanonico:null,ocorrencia:null,posicao:q.posicao,idioma:null,alinea:null,
      pagina:q.pagina_pdf,tipo:'objetiva',estado:faltaVisual?'retida_visual':'retida_preventiva',
      situacaoOficial:'nao_confirmada',componentes:{estruturaRef:null,textoBaseRefs:[],
        visualEstado:faltaVisual?'necessario_pendente':m.refs.size?'declarado':'nao_verificado',
        visualRefs:[...m.refs].sort(),apoioEditorialRef:null},
      folhaVinculo:{folhaRef:'folha',localizador:{posicao:q.posicao,idioma:null,alinea:null},estado:'pendente_cotejo'},
      atoRef:null};
  });
  for(const r of e.reservas) ocorrencias.push({
    idLocal:idDaPosicao(e.caderno_id,r.posicao),idCanonico:null,ocorrencia:null,posicao:r.posicao,
    idioma:null,alinea:null,pagina:r.pagina_pdf,tipo:'objetiva',estado:'retida_preventiva',
    situacaoOficial:'nao_confirmada',componentes:{estruturaRef:null,textoBaseRefs:[],
      visualEstado:'nao_verificado',visualRefs:[],apoioEditorialRef:null},folhaVinculo:null,atoRef:null
  });
  // O período deste adaptador é restrito a edição e aplicação no mesmo ano.
  // Idioma documentado no Provão é atributo (não escolha de caderno);
  // idioma:null aqui indica ausência de bifurcação nominal, não português.
  ocorrencias.sort((a,b)=>a.posicao-b.posicao);
  artefatos.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  // A função pré-existente valida totais, forma, vínculos e duplicatas.
  // Nenhuma foto, manifesto bruto, chave, referência ativa ou DTO de ensino
  // sai desta fronteira. O selo é apenas do manifesto declarado.
  const resumo=inspecionarRecebimentoCaderno({
    schema:'prepara.recebimento-caderno-metadados/1',modo:e.modo,estado:'quarentena',
    nota:e.modo==='fixture_sintetica_sem_recebimento'?'Projeção sintética, sem recebimento.':null,
    comprovantes:{direitos:null,revisao:null},
    manifesto:{identidade:{prova:'provao-paulista',edicao:c.edicao,anoAplicacao:e.anoAplicacao,
      aplicacao:c.aplicacao,fase:null,serie:c.serie,dia:c.dia,caderno:e.caderno_id,variante:'v1'},
      referenciaConsulta:null,versaoRecebimento:e.versaoRecebimento,provaRef:'prova',
      contagens:{posicoesPorParticipante:total,ocorrenciasNominais:total,somenteConsulta:0,
        candidatoEstruturadoDeclarado:0,retidasVisual,retidasPreventivas:total-retidasVisual,
        anuladasConfirmadas:0,completas:0,aptas:0},artefatos,ocorrencias}
  });
  return Object.freeze({resumo,questoesProjetadas:e.questoes.length,reservasProjetadas:e.reservas.length,
    imagensProjetadas:e.imagens.length,visuaisUnicos:visuais.size,
    estruturasComSelo:0,apoiosComSelo:0});
}
