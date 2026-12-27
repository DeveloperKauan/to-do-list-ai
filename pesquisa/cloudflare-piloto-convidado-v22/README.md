# Publicar o piloto convidado no Workers Free

O pacote V22 serve arquivos estáticos e salva o progresso no navegador. **Nenhum segredo de aplicação ou banco remoto é necessário.** O repositório contém o manifesto e o verificador. A pasta `dist/` vem da release selada V22.

Na raiz do repositório, use Bash, Node 24 e Wrangler 4.177.0. Se necessário, instale a versão do lock com `npm ci --prefix tests/cloudflare`. Defina `RELEASE` como o caminho absoluto da pasta extraída que contém `dist/`, `wrangler.jsonc` e `SHA256SUMS`.

```bash
export PATH="$PWD/tests/cloudflare/node_modules/.bin:$PATH"
export WRANGLER_SEND_METRICS=false
PILOTO="$PWD/pesquisa/cloudflare-piloto-convidado-v22"
(
  set -eu
  cd "${RELEASE:?Defina RELEASE}"
  cmp "$PILOTO/SHA256SUMS" SHA256SUMS
  sha256sum --quiet --check SHA256SUMS
  test -z "$(find dist -type l -print -quit)"
  test "$(find dist -type f | wc -l)" -eq 41
  wrangler deploy --dry-run --config wrangler.jsonc
)
```

Prossiga somente se o comando terminar sem erro e indicar `No bindings found`. Os 41 arquivos incluem `_headers`. Confira no painel o plano Free, o subdomínio workers.dev e a disponibilidade do nome `prepara-convidado-v22-cacc60f`. Pare se exigir upgrade ou se o nome já estiver ocupado.

Somente o proprietário, após autorizar a publicação pública, executa estes comandos no mesmo terminal. O login interativo do Wrangler dispensa token manual. Confira a conta indicada por `whoami` antes do último comando.

```bash
wrangler login
wrangler whoami
(cd "$RELEASE" && wrangler deploy --config wrangler.jsonc)
```

Depois, defina `ORIGIN` com a origem HTTPS retornada, sem barra final. Execute o aceite HTTP e faça a verificação manual de retomada indicada em [ANTES-DE-PUBLICAR.txt](ANTES-DE-PUBLICAR.txt). Para retirar o piloto, desative o endereço workers.dev desse Worker no painel.

```bash
python3 "$PILOTO/check_hosted_v2.py" --manifest "$PILOTO/SHA256SUMS" --origin "$ORIGIN"
```

## D1 local da jornada

Na raiz do repositório, com o mesmo PATH, valide as duas tabelas em diretório temporário. O comando reutiliza o esquema do servidor. O binding `QA_D1` fica somente na configuração local, fora do pacote público. Não use `--remote`.

```bash
DIR_D1=$(mktemp -d)
SQL=$(node --input-type=module -e 'import {esquemaSincronizacaoFixture as ddl} from "./servidor/sincronizacao-jornada-fixture.mjs"; console.log(ddl.join(";")+";")')
wrangler d1 execute QA_D1 --config tests/cloudflare/wrangler.d1-local.jsonc --local --persist-to "$DIR_D1" --command "$SQL"
wrangler d1 execute QA_D1 --config tests/cloudflare/wrangler.d1-local.jsonc --local --persist-to "$DIR_D1" --command "SELECT name FROM sqlite_schema WHERE type='table' AND name LIKE 'qa_jornada_%' ORDER BY name"
```

A consulta deve listar `qa_jornada_origem` e `qa_jornada_sessao`. A configuração local não contém ID de banco ou entrada publicável.

**A sincronização hospedada ainda depende de código.** Falta um handler de Worker autenticado que receba o binding D1 e valide titular, sessão, origem e consentimento. A implementação em `servidor/sincronizacao-jornada-fixture.mjs` é de bancada. Quando houver essa entrada, o proprietário deverá associar o UUID do D1 em `database_id` na configuração do Worker correspondente. O UUID é um identificador. Criar o banco agora não conecta o piloto.

O [Worker de conta QA](../cloudflare-conta-admissao-saida-qa-v2-3/README.md) usa Durable Objects e permanece fechado. Somente para essa QA privada, a configuração prevê `ACCOUNT_ENV=prepara-qa-privada-v1`, `ACCESS_TEAM`, `ACCESS_AUD` e `QA_ORIGIN`. Guarde `QA_SUBJECTS` (dois UUIDs separados por vírgula), `PARTITION_KEY` e `QA_BOOTSTRAP_KEY` como segredos desse Worker. As duas chaves devem ser distintas, cada uma com 64 dígitos hexadecimais minúsculos. Mantenha esses valores fora da V22 e do Git.
