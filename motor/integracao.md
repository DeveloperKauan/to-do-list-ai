# Lote privado de treino do Prepara

`node --test tests/integracao.test.mjs` reproduz em Node 24 uma jornada com itens fictícios, sem navegador, persistência ou dados de alunos. O produto recebe uma fonte por injeção. Não importa um catálogo, acervo ou gabarito próprio. Não muda a prévia. Esta camada **não é** um endpoint, serviço de login ou banco de questões reais.

## Interface de fonte privada (injetada)

A aplicação, nunca o navegador, fornece `{criarCatalogo, avaliar}`. Sem esses dois métodos, o motor recusa a inicialização. Nenhuma implementação de produção faz parte deste pacote. `tests/fonte-ficticia.mjs` simula somente o contrato exercitado; não usar em produção.

- `criarCatalogo(registros).buscar({termo, filtros, cursor, limite})` valida o lote e as fontes, exclui itens não autorizados, preserva ID, versão e ocorrência e entrega `{total, itens:[{id, ocorrencias}], proximo}`, com metadados públicos sem respostas. Cursor inicial 0, próximo cursor crescente ou null. A fonte deve validar inclusive a origem dos links e a revisão das soluções. Use uma fonte imutável por lote.
- `avaliar(registro, {id, versao, ocorrencia, resposta})` confere o vínculo da alternativa e retorna `{estado, acertou, explicacao}`; acerto booleano apenas em objetiva autorizada como oficial na própria ocorrência. Rascunhos nem chamam o avaliador; explicação só se a resolução foi revisada. O servidor é responsável pela autenticação e gravação idempotente.
- A oficina e o simulador também aceitam a fonte diretamente via `criarOficina(fonte)` e `criarSimulador(fonte)`. Para tentativas, usar a integração com o lote completo em vez de injetar um item pelo navegador.

## Fronteiras do servidor

1. `prepararLote(registros, fonte)` recebe o lote privado completo. Incluir vetos técnicos `{id, correcao:'anulada', publicado:false}` antes de qualquer recorte. A publicação de uma variante nunca prevalece sobre veto do ID canônico. Usar uma foto por versão do lote; substituir na retificação antes de oferecer ou corrigir. Não chamar a correção ou oficina com uma linha isolada: ela não conhece as outras cores.
2. `lote.buscar(opcoes)` devolve somente catálogo. `lote.itensDaSessao()` prepara todos os grupos de todas as páginas para `proximoPasso`; na ausência de tempo curado para alguma variante, não sugerir esse grupo. O caderno recebe esse conjunto achatado por `flatMap(i => i.ocorrencias)`. Não enviar o conjunto todo ao celular.
3. `lote.corrigir(tentativa, resposta)` recebe a tentativa autorizada e persistida da própria pessoa e a alternativa da ocorrência. O servidor fixa o ID da tentativa, relógio UTC, ambiente, ID canônico, versão, ocorrência e uso de dicas. O aluno declara chute; dificuldade é um motivo opcional de erro, não a dificuldade editorial. Suspender a correção durante avaliação cronometrada: usar `lote.simulado(opcoes)` e fornecer `{rodada, encerrado}` do servidor como terceiro argumento de `corrigir`. Modo avaliação usa ambiente `simulado`, treino usa `treino`. Já `avaliacao` é a questão avulsa de verificação da sequência.
4. Só `correcao` pode ser devolvida à pessoa após a tentativa. O `evento` vai para `registrarTentativa` e para o histórico privado de `lote.diagnosticar`, sem a alternativa nem o texto. Somente uma trilha revisada e não ambígua identifica habilidade no evento. Não confundir o nome de uma habilidade com identificador único: a curadoria ainda deve assegurar nomes estáveis sem colisões. Para escrita, chamar `lote.orientarTexto` ou `lote.orientarReescrita` com autorização por versão; nenhum deles produz nota.
5. A sequência consome eventos deduplicados em ordem, com `explicacaoEm` após leitura confirmada. Para o modelo, o corte é **exclusivo**: medir depois do instante da resposta, não no mesmo milissegundo. Uma mesma cor ou outra versão do mesmo ID não aumenta evidência independente. Um acerto com ajuda não comprova retenção. O intervalo de 72 horas é experimental.

## Antes do uso real

A aplicação ainda precisa autenticar titularidade, isolar históricos, congelar a primeira resposta por tentativa de forma idempotente, confirmar leitura de apoio e fim de rodada, deduplicar exposições, recalcular indicadores armazenados após anulações e jamais confiar em resultados importados do caderno para pontuar. O caderno mantém o registro histórico, mas a sugestão com catálogo atualizado omite item revogado. O diagnóstico do lote descarta eventos de IDs anulados inclusive no histórico; conservar o registro técnico de veto em todos os novos lotes. Não gravar textos, alternativas ou identificadores em logs. Faltam dados liberados, aferição com alunos e integração à interface.

Atividades autorais usam [contrato separado](exercicio-autoral.md). Seus IDs reservados e resultados editoriais não entram no lote, no caderno oficial ou no diagnóstico como evidência de banca.
