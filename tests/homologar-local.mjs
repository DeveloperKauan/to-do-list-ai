// Execução descartável de homologação, NÃO um servidor para aplicações ou usuários.
// Uso: node tests/homologar-local.mjs --somente-fixture
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createConnection} from 'node:net';
import {request as httpRequest} from 'node:http';
import {iniciarHomologacao} from '../servidor/homologacao.mjs';
import {dados,fonte} from './fonte-ficticia.mjs';

const AJUDA = 'Uso: node tests/homologar-local.mjs --somente-fixture (bancada efêmera; não é produção).';
const SENTINELA = 'EXPLICACAO_SINTETICA_EXCLUSIVA_Q1';
const OUTRA = 'EXPLICACAO_SINTETICA_EXCLUSIVA_Q2';
const valida = (ok, rotulo) => { if (!ok) throw new Error(rotulo); };
const ref = ({id,versao,ocorrencia}) => ({id,versao,ocorrencia});
const igual = (a,b) => JSON.stringify(a) === JSON.stringify(b);

function registrosFicticios() {
  // Todos os conteúdos, chaves e perfis são exclusivamente da fixture de testes,
  // com nomes/URLs sintéticos. Nada é buscado de uma fonte externa.
  const base={
    ...structuredClone(dados[0]), prova:'FIXTURE', edicao:9998, anoAplicacao:9998,
    origem:'SINTETICA', caderno:'Demo', versao:'v1', tipo:'objetiva',
    url:'https://example.invalid/fixture.pdf', fonteCorrecao:'https://example.invalid/fixture-key.pdf',
    classificacao:'revisada', resolucao:'revisada', revisor:'fixture', segundos:20,
    trilhas:[{disciplina:'Matemática',assunto:'EXEMPLO-FICTICIO',habilidade:'EXEMPLO-FICTICIO'}],
  };
  const primeira={...base,id:'fixture-cli-q1',ocorrencia:'fixture-cli-demo-1',numero:'1',
    gabarito:'B',solucao:SENTINELA};
  const outra={...base,id:'fixture-cli-q2',ocorrencia:'fixture-cli-demo-2',numero:'2',
    gabarito:'E',solucao:OUTRA};
  const {gabarito,fonteCorrecao,solucao,...semChave}=base;
  const pendente={...semChave,id:'fixture-cli-q3',ocorrencia:'fixture-cli-demo-3',numero:'3',
    correcao:'pendente',resolucao:'pendente'};
  return {primeira,outra,pendente,registros:[primeira,outra,pendente]};
}

