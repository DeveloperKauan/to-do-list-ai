// Worker de teste isolado. A entrada normal é fechada. A classe DO só é
// invocada por namespace local do driver, com cenário fixo sem dados de usuário.
import {abrirTentativasDOFixture,MODO_DO_FIXTURE} from '../../servidor/tentativas-do-fixture.mjs';
const A1=Object.freeze({dispositivo:'fixture-a1',dono:'fixture-aluno-a',geracao:1});
const A2=Object.freeze({dispositivo:'fixture-a2',dono:'fixture-aluno-a',geracao:1});
const B1=Object.freeze({dispositivo:'fixture-b1',dono:'fixture-aluno-b',geracao:1});
const plano=Object.freeze({prova:'Fixture autoral',edicao:2025,trilha:Object.freeze({disciplina:'Fixture',assunto:'Fixture',habilidade:'Fixture'}),segundos:600});
const ordem=Object.freeze([{id:'fixture-q1',versao:'v1',ocorrencia:'fixture-oc1',segundos:100},
  {id:'fixture-q2',versao:'v1',ocorrencia:'fixture-oc2',segundos:120}].map(Object.freeze));
const agora=1000000;
const origem='https://prepara-runtime-fixture.invalid';
const resumir=r=>({situacao:r.situacao,recibo:r.recibo??null,treinoId:r.treino?.treinoId??null,
  cursor:r.treino?.cursor??null,estado:r.treino?.estado??null,resumo:r.treino?.resumo??null});
const leitura=r=>r?{treinoId:r.treino.treinoId,cursor:r.treino.cursor,estado:r.treino.estado,
  reciboAtual:r.treino.atual?.recibo??null,resumo:r.treino.resumo,
  ultimo:r.ultimoTerminal?{posicao:r.ultimoTerminal.posicao,recibo:r.ultimoTerminal.recibo,tipo:r.ultimoTerminal.tipo}:null}:null;
