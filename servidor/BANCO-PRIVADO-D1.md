# Leitor editorial D1 — bancada privada, somente leitura

O módulo `servidor/banco-privado-d1.mjs` usa o esquema canônico já exportado e importado localmente. Compartilha regras de filtro, campos, sanitização e vínculo de resposta com `banco-privado-local.mjs`. Não requer migração, extensão SQLite, Node ou dependência de runtime. Nenhum arquivo de prova, resposta, mídia ou banco real está incluído.

## Contrato

`const consultar = criarConsultaBancoPrivadoD1(bindingD1)` retorna uma função assíncrona que recebe `URLSearchParams` das ações `listar`, `detalhe` e `resolucao`. Sua estrutura JSON é a mesma do leitor local textual: metadados, filtros e paginação de 24, ficha e alíneas próprias, apoio didático progressivo e revelação explícita. Não lê letra no SELECT de ficha; calcula apenas disponibilidade. Em resolução de pai, a resposta própria precisa da fonte vinculada e do digest da lista atual de opções; resposta publicada precisa da representação atual, letra compatível e gates zero. A validade é um dos três rótulos fechados já existentes, nunca nota/pontuação.

Não consulta tabela de imagens nem BLOBs. Ficha e resolução retornam `imagens: []`; a ação `imagem` é indisponível nessa versão. Um apoio apenas visual sem corpo textual não é promovido. Nenhuma fonte, arquivo, caminho privado, URL, hash interno ou autoridade JSON sai pelo DTO.

Filtros SQL são parametrizados. A busca textual é somente de metadados: D1 não registra a UDF Node, por isso aplica a mesma normalização Unicode à chave SQL já filtrada, ordenada e limitada a 10.000 candidatos. Se exceder esse teto, devolve indisponibilidade (409), não um total parcial. Antes de ampliar o corpus, medir latência e CPU no plano real e considerar índice normalizado na própria exportação; não é promessa de throughput público. Toda operação usa SELECT em lotes D1; corpo, opções e autoridade são lidos na mesma transação de lote. Usar somente geração selada, imutável, nunca o binding de escrita de progresso.

## Integração futura com o Worker Access

Não há entrypoint HTTP, rota, configuração Wrangler, credencial nem autenticação adicional neste patch. O leitor só pode ser chamado **depois** da verificação de Access no Worker existente e da autorização explícita da pessoa para a consulta editorial privada (uma identidade QA válida sozinha não concede acesso ao corpus). No branch privado autorizado, aceitar GET da rota específica, verificar origem exata, gesto `X-Prepara-Consulta: 1`, tamanho da URL, ausência de corpo e rejeitar origem cruzada. O binding do banco vem unicamente da configuração do servidor, nunca de parâmetro, cookie, header ou URL da requisição. Instanciar o leitor e executar `await consultar(new URL(request.url).searchParams)`. Responder JSON com `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `X-Robots-Tag: noindex, nofollow`; mapear 400/404/409 ou erro genérico 503 sem detalhes internos. Não habilitar o branch, CORS, Pages/Static Assets, compartilhamento público ou treino/score neste passo. Autorização real e homologação hospedada permanecem bloqueios separados.

## Teste focal

```sh
node --test tests/banco-privado-d1.test.mjs
PREPARA_D1_TOOLCHAIN=/caminho/real/package.json node --test tests/banco-privado-d1.test.mjs
```

O primeiro usa SQLite em memória com fachada assíncrona D1 para verificar paridade; o segundo também executa Worker e D1 locais via Miniflare/esbuild já instalados (fixture inventada, sem rede externa, sem corpus). Ambos exercitam filtros, acentos, paginação, alias ENEM Arte/Artes, respostas próprias e publicadas, mudança de opções, respostas históricas, reservas, ausência de tabela de respostas, validação e ausência de escrita no leitor. O segundo não é deploy nem aceita identidade real.

Referências oficiais de runtime: https://developers.cloudflare.com/d1/worker-api/d1-database/ e https://developers.cloudflare.com/d1/platform/limits/.
