# Prepara — snapshot documental de consulta, V7 (25/12/2026)

**Rascunho de inventário; zero exercícios liberados.** Apenas metadados factuais de consulta, não banco de questões, provas, enunciados, imagens, alternativas, respostas, correção operacional ou dados pessoais. V2 a V6 e a matriz de critérios permanecem intactos. Este V7 acrescenta um recorte nominal extra, sem alterar nenhuma linha ancestral.

## Recorte

São 25 recortes de Enem e Fuvest, com 2.285 posições nominais: 1.731 apoios privados documentados, 542 retenções editoriais, 12 anulações confirmadas e nenhuma pendência nominal **dentro deste recorte**. São 2.273 posições documentalmente não excluídas por anulação neste inventário, não questões liberadas. Enem: 1.141 apoios; Fuvest: 590. Proveniência dos apoios: 1.391 com observação de raster histórico, 339 com documentação textual sem raster individual comprovado e um de modalidade indeterminada.

O acréscimo nominal é Enem 2025, reaplicação nacional impressa (2ª aplicação), segundo dia, caderno C7 Azul, código de administração D6: 90 ocorrências próprias, 30 apoios documentados somente por texto e 60 retenções. Não foi observada anulação na folha indexada desse recorte; isso não prova definitividade. As 90 ocorrências são localizadores nominais de um recorte extra, **fora do catálogo público regular**, não admissões no banco de questões. D6 é distinto de D4 Belém e D2 regular, sem equivalência por número. A coluna `dia` mantém o código 6 especificamente neste recorte, que corresponde ao segundo dia da reaplicação, não um sexto dia de prova. A extensão da lista de valores aceitos vale só para esta combinação.

A documentação vem de fragmentos textuais do índice oficial, sem novo raster, binário ou artefato de mídia. Em 26 posições não há página própria verificada: a coluna de página fica vazia, sem inferência ou preenchimento por outra aplicação. Q150 permanece reserva por candidato de semelhança semântica, sem alias, sem novo apoio ou equivalência entre aplicações. Q176 tem cotejo matemático condicionado aos fatores registrados pelo autor, sem opção/chave confirmada de modo independente.

**Não somar registros históricos sem ledger por ocorrência e disjunção comprovada.** As 370 referências extras históricas reportadas não têm ledger de apoios nominais reconciliado; permanecem fora da soma. O mesmo vale para os 44 apoios antigos de Enem 2017 D2, 736 registros históricos anteriores, 1.839 localizadores do catálogo regular e outros vestibulares/alíneas. Delta histórico comprovado: zero. Nem a disponibilidade de documento nem o acréscimo nominal comprovam ineditismo, custódia ou autorização.

Idiomas Enem D1 são alternativas: 95 ocorrências nominais (5 inglês, 5 espanhol, 85 comuns), 90 por aluno. Edição e aplicação permanecem distintas. As 2.195 linhas e os 24 recortes de V6 estão intactos, inclusive as ressalvas anteriores.

## Qualidade e direitos

A QA textual de trabalho abrange os 30 apoios: 18 mantidos, propostas privadas em 12 posições, 15 campos sugeridos (nove campos de melhoria didática de Matemática, cinco passos/dicas de Ciências da Natureza e uma frase de resolução separada), nenhum aplicado. Em Matemática, houve 25 cotejos independentes de texto/opção indexada e um condicionado aos fatores autorais (Q176). Das 60 reservas, 46 estão nos escopos de QA independente preservados e 14 restantes (Q122–135) foram reconciliadas somente pelo ledger autoral, sem revisão independente adicional de conteúdo. Nenhuma reabertura de reserva. Zero raster novo; não afirmar custódia, igualdade binária, QA humana ou definitividade.

A disponibilidade de provas em páginas oficiais não comprova autorização de reprodução, adaptação ou distribuição comercial, inclusive de ativos de terceiros. O aviso institucional do Inep descreve esses arquivos como disponibilizados [para consulta](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-inep-libera-para-consulta-gabaritos-e-cadernos-de-questoes-do-exame/). Nenhum direito, custódia, autorização para treino, pontuação ou distribuição comercial se conclui pelo inventário. Zero exercício ativo ou pontuável.

## Arquivos e verificação

- `posicoes.csv`: mesma lista de campos de V6; identidade recorte, posição e idioma. Fonte oficial em nível de índice e página vazia quando não verificada. Nenhuma questão reproduzida.
- `recortes.csv`: mesmas colunas de contagem/proveniência de V6. O rótulo raster histórico não implica licença, custódia ou equivalência binária. Modalidade e código D6 preservam a reaplicação separada.
- `verificar.py`: valida em leitura campos, estados, totais, identidades, hashes e ancestralidade. Confere os cinco arquivos V6 pelos hashes, executa seu verificador (que verifica V5 até V2), confirma as 90 novas posições, 60 reservas, 26 páginas vazias, Q150 reservado e extensão estrita da lista D6. Não altera o restante.
- `SHA256SUMS`: hashes dos quatro arquivos V7. No checkout com V2–V6 intactos, execute `python3 verificar.py` e `sha256sum -c SHA256SUMS`. Não publica, integra, pontua ou habilita algo.

Não foram incluídos texto de prova, questão, alternativa, solução, chave oficial, audiovisual, dados pessoais, endereços de armazenamento, referências privadas ou detalhes de reservas.
