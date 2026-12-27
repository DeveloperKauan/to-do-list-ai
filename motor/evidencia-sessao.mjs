// Projeção pura de evidências confirmadas pelo servidor. Não é API, ledger,
// armazenamento, autenticação, permissão editorial ou DTO público.
// A entrada vem da MESMA fonte de verdade privada que confirma a tentativa.
// Não aceite o corpo de um POST como evidência de captura completa ou ajuda.
import {proximoPasso} from './sessao.mjs';
import {diagnosticar} from './aprendizado.mjs';

const camposRef = ['id','versao','ocorrencia'];
const codigo = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/u.test(x);
const horaIso = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/u;
const limite = 10000;
const tiposAjuda = new Set(['como-comecar','dica','tutor','resolucao']);
// Somente a justificativa já definida no produto. Outros motivos ainda
// não têm taxonomia aprovada. Fechar o pop-up conserva null.
export const motivosPulo = Object.freeze(['nao-estudei-conteudo']);

function exigir(ok, msg='Evidência de estudo inválida') {
  if (!ok) throw new TypeError(msg);
}
function apenas(x, campos) {
  exigir(x && typeof x==='object' && !Array.isArray(x) &&
    Object.keys(x).length===campos.length && campos.every(k=>Object.hasOwn(x,k)));
}
function lista(xs) {
  exigir(Array.isArray(xs) && xs.length<=limite);
}
function ref(x) {
  exigir(x && camposRef.every(k=>Object.hasOwn(x,k) && codigo(x[k])));
  return Object.fromEntries(camposRef.map(k=>[k,x[k]]));
}
function mesmaRef(a,b) { return camposRef.every(k=>a[k]===b[k]); }
const parDeRef = r => JSON.stringify([r.versao,r.ocorrencia]);
function vincularRef(registros, r) {
  // Ocorrência é a variante de um ID canônico. Versões antigas podem
  // continuar no histórico; não podem atribuir a mesma ocorrência a outro ID.
  const par=parDeRef(r);
  const porPar=registros.pares.get(par), porOcorrencia=registros.ocorrencias.get(r.ocorrencia);
  exigir((porPar===undefined || porPar===r.id) && (porOcorrencia===undefined || porOcorrencia===r.id),
    'ID incompatível com a ocorrência confirmada');
  registros.pares.set(par,r.id);
  registros.ocorrencias.set(r.ocorrencia,r.id);
}
function ms(iso) {
  exigir(typeof iso==='string' && horaIso.test(iso));
  const t=Date.parse(iso);
  exigir(Number.isFinite(t) && new Date(t).toISOString()===iso.replace(/(:\d\d)Z$/u,'$1.000Z'));
  return t;
}
function normalizarMotivo(motivo) {
  exigir(motivo===null || motivosPulo.includes(motivo),'Motivo de pulo não reconhecido');
  return motivo;
}
function deduplicar(mapa,chave,valor) {
  const anterior=mapa.get(chave);
  if (anterior) {
    exigir(JSON.stringify(anterior)===JSON.stringify(valor),'Evidência conflitante');
    return;
  }
  mapa.set(chave,valor);
}

