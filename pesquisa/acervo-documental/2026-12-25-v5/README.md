# Prepara — snapshot documental de consulta, V5 (25/12/2026)

**Rascunho de inventário; zero exercícios liberados.** Apenas metadados factuais de consulta, não banco de questões, provas, enunciados, imagens, alternativas, respostas, correção operacional ou dados pessoais. V2, V3 e V4 permanecem nos diretórios anteriores. Este V5 acrescenta um recorte nominal, sem alterar nenhuma linha ancestral.

## Recorte

São 23 recortes de Enem e Fuvest, com 2.105 posições nominais: 1.672 apoios privados documentados, 422 retenções editoriais, 11 anulações confirmadas e nenhuma pendência nominal **dentro deste recorte**. São 2.094 posições documentalmente válidas, não liberadas. Enem: 1.082 apoios; Fuvest: 590. Proveniência dos apoios: 1.391 com observação de raster histórico, 280 com documentação textual sem raster individual comprovado e um de modalidade indeterminada.

O acréscimo nominal em relação ao V4 é Enem 2024, dia 2, C7 Azul regular nacional impresso: 90 posições, 38 apoios documentados somente por texto, 51 retenções e uma anulação explícita na folha própria (posição 129, excluída do catálogo válido). Não há pendência nominal. A documentação da prova provém de fragmentos de texto do índice oficial; a rota direta anteriormente indisponível não foi reaberta. São 17 posições sem fragmento recuperado, integralmente preservadas entre as retenções. **Zero raster neste novo recorte.** A igualdade binária com a prova canônica, a custódia, a validação visual e a definitividade integral não foram demonstradas.

A posição 91 continua com o rascunho nominal existente, mas em retenção editorial por incompatibilidade de classificação e apoio. Não foi promovida a questão pronta nem foi contabilizada como nova reserva adicional. A posição 104 tem apoio ecológico de escopo restrito; a classificação mais ampla não está validada. Nenhum desses registros é liberado.

**Não somar registros históricos sem ledger nominal reconciliado:** os 44 apoios antigos do Enem 2017 D2, e os 736 registros históricos mencionados nos inventários anteriores, continuam com sobreposição desconhecida. Não somar também os 1.839 localizadores anteriores, outros vestibulares ou alíneas discursivas. O Enem 2024 D2 não comprova ineditismo sobre trabalho histórico. Delta histórico comprovado: zero. O número nominal não é quantidade de questões completas nem autoriza uso.

Idiomas Enem D1 são alternativas: 95 ocorrências nominais (5 inglês, 5 espanhol, 85 comuns), 90 por aluno. Edição e aplicação permanecem distintas, inclusive Enem 2020 aplicado em 2021. Não houve mudança nas 2.015 linhas do V4 nem nos seus 22 recortes.

## Qualidade e direitos

A reconciliação documental de QA do novo recorte preserva 38 apoios textuais, 51 reservas e a anulação de posição 129. Entre os apoios, 22 foram mantidos, com propostas privadas em 16 posições, totalizando 24 campos sugeridos (17 passos/dicas e sete resoluções), nenhum aplicado. A posição 91 continua retida pela incompatibilidade apesar da existência do rascunho; a posição 104 permanece de escopo estreito. A QA não assegura literalidade do enunciado, fidelidade visual, chave definitiva, revisão humana, acessibilidade ou integração do banco.

A disponibilidade de provas em páginas oficiais não comprova autorização de reprodução, adaptação ou distribuição comercial, incluindo ativos de terceiros. O aviso institucional do Inep descreve arquivos disponibilizados [para consulta](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-inep-libera-para-consulta-gabaritos-e-cadernos-de-questoes-do-exame/). Nenhum direito, custódia, autorização de treino, pontuação ou distribuição comercial se conclui pelo inventário. Zero exercício ativo ou pontuável.

## Arquivos e verificação

- `posicoes.csv`: mesma lista de campos do V4; a identidade nominal é recorte, posição e idioma. A fonte é índice institucional, não a reprodução de questão.
- `recortes.csv`: mesmas colunas de contagem e proveniência do V4; o rótulo raster histórico não implica licença, arquivo sob custódia ou equivalência binária.
- `verificar.py`: verifica em leitura campos, estados, totais, identidades, hashes e ancestralidade. Confere os cinco arquivos V4 pelos hashes, executa seu verificador (que verifica V3 e V2), e confirma as novas 90 linhas, a posição 129 anulada e 51 retenções, sem alterar o restante.
- `SHA256SUMS`: hashes dos quatro arquivos V5. No checkout com V2, V3 e V4 intactos, execute `python3 verificar.py` e `sha256sum -c SHA256SUMS`. Nenhum comando publica, integra, pontua ou habilita algo.

Não foram incluídos texto de prova, questão, alternativa, solução, chave oficial, audiovisual, dados pessoais, endereços de armazenamento, referências privadas ou detalhes de reservas.
