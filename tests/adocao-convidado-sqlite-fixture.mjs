// Bancada exclusivamente efêmera para provar o seam do futuro escritor.
// Não é produtor de login, rota, algoritmo de pontuação ou migração em produção.
// Recebe a conexão primária da fixture; não abre banco, não toca treino/tentativas.
import {proporAdocaoConvidadoFixture as propor,selarPreimagemAdocaoFixture as selar} from '../motor/adocao-convidado-fixture.mjs';

export const schemaAdocaoFixture=`
CREATE TABLE qa_adocao_contas (
  titular TEXT PRIMARY KEY CHECK(titular IN ('fx-A','fx-B')),
  revisao INTEGER NOT NULL CHECK(revisao>=0),
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot))
) STRICT;
CREATE TABLE qa_adocao_contextos (
  contexto TEXT PRIMARY KEY,
  titular TEXT NOT NULL REFERENCES qa_adocao_contas(titular),
  geracao INTEGER NOT NULL CHECK(geracao>0),
  vigente INTEGER NOT NULL CHECK(vigente IN (0,1))
) STRICT;
CREATE TABLE qa_adocao_concessoes (
  id TEXT PRIMARY KEY,
  titular TEXT NOT NULL REFERENCES qa_adocao_contas(titular),
  operacao TEXT NOT NULL,
  preimagem_sha256 TEXT NOT NULL CHECK(length(preimagem_sha256)=64),
  estado TEXT NOT NULL CHECK(estado IN ('pendente','consumida','revogada')),
  revisao_confirmada INTEGER,
  UNIQUE(titular,operacao),
  CHECK((estado='consumida' AND revisao_confirmada IS NOT NULL AND revisao_confirmada>0)
    OR (estado!='consumida' AND revisao_confirmada IS NULL))
) STRICT;
`;
const uuid=x=>typeof x==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const titular=x=>x==='fx-A'||x==='fx-B';
const campos=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&
  [Object.prototype,null].includes(Object.getPrototypeOf(o))&&
  Reflect.ownKeys(o).length===ks.length&&ks.every(k=>{
    const d=Object.getOwnPropertyDescriptor(o,k);
    return !!d&&d.enumerable&&Object.hasOwn(d,'value');
  });
const negar=()=>({estado:'indisponivel',registroAdocao:null});
const exigir=ok=>{if(!ok) throw new TypeError('Autoridade fixture indisponível');};

