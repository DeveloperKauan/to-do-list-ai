# Enem 2026 • aplicação regular • 1º dia • caderno 1 azul impresso

[Inep: índice de provas e gabaritos 2026](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2026) · [Prova](https://download.inep.gov.br/enem/provas_e_gabaritos/2026_PV_impresso_D1_CD1.pdf) · [Gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2026_GB_impresso_D1_CD1.pdf)

Aqui são **90 posições para cada participante**, não 95. O acervo lista 95 referências: 85 comuns, cinco para quem escolheu inglês e cinco para quem escolheu espanhol. Números 01–05 são reutilizados por idioma, mas identificadores e gabaritos não se misturam. Cada opção inclui 45 posições de Linguagens e 45 de Ciências Humanas. O tema de redação do caderno não é indexado neste lote. Só a cor azul entra no catálogo.

Não houve questão anulada nos quatro gabaritos da aplicação regular consultados para este dia. A exclusão da 159 é do segundo dia e não informa o estado do primeiro dia. Para as posições 9–13 e 46–50, a ficha também identifica a página anterior com o texto-base comum.

## O que foi conferido

Em 16/12/2026, o índice oficial HTTPS da banca e o [anúncio de publicação](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-inep-libera-para-consulta-gabaritos-e-cadernos-de-questoes-do-exame) estavam disponíveis. A leitura direta dos PDFs nesta rodada usou cópias HTTP obtidas no domínio do Inep; o PDF da chave não pôde ser reconferido por HTTPS. Os hashes fixam o retrato auditado, não autenticam quem o serviu.

90 posições, páginas das 95 referências e letras por cor conferidas entre Poppler e PyMuPDF. Ordem numérica e colunas de língua cruzadas separadamente. Para comparar cores, foram cruzados 285 pares pela unicidade dos 75 primeiros caracteres alfanuméricos normalizados de cada questão da camada de texto; nenhuma divergência de idioma ou de chave nos pares. Isso não certifica identidade integral de imagens. Nenhuma variante de cor foi importada.

As classificações são sugestões editoriais por IA, não são a matriz oficial nem passaram por curadoria docente. As etiquetas descrevem a operação cobrada, não servem sozinhas para atribuir domínio ou dificuldade. A revisão pontual também conferiu tirinha em espanhol, charge e esquema de transporte que dependem de figuras.

O portal indica [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR); não é base para presumir direitos sobre obras de terceiros ou adaptações. Só metadados próprios, links, créditos e código; sem arquivos de prova, enunciados, figuras, alternativas, chave ou respostas comentadas.

## Reproduzir

Com Python 3 e Poppler, a partir da raiz:

    python3 bases/enem/2026-regular-d1-c1/verificar.py CAMINHO_PROVA CAMINHO_GABARITO
    node --test tests/*.test.mjs

O verificador valida os arquivos e a sequência ordenada por inglês 1–5, espanhol 1–5 e posições comuns de 6–90, sem emitir letras. O site oferece consulta e não ativa correção ou treino com este lote.
