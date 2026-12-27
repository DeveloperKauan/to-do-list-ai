# Cloudflare — qualificação local do caminho de persistência e conta (26/12/2026)

**Não é um deploy.** O pacote em `tests/cloudflare/` e o adaptador
`servidor/tentativas-do-fixture.mjs` são opt-in somente para fixtures
locais. Não importados por app, API de produção ou site. Foram usados
Wrangler 4.177.0, workerd 1.20261217.1 (2026-12-17), Miniflare
5.20261217.1, esbuild 0.28.2 e Node 24.24.0. O lockfile local reproduziu
a instalação sem scripts, sem modificar o projeto principal. Runtime
oficial local, sem credencial, autenticação de aluno real, tráfego
externo, objeto remoto, plano pago ou PII. Não há promessa de
persistência/latência, segurança ou cota do provedor em produção.

## Resultado concreto

1. Pré-voo fechado anterior (arquivo separado da Library
   Prepara-Workers-Free-Preflight-Fechado.zip, SHA-256
   c010b83218886ff7abd7157e8a979e25adf280b2125be9a23fdeb9236f2733ca):
   checagem do manifesto e quatro testes Node passaram. Wrangler
   `deploy --dry-run` com config fechada, sem binding/rota/preview,
   compilou 45,12 KiB (gzip 12,47 KiB), sem login/deploy. O bundle
   compilado (SHA-256
   c0e4bb640bdefff2e41b04a045097651a7f184c5612ad0d11c936a953c0909d0)
   rodou em workerd local: `/__qa/preflight` 200, estado fechado,
   banco/contas falsos; treino/redação/simulado 503; checkout,
   conta/webhook 404. Zero fetch externo. Não se ligou nenhum módulo
   desse pré-voo a uma sessão real.
2. D1 local no runtime oficial: a migração sintética A3 do arquivo
   separado Prepara-A3-Conta-Bancada-Integrada-Migracao.zip
   (SHA-256
   dd9d64c52a83040ac671bbb5f6fc6831ce8abf9ec068a04782e9ecef26a80104)
   passou a checagem do schema exato, dez objetos previstos. A3
   antigo recusou uma segunda sessão vigente do mesmo titular pelo
   índice único, enquanto B foi aceito; **não é cross-device**.
   No canary D1, INSERT + UPDATE que afeta zero linhas foi
   confirmado em batch (changes=0 para o UPDATE, INSERT preservado).
   Uma falha CHECK reverteu todo o batch. BEGIN foi recusado;
   com `withSession('first-primary')` a leitura local confirmou o
   registro. D1 assíncrono não implementa o contrato de callback
   síncrono do escritor atual. Não transformar zero linhas em
   rollback automático nem usar D1 como fallback transparente.
3. SQLite-backed Durable Object local: no canary de tabela com
   índice, INSERT retornou rowsWritten=3 e SELECT changes()=1.
   UPDATE sem alvo retornou changes=0. O núcleo precisa da segunda
   métrica, não da contagem de custo. `transactionSync` reverteu
   a escrita quando o callback lançou exceção; sqlite_master e
   PRAGMA table_info permitem conferir a DDL. A forma antiga de
   `durableObjectsPersist` no conversor de opções V4 não preservou
   dados entre instâncias Miniflare V5. Usando o recurso de
   persistência V5 explícito e nome fixo de Worker, o reinício
   local preservou o mesmo registro. Não mascarar a falha anterior.
4. A fixture DO usa a DDL armazenada exata extraída do writer Node
   em banco **vazio** (blob f464ce69…, núcleo
   154a58ccf389d3a144387c5770ffc088add37ae3) e monta
   `criarOperacoesTentativas` sem reescrevê-lo. Cria namespace
   exclusivo só quando vazio, com marca de fixture e três dispositivos
   sintéticos. Reabertura exige os esquemas exatos; objeto divergente
   é recusado sem completar/migrar. O wrapper drena todo cursor
   sincronamente, usa changes() para run, e cerca leitura/mutação
   com o estado de sessão sintético na mesma transação SQLite.
   Duas admissões fixas A1/A2 do mesmo titular e B1 separado:
   A2 retoma o mesmo treino; pedidos concorrentes de abertura dão
   abertura+replay com mesmo recibo; B conhece o ID, mas não lê/abre
   A; cálculo com evento propositalmente inválido reverte integralmente
   resposta e avanço; pulo e motivo preservados; revogar A1 no
   primário impede leitura e escrita dele, A2 continua sem criar
   segundo ledger; B inicia sessão própria mesmo usando identificador
   de operação igual ao de A; reiniciar runtime local preserva a
   sessão, revogação e progresso. Nenhuma questão oficial ou
   pontuação real foi usada. O Worker externo responde sempre 404;
   só o driver local usa namespace DO e cenários fixos sem corpo,
   credencial, titular ou operação vindos de um cliente.

## Reprodução local (isolada do projeto principal)

