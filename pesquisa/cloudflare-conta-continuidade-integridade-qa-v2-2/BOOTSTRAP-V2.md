# Prepara — admissão recuperável em QA privada, versão 2

Candidato separado, sem deploy e sem integração de frontend. Os módulos access.mjs e tentativas-operacoes.mjs são cópias byte a byte dos pinos anteriores. O novo modo e o novo nome de classe DO NÃO migram, substituem ou vinculam instâncias anteriores. Workers.dev, previews e rotas permanecem fechados. Não há dados ou usuários reais.

## Problema resolvido

Na v1, cada pedido admit sem cookie gerava uma concessão nova. Se a resposta que carregava o Set-Cookie se perdesse após a gravação, a próxima tentativa consumiria outro slot. A v2 recupera a mesma concessão, mesmo depois de reiniciar o Worker, desde que a chave privada de bootstrap original ainda esteja disponível e a concessão não tenha sido revogada ou expirado. Não repete o prazo original nem cria outra linha.

O navegador futuro gera ID aleatório de 32 bytes e par efêmero ECDSA P-256; conserva a chave privada não extraível com a sessão até concluir recepção/recovery, e não a envia ao servidor. Só o ID e SPKI pública canônica atravessam os headers; não usar query, logs, armazenamento de segredo em texto, ou e-mail. Este pacote usa apenas um harness Node que simula o cliente com chaves de teste.

## Protocolo estrito de QA

Todas as operações são POST vazio, na origem HTTPS fixa da API privada, com X-Prepara-Check: qa-progress-v2, JWT Access válido da lista de dois sujeitos. O verificador autoriza issuer/subject e deriva a referência privada (sem e-mail). A chave QA_BOOTSTRAP_KEY é secret aleatório de 32 bytes em hex, separado da PARTITION_KEY; somente o operador a configura. Não há valor padrão.

1. /_qa/conta/challenge recebe X-Prepara-Bootstrap-Id (64 hex) e X-Prepara-Bootstrap-Key (SPKI P-256 DER canônico em base64url sem padding). Responde JSON exclusivamente com challenge (64 hex aleatórios, prazo 60 s). Não emite grant. Se o navegador apresenta cookie, o material tem de corresponder à mesma concessão vigente; não há substituição de outra sessão.
2. /_qa/conta/admit envia os mesmos dois headers e X-Prepara-Challenge e X-Prepara-Proof. A prova é assinatura ECDSA P-256/SHA-256 raw IEEE P1363 de UTF-8(JSON.stringify(["prepara-qa-bootstrap:proof:v2", bootstrapId, publicSPKI, challenge])), em base64url sem padding. O Worker verifica prova de posse; o DO valida vínculo/digest/prazo/desafio ainda não consumido e consome o desafio dentro da mesma transactionSync que registra/recupera o grant.
3. O grant bruto é HMAC em um domínio que inclui a referência do titular derivada da identidade, o ticket protegido e uma chave exclusiva do servidor. O DO recebe apenas hash e ticket protegidos, nunca grant/challenge brutos nem chave. A emissão 204 carrega o Set-Cookie HttpOnly, Secure, SameSite=Strict, Path=/, host-only e prazo restante, sem corpo/token/ref. A única possibilidade de repetir o cookie original é apresentar uma prova nova e válida para um novo desafio do mesmo material; o desafio velho consumido recusa 403. A recuperação respeita o prazo absoluto inicial de 15 minutos. Se o navegador já tem cookie de outro aparelho do mesmo titular, não reatribui.
4. Repetir desafio+prova idênticos, trocar identidade, chave, ticket ou cookie e reusar desafio anterior não libera dados. Uma segunda identidade com o mesmo bootstrap id/pub e chave (apenas no teste, para contraexemplo) deriva outro grant e outro DO: não herda a primeira.
5. Demais operações start, resume, open, skip, revoke são QA sintética como na v1, com a nova marca de modo. Não aceitam headers de bootstrap. O writer canônico preservado revalida sua fronteira SQL na mesma autoridade. Grant revogado não reativa; concessão A2 continua após revogação A1. Cookie normal é bearer, sem prova P-256 por pedido de treino.

## Cap, schema e rollback

O DO por titular permite até oito grants emitidos ao todo em QA, não oito por navegador ou oito por dia. Cada bootstrap ativo ocupa um único grant, novas tentativas do mesmo material não incrementam o contador. Cap e consumo de challenge são verificados atomicamente. Não recicla nem remove os grants revogados/expirados. A recuperação vigente do próprio grant continua possível com o cap completo.

