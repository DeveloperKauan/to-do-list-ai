# Enem 2021 • regular • 1º dia • caderno 1 azul impresso

[Inep: provas e gabaritos](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2021) · [Prova](https://download.inep.gov.br/enem/provas_e_gabaritos/2021_PV_impresso_D1_CD1.pdf) · [Gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2021_GB_impresso_D1_CD1.pdf)

95 referências: 85 comuns e 5 por opção de idioma. Cada participante responde a 90. No azul, inglês 1–2 na página 2 e 3–5 na 3; espanhol 1–2 na 4 e 3–5 na 5. As opções não são somadas no denominador por candidato. Redação, outras cores, digital, reaplicação, PPL e segunda oportunidade não estão no lote.

Em 16/12/2026, as 95 respostas do gabarito azul indexado em HTTPS coincidiram com a cópia local HTTP do Inep. Hash fixa o arquivo analisado, não autentica o transporte. As chaves regulares C1–C4 não registram anuladas neste dia. Poppler e PyMuPDF concordaram nas posições das quatro chaves e nas páginas de C1, C2 e C4. O cotejo por grupos de quatro palavras da camada de texto, com correspondência única nos dois sentidos, confirmou 93 pares C1–C2 e 58 pares C1–C4, todos sem divergência de chave ou idioma. Não foi possível conferir a prova C3 nem as equivalências restantes por causa de arquivos não obtidos e da codificação do texto. A questão 138 azul anulada pertence ao [dia 2](../2021-regular-d2-c7/README.md).

A classificação foi feita item a item com suporte de OCR nas 29 páginas com cabeçalhos de questões, e é sugerida por IA, não matriz oficial ou curadoria docente. Dificuldade e correção não são inferidas. O portal indica [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR); não se presume direito de adaptar ou redistribuir material de terceiros. Publica-se apenas metadados próprios e links, sem enunciados, imagens, alternativas, PDFs, resolução ou chave.

    python3 bases/enem/2021-regular-d1-c1/verificar.py CAMINHO_PROVA CAMINHO_GABARITO
    node pesquisa/gerar-acervo.mjs --check
    node --test tests/*.test.mjs

O verificador usa Poppler e não emite chave. O acervo é somente consulta.
