# Prepara — snapshot documental de consulta, V3 (25/12/2026)

**Rascunho de inventário; zero exercícios liberados.** Este diretório de revisão contém apenas metadados factuais de consulta, não enunciados, respostas, banco de questões, transcrição ou correção operacional. Preserva integralmente o snapshot V2 no diretório anterior.

## Recorte e atualização

São 21 recortes de Enem e Fuvest, com 1.925 posições nominais: 1.572 apoios privados documentados, 343 retenções editoriais, 10 anulações confirmadas e nenhuma pendência nominal **neste recorte**. São 1.915 posições documentalmente válidas, não liberadas. Proveniência dos apoios: 1.329 com raster histórico, 242 com documentação textual sem raster individual comprovado, e um de modalidade indeterminada. Enem: 982 apoios; Fuvest: 590. Essas contagens não demonstram questões completas, licença de uso, custódia atual ou ineditismo frente a registros históricos.

- Enem 2019, dia 1, C1 Azul regular: acrescentadas 95 ocorrências nominais, 79 apoios privados e 16 retenções, sem anulação. A prova acessível veio de uma rota oficial alternativa do Inep; a igualdade binária com o PDF canônico não foi demonstrada. Há 78 apoios com raster histórico da rota alternativa e um com evidência textual. Quatorze indicações de visual são apenas locadores, não ativos fornecidos ou autorizados.
- Enem 2024, dia 1: as duas pendências da posição 2 foram reclassificadas no mesmo espaço nominal. Espanhol tornou-se apoio privado e inglês permanece retenção editorial. O recorte passa a 86 apoios e nove retenções, sem criar posição nova. Não altera as demais 93 posições.
- As 1.830 linhas do V2 são preservadas, salvo o estado documental dessas duas posições de 2024. As 95 posições de 2019 são um recorte separado, sem duplicar as identidades do V2. O verificador confere a ancestralidade e a partição.
- Idiomas Enem D1 são alternativas: 95 ocorrências nominais (5 inglês, 5 espanhol, 85 comuns), 90 por aluno. Enem 2020 foi aplicado em 2021; as colunas de edição e aplicação permanecem distintas. Não somar as contagens deste inventário aos 1.839 localizadores anteriores, aos 736 registros históricos sem disjunção nominal comprovada ou a outros vestibulares e alíneas discursivas.

## Limites de qualidade e direitos

A QA independente de 97 ocorrências recuperadas de 2019/2024 cobre 80 apoios e 17 reservas preservadas, sem revisar conteúdo reservado. Entre os 80 apoios, 25 têm novo cotejo de raster e folha própria, 37 cotejo textual e folha (incluindo dois casos de texto parcial e oito sem nova revisão visual) e 18 apenas revisão textual do apoio já autorado, sem nova fonte. As propostas de melhoria são privadas, não aplicadas, e não constituem QA humana, confirmação binária, validação visual integral ou certificação editorial de todos os apoios do inventário.

Direitos, licenças de terceiros, custódia, revisão humana, acessibilidade, aprovação definitiva e permissão de correção/treino não estão demonstrados por este snapshot. Nenhuma reprodução, adaptação ou distribuição comercial de prova é autorizada por este inventário. O anúncio institucional do Inep de 18/11/2026 descreve os arquivos como disponíveis [para consulta](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-inep-libera-para-consulta-gabaritos-e-cadernos-de-questoes-do-exame/); a disponibilidade pública não comprova reutilização em produto. Não use este diretório para calcular nota.

## Arquivos e verificação

- `posicoes.csv`: mesma lista de campos de metadados do V2; a identidade nominal é recorte, posição e idioma. Fonte é índice institucional. Página vazia não significa ausência de questão. Consulta candidata não é licença de reprodução.
- `recortes.csv`: mesmas colunas de contagem e proveniência histórica do V2. O rótulo raster histórico não implica que o ativo visual esteja disponível, licenciado ou verificado como binário.
- `verificar.py`: valida somente em leitura os dados, estados, contagens, fontes oficiais em nível de índice, identidade e ancestralidade V2. `SHA256SUMS`: hashes dos quatro arquivos. Execute, no checkout em que o V2 também esteja presente, `python3 verificar.py` e `sha256sum -c SHA256SUMS`. Nenhum comando publica, integra, pontua ou habilita algo.

Não foram incluídos conteúdo de itens, alternativas, chaves, soluções, figuras, áudio, dados pessoais, endereços de armazenamento ou referências a arquivos de trabalho privados.
