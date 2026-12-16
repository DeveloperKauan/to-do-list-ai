# Enem 2025 • aplicação regular • 1º dia • caderno 1 azul impresso

[Inep: provas e gabaritos de 2025](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2025) · [Prova](https://download.inep.gov.br/enem/provas_e_gabaritos/2025_PV_impresso_D1_CD1.pdf) · [Gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2025_GB_impresso_D1_CD1.pdf)

Este lote tem 95 referências, mas 90 posições para quem faz a prova: 85 comuns, cinco de inglês e cinco alternativas de espanhol. Inglês, posições 1–3 na página 2 e 4–5 na página 3; espanhol, posições 1–3 na página 4 e 4–5 na página 5. As questões 6–10 têm texto-base compartilhado na página 6 e aparecem na 7. A redação não entra neste índice.

O caderno azul do dia 1 desta edição existe também em aplicações distintas. Este lote usa **D1/CD1 regular**, não D3/CD1, D5/CD1 ou versões acessíveis. Não houve anulação nas quatro chaves consultadas para este dia. Não confundir com as três anulações no segundo dia de 2025.

## Evidências e limites

Em 16/12/2026, comparamos o índice oficial e a tabela indexada do gabarito do dia 1, caderno azul, via HTTPS, com 95 respostas do PDF obtido por HTTP no mesmo domínio. A comparação incluiu as duas colunas de idioma: 95/95 coincidentes. A cópia local da prova foi obtida por HTTP; o hash fixa os bytes lidos, mas não é uma assinatura do Inep.

Páginas e posições dos quatro cadernos e respectivas chaves foram confrontadas entre PyMuPDF e Poppler. Cruzamos 285 equivalências por primeiros 75 caracteres alfanuméricos normalizados, únicos em cada caderno: nenhuma divergência de chave ou idioma. Esse método não prova igualdade integral de alternativas e figuras. Só o azul foi importado; cores alternativas não duplicam questões.

Classificação editorial sugerida por IA com leitura individual e checagem visual pontual. Não é classificação oficial ou validação docente. Os rótulos não definem dificuldade nem medem domínio.

O portal indica [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR), sem presumir direitos sobre obras de terceiros ou adaptações. Neste lote há apenas metadados, código e links. Não há enunciados, ilustrações, alternativas, PDFs ou gabarito copiado.

## Reproduzir

Com Python 3 e Poppler, na raiz:

    python3 bases/enem/2025-regular-d1-c1/verificar.py CAMINHO_PROVA CAMINHO_GABARITO
    node pesquisa/gerar-acervo.mjs --check
    node --test tests/*.test.mjs

A verificação cobre a chave em ordem EN 1–5, ES 1–5 e posições 6–90 sem emitir letras. A página oferece consulta, não correção.