// Uma leitura da projeção do histórico existente, não uma gravação paralela.
// O autor da gravação confirma o pulo primeiro e posteriormente registra o
// motivo opcional no mesmo recibo. Aqui cada pulo já é sua visão final.
export function projetarPulos(contexto,pulosConfirmados) {
  exigir(contexto && typeof contexto==='object' && !Array.isArray(contexto));
  const agora=ms(contexto.agora);
  // A ausência de uma propriedade aceita o default do motor. Null explícito
  // indica snapshot indisponível/inválido, jamais histórico vazio.
  const tentativas=contexto.tentativas===undefined ? [] : contexto.tentativas;
  const vistosAntes=contexto.vistosAntes===undefined ? [] : contexto.vistosAntes;
  lista(tentativas); lista(vistosAntes); lista(pulosConfirmados);
  exigir(Array.isArray(contexto.itens),'Catálogo da sessão indisponível');
  exigir(vistosAntes.every(codigo));
  // Por contrato esta lista precede TODA a sequência entregue. Uma
  // exposição posterior deve vir como registro datado, nunca nesta lista.
  const vistosPreExistentes=new Set(vistosAntes);

  const identidades={pares:new Map(),ocorrencias:new Map()};
  const preimagensConhecidas=new Set(), idsAtuais=new Set(), ocorrenciasAtuais=new Set();
  for (const grupo of contexto.itens) {
    exigir(grupo && codigo(grupo.id) && Array.isArray(grupo.ocorrencias),'Catálogo da sessão inválido');
    for (const o of grupo.ocorrencias) {
      const r=ref(o);
      exigir(r.id===grupo.id && !ocorrenciasAtuais.has(r.ocorrencia),'Ocorrência duplicada ou incompatível no catálogo');
      vincularRef(identidades,r);
      ocorrenciasAtuais.add(r.ocorrencia);
      preimagensConhecidas.add(parDeRef(r));
      idsAtuais.add(r.id);
    }
  }
  const recibos=new Set(), idsRespondidos=new Map(), instantes=[];
  for (const t of tentativas) {
    const r=ref(t);
    vincularRef(identidades,r);
    // Tentativas históricas já confirmadas pela mesma fonte privada podem
    // demonstrar a referência de uma versão ausente do catálogo atual.
    preimagensConhecidas.add(parDeRef(r));
    exigir(Object.hasOwn(t,'tentativaId') && codigo(t.tentativaId) && !recibos.has(t.tentativaId));
    exigir(t.exposicaoInedita===undefined || typeof t.exposicaoInedita==='boolean');
    exigir(!(vistosPreExistentes.has(t.id) && t.exposicaoInedita===true),
      'Novidade contradiz exposição anterior à sequência');
    const em=ms(t.em);
    exigir(em<=agora && (instantes.at(-1)??-Infinity)<=em,'Histórico de tentativas fora de ordem');
    // Sem sequência autoritativa adicional os dois motores divergem no
    // desempate. Não ordenar pelo identificador e fingir precedência real.
    exigir(instantes.length===0 || instantes.at(-1)!==em,'Ordem de tentativas ambígua no mesmo instante');
    instantes.push(em);
    recibos.add(t.tentativaId);
    // A entrada está em ordem cronológica estrita; reter o último instante
    // de cada ID para verificar se um pulo desconhecido poderia precedê-lo.
    idsRespondidos.set(t.id,em);
  }
  const pulos=new Map(), primeiroPulo=new Map(), pulosSemPreimagem=new Set();
  for (const p of pulosConfirmados) {
    apenas(p,['tentativaId',...camposRef,'em','motivo']);
    exigir(codigo(p.tentativaId) && !recibos.has(p.tentativaId),'Pulo e resposta no mesmo recibo');
    const em=ms(p.em);
    exigir(em<=agora,'Pulo futuro');
    const r=ref(p);
    // Conferir a propriedade canônica contra o catálogo e todas as
    // referências já observadas. Um pulo não é sua própria preimagem
    // autorizadora. Mesmo que o segundo recibo repita o par, conflito falha.
    vincularRef(identidades,r);
    const conhecida=preimagensConhecidas.has(parDeRef(r));
    // Mesmo um ID fora do catálogo atual pode participar do diagnóstico.
    // Se o pulo desconhecido poderia anteceder ou empatar uma resposta,
    // não certificar novidade até recuperar a preimagem autoritativa.
    if (!conhecida && (idsAtuais.has(r.id) ||
        (idsRespondidos.has(r.id) && em<=idsRespondidos.get(r.id))))
      throw new TypeError('Pulo sem preimagem pode afetar item atual ou resposta histórica');
    const registro=Object.freeze({...r, tentativaId:p.tentativaId,
      em:new Date(em).toISOString(), motivo:normalizarMotivo(p.motivo)});
    deduplicar(pulos,p.tentativaId,registro);
    if (conhecida) primeiroPulo.set(r.id,Math.min(em,primeiroPulo.get(r.id)??Infinity));
    else pulosSemPreimagem.add(p.tentativaId);
  }
  const vistos=new Set(vistosAntes);
  // Uma exposição que NÃO aparece entre as tentativas deve tirar o ID canônico
  // da fila. Para IDs com tentativa, conferir o tempo: nunca tornar uma
  // resposta anterior repetida apenas porque houve um pulo posterior.
  for (const id of primeiroPulo.keys()) if (!idsRespondidos.has(id)) vistos.add(id);
  // A mesma evidência privada deve chegar à sessão e ao diagnóstico,
  // que não recebe vistosAntes. Não promover novidade; marcar repetição
  // na cópia também por exposição anterior na lista ou resposta anterior.
  const vistosNaSequencia=new Set(vistosPreExistentes);
  const eventos=tentativas.map((t,i)=>{
    const repetida=vistosNaSequencia.has(t.id) ||
      (primeiroPulo.has(t.id) && primeiroPulo.get(t.id)<=instantes[i]);
    vistosNaSequencia.add(t.id);
    return repetida ? {...t,exposicaoInedita:false} : {...t};
  });
  const pulosParaPlanner=[...pulos.values()]
    .sort((a,b)=>a.em.localeCompare(b.em) || a.tentativaId.localeCompare(b.tentativaId))
    .map(p=>({...p,estado:'pulado',
      vinculoNoContexto:pulosSemPreimagem.has(p.tentativaId)?'historico_sem_preimagem_atual':'referencia_conhecida_no_contexto',
      // false com motivo null significa somente ausência de sinalização,
      // nunca que o aluno já estudou o conteúdo.
      conteudoAindaNaoEstudado:p.motivo==='nao-estudei-conteudo'}));
  return {contexto:{...contexto,tentativas:eventos,vistosAntes:[...vistos]},pulosParaPlanner};
}