Na pasta `tests/cloudflare`, com Node compatível (Wrangler requer
Node >=22.19), execute:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run qa
```

A instalação é local à pasta de QA; não usar pacote global, conta
Cloudflare, projeto remoto ou caminho de armazenamento de produção.
O package-lock tem versões exatas e integridade. Os testes
`d1-runtime.qa.mjs` e `tentativas-do-runtime.qa.mjs` executam via
Miniflare 5/workerd oficial, `cf:false`, telemetria desativada,
outbound bloqueado, somente dados sintéticos. São opt-in e não
fazem parte do glob comum da suíte sem dependências. O converter
oficial V4→V5 é usado para o payload do worker; persistência
local V5 é **resourcePersistencePath** em uma pasta temporária
própria, com limpeza após o teste. O teste recompila a entrada
fixture e abre duas instâncias de runtime com o mesmo armazenamento
local; não simula PITR do provedor. Dois testes físicos passaram,
incluindo a instalação reproduzida pelo lockfile. Nenhuma dependência
foi adicionada ao package do app.

## Limites e caminho para produção

O SQLite local de Node não roda em D1 por mera flag: D1 exige
contrato assíncrono de statements/batch com guardas e transações
próprias. Se D1 for escolhido para o ledger de progresso, requer
outro escritor assíncrono e provas de atomicidade/replay/revisão
equivalentes; a A3 antiga não serve para dois dispositivos. O
candidato que reutiliza o núcleo canônico agora foi demonstrado
no runtime DO local, não em D1 e não no host.

A próxima etapa real exige **um** Worker de entrada HTTPS autorizado
com identidade oficial e verificação server-side; o caminho direto
da autoridade (sem pressupor propagação de sessão por Assets/Service
Binding). Gerar contexto estável de titular e dispositivos a partir
do provedor validado, com concessão, geração, revogação e readback
primário; comunicar ao DO por capacidade de servidor vinculada ao
titular, nunca confiar em IDs vindos de body, query, cookies de
prévia ou headers sem verificação. A própria autorização revogável
de dispositivo deve ser conferida no mesmo primário que o escritor.
A fixture NÃO implementa esse provedor, emissão de sessão, reativação
de dispositivo, segredo, CSRF, recuperação de conta, persistência da
preferência, adoção real do convidado ou UI de sincronização. Não
reusar o nome/papel do dispositivo sintético em produção.

D1 pode ser uma base separada para material/catálogo/leituras que não
precisam participar do commit do progresso. Não fazer transação falsa
entre D1 e DO ou tomar uma réplica como segunda autoridade. Se a
identidade persistir em outra base, é necessário um protocolo
verificável de fence/revogação; não assumir atomicidade
cross-store. A API Node com HMAC/HTTP não ganha automaticamente um
entrypoint Worker por estes testes. A Redação, pagamento e acervo real
continuam gates independentes.

## Canary e reversão de menor superfície (futuro, sem agir agora)

1. Conservar o piloto convidado e a prévia estável separados. Depois
   de escolher o projeto/host autorizado, preparar primeiro **novo**
   ambiente fechado de homologação com nome/audiência explícitos,
   versão registrada, sem route/domínio público, sem dados reais e
   sem cópia de SQLite vivo. Não promover worker legado nem trocar
   produção pelo nome da branch. Compilar com dry-run antes de
   qualquer deployment; não retirar o dry-run para testar local.
2. Se e só se uma autorização de implantação futura permitir criar
   binding/namespace isolado, usar classe SQLite nova e migração
   própria no ambiente de QA, não reutilizar banco/DO do usuário.
   Conferir conta, plano, limites, identidade e IDs sem compartilhar
   token em chat. Aguardar evidência da mesma autoridade armazenando
   operações e dispositivos, sem fallback simulado.
3. Canary obrigatório no ambiente escolhido: versão/URL HTTPS
   exatas, endpoint de saúde sem dados, hostname errado e identidade
   inválida negados, A1/A2 reais de QA no mesmo titular e B isolado,
   replay após resposta perdida, disputa, revoke A1 sem A2, releitura
   primária após reload, restart, preferência separada e erro/rollback.
   Não ativar aluno real, consentimento, pagamento ou upload enquanto
   esses sinais e revisão de dados/privacidade estiverem pendentes.
4. Reversão: parar tráfico do novo canary e preservar a versão estável;
   se houver roteamento autorizado, restaurar apenas a versão anterior
   verificada do novo projeto. Reverter código não restaura dados
   automaticamente. Migrações DO e rollback de dados exigem estratégia
   de backup/PITR/restauração separada comprovada, sem comando
   destrutivo no vivo. Canary isolado descartável pode ser recriado
   sem afetar qualquer dado do aluno. Sem prova de backup/rollback
   real não chamar a implantação de pronta.
5. Só depois, ampliar lote/usuários por aprovação expressa com
   monitoramento, erros reduzidos e garantia de dados. Não há
   configuração nem tarefa humana necessária para os testes locais
   já concluídos.

Fontes oficiais consultadas: [SQLite Durable Object Storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/),
[D1 Database API](https://developers.cloudflare.com/d1/worker-api/d1-database/),
[Miniflare local](https://developers.cloudflare.com/workers/testing/miniflare/get-started/),
[desenvolvimento local](https://developers.cloudflare.com/workers/local-development/),
[SQL D1](https://developers.cloudflare.com/d1/sql-api/sql-statements/).
