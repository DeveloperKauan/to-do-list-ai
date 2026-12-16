// Somente homologação em loopback, dados de teste em memória e sem login HTTP.
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {criarApi} from './api.mjs';
import {abrirTentativasEfemeras} from './tentativas.mjs';
import {prepararLote} from '../motor/integracao.mjs';
import {proximoPasso} from '../motor/sessao.mjs';
import {criarConteudo} from '../motor/conteudo.mjs';
import {abrirRodada, gravarResposta, retomarRodada, encerrarRodada, devolutivaRodada} from '../motor/retomada.mjs';

const caminhos=['rodadas','rodadas/retomar','rodadas/responder','rodadas/encerrar',
  'rodadas/devolutiva','estudo/proximo','estudo/explicacao-lida','estudo/aula'];
const rotas=Object.freeze(caminhos.map(c=>'/v1/local/'+c));
const uuid=x=>typeof x==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const codigo=x=>typeof x==='string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/u.test(x);
const texto=x=>typeof x==='string' && x.length<=120 && x.length>0 && x.trim()===x;
const numero=(x,a,b)=>Number.isInteger(x) && a<=x && x<=b;
const trilhas=['disciplina','assunto','habilidade'];
const diaEditorial=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit'
});

class FalhaLocal extends Error {
  constructor(status,msg) { super(msg); this.status=status; }
}
function validar(ok) {
  if (!ok) throw new FalhaLocal(400,'pedido_invalido');
}
function apenas(b,campos) {
  validar(b && Object.keys(b).length===campos.length && campos.every(k=>Object.hasOwn(b,k)));
}
function falhar(status,msg) { throw new FalhaLocal(status,msg); }
const ehMesmoTrio=(a,b)=>['id','versao','ocorrencia'].every(k=>a[k]===b[k]);

