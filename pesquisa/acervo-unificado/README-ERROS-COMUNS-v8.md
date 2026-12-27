# Erros comuns privados — V8 / schema v3 / geração 6 (candidato 228)

Extensão aditiva e offline. Não grava em base/sidecar existente, não recria questão, não lê chaves, não aplica conteúdo à base, não inclui PII, não faz publicação, hospedagem ou treino. Operador privado local confiável. Requer artefatos exatos com permissões restritas; não imprimir corpo, referências internas ou respostas.

## Entradas seladas e escopo

- Base portátil c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b, 416501760 B.
- Predecessor didático176 físico SHA b485b77d3f1b9a7ad86fb1d4ee72bd340a6533f37884c248033da6fc66c8d29c, 323584 B; QA físico independente GO SHA434ba04d80ff5e3eff6c6165028cf01e743d01a59a6a63ab5a711664c9be6ce6.
- Access131 físico SHA f05420e04f752f8564a78d852d1617d4beee4425b702b851fa2b15bf49583639, 524288 B; QA físico GO SHA926346e668b1a7ecbf62eee3e8131e30e2123925fd50429f9069cd482af7e3fa.
- Plano metadados SHA01871df44334ea3d3f2de486b554bbf8d86ec4fe12f66ae1bd344e2018bbd030, GO de planejamento apenas, identifica os seis pares exatos, 52 IDs e os controles; exige hash do arquivo, allowlist incorporada de hashes autor/QA, shape e tamanho exatos.
- Seis pares de pinos, exatamente Física5 3, Química1 7, Biologia1 8, Geo1 12, Geo2 12, Filosofia/Sociologia1 10. Nenhuma outra autorização. Pinos por lote no plano selado; o módulo não aceita outros. Ordem de processamento fixa mesmo se CLI reordenar os seis pares.
- Exige SQL NULL em origem/unificado, flags base=0, estado montada_privada sem restrição, QA independente da questão base = 0 nos 52 casos, suporte já existente por hash, fonte/folha metadados próprios, SHA e tamanho do recorte exato, origem/ocorrência pai/filho e disciplina. QA independente refere-se somente à redação do erro comum. Valida QC de cada disciplina sem renomear a propriedade para Matemática/Física. Não abre PDF, folha ou recorte novo; UDF locais digestam bytes/texto para comparação sem imprimir. QA Química 94 declarados/91 campos por item; Bio 106/104; total 704 declarados/699 campos por item, não inventa cinco checkboxes.

## DDL/schema explícito

Nova cópia SQLite, nunca migração in-place. DDL fixa derivada da V7 revisada, não importa DDL do predecessor. Schema `prepara-erro-comum-privado-sidecar-v3`, geração 6. Novo manifesto mantém última origem formal da ligação didática access102 ger4, separada da referência contemporânea access131 ger5 para comparação de conjuntos; SHA do plano selado. Não reetiquetar 22 links source access72 ger3 e 12 source access102 ger4. Sem novos links. `recebimento.perfil` mantém todos perfis anteriores e acrescenta só quimica_multi_caderno, biologia_multi_caderno, geografia_multi_caderno e filosofia_sociologia_multi_caderno. Pai autor/QA/schema exato; lote PK autor/QA/caderno, validação por filho e por ID/disciplinas. Mesmo caderno sob outro par legítimo não é mesma autorização de itens.

`escopo_fisica` preserva 42 linhas, +3 Física5, total45 (42 recorte integral, três parcial suficiente, três ressalvas anteriores). `escopo_didatico` nova 49 linhas (Química, Biologia, Geo, Filo/Socio), QA apenas redação, `inspecao_recorte`, `origem_inspecao` com enums distintos:
- Química: QA explícita por item integral privado, ou único C111/2024 Q35 parcial comando/opções e diagrama abstido.
- Biologia: QA item integral conceitual.
- Geo e Filo/Socio: QA integral **agregada por lote**, não inventar campo per-item; Geo C012/2023 Q22 ressalva de conformidade preservada, sem mudar estado. 48 integrais no escopo do complemento, uma parcial, uma ressalva. `elegibilidade_integral_atestada=0` sempre.