export function criarAdocaoSqliteFixture({db,fonteFixture,resolverProvaFixture}){
  exigir(typeof resolverProvaFixture==='function' && db && !db.isTransaction);
  // Aceitar exclusivamente a conexão efêmera dedicada da bancada, sem anexos.
  const bancos=db.prepare('PRAGMA database_list').all();
  exigir(bancos.length===1&&bancos[0].name==='main'&&bancos[0].file===''&&
    db.prepare('PRAGMA foreign_keys').get().foreign_keys===1);
  const lerContexto=db.prepare('SELECT titular,geracao,vigente FROM main.qa_adocao_contextos WHERE contexto=?');
  const lerConta=db.prepare('SELECT revisao,snapshot FROM main.qa_adocao_contas WHERE titular=?');
  const lerConcessao=db.prepare('SELECT titular,operacao,preimagem_sha256,estado,revisao_confirmada FROM main.qa_adocao_concessoes WHERE id=? AND titular=?');
  const atualizarConta=db.prepare('UPDATE main.qa_adocao_contas SET revisao=?,snapshot=? WHERE titular=? AND revisao=?');
  const consumir=db.prepare("UPDATE main.qa_adocao_concessoes SET estado='consumida',revisao_confirmada=? WHERE id=? AND titular=? AND operacao=? AND preimagem_sha256=? AND estado='pendente' AND revisao_confirmada IS NULL");

  // Prova interna do servidor fictício, revalidada no mesmo primário.
  // Não há credencial ou dono aceito pelo pedido, nem chamada assíncrona aqui.
  function prova(ctx){
    const p=resolverProvaFixture(ctx);
    exigir(campos(p,['titular','contexto','geracao'])&&titular(p.titular)&&
      uuid(p.contexto)&&Number.isSafeInteger(p.geracao)&&p.geracao>0);
    const sub={titular:p.titular,contexto:p.contexto,geracao:p.geracao};
    conferirContexto(sub);
    return sub;
  }
  function conferirContexto(sub){
    const r=lerContexto.get(sub.contexto);
    exigir(r&&r.titular===sub.titular&&r.geracao===sub.geracao&&r.vigente===1);
  }
  function snapshot(t){
    const r=lerConta.get(t);
    exigir(r);
    const s=JSON.parse(r.snapshot);
    exigir(s.revisao===r.revisao);
    return s;
  }
  function transacao(inicio,acao){
    // O adaptador real tem de ser integrado ao dono da transação canônica;
    // não aninhar BEGIN nem fazer commit de transação aberta por outro módulo.
    exigir(!db.isTransaction);
    db.exec(inicio);
    try{const r=acao();db.exec('COMMIT');return r;}
    catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e;}
  }
  function conferirRecibo(s,concessaoId,sub,registro){
    const c=lerConcessao.get(concessaoId,sub.titular);
    const a=s.adocoes.find(x=>x.operacaoId===registro.operacaoId&&x.origemAutorizada===concessaoId);
    exigir(a&&c&&c.estado==='consumida'&&c.operacao===a.operacaoId&&
      c.preimagem_sha256===a.preimagemSha256&&c.revisao_confirmada===a.revisao&&
      a.revisao===registro.revisao);
    return a;
  }
  function mesmaProva(ctx,antes){
    const depois=prova(ctx);
    exigir(depois.titular===antes.titular&&depois.contexto===antes.contexto&&
      depois.geracao===antes.geracao);
    return depois;
  }
  function readback(ctx,antes,id,pedido,esperado){
    // O commit já aconteceu. Uma falha daqui não prova rollback.
    return transacao('BEGIN',()=>{
      const depois=mesmaProva(ctx,antes);
      const s=snapshot(depois.titular);
      const r=propor({fonteFixture,contaConfirmada:s,origemAutorizada:id,pedido});
      exigir(r.estado==='ja_registrada_no_snapshot'&&
        r.registroAdocao.operacaoId===esperado.operacaoId&&r.registroAdocao.revisao===esperado.revisao);
      conferirRecibo(s,id,depois,esperado);
      return r.registroAdocao;
    });
  }
  return Object.freeze({adotar(entrada){
    try{
      exigir(campos(entrada,['contextoInterno','concessaoId','pedido']));
      const {contextoInterno,concessaoId,pedido}=entrada;
      exigir(uuid(concessaoId));
      const gravada=transacao('BEGIN IMMEDIATE',()=>{
        const sub=prova(contextoInterno);
        // Busca pela dupla; concessão alheia, inexistente ou revogada é indistinta.
        const c=lerConcessao.get(concessaoId,sub.titular);
        exigir(c&&c.estado!=='revogada');
        // Validar a preimagem selada ANTES de consultar a conta ou expor
        // qualquer conflito, inclusive a proposta vazia.
        const selo=selar({fonteFixture,origemAutorizada:concessaoId,pedido});
        exigir(c.operacao===selo.operacaoId&&c.preimagem_sha256===selo.preimagemSha256);
        const s=snapshot(sub.titular);
        const r=propor({fonteFixture,contaConfirmada:s,origemAutorizada:concessaoId,pedido});
        if(r.estado==='ja_registrada_no_snapshot'){
          conferirRecibo(s,concessaoId,sub,r.registroAdocao);
          conferirContexto(sub);
          return {sub,repetida:true,registro:r.registroAdocao};
        }
        if(r.estado!=='proposta'){
          exigir(c.estado==='pendente');
          conferirContexto(sub);
          return {sub,conflito:r.estado};
        }
        // A concessão sintética já foi vinculada pelo chamador à preimagem
        // exata (preferência, marcações, origem e revisão esperada) antes do pedido.
        const a=r.proposta.adocoes.at(-1);
        exigir(c.estado==='pendente'&&a.operacaoId===c.operacao&&a.preimagemSha256===c.preimagem_sha256);
        exigir(atualizarConta.run(r.proposta.revisao,JSON.stringify(r.proposta),sub.titular,s.revisao).changes===1);
        exigir(consumir.run(a.revisao,concessaoId,sub.titular,a.operacaoId,a.preimagemSha256).changes===1);
        // Validação pré-commit no mesmo primário, sem aceitar triggers que
        // mudem silenciosamente a proposta ou o recibo interno.
        const lida=snapshot(sub.titular);
        exigir(JSON.stringify(lida)===JSON.stringify(r.proposta));
        conferirRecibo(lida,concessaoId,sub,r.registroAdocao);
        // Última leitura do mesmo contexto no primário, ainda dentro da
        // transação: uma mutação/trigger que o revogue não pode ser commitada.
        conferirContexto(sub);
        return {sub,repetida:false,registro:r.registroAdocao};
      });
      if(gravada.conflito) return transacao('BEGIN',()=>{
        const sub=mesmaProva(contextoInterno,gravada.sub);
        const c=lerConcessao.get(concessaoId,sub.titular);
        const selo=selar({fonteFixture,origemAutorizada:concessaoId,pedido});
        exigir(c&&c.estado==='pendente'&&c.operacao===selo.operacaoId&&c.preimagem_sha256===selo.preimagemSha256);
        return {estado:gravada.conflito,registroAdocao:null};
      });
      const registroAdocao=readback(contextoInterno,gravada.sub,concessaoId,pedido,gravada.registro);
      return {estado:gravada.repetida?'repetida':'confirmada',registroAdocao};
    }catch{return negar();}
  }});
}