// A aplicação usa a visão do MESMO histórico e o motor de sessão existente.
// O pulo não é tentativa com nota, resposta, erro, acerto ou dificuldade do
// caderno. Não cria uma revisão. Não comprova domínio, nem substitui o
// histórico integral. Um pulo de outro ID não cria evento artificial de
// reteste; o intervalo existente continua definido por tentativas verificadas.
export function proximoComPulos(contexto,pulosConfirmados) {
  const p=projetarPulos(contexto,pulosConfirmados);
  return {passo:proximoPasso(p.contexto),pulosParaPlanner:p.pulosParaPlanner};
}

// Usar ANTES de chamar o corretor com uma nova resposta; depois de gravada,
// nunca recalcular nem modificar dica de uma tentativa já confirmada.
// A captura completa é uma afirmação da fonte privada, não do navegador.
// ausência indeterminada não é ausência de ajuda. Um registro de entrega
// anterior (inclusive na mesma marca temporal por prudência) basta para
// qualificar ajuda, mesmo se a captura geral for incompleta.
export function classificarAjudaConfirmada(dados) {
  apenas(dados,['tentativaId',...camposRef,'abertaEm','respondidaEm','capturaCompleta','entregas']);
  exigir(codigo(dados.tentativaId) && typeof dados.capturaCompleta==='boolean');
  const alvo=ref(dados), aberta=ms(dados.abertaEm), respondeu=ms(dados.respondidaEm);
  exigir(aberta<=respondeu,'Resposta anterior à abertura');
  lista(dados.entregas);
  const entregas=new Map();
  for (const e of dados.entregas) {
    apenas(e,['entregaId','tentativaId',...camposRef,'tipo','em']);
    exigir(codigo(e.entregaId) && e.tentativaId===dados.tentativaId && mesmaRef(ref(e),alvo) &&
      tiposAjuda.has(e.tipo),'Ajuda de outra tentativa ou tipo inválido');
    const em=ms(e.em);
    exigir(em>=aberta,'Ajuda anterior à abertura');
    deduplicar(entregas,e.entregaId,{...ref(e),tentativaId:e.tentativaId,
      entregaId:e.entregaId,tipo:e.tipo,em});
  }
  const quantidadeAntes=[...entregas.values()].filter(e=>e.em<=respondeu).length;
  if (quantidadeAntes>0) return {estado:'assistida',dica:true,evidenciaValidada:true};
  if (dados.capturaCompleta) return {estado:'sem_ajuda_confirmada',dica:false,evidenciaValidada:true};
  // Não alimentar o caderno/corretor com uma falsa ausência de auxílio.
  // O contrato atual exige booleanos; sem a prova não registrar evidência
  // de aprendizagem por este caminho. Não altera o direito à correção.
  return {estado:'indeterminada',dica:null,evidenciaValidada:false};
}

