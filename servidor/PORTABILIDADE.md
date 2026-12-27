# Portabilidade do escritor local (pré-integração, 25/12/2026)

Este recorte só separa a abertura de SQLite do núcleo canônico de operações.
O Node continua usando a mesma DDL, arquivo privado, transações e SQL. Não há
nova API, armazenamento remoto, mudança de HMAC, migração de registros,
login, criação de serviços, publicação ou compatibilidade Cloudflare comprovada.
O piloto convidado estático continua separado.

## Contrato interno de armazenamento

`criarOperacoesTentativas` recebe dependências privadas, nunca dados de request:

- `preparar(sql)`: sempre o SQL fixo do núcleo; `get(...args)` devolve uma
  linha ou `undefined`, `all(...args)` devolve array denso materializado e
  `run(...args)` devolve `{changes}` com o número exato de linhas diretamente
  afetadas. Não usar número de linhas faturáveis ou escritas auxiliares.
- `atomico(acao)` / `leitura(acao)`: callbacks síncronos, fotografia de uma
  mesma autoridade, transações não aninhadas, resultado só depois de
  conclusão, rollback integral se o callback falhar. A correção é avaliada
  na mesma transação que marca o terminal.
- `novoId()`: UUID v4 gerado pelo servidor; `fechar()`: ciclo de vida do
  executor. `treino` é opt-in; `motivoPuloDisponivel` só pode ser verdadeiro
  depois de conferir a estrutura e a restrição canônicas. Não onerar,
  alterar ou completar schema legado silenciosamente.

O adaptador Node preserva a verificação POSIX e o SQLite local. A API continua
derivando o titular pelo mesmo HMAC; não há mudança no recibo, no replay ou
nos eventos. O núcleo não abre banco e não importa `node:sqlite` ou `node:fs`.
A prova física de paridade usa a suíte Node completa e os drivers Chromium
já existentes, sem trocar a interface ou autorizar uma fixture.

## Caminho de hospedagem

Workers não executa este backend Node diretamente: `node:sqlite` é um stub
e o sistema de arquivos virtual local não persiste entre requisições.
`node:http` tem adaptador, mas isso não resolve a durabilidade. D1 é assíncrono
e oferece transações por batch, sem `BEGIN/COMMIT` do Node; um UPDATE que
afeta zero linhas não aborta o batch. Portanto não ligar o writer síncrono
a uma interface D1 que simule chamadas locais.

Uma alternativa dentro do mesmo provedor e plano Free é um SQLite-backed
Durable Object: SQL síncrono por `ctx.storage.sql.exec` e transações via
`ctx.storage.transactionSync`. É candidato mais próximo do núcleo atual;
ainda exige adaptador e validação no workerd nativo. O número `rowsWritten`
conta escritas de índices e não substitui `changes`. Verificar com um mecanismo
direto de contagem de linhas afetadas (por exemplo, RETURNING, se suportado
e comprovado) antes de ligar qualquer escrita. Não afrouxar a checagem DDL
se o provedor não suportar as consultas de metadados existentes.
Não usar `allowUnconfirmed`; provar confirmação durável e reread do mesmo
objeto primário. Não misturar D1, SQLite virtual e Durable Object como três
autoridades de progresso.

Um futuro projeto QA, separado e sem URL pública, precisará de uma classe
SQLite nova, binding explícito e migração `new_sqlite_classes`; a migração
de schema deve ser versionada e testada no objeto de QA, nunca aplicar
ao ambiente de produção. Sem classe/adaptador validado, este projeto não
fornece manifesto de deploy executável. O preflight fechado antigo não
autoriza adicionar bindings, dados, identidade ou rota. Render Free
também perde arquivos SQLite locais ao dormir/reiniciar e não é solução
de sincronização persistente. Uma VM com volume persistente é outra opção,
mas não foi provisionada.

## Aceite obrigatório antes de liberar as contas

1. Runtime oficial local: carregar a DDL exata em SQLite-backed DO novo;
   verificar STRICT/CHECK, metadados, recusa de schema incompatível,
   cursor consumido sincronamente e mudança de zero/uma linha em tabela
   indexada. Exercitar callback com exceção, rollback, retry, disputa,
   revogação no intervalo e reabertura. Nenhum ato remoto autorizado.
2. Instância QA isolada com identidade oficial server-side, UUID estável,
   geração/revogação por dispositivo e segredo HMAC estável injetado pelo
   provedor. A autoridade efetiva não deve depender de um header do
   visitante. Cloudflare Access não propaga contexto via Service Binding
   ou Static Assets; se escolhida, validar o Worker de entrada direto
   (sem Assets) e roteamento de mesma origem para UI/API. Nunca usar
   identidade sintética como login real. Não trafegar token em URL/log.
3. Provar, na mesma autoridade primária persistente, conta A com dispositivos
   A1/A2 (progresso/recibo iguais), conta B isolada (mesmo código de operação,
   nenhum vazamento), pausa/reload, resposta perdida depois de commit e
   replay, escrita concorrente e logout/revogação sem perder outro
   dispositivo. Não ativar a conta antes dessa prova.
4. Adoção do convidado exige concessão de origem vinculada e consumo/CAS
   atômicos, confirmação por readback, preferência separada do ledger.
   Marcações autorais locais não são tentativas oficiais. Redação manual,
   mídia, papéis de revisor, retenção/exclusão e backup são fronteiras
   independentes. Autenticação, revisão humana e privacidade ainda são gates.

Fontes oficiais (consultadas em 25/12/2026):
- https://developers.cloudflare.com/workers/configuration/compatibility-flags/#enable-nodesqlite-module
- https://developers.cloudflare.com/workers/runtime-apis/nodejs/fs/
- https://developers.cloudflare.com/d1/worker-api/d1-database/
- https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/
- https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- https://render.com/docs/free
