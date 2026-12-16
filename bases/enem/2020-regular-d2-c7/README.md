# Enem 2020 • regular nacional • 2º dia • caderno 7 azul impresso

[Inep: provas e gabaritos](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2020) · [Prova](https://download.inep.gov.br/enem/provas_e_gabaritos/2020_PV_impresso_D2_CD7.pdf) · [Gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2020_GB_impresso_D2_CD7.pdf)

**Edição 2020; segundo dia regular impresso em 24/01/2021**, no calendário revisto em razão da pandemia. A [Casa Civil publicou o calendário](https://www.gov.br/casacivil/pt-br/assuntos/noticias/2020/dezembro/devido-a-pandemia-enem-2020-tera-novas-regras). O [relatório do Inep](https://www.gov.br/inep/pt-br/imagens/acervo-linha-editorial/relatorio_de_gestao_2020.pdf#page=65) registra exceções no Amazonas e em dois municípios de Rondônia. Não mistura a edição 2021 nem as aplicações digital, PPL, acessíveis ou a reaplicação de fevereiro.

Das 90 posições, duas foram anuladas, 135 (Natureza) e 157 (Matemática), anotadas no rodapé do gabarito azul. Restam 88 referências (44 + 44). Nos PDFs oficiais impressos, os gabaritos marcam as posições 114/141 (C5), 129/156 (C6) e 94/143 (C8). As correspondências para C6 e C8 foram verificadas pelo conteúdo; o PDF integral da prova C5 não foi obtido. Nenhuma das outras cores é incorporada.

Em 16/12/2026 o gabarito azul indexado em HTTPS coincidiu com a cópia local HTTP do Inep nas 90 posições. Os hashes identificam os originais cotejados, não autenticam o transporte. As quatro chaves foram conferidas por ordem do texto e geometria da tabela, incluindo asteriscos e notas. Para C6, C7 e C8, Poppler e PyMuPDF concordaram nas páginas de abertura das 90 questões de cada caderno, e 180 equivalências entre cores por prefixo de 75 caracteres alfanuméricos normalizados coincidiram na chave. Isso não certifica igualdade integral de imagens e alternativas.

Os rótulos são sugestões editoriais por IA, não matriz oficial, curadoria docente ou dificuldade medida. O portal indica [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR); não se presume direito de adaptar ou redistribuir obras de terceiros. O índice apenas consulta metadados próprios e links, sem PDF, enunciado, imagem, chave, resolução ou correção automática.

    python3 bases/enem/2020-regular-d2-c7/verificar.py CAMINHO_PROVA CAMINHO_GABARITO
    node pesquisa/gerar-acervo.mjs --check
    node --test tests/*.test.mjs
