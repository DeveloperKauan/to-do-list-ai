# Complementos didáticos privados V9 — schema v4 / geração 7 (candidato 251)

Materializador offline aditivo. Não modifica base portátil ou sidecar anterior, não abre nova fonte/PDF/folha/chave, não exporta questão ou imagem, não aplica conteúdo, não disponibiliza API, conta, produção, treino ou score. Apenas operador local confiável e arquivos privados.

## Entradas fixas

- Base portátil c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b (416501760 B).
- Didático228 físico f1ee9d3840d3b2b9e1dc035202a5a22585d4de28d45a149105fbc6f370f11c6a (438272 B), QA física GO 493e9e3cda017e2527f0db50ed760469649f2bae6a411076da67aa605e124400.
- Access158 aa8d233df92eb0075c5c6dd2e5bc0a0ad2711d914b798ef77a830ac20c27f252 (634880 B), QA física GO a4259003e6b176927c10784dc7c6106a75c51468651c3923eabdc518069fc01d. Leitor V6 revisado.
- Três pinos de planejamento exatos, nesta ordem: base247 4ab6c6ed1b389a51171c450a0dde2a54bbeb1be17e2523b97e0e7b401334ecc8; overlay251 3a5357dc05bc587b82641d4ae0ddc1e774126c4115dee9fba2a317e273926d6a; âncora física158/228 9c3dbca45fca5e59df40393d7b1ac17b5461c2f69efc766f1f3ca9311367fd90. Base e overlay são condicionais históricos, imutáveis; a âncora confirma físicos e disjunção, não publicação.
- Recebimentos exatamente História1 (10, autor 5e203a66b150c2a704a19abc0e8aa76a5bfcf9cf0534cbaf62622791f5d79bc3 / QA 9cb7f5ff29c7780ee1f6b2f242daad1550818bcfb871c946a2d697e18df1aa1a), História2 (4, autor b44326acefa0c62f8595a3ffd8fa3c46d29ad17079bdd41566a3435f722aada4 / QA 17037ab0ee6af28660db33d6b1c614ca7b44dd46913da195aeff80dc37e5a01f), Inglês (9, autor e529f0611385a70b2b20d62264b77a6344335355201791ca018049318ec68844 / QA 6816163e668556cfecd003757805f3e72a72d9ea1a997fc9788b6bc88fb250da). O plano base247 identifica História1 e Inglês; overlay identifica História2. A allowlist recusa qualquer outro par, tamanho ou SHA, duplicação, omissão ou adulteração antes de abertura da base.
- 23 novos IDs exatos: História14 com idioma NULL, Inglês5 e Língua Inglesa4 com idioma `en` e rótulo original por ID (não alias); caderno edição, série, dia, variante, fonte/aplicação e posição próprios. Hist1/2 QA sem array independente de sourceMetadata: autor custody + fonte própria no banco, QA IDs de prova/folha/página do próprio item, metadata/controls exatos; não fabricar segunda verificação de PDF. Inglês QA sourceMetadata plana, identidade por caderno, fonte e hashes próprios. 308 QA checks declarados e por item (130+126+52). Nenhuma elegibilidade integral, direitos, folha definitiva ou QA humana.

## DDL e preservação

Schema v4 `prepara-erro-comum-privado-sidecar-v4`, geração7; DDL de módulo revisado V8, não aceita DDL de entrada. `recebimento.perfil` só amplia História e Inglês. Registro por par autor/QA/schema, filho por autor/QA/caderno, verifica ID, disciplina e contagem por pai/filho. `escopo_didatico` preserva 49 linhas e inclui apenas 23 novos integrais para redação: História origem `qa_item_historia_integral`; Inglês/Língua Inglesa origem `qa_item_ingles_integral_somente_redacao`. Nada promulga cobertura integral da questão; 72 escopos não-Física (71 integral para redação, um parcial e uma ressalva anteriores); 45 Física (42 integral para erro, 3 parciais, 3 ressalvas). Q35 parcial e Q22 ressalva anteriores não alterados. Gate elegibilidade_integral_atestada sempre 0.

