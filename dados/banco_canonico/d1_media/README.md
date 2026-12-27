# Migração local de mídia por binding D1

Este utilitário recebe bytes já autorizados de um SQLite privado e os associa à mesma
base D1 **local** previamente importada, sem converter BLOB em literal hexadecimal SQL.
Não existe endpoint público, credencial, upload remoto ou R2. O teste usa somente PNG e SVG
sintéticos e o schema existente de questões/imagens.

Referências oficiais: [limites D1](https://developers.cloudflare.com/d1/platform/limits/)
(statement 100 KB; linha/BLOB/string 2.000.000 bytes), [Worker Binding API](https://developers.cloudflare.com/d1/worker-api/)
(ArrayBuffer → BLOB), [prepared statements](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)
e [persistência no desenvolvimento local](https://developers.cloudflare.com/d1/best-practices/local-development/).

O helper valida tipo, tamanho, SHA, FK via schema, gates privados e readback de cada
BLOB. Assume o conjunto de SVGs previamente classificado como seguro: não é sanitizador,
renderizador ou função de upload. Limite conservador de 1.950.000 bytes incluindo
metadados; ao ultrapassar, não migra. Replays individuais de conteúdo exatamente igual
são idempotentes, mas o runner exige uma base textual local sem imagens antes de iniciar.
Ele confere contagens, identidades, estrutura e vínculo com o snapshot antes de inserir
o primeiro byte. Não troque a configuração/estado para contornar divergência.

Teste sintético (Node 24, Miniflare/Esbuild instalados na toolchain; não precisa de conta):

```sh
node test-d1-media-bind.mjs <diretorio-com-schema.sql-e-schema_imagens.sql> <diretorio-da-toolchain>
```

Execução opcional, **somente após autorização**, com o snapshot que originou a importação
textual existente e a mesma configuração D1 local (arquivo JSON sem bindings extras).
O caminho persistente precisa apontar para o diretório `v3` já existente. O último
argumento é o package.json do projeto que contém a versão Wrangler instalada.
Não use configuração de produção, dados externos ou uma nova base. Guarde o
SQLite da origem e o diretório de estado fora do Git.

```sh
WRANGLER_SEND_METRICS=false CI=1 node migrate-local-existing-d1-images.mjs \
  --local-only <snapshot.sqlite3> <sha256-exato> <config-local.json> \
  <persist-to-existente/v3> <toolchain/package.json>
```

O runner para no primeiro erro e informa apenas contagens/motivo, nunca os bytes.
Se interrompido com escritas já confirmadas, não reexecutar automaticamente: preserve
o estado local e compare a situação antes de qualquer ação. Nota: isto comprova
a estratégia de migração local, não uma implantação remota nem autorização de publicação.
