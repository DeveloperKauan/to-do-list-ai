# Retomada de simulado cronometrado

Contrato local do servidor. Não adiciona rota, cronômetro visual, banco,
identificação do aluno, catálogo real ou alteração na prévia. Só trata simulados
de objetivas no modo `avaliacao`; treino e oficina de escrita continuam separados.

## Jornada

1. **Começar.** A aplicação autentica a sessão e monta o simulado com
   `lote.simulado({modo:'avaliacao', ...})`. Só inicia ao receber uma seleção
   pronta. Cria um ID opaco aleatório único, chama
   `abrirRodada(selecao,{rodadaId,agora})` e grava uma única vez, sob chave única.
   `agora` é relógio UTC confiável **do servidor**, em milissegundos. A seleção
   fica fixa por ID, ocorrência e versão; retificar o acervo não substitui item.
2. **Retomar.** Após ler a gravação privada, `restaurarRodada(salva)` valida a
   estrutura, a ordem e as referências. `retomarRodada(estado,{agora,lote})`
   devolve `{estado,visao}`, com prazo absoluto, tempo restante, respostas
   marcadas da própria pessoa e recibos; nunca gabarito, pista ou acerto. O
   adaptador recupera o material autorizado pelo trio de identificação e só
   serve os itens presentes. Mantenha apenas a visão de maior revisão; se
   empatar, use o `agora` mais novo. Observação não reinicia o prazo.
3. **Enviar.** `gravarResposta(estado,operacao,{agora,lote})` recebe apenas
   `{rodadaId,operacaoId,id,versao,ocorrencia,resposta,chute}`. A interface cria
   um ID aleatório por intenção e o conserva durante toda a tentativa de envio.
   São aceitas alternativas A–E e chute declarado (booleano). A primeira
   resposta confirmada do item é final; outra operação devolve
   `ja_respondida`. O mesmo ID com o mesmo conteúdo devolve o recibo original,
   inclusive após o fim. Reusar o ID com conteúdo diferente devolve
   `conflito_operacao`. Não declarar resposta gravada sem recibo confirmado.
4. **Encerrar.** `encerrarRodada(estado,{agora})` é idempotente, inclusive se
   chamado após o prazo. Na primeira operação que encontrar `agora >= prazo`,
   fechar por tempo no instante do próprio prazo. Do lado do servidor,
   a janela de escrita é `[inicio, prazo)`; chegada tardia não conta apenas
   porque o aparelho diz que enviou mais cedo. Não pausar nem estender por
   recarga, mudança de aba ou falta de rede.
5. **Devolver.** `devolutivaRodada(estado,{agora,lote})` não chama a correção
   até encerrar. Uma vez fechada e persistida, corrige apenas as respostas
   gravadas para versões ainda disponíveis. Não respondida não é erro.
   Anulação de qualquer variante exclui o ID inteiro, inclusive no relatório;
   a revisão administrativa não altera o relógio. A aplicação só devolve
   `situacao` e `itens`; grava os `eventos` no histórico privado usando o
   `tentativaId` estável como chave idempotente. O evento não inclui a
   alternativa. Não contabilizar novamente resultados reconsultados.

## Falta de rede e gravação

- Guarde a intenção de envio pendente somente no escopo privado e efêmero da
  pessoa/sessão, sem colocá-la em URLs, logs, analytics ou sincronização de
  navegador não consentida. Informe “Ainda não enviada”. Remova a entrada
  quando confirmada, descartada ou encerrada. Não prometa que uma sessão
  sem persistência local preserva um envio pendente se a aba for fechada.
- `reconciliarEnvios(rodadaId,pendentes,visao)` é puro. Sem conexão, passe
  `null`, mantenha a fila e não mostre resultado. Ao reconectar, leia a
  visão atual do servidor: confirme recibos já existentes, reenvie apenas
  `reenviar_mesmo_id`, retire operações expiradas/indisponíveis ou já
  respondidas e trate conflito sem sobrescrever o registro confirmado.
  Um atraso entre consultar e reenviar pode expirar a operação: a resposta
  do servidor sempre prevalece. Enviar ou descartar a fila antes de pedir
  o encerramento manual. Indicador local é estimativa até sincronizar.
- Chamar os redutores com a gravação do **titular autenticado** e o
  `prepararLote` vigente. O navegador nunca define modo interno, versão
  substituta, estado de encerramento, duração, correção ou marca de tempo
  para aceitar o envio. Não aceite `estado` de volta como prova de nada.
- Serializar ações na transação da rodada ou usar escrita condicional
  pela `revisao` anterior. Em conflito, releia o estado, obtenha o
  horário atual e reexecute antes de retornar. Persistir a transição de
  expiração encontrada em leitura antes de anunciar fim ou enviar dicas/
  devolutivas. O exemplo testado de concorrência usa compare-and-swap
  em memória; a persistência real não faz parte deste lote.
- Ao entregar a seleção, registrar a exposição dos IDs canônicos em
  histórico próprio, inclusive os não respondidos, para não oferecê-los
  como inéditos na próxima sessão. Associar o lote vigente e seu inventário
  técnico de vetos a todas as consultas. Não servir a mesma questão
  pelo corretor avulso ou pelo tutor enquanto a avaliação estiver aberta.
  Integrar essas autoridades na aplicação é pré-condição do piloto.

Testes: `node --test tests/retomada.test.mjs` (somente questões inventadas).
