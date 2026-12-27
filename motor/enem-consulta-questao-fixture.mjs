// Consulta de questão somente FIXTURE sintética, sobre projeções SQL do
// schema privado ENEM v9. Não recebe path/URL, não abre banco, não serve
// app, não autoriza ou transforma o acervo real. SQL nunca lê chaves/BLOB.
import {types} from 'node:util';
const MODO='somente-fixture-consulta-enem-v9';
const fixtureId=x=>typeof x==='string'&&/^fixture-[a-z0-9][a-z0-9._-]{0,95}$/.test(x);
const num=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const texto=(x,max=8000)=>typeof x==='string'&&x.length>0&&x.length<=max&&x.trim()===x&&
  !/[<>\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x);
const tag=x=>x===null||texto(x,240);
const idiomas=new Set(['en','es','comum']);
const tipos=new Set(['texto_completo','texto_e_figura','recorte_integral']);
const reais=Object.freeze({direitosVerificados:false,qaHumanaVerificada:false,acessibilidadeIntegralVerificada:false,
  folhaDefinitiva:false,treinoAtivo:false,pontuavel:false,publicado:false});
const indisponivel=()=>Object.freeze({situacao:'indisponivel',dados:null});
const ok=dados=>Object.freeze({situacao:'fixture',dados:Object.freeze(dados)});
const exigir=x=>{if(!x)throw new TypeError('Consulta ENEM sintética inválida.');};
function snapshot(x,ks,{parcial=false,row=false}={}){
  if(!x||typeof x!=='object'||types.isProxy(x))return null;
  const proto=Object.getPrototypeOf(x);
  if(proto!==Object.prototype&&!(row&&proto===null))return null;
  const d=Object.getOwnPropertyDescriptors(x),ch=Reflect.ownKeys(d);
  if(!ch.every(k=>ks.includes(k)&&Object.hasOwn(d[k],'value'))||
     (!parcial&&ch.length!==ks.length))return null;
  return Object.fromEntries(ch.map(k=>[k,d[k].value]));
}
function lista(x,min,max){
  if(!x||types.isProxy(x)||!Array.isArray(x))return null;
  const d=Object.getOwnPropertyDescriptors(x),n=d.length?.value;
  if(!num(n,min,max)||Reflect.ownKeys(d).length!==n+1)return null;
  const a=[];
  for(let i=0;i<n;i++){const v=d[String(i)];if(!v||!Object.hasOwn(v,'value'))return null;a.push(v.value);}
  return a;
}
function iguaisIds(a,b){
  return a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
}
const metaBaseSQL=`
SELECT n.id AS id, c.edicao AS edicao,c.ano_aplicacao AS anoAplicacao,c.dia AS dia,
 c.caderno AS caderno,c.cor AS cor,c.aplicacao AS aplicacao,n.posicao AS posicao,
 n.idioma AS idioma,n.pagina_pdf AS paginaPdf,n.disciplina AS disciplina,
 n.assunto AS assunto,n.habilidade_catalogo AS habilidadeCatalogo,n.estado AS nominalEstado,
 q.tipo AS tipo,q.assunto_sugerido AS assuntoSugerido,q.qa_independente AS qa,
 q.qa_humana AS humana,q.folha_definitiva AS definitiva,q.treino_ativo AS treino,
 q.pontuavel AS score,q.publicado AS publicado,
 CASE WHEN q.nominal_id IS NULL THEN 0 ELSE 1 END AS montada,
 CASE WHEN r.nominal_id IS NULL THEN 0 ELSE 1 END AS reserva,
 CASE WHEN p.caderno_id=n.caderno_id AND p.papel='prova' AND
  f.caderno_id=n.caderno_id AND f.papel='gabarito' THEN 1 ELSE 0 END AS fontesCoerentes
FROM nominal n JOIN caderno c ON n.caderno_id=c.id
LEFT JOIN questao q ON n.id=q.nominal_id LEFT JOIN reserva r ON n.id=r.nominal_id
LEFT JOIN fonte p ON p.id=q.prova_fonte LEFT JOIN fonte f ON f.id=q.folha_fonte`;
const metaSQL=metaBaseSQL+' ORDER BY c.edicao,c.dia,n.posicao,n.idioma,n.id';
const metaPorIdSQL=metaBaseSQL+' WHERE n.id=?';
const metaKeys=['id','edicao','anoAplicacao','dia','caderno','cor','aplicacao','posicao','idioma','paginaPdf',
 'disciplina','assunto','habilidadeCatalogo','nominalEstado','tipo','assuntoSugerido','qa','humana',
 'definitiva','treino','score','publicado','montada','reserva','fontesCoerentes'];
