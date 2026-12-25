# Prepara — snapshot documental de consulta, V6 (25/12/2026)

**Rascunho de inventário; zero exercícios liberados.** Apenas metadados factuais de consulta, não banco de questões, provas, enunciados, imagens, alternativas, respostas, correção operacional ou dados pessoais. V2, V3, V4 e V5 permanecem nos diretórios anteriores. Este V6 acrescenta um recorte nominal, sem alteração ancestral.

## Recorte

São 24 recortes de Enem e Fuvest, com 2.195 posições nominais: 1.701 apoios privados documentados, 482 retenções editoriais, 12 anulações confirmadas e nenhuma pendência nominal **dentro deste recorte**. São 2.183 posições documentalmente válidas, não liberadas. Enem: 1.111 apoios; Fuvest: 590. Proveniência dos apoios: 1.391 com observação de raster histórico, 309 com documentação textual sem raster individual comprovado e um de modalidade indeterminada.

O acréscimo nominal em relação ao V5 é Enem 2023, dia 2, C7 Azul regular nacional impresso: 90 posições, 29 apoios documentados somente por texto, 60 retenções e uma anulação explícita na folha própria (posição 164, excluída do catálogo válido). Nenhuma pendência nominal. A documentação vem de fragmentos textuais do índice oficial. A rota direta previamente indisponível não foi reaberta; **zero raster neste novo recorte**. Oito posições permanecem retidas sem busca de página e três com índice parcial. Não houve reconstrução de colunas ou conteúdo indisponível. A igualdade binária com a prova canônica, a custódia, a validação visual e a definitividade integral não foram demonstradas.

A posição 144 tem cotejo de candidato condicionado à leitura indexada parcial; o vínculo das alternativas não foi independentemente confirmado. A posição 158 e seis outros apoios numéricos têm revisão apenas do raciocínio autoral, sem nova verificação independente de opção ou chave. Não foram promovidos a questões prontas. Todas as retenções e anulações permanecem intactas.

**Não somar registros históricos sem ledger nominal reconciliado:** os 44 apoios antigos de Enem 2017 D2 e os 736 registros históricos mencionados nos inventários anteriores continuam com sobreposição desconhecida. Não somar também os 1.839 localizadores anteriores, outros vestibulares ou alíneas discursivas. O Enem 2023 D2 não comprova ineditismo sobre trabalho histórico. Delta histórico comprovado: zero. O número nominal não é quantidade de questões completas nem autoriza uso.

Idiomas Enem D1 são alternativas: 95 ocorrências nominais (5 inglês, 5 espanhol, 85 comuns), 90 por aluno. Edição e aplicação permanecem distintas, inclusive Enem 2020 aplicado em 2021. Não houve mudança nas 2.105 linhas do V5 nem nos seus 23 recortes, inclusive as ressalvas anteriores de Enem 2024 D2.

## Qualidade e direitos

A reconciliação documental de QA do novo recorte preserva 29 apoios textuais, 60 reservas e a anulação de posição 164. Entre os apoios, 18 foram mantidos, com propostas privadas em 11 posições, totalizando 15 campos sugeridos (11 passos/dicas e quatro resoluções), nenhum aplicado. O recorte é de revisão de trabalho, não certificação dos enunciados, dos vínculos visuais, da chave definitiva, da qualidade humana ou de direitos. Limites das posições 144 e 158 permanecem registrados; nenhuma proposta foi aplicada.

A disponibilidade de provas em páginas oficiais não comprova autorização de reprodução, adaptação ou distribuição comercial, inclusive de ativos de terceiros. O aviso institucional do Inep descreve arquivos disponibilizados [para consulta](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-inep-libera-para-consulta-gabaritos-e-cadernos-de-questoes-do-exame/). Nenhum direito, custódia, autorização de treino, pontuação ou distribuição comercial se conclui pelo inventário. Zero exercício ativo ou pontuável.

## Arquivos e verificação

- `posicoes.csv`: mesma lista de campos do V5; a identidade nominal é recorte, posição e idioma. Fonte oficial apenas em nível de índice, não reprodução de questão.
- `recortes.csv`: mesmas colunas de contagem e proveniência do V5; a presença de raster histórico não implica licença, arquivo sob custódia ou equivalência binária.
- `verificar.py`: valida em leitura campos, estados, totais, identidades, hashes e ancestralidade. Confere os cinco arquivos V5 pelos hashes, executa seu verificador (que verifica V4, V3 e V2), confirma as 90 novas linhas, a posição 164 anulada e 60 retenções, sem alterar o restante.
- `SHA256SUMS`: hashes dos quatro arquivos V6. No checkout com V2–V5 intactos, execute `python3 verificar.py` e `sha256sum -c SHA256SUMS`. Nenhum comando publica, integra, pontua ou habilita algo.

Não foram incluídos texto de prova, questão, alternativa, solução, chave oficial, audiovisual, dados pessoais, endereços de armazenamento, referências privadas ou detalhes de reservas.
