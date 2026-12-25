# Redação P0 local, somente uma bancada de teste

Recuperado do pacote Prepara-Redacao-P0-Local.zip de 17/12/2026
(SHA-256 591bf9ec1b881a6e88bf30bdd41c1d3e5f9fe8988ee4a21f3845c255aa824101).
O módulo anterior e seus quatro testes HTTP foram recuperados e verificados
pelo manifesto do próprio ZIP. Não foi aplicado o backend consolidado,
o Worker/overlay de staging, a V20, nem a interface antiga.

## Uso e limites

`node --test tests/redacao-p0-local.test.mjs tests/redacao-p0-revogacao.test.mjs tests/redacao-p0-revisao.test.mjs`

- Nenhum processo inicia na importação. A fábrica exige
  `{modo:'somente-fixture-redacao-p0-v1'}`, liga apenas loopback efêmero 127.0.0.1
  e não hospeda o projeto ou arquivos estáticos. Somente as duas amostras
  sintéticas exatas, com SHA-256 conferido, são reconhecidas como documentos.
- O SQLite em memória mantém operação/recibo únicos por titular, não guarda
  uma cópia do upload e perde seus dados no reinício. O mesmo envio recupera
  o mesmo recibo; outro documento com a mesma operação é conflito. A consulta
  explícita por operação permite retomar após resposta de envio perdida,
  sem reenvio arbitrário.
- Três perfis fictícios internos, alunoA, alunoB e revisor, entram apenas
  nesta bancada. O revisor abre uma amostra pendente e publica um comentário
  por recibo. A operação de revisão é única por revisor: mesmo recibo e
  conteúdo recuperam a devolutiva, inclusive após reautenticar a mesma
  identidade; outro recibo ou conteúdo conflita sem gravar. A publicação
  guarda o vínculo interno ao revisor e faz a transição atômica apenas
  quando ainda pendente. Nenhum desses identificadores operacionais de
  revisão sai no DTO. `/fila` mostra somente pendentes, `/historico` somente
  publicadas; só o perfil revisor pode lê-los e o original é acessível
  somente enquanto pendente. Os testes passam comentários sintéticos:
  o módulo **não** sanitiza texto pessoal de operador equivocado. O
  revisor único fictício vê os dois alunos de teste; não equivale a ACL
  de atribuição/multi-revisor real. Alunos veem somente seus próprios
  recibos e devolutivas, nunca fila, histórico de revisão ou originais.
  Sem nota, OCR, IA, e-mail ou credencial real.
- Um teste com 100 Continue demonstra que o cabeçalho da requisição antiga
  pode ser admitido e seu corpo chegar só depois do logout/troca de conta.
  Antes do patch, envio, publicação, consulta e original retornaram
  respectivamente 201/200/200/200 embora a sessão já tivesse sido revogada.
  Agora a sessão é reconfirmada após todo await de leitura do corpo, antes
  de acessar/mutar os registros; os quatro cenários retornam 401, sem efeito.
  O titular ao entrar de novo vê somente o estado confirmado. Um documento
  ou devolutiva entregue antes da revogação não pode ser recolhido.
- Não é login, storage, leitura cross-device ou Redação de produção. O
  entrypoint real do Prepara não importa esta bancada: permanece textarea
  local até o Astra integrar um contrato isolado e testado. Não pendurar
  estas rotas no servidor público, nem expor uma porta/segredos de fixture.

Para produto: adaptar identidade real e autorização revogável, atribuir
revisor por envio, guardar bytes em armazenamento privado com quarentena,
validar tamanho/tipo/conteúdo, prazo de retenção/retirada, logs sem PII,
persistência transacional entre instâncias, revisões de mídia e perda de
resposta, depois browser com duas contas/dispositivos. Não reaproveitar os
perfis fictícios como identidades, não abrir upload/recebimento real para
"testar". A antiga UI/overlay A4/A5 possui outro contrato e ainda exige
reconciliação, não há migração automática. Nenhuma ação externa ou
publicação foi feita.

## Leituras mínimas em duas camadas (somente fixture)

O servidor loopback isolado oferece GET `/api/redacao/resumo` e
`/api/redacao/ultima-devolutiva` para aluno admitido pelo cookie de teste,
com no-store e sem receber titular/geração do corpo, query ou header.
A Home futura não deve usar o GET /status legado, que contém itens de
redação da própria conta. A projeção de resumo só executa SELECT EXISTS
sobre o estado privado e retorna `{redacao:{estado}}`: `sem_envio`,
`aguardando_revisao`, `devolutiva_disponivel` (publicada prevalece sobre
pendência). Ausência de autoridade, falha de leitura ou DTO inconclusivo
é `indisponivel`, não prova de que não há envio. Não há marca de leitura
nem contagem, data, recibo, texto, arquivo ou lançamento de atividade.

A consulta explícita da última devolutiva seleciona apenas
`criterio,comentario` de uma publicação do titular, por instante e
desempate interno estável; sem id/timestamp no DTO ou promessa de "nova".
Sem publicação, devolve somente `{estado}`. Não lê arquivo original.
Revisor recebe 404 nessas duas rotas, outro perfil/sessão não recebe dados.
As consultas não mudam recibos, fila, histórico ou status. O servidor
continua rejeitando query arbitrária e o módulo não monta UI/site real.

