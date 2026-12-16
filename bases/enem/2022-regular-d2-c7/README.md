# Enem 2022 • regular • 2º dia • caderno azul 7 impresso

[Inep: provas e gabaritos 2022](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2022) · [Prova](https://download.inep.gov.br/enem/provas_e_gabaritos/2022_PV_impresso_D2_CD7.pdf) · [Gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2022_GB_impresso_D2_CD7.pdf)

90 posições, **89 referências de consulta**, sendo 45 de Natureza e 44 de Matemática. A 157 da azul 7 está anulada no gabarito público consultado e não entra no índice. Nas outras cores impressas a mesma questão está nas posições 175 do caderno 5, 157 do 6 e 141 do 8. A posição 141 da azul 7 é **outra questão**, com alternativa no gabarito oficial, e permanece consultável. As demais cores, aplicações digitais, reaplicação, PPL e versões acessíveis continuam fora do lote.

## Chave pública versus cálculo retrospectivo

O [Inep anunciou a publicação do gabarito em 23/11/2022](https://www.gov.br/pt-br/noticias/educacao-e-pesquisa/2022/11/gabarito-oficial-do-exame-foi-divulgado-pelo-inep-nesta-quarta-feira). O anúncio não autentica os bytes de uma versão histórica. No PDF oficial publicado consultado nesta revisão, a 141 azul 7 tem resposta e só a 157 está marcada como anulada. A equipe de TRI do Prepara comparou o caderno de Matemática **1075** nos commits do pacote [microEnem de 27/12/2023](https://github.com/inepoficial/microEnem/commit/8004d5f82c7496badddc307d4858f952ea2d2d3a) e [20/09/2024](https://github.com/inepoficial/microEnem/tree/4012dfca65a683a353d725a36b647bda8f9d62e6): a marcação usada pelo cálculo retrospectivo exclui 141 e 157 (43 posições). Isso não prova uma segunda anulação pública nem autoriza aplicar a máscara do pacote ao catálogo. Veja a [nota técnica e o roteiro de reprodução](https://github.com/DeveloperKauan/to-do-list-ai/blob/3193ece25e0fb89a72e21520e7a7a6c55f595810/pesquisa/tri/CONTROLE-2022.md). Não misture o código 1155 da reaplicação/PPL.

## Verificação e limites

Em 16/12/2026, o conteúdo indexado HTTPS da chave oficial coincidiu com 90/90 letras ou marcações da cópia HTTP do mesmo domínio. Poppler e PyMuPDF coincidiram nas 90 posições e chaves de cada uma das quatro cores. Os 270 pares por prefixo alfanumérico normalizado de 75 caracteres não divergiram na resposta ou anulação. Isso não assegura identidade integral de imagens e alternativas. Os hashes confirmam os arquivos examinados, não autenticam a cópia HTTP.

As classificações são sugestões editoriais por IA, não matriz oficial nem curadoria docente. O portal aponta [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR); não presumimos direitos sobre obras de terceiros ou adaptações. Só metadados próprios, referências e código; sem enunciados, ilustrações, alternativas, PDFs, letras da chave, parâmetros por item ou notas de participantes. O índice e este carregador de metadados não pontuam questões.

    python3 bases/enem/2022-regular-d2-c7/verificar.py CAMINHO_PROVA CAMINHO_GABARITO
    node pesquisa/gerar-acervo.mjs --check
    node --test tests/*.test.mjs