// Não aceita endereço, porta, fonte de dados, token, banco ou config do chamador.
// A saída contém apenas rótulos de verificações; os recibos e tokens ficam no processo.
export async function executarModoLocal(argv) {
  if (argv.length===1 && argv[0]==='--help') return {codigo:0,mensagem:AJUDA,checks:[]};
  if (argv.length!==1 || argv[0]!=='--somente-fixture')
    return {codigo:2,mensagem:'Argumentos recusados. '+AJUDA,checks:[]};
  const {primeira,outra,pendente,registros}=registrosFicticios();
  const checks=[];
  const teste=(nome,condicao)=>{valida(condicao,nome);checks.push(nome)};
  const app=await iniciarHomologacao({registros,fonte,versaoLote:'fixture-cli-local'});
  let url;
  try {
    url=new URL(app.url);
    teste('loopback IPv4 e porta efêmera',url.protocol==='http:'&&url.hostname==='127.0.0.1'&&
      /^\d+$/.test(url.port)&&Number(url.port)>0&&url.pathname==='/'&&!url.username&&!url.password&&
      !url.search&&!url.hash);
    const a=app.emitirCredencialLocal(),b=app.emitirCredencialLocal();
    teste('duas credenciais efêmeras distintas',typeof a==='string'&&typeof b==='string'&&a!==b);
    const request=(route,body,cred=a,origin)=>new Promise((resolve,reject)=>{
      const texto=body===undefined?null:JSON.stringify(body);
      const headers=texto===null?{}:{'Content-Type':'application/json',
        'Content-Length':Buffer.byteLength(texto),...(cred===null?{}:{Authorization:'Bearer '+cred}),
        ...(origin===undefined?{}:{Origin:origin})};
      // URL fixa, agente descartável direto (sem globalAgent/proxy ambiente), não seguir redirect.
      const req=httpRequest({protocol:'http:',hostname:'127.0.0.1',port:Number(url.port),
        path:'/v1/'+route,agent:false,method:texto===null?'GET':'POST',headers,
        signal:AbortSignal.timeout(4000)},res=>{
        let tamanho=0;const partes=[];
        res.on('data',p=>{
          tamanho+=p.length;
          if(tamanho>65536){res.destroy();reject(new Error('Resposta local grande demais'));}
          else partes.push(p);
        });
        res.on('error',reject);
        res.on('aborted',()=>reject(new Error('Resposta local incompleta')));
        res.on('end',()=>{
          try{
            valida(res.complete,'resposta local incompleta');
            valida(res.headers['cache-control']==='no-store','cache desabilitado');
            valida(res.headers['access-control-allow-origin']===undefined,'sem CORS');
            resolve({status:res.statusCode,body:JSON.parse(Buffer.concat(partes).toString('utf8'))});
          }catch(e){reject(e);}
        });
      });
      req.on('error',reject);
      req.end(texto ?? undefined);
    });
    const catalogo=await request('catalog');
    const semPayload=x=>{
      const texto=JSON.stringify(x);
      return ![SENTINELA,OUTRA].some(m=>texto.includes(m))&&
        !/"(?:gabarito|fonteCorrecao|solucao|recibo|acertou|explicacao)"\s*:/.test(texto);
    };
    teste('catálogo somente de referências sintéticas',catalogo.status===200&&catalogo.body.total===3&&
      semPayload(catalogo)&&catalogo.body.itens.every(g=>g.ocorrencias.every(o=>o.prova==='FIXTURE')));
    const negar=await request('tentativas',{operacao:randomUUID(),...ref(pendente)});
    teste('metadado pendente não vira treino',negar.status===404);
    const op={operacao:randomUUID(),...ref(primeira)};
    const sem=await request('tentativas',op,null);
    teste('sem credencial não inicia tentativa',sem.status===401);
    const cruzada=await request('tentativas',op,a,'https://example.invalid');
    teste('origem externa recusada',cruzada.status===403);
    const login=await request('local/login',{},null);
    teste('não há rota de emitir identidade',login.status===404);
    const inicio=await request('tentativas',op);
    teste('tentativa própria abre sem correção',inicio.status===200&&inicio.body.estado==='aberta'&&
      inicio.body.correcao===null&&igual(inicio.body.item,ref(primeira)));
    const recibo=inicio.body.recibo,body={recibo,alternativa:'B',chute:false};
    teste('abrir mesma operação recupera mesmo recibo',igual(await request('tentativas',op),inicio));
    const outro=await request('tentativas/consultar',{recibo},b);
    teste('outro titular não consulta recibo',outro.status===404);
    const corrigida=await request('tentativas/responder',body);
    teste('resposta confirma apenas explicação autorizada da fixture',corrigida.status===200&&
      corrigida.body.estado==='respondida'&&corrigida.body.correcao.acertou===true&&
      corrigida.body.correcao.explicacao===SENTINELA&&!JSON.stringify(corrigida).includes(OUTRA));
    teste('reenvio mantém correção imutável',igual(await request('tentativas/responder',body),corrigida));
    teste('nova alternativa não sobrescreve', (await request('tentativas/responder',{...body,alternativa:'E'})).status===409);
    const rodada=await request('local/rodadas',{operacaoId:randomUUID(),prova:'FIXTURE',quantidade:1,segundos:60});
    teste('rodada sintética reservada pelo servidor',rodada.status===200&&rodada.body.situacao==='em_andamento'&&
      rodada.body.itens.length===1&&igual(ref(rodada.body.itens[0]),ref(outra)));
    const rodId=rodada.body.rodadaId;
    const ant=await request('local/rodadas/devolutiva',{rodadaId:rodId});
    teste('avaliação em andamento não revela devolutiva',ant.status===200&&ant.body.situacao==='aguarde_encerramento'&&semPayload(ant));
    const feita=await request('local/rodadas/responder',{rodadaId:rodId,operacaoId:randomUUID(),
      ...ref(rodada.body.itens[0]),resposta:'E',chute:false});
    teste('gravação de avaliação não revela correção',feita.status===200&&feita.body.situacao==='gravada'&&
      !JSON.stringify(feita).includes(OUTRA));
    const fim=await request('local/rodadas/encerrar',{rodadaId:rodId});
    const dev=await request('local/rodadas/devolutiva',{rodadaId:rodId});
    teste('devolutiva somente após encerrar',fim.status===200&&dev.status===200&&
      dev.body.itens[0].acertou===true&&dev.body.itens[0].explicacao===OUTRA);
    const finalCatalogo=await request('catalog');
    teste('volta ao catálogo continua sem dados de resposta',finalCatalogo.status===200&&semPayload(finalCatalogo));
  } finally {
    // Se qualquer teste falhar, não manter um servidor abandonado em execução.
    await app.fechar();
  }
  // Nova conexão TCP (sem reaproveitar socket HTTP anterior e sem enviar dados).
  const fechada=await new Promise(resolve=>{
    const probe=createConnection({host:'127.0.0.1',port:Number(url.port)});
    const terminar=x=>{probe.destroy();resolve(x);};
    probe.once('connect',()=>terminar(false));
    probe.once('error',e=>terminar(e.code==='ECONNREFUSED'));
    probe.setTimeout(1500,()=>terminar(false));
  });
  teste('porta local encerrada após o término',fechada);
  let invalidada=false;try{app.emitirCredencialLocal();}catch{invalidada=true;}
  teste('nenhuma emissão de credencial após encerramento',invalidada);
  return {codigo:0,mensagem:'Homologação exclusivamente sintética concluída.',checks};
}

const entrada=process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url;
if (entrada) {
  try {
    const r=await executarModoLocal(process.argv.slice(2));
    console.log(r.mensagem);
    if (r.checks.length) {
      for (const c of r.checks) console.log('OK: '+c);
      console.log('TOTAL: '+r.checks.length);
    }
    process.exitCode=r.codigo;
  } catch {
    // Nunca imprimir erro cru, pilha, corpo da API, tokens ou dados privados.
    console.error('Homologação sintética falhou; o processo foi encerrado. Rode os testes privados para investigar.');
    process.exitCode=1;
  }
}
