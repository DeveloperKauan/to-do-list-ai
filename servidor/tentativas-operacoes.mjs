// Núcleo interno compartilhado do escritor de tentativas e sessão de treino.
// Sem abertura de arquivo, banco próprio, sessão HTTP ou adaptador remoto.
// O chamador fornece a autoridade e o schema já verificado, um único executor
// síncrono e transações que concluem antes de devolver resultado. preparar(sql)
// devolve get(...args) (undefined se ausente), all(...args) (array denso, imediato)
// e run(...args) ({changes} = linhas DIRETAMENTE afetadas, não métricas de custo).
// atomico/leitura não aninham transações e revertem qualquer exceção. novoId
// devolve UUID v4. Nunca usar corpo HTTP como dependências. Não é porta Cloudflare.
const motivoPuloNaoEstudei = 'nao-estudei-conteudo';

export function criarOperacoesTentativas({preparar, atomico, leitura, novoId,
  treino, motivoPuloDisponivel, fechar}) {
  const pelaOperacao = preparar('SELECT * FROM tentativas WHERE dono = ? AND operacao = ?');
  const peloRecibo = preparar('SELECT * FROM tentativas WHERE dono = ? AND recibo = ?');
  const contar = preparar('SELECT count(*) AS n FROM tentativas WHERE dono = ? AND aberta >= ?');
  const inserir = preparar(`
    INSERT INTO tentativas (recibo, dono, operacao, lote, item, versao, ocorrencia, aberta)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const finalizar = preparar(`
    UPDATE tentativas SET digest = ?, resultado = ?, evento = ?, respondida = ?
    WHERE dono = ? AND recibo = ? AND digest IS NULL
  `);
  const limpar = preparar('DELETE FROM tentativas WHERE aberta < ?');
  const treinoPorOperacao = treino ? preparar('SELECT * FROM treino_sessoes WHERE dono = ? AND operacao = ?') : null;
  const treinoPorId = treino ? preparar('SELECT * FROM treino_sessoes WHERE dono = ? AND treino = ?') : null;
  const treinoAtivo = treino ? preparar("SELECT * FROM treino_sessoes WHERE dono = ? AND estado = 'ativo'") : null;
  const inserirTreino = treino ? preparar(`
    INSERT INTO treino_sessoes (treino,dono,operacao,lote,plano,ordem,total,criada)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`) : null;
  const etapaPorPosicao = treino ? preparar('SELECT * FROM treino_etapas WHERE treino = ? AND posicao = ?') : null;
  const etapasDoTreino = treino ? preparar('SELECT * FROM treino_etapas WHERE treino = ? ORDER BY posicao') : null;
  const etapaPorRecibo = treino ? preparar('SELECT * FROM treino_etapas WHERE recibo = ?') : null;
  const etapaPorTerminal = treino ? preparar('SELECT * FROM treino_etapas WHERE treino = ? AND operacao_terminal = ?') : null;
  const vincularEtapa = treino ? preparar(`
    INSERT INTO treino_etapas (treino,posicao,recibo,operacao_abertura)
    VALUES (?, ?, ?, ?)`) : null;
  const marcarTerminal = treino ? preparar(`
    UPDATE treino_etapas SET terminal=?,operacao_terminal=?,terminou=?
    WHERE treino=? AND posicao=? AND recibo=? AND terminal IS NULL`) : null;
  const avancarTreino = treino ? preparar(`
    UPDATE treino_sessoes SET cursor=cursor+1, estado=CASE
      WHEN cursor+1=total THEN 'concluido' ELSE 'ativo' END
    WHERE dono=? AND treino=? AND cursor=? AND estado='ativo'`) : null;
  const vinculoAntes = treino ? preparar(`
    SELECT 1 FROM treino_etapas e JOIN tentativas t ON t.recibo=e.recibo
    WHERE t.aberta < ? LIMIT 1`) : null;
  const treinoAntes = treino ? preparar('SELECT 1 FROM treino_sessoes WHERE criada < ? LIMIT 1') : null;
  const marcarMotivoPulo = motivoPuloDisponivel ? preparar(`
    UPDATE treino_etapas SET motivo_pulo=?
    WHERE treino=? AND posicao=? AND recibo=? AND terminal='pulo'
      AND terminou IS NOT NULL AND operacao_terminal IS NOT NULL AND motivo_pulo IS NULL
      AND EXISTS (SELECT 1 FROM treino_sessoes s WHERE s.treino=treino_etapas.treino
        AND s.dono=? AND s.cursor>treino_etapas.posicao)
      AND EXISTS (SELECT 1 FROM tentativas t WHERE t.recibo=treino_etapas.recibo
        AND t.dono=? AND t.digest IS NULL AND t.resultado IS NULL
        AND t.evento IS NULL AND t.respondida IS NULL)`) : null;
  // Os métodos avulsos e os novos métodos de treino compartilham estas
  // operações internas. Não há transação aninhada nem segundo escritor.
  function emitirDentro(dono, operacao, lote, {id,versao,ocorrencia}, agora) {
    const anterior = pelaOperacao.get(dono, operacao);
    if (anterior) return anterior;
    if (contar.get(dono, agora - 86400000).n >= 100) return null;
    const recibo = novoId();
    inserir.run(recibo, dono, operacao, lote, id, versao, ocorrencia, agora);
    return peloRecibo.get(dono, recibo);
  }
  function responderDentro(dono, recibo, avaliar) {
    const anterior = peloRecibo.get(dono, recibo);
    // Colaborador síncrono confiável, chamado sob a transação.
    const nova = avaliar(anterior);
    if (nova) {
      const {digest, correcao, evento, agora} = nova;
      const total = finalizar.run(digest, JSON.stringify(correcao), JSON.stringify(evento),
        agora, dono, recibo).changes;
      if (total !== 1) throw new Error('Não foi possível registrar a primeira resposta');
    }
    return peloRecibo.get(dono, recibo);
  }

  // Contrato interno opt-in: o chamador já validou identidade opaca,
  // ocorrência/lote e a seleção da ordem. Nunca repassar corpos HTTP aqui.
  const texto = (v,max=160) => typeof v==='string' && v.length>0 && v.length<=max && v.trim()===v;
  const inteiro = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;
  const campos = (v,cs) => v && Object.getPrototypeOf(v)===Object.prototype &&
    Object.keys(v).length===cs.length && cs.every(c=>Object.hasOwn(v,c));
  const exigir = ok => { if (!ok) throw new TypeError('Contrato interno de treino inválido'); };
  const invariante = ok => { if (!ok) throw new Error('Treino inconsistente'); };
  const mesmoItem = (t,o) => t && t.item===o.id && t.versao===o.versao && t.ocorrencia===o.ocorrencia;
  function congelar(plano,ordem) {
    exigir(campos(plano,['prova','edicao','trilha','segundos']) &&
      texto(plano.prova) && inteiro(plano.edicao,2000,2100) && inteiro(plano.segundos,1,3600) &&
      campos(plano.trilha,['disciplina','assunto','habilidade']) &&
      Object.values(plano.trilha).every(v=>texto(v)) &&
      Array.isArray(ordem) && ordem.length>0 && ordem.length<=20);
    const ids=new Set();
    let custo=0;
    const registrada=[];
    // map ignora buracos: exigir uma referência própria em cada posição.
    for (let i=0;i<ordem.length;i++) {
      exigir(Object.hasOwn(ordem,i));
      const o=ordem[i];
      exigir(campos(o,['id','versao','ocorrencia','segundos']) &&
        [o.id,o.versao,o.ocorrencia].every(v=>texto(v)) && !ids.has(o.id) &&
        inteiro(o.segundos,1,plano.segundos));
      ids.add(o.id); custo+=o.segundos;
      registrada.push({id:o.id, versao:o.versao, ocorrencia:o.ocorrencia, segundos:o.segundos});
    }
    exigir(custo<=plano.segundos);
    return {
      plano:JSON.stringify({prova:plano.prova,edicao:plano.edicao,
        trilha:{disciplina:plano.trilha.disciplina,assunto:plano.trilha.assunto,
          habilidade:plano.trilha.habilidade},segundos:plano.segundos}),
      ordem:JSON.stringify(registrada)
    };
  }
  function visao(r) {
    if (!r) return null;
    const plano=JSON.parse(r.plano), ordem=JSON.parse(r.ordem);
    const resumo={respondidas:0,puladas:0,acertos:0,erros:0,semCorrecao:0};
    let consumidos=0, atualRecibo=null;
    const etapas=etapasDoTreino.all(r.treino);
    invariante(ordem.length===r.total && r.cursor<=r.total &&
      (etapas.length===r.cursor || etapas.length===r.cursor+1));
    for (let i=0;i<etapas.length;i++) {
      const e=etapas[i], t=peloRecibo.get(r.dono,e.recibo);
      invariante(e.posicao===i && i<=r.cursor && i<r.total &&
        t && t.lote===r.lote && mesmoItem(t,ordem[i]));
      if (i===r.cursor) {
        invariante(e.terminal===null && t.digest===null);
        atualRecibo=e.recibo;continue;
      }
      if (e.terminal==='pulo') {
        invariante(t.digest===null);resumo.puladas++;continue;
      }
      invariante(e.terminal==='resposta' && t.digest!==null && t.resultado!==null);
      const corrigida=JSON.parse(t.resultado), evento=JSON.parse(t.evento);
      invariante(corrigida && (
        (corrigida.estado==='oficial' && typeof corrigida.acertou==='boolean') ||
        (['pendente','revisão necessária'].includes(corrigida.estado) && corrigida.acertou===null)));
      const {acertou}=corrigida;
      // A projeção e o evento privado devem apontar para a mesma resposta.
      invariante(evento && evento.tentativaId===e.recibo && evento.id===t.item &&
        evento.versao===t.versao && evento.ocorrencia===t.ocorrencia &&
        evento.acertou===acertou && evento.correcao===corrigida.estado);
      resumo.respondidas++;consumidos+=ordem[i].segundos;
      if (acertou===true) resumo.acertos++;
      else if (acertou===false) resumo.erros++;
      else resumo.semCorrecao++;
    }
    invariante(consumidos<=plano.segundos);
    return {treinoId:r.treino, lote:r.lote, estado:r.estado, plano,
      cursor:r.cursor,total:r.total,segundosRestantes:plano.segundos-consumidos,resumo,
      atual:r.cursor===r.total ? null : {...ordem[r.cursor],recibo:atualRecibo}};
  }
  // Usar somente após validar visao(r), dentro da mesma fotografia SQLite.
  function descritorTerminal(r,e) {
    invariante(e && e.treino===r.treino && e.posicao<r.cursor &&
      (e.terminal==='resposta' || e.terminal==='pulo'));
    const t=peloRecibo.get(r.dono,e.recibo);
    invariante(t && t.lote===r.lote && mesmoItem(t,JSON.parse(r.ordem)[e.posicao]));
    return {posicao:e.posicao,recibo:e.recibo,tipo:e.terminal,
      item:{id:t.item,versao:t.versao,ocorrencia:t.ocorrencia}};
  }
  // Mesma fotografia/autoridade: o terminal precisa já estar confirmado,
  // pertencer à sessão, posição e recibo exatos e não ter resposta. Nunca
  // transformar falta de registro do motivo em evidência histórica de null.
  function alvoMotivoPulo(dono,treinoId,posicao,recibo) {
    const r=treinoPorId.get(dono,treinoId);
    if (!r || posicao>=r.cursor) return null;
    const e=etapaPorPosicao.get(r.treino,posicao);
    if (!e || e.recibo!==recibo || e.terminal!=='pulo') return null;
    visao(r);
    const t=peloRecibo.get(dono,recibo);
    invariante(t && t.digest===null && t.resultado===null && t.evento===null && t.respondida===null &&
      inteiro(e.terminou,0,Number.MAX_SAFE_INTEGER) && e.terminou>=t.aberta && texto(e.operacao_terminal) &&
      (e.motivo_pulo===null || e.motivo_pulo===motivoPuloNaoEstudei));
    return {r,e};
  }
  function motivoConfirmado(situacao,alvo) {
    invariante(alvo && alvo.e.motivo_pulo===motivoPuloNaoEstudei);
    // Só a evidência positiva, privada, de UM terminal. Não é histórico
    // integral da sessão, nem DTO dos leitores existentes ou evento de nota.
    return {situacao,terminal:descritorTerminal(alvo.r,alvo.e),
      terminou:alvo.e.terminou,motivo:alvo.e.motivo_pulo};
  }
  const retorno=(situacao,r,recibo=null)=>({situacao,treino:visao(r),recibo});

  return {
    emitir(dono, operacao, lote, ref, agora) {
      return atomico(() => {
        const anterior=treino ? pelaOperacao.get(dono,operacao) : null;
        if (anterior && etapaPorRecibo.get(anterior.recibo))
          throw new TypeError('Use a transição de treino vinculada');
        return emitirDentro(dono, operacao, lote, ref, agora);
      });
    },
    olhar(dono, recibo) {
      const r=peloRecibo.get(dono,recibo);
      return r && treino && etapaPorRecibo.get(recibo) ? null : r;
    },
    responder(dono, recibo, avaliar) {
      return atomico(() => {
        // Somente os novos recibos vinculados exigem a transição de sessão.
        if (treino && peloRecibo.get(dono,recibo) && etapaPorRecibo.get(recibo))
          throw new TypeError('Use a transição de treino vinculada');
        return responderDentro(dono, recibo, avaliar);
      });
    },

    ...(treino ? {
      iniciarTreino(dono, operacao, lote, plano, ordem, agora) {
        exigir([dono,operacao,lote].every(v=>texto(v)) && inteiro(agora,0,Number.MAX_SAFE_INTEGER));
        const f=congelar(plano,ordem);
        return atomico(()=>{
          const anterior=treinoPorOperacao.get(dono,operacao);
          if (anterior) return retorno(anterior.lote===lote && anterior.plano===f.plano &&
            anterior.ordem===f.ordem ? 'repetida' : 'conflito',anterior);
          const ativo=treinoAtivo.get(dono);
          if (ativo) return retorno('treino_existente',ativo);
          const id=novoId();
          inserirTreino.run(id,dono,operacao,lote,f.plano,f.ordem,ordem.length,agora);
          return retorno('iniciada',treinoPorId.get(dono,id));
        });
      },
      consultarTreino(dono, treinoId) {
        return leitura(()=>visao(treinoPorId.get(dono,treinoId)));
      },
      // Leitura interna: o dono já foi validado pelo chamador. Sem operação nova.
      // Não retornar resultado individual ou conteúdo na descoberta da retomada.
      consultarRetomadaTreino(dono, treinoId=null) {
        exigir(texto(dono) && (treinoId===null || texto(treinoId)));
        return leitura(()=>{
          const r=treinoId===null ? treinoAtivo.get(dono) : treinoPorId.get(dono,treinoId);
          if (!r) return null;
          const vista=visao(r);
          const ultimoTerminal=r.cursor===0 ? null :
            descritorTerminal(r,etapaPorPosicao.get(r.treino,r.cursor-1));
          return {treino:vista,ultimoTerminal};
        });
      },
      // O chamador ainda precisa validar lote e política de uso VIGENTES
      // antes de expor o resultado. Não devolve alternativa, texto ou evento.
      consultarTerminalTreino(dono, treinoId, posicao, recibo) {
        exigir([dono,treinoId,recibo].every(v=>texto(v)) && inteiro(posicao,0,19));
        return leitura(()=>{
          const r=treinoPorId.get(dono,treinoId);
          if (!r || posicao>=r.cursor) return null;
          const e=etapaPorPosicao.get(r.treino,posicao);
          if (!e || e.recibo!==recibo || e.terminal===null) return null;
          visao(r); // verificar todo o vínculo e a semântica canônica da correção
          const d=descritorTerminal(r,e);
          let correcao=null;
          if (d.tipo==='resposta') {
            const c=JSON.parse(peloRecibo.get(dono,recibo).resultado);
            correcao={estado:c.estado,acertou:c.acertou};
          }
          return {treinoId:r.treino,lote:r.lote,...d,correcao};
        });
      },
      abrirAtividadeTreino(dono, treinoId, posicao, operacao, agora) {
        exigir([dono,treinoId,operacao].every(v=>texto(v)) &&
          inteiro(posicao,0,19) && inteiro(agora,0,Number.MAX_SAFE_INTEGER));
        return atomico(()=>{
          const t=treinoPorId.get(dono,treinoId);
          if (!t) return retorno('indisponivel',null);
          const antiga=etapaPorPosicao.get(treinoId,posicao);
          if (antiga) return retorno(antiga.operacao_abertura===operacao ? 'repetida' :
            'atividade_existente',t,antiga.recibo);
          if (t.estado!=='ativo' || t.cursor!==posicao || agora<t.criada)
            return retorno('conflito',t);
          if (pelaOperacao.get(dono,operacao)) return retorno('conflito',t);
          const item=JSON.parse(t.ordem)[posicao];
          const aberta=emitirDentro(dono,operacao,t.lote,item,agora);
          if (!aberta) return retorno('limite',t);
          vincularEtapa.run(treinoId,posicao,aberta.recibo,operacao);
          return retorno('aberta',t,aberta.recibo);
        });
      },
      terminarAtividadeTreino(dono, treinoId, posicao, recibo, operacao, tipo, agora, avaliar) {
        exigir([dono,treinoId,recibo,operacao].every(v=>texto(v)) && inteiro(posicao,0,19) &&
          inteiro(agora,0,Number.MAX_SAFE_INTEGER) &&
          ((tipo==='resposta' && typeof avaliar==='function') ||
           (tipo==='pulo' && avaliar===undefined)));
        return atomico(()=>{
          const t=treinoPorId.get(dono,treinoId);
          if (!t) return retorno('indisponivel',null);
          const etapa=etapaPorPosicao.get(treinoId,posicao);
          if (!etapa || etapa.recibo!==recibo) return retorno('conflito',t);
          if (etapa.terminal!==null) {
            if (etapa.terminal!==tipo || etapa.operacao_terminal!==operacao)
              return retorno('conflito',t,recibo);
            // O mesmo colaborador do servidor valida o compromisso da resposta.
            // Reenviar uma operação não converte um corpo diferente em sucesso.
            if (tipo==='resposta') {
              const anterior=peloRecibo.get(dono,recibo);
              invariante(anterior?.digest!==null && anterior?.digest!==undefined);
              const confirmada=responderDentro(dono,recibo,avaliar);
              invariante(confirmada.digest===anterior.digest);
            }
            return retorno('repetida',t,recibo);
          }
          if (etapaPorTerminal.get(treinoId,operacao) || t.estado!=='ativo' || t.cursor!==posicao)
            return retorno('conflito',t);
          const anterior=peloRecibo.get(dono,recibo);
          invariante(anterior && anterior.digest===null);
          if (agora<anterior.aberta) return retorno('conflito',t);
          if (tipo==='resposta') {
            const confirmada=responderDentro(dono,recibo,avaliar);
            invariante(confirmada.digest!==null && confirmada.resultado!==null && confirmada.respondida===agora);
          }
          invariante(marcarTerminal.run(tipo,operacao,agora,treinoId,posicao,recibo).changes===1);
          invariante(avancarTreino.run(dono,treinoId,posicao).changes===1);
          // Qualquer falha na leitura do estado faz rollback de toda a transição.
          return retorno('confirmada',treinoPorId.get(dono,treinoId),recibo);
        });
      }
    } : {}),
    // Capacidade privada e opcional da tabela nova. Sem uma autoridade de
    // chamada integrada, não conectar estes métodos a HTTP, UI ou análise.
    ...(motivoPuloDisponivel ? {
      registrarMotivoPuloTreino(dono,treinoId,posicao,recibo,motivo,agora) {
        exigir([dono,treinoId,recibo].every(v=>texto(v)) && inteiro(posicao,0,19) &&
          motivo===motivoPuloNaoEstudei && inteiro(agora,0,Number.MAX_SAFE_INTEGER));
        return atomico(()=>{
          const alvo=alvoMotivoPulo(dono,treinoId,posicao,recibo);
          if (!alvo) return {situacao:'indisponivel'};
          if (agora<alvo.e.terminou) return {situacao:'conflito'};
          if (alvo.e.motivo_pulo===motivoPuloNaoEstudei)
            return motivoConfirmado('repetida',alvo);
          // Idempotência pela própria célula do terminal pulo. Não emitir
          // novo recibo, operação terminal, resposta ou evento; não avançar.
          invariante(marcarMotivoPulo.run(motivo,treinoId,posicao,recibo,dono,dono).changes===1);
          return motivoConfirmado('registrada',alvoMotivoPulo(dono,treinoId,posicao,recibo));
        });
      },
      consultarMotivoPuloTreino(dono,treinoId,posicao,recibo) {
        exigir([dono,treinoId,recibo].every(v=>texto(v)) && inteiro(posicao,0,19));
        return leitura(()=>{
          const alvo=alvoMotivoPulo(dono,treinoId,posicao,recibo);
          if (!alvo) return {situacao:'indisponivel'};
          if (alvo.e.motivo_pulo===null) return {situacao:'sem_registro_de_motivo'};
          return motivoConfirmado('confirmado',alvo);
        });
      }
    } : {}),
    // Chamar por operação local autorizada, nunca por rota pública.
    // A retenção da sessão opt-in precisa de política própria: não deixar
    // vínculos órfãos. Tentativas avulsas mantêm o contrato existente.
    limparAntes: corte => treino ? atomico(()=>{
      if (vinculoAntes.get(corte) || treinoAntes.get(corte))
        throw new TypeError('Retenção de treino ainda não configurada');
      return limpar.run(corte).changes;
    }) : limpar.run(corte).changes,
    fechar
  };
}