O adaptador puro `motor/redacao-p0-leitura.mjs` exige
`modo:'somente-fixture-leitura-redacao-p0-v1'`, transporte de leitura
do fixture e callback confiável de contexto sintético atual
`{perfil:'aluno',titular:'alunoA'|'alunoB',geracao:UUID-v4}`. A geração
deve ser nova a cada admissão, troca e relogin; o adaptador não autentica,
não emite/recupera tokens nem lê cookies ou storage. Não criar esse
contexto com valores vindos de usuário/body/query. O transporte só recebe
o seletor da leitura (não a identidade ou geração), usa a sessão de
homologação de sua montagem e não recorre a /status. Cada resposta é
validada por whitelist de campos e copiada sem dados adicionais.

As saídas internas são `{situacao:'ok'|'indisponivel',dados:DTO}` para
leitura atual, ou `{situacao:'descartada',dados:null}` para geração
substituída ou consulta anterior à mais recente da mesma camada. O
consumidor futuro deve simplesmente ignorar a saída descartada, sem
sobrepor a visão da nova conta; independente disso, a interface limpa
dados renderizados da conta anterior ao trocar de contexto. Resumo e
devolutiva têm ordens independentes. Comentário é texto opaco, nunca
HTML. O adaptador é testado também com HTTP fixture real e atraso
controlado de resposta já recebida de A após troca para B; isso não
constitui prova de integração na UI, login ou host reais.

Sem importação por app.js/index, sem alteração de Planner/Evolução,
V20 ou identidade do piloto, sem migração do texto do visitante.
Prova executável: `node --test tests/redacao-p0-leitura.test.mjs`
(cinco novos testes), além dos 14 anteriores do servidor.

## Retirada lógica do próprio registro ativo (somente fixture)

Porta a semântica revisada de Prepara-P0-Retirada-Manual-Fixture.zip
(SHA-256 a815a39e7d7e932b9838f67e26de7ce55aafc6a989a62b3e10a8568b5b97dc6f)
para o **SQLite em memória** deste P0. Não importa D1, R2, migrações ou
autoridade de outra hospedagem. Requer o modo de fixture existente.

- POST `/api/redacao/retirar` recebe exatamente
  `{operacaoEnvio,operacaoRetirada}` (dois UUIDs v4).
  Somente a sessão aluno própria, reconfirmada depois de ler o corpo.
  A montagem de teste preserva a operação original do envio; um
  produto futuro deve provar o alvo e essa associação, não adivinhar
  pelo recibo/conta ou pelo texto. Mesmo par de operações repete prova.
- POST `/api/redacao/consultar-retirada` recebe exatamente
  `{operacaoRetirada}`. Após perda da resposta, consulte a mesma
  operação: não crie outro pedido nem repita ação por falta de
  confirmação. A sessão deve continuar autorizada. A resposta 200
  `{estado:'removida_no_registro_ativo',comprovante}` é emitida só
  depois da transação da retirada confirmada. Novo pedido para alvo
  inexistente/retirado ou estrangeiro retorna 404 sem prova alheia,
  mesma chave com outro envio retorna 409. Erros não revelam marca.
- A marca mínima guarda titular pseudônimo, IDs operacionais de
  envio/retirada e revisão se houver, e comprovante. Não contém
  recibo antigo, arquivo, formato, texto, critério, comentário,
  nota, timestamp ou URL. O gatilho apaga exatamente uma linha
  ativa no mesmo SQLite ou aborta a inserção. A marca não é editável
  ou removível por rotas/DML ordinária da bancada: o gatilho anterior
  a INSERT também recusa colisão de cada chave única, inclusive
  INSERT OR REPLACE com recursive_triggers desligado. Isso não
  impede intervenção de administrador privilegiado, DDL ou restore.
  Bloqueia
  reenvio da operação de envio retirada (409) e uso da mesma
  operação de revisão em outro recibo (409). Cota 32 inclui marcas,
  sem limpar automaticamente ou reativar.
- A fila, histórico, status, resumo e devolutiva explícita consultam
  somente registros ativos. Consulta/operação do recibo retirado,
  original do revisor e publicação tardia retornam 404. Retirar
  após logout/troca retorna 401, sem alteração; reautenticação
  permite nova intenção e consulta da prova própria. Mesmo ID de
  operação em alunos diferentes continua isolado.
- A prova refere-se exclusivamente à remoção **lógica da linha
  ativa**, não apagamento físico de memória, páginas de banco,
  réplicas, logs, downloads, backups ou de dados de outros alunos.
  O arquivo sintético fixo do laboratório é compartilhado por todos
  como exemplo; não apagar os dois arquivos-fixture do projeto.
  O processo encerra e perde tanto registros como marcas; não
  existe comprovação de restauração segura ou retenção em
  produção. Sem cenário de falha física de armazenamento após
  COMMIT, nenhum serviço remoto, D1/R2, upload real, consentimento
  ou direito de eliminação alegado. O roteiro prova retirada e
  replay no SQLite local, concorrência, sessão revogada e perda
  simulada do corpo da resposta.

Reproduzir adicionalmente `node --test tests/redacao-p0-retirada.test.mjs`.
O entrypoint real não usa essas rotas, e nenhuma interface foi alterada.

Um teste SQL isolado usa a DDL exata da fábrica com recursive_triggers=OFF
e prova as quatro colisões de REPLACE, UPDATE/DELETE e replay de envio/revisão.
Não abre o banco da aplicação nem expõe SQL por HTTP.
