import {ehLeitorDeRetrato} from './retrato-edital.mjs';

// Contrato local: seletores em vez de inferir pedidos de um texto livre.
// Contexto e provedores vêm do servidor, não do mesmo JSON que escolhe a ação.
const mapa=Object.freeze({
  pedir_pista:'tutor',
  ver_resolucao:'tutor',
  revisar_texto:'linguagens_redacao',
  consultar_edital:'organizacao_editais',
  organizar_estudo:'organizacao_editais',
  analisar_pratica:'analista_desempenho'
});
const porTela={
  geral:Object.keys(mapa),
  aula:['pedir_pista','ver_resolucao','organizar_estudo'],
  questao:['pedir_pista','ver_resolucao'],
  texto:['revisar_texto'],
  calendario:['consultar_edital'],
  estudo:['organizar_estudo','analisar_pratica']
};
const rotulos={
  pedir_pista:'Receber uma pista',
  ver_resolucao:'Ver a resolução',
  revisar_texto:'Revisar meu texto',
  consultar_edital:'Conferir o edital',
  organizar_estudo:'Escolher o que estudar',
  analisar_pratica:'Entender meu desempenho'
};
const provaHosts=new Map([
  ['enem',new Set(['www.gov.br','download.inep.gov.br','www.in.gov.br'])],
  ['fuvest',new Set(['www.fuvest.br','fuvest.br'])],
  ['provao-paulista',new Set(['www.vunesp.com.br','documento.vunesp.com.br','www.educacao.sp.gov.br'])]
]);
const recorte=['prova','edicao','fase','aplicacao','evento'];
const ref=['id','versao','ocorrencia'];
const escopo=['prova','edicao','matriz','versaoMatriz','competencia'];
const escopoValido=s=>s && provaHosts.has(s.prova) && numero(s.edicao,2009,2100) &&
  id(s.matriz) && numero(s.versaoMatriz,1,1000) && id(s.competencia);
const etapa=new Set(['questao','explicar','pausar','aguardar','trocar_foco','concluir']);
const maisAcoes=['sondar','explicar','transferir','revisar','agendar','avancar'];

const texto=(x,n)=>typeof x==='string' && x.trim()===x && x.length>0 && x.length<=n &&
  !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x);
const id=x=>typeof x==='string' && /^[a-z0-9][a-z0-9._:-]{0,127}$/iu.test(x);
const numero=(x,min,max)=>Number.isSafeInteger(x) && x>=min && x<=max;
function somente(x,ks) {
  if (!x || Object.getPrototypeOf(x)!==Object.prototype || Object.keys(x).length!==ks.length ||
      !ks.every(k=>Object.hasOwn(x,k))) throw new TypeError('Pedido fora do contrato do assistente.');
}
const chavesIguais=(a,b,ks)=>a && b && ks.every(k=>Object.hasOwn(a,k) && Object.hasOwn(b,k) && a[k]===b[k]);
const refValida=x=>x && ref.every(k=>id(x[k]));
const referencia=x=>Object.fromEntries(ref.map(k=>[k,x[k]]));
function instante(s) {
  return typeof s==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s.replace(/(:\d\d)Z$/,'$1.000Z');
}
function fonteEdital(r) {
  try {
    const u=new URL(r.url);
    return texto(r.url,1000) && r.url===u.href && u.protocol==='https:' &&
      provaHosts.get(r.recorte.prova)?.has(u.hostname) && u.pathname!=='/' &&
      !u.username && !u.password && !u.search && !u.hash && !u.port;
  } catch { return false; }
}
function recorteValido(r) {
  return r && provaHosts.has(r.prova) && numero(r.edicao,2009,2100) &&
    ['fase','aplicacao','evento'].every(k=>id(r[k]));
}
function campoFaixa(f) {
  return f && numero(f.inicio,0,20000) && numero(f.fim,f.inicio+1,20000)
    ? {inicio:f.inicio,fim:f.fim} : null;
}