// Projeção de prioridades por disciplina e assunto da MESMA sessão confirmada.
// O escopo exige prova e edição explícitas; não equipara rótulos de matrizes
// diferentes, nem interpreta ausência/pulo/ajuda como erro ou nota.
export function priorizarRevisaoPorTema(contexto,pulosConfirmados,{edicao}) {
  exigir(contexto && typeof contexto.prova==='string' && contexto.prova.trim()===contexto.prova &&
    contexto.prova.length>0 && contexto.prova.length<=120 && !/[\u0000-\u001f\u007f]/u.test(contexto.prova) &&
    Number.isSafeInteger(edicao) && edicao>=2000 && edicao<=2100,
    'Informe prova e edição do recorte');
  const {contexto:c,pulosParaPlanner}=projetarPulos(contexto,pulosConfirmados);
  const agora=ms(c.agora), inicio=agora-30*86400000;
  const chaveRef=o=>JSON.stringify(camposRef.map(k=>o[k]));
  const textoCurto=x=>typeof x==='string' && x.trim()===x && x.length>0 && x.length<=200;
  const grupos=new Map(), porRef=new Map(), trilhaPorId=new Map(), ambiguos=new Set();
  for (const item of c.itens) {
    if (item.ocorrencias.some(o=>o.correcao==='anulada')) continue;
    for (const o of item.ocorrencias) {
      if (o.prova!==c.prova || o.edicao!==edicao || o.tipo!=='objetiva' ||
          o.classificacao!=='revisada' || o.correcao!=='oficial' ||
          o.resolucao!=='revisada' || !Array.isArray(o.trilhas) || o.trilhas.length!==1) continue;
      const {disciplina,assunto,habilidade}=o.trilhas[0];
      exigir([disciplina,assunto,habilidade].every(textoCurto),'Trilha incompleta');
      const chave=JSON.stringify([disciplina,assunto]), recorte=JSON.stringify([disciplina,assunto,habilidade]);
      if (trilhaPorId.has(o.id) && trilhaPorId.get(o.id)!==recorte) ambiguos.add(o.id);
      trilhaPorId.set(o.id,recorte);
      porRef.set(chaveRef(o),{id:o.id,chave,disciplina,assunto,habilidade});
    }
  }
  for (const r of porRef.values()) {
    if (ambiguos.has(r.id)) continue;
    if (!grupos.has(r.chave)) grupos.set(r.chave,{
      disciplina:r.disciplina,assunto:r.assunto,habilidades:new Set(),
      eventos:[],pulos:new Map(),ultimaResposta:new Map()
    });
    grupos.get(r.chave).habilidades.add(r.habilidade);
  }
  for (const t of c.tentativas) {
    const r=porRef.get(chaveRef(t));
    if (!r || ambiguos.has(r.id) || t.habilidade!==r.habilidade ||
        t.classificacao!=='revisada') continue;
    const grupo=grupos.get(r.chave);
    grupo.eventos.push(t);
    // Uma resposta posterior encerra a sinalização anterior de não estudo;
    // isso não promove a resposta assistida/repetida a evidência independente.
    const em=ms(t.em);
    if (em<agora && t.correcao==='oficial' && typeof t.acertou==='boolean')
      grupo.ultimaResposta.set(r.id,em);
  }
  for (const p of pulosParaPlanner) {
    const r=porRef.get(chaveRef(p)), em=ms(p.em);
    if (!r || ambiguos.has(r.id) || em<inicio || em>=agora ||
        p.vinculoNoContexto!=='referencia_conhecida_no_contexto') continue;
    const grupo=grupos.get(r.chave);
    const anterior=grupo.pulos.get(r.id);
    // A contagem de pulos usa IDs canônicos distintos; o motivo do último
    // pulo determina apenas uma sinalização explícita de estudo pendente.
    if (!anterior || em>anterior.em) grupo.pulos.set(r.id,{em,motivo:p.motivo});
    else if (em===anterior.em && p.motivo!==anterior.motivo)
      grupo.pulos.set(r.id,{em,motivo:null});
  }
  const resultados=[];
  for (const grupo of grupos.values()) {
    const ds=diagnosticar(grupo.eventos,{agora:c.agora,habilidades:[...grupo.habilidades]});
    const soma=campo=>ds.reduce((a,d)=>a+d[campo],0);
    const pendentes=[...grupo.pulos].filter(([id,p])=>(grupo.ultimaResposta.get(id)??-Infinity)<=p.em);
    const naoEstudado=pendentes.filter(([,p])=>p.motivo==='nao-estudei-conteudo').length;
    const tem=acao=>ds.some(d=>d.acao===acao);
    const [prioridade,proximoPasso]=tem('explicar') ? [0,'rever_erro_observado'] :
      naoEstudado ? [1,'estudar_conteudo_informado'] :
      ds.some(d=>d.acao==='sondar' && d.assistidas>0) ? [2,'tentar_exemplo_novo_sem_ajuda'] :
      tem('revisar') ? [3,'revisar_em_exemplo_novo'] :
      tem('transferir') ? [4,'aplicar_a_ideia_em_outro_contexto'] :
      pendentes.length ? [5,'retomar_conteudo_pulado'] :
      tem('sondar') ? [6,'coletar_evidencia'] :
      tem('agendar') ? [7,'agendar_nova_pratica'] : [8,'escolher_proxima_pratica'];
    resultados.push({
      prova:c.prova,edicao,disciplina:grupo.disciplina,assunto:grupo.assunto,
      acertosSemAjuda:soma('acertos'),errosSemAjuda:soma('independentes')-soma('acertos'),
      assistidas:soma('assistidas'),repetidas:soma('repetidas'),inaptas:soma('inaptas'),
      pulados:grupo.pulos.size,naoEstudadoInformadoPendente:naoEstudado,
      habilidades:ds.length,habilidadesAmostraInsuficiente:ds.filter(d=>d.taxa===null).length,
      prioridade,proximoPasso
    });
  }
  // Desempate na ordem editorial estável do catálogo, não por uma taxa.
  // Sugerir um foco não concede autorização para iniciar nova tentativa.
  return resultados.sort((a,b)=>a.prioridade-b.prioridade);
}
