# Leitor privado de complementos — V7

Aditivo somente leitura offline. V7 combina **o mesmo arquivo acesso158, geração 6**, com didático251, geração 7 schema v4. Não há nova versão de acesso, mudança nas bases, API, login, upload, treino, score, publicação ou acessibilidade integral atestada. V1–V6 delegam aos módulos congelados, com suas interfaces e pares anteriores.

## Entradas seladas

- Base portátil c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b / 416501760 B.
- Access158 geração6 aa8d233df92eb0075c5c6dd2e5bc0a0ad2711d914b798ef77a830ac20c27f252 / 634880 B, QA física GO a4259003e6b176927c10784dc7c6106a75c51468651c3923eabdc518069fc01d.
- Erros251 geração7 f21871b72a86c28d4594fd731d2d669e4cae82b93e73d088eaf127b93745014a / 471040 B, QA física GO 9f30286deca8f575e7ac713c7c31c73190c8a0c80acdb32c75a27b29ef31f119. Predecessor228 preservado exact SHA f1ee9d3840d3b2b9e1dc035202a5a22585d4de28d45a149105fbc6f370f11c6a; seus 444 registros não-manifesto preservados, verificado fisicamente pelo materializador e QA.
- Planos registrados no manifesto: âncora158 9c3dbca45fca5e59df40393d7b1ac17b5461c2f69efc766f1f3ca9311367fd90, base247 4ab6c6ed1b389a51171c450a0dde2a54bbeb1be17e2523b97e0e7b401334ecc8, overlay251 3a5357dc05bc587b82641d4ae0ddc1e774126c4115dee9fba2a317e273926d6a.
- Manifesto didático: origem formal access102 geração4, comparação access158 geração6, distinta de origem. Nenhum vínculo novo; 22 links gen3 access72 +12 gen4 access102 mantidos exatos. Manifesto acesso158 permanece geração6, predecessor acesso131, jamais rotulado gen7.

Abertura V1 preservada: caminho absoluto, pasta/arquivo privados e mesmo UID, sem symlinks/hardlinks, checkout, journal, SHA e bytes exatos, stamp pré/pós, `mode=ro&immutable=1`, `query_only`, `trusted_schema=OFF`, sem acesso SQL arbitrário ou ATTACH. Verifica schema/manifesto, pinos, fingerprints IDs, contagens, joins e gates na abertura e identidade/escopo na leitura. Apenas operador privado confiável; não oferece isolamento frente a processo hostil do mesmo UID. Nenhum gabarito, dado pessoal ou conteúdo da base é devolvido. Os pinos exatos são autoridade previamente revisada, não uma assinatura que aprove dados externos.

## Uso local

```python
from consulta_complementos_privados_v7 import (
    abrir_complementos_privados, MODO_V7, BASE_SHA, ACESS_SHA_V7, ERRO_SHA_V7
)

with abrir_complementos_privados(base_privada, acesso158, erros251,
        modo=MODO_V7, base_sha256=BASE_SHA,
        acessibilidade_sha256=ACESS_SHA_V7, erros_comuns_sha256=ERRO_SHA_V7) as leitor:
    resumo = leitor.resumo()
    status = leitor.estado(id_exato)
    # Só por gesto explícito, para revisão privada:
    representacao = leitor.ler_representacao(id_exato, versao=1)
    erro_comum = leitor.ler_erro_comum(id_exato)
```

Resumo/estado somente metadados; duas leituras próprias não devem ser usadas como log, output de chat, conteúdo público, chave, correção, API ou substituição da base. Sem fallback para questão bruta ou chave. Versão 1 inteira, bool/versão inválida recusados; ID desconhecido, restrito, HOLD, mudanças de arquivos/gates, pinos misturados ou inconsistência retornam indisponível. Como V6 e V7 partilham access158, **um par modoV7 + didático228 ou modoV6 + didático251 é recusado**, apesar do acesso idêntico.

## Semântica de revisão

- 158 propostas de representação (153 transcrições, 5 descrições visuais parciais), sem alteração de conteúdo/QA do módulo V6. Mantém as 78 Provão, 75 Enem, 5 Fuvest, tabela/lista/diagrama/inserções Q C012/C151, QA focal C251/2025 Q09, versões pós-CAS exatas, ausência de alternativas textuais na base. Nenhuma declaração de acessibilidade integral nem conversão de opções gráficas em transcrição.
- 251 erros comuns, 228 anteriores +23 novos: História14, Inglês5, Língua Inglesa4. 24 recibos, 82 filhos, 22 cadernos. QA independente redação, não questão integral. Exige SQL NULL original, QA independente questão base 0 nos novos, forma de item/gate, SHA/asset/página/fonte e identidade. História idioma NULL; duas disciplinas inglesas mantêm cada rótulo exato por ID e `idioma='en'`. Não fundir, normalizar alias ou defaultar idioma. Não novo link com acesso158.
- 45 escopos Física (42 integral para redação, 3 parcial suficiente, 3 ressalvas); 72 non-Física (71 integral para redação, 1 parcial, 1 ressalva). Química Q35 parcial/diagrama abstido, Geo Q22 ressalva, Biologia conceitual e Geo/Filo/Socio QA agregada preservadas. História14 `qa_item_historia_integral`; Inglês9 `qa_item_ingles_integral_somente_redacao`, todos elegibilidade integral=0. Estado V7 e leitura explícita expõem idioma somente nos 23 novos escopos; anteriores não mudam seu DTO. Não publicar nem concluir aluno/questão apta.
- Interseção medida de IDs access158 vs didático251 =73, dos quais 34 vínculos formais ancestrais +39 coexistências sem vinculação autorizada. Nenhum vínculo criado dessas coincidências. Todos23 novos não representados neste sidecar acesso158; ausência de representação não denota ausência de fonte/estrutura. União336 IDs distintos, **409 complementos de 336 ocorrências**, não 409 questões novas. Manifesto/resumo `geracao=7` didático, `geracao_acessibilidade=6`.
- Todos gates permanecem fechados: treino, score, publicação, direitos, prova definitiva, QA humana e acessibilidade integral. Sem conteúdo de música ou reserva reaberto.

## Testes

```sh
python -B -m unittest test_consulta_complementos_privados test_consulta_complementos_privados_v2 test_consulta_complementos_privados_v3 test_consulta_complementos_privados_v4 test_consulta_complementos_privados_v5 test_consulta_complementos_privados_v6 test_consulta_complementos_privados_v7
```

121/121 testes sintéticos RAM (109 anteriores +12 novos), módulos anteriores exatos verificados SHA e test notes recuperados RAM sem materializar arquivos; todos 23 novos via fixture raw sintética, segregação inglês/História, alias trocável recusado, idioma NULL no Inglês recusado, QA base=0 e fonte, scope, vínculo espúrio, v6 coexistência/partial intacta, stale postcheck e pinagem. Físicos access158 e erros251 e QA GO confirmados; após reset temporário da pasta física, raiz recuperou artefatos exatos e executará smoke independente. Leitor candidato ainda aguardando QA própria; sem alteração/publicação por esta entrega.