Manifesto novo conserva última origem vínculo gen4 access102, apenas comparação contemporânea passa a gen6 access158. `plano_metadata_sha256` âncora, `plano_base_sha256` e `plano_overlay_sha256` separados. Não reetiquetar 34 vínculos (22 gen3 acesso72 +12 gen4 acesso102). Preserva todas as 444 linhas não-manifesto anteriores (228+21 recibos+67 filhos+34 links+45 Física+49 demais) por PK e todas colunas, e transição de manifesto explícita. Tabelas e gates checados, FK/integrity, QA, SHA texto complementar, fonte/recorte por preimages e digest SQL, fingerprint dos IDs, serialize/reopen. 23 novos disjuntos de 228/access158, 251/24/82/22 cadernos. Interseção 73 =34 formais +39 coexistências sem ligação (não cria vínculo); união336 IDs, não 409 questões novas. Zero novos vínculos, nenhuma associação sintética nem reabertura editorial.

## Comando de materialização privada

Dependências congeladas `materializar_erro_comum_v5.py`, V6/V7/V8, reader V1–V6. Caminhos absolutos aos arquivos existentes, pasta privada0700 e arquivos0600, owner local, sem symlink/hardlink/journal/checkout. Uso de abridor V1 `mode=ro&immutable=1`, query_only, SHA+bytes+stamp pré/pós. Não sobrescreve.

```sh
python -B materializar_erro_comum_v9.py \
  --base BASE \
  --acessibilidade ACCESS158 \
  --anterior DIDATICO228 \
  --plano-base BASE247_JSON 4ab6c6ed1b389a51171c450a0dde2a54bbeb1be17e2523b97e0e7b401334ecc8 \
  --plano-overlay OVERLAY251_JSON 3a5357dc05bc587b82641d4ae0ddc1e774126c4115dee9fba2a317e273926d6a \
  --plano-ancora ANCORA158_JSON 9c3dbca45fca5e59df40393d7b1ac17b5461c2f69efc766f1f3ca9311367fd90 \
  --par HIST1_AUTOR SHA_HIST1_AUTOR HIST1_QA SHA_HIST1_QA \
  --par INGLES_AUTOR SHA_INGLES_AUTOR INGLES_QA SHA_INGLES_QA \
  --par HIST2_AUTOR SHA_HIST2_AUTOR HIST2_QA SHA_HIST2_QA \
  --somente-verificar
```

Substituir última opção por `--saida /pasta_privada/novo.sqlite` somente após autorização local. A saída nova é exclusiva; resumo agregado sem conteúdo e recusa genérica. Não publicar ou incluir SQLite no repo.

## Evidência

65/65 testes sintéticos RAM (49 V6–V8 anteriores +16 novos), inclusive falsos alias inglês e idioma NULL rejeitados, História QA por item/source ID/página, provas Inglês hash exato, preservação scope/Q22, 34 vínculos sem relabel, origem e comparador distintos, três pinos ordem/hash, troca receita/IDs no mesmo caderno, fingerprint 247, overlap e promoção de scope. A fixture antiga usa IDs sintéticos, substitui localmente fingerprints somente em teste, nunca no CLI.

RAM completo dos físicos GO mais três pares e planos exatos: 471040 B SHA f21871b72a86c28d4594fd731d2d669e4cae82b93e73d088eaf127b93745014a, schema v4/ger7, 251, 24/82/22, 45+72 scopes, 228 preservados, 23 novos, 34 vínculos, 39 coexistências, overlap73/união336, 308 QA checks, integrity/FK/serialize+reopen GO, gates0. Somente candidato RAM. Aguardar materialização física e QA independente do novo artefato; não publicar/treinar por este resultado.