function criarLaboratorio(lote, biblioteca) {
  // Invariável: as ações de uma sessão (seleção, resposta, fechamento e eventos)
  // são síncronas após autenticação e leitura do corpo. Não compartilhar instâncias.
  const sessoes=new Map();
  const acervo=lote.itensDaSessao();
  const revisaoAtual=(r,agora)=>{
    const estado=retomarRodada(r.estado,{agora,lote});
    r.estado=estado.estado;
    return estado.visao;
  };
  function sessao(dono) {
    if (!sessoes.has(dono)) sessoes.set(dono,{rodadas:new Map(), operacoes:new Map(),
      exposicoes:new Map(), eventos:new Map(), correcao:new Map(), leituras:new Map(), ativa:null});
    return sessoes.get(dono);
  }
  function ativa(s,agora) {
    const r=s.rodadas.get(s.ativa);
    if (!r) return null;
    if (!r.estado.encerramento && agora>=r.estado.prazo)
      r.estado=encerrarRodada(r.estado,{agora});
    return r.estado.encerramento ? null : r;
  }
  function expor(s,id,tipo,referencia) {
    if (!s.exposicoes.has(id)) s.exposicoes.set(id,{tipo,referencia});
  }
  function registrar(s,evento,feedback,tipo,referencia) {
    if (s.eventos.has(evento.tentativaId)) return;
    const primeira=s.exposicoes.get(evento.id);
    s.eventos.set(evento.tentativaId,{...evento,
      exposicaoInedita:primeira?.tipo===tipo && primeira.referencia===referencia});
    if (feedback?.explicacao && acervo.some(i=>i.ocorrencias.some(o=>
      ehMesmoTrio(o,evento) && o.resolucao==='revisada' && o.classificacao==='revisada')))
      s.correcao.set(evento.tentativaId,feedback.explicacao);
  }
  return {
    rotas, erro:e=>e instanceof FalhaLocal,
    limpar:()=>sessoes.clear(),
    bloqueia(dono,id,ms) {
      const r=ativa(sessao(dono),ms);
      return !!r?.estado.rodada.itens.some(i=>i.id===id);
    },
    expor(dono,id,recibo) { expor(sessao(dono),id,'treino',recibo); },
    registrarTreino(dono,evento,feedback) {
      registrar(sessao(dono),evento,feedback,'treino',evento.tentativaId);
    },
    agir(rota,dono,b,agora) {
      const s=sessao(dono);
      const caminho=rota.slice('/v1/local/'.length);
      if (caminho==='estudo/aula') {
        if (ativa(s,agora)) falhar(409,'avaliacao_em_andamento');
        apenas(b,['semana','escopo']);
        // O aluno seleciona um escopo, mas não envia conteúdo, licença ou parecer.
        const hoje=diaEditorial.format(agora);
        try { return biblioteca.consultar(b,hoje); }
        catch (erro) {
          if (erro instanceof TypeError) falhar(400,'pedido_invalido');
          throw erro;
        }
      }
      if (caminho==='rodadas') {
        apenas(b,['operacaoId','prova','quantidade','segundos']);
        validar(uuid(b.operacaoId) && texto(b.prova) && numero(b.quantidade,1,10) &&
          numero(b.segundos,1,3600));
        const pedido=JSON.stringify([b.prova,b.quantidade,b.segundos]);
        const anterior=s.operacoes.get(b.operacaoId);
        if (anterior) {
          if (anterior.pedido!==pedido) falhar(409,'operacao_em_uso');
          return revisaoAtual(anterior,agora);
        }
        if (ativa(s,agora)) falhar(409,'avaliacao_em_andamento');
        if (s.rodadas.size>=12) falhar(429,'limite_de_rodadas');
        const rodadaId=randomUUID();
        const selecao=lote.simulado({modo:'avaliacao',quantidade:b.quantidade,segundos:b.segundos,
          filtros:{prova:[b.prova]},vistosAntes:[...s.exposicoes.keys()],semente:rodadaId});
        if (selecao.estado!=='pronto') return selecao;
        const r={pedido,estado:abrirRodada(selecao,{rodadaId,agora})};
        s.rodadas.set(rodadaId,r);
        s.operacoes.set(b.operacaoId,r);
        s.ativa=rodadaId;
        for (const i of selecao.itens) expor(s,i.id,'rodada',rodadaId);
        return revisaoAtual(r,agora);
      }
      if (caminho==='estudo/proximo' || caminho==='estudo/explicacao-lida') {
        if (ativa(s,agora)) falhar(409,'avaliacao_em_andamento');
        const iso=new Date(agora).toISOString();
        if (caminho==='estudo/explicacao-lida') {
          apenas(b,['tentativaId']);
          validar(codigo(b.tentativaId));
          if (!s.correcao.has(b.tentativaId)) falhar(404,'explicacao_indisponivel');
          if (Date.parse(s.eventos.get(b.tentativaId).em)>agora) falhar(503,'relogio_indisponivel');
          if (!s.leituras.has(b.tentativaId)) s.leituras.set(b.tentativaId,iso);
          return {registradaEm:s.leituras.get(b.tentativaId)};
        }
        apenas(b,['prova','trilha','segundosRestantes']); apenas(b.trilha,trilhas);
        validar(texto(b.prova) && trilhas.every(k=>texto(b.trilha[k])) && numero(b.segundosRestantes,0,3600));
        const eventos=[...s.eventos.values()].sort((a,b)=>a.em.localeCompare(b.em) ||
          a.tentativaId.localeCompare(b.tentativaId));
        const ids=new Set(eventos.map(e=>e.id));
        const contexto={...b, agora:iso, itens:acervo,
          vistosAntes:[...s.exposicoes.keys()].filter(id=>!ids.has(id)), tentativas:eventos.map(e=>({
            ...e, explicacaoEm:s.leituras.get(e.tentativaId)
          }))};
        let passo=proximoPasso(contexto);
        if (passo.motivo==='sem_explicacao_revisada') {
          // Testar só explicações liberadas a este titular. O motor decide qual vale.
          for (const [tentativaId,texto] of s.correcao) {
            if (s.leituras.has(tentativaId)) continue;
            passo=proximoPasso({...contexto,explicacao:{tentativaId,texto,segundos:45,revisada:true}});
            if (passo.motivo!=='sem_explicacao_revisada') break;
          }
        }
        return passo;
      }
      const resposta=caminho==='rodadas/responder';
      apenas(b,resposta ? ['rodadaId','operacaoId','id','versao','ocorrencia','resposta','chute'] : ['rodadaId']);
      validar(uuid(b.rodadaId));
      const r=s.rodadas.get(b.rodadaId);
      if (!r) falhar(404,'rodada_indisponivel');
      if (resposta) {
        validar(uuid(b.operacaoId) && ['id','versao','ocorrencia'].every(k=>codigo(b[k])) &&
          typeof b.resposta==='string' && /^[A-E]$/.test(b.resposta) && typeof b.chute==='boolean');
        const o=gravarResposta(r.estado,b,{agora,lote});
        r.estado=o.estado;
        return {situacao:o.situacao, comprovante:o.comprovante, revisao:r.estado.revisao};
      }
      if (caminho==='rodadas/encerrar') r.estado=encerrarRodada(r.estado,{agora});
      const visao=revisaoAtual(r,agora);
      if (caminho!=='rodadas/devolutiva') return visao;
      const d=devolutivaRodada(r.estado,{agora,lote});
      for (const e of d.eventos) registrar(s,e,d.itens.find(i=>ehMesmoTrio(i,e)),'rodada',r.estado.rodadaId);
      return {situacao:d.situacao,itens:d.itens,revisao:r.estado.revisao};
    }
  };
}

export async function iniciarHomologacao({registros,fonte,versaoLote,agora=Date.now,
  editorial={competencias:[],pacotes:[],liberacoes:[]}}) {
  const lote=prepararLote(registros,fonte);
  const biblioteca=criarConteudo({...editorial,acervo:lote});
  const laboratorio=criarLaboratorio(lote,biblioteca);
  const credenciais=new Map();
  const tentativas=abrirTentativasEfemeras();
  let server, fechado=false;
  try {
    server=criarApi({registros,fonte,versaoLote,agora,tentativas,laboratorio,
      chavePrivada:randomBytes(32),origem:'http://127.0.0.1',
      autenticar:token=>!fechado ? credenciais.get(token) : null});
    // Não aceitar emissão por HTTP, nem escutar em outra interface.
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
  } catch (erro) {
    if (server?.listening) server.close();
    tentativas.fechar();
    throw erro;
  }
  return Object.freeze({
    url:'http://127.0.0.1:'+server.address().port,
    emitirCredencialLocal() {
      if (fechado || credenciais.size>=8) throw new Error('Limite de sessões de homologação');
      const token=randomBytes(32).toString('base64url');
      credenciais.set(token,randomUUID());
      return token;
    },
    async fechar() {
      if (fechado) return;
      fechado=true;
      credenciais.clear();
      await new Promise((ok,falha)=>server.close(erro=>erro ? falha(erro) : ok()));
      laboratorio.limpar();
      tentativas.fechar();
    }
  });
}
