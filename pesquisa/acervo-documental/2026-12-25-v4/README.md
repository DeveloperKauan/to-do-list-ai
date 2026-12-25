# Prepara — snapshot documental de consulta, V4 (25/12/2026)

**Rascunho de inventário; zero exercícios liberados.** Somente metadados factuais de consulta, não banco de questões, provas, enunciados, imagens, alternativas, respostas ou correção operacional. V2 e V3 permanecem nos diretórios anteriores; este V4 acrescenta um recorte nominal, sem alterar nenhuma linha ancestral.

## Recorte

São 22 recortes de Enem e Fuvest, com 2.015 posições nominais: 1.634 apoios privados documentados, 371 retenções editoriais, 10 anulações confirmadas e nenhuma pendência nominal **dentro deste recorte**. São 2.005 posições documentalmente válidas, não liberadas. Enem: 1.044 apoios; Fuvest: 590. Proveniência dos apoios: 1.391 com observação de raster histórico, 242 com documentação textual sem raster individual comprovado e um de modalidade indeterminada.

A única adição nominal em relação ao V3 é Enem 2017, dia 2, C7 Azul regular nacional impresso: 90 posições (62 apoios privados e 28 retenções), nenhuma anulação observada na folha própria e nenhuma pendência nominal. A igualdade binária da fonte oficial alternativa com o PDF canônico não foi demonstrada; todos os 62 apoios têm observação raster histórica dessa rota, não custódia atual ou autorização. Vinte indicações visuais são apenas locadores, não imagens disponibilizadas. A ausência de anulação observada na folha não prova definitividade.

**As 44 fichas históricas do Enem 2017 D2 não têm ledger nominal reconciliado. Sua sobreposição com este mapa é desconhecida.** Não são somadas aos 62, nem aos 1.634. Delta de trabalho histórico confirmado: zero. O acréscimo nominal não constitui comprovação de ineditismo, criação de 62 questões ou disponibilidade para treino. Não somar a este inventário os 1.839 localizadores anteriores, os 736 registros históricos sem disjunção nominal comprovada, outros vestibulares ou alíneas discursivas.

Idiomas Enem D1 são alternativas: 95 ocorrências nominais (5 inglês, 5 espanhol, 85 comuns), 90 por aluno. Edição e aplicação permanecem distintas, inclusive Enem 2020 aplicado em 2021. Não houve mudança nas 1.925 linhas do V3 nem nos seus 21 recortes.

## Qualidade e direitos

No novo recorte, a reconciliação de QA de trabalho de 90 posições cobre 62 apoios e 28 reservas preservadas. Mantiveram-se 36 apoios, com propostas privadas de melhoria em outros 26, totalizando 33 campos sugeridos, nenhum aplicado. A revisão não assegura a fidelidade visual, a chave definitiva, a custódia dos arquivos de origem, a revisão humana, a acessibilidade, o licenciamento ou a integração do banco.

A disponibilidade de provas em páginas oficiais não comprova autorização de reprodução, adaptação ou distribuição comercial, incluindo ativos de terceiros. O aviso institucional do Inep descreve arquivos disponibilizados [para consulta](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-inep-libera-para-consulta-gabaritos-e-cadernos-de-questoes-do-exame/). Este inventário não autoriza utilizar as provas em produto pago nem calcular nota. Zero exercício ativo ou pontuável.

## Arquivos e verificação

- `posicoes.csv`: mesma lista de campos do V3; a identidade é recorte, posição e idioma. Fonte oficial apenas em nível de índice. A linha é localizador documental, não uma questão reproduzida.
- `recortes.csv`: mesmas colunas de contagem e proveniência do V3; o rótulo raster histórico não implica licença, arquivo sob custódia ou equivalência binária.
- `verificar.py`: verifica em leitura apenas campos, estados, totais, identidades, hashes e ancestralidade. Verifica os cinco arquivos V3 pelos hashes, executa o verificador ancestral V3 (que preserva e confere V2), e confirma as novas 90 linhas sem alterar o restante.
- `SHA256SUMS`: hashes dos quatro arquivos do V4. No checkout com V2 e V3 intactos, execute `python3 verificar.py` e `sha256sum -c SHA256SUMS`. Nenhum comando publica, integra, pontua ou habilita algo.

Não foram incluídos texto de prova, questão, alternativa, solução, chave oficial, audiovisual, dados pessoais, endereços de armazenamento, referências privadas ou detalhes de reservas.