Até 12 tickets pendentes sem emissão em paralelo. Expirados e sem grant podem ser removidos quando outra challenge válida é pedida; registros de grant emitido e revogação ficam conservados. Retorno 403 se cap estourado, sem fallback ou cobrança. O key_tag por titular detecta mudança da chave de bootstrap e fecha todas as operações desse DO (503), sem reatribuir a sessão. Troca de PARTITION_KEY permanece fora do contrato: modifica o namespace do titular e não pode ser feita silenciosamente.

Catálogo explícito de oito objetos SQL: os cinco canônicos mais autoridade, bootstrap e grants. Nenhum SQL arbitrário ou rota de debug, migração, DB export ou escore. Apenas RPC privado e configuração separada. Sem restauração automática: o código anterior não é compatível com o schema novo. Não reaproveitar namespace v1 em v2.

## Evidência local executada

- Workerd/SQLite DO com dois titulares autorizados A/B e duas chaves de dispositivo A. Chaves RSA/JWKS efêmeras interceptadas localmente, sem egress real e sem credencial encaminhada no fetch de chaves.
- Concessão inicial com resposta deliberadamente descartada. Exato replay 403, novo desafio assinado recupera mesmo digest, Max-Age não cresce e cookie continua o mesmo após restart. Dois pedidos concorrentes com a mesma prova produzem somente um 204; desafio substituído recusa. Prova de outra chave rejeitada, prova A no B rejeitada, chave bootstrap A com B sob nova autorização produz concessão distinta. Cookie A2 não pode assumir ticket A1.
- Após cap: duas provas de títulos distintos concorrem pela última vaga (somente uma aceita). Nona emissão negada; A2 recupera no cap. A1 revogado não recupera. Inspeção dos SQLite sintéticos: A contém exatamente oito hashes, primeira emissão revogada, 8 bootstrap consumidos associados e 1 pendente sem grant (concorrência por último slot); B tem 2 grants e 12 pendentes. Após alterar somente arquivos de teste parados, 12 pendentes expirados, prova antiga rejeitada; nova emissão B possível, sem tocar grants emitidos. Mudança da chave bootstrap fecha o mesmo DO; restaurar a configuração no harness preserva retomada.
- Abertura descartada e retomada A2 observam o mesmo recibo; pulo único, zero erros/respostas/correção/evento; B em posição 0. Reinício físico dos arquivos locais preserva a revogação e os cursores. Nenhum hardware, navegador real, identidade oficial ou hospedagem verificados.
- Teste workerd final 1/1 aprovado em 6,96 s (um cenário com múltiplos controles). Wrangler 4.177.0 dry-run de 80,95 KiB / 21,10 gzip, único binding ACCOUNT_QA_LEDGER_V2. Nenhum recurso publicado.

Reproduzir localmente com lock exato: npm test; npm run preflight (dry-run apenas). Não configurar segredos reais para esses testes.

## Limites, risco residual e gate

Isto resolve recuperação de resposta perdida sob posse continuada da chave original. Se o keypair do cliente for perdido junto com a resposta, não há recuperação criptográfica; emissão anterior permanece sem uso até expirar e conta para o cap QA. Recuperação de perda de dispositivo, nova chave/transferência, política pública de revogação/cap e reciclagem segura não estão implementadas.

O bootstrap exige chave+prova nova, mas não prova hardware físico. O atacante capaz de capturar uma assinatura ainda não consumida e a mesma identidade autenticada pode disputar seu primeiro uso; a segunda execução é negada. TLS/Access e sigilo da sessão são necessários. O mesmo titular que conhece o material público do outro bootstrap pode invalidar desafio pendente pedindo outro, sem obter grant; IDs aleatórios, prazo curto e cap limitam esse cenário. Cookie emitido continua bearer. Não divulgar como autenticação de produção.

Não há tela, login de consumidor, hospedagem, migração de progresso, planner, banco de questões, redação ou pagamento real. A prova não integra essas superfícies. Para avançar a QA hospedada, operador deve autorizar host privado, dois usuários oficiais, nova classe/namespace QA, fechamento de todas rotas/previews e configuração de identidade+segredos pelo painel. Confirmar identidade e autoridade autenticadas em dois browsers reais e um titular de controle, incluindo recuperação. Sem cobrança, dados ou aluno real. A escolha Cloudflare não é aceite de lançamento.
