# Prepara — composição de conta em ambiente privado de homologação

## Estado e escopo

Worker candidato para QA isolada, não lançamento de login público. Prova reproduzível em workerd local. Nenhum deploy, cadastro, conta Cloudflare, aluno, domínio, redação, questão oficial ou pagamento envolvido. O projeto distribuído fecha workers.dev, preview_urls e rotas; não contém assets. O Worker público de convidado fica separado. Criar uma rota ou namespace remoto não é parte deste lote.

A verificação de identidade é idêntica à da entrega Prepara-Cloudflare-Conta-QA-privada-v1 (SHA256 cd5a8b0f9f7341801a4129a6ce021a1d0d29f14d795144b9235fafc69b968bd7). O writer de tentativas, de df9eea5782a45b6fe75b262aae207613cbe3caab645d0ded1a63d46aab1d7329, é a cópia byte a byte do código canônico candidato; o adaptador antigo de três dispositivos fixos não é promovido. Os cinco objetos SQL canônicos vêm da definição do adaptador anterior, sem deixar de verificar os dois objetos SQL novos. Não editar, reaproveitar ou migrar qualquer instância anterior.

## Contrato de rota privado

POST vazio apenas, mesmo Origin da API HTTPS, header X-Prepara-Check: qa-progress-v1. O Worker verifica JWT do Access e dois subjects de QA fixados. Não aceita seleção de titular pelo visitante e não repassa JWT, email ou cookie à API DO; deriva HMAC de issuer + subject e seleciona DO por essa referência. O próprio DO fixa a referência, checa a estrutura SQL exata e não expõe HTTP direto. A primeira admissão legítima cria a autoridade e os dados de ledger na mesma transação. Uma leitura sem grant válido não inicializa a autoridade.

- /_qa/conta/admit: concessão opaca de 32 bytes aleatórios. Apenas seu digest SHA256 fica no DO. Cookie __Host-prepara-qa-grant, HttpOnly+Secure+SameSite=Strict, Path=/, validade de 15 min. Repetição com cookie vigente não cria outra concessão, e estados revogados/expirados não são reaproveitados.
- /_qa/conta/start e /_qa/conta/resume: caminho fixo de dois itens inteiramente sintéticos. A resposta contém status, treino, posição, resumo, recibo (quando aplicável), mas não titular nem grant.
- /_qa/conta/open: headers X-Prepara-Train e X-Prepara-Position (0 ou 1).
- /_qa/conta/skip: mesmos headers e X-Prepara-Receipt; writer valida vínculo e controla replay. Pular não registra resposta, não pontua e não avança duas vezes na mesma operação.
- /_qa/conta/revoke: revoga exatamente a própria concessão na transação primária, após autenticação; retorno 204 limpa o cookie. Não encerra a outra concessão. Não redefine a sessão do provedor.

Todas as respostas não armazenáveis em cache. Não há fallback D1, KV, browser, Service Binding ou SQLite local tradicional. O writer canônico recebe a única autoridade síncrona; leitura e escrita checam o digest, validade, revogação e owner dentro da fronteira SQL aplicada pelo mesmo DO. Qualquer erro de storage/schema/sync é 503, não confirmação. O retry após resposta de abertura/pulo perdida consulta ou repete a operação canônica idempotente. Não existe scoring ou seleção de prova real.

## Validação executada (26/12/2026)

- Node 24; lock com JOSE 6.3.1, esbuild 0.28.2, Miniflare 5.20261217.1, Workerd 1.20261217.1 e Wrangler 4.177.0.
- Teste de integração em Workerd/SQLite DO real LOCAL. Chaves RSA/HMAC e IDs gerados efemeramente. A busca de certificado oficial é interceptada pelo único responder sintético local (essa camada não verifica assinatura de um token real emitido por uma organização Cloudflare). O endpoint se manteve fechado sem configuração, sem JWT, com assinatura/subject/audience errados, origem/corpo/query/método errados ou cookie inválido/duplicado/de outro titular. A identidade validada sem grant não autorizou operações.
- A1/A2 são concessões distintas, ativadas por tokens distintos do mesmo subject. B tem o mesmo email de exemplo e outro subject/DO; vê somente B. Abertura com resposta descartada, retomada e replay geram um único recibo. A revogação A1 é mantida após restart; A2 segue e B não avança; pulo repetido mantém um único pulo e zero erros.
- Inspeção de arquivos SQL descartáveis após dispose: dois DOs distintos com owner HMAC esperado, apenas hashes das concessões, duas linhas A com marca de revogação correta, B separado, uma etapa pulo A e nenhuma resposta/correção/evento. Contraprovas alteram exclusivamente esses arquivos sintéticos enquanto parados: tabela extra A provoca 503 sem auto-reparo, grant B expirado provoca 403; os cursores permanecem inalterados após um segundo restart. Não existe essa via de alteração no bundle.
- Zero egress real; nenhuma busca JWKS recebeu credenciais. Wrangler dry-run OK: 73,05 KiB, gzip 19,33 KiB, único binding DO de QA. Nenhum recurso criado.
- A prova de rotação do JWKS é do pacote anterior (mesmo módulo), não é repetida aqui.

Executar com dependências fixadas pelo lock: npm test; npm run preflight. Dry-run apenas. Nenhuma configuração pessoal ou segredo é necessário para o teste. A instalação de dependências só é necessária se o toolchain local não estiver disponível; não instalar automaticamente.

## Limites e próximos gates

1. Cookie é bearer, não vínculo criptográfico ao hardware. A1 com o segredo copiado de A2 pode representar A2; não chamar cookie de identidade do dispositivo físico. A separação A/B é ancorada por issuer+subject e namespace distinto. Revogação do Access e revogação local são coisas diferentes; não há promessa de revogação instantânea do provedor.
2. Uma admissão sem cookie que perde a resposta pode criar grant órfão; não existe chave de idempotência de bootstrap nem recuperação/rotação integrada. Para QA, oito emissões totais por titular, sem reciclagem, sem remoção e sem mudança de autoridade. O limite exige instância QA nova se esgotar. Isso não é política de sessão pública nem uma migração de dados.
3. Sem integração de frontend, login de consumidor, resposta real, cálculo TRI, uploads, cobrança ou persistência de Planner. O fluxo sintético não prova produção, escala ou disponibilidade. A proteção depende também de Access no host da API, durabilidade primária, workers_dev e previews efetivamente fechados. storage.sync() confirma localmente, não substitui teste hospedado nem recuperação de commits.
4. Antes de teste hospedado: autorizar especificamente namespace e duas pessoas de QA; manter host/política/route separados de site público; configurar secrets oficiais, não enviar em chat. Confirmar configurações efetivas. A configuração esperada de identidade é explicada na entrega anterior. Não alterar HMAC, schema tag ou classe sem plano de migração. O dry-run não é permissão para executar o deploy.
5. Executar A1/A2/B1 em browsers reais autorizados, assegurar positive proof de identity+primária, cookies, isolamento, perda/retomada, revogação, fechamento de rotas e ausência de dados reais. Validar a experiência e estratégia de recuperação/admissão antes de escolher identidade pública de consumidor. Nenhuma publicação de questões ou correção é habilitada por esta prova.

Fontes oficiais: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/ ; https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ ; https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/ .
