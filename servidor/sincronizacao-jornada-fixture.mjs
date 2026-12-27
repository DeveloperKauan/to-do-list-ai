// Bancada D1. O servidor de teste estabelece os vínculos fora deste módulo.
// Nenhuma rota, cookie ou identidade fornecida pelo corpo da requisição.
import {criarProgressoConvidado} from '../motor/progresso-convidado.mjs';
import {criarJornadaConvidada} from '../motor/jornada-convidado.mjs';

export const esquemaSincronizacaoFixture = [
  `CREATE TABLE qa_jornada_origem (
    origem TEXT PRIMARY KEY, titular TEXT NOT NULL, revisao INTEGER NOT NULL DEFAULT 0,
    registros TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(registros)),
    UNIQUE(origem,titular)
  ) STRICT`,
  `CREATE TABLE qa_jornada_sessao (
    contexto TEXT PRIMARY KEY, titular TEXT NOT NULL, origem TEXT NOT NULL,
    geracao INTEGER NOT NULL, expira INTEGER NOT NULL, revogada INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(origem,titular) REFERENCES qa_jornada_origem(origem,titular)
  ) STRICT`
];

const exigir = ok => { if (!ok) throw new Error('Sincronização indisponível'); };
const id = x => typeof x === 'string' && /^fx-[a-z0-9-]{1,60}$/.test(x);
const positiva = n => Number.isSafeInteger(n) && n > 0;
const igual = (a,b) => a.id === b.id && a.versao === b.versao && a.ocorrencia === b.ocorrencia;
const vigente = `s.contexto=? AND s.geracao=? AND s.titular=? AND s.origem=?
  AND s.revogada=0 AND s.expira>unixepoch()`;

// Uma tentativa só é única na sua instalação de origem. A rotação da sessão
// preserva essa origem. Reiniciar o contador local exige nova origem aprovada.
function unir(anteriores, recebidos) {
  const porNumero = new Map(anteriores.map(x=>[x.tentativa,x]));
  for (const x of recebidos) {
    const anterior = porNumero.get(x.tentativa);
    if (anterior) {
      exigir(igual(anterior.ref,x.ref) && anterior.versaoLote === x.versaoLote &&
        anterior.perfilAlternativas === x.perfilAlternativas);
      if (anterior.concluida) {
        // O aparelho de origem ainda pode reenviar a pausa concluída na conta.
        if (!x.concluida) continue;
        exigir(anterior.escolha === x.escolha);
      }
      x.dica ||= anterior.dica;
    }
    porNumero.set(x.tentativa,x);
  }
  // A janela local de 160 eventos não apaga respostas já sincronizadas.
  return [...porNumero.values()].sort((a,b)=>a.tentativa-b.tentativa);
}