export function criarAssistente({revisarVersaoLocal=null, proximoPassoLocal=null, diagnosticarLote=null, leitorDeRetrato=null}={}) {
  if (leitorDeRetrato!==null && !ehLeitorDeRetrato(leitorDeRetrato))
    throw new TypeError('Forneça um retrato documental validado.');
  function atender(pedido,ctx={}, {sinal=null}={}) {
    somente(pedido,['acao']);
    if (sinal!==null && !(sinal instanceof AbortSignal))
      throw new TypeError('Cancelamento exige sinal interno do servidor.');
    const cancelado=()=>({entrada:'geral',especialidade:null,estado:'cancelado',resultado:null});
    if (sinal?.aborted) return cancelado();
    const tela=Object.hasOwn(porTela,ctx.tela) ? ctx.tela : 'geral';
    const {acao}=pedido;
    if (acao===null || typeof acao!=='string' || !Object.hasOwn(mapa,acao))
      return {entrada:'geral',especialidade:null,estado:'escolher_acao',opcoes:porTela[tela]
        .filter(a=>ctx.avaliacaoEmAndamento!==true || a==='consultar_edital')
        .map(a=>({acao:a,especialidade:mapa[a],rotulo:rotulos[a]}))};
    const base={entrada:'geral',especialidade:mapa[acao],acao};
    const falha=(estado,motivo)=>sinal?.aborted ? cancelado() : {...base,estado,motivo,resultado:null};
    const sucesso=resultado=>sinal?.aborted ? cancelado() : {...base,estado:'orientacao_local',resultado};
    if ((tela!=='geral' && !porTela[tela].includes(acao)))
      return falha('precisa_contexto','acao_fora_da_tela');
    // Tudo que deriva da sessão exige estado conhecido no servidor.
    if (acao!=='consultar_edital' && ctx.avaliacaoEmAndamento!==false)
      return falha('indisponivel','apoio_bloqueado_na_avaliacao_ou_sem_estado');

    if (base.especialidade==='tutor') {
      const {item,apoio,tentativa}=ctx;
      if (!refValida(item) || item.ativo!==true) return falha('precisa_contexto','item_nao_disponivel');
      if (acao==='ver_resolucao' &&
          (!chavesIguais(tentativa,item,ref) || tentativa.confirmada!==true))
        return falha('indisponivel','conclua_a_tentativa');
      const tipo=acao==='pedir_pista' ? 'pista' : 'resolucao';
      if (!apoio || apoio.revisado!==true || !chavesIguais(apoio,item,ref) ||
          !texto(apoio[tipo],1600) || !id(apoio.referencia))
        return falha('sem_evidencia','apoio_revisado_ausente');
      return sucesso({tipo,texto:apoio[tipo],fonte:{tipo:'editorial_revisada',
        referencia:apoio.referencia,item:referencia(item)}});
    }

    if (acao==='revisar_texto') {
      const v=ctx.versaoTexto;
      if (!refValida(v) || !id(v.versaoRubrica) || !id(v.revisaoTexto) || v.autorizada!==true)
        return falha('precisa_contexto','autorize_a_versao_do_texto');
      if (typeof revisarVersaoLocal!=='function') return falha('indisponivel','oficina_nao_conectada');
      let r;
      try { r=revisarVersaoLocal({...referencia(v),versaoRubrica:v.versaoRubrica,revisaoTexto:v.revisaoTexto},sinal); }
      catch { return falha('indisponivel','oficina_indisponivel'); }
      if (!chavesIguais(r,v,[...ref,'versaoRubrica','revisaoTexto']) ||
          r.origem!=='orientacao_pedagogica' || r.acertou!==null || !id(r.objetivo?.criterio) ||
          !texto(r.objetivo.acao,400)) return falha('sem_evidencia','roteiro_de_revisao_indisponivel');
      return sucesso({tipo:'orientacao_pedagogica',criterio:r.objetivo.criterio,
        acao:r.objetivo.acao,faixa:campoFaixa(r.objetivo.faixa),versaoRubrica:v.versaoRubrica});
    }

    if (acao==='consultar_edital') {
      const {selecaoEdital,regra,editalVigente,agora}=ctx;
      if (!recorteValido(selecaoEdital)) return falha('precisa_contexto','informe_prova_edicao_e_evento');
      if (!Object.hasOwn(ctx,'regra') && !Object.hasOwn(ctx,'editalVigente') && leitorDeRetrato) {
        if (!instante(agora)) return falha('sem_evidencia','instante_sem_dados');
        const registro=leitorDeRetrato.consultar(selecaoEdital,agora);
        return sinal?.aborted ? cancelado() : {...base,...registro};
      }
      if (!instante(agora) || !regra || !chavesIguais(selecaoEdital,regra.recorte,recorte) ||
          !chavesIguais(selecaoEdital,editalVigente?.recorte,recorte) ||
          !id(regra.documentoId) || !numero(regra.versao,1,10000) ||
          !chavesIguais(regra,editalVigente,['documentoId','versao']) ||
          !instante(editalVigente.conferidoEm) || Date.parse(editalVigente.conferidoEm)>Date.parse(agora) ||
          (regra.validaAte!==null && (!instante(regra.validaAte) || Date.parse(agora)>=Date.parse(regra.validaAte))) ||
          regra.situacao!=='vigente' || regra.revisada!==true || !fonteEdital(regra) ||
          !instante(regra.publicadaEm) || !instante(regra.conferidaEm) ||
          Date.parse(regra.publicadaEm)>Date.parse(regra.conferidaEm) ||
          Date.parse(regra.publicadaEm)>Date.parse(editalVigente.conferidoEm) ||
          Date.parse(regra.conferidaEm)>Date.parse(agora) ||
          !texto(regra.documento,120) || !texto(regra.localizador,120) || !texto(regra.fato,550))
        return falha('sem_evidencia','sem_regra_vigente_verificada');
      return sucesso({tipo:'regra_verificada',fato:regra.fato,
        fonte:{url:regra.url,documento:regra.documento,localizador:regra.localizador,versao:regra.versao,
          publicadaEm:regra.publicadaEm,conferidaEm:regra.conferidaEm,
          recorte:Object.fromEntries(recorte.map(k=>[k,selecaoEdital[k]]))}});
    }

    if (acao==='organizar_estudo') {
      const plano=ctx.planoLocal;
      if (!id(plano?.chave) || !numero(plano.segundosRestantes,0,3600))
        return falha('precisa_contexto','informe_foco_e_tempo_disponivel');
      if (typeof proximoPassoLocal!=='function') return falha('indisponivel','sequencia_nao_conectada');
      let passo;
      try { passo=proximoPassoLocal({chave:plano.chave,segundosRestantes:plano.segundosRestantes},sinal); }
      catch { return falha('indisponivel','sequencia_indisponivel'); }
      if (!etapa.has(passo?.acao)) return falha('sem_evidencia','sem_proximo_passo');
      // Sinaliza a tarefa, não transporta gabarito, nota, aula não liberada ou texto.
      return sucesso({tipo:'proximo_passo',acao:passo.acao,segundosRestantes:plano.segundosRestantes});
    }

    const e=ctx.evidencia;
    if (e?.autorizada!==true || !id(e.chave) || !texto(e.habilidade,140) ||
        !escopoValido(e.escopo) || !instante(ctx.agora))
      return falha('sem_evidencia','historico_nao_autorizado_ou_ausente');
    if (typeof diagnosticarLote!=='function') return falha('indisponivel','diagnostico_nao_conectado');
    const sc=Object.fromEntries(escopo.map(k=>[k,e.escopo[k]]));
    let r;
    try { r=diagnosticarLote({chave:e.chave,escopo:sc,habilidade:e.habilidade,agora:ctx.agora},sinal); }
    catch { return falha('indisponivel','diagnostico_indisponivel'); }
    if (sinal?.aborted) return cancelado();
    if (!chavesIguais(r?.escopo,sc,escopo) || r.habilidade!==e.habilidade || r.modelo!=='independencia-v1' ||
        !numero(r.independentes,0,10000) || !numero(r.acertos,0,r.independentes))
      return falha('sem_evidencia','historico_incompativel');
    const dados={tipo:'observacao_de_pratica',modelo:r.modelo,habilidade:r.habilidade,escopo:sc,
      independentes:r.independentes,acertos:r.acertos};
    if (r.independentes<3 || r.taxa===null)
      return {...base,estado:'baixa_evidencia',motivo:'ainda_nao_da_para_avaliar_a_habilidade',
        resultado:{...dados,proximoPasso:'sondar'}};
    if (!Number.isFinite(r.taxa) || r.taxa!==r.acertos/r.independentes || !maisAcoes.includes(r.acao))
      return falha('sem_evidencia','historico_incompativel');
    return sucesso({...dados,proximoPasso:r.acao});
  }
  return Object.freeze({atender});
}