function validarMeta(bruto){
  const x=snapshot(bruto,metaKeys,{row:true});
  exigir(x&&fixtureId(x.id)&&num(x.edicao,2017,2026)&&x.anoAplicacao===x.edicao+(x.edicao===2020?1:0)&&num(x.dia,1,2)&&
    x.caderno===(x.dia===1?1:7)&&x.cor==='Azul'&&x.aplicacao==='regular'&&
    (x.dia===1?num(x.posicao,1,90):num(x.posicao,91,180))&&
    (x.dia===1&&x.posicao<=5?['en','es'].includes(x.idioma):x.idioma==='comum')&&
    tag(x.disciplina)&&tag(x.assunto)&&tag(x.habilidadeCatalogo)&&tag(x.assuntoSugerido)&&
    ['consultavel','exclusao_catalogo'].includes(x.nominalEstado)&&
    (x.nominalEstado==='consultavel'?num(x.paginaPdf,1,300):x.paginaPdf===null)&&
    [x.montada,x.reserva,x.fontesCoerentes].every(v=>v===0||v===1));
  if(x.montada){
    // Mesmo no teste, não promover flags no schema em quarentena.
    exigir(tipos.has(x.tipo)&&(x.qa===0||x.qa===1)&&
      [x.humana,x.definitiva,x.treino,x.score,x.publicado].every(v=>v===0));
  }else exigir([x.tipo,x.qa,x.humana,x.definitiva,x.treino,x.score,x.publicado,x.assuntoSugerido].every(v=>v===null));
  return Object.freeze(x);
}
const estado=x=>x.nominalEstado==='exclusao_catalogo'?'exclusao_catalogo':x.reserva?'reserva_privada':
  x.montada?(x.tipo==='recorte_integral'?'recorte_visual_privado':'estrutura_privada'):'referencia_sem_montagem';