export function criarSincronizacaoJornadaFixture({db,banco,resolverProvaFixture,origemConfirmadaFixture}) {
  exigir(banco?.modo === 'somente-fixture-jornada-convidado');
  function prova(ctx) {
    const p = resolverProvaFixture(ctx);
    exigir(p && id(p.contexto) && id(p.titular) && id(p.origem) && positiva(p.geracao));
    return [p.contexto,p.geracao,p.titular,p.origem];
  }
  function reconferir(ctx, vinculo) {
    exigir(prova(ctx).every((v,i)=>v===vinculo[i]));
  }
  function catalogo() {
    const fichas = banco.listar().filter(f=>f.estado==='aprovada_fixture' && f.ref.id.startsWith('fixture-'));
    const autorizar = ref => {
      if (!fichas.some(f=>igual(f.ref,ref))) return null;
      const a = banco.autorizar({...ref});
      return a?.revisada === true && a.autorizada === true && a.completa === true &&
        igual(a,ref) ? a : null;
    };
    return {fichas,autorizar};
  }
  function captura(armazenamento) {
    const {fichas,autorizar} = catalogo();
    const local = criarProgressoConvidado({armazenamento,autorizar});
    const eventos = local.historico().map(x=>({...x,concluida:true}));
    for (const {ref} of fichas) {
      const x = local.retomar(ref);
      if (x) eventos.push({...x,concluida:false});
    }
    return eventos;
  }

  async function sincronizar(ctx) {
    const v = prova(ctx);
    const d1 = db.withSession('first-primary');
    const atual = await d1.prepare(`SELECT o.revisao,o.registros FROM qa_jornada_origem o
      JOIN qa_jornada_sessao s ON s.titular=o.titular AND s.origem=o.origem
      WHERE ${vigente}`).bind(...v).first();
    exigir(atual);
    reconferir(ctx,v);
    // A fronteira de adoção confirma consentimento, versão monotônica e uma
    // foto estável da instalação. Só lemos a chave V3 pelo adaptador da #28.
    const fonte = origemConfirmadaFixture(ctx);
    exigir(fonte?.consentimento === true && fonte.titular === v[2] && fonte.origem === v[3] &&
      positiva(fonte.revisao) && fonte.revisao >= atual.revisao);
    const {revisao} = fonte;
    const dados = unir(JSON.parse(atual.registros),captura(fonte.armazenamento));
    const registros = JSON.stringify(dados);
    exigir(new TextEncoder().encode(registros).length <= 1000000);
    reconferir(ctx,v);
    // Um único UPDATE condicional. Concorrência ou logout não podem produzir
    // uma adoção parcial. Repetir a mesma foto recupera a confirmação original.
    if (revisao > atual.revisao) {
      await d1.prepare(`UPDATE qa_jornada_origem SET revisao=?,registros=?
        WHERE titular=? AND origem=? AND revisao=? AND registros=? AND
        EXISTS(SELECT 1 FROM qa_jornada_sessao s WHERE ${vigente})`)
        .bind(revisao,registros,v[2],v[3],atual.revisao,atual.registros,...v).run();
    }
    const ok = await d1.prepare(`SELECT 1 AS ok FROM qa_jornada_origem o
      JOIN qa_jornada_sessao s ON s.titular=o.titular AND s.origem=o.origem
      WHERE ${vigente} AND o.revisao=? AND o.registros=?`).bind(...v,revisao,registros).first();
    exigir(ok?.ok===1);
    reconferir(ctx,v);
    return {estado:'sincronizado',revisao};
  }

  async function consultar(ctx) {
    const v = prova(ctx);
    const {results} = await db.withSession('first-primary').prepare(`SELECT o.origem,o.registros
      FROM qa_jornada_sessao s JOIN qa_jornada_origem o ON o.titular=s.titular
      WHERE ${vigente} ORDER BY o.origem`).bind(...v).all();
    exigir(results.length);
    reconferir(ctx,v);
    const {autorizar} = catalogo();
    const historico = [], rascunhos = [];
    for (const {origem,registros} of results) {
      for (const x of JSON.parse(registros)) {
        const a = autorizar(x.ref);
        if (!a || a.versaoLote!==x.versaoLote || a.perfilAlternativas!==x.perfilAlternativas) continue;
        const destino = x.concluida ? historico : rascunhos;
        // Projeção somente leitura, nunca reimportada como evento nativo.
        destino.push({origem,ref:x.ref,tentativa:x.tentativa,escolha:x.escolha,dica:x.dica,
          versaoLote:x.versaoLote,perfilAlternativas:x.perfilAlternativas});
      }
    }
    return {proveniencia:'convidado_nao_verificado',historico,rascunhos};
  }

  // Hook interno. O contexto não sai do servidor. Em outra sessão o titular
  // pode retomar uma origem sua, sem adotar a tentativa na instalação atual.
  async function retomar(ctx,{origem,tentativa}) {
    exigir(id(origem) && positiva(tentativa));
    const v = prova(ctx);
    const d1 = db.withSession('first-primary');
    const ler = () => d1.prepare(`SELECT o.revisao,o.registros FROM qa_jornada_sessao s
      JOIN qa_jornada_origem o ON o.titular=s.titular
      WHERE ${vigente} AND o.origem=?`).bind(...v,origem).first();
    const base = await ler();
    exigir(base);
    reconferir(ctx,v);
    const itens = JSON.parse(base.registros);
    const i = itens.findIndex(x=>x.tentativa===tentativa && x.concluida===false);
    exigir(i>=0);
    const {concluida,...rascunho} = itens[i];
    // Foto de trabalho de uma única tentativa para a jornada existente.
    // Nenhum acesso ao armazenamento do segundo aparelho.
    let foto = JSON.stringify({v:3,sequencia:tentativa,rascunhos:[rascunho],historico:[]});
    const jornada = criarJornadaConvidada({banco,armazenamento:{
      getItem:()=>foto, setItem:(_,valor)=>{foto=valor;}
    }});
    const volta = jornada.retomar(rascunho.ref);
    exigir(volta);

    async function confirmar(letra=rascunho.escolha) {
      reconferir(ctx,v);
      const escolha = jornada.selecionar(tentativa,letra);
      itens[i] = {...escolha,concluida:true};
      const registros = JSON.stringify(itens);
      // A revisão pertence à foto do convidado. O conteúdo também precisa
      // coincidir para que duas conclusões concorrentes não se sobrescrevam.
      const r = await d1.prepare(`UPDATE qa_jornada_origem SET registros=?
        WHERE titular=? AND origem=? AND revisao=? AND registros=? AND
        EXISTS(SELECT 1 FROM qa_jornada_sessao s WHERE ${vigente})`)
        .bind(registros,v[2],origem,base.revisao,base.registros,...v).run();
      exigir(r.meta.changes===1);
      const salva = await ler();
      exigir(salva?.registros===registros);
      reconferir(ctx,v);
      // A resolução só pode ser solicitada depois da confirmação no primário.
      return jornada.confirmar(tentativa);
    }
    return {...volta,confirmar};
  }

  async function sair(ctx) {
    const v = prova(ctx);
    const r = await db.withSession('first-primary').prepare(`UPDATE qa_jornada_sessao
      SET revogada=1 WHERE contexto=? AND geracao=? AND titular=? AND origem=?`).bind(...v).run();
    exigir(r.meta.changes===1);
  }
  return Object.freeze({sincronizar,consultar,retomar,sair});
}
