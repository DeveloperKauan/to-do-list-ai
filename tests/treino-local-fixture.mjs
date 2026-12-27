// Somente QA local. Fixture criada neste arquivo, não é prova de uma banca.
// A API de teste usa a casca HTTP real e o SQLite opt-in. Não exportar para prepara/.
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {criarApi} from '../servidor/api.mjs';
import {abrirTentativasComTreinoEfemeras} from '../servidor/tentativas.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {proporBlocoTreino,revalidarPropostaTreino,verificarAberturaBloco} from '../motor/plano-inicio-treino.mjs';
import {fonte} from './fonte-ficticia.mjs';

const versaoLote='fixture-treino-local-v1';
const trilha=Object.freeze({disciplina:'Matemática',assunto:'Operações de exemplo',habilidade:'Calcular'});
const planos=Object.freeze({
 A:Object.freeze({prova:'FIXTURE-A',edicao:2026,trilha,segundos:1500}),
 B:Object.freeze({prova:'FIXTURE-B',edicao:2026,trilha,segundos:2400})
});
const questoes=Object.freeze([
 {id:'fixture-treino-1',prova:'FIXTURE-A',segundos:300,enunciado:'Qual é a soma de 4 e 3?',opcoes:['5','7','8','12'],correta:'B'},
 {id:'fixture-treino-2',prova:'FIXTURE-A',segundos:420,enunciado:'Qual é o dobro de 9?',opcoes:['11','16','18','27'],correta:'C'},
 {id:'fixture-treino-3',prova:'FIXTURE-A',segundos:360,enunciado:'Qual é a diferença entre 12 e 5?',opcoes:['7','8','12','17'],correta:'A'},
 {id:'fixture-treino-4',prova:'FIXTURE-B',segundos:300,enunciado:'Qual é o produto de 3 por 4?',opcoes:['7','10','12','16'],correta:'C'}
].map(q=>Object.freeze({...q,opcoes:Object.freeze(q.opcoes),versao:'v1',ocorrencia:q.id+'-oc'})));
const chave=({id,versao,ocorrencia})=>JSON.stringify([id,versao,ocorrencia]);
const porRef=new Map(questoes.map(q=>[chave(q),q]));
// "oficial" é APENAS o enum interno do contrato em teste. Não é
// homologação de conteúdo real, nem licença ou gabarito de uma banca.
const montarRegistros=qs=>qs.map(q=>({id:q.id,ocorrencia:q.ocorrencia,versao:q.versao,
 numero:q.id.at(-1),caderno:'FIXTURE',dia:1,prova:q.prova,edicao:2026,anoAplicacao:2026,
 tipo:'objetiva',origem:'FIXTURE',permissao:'metadados',publicado:true,
 classificacao:'revisada',trilhas:[trilha],correcao:'oficial',gabarito:q.correta,
 fonteCorrecao:'https://example.invalid/fixture',resolucao:'revisada',
 solucao:'Explicação sintética não entregue neste recorte',segundos:q.segundos}));
const registros=montarRegistros(questoes);
// Ocorrências distintas, exclusivamente para a nova bancada planejada.
// Os nomes das provas são enums do contrato e não origem das questões.
const questoesPlanejadas=Object.freeze([questoes[0],questoes[1],questoes[3]].map((q,i)=>Object.freeze({...q,
 id:'fixture-plano-'+(i+1),ocorrencia:'fixture-plano-'+(i+1)+'-oc',prova:i===2?'Provão Paulista':'ENEM'})));
const lotePlanejado='fixture-treino-planejado-v1';
const prefixo='/v1/local/treino/';
// Somente nesta casca loopback sintética. Green continua sem motivo na UI;
// estas duas ações não fazem parte da API real ou de ajuda pré-resposta.
const rotas=Object.freeze(['iniciar','consultar','retomar','terminal','abrir','terminar',
 'motivo-pulo','motivo-pulo/consultar'].map(r=>prefixo+r));
