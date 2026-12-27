# Prepara — importação mínima SQLite → D1 (somente teste local)
Verificação em 27/12/2026. Nenhum banco remoto, conta, bucket, token, login ou corpus real foi usado. O SQLite canônico continua sendo a fonte local; não criar um segundo banco editorial.

## Procedimento
1. Use um snapshot privado **selado**, autorizado e sem escritor concorrente. Preserve o original. O D1 não aceita upload da base .sqlite3 binária, precisa de SQL. O exportador local a seguir foi testado: `export_d1_sql_min.py`. Ele lê em modo RO, preserva DDL/STRICT, índices, views, gatilhos, NULL/texto e CHECK gates, ordena pais antes dos filhos, não emite BEGIN/COMMIT, não desliga FK, recusa autoridade atual incompatível e omite somente associações históricas cuja representação diverge da atual (com contagem explícita, mantidas no snapshot original) e não trunca valores acima do teto de statement. Não transfere bytes de imagem: cria a tabela de imagens vazia e conserva as referências existentes. É preciso ocultar mídia não disponível, nunca interpretar essa ausência como questão completa.
2. Execute apenas localmente, em pasta privada e destino novo. Exemplos de comandos (substitua caminhos, sem usar credenciais de produção):
```sh
umask 077
python export_d1_sql_min.py /caminho/snapshot-selado.sqlite3 ./snapshot-local.sql
# config local sintético, sem ID de recurso real
# wrangler.local.jsonc:
# {"name":"prepara-local","compatibility_date":"2026-12-27","d1_databases":[{"binding":"DB","database_name":"prepara-local","database_id":"00000000-0000-0000-0000-000000000001"}]}
WRANGLER_SEND_METRICS=false ./node_modules/.bin/wrangler d1 execute DB --config ./wrangler.local.jsonc --local --persist-to ./estado-local-novo --file ./snapshot-local.sql
WRANGLER_SEND_METRICS=false ./node_modules/.bin/wrangler d1 execute DB --config ./wrangler.local.jsonc --local --persist-to ./estado-local-novo --command "PRAGMA foreign_key_check"
WRANGLER_SEND_METRICS=false ./node_modules/.bin/wrangler d1 execute DB --config ./wrangler.local.jsonc --local --persist-to ./estado-local-novo --command "SELECT count(*) AS n,sum(publicado+treino+pontuavel+qa_liberacao) AS gates FROM questoes"
```
3. Antes de importar, confira capacidade e escopo autorizado. Compare contagem por tabela, faltas esperadas de BLOB, gates zero, foreign_key_check vazio e leituras dos casos representativos. A saída SQL é criada com permissões 0600 e contém dados privados se o snapshot for real; mantenha 0600, fora de GitHub, Static Assets e qualquer publicação. A configuração sintética não é recurso de produção. Nenhum comando remoto faz parte deste procedimento. Quando o usuário autorizar a futura implantação, o armazenamento/controle de leitura privada, direitos de uso, segregação de respostas e acessibilidade de mídia ainda exigirão validação. Se media for transferida posteriormente para R2, usar bucket privado e vínculo servidor autorizado; não existe essa transferência aqui.

## Limites e prova de execução
Cloudflare D1 Free: 500 MB por database, 5 GB no total da conta, 10 bancos, 5 milhões rows read / dia, 100 mil rows written / dia, 2.000.000 bytes por string/BLOB/linha e 100.000 bytes por SQL statement. O limite de um arquivo SQL de importação em massa (5 GiB) não aumenta o limite do database Free nem o tamanho de cada statement. Imagens grandes em SQL hex duplicam seu tamanho; por isso manter BLOBs locais neste procedimento mínimo. O snapshot privado anterior tinha 196 imagens, com máximo declarado 308.061B; estimativa conservadora de 119 statements com hex + margem de 1.024B ultrapassando 100KB. Não medimos nem exportamos payloads do corpus.
Documentação oficial consultada:
- https://developers.cloudflare.com/d1/best-practices/import-export-data/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/sql-api/foreign-keys/
- https://developers.cloudflare.com/d1/sql-api/sql-statements/
- https://developers.cloudflare.com/d1/cli-commands/

Teste exclusivamente sintético com Wrangler 4.177.0 (instalado no projeto). Importou 1 prova interna, 4 questões, 10 alternativas, 1 alínea, 1 fonte, 2 respostas de autoridades distintas, 0 imagens (1 BLOB sintético omitido). 7 tabelas STRICT, FK sem violação, texto Unicode/aspas simples/quebra de linha preservado. Quatro contraprovas rejeitadas especificamente por CHECK de gate, FK órfã, gatilho de autoridade de resposta incompatível e tipo INTEGER inválido; leitura física RO posterior confirmou contagens, gates e integridade SQLite inalteradas. Não foi executado o SQL do corpus real e não houve remote deploy/login/recurso.

Evidência SHA256 do fixture.sql sintético: 09a433eb2a99de16cb4be75139aaa98b0eb70505a5a741002d02c9b9a05193ca. check.json: 46c7b602166ec71fe4688a99caffc9e16fd8aa62adfcfc322601d40087ef7716. fk.json: fc456e0f54e14096015866a2238d62e3a3bfa6ea1bfbf1ead743a657b3e9a2c3. tables.json: be3e12b4ab5d8f58d0db0b21e806211cfa915ae6d7f020508e996a79a4aab694.

Verificação adicional da exportação local: um cenário sintético com letra publicada histórica após mudança de representação omite apenas essa associação, preserva a resposta atual, e confirma integridade e modo 0600 após reimportação SQLite. A prova no Wrangler anterior não incluía essa variante histórica.