Preserva todos os valores das 176 linhas e todos os 15 recibos, 31 filhos, 34 links e 42 escopos anteriores por PK e todas colunas (298 linhas anteriores não-manifesto). Manifesta transição explícita; 6 recibos e 36 filhos novos, total21/67/22 cadernos; novos52 disjuntos de 176 e access131. IDs exatos, QA, FK, controles por lote, hash do novo texto, integridade, fingerprint de 176/52/228/access131, serialize e reabertura RAM. Interseção access131/228 =46 (34 links formais +12 coexistências C251/2025 sem link novo), união313. Não são novas questões nem cobertura integral de acessibilidade. Base e predecessores intocados.

## Execução no diretório privado

Dependências congeladas: `materializar_erro_comum_v5.py`, V6/V7, `consulta_complementos_privados.py` e V2/V3/V4/V5. Somente leitura dos 3 arquivos físicos pinados. Reutiliza o abridor V1 com path absoluto, 0600/0700, owner, nenhuma ligação/journal/checkout, SHA/bytes/stamp e `mode=ro&immutable=1`. Materialização em RAM, arquivo novo apenas por CLI e write exclusivo privado V5 (não sobrescreve). Sem Cloud/HTTP.

```sh
python -B materializar_erro_comum_v8.py \
  --base BASE_PORTATIL \
  --acessibilidade ACCESS131 \
  --anterior ERROS176 \
  --plano PLANO_JSON 01871df44334ea3d3f2de486b554bbf8d86ec4fe12f66ae1bd344e2018bbd030 \
  --par AUTOR_FIS5 SHA_AUTOR_FIS5 QA_FIS5 SHA_QA_FIS5 \
  --par AUTOR_QUIM SHA_AUTOR_QUIM QA_QUIM SHA_QA_QUIM \
  --par AUTOR_BIO SHA_AUTOR_BIO QA_BIO SHA_QA_BIO \
  --par AUTOR_GEO1 SHA_AUTOR_GEO1 QA_GEO1 SHA_QA_GEO1 \
  --par AUTOR_GEO2 SHA_AUTOR_GEO2 QA_GEO2 SHA_QA_GEO2 \
  --par AUTOR_FILO_SOC SHA_AUTOR_FILO_SOC QA_FILO_SOC SHA_QA_FILO_SOC \
  --somente-verificar
```

Substituir última opção por `--saida /diretorio_privado/novo.sqlite` somente após QA e autorização. O plano registra os pares e hashes precisos. Saída terminal exclusivamente resumo agregado ou recusa genérica; nunca serializar conteúdo no log.

## Evidência de bancada

49/49 testes sintéticos RAM (30 V6/V7 anteriores +19 novos) passaram. Negativas: mix/pinos antes de acesso, origem de vínculo não reetiquetada, preservar antigas linhas, falsa coexistência formal, scope parcial/ressalva/gate, troca de disciplina com mesmo caderno e quantidade/FK conservadas, perfil errado, fingerprint, overlap, QC específico e metadata agrupada, CAS qa da questão base e disciplina errada. Testes de shape sem ler material real; fixture antigo usa IDs sintéticos e patch das impressões digitais somente dentro de testes.

Execução em RAM sobre inputs físicos GO exatos: 438272 B, SHA f1ee9d3840d3b2b9e1dc035202a5a22585d4de28d45a149105fbc6f370f11c6a. 228 IDs, 21/67/22, 45+49 escopos, preservação176, FK0/integridade OK/reopen, overlap46/união313, 34 vínculos históricos, 0 novas associações, gates0. Candidato sem escrita nesta etapa, aguardando materialização física e parecer independente. Não afirmar liberação, elegibilidade, QA humana, direitos independentes, folha definitiva, produção ou acessibilidade integral.
