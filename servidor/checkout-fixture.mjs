// Laboratório OFFLINE de intenção de checkout e recebido de webhook.
// Não é provedor, cobrança, cadastro, rota ou assinatura de produção.
// Só aceita identificadores e moeda de teste (XTS); preço real não existe.
// Autenticação e relógio vêm do chamador do teste, nunca do corpo do cliente.
// Memória efêmera: produção exige SDK/verificador do provedor real e ledger
// durável transacional, unicidade, reconciliação e revogação de direitos.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';

const modo='fixture_sintetica_sem_provedor';
const prefixo='prepara-checkout-fixture-v1';
const tempoSessao=20*60*1000; // constante exclusivamente da fixture
const janelaEntrega=5*60*1000; // idem; política real depende do provedor
const maxCorpo=2048;
const inteiro=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const agoraValido=x=>inteiro(x,0,Number.MAX_SAFE_INTEGER-tempoSessao);
const id=(x,p)=>typeof x==='string'&&x.startsWith('fixture-'+p+'-')&&
  /^[a-z0-9][a-z0-9._-]{0,95}$/.test(x)&&x.length>('fixture-'+p+'-').length;
const digest=b=>createHash('sha256').update(b).digest('hex');
class ErroCheckoutFixture extends Error {
  constructor(codigo){super(codigo);this.name='ErroCheckoutFixture';this.codigo=codigo;}
}
const falha=(c='checkout_fixture_invalido')=>{throw new ErroCheckoutFixture(c);};
const exigir=(ok,c)=>{if(!ok)falha(c);};
function campos(x,ks) {
  exigir(x&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===ks.length&&
    ks.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d&&d.enumerable&&Object.hasOwn(d,'value');}));
}
function lista(x,max) {
  exigir(Array.isArray(x)&&Object.getPrototypeOf(x)===Array.prototype&&
    x.length<=max&&Reflect.ownKeys(x).length===x.length+1);
  for(let i=0;i<x.length;i++){const d=Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d&&d.enumerable&&Object.hasOwn(d,'value'));}
}
function oferta(o) {
  campos(o,['ofertaId','versaoOferta','termosVersao','valorMenor','moeda']);
  exigir(id(o.ofertaId,'oferta')&&id(o.versaoOferta,'versao')&&id(o.termosVersao,'termos')&&
    inteiro(o.valorMenor,1,10000000)&&o.moeda==='XTS');
  return {...o};
}
function evento(e) {
  campos(e,['eventoId','intencaoId','transacaoId','ofertaId','versaoOferta','valorMenor','moeda','tipo','ocorridoEm']);
  exigir(id(e.eventoId,'evento')&&id(e.intencaoId,'intencao')&&id(e.transacaoId,'transacao')&&
    id(e.ofertaId,'oferta')&&id(e.versaoOferta,'versao')&&inteiro(e.valorMenor,1,10000000)&&
    e.moeda==='XTS'&&['pago_fixture','falha_fixture','cancelado_fixture','estorno_fixture','contestacao_fixture'].includes(e.tipo)&&
    agoraValido(e.ocorridoEm));
}
const revogador=t=>t==='estorno_fixture'||t==='contestacao_fixture';
const statusFinal=t=>t==='pago_fixture'?'confirmado_fixture':
  t==='falha_fixture'?'falhou_fixture':'cancelado_fixture';

function transicao(row,e) {
  if(row.estado==='revogado_fixture'||revogador(e.tipo))return 'revogado_fixture';
  if(row.estado==='revisao_necessaria_fixture')return row.estado;
  // Uma captura e uma falha/cancelamento contraditórios da mesma transação
  // exigem conciliação, mesmo quando chegam fora de ordem. Não premiar a
  // ordem de entrega nem transformar disputa em pagamento confirmado.
  if(row.ultimoEm===e.ocorridoEm&&row.ultimoTipo!==e.tipo)return 'revisao_necessaria_fixture';
  if(e.tipo==='pago_fixture'&&e.ocorridoEm>=row.expiraEm)return 'revisao_necessaria_fixture';
  const proximo=statusFinal(e.tipo);
  if(row.estado==='pendente_fixture')return proximo;
  if(row.estado===proximo)return proximo;
  // Estados contraditórios exigem reconciliação, nunca ressuscitam acesso.
  return 'revisao_necessaria_fixture';
}