function avaliacao(t,ms,bom){
  return {digest:'f'.repeat(64),correcao:{estado:'pendente',acertou:null,explicacao:null},
    evento:{tentativaId:bom?t.recibo:'fixture-errado',id:t.item,versao:t.versao,ocorrencia:t.ocorrencia,
      acertou:null,correcao:'pendente'},agora:ms};
}
export class PreparaTentativasFixtureDO {
  constructor(ctx){this.ctx=ctx;this.lab=null;}
  iniciar(){
    if(!this.lab)this.lab=abrirTentativasDOFixture({modo:MODO_DO_FIXTURE,storage:this.ctx.storage});
    return this.lab;
  }
  idA(){
    // Somente dentro do teste sintético de isolamento (B conhece alvo de A).
    return this.ctx.storage.sql.exec("SELECT treino FROM treino_sessoes WHERE dono='fixture-aluno-a' ORDER BY criada LIMIT 1").toArray()[0]?.treino;
  }
  async fetch(req){
    const u=new URL(req.url);
    if(req.method!=='POST'||u.origin!==origem||u.search||u.hash)return new Response(null,{status:404});
    // Miniflare pode representar um POST vazio como stream vazio. Não
    // interpretar identidades/comandos de body nem aceitar um byte.
    const tamanho=req.headers.get('content-length');
    if(tamanho!==null&&tamanho!=='0')return new Response(null,{status:404});
    if(req.body){
      const leitor=req.body.getReader();
      try{
        while(true){
          const parte=await leitor.read();
          if(parte.done)break;
          if(parte.value?.byteLength){await leitor.cancel();return new Response(null,{status:404});}
        }
      }finally{leitor.releaseLock();}
    }
    const acao=u.pathname;
    if(acao==='/__qa/changes-canary'){
      // Objeto descartável separado: prova da métrica antes de montar o
      // núcleo, sem ler/escrever dados do ledger de treino.
      const sql=this.ctx.storage.sql,rows=(q,...p)=>sql.exec(q,...p).toArray();
      let metrics;
      this.ctx.storage.transactionSync(()=>{
        rows('CREATE TABLE fixture_canary(id TEXT PRIMARY KEY,valor INTEGER NOT NULL CHECK(valor>=0)) STRICT');
        rows('CREATE INDEX fixture_canary_valor ON fixture_canary(valor)');
        const c=sql.exec('INSERT INTO fixture_canary VALUES (?,?)','x',1);c.toArray();
        metrics={rowsWritten:c.rowsWritten,changes:rows('SELECT changes() AS n')[0].n};
        const z=sql.exec('UPDATE fixture_canary SET valor=valor+1 WHERE id=?','ausente');z.toArray();
        metrics.zeroChanges=rows('SELECT changes() AS n')[0].n;
      });
      let rollback=false;
      try{this.ctx.storage.transactionSync(()=>{rows('INSERT INTO fixture_canary VALUES (?,?)','rollback',1);throw Error('fixture');});}
      catch{rollback=rows('SELECT id FROM fixture_canary WHERE id=?','rollback').length===0;}
      await this.ctx.storage.sync();
      return Response.json({...metrics,rollback});
    }
    if(acao==='/__qa/schema-divergente'){
      // Objeto separado, vazio; hipótese adversarial de schema não-fixture.
      this.ctx.storage.sql.exec('CREATE TABLE outra_fixture(x INTEGER)').toArray();
      let recusado=false;
      try{this.iniciar();}catch{recusado=true;}
      const nomes=this.ctx.storage.sql.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*'").toArray().map(x=>x.name);
      return Response.json({recusado,nomes});
    }
    const permitidas=new Set(['/__qa/a1-iniciar','/__qa/a2-retomar','/__qa/a1-abrir','/__qa/a2-abrir',
      '/__qa/b1-probe-a','/__qa/a1-falha','/__qa/a2-pular','/__qa/a2-motivo','/__qa/a1-motivo',
      '/__qa/revogar-a1','/__qa/a1-revogado','/__qa/a2-abrir-2','/__qa/a2-responder-2',
      '/__qa/a2-final','/__qa/b1-iniciar','/__qa/b1-retomar']);
    if(!permitidas.has(acao))return new Response(null,{status:404});
    const lab=this.iniciar(),a1=lab.comDispositivo(A1),a2=lab.comDispositivo(A2),b1=lab.comDispositivo(B1);
    // Nenhum corpo, identidade, ID de treino ou operação provém do HTTP.
    let resultado;
    const aId=()=>this.idA();
    const q1=()=>a2.consultarTreino(aId()).atual.recibo;
    switch(acao){
      case '/__qa/a1-iniciar':
        resultado=resumir(a1.iniciarTreino('fixture-inicio','fixture-lote',plano,ordem,agora));break;
      case '/__qa/a2-retomar':
        resultado=leitura(a2.consultarRetomadaTreino());break;
      case '/__qa/a1-abrir':
      case '/__qa/a2-abrir':
        resultado=resumir((acao.endsWith('a1-abrir')?a1:a2).abrirAtividadeTreino(aId(),0,'fixture-abertura-1',agora+1));break;
      case '/__qa/b1-probe-a':
        resultado={leituraNula:b1.consultarTreino(aId())===null,
          abertura:b1.abrirAtividadeTreino(aId(),0,'fixture-alheia',agora+1).situacao};break;
      case '/__qa/a1-falha': {
        let rollback=false;
        try{a1.terminarAtividadeTreino(aId(),0,q1(),'fixture-falha','resposta',agora+2,t=>avaliacao(t,agora+2,false));}
        catch{rollback=true;}
        resultado={rollback,vista:leitura(a2.consultarRetomadaTreino())};break;
      }
      case '/__qa/a2-pular':
        resultado=resumir(a2.terminarAtividadeTreino(aId(),0,q1(),'fixture-pulo-1','pulo',agora+3));break;
      case '/__qa/a2-motivo': {
        const anterior=a2.consultarRetomadaTreino(aId()).ultimoTerminal;
        const v=a2.registrarMotivoPuloTreino(aId(),0,anterior.recibo,'nao-estudei-conteudo',agora+4);
        resultado={situacao:v.situacao,motivo:v.motivo,recibo:v.terminal.recibo};break;
      }
      case '/__qa/a1-motivo': {
        const anterior=a1.consultarRetomadaTreino(aId()).ultimoTerminal;
        const v=a1.consultarMotivoPuloTreino(aId(),0,anterior.recibo);
        resultado={situacao:v.situacao,motivo:v.motivo,recibo:v.terminal.recibo};break;
      }
      case '/__qa/revogar-a1':
        resultado={estado:lab.revogarDispositivo(A1)};break;
      case '/__qa/a1-revogado': {
        let leituraNegada=false,mutacaoNegada=false;
        try{a1.consultarRetomadaTreino(aId());}catch(e){leituraNegada=e.message==='sessao_fixture_indisponivel';}
        try{a1.abrirAtividadeTreino(aId(),1,'fixture-negada',agora+5);}catch(e){mutacaoNegada=e.message==='sessao_fixture_indisponivel';}
        resultado={leituraNegada,mutacaoNegada};break;
      }
      case '/__qa/a2-abrir-2':
        resultado=resumir(a2.abrirAtividadeTreino(aId(),1,'fixture-abertura-2',agora+6));break;
      case '/__qa/a2-responder-2': {
        const p=a2.consultarRetomadaTreino(aId());
        resultado=resumir(a2.terminarAtividadeTreino(aId(),1,p.treino.atual.recibo,'fixture-resposta-2','resposta',agora+7,
          t=>avaliacao(t,agora+7,true)));break;
      }
      case '/__qa/a2-final':
        resultado=leitura(a2.consultarRetomadaTreino(aId()));break;
      case '/__qa/b1-iniciar':
        resultado=resumir(b1.iniciarTreino('fixture-inicio','fixture-lote',plano,ordem,agora));break;
      case '/__qa/b1-retomar':
        resultado=leitura(b1.consultarRetomadaTreino());break;
    }
    await lab.sincronizar();return Response.json(resultado,{headers:{'Cache-Control':'no-store'}});
  }
}
export default {fetch(){return new Response(null,{status:404});}};
