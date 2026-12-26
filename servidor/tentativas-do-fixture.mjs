// Adapter candidato de SQLite Durable Object SOMENTE fixture local.
// Núcleo canônico inalterado; não D1, não HTTP/identidade real.
import {criarOperacoesTentativas} from './tentativas-operacoes.mjs';
export const MODO_DO_FIXTURE='somente-fixture-tentativas-do-v1';
export const MODO_DO_COMPOSICAO_FIXTURE='somente-fixture-tentativas-do-composicao-v1';
const canonico=Object.freeze([{"type":"index","name":"tentativa_por_dono_e_data","tbl_name":"tentativas","sql":"CREATE INDEX tentativa_por_dono_e_data ON tentativas (dono, aberta)"},{"type":"index","name":"treino_ativo_por_dono","tbl_name":"treino_sessoes","sql":"CREATE UNIQUE INDEX treino_ativo_por_dono\n        ON treino_sessoes (dono) WHERE estado = 'ativo'"},{"type":"table","name":"tentativas","tbl_name":"tentativas","sql":"CREATE TABLE tentativas (\n        recibo TEXT PRIMARY KEY, dono TEXT NOT NULL, operacao TEXT NOT NULL,\n        lote TEXT NOT NULL, item TEXT NOT NULL, versao TEXT NOT NULL, ocorrencia TEXT NOT NULL,\n        aberta INTEGER NOT NULL, digest TEXT, resultado TEXT, evento TEXT, respondida INTEGER,\n        UNIQUE (dono, operacao)\n      ) STRICT"},{"type":"table","name":"treino_etapas","tbl_name":"treino_etapas","sql":"CREATE TABLE treino_etapas (\n        treino TEXT NOT NULL, posicao INTEGER NOT NULL, recibo TEXT NOT NULL UNIQUE,\n        operacao_abertura TEXT NOT NULL, terminal TEXT, operacao_terminal TEXT,\n        terminou INTEGER,\n        motivo_pulo TEXT CHECK (motivo_pulo IS NULL OR (motivo_pulo = 'nao-estudei-conteudo' AND terminal IS NOT NULL AND terminal = 'pulo' AND terminou IS NOT NULL AND operacao_terminal IS NOT NULL)),\n        PRIMARY KEY (treino, posicao), UNIQUE (treino, operacao_terminal),\n        CHECK (posicao >= 0),\n        CHECK ((terminal IS NULL AND operacao_terminal IS NULL AND terminou IS NULL)\n            OR (terminal IN ('resposta','pulo') AND operacao_terminal IS NOT NULL\n                AND terminou IS NOT NULL))\n      ) STRICT"},{"type":"table","name":"treino_sessoes","tbl_name":"treino_sessoes","sql":"CREATE TABLE treino_sessoes (\n        treino TEXT PRIMARY KEY, dono TEXT NOT NULL, operacao TEXT NOT NULL,\n        lote TEXT NOT NULL, plano TEXT NOT NULL, ordem TEXT NOT NULL,\n        cursor INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL,\n        estado TEXT NOT NULL DEFAULT 'ativo', criada INTEGER NOT NULL,\n        UNIQUE (dono, operacao),\n        CHECK (total > 0 AND cursor >= 0 AND cursor <= total),\n        CHECK ((estado = 'ativo' AND cursor < total) OR\n               (estado = 'concluido' AND cursor = total))\n      ) STRICT"}]);
const fixture=Object.freeze([
  {type:'table',name:'prepara_do_fixture_marca',tbl_name:'prepara_do_fixture_marca',
    sql:"CREATE TABLE prepara_do_fixture_marca (modo TEXT PRIMARY KEY CHECK(modo='somente-fixture-tentativas-do-v1')) STRICT"},
  {type:'table',name:'prepara_do_fixture_dispositivos',tbl_name:'prepara_do_fixture_dispositivos',
    sql:"CREATE TABLE prepara_do_fixture_dispositivos (dispositivo TEXT PRIMARY KEY, dono TEXT NOT NULL, geracao INTEGER NOT NULL CHECK(geracao>=1), vigente INTEGER NOT NULL CHECK(vigente IN (0,1)), CHECK((dispositivo IN ('fixture-a1','fixture-a2') AND dono='fixture-aluno-a') OR (dispositivo='fixture-b1' AND dono='fixture-aluno-b'))) STRICT"}
]);
const esperadoOriginal=Object.freeze([...canonico,...fixture]);
// Modo de composição exclusivamente local. Um novo schema fechado,
// sem migração do original, sem filtrar tabelas internas do Workerd.
const esperadoComposicao=Object.freeze([...canonico,
  {type:'table',name:'prepara_do_fixture_marca',tbl_name:'prepara_do_fixture_marca',
    sql:"CREATE TABLE prepara_do_fixture_marca (modo TEXT PRIMARY KEY CHECK(modo='somente-fixture-tentativas-do-composicao-v1')) STRICT"},
  fixture[1],
  {type:'table',name:'prepara_do_fixture_concessoes',tbl_name:'prepara_do_fixture_concessoes',
    sql:`CREATE TABLE prepara_do_fixture_concessoes (
        hash TEXT PRIMARY KEY CHECK(length(hash)=64 AND hash NOT GLOB '*[^0-9a-f]*'),
        titular_ref TEXT NOT NULL CHECK(length(titular_ref)=67 AND substr(titular_ref,1,3)='qa-' AND substr(titular_ref,4) NOT GLOB '*[^0-9a-f]*'),
        dispositivo TEXT NOT NULL UNIQUE REFERENCES prepara_do_fixture_dispositivos(dispositivo),
        expira INTEGER NOT NULL CHECK(expira>=1),
        revogada INTEGER NOT NULL CHECK(revogada IN (0,1))
      ) STRICT`}
]);
const dispositivos=Object.freeze({'fixture-a1':'fixture-aluno-a','fixture-a2':'fixture-aluno-a','fixture-b1':'fixture-aluno-b'});
const exigir=(v)=>{if(!v)throw Error('SQLite DO fixture incompatível');};
const uuid=()=>crypto.randomUUID();
const num=x=>Number.isSafeInteger(x)&&x>=0;
function snapshot(x,ks){
  if(!x||Object.getPrototypeOf(x)!==Object.prototype)return null;
  const d=Object.getOwnPropertyDescriptors(x);
  if(Reflect.ownKeys(d).length!==ks.length||!ks.every(k=>Object.hasOwn(d,k)&&Object.hasOwn(d[k],'value')))return null;
  return Object.fromEntries(ks.map(k=>[k,d[k].value]));
}
function provaFixture(p){
  const x=snapshot(p,['dispositivo','dono','geracao']);
  exigir(x&&typeof x.dispositivo==='string'&&Object.hasOwn(dispositivos,x.dispositivo)&&x.dono===dispositivos[x.dispositivo]&&x.geracao===1);
  return Object.freeze(x);
}
export function abrirTentativasDOFixture({modo,storage}={}){
  exigir((modo===MODO_DO_FIXTURE||modo===MODO_DO_COMPOSICAO_FIXTURE)&&typeof storage?.sql?.exec==='function'&&
    typeof storage.transactionSync==='function'&&typeof storage.sync==='function');
  const esperado=modo===MODO_DO_COMPOSICAO_FIXTURE?esperadoComposicao:esperadoOriginal;
  const sql=storage.sql;
  const rows=(q,...a)=>{
    // Drenar o cursor totalmente dentro do mesmo callback síncrono.
    const v=sql.exec(q,...a).toArray();exigir(Array.isArray(v));return v;
  };
  const direto=()=>{
    const v=rows('SELECT changes() AS n');
    exigir(v.length===1&&num(v[0].n));return v[0].n;
  };
  const transacao=acao=>storage.transactionSync(()=>{
    const r=acao();
    // O núcleo não usa awaits. Se um colaborador quebrar o contrato,
    // abortar a transação em vez de devolver promessa fora do snapshot.
    exigir(!r||typeof r.then!=='function');return r;
  });
  const catalogo=()=>rows("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' AND type IN ('table','index','view','trigger')");
  function verificar(){
    const meta=catalogo();
    exigir(meta.length===esperado.length);
    for(const e of esperado){
      const a=meta.filter(x=>x.name===e.name);
      exigir(a.length===1&&a[0].type===e.type&&a[0].tbl_name===e.tbl_name&&a[0].sql===e.sql);
    }
    const marca=rows('SELECT modo FROM prepara_do_fixture_marca');
    exigir(marca.length===1&&marca[0].modo===modo);
    const c=rows("PRAGMA table_info('treino_etapas')").find(x=>x.name==='motivo_pulo');
    exigir(c&&c.type==='TEXT'&&c.notnull===0&&c.dflt_value===null&&c.pk===0);
    const d=rows('SELECT dispositivo,dono,geracao,vigente FROM prepara_do_fixture_dispositivos');
    exigir(d.length===3&&d.every(x=>Object.hasOwn(dispositivos,x.dispositivo)&&
      x.dono===dispositivos[x.dispositivo]&&x.geracao===1&&(x.vigente===0||x.vigente===1)));
    // Não aceitar métrica rowsWritten (inclui índices). Teste sem alteração
    // de linha confirma a função SQL de contagem direta em cada abertura.
    rows('UPDATE prepara_do_fixture_marca SET modo=modo WHERE 0');
    exigir(direto()===0);
  }
  transacao(()=>{
    if(catalogo().length===0){
      for(const d of esperado.filter(x=>x.type==='table'))rows(d.sql);
      for(const d of esperado.filter(x=>x.type==='index'))rows(d.sql);
      rows('INSERT INTO prepara_do_fixture_marca VALUES (?)',modo);exigir(direto()===1);
      for(const [id,dono] of Object.entries(dispositivos)){
        rows('INSERT INTO prepara_do_fixture_dispositivos VALUES (?,?,1,1)',id,dono);exigir(direto()===1);
      }
    }
    // Se não era vazio, não alterar, completar ou migrar. A verificação
    // exata recusa qualquer objeto/schema fora da fixture conhecida.
    verificar();
  });
  function vigente(p){
    const r=rows('SELECT dono,geracao,vigente FROM prepara_do_fixture_dispositivos WHERE dispositivo=?',p.dispositivo);
    return r.length===1&&r[0].dono===p.dono&&r[0].geracao===p.geracao&&r[0].vigente===1;
  }
  function comDispositivo(prova){
    const p=provaFixture(prova);
    const protegido=acao=>transacao(()=>{
      // Autoridade sintética conferida na MESMA transação/SQLite que a
      // leitura ou mutação. Não confiar na checagem de um request anterior.
      if(!vigente(p))throw Error('sessao_fixture_indisponivel');
      return acao();
    });
    const preparar=q=>Object.freeze({
      get:(...args)=>rows(q,...args)[0],
      all:(...args)=>rows(q,...args),
      run:(...args)=>{rows(q,...args);return {changes:direto()};}
    });
    const core=criarOperacoesTentativas({preparar,atomico:protegido,leitura:protegido,
      novoId:uuid,treino:true,motivoPuloDisponivel:true,fechar:()=>{}});
    // Nunca exportar core genérico, dono arbitrário, SQL ou métodos
    // avulsos/limpeza que não atravessam este fence da fixture.
    return Object.freeze({
      iniciarTreino:(...args)=>core.iniciarTreino(p.dono,...args),
      consultarTreino:(...args)=>core.consultarTreino(p.dono,...args),
      consultarRetomadaTreino:(...args)=>core.consultarRetomadaTreino(p.dono,...args),
      consultarTerminalTreino:(...args)=>core.consultarTerminalTreino(p.dono,...args),
      abrirAtividadeTreino:(...args)=>core.abrirAtividadeTreino(p.dono,...args),
      terminarAtividadeTreino:(...args)=>core.terminarAtividadeTreino(p.dono,...args),
      registrarMotivoPuloTreino:(...args)=>core.registrarMotivoPuloTreino(p.dono,...args),
      consultarMotivoPuloTreino:(...args)=>core.consultarMotivoPuloTreino(p.dono,...args)
    });
  }
  function revogarDispositivo(prova){
    const p=provaFixture(prova);
    return transacao(()=>{
      rows('UPDATE prepara_do_fixture_dispositivos SET vigente=0 WHERE dispositivo=? AND dono=? AND geracao=? AND vigente=1',
        p.dispositivo,p.dono,p.geracao);
      const n=direto();exigir(n===0||n===1);
      return n===1?'revogada_fixture':'ja_revogada_fixture';
    });
  }
  return Object.freeze({comDispositivo,revogarDispositivo,
    // Só confirmação do buffer local em Workerd; não prova disco remoto,
    // PITR, backup, multi-região ou autorização hosted.
    sincronizar:()=>storage.sync()});
}