export function criarCheckoutFixture(config) {
  campos(config,['modo','ofertas','segredoFixture','novoIdFixture']);
  exigir(config.modo===modo&&Buffer.isBuffer(config.segredoFixture)&&
    inteiro(config.segredoFixture.length,32,128)&&typeof config.novoIdFixture==='function');
  lista(config.ofertas,32);
  const segredo=Buffer.from(config.segredoFixture),novoId=config.novoIdFixture;
  const ofertas=new Map(),ordens=new Map(),operacoes=new Map(),eventos=new Map(),porTitularOferta=new Map();
  for(const o of config.ofertas) {
    const x=oferta(o);exigir(!ofertas.has(x.ofertaId));ofertas.set(x.ofertaId,x);
  }

  function dono(t) { exigir(id(t,'titular'),'checkout_fixture_indisponivel');return t; }
  function instante(ms) {exigir(agoraValido(ms));return ms;}
  function ver(t,idIntencao) {
    dono(t);exigir(id(idIntencao,'intencao'),'checkout_fixture_indisponivel');
    const r=ordens.get(idIntencao);
    exigir(r&&r.titular===t,'checkout_fixture_indisponivel');return r;
  }
  function dto(r,ms) {
    instante(ms);exigir(ms>=r.criadaEm&&(r.ultimoEm===null||ms>=r.ultimoEm));
    return Object.freeze({ambiente:modo,intencaoId:r.intencaoId,ofertaId:r.ofertaId,
      versaoOferta:r.versaoOferta,termosVersao:r.termosVersao,valorMenorFixture:r.valorMenor,moedaFixture:'XTS',
      estado:r.estado==='pendente_fixture'&&ms>=r.expiraEm?'pendente_limite_fixture':r.estado,
      acessoSimulado:r.estado==='confirmado_fixture',acessoPagoReal:false,
      contaCriadaReal:false,cobrancaReal:false});
  }

  function iniciar(t,b,ms) {
    dono(t);instante(ms);
    campos(b,['operacaoId','ofertaId','versaoOferta','termosVersao','confirmacaoExplicita']);
    exigir(id(b.operacaoId,'operacao')&&id(b.ofertaId,'oferta')&&id(b.versaoOferta,'versao')&&
      id(b.termosVersao,'termos')&&b.confirmacaoExplicita===true);
    const chave=t+'\0'+b.operacaoId,
      pedido=JSON.stringify([b.ofertaId,b.versaoOferta,b.termosVersao,b.confirmacaoExplicita]);
    const anterior=operacoes.get(chave);
    if(anterior) {
      exigir(anterior.pedido===pedido,'checkout_fixture_operacao_em_uso');
      return dto(ordens.get(anterior.intencaoId),ms);
    }
    const o=ofertas.get(b.ofertaId);
    exigir(o&&o.versaoOferta===b.versaoOferta&&o.termosVersao===b.termosVersao,
      'checkout_fixture_oferta_indisponivel');
    // Uma tentativa ainda pendente (mesmo vencida), confirmada ou que
    // precise conciliação não dispara outra intenção para a mesma oferta.
    // Um gesto explícito novo só pode suceder falha/cancelamento/revogação
    // confirmados por webhook. Não cobrar outra vez por refresh/double click.
    const compra=t+'\0'+o.ofertaId+'\0'+o.versaoOferta;
    const historico=[...(porTitularOferta.get(compra)??[])].map(id=>ordens.get(id));
    for(const r of historico)exigir(ms>=r.criadaEm&&(r.ultimoEm===null||ms>=r.ultimoEm));
    // Uma captura contraditória de tentativa ANTIGA ainda precisa conciliar.
    // O último intento terminal não apaga o bloqueio anterior. Uma repetição
    // de operação já conhecida retorna acima; outro gesto não cria cobrança.
    exigir(!historico.some(r=>r.estado==='revisao_necessaria_fixture'),'checkout_fixture_conciliacao_pendente');
    const abertas=historico.filter(r=>['pendente_fixture','confirmado_fixture'].includes(r.estado));
    exigir(abertas.length<=1,'checkout_fixture_conciliacao_pendente');
    if(abertas.length===1) {
      const existente=abertas[0],vista=dto(existente,ms);
      operacoes.set(chave,{pedido,intencaoId:existente.intencaoId});return vista;
    }
    // O preço vem exclusivamente da configuração fixture do servidor.
    const intencaoId=novoId();
    exigir(id(intencaoId,'intencao')&&!ordens.has(intencaoId));
    const transacaoId='fixture-transacao-'+intencaoId.slice('fixture-intencao-'.length);
    exigir(id(transacaoId,'transacao'));
    const row={...o,titular:t,intencaoId,transacaoId,estado:'pendente_fixture',criadaEm:ms,
      expiraEm:ms+tempoSessao,ultimoEm:null,ultimoTipo:null};
    ordens.set(intencaoId,row);operacoes.set(chave,{pedido,intencaoId});
    if(!porTitularOferta.has(compra))porTitularOferta.set(compra,new Set());
    porTitularOferta.get(compra).add(intencaoId);
    return dto(row,ms);
  }

  // Não exportar assinador. Testes conhecem o segredo sintético de sua própria
  // fixture. Verificar bytes brutos antes de parse; nenhum retorno de cliente
  // ou indicação visual de sucesso entra por este caminho.
  function receberWebhook(s,ms) {
    instante(ms);campos(s,['corpo','entregueEm','assinatura']);
    exigir(Buffer.isBuffer(s.corpo)&&inteiro(s.corpo.length,1,maxCorpo)&&
      agoraValido(s.entregueEm)&&s.entregueEm<=ms&&ms-s.entregueEm<=janelaEntrega&&
      typeof s.assinatura==='string'&&/^[a-f0-9]{64}$/.test(s.assinatura),
      'checkout_fixture_webhook_invalido');
    const bruto=Buffer.from(s.corpo);
    const esperado=createHmac('sha256',segredo)
      .update(prefixo+'\n'+s.entregueEm+'\n').update(bruto).digest();
    exigir(timingSafeEqual(esperado,Buffer.from(s.assinatura,'hex')),'checkout_fixture_webhook_invalido');
    let e;
    try {
      const txt=new TextDecoder('utf-8',{fatal:true}).decode(bruto);
      e=JSON.parse(txt);
      // Formato canônico desta fixture; recusa campos extras/duplicados e
      // interpretações diferentes dos mesmos bytes. Não é formato de PSP.
      exigir(JSON.stringify(e)===txt,'checkout_fixture_webhook_invalido');
    } catch {falha('checkout_fixture_webhook_invalido');}
    evento(e);
    const row=ordens.get(e.intencaoId);
    exigir(row&&row.transacaoId===e.transacaoId&&row.ofertaId===e.ofertaId&&
      row.versaoOferta===e.versaoOferta&&row.valorMenor===e.valorMenor&&row.moeda===e.moeda&&
      e.ocorridoEm>=row.criadaEm&&e.ocorridoEm<=s.entregueEm&&
      (row.ultimoEm===null||ms>=row.ultimoEm),'checkout_fixture_webhook_invalido');
    const h=digest(bruto),anterior=eventos.get(e.eventoId);
    if(anterior) {
      exigir(anterior.digest===h&&anterior.intencaoId===row.intencaoId,'checkout_fixture_evento_em_conflito');
      return Object.freeze({aceitoFixture:true,repetidoFixture:true,cobrancaReal:false,acessoPagoReal:false});
    }
    const estado=transicao(row,e);
    // Tudo síncrono, sem I/O: na fixture, a transição e a deduplicação
    // pertencem à mesma passagem. Produção precisa uma transação durável.
    const atualizarTempo=row.ultimoEm===null||e.ocorridoEm>=row.ultimoEm;
    const atual={...row,estado,ultimoEm:atualizarTempo?e.ocorridoEm:row.ultimoEm,
      ultimoTipo:atualizarTempo?e.tipo:row.ultimoTipo};
    ordens.set(row.intencaoId,atual);
    eventos.set(e.eventoId,{digest:h,intencaoId:row.intencaoId});
    return Object.freeze({aceitoFixture:true,repetidoFixture:false,cobrancaReal:false,acessoPagoReal:false});
  }
  return Object.freeze({
    iniciar,
    consultar:(t,intencaoId,ms)=>dto(ver(t,intencaoId),ms),
    // Retorno browser/página é uma consulta, não uma confirmação de pagamento.
    retornoCliente:(t,intencaoId,ms)=>dto(ver(t,intencaoId),ms),
    receberWebhook,
    resumoFixture:()=>Object.freeze({ambiente:modo,intencoes:ordens.size,eventosUnicos:eventos.size,
      confirmadasFixture:[...ordens.values()].filter(r=>r.estado==='confirmado_fixture').length,
      revogadasFixture:[...ordens.values()].filter(r=>r.estado==='revogado_fixture').length,
      revisaoNecessariaFixture:[...ordens.values()].filter(r=>r.estado==='revisao_necessaria_fixture').length,
      contasReais:0,cobrancasReais:0,acessosPagosReais:0})
  });
}