const motivoPuloFixture='nao-estudei-conteudo';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const pos=x=>Number.isSafeInteger(x)&&x>=0&&x<20;
class FalhaFixture extends Error{
 constructor(status,codigo){super(codigo);this.status=status}
}
const negar=(status,codigo)=>{throw new FalhaFixture(status,codigo)};
const validar=ok=>{if(!ok)negar(400,'pedido_invalido')};
const apenas=(b,cs)=>validar(b&&Object.getPrototypeOf(b)===Object.prototype&&
 Object.keys(b).length===cs.length&&cs.every(c=>Object.hasOwn(b,c)));
const mesmaTrilha=t=>['disciplina','assunto','habilidade'].every(k=>t[k]===trilha[k]);

// O colaborador recebe dono derivado pela criarApi e um único writer.
// Os Maps aqui são somente índices IMUTÁVEIS da fixture, nunca progresso.
const politicaDaFixture=r=>r.lote===versaoLote&&porRef.has(chave(r))&&
 ['treino','resultado'].includes(r.uso);

export function criarLaboratorioTreinoFixture({tentativas,chavePrivada,autorizarFixture,planejadoFixture=null}){
 if(!Buffer.isBuffer(chavePrivada)||chavePrivada.length<32||
  (autorizarFixture!==undefined&&typeof autorizarFixture!=='function')||
  !['iniciarTreino','consultarTreino','consultarRetomadaTreino','consultarTerminalTreino','abrirAtividadeTreino','terminarAtividadeTreino']
   .every(k=>typeof tentativas?.[k]==='function'))throw new TypeError('Fixture exige writer opt-in');
 const planejado=planejadoFixture!==null;
 if(planejado&&(!planejadoFixture||Object.getPrototypeOf(planejadoFixture)!==Object.prototype||
    Object.keys(planejadoFixture).length!==3||planejadoFixture.modo!=='somente-fixture-plano-treino-v1'||
    typeof planejadoFixture.lerTreino!=='function'||typeof planejadoFixture.vistosAntes!=='function'))
   throw new TypeError('Leitura de treino planejado indisponível');
 const segredo=Buffer.from(chavePrivada);
 const versaoLoteAtivo=planejado?lotePlanejado:versaoLote;
 const porRefAtivo=planejado?new Map(questoesPlanejadas.map(q=>[chave(q),q])):porRef;
 const politicaAtiva=r=>r.lote===versaoLoteAtivo&&porRefAtivo.has(chave(r))&&['treino','resultado'].includes(r.uso);
 const autorizar=autorizarFixture===undefined?(planejado?politicaAtiva:politicaDaFixture):autorizarFixture;
 const autorizarUso=r=>politicaAtiva(r)?autorizar(r):false;
 const lote=prepararLote(planejado?montarRegistros(questoesPlanejadas):registros,fonte);
 const itens=lote.itensDaSessao();
 const selecao=itens.flatMap(grupo=>grupo.ocorrencias.map(o=>({...o,segundos:grupo.segundos})));
 const rotasAtivas=planejado?Object.freeze([...rotas,prefixo+'propor-bloco',prefixo+'iniciar-proposta']):rotas;
 // Apenas proposta em RAM, vinculada ao dono, nunca ledger de progresso.
 const propostas=new Map();
 const elegiveis=new Map(selecao.filter(o=>o.tipo==='objetiva'&&o.correcao==='oficial'&&
  o.classificacao==='revisada'&&o.resolucao==='revisada'&&o.trilhas.length===1&&
  mesmaTrilha(o.trilhas[0])&&porRefAtivo.has(chave(o))&&Number.isSafeInteger(o.segundos)&&o.segundos>0)
  .map(o=>[chave(o),o]));
 function ordem(plano){
  // Plano fixo e seleção privada por edição/prova/trilha; ordem congelada pelo writer.
  // Não usar motor/sessao ainda, que exige histórico e decisão adaptativa.
  return [...elegiveis.values()].filter(o=>o.prova===plano.prova&&o.edicao===plano.edicao)
   .map(({id,versao,ocorrencia,segundos})=>({id,versao,ocorrencia,segundos}));
 }
 // Esta fixture usa um lote fixo por plano. Se alguma referência do
 // plano perder a decisão de uso, negar a projeção inteira (inclui resumo).
 // Não confundir este veto conservador de QA com política de produção.
 function permitirRef(ref,uso){
  const r={lote:versaoLoteAtivo,id:ref.id,versao:ref.versao,ocorrencia:ref.ocorrencia,uso};
  return elegiveis.has(chave(r))&&politicaAtiva(r)&&autorizar(r)===true;
 }
 function verificarTreino(t,dono){
  if(!t||t.lote!==versaoLoteAtivo)negar(404,'treino_indisponivel');
  if(planejado){
   // Leitura da ordem efetivamente congelada no MESMO SQLite. Nunca
   // reconstituir usando a preferência local atual ou uma proposta RAM.
   const s=planejadoFixture.lerTreino(dono,t.treinoId);
   if(!s||s.treinoId!==t.treinoId||s.lote!==t.lote||s.cursor!==t.cursor||s.estado!==t.estado||
      s.total!==t.total||JSON.stringify(s.plano)!==JSON.stringify(t.plano)||
      !Array.isArray(s.ordem)||s.ordem.length!==t.total||t.total<1||t.total>20)
     negar(409,'treino_indisponivel');
   const ids=new Set();let custo=0;
   for(let i=0;i<s.ordem.length;i++){
     const r=s.ordem[i];
     if(!Object.hasOwn(s.ordem,i)||!r||ids.has(r.id)||
       verificarAberturaBloco({loteCongelado:s.lote,loteAtual:versaoLoteAtivo,plano:s.plano,referencia:r,itens,
         autorizarUso}).estado!=='disponivel')
       negar(409,'treino_indisponivel');
     ids.add(r.id);custo+=r.segundos;
   }
   if(custo>s.plano.segundos||
     (t.atual&&(chave(t.atual)!==chave(s.ordem[t.cursor])||t.atual.segundos!==s.ordem[t.cursor].segundos))||
     (t.estado==='concluido'&&t.atual!==null)||(t.estado==='ativo'&&!t.atual))
     negar(409,'treino_indisponivel');
   return s.ordem;
  }
  const plano=Object.values(planos).find(p=>JSON.stringify(p)===JSON.stringify(t.plano));
  const fila=plano?ordem(plano):[];
  if(!fila.length||t.total!==fila.length||fila.some(r=>!permitirRef(r,'treino')||!permitirRef(r,'resultado'))||
    (t.atual&&chave(t.atual)!==chave(fila[t.cursor])))negar(409,'treino_indisponivel');
  return fila;
 }
 function consultar(dono,id){
  const t=tentativas.consultarTreino(dono,id);verificarTreino(t,dono);return t;
 }
 // Só colaborador privado da bancada de fechamento: catálogo, ordem e
 // política vigentes do MESMO treino. Não é rota, DTO ou histórico.
 function contextoPrioridadesFixture(dono,id){
  if(planejado)negar(409,'prioridades_indisponiveis');
  const t=tentativas.consultarTreino(dono,id),fila=verificarTreino(t,dono);
  const refs=new Set(fila.map(chave));
  const recorte=itens.map(g=>({...g,ocorrencias:g.ocorrencias.filter(o=>refs.has(chave(o)))}))
    .filter(g=>g.ocorrencias.length);
  if(recorte.reduce((n,g)=>n+g.ocorrencias.length,0)!==fila.length)negar(409,'prioridades_indisponiveis');
  return {treino:t,ordem:fila,itens:structuredClone(recorte)};
 }
 // O leitor terminal continua privado e a política vigente é a mesma
 // do treino/resultado. Não aceitar trio, identidade de aluno ou referência
 // de ocorrência do corpo: confirmar pelo recibo/posição da autoridade.
 function puloParaMotivo(dono,b){
  const t=tentativas.consultarTreino(dono,b.treinoId);
  if(!t||t.lote!==versaoLoteAtivo)negar(404,'motivo_indisponivel');
  const fila=verificarTreino(t,dono);
  const r=tentativas.consultarTerminalTreino(dono,b.treinoId,b.posicao,b.recibo);
  if(!r||r.treinoId!==b.treinoId||r.lote!==versaoLoteAtivo||r.posicao!==b.posicao||
    r.recibo!==b.recibo||r.tipo!=='pulo'||r.correcao!==null||!r.item||!fila[b.posicao])
   negar(404,'motivo_indisponivel');
  if(chave(r.item)!==chave(fila[b.posicao])||
    !permitirRef(r.item,'treino')||!permitirRef(r.item,'resultado'))negar(409,'motivo_indisponivel');
  return r;
 }
 // O writer canônico retorna objetos simples. Copiar somente propriedades
 // próprias, enumeráveis e de dados, com shape exato; nunca ler getters,
 // aceitar protótipo alternativo ou perder chaves ocultas/símbolos.
 function dadosExatos(o,campos){
  if(!o||typeof o!=='object'||Object.getPrototypeOf(o)!==Object.prototype)return null;
  if(Reflect.ownKeys(o).length!==campos.length)return null;
  const dados=Object.create(null);
  for(const c of campos){
   const d=Object.getOwnPropertyDescriptor(o,c);
   if(!d||!d.enumerable||!Object.hasOwn(d,'value'))return null;
   dados[c]=d.value;
  }
  return dados;
 }
 function motivoDTO(gravar,r,pulo,ms){
  if(!permitirRef(pulo.item,'treino')||!permitirRef(pulo.item,'resultado'))negar(409,'motivo_indisponivel');
  const simples=dadosExatos(r,['situacao']);
  if(simples){
   if(simples.situacao==='indisponivel')negar(404,'motivo_indisponivel');
   if(!gravar&&simples.situacao==='sem_registro_de_motivo'){
    // Ausência de registro NÃO é um motivo null, salvo ou conteúdo estudado.
    return {fixture:true,situacao:'sem_registro_de_motivo'};
   }
   negar(409,'motivo_indisponivel');
  }
  const evid=dadosExatos(r,['situacao','terminal','terminou','motivo']);
  const t=evid&&dadosExatos(evid.terminal,['posicao','recibo','tipo','item']);
  const item=t&&dadosExatos(t.item,['id','versao','ocorrencia']);
  if(!evid||!(gravar?['registrada','repetida'].includes(evid.situacao):evid.situacao==='confirmado')||
    evid.motivo!==motivoPuloFixture||!t||t.tipo!=='pulo'||t.posicao!==pulo.posicao||
    t.recibo!==pulo.recibo||!item||item.id!==pulo.item.id||
    item.versao!==pulo.item.versao||item.ocorrencia!==pulo.item.ocorrencia||
    !Number.isSafeInteger(evid.terminou)||evid.terminou<0||evid.terminou>ms)
   negar(409,'motivo_indisponivel');
  // Whitelist: não expor terminal, horário, recibo, resposta ou histórico.
  return {fixture:true,situacao:evid.situacao,motivo:motivoPuloFixture};
 }
 function atividade(t){
  const r=t.atual;
  if(!r?.recibo)return null;
  const q=porRefAtivo.get(chave(r)),o=elegiveis.get(chave(r));
  if(!q||!o||!permitirRef(r,'treino')||o.prova!==t.plano.prova||o.edicao!==t.plano.edicao)
    negar(409,'atividade_indisponivel');
  return {id:r.id,versao:r.versao,ocorrencia:r.ocorrencia,recibo:r.recibo,
    enunciado:q.enunciado,opcoes:q.opcoes.map((texto,i)=>({id:'ABCD'[i],texto}))};
 }
 const projetar=(situacao,treino,mostrar=false,dono)=>{
  verificarTreino(treino,dono);
  return {fixture:true,situacao,treino,atividade:mostrar?atividade(treino):null};
 };
 const compromisso=(dono,r,alternativa,chute)=>createHmac('sha256',segredo)
   .update(JSON.stringify(['resposta',dono,r.recibo,alternativa,chute])).digest('hex');
  const propostaEstado=situacao=>({fixture:true,situacao});
  function temAtivo(dono){
    const v=tentativas.consultarRetomadaTreino(dono,null);
    if(!v)return false;
    verificarTreino(v.treino,dono);
    return true;
  }
  function contextoProposta(dono,preferencia){
    return {preferencia,lote:versaoLoteAtivo,itens,vistosAntes:planejadoFixture.vistosAntes(dono),autorizarUso};
  }
  function propor(dono,b){
    propostas.delete(dono);
    apenas(b,['preferencia','escolha']);apenas(b.escolha,['dia','prova','minutos']);
    if(temAtivo(dono))return propostaEstado('treino_ativo');
    const p=proporBlocoTreino({...contextoProposta(dono,b.preferencia),escolha:{...b.escolha,edicao:2026,trilha:{...trilha}}});
    if(p.estado!=='proposta')return {fixture:true,situacao:'abstencao',motivo:p.motivo};
    const propostaId=randomUUID();propostas.set(dono,{propostaId,p});
    return {fixture:true,situacao:'proposta',propostaId,prova:p.plano.prova,minutos:p.escolha.minutos,
      quantidade:p.ordem.length,estimativaSegundos:p.estimativaSegundos};
  }
  function iniciarProposta(dono,b,ms){
    apenas(b,['propostaId','operacao','preferencia']);validar(uuid(b.propostaId)&&uuid(b.operacao));
    if(temAtivo(dono)){propostas.delete(dono);return propostaEstado('treino_ativo')}
    const anterior=propostas.get(dono);
    if(!anterior||anterior.propostaId!==b.propostaId)return propostaEstado('reconfirmar');
    const compativel=revalidarPropostaTreino({proposta:anterior.p,...contextoProposta(dono,b.preferencia)});
    if(compativel.estado!=='compativel_para_commit'){propostas.delete(dono);return propostaEstado('reconfirmar')}
    const r=tentativas.iniciarTreino(dono,b.operacao,compativel.lote,compativel.plano,compativel.ordem,ms);
    propostas.delete(dono);
    if(r.situacao==='treino_existente'){verificarTreino(r.treino,dono);return propostaEstado('treino_ativo')}
    if(!['iniciada','repetida'].includes(r.situacao))return propostaEstado('inconclusiva');
    // Releitura da ordem efetivamente congelada, não foto anterior do
    // browser. A confirmação é de bloco, não abertura da primeira questão.
    const v=tentativas.consultarRetomadaTreino(dono,null);
    if(!v||v.treino?.treinoId!==r.treino?.treinoId||v.treino.cursor!==0||
       JSON.stringify(v.treino.plano)!==JSON.stringify(compativel.plano)||
       JSON.stringify(verificarTreino(v.treino,dono))!==JSON.stringify(compativel.ordem))
      return propostaEstado('inconclusiva');
    return propostaEstado('pronta');
  }
 return Object.freeze({
  rotas:rotasAtivas,erro:e=>e instanceof FalhaFixture,bloqueia:()=>false,contextoPrioridadesFixture,
  agir(rota,dono,b,ms){
   if(!rotasAtivas.includes(rota))negar(404,'rota_indisponivel');
   const acao=rota.slice(prefixo.length);
   if(planejado&&acao==='propor-bloco')return propor(dono,b);
   if(planejado&&acao==='iniciar-proposta')return iniciarProposta(dono,b,ms);
   if(acao==='iniciar'){
    if(planejado)negar(409,'proposta_explicita_necessaria');
    apenas(b,['operacao','plano']);validar(uuid(b.operacao)&&typeof b.plano==='string'&&Object.hasOwn(planos,b.plano));
    const p=planos[b.plano],fila=ordem(p);
    if(!fila.length||fila.some(r=>!permitirRef(r,'treino')||!permitirRef(r,'resultado')))
      negar(409,'sem_atividade_elegivel');
    const r=tentativas.iniciarTreino(dono,b.operacao,versaoLoteAtivo,p,fila,ms);
    if(r.treino?.lote!==versaoLoteAtivo)negar(409,'treino_outro_lote');
    return projetar(r.situacao,r.treino,false,dono);
   }
   if(acao==='consultar'){
    apenas(b,['treinoId']);validar(uuid(b.treinoId));
    return projetar('consultada',consultar(dono,b.treinoId),true,dono);
   }
   if(acao==='retomar'){
    const explicito=b&&Object.hasOwn(b,'treinoId');
    apenas(b,explicito?['treinoId']:[]);validar(!explicito||uuid(b.treinoId));
    const r=tentativas.consultarRetomadaTreino(dono,explicito?b.treinoId:null);
    if(!r){
      if(explicito)negar(404,'treino_indisponivel');
      return {fixture:true,situacao:'sem_ativa',treino:null,atividade:null,ultimoTerminal:null};
    }
    const v=projetar('consultada',r.treino,true,dono),u=r.ultimoTerminal;
    if(u&&(!permitirRef(u.item,'treino')||!permitirRef(u.item,'resultado')||
      chave(u.item)!==chave((planejado?verificarTreino(r.treino,dono):ordem(r.treino.plano))[u.posicao])))negar(409,'treino_indisponivel');
    return {...v,ultimoTerminal:u};
   }
   if(acao==='terminal'){
    apenas(b,['treinoId','posicao','recibo']);
    validar(uuid(b.treinoId)&&pos(b.posicao)&&uuid(b.recibo));
    const r=tentativas.consultarTerminalTreino(dono,b.treinoId,b.posicao,b.recibo);
    if(!r||r.lote!==versaoLoteAtivo||r.treinoId!==b.treinoId||r.posicao!==b.posicao||r.recibo!==b.recibo)
      negar(404,'terminal_indisponivel');
    if(!permitirRef(r.item,'treino')||!permitirRef(r.item,'resultado')||
      planejado&&chave(r.item)!==chave(verificarTreino(consultar(dono,b.treinoId),dono)[b.posicao]))
      negar(409,'terminal_indisponivel');
    // Whitelist do leitor canônico, sem fornecer enunciado, alternativa ou explicação.
    return {fixture:true,situacao:'terminal_confirmado',terminal:r};
   }
   if(acao==='motivo-pulo'||acao==='motivo-pulo/consultar'){
    const gravar=acao==='motivo-pulo';
    apenas(b,gravar?['treinoId','posicao','recibo','motivo']:['treinoId','posicao','recibo']);
    validar(uuid(b.treinoId)&&pos(b.posicao)&&uuid(b.recibo)&&(!gravar||b.motivo===motivoPuloFixture));
    // Writer legado/sem schema opt-in compatível continua com os seis
    // métodos anteriores; não inventar leitura, capacidade ou novo registro.
    if(typeof tentativas.registrarMotivoPuloTreino!=='function'||
      typeof tentativas.consultarMotivoPuloTreino!=='function')negar(409,'motivo_indisponivel');
    const pulo=puloParaMotivo(dono,b);
    const r=gravar?tentativas.registrarMotivoPuloTreino(dono,b.treinoId,b.posicao,b.recibo,b.motivo,ms):
      tentativas.consultarMotivoPuloTreino(dono,b.treinoId,b.posicao,b.recibo);
    return motivoDTO(gravar,r,pulo,ms);
   }
   if(acao==='abrir'){
    apenas(b,['treinoId','posicao','operacao']);
    validar(uuid(b.treinoId)&&pos(b.posicao)&&uuid(b.operacao));
    const t=consultar(dono,b.treinoId);
    if(t.estado!=='ativo'||t.cursor!==b.posicao)return projetar('conflito',t,false,dono);
    if(!permitirRef(t.atual,'treino')||!permitirRef(t.atual,'resultado'))negar(409,'atividade_indisponivel');
    const r=tentativas.abrirAtividadeTreino(dono,b.treinoId,b.posicao,b.operacao,ms);
    return projetar(r.situacao,r.treino,r.treino?.cursor===b.posicao&&
      ['aberta','repetida','atividade_existente'].includes(r.situacao),dono);
   }
   validar(b?.tipo==='resposta'||b?.tipo==='pulo');
   const campos=['treinoId','posicao','recibo','operacao','tipo'];
   apenas(b,b.tipo==='pulo'?campos:[...campos,'alternativa','chute']);
   validar(uuid(b.treinoId)&&pos(b.posicao)&&uuid(b.recibo)&&uuid(b.operacao));
   consultar(dono,b.treinoId);
   const avaliar=b.tipo==='pulo'?undefined:row=>{
    if(!row||row.lote!==versaoLoteAtivo)negar(404,'atividade_indisponivel');
    const ref={id:row.item,versao:row.versao,ocorrencia:row.ocorrencia};
    const q=porRefAtivo.get(chave(ref));
    if(!q||!permitirRef(ref,'treino')||!permitirRef(ref,'resultado'))negar(409,'atividade_indisponivel');
    validar(typeof b.alternativa==='string'&&q.opcoes.some((_,i)=>'ABCD'[i]===b.alternativa)&&
      typeof b.chute==='boolean');
    const digest=compromisso(dono,row,b.alternativa,b.chute);
    if(row.digest!==null){
      if(row.digest!==digest)negar(409,'resposta_ja_registrada');
      return null;
    }
    // Não há rota de ajuda nesta fixture. Captura completa por construção;
    // não aceitar "dica:false" do cliente e não afirmar autonomia no DTO.
    const {evento,correcao}=lote.corrigir({...ref,tentativaId:row.recibo,
      ambiente:'treino',em:new Date(ms).toISOString(),dica:false,chute:b.chute},b.alternativa);
    // O terminal pode fornecer estado/acerto por leitura vinculada, nunca explicação.
    return {evento,correcao:{estado:correcao.estado,acertou:correcao.acertou,explicacao:null},digest,agora:ms};
   };
   const r=tentativas.terminarAtividadeTreino(dono,b.treinoId,b.posicao,b.recibo,b.operacao,b.tipo,ms,avaliar);
   return projetar(r.situacao,r.treino,false,dono);
  }
 });
}

