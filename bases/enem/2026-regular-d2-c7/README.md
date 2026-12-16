# Enem 2026 • regular • 2º dia • caderno 7 azul impresso

[Instituto Nacional de Estudos e Pesquisas Educacionais Anísio Teixeira (Inep) — 2026](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2026) · [Prova](https://download.inep.gov.br/enem/provas_e_gabaritos/2026_PV_impresso_D2_CD7.pdf) · [Gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2026_GB_impresso_D2_CD7.pdf)

Das 90 posições deste caderno, 89 são válidas no gabarito consultado: 45 de Natureza e 44 de Matemática. A posição 159 foi anulada e não tem registro. Também não há registros das outras cores. Não voltar a incluir a anulada pelas posições correspondentes nos cadernos regulares impressos 5/153, 6/164 ou 8/158 (notação caderno/posição). Este lote não cobre outras aplicações, versões acessíveis ou o primeiro dia.

## Evidências e limites

O [Inep anunciou a publicação dos cadernos e gabaritos](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-inep-libera-para-consulta-gabaritos-e-cadernos-de-questoes-do-exame) em 18/11/2026. Em 16/12/2026, os endereços foram confirmados no índice oficial HTTPS do Inep. Os arquivos foram obtidos por HTTP no mesmo domínio; não foi possível conferir o conteúdo da chave pelo endereço HTTPS indexado. Os hashes fixam os arquivos examinados, mas não autenticam quem os serviu. Use os endereços HTTPS do manifesto ou navegue pelo índice original; não trate o HTTP como prova independente de autenticidade.

Os quatro cadernos regulares impressos e seus gabaritos foram lidos com Poppler e PyMuPDF: 90 posições por cor, com números, páginas e respectivas chaves sem divergência entre extratores. Foram cruzadas 270 correspondências com a azul pelos primeiros 60 caracteres alfanuméricos normalizados do início de cada enunciado, um prefixo único por questão em cada cor. As letras ou marcas de anulação coincidiram em todas. Esse cotejo não comprova igualdade integral de imagens e alternativas. Não replicamos chaves, textos nem dados de outras cores neste lote.

Os rótulos são sugestões editoriais por IA, não classificação oficial por habilidades do Inep. Foram revisados quatro casos ambíguos (97, 136, 153 e 176, com conferência das figuras) e uma amostra de 15 outras sugestões. Isso não equivale a curadoria docente ou validação psicométrica. Em particular, um erro numa questão que combina duas habilidades não distingue por si só qual delas precisa de revisão.

O portal aponta [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR); não presumimos autorização para adaptar o conteúdo das questões ou redistribuir obras de terceiros. O repositório contém metadados próprios, créditos, links para os originais e código, sem enunciados, figuras, alternativas, resoluções ou letras da chave.

## Verificação e integração no servidor

Da raiz, execute `node --test tests/*.test.mjs`. Para verificar os arquivos privados, com Python 3 e Poppler:

    python3 bases/enem/2026-regular-d2-c7/verificar.py CAMINHO_PROVA CAMINHO_GABARITO

Se os arquivos mudarem, reexecute a auditoria antes de atualizar o manifesto. A opção `--chave-privada` emite uma sequência JSON para uso no servidor. Não a grave no Git, em logs ou em páginas públicas. O hash é calculado em ordem numérica, sem separador, preservando a marcação Anulado.

Na branch com o módulo de busca `catalogo/`, use `criarCatalogo(carregarEnem2026D2Azul())` e o filtro de assunto para pesquisar. Sem chave em memória, a correção fica pendente. Envie ao cliente somente a saída pública do mecanismo de busca. O índice do site estático usa os metadados gerados por `node pesquisa/gerar-acervo.mjs`. Não habilita treino ou pontuação.