function ficha(x){
  const privada=x.nominalEstado==='consultavel'&&!x.reserva&&Boolean(x.montada);
  return Object.freeze({id:x.id,edicao:x.edicao,anoAplicacao:x.anoAplicacao,dia:x.dia,caderno:x.caderno,
    cor:x.cor,aplicacao:x.aplicacao,posicao:x.posicao,idioma:x.idioma,paginaPdf:x.paginaPdf,
    disciplina:x.disciplina,assunto:x.assunto,habilidadeCatalogo:x.habilidadeCatalogo,
    assuntoSugerido:privada?x.assuntoSugerido:null,classificacao:'sugerida',estado:estado(x),
    tipoConteudo:privada?x.tipo:null,qaIndependenteDeclarada:privada&&x.qa===1,
    consultaReal:false,respostaDisponivel:false,...reais});
}
const ctxSQL=`
SELECT c.id AS id,c.pagina_pdf AS pagina,c.credito AS credito,
 CASE WHEN f.papel='prova' AND f.id=q.prova_fonte AND f.caderno_id=n.caderno_id THEN 1 ELSE 0 END AS coerente
FROM contexto_questao cq JOIN contexto c ON c.id=cq.contexto_id
JOIN fonte f ON f.id=c.fonte_id JOIN questao q ON q.nominal_id=cq.nominal_id
JOIN nominal n ON n.id=q.nominal_id WHERE cq.nominal_id=? ORDER BY c.id`;
const imagemSQL=`SELECT asset_id AS id,tipo AS tipo,pagina_pdf AS pagina,alt AS alt
FROM imagem WHERE nominal_id=? ORDER BY asset_id`;
function representacao(x){
  const b=snapshot(x,['tipo','titulo','series']),r=snapshot(x,['tipo','titulo','linhas']);
  if(b&&b.tipo==='grafico_barras_fixture'&&texto(b.titulo,240)){
    const a=lista(b.series,1,12);exigir(a);
    const series=a.map(y=>{const z=snapshot(y,['rotulo','valor']);
      exigir(z&&texto(z.rotulo,100)&&num(z.valor,-1000000,1000000));return Object.freeze(z);});
    exigir(new Set(series.map(z=>z.rotulo)).size===series.length);
    return Object.freeze({tipo:b.tipo,titulo:b.titulo,series:Object.freeze(series)});
  }
  exigir(r&&r.tipo==='recorte_visual_fixture'&&texto(r.titulo,240));
  const linhas=lista(r.linhas,1,24);exigir(linhas&&linhas.every(s=>texto(s,240)));
  // Apenas representação gráfica INVENTADA da fixture. Nenhum OCR,
  // alternativa estruturada, marcação, imagem original ou BLOB.
  return Object.freeze({tipo:r.tipo,titulo:r.titulo,linhas:Object.freeze(linhas)});
}
function ativosFixture(arg){
  const v=snapshot(arg,['contextos','midias']);exigir(v);
  const cs=lista(v.contextos,0,100),ms=lista(v.midias,0,1000);exigir(cs&&ms);
  const contextos=new Map(),midias=new Map();
  for(const y of cs){
    const x=snapshot(y,['id','texto']);exigir(x&&fixtureId(x.id)&&texto(x.texto,8000)&&!contextos.has(x.id));
    contextos.set(x.id,x.texto);
  }
  for(const y of ms){
    const x=snapshot(y,['nominalId','id','representacao']);exigir(x&&fixtureId(x.nominalId)&&fixtureId(x.id));
    const chave=JSON.stringify([x.nominalId,x.id]);exigir(!midias.has(chave));
    midias.set(chave,representacao(x.representacao));
  }
  return {contextos,midias};
}
const filtroKeys=['edicao','dia','caderno','idioma','disciplina','assunto','habilidadeCatalogo','assuntoSugerido','estado'];
const estados=new Set(['exclusao_catalogo','reserva_privada','recorte_visual_privado','estrutura_privada','referencia_sem_montagem']);
function consulta(arg){
  const v=snapshot(arg,['filtros','cursor','limite'],{parcial:true});exigir(v);
  const cursor=Object.hasOwn(v,'cursor')?v.cursor:0,limite=Object.hasOwn(v,'limite')?v.limite:20;
  exigir(num(cursor,0,10000)&&num(limite,1,100));
  const f=snapshot(Object.hasOwn(v,'filtros')?v.filtros:{},filtroKeys,{parcial:true});exigir(f);
  for(const [k,a] of Object.entries(f)){
    const l=lista(a,1,30);exigir(l&&new Set(l).size===l.length);
    for(const x of l)exigir(k==='edicao'?num(x,2017,2026):k==='dia'?num(x,1,2):k==='caderno'?[1,7].includes(x):
      k==='idioma'?idiomas.has(x):k==='estado'?estados.has(x):texto(x,240));
    f[k]=l;
  }
  return {f,cursor,limite};
}
function grant(fn,id){
  try{
    const x=snapshot(fn(id),['nominalId','direitosFixture','revisaoFixture','acessibilidadeFixture',
      'visualFixture','apoioFixture','contextos','midias']);
    if(!x||x.nominalId!==id||
      !['direitosFixture','revisaoFixture','acessibilidadeFixture','visualFixture','apoioFixture'].every(k=>typeof x[k]==='boolean'))return null;
    const c=lista(x.contextos,0,32),m=lista(x.midias,0,64);
    if(!c||!m||!c.every(fixtureId)||!m.every(fixtureId)||new Set(c).size!==c.length||new Set(m).size!==m.length)return null;
    return {...x,contextos:c,midias:m};
  }catch{return null;}
}
function alternativas(raw){
  if(typeof raw!=='string'||raw.length>30000)return null;
  let arr;
  try{arr=lista(JSON.parse(raw),5,5);}catch{return null;}
  if(!arr)return null;
  const r=[];
  for(let i=0;i<5;i++){
    const x=snapshot(arr[i],['id','texto']);
    if(!x||x.id!=='ABCDE'[i]||!texto(x.texto,3000))return null;
    r.push(Object.freeze(x));
  }
  // Mesma regra de unicidade do material objetivo em servidor/api.mjs.
  if(new Set(r.map(o=>o.texto.normalize('NFC'))).size!==r.length)return null;
  return Object.freeze(r);
}
// 'preparar' é executor privado de fixture em memória, não um endpoint,
// SQL ou caminho entregue por um usuário. O banco real não tem a marca
// específica e não pode conter IDs fixture em todos os registros.
export function criarConsultaEnemV9Fixture({modo,preparar,autorizacaoAtual,ativos}={}){
  exigir(modo===MODO&&typeof preparar==='function'&&typeof autorizacaoAtual==='function');
  const marca=snapshot(preparar('SELECT valor FROM metadado WHERE chave=?').get('modo_consulta_fixture'),['valor'],{row:true});
  exigir(marca?.valor===MODO);
  const idsSQL=`SELECT
  (SELECT count(*) FROM caderno WHERE id NOT LIKE 'fixture-%')+
  (SELECT count(*) FROM nominal WHERE id NOT LIKE 'fixture-%')+
  (SELECT count(*) FROM fonte WHERE id NOT LIKE 'fixture-%')+
  (SELECT count(*) FROM contexto WHERE id NOT LIKE 'fixture-%')+
  (SELECT count(*) FROM imagem WHERE asset_id NOT LIKE 'fixture-%') AS naoFixture`;
  const ids=snapshot(preparar(idsSQL).get(),['naoFixture'],{row:true});exigir(ids?.naoFixture===0);
  const artefatos=ativosFixture(ativos);
  const metas=lista(preparar(metaSQL).all(),1,2000);exigir(metas);
  const registros=new Map();
  for(const bruto of metas){const x=validarMeta(bruto);exigir(!registros.has(x.id));registros.set(x.id,x);}
  const fichas=Object.freeze([...registros.values()].map(ficha));
  function componentes(x){
    const cs=lista(preparar(ctxSQL).all(x.id),0,32),ms=lista(preparar(imagemSQL).all(x.id),0,64);
    if(!cs||!ms)return null;
    const contextos=[],midias=[];
    for(const y of cs){
      const c=snapshot(y,['id','pagina','credito','coerente'],{row:true});
      if(!c||!fixtureId(c.id)||c.coerente!==1||!num(c.pagina,1,300)||!texto(c.credito,1000)||
        !artefatos.contextos.has(c.id)||contextos.some(a=>a.id===c.id))return null;
      contextos.push(c);
    }
    for(const y of ms){
      const a=snapshot(y,['id','tipo','pagina','alt'],{row:true});
      if(!a||!fixtureId(a.id)||!['figura','recorte_integral'].includes(a.tipo)||!num(a.pagina,1,300))return null;
      if(x.tipo==='recorte_integral'?a.tipo!=='recorte_integral':a.tipo!=='figura')continue;
      const rep=artefatos.midias.get(JSON.stringify([x.id,a.id]));
      if(!rep||rep.tipo!==(a.tipo==='figura'?'grafico_barras_fixture':'recorte_visual_fixture')||
        (a.tipo==='figura'?!texto(a.alt,1000):!(a.alt===null||texto(a.alt,1000)))||midias.some(v=>v.id===a.id))return null;
      midias.push({...a,rep});
    }
    if(x.tipo==='texto_completo'&&midias.length||x.tipo!=='texto_completo'&&midias.length===0)return null;
    return {contextos,midias};
  }
  function estrutura(id){
    const v=snapshot(preparar('SELECT enunciado,alternativas_json AS alternativas FROM questao WHERE nominal_id=?').get(id),
      ['enunciado','alternativas'],{row:true});
    if(!v||!texto(v.enunciado,12000))return null;
    const opcoes=alternativas(v.alternativas);
    return opcoes===null?null:{enunciado:v.enunciado,alternativas:opcoes};
  }
  function permitir(id,apoio=false){
    if(!fixtureId(id))return null;
    const inicial=registros.get(id);
    if(!inicial)return null;
    const g=grant(autorizacaoAtual,id);
    if(!g||!g.direitosFixture||!g.revisaoFixture||apoio&&!g.apoioFixture)return null;
    // Confirmar novamente metadados/gates da mesma ocorrência, antes de
    // ler texto. Não reaproveitar uma autorização de outra variante.
    const x=validarMeta(preparar(metaPorIdSQL).get(id));
    if(!['id','edicao','anoAplicacao','dia','caderno','posicao','idioma','paginaPdf','tipo']
      .every(k=>x[k]===inicial[k])||x.nominalEstado!=='consultavel'||x.reserva||!x.montada||
      !x.fontesCoerentes||x.qa!==1||
      (x.tipo==='recorte_integral'?!g.visualFixture:!g.acessibilidadeFixture))return null;
    const c=componentes(x);
    if(!c||!iguaisIds(g.contextos,c.contextos.map(v=>v.id))||!iguaisIds(g.midias,c.midias.map(v=>v.id)))return null;
    // Não liberar apoio ou contexto por uma estrutura textual inválida.
    // O recorte deliberadamente não tem alternativas acessíveis e segue
    // pelo modo visual separado, sem ler campos OCR inexistentes.
    const e=x.tipo==='recorte_integral'?null:estrutura(id);
    if(x.tipo!=='recorte_integral'&&e===null)return null;
    return {x,g,...c,estrutura:e};
  }
  const escopo='consulta_sintetica_sem_liberacao';
  function buscar(arg={}){
    const {f,cursor,limite}=consulta(arg);
    const r=fichas.filter(x=>Object.entries(f).every(([k,vs])=>vs.includes(x[k])));
    return Object.freeze({modo:MODO,total:r.length,cursor,proximo:cursor+limite<r.length?cursor+limite:null,
      itens:Object.freeze(r.slice(cursor,cursor+limite)),...reais});
  }
  function lerQuestao(id){
    try{
      const p=permitir(id);if(!p)return indisponivel();
      const visual=p.x.tipo==='recorte_integral';
      const enunciado=p.estrutura?.enunciado??null,opcoes=p.estrutura?.alternativas??null;
      // Recorte é visual somente: não declarar 5 alternativas acessíveis,
      // não extrair OCR, não criar botão de responder nem uma letra.
      return ok({escopo,identidade:ficha(p.x),modoConteudo:visual?'recorte_visual_fixture':'estrutura_fixture',
        enunciado,alternativas:opcoes,contextos:Object.freeze(p.contextos.map(c=>Object.freeze({id:c.id}))),
        midias:Object.freeze(p.midias.map(a=>Object.freeze({id:a.id,tipo:a.tipo,alt:a.alt}))),
        alternativasEstruturadas:!visual,respostaDisponivel:false,...reais});
    }catch{return indisponivel();}
  }
  function lerContexto(id,contextoId){
    try{
      const p=permitir(id);if(!p||!fixtureId(contextoId))return indisponivel();
      const c=p.contextos.find(x=>x.id===contextoId);if(!c)return indisponivel();
      return ok({escopo,id:c.id,texto:artefatos.contextos.get(c.id),credito:c.credito,...reais});
    }catch{return indisponivel();}
  }
  function lerImagem(id,assetId){
    try{
      const p=permitir(id);if(!p||!fixtureId(assetId))return indisponivel();
      const a=p.midias.find(x=>x.id===assetId);if(!a)return indisponivel();
      return ok({escopo,id:a.id,tipo:a.tipo,alt:a.alt,representacao:a.rep,...reais});
    }catch{return indisponivel();}
  }
  function lerApoio(id,etapa){
    try{
      if(!['como_comecar','dica_1','dica_2','resolucao'].includes(etapa))return indisponivel();
      const p=permitir(id,true);if(!p)return indisponivel();
      if(etapa==='resolucao'){
        const v=snapshot(preparar('SELECT resolucao,erro_comum AS erroComum FROM questao WHERE nominal_id=?').get(id),
          ['resolucao','erroComum'],{row:true});
        if(!v||!texto(v.resolucao,12000)||!texto(v.erroComum,2000))return indisponivel();
        return ok({escopo,etapa,texto:v.resolucao,erroComum:v.erroComum,...reais});
      }
      if(etapa==='como_comecar'){
        const v=snapshot(preparar('SELECT como_comecar AS texto FROM questao WHERE nominal_id=?').get(id),['texto'],{row:true});
        if(!v||!texto(v.texto,2000))return indisponivel();
        return ok({escopo,etapa,texto:v.texto,...reais});
      }
      const v=snapshot(preparar('SELECT dicas_json AS dicas FROM questao WHERE nominal_id=?').get(id),['dicas'],{row:true});
      if(!v||typeof v.dicas!=='string'||v.dicas.length>8000)return indisponivel();
      const d=lista(JSON.parse(v.dicas),2,2);
      if(!d||!d.every(s=>texto(s,2000)))return indisponivel();
      return ok({escopo,etapa,texto:d[etapa==='dica_1'?0:1],...reais});
    }catch{return indisponivel();}
  }
  return Object.freeze({modo:MODO,buscar,lerQuestao,lerContexto,lerImagem,lerApoio});
}