// Fábrica efêmera de TESTE, sem emissão de credenciais por HTTP.
// Não serve assets, não participa do lançamento, nunca carrega acervo real.
export async function iniciarTreinoFixtureLocal({agora=Date.now,porta=0,
 autorizarFixture=politicaDaFixture,falharPrimeiraRespostaDepoisDoCommit=false}={}){
 if(!Number.isSafeInteger(porta)||porta<0||porta>65535||(porta>0&&porta<1024))
  throw new TypeError('Porta de QA inválida');
 if(typeof autorizarFixture!=='function'||typeof falharPrimeiraRespostaDepoisDoCommit!=='boolean')
  throw new TypeError('Configuração de QA inválida');
 const origem=porta?'http://127.0.0.1:'+porta:'http://127.0.0.1';
 const segredo=randomBytes(32),tentativas=abrirTentativasComTreinoEfemeras();
 const lab=criarLaboratorioTreinoFixture({tentativas,chavePrivada:segredo,autorizarFixture});
 // Somente injeção de falha de transporte em teste, sem outra fonte de
 // progresso. A ação canônica já confirmou antes de perder a resposta.
 let falharResposta=falharPrimeiraRespostaDepoisDoCommit;
 const laboratorio=Object.freeze({...lab,agir(rota,dono,corpo,ms){
  const r=lab.agir(rota,dono,corpo,ms);
  if(falharResposta&&rota===prefixo+'terminar'&&corpo.tipo==='resposta'&&r.situacao==='confirmada'){
   falharResposta=false;throw new FalhaFixture(503,'temporariamente_indisponivel');
  }
  return r;
 }});
 const credenciais=[{token:randomBytes(32).toString('base64url'),id:randomUUID()},
  {token:randomBytes(32).toString('base64url'),id:randomUUID()}];
 let server,fechado=false;
 try{
  const indisponivel=()=>negar(404,'rota_indisponivel');
  // Catálogo da API está VAZIO: não anunciar a fixture como prova oficial.
  // Tentativas avulsas intencionalmente indisponíveis neste laboratório.
  server=criarApi({registros:[],fonte,versaoLote,agora,laboratorio,origem,
    tentativas:{emitir:indisponivel,olhar:indisponivel,responder:indisponivel},
    chavePrivada:segredo,
    autenticar:token=>fechado?null:credenciais.find(c=>c.token===token)?.id??null});
  server.listen(porta,'127.0.0.1');await once(server,'listening');
 }catch(e){if(server?.listening)server.close();tentativas.fechar();throw e}
 return Object.freeze({
   url:'http://127.0.0.1:'+server.address().port,
   credencialDeTeste:i=>{if(fechado||!(i===0||i===1))throw new TypeError('Perfil sintético inválido');return credenciais[i].token},
   async fechar(){
    if(fechado)return;fechado=true;
    try{await new Promise((ok,falha)=>server.close(e=>e?falha(e):ok()))}
    finally{tentativas.fechar()}
   }
 });
}
