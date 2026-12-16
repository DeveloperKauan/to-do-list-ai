# Enem 2021 • regular • 2º dia • caderno 7 azul impresso

[Inep: provas e gabaritos](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2021) · [Prova](https://download.inep.gov.br/enem/provas_e_gabaritos/2021_PV_impresso_D2_CD7.pdf) · [Gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2021_GB_impresso_D2_CD7.pdf)

90 posições no caderno, 89 referências válidas: 45 de Ciências da Natureza e 44 de Matemática. A 138 azul está anulada no gabarito oficial e não entra. As quatro chaves impressas assinalam as posições 178 (C5), 155 (C6), 138 (C7) e 157 (C8) como anuladas em seus próprios cadernos. A equivalência entre C6 155 e C7 138 foi verificada também nos enunciados. Números de outros cadernos não são excluídos por coincidência de posição com questões válidas do azul.

Em 16/12/2026, comparei todas as 90 posições do gabarito azul indexado em HTTPS com a cópia local HTTP do Inep, sem divergência. Os hashes identificam as cópias examinadas, não autenticam o transporte. Poppler e PyMuPDF concordaram em posições e páginas de C6 e C7, e nas quatro chaves. Em 86 equivalências únicas entre C6 e C7 verificadas por grupos de palavras da camada de texto, não houve diferença na chave. Outras quatro equivalências e as provas C5/C8 não foram integralmente comparadas; nada disso é contado no lote azul. A camada de texto de 2021 tem trechos mal codificados: houve leitura individual apoiada por OCR local das 30 páginas com questões e recortes adicionais. O link aponta para a página inicial da questão.

Os rótulos são sugestões editoriais por IA, não matriz oficial, curadoria docente ou dificuldade medida. Reaplicação, PPL, formatos acessíveis, digital e outras cores não integram o lote. O portal indica [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR); o índice inclui apenas metadados próprios e links, sem pressupor licença de adaptação ou redistribuição de materiais de terceiros. Não publica PDF, enunciado, imagem, alternativa, chave ou resolução.

    python3 bases/enem/2021-regular-d2-c7/verificar.py CAMINHO_PROVA CAMINHO_GABARITO
    node pesquisa/gerar-acervo.mjs --check
    node --test tests/*.test.mjs

O verificador usa Poppler, emite somente o resumo por padrão e não corrige exercícios.
