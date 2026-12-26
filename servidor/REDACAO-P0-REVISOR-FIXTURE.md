# Contrato do revisor manual P0 (somente fixture)

`motor/redacao-p0-revisor.mjs` adapta as rotas **existentes** do
servidor P0 (`/fila`, `/original`, `/devolutiva`, `/historico`) sem
alterar o backend, a UI, a autoridade de conta ou qualquer hash de
arquivo sintético. É uma bancada Node opt-in para o revisor único
fictício e não uma interface de correção real.

`criarRevisorRedacaoP0Fixture({
modo:'somente-fixture-revisor-redacao-p0-v1', contextoAtual, requisitar
})` aceita contexto confiável exatamente
`{perfil:'revisor',titular:'revisor',geracao:UUID-v4}`. Não receber
esses dados de DOM, cliente, body ou query. A montagem vinculada a
essa geração captura sincronamente a sessão de revisor no instante da
requisição, antes de qualquer await, e usa o P0 revogável. Não recebe
credenciais/identidade do motor nem devolve segredo ou operação pela
projeção. O retorno do transporte JSON é `{status,dados}`; somente o
original binário usa `{status,tipo,bytes}`. Objetos são lidos uma vez
por descritores de dados próprios, com rejeição de accessors, Proxy,
campo extra, lista inválida/duplicada. O original aceita apenas o tamanho,
tipo e SHA-256 dos dois fixtures já versionados.

## Uso e comportamento

1. `fila()` é consulta explícita e retorna apenas recibo, formato e
   estado pendente de cada item, sem data, comentário, titular ou arquivo.
   Toda nova consulta descarta a seleção anterior. Fila indisponível ou
   DTO inconclusivo não habilita abertura de original.
2. `abrirOriginal(recibo)` só aceita um ID presente na última fila
   válida. O P0 confirma que permanece pendente. A projeção explícita
   contém os bytes **sintéticos exatos**, formato e recibo, sem URL ou
   outro registro. Bytes são copiados pelos slots intrínsecos de Uint8Array
   e não guardados no controlador. Depois de uma falha ou original
   adulterado, deve atualizar a fila em vez de abrir alvos antigos.
   `cancelar()` descarta a seleção confirmada sem enviar pedido.
   A montagem futura deve limpar de sua interface o original exibido
   ao cancelar/trocar geração; não é possível recolher um original
   que já foi baixado ou renderizado.
3. `publicar({criterio,comentario})` exige original confirmado
   do recibo selecionado, uma das três rubricas atuais do P0 e texto de
   comprimento/caracteres validados. A bancada deve usar somente
   comentários sintéticos; nenhuma sanitização de PII, nota,
   OCR ou avaliação automatizada é inferida. Gera operação interna
   única, vincula recibo/rubrica/conteúdo, inicia uma mutação explícita.
   Cliques repetidos ou consultas simultâneas ficam bloqueados. Só
   resposta 200 com DTO concordante confirma `publicacao_confirmada`
   e devolve o recibo, sem reproduzir comentário.
4. Erro de rede/HTTP, DTO divergente ou resultado incerto:
   `publicacao_inconclusiva`. Bloqueia nova emissão, troca de
   alvo e fila até resolver esta intenção. `consultarPublicacao()`
   consulta o histórico **sem reenviar** a correção. Se encontrar o
   mesmo recibo/formato/rubrica/comentário publicado, informa apenas
   `publicacao_observada`, não a operação confirmada: esta rota
   não devolve a chave interna da operação de revisão. Uma operação
   concorrente poderia ter produzido exatamente o mesmo conteúdo.
   Histórico ausente/divergente, inclusive retirada pelo próprio aluno,
   continua inconclusivo. Nunca criar ou reenviar outra operação por
   inferência. Depois de resultado observado/confirmado, a ação
   explícita de consultar fila pode iniciar outra revisão.
5. `estado()` é projeção RAM sem efeitos de rede. Toda mudança de
   geração limpa fila, alvo, comentário e operação. Um resultado em voo
   de outra geração retorna `descartada` (ignorar na interface), e
   não é mostrado ao revisor novo ou aluno. A mutação eventualmente
   transmitida continua sujeita à revogação do P0, não é desfeita por
   limpar a interface.

## Limites e próximo contrato real

O P0 deliberadamente usa revisor único fictício e fila global sintética.
Não serve como ACL de atribuição, conta real, autenticação,
armazenamento de anexos, consentimento, exclusão física, questão de
mérito, nota ou produção. O histórico inteiro permanece acessível
exclusivamente nesse fixture e é filtrado pelo adaptador; não projetar
o histórico de outros recibos na interface. Um futuro endpoint privado
de consulta de revisão por operação, vinculando revisor + recibo +
operação à autoridade atual, deve permitir readback inequívoco e DTO
mínimo, sem reenviar comentário, sem multiplicar mutações, com
tombstone/revogação e isolamento de revisor atribuído. Não criar
esse endpoint ou alterar os pinos P0 neste recorte. Recuperação
durável da intenção após relogin/restart também é futura.

## Evidência executável

`node --test tests/redacao-p0-revisor.test.mjs`

Nove testes reais no P0 SQLite em memória/HTTP loopback. Abrangem fila,
bytes exatos, cancelamento, publicação manual e devolutiva visível
somente a aluno titular, original adulterado, perda de resposta,
histórico ausente/divergente, dupla confirmação, nova geração, troca
para aluno, fila inválida, publicação por outra operação com conteúdo
idêntico e retirada após abrir original. O caso da operação concorrente
prova a distinção entre resultado observado e confirmação da operação.
Nenhuma nota, UI, endpoint novo, serviço remoto, PII ou redação de aluno
real foi incluída.
