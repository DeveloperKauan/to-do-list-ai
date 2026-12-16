# Acervo no site estático

Em **Questões**, o Prepara permite consultar 1.839 referências reais: dia 1 (azul 1) e dia 2 (azul 7), de 2017 a 2026. Todos são da aplicação regular impressa do Enem. Não inclui as outras cores e aplicações. Cada ficha abre o PDF do Inep na página do item. Os rótulos são sugestões editoriais do Prepara, não a classificação da banca. A prévia de diagnóstico e os exemplos com correção continuam separados.

Em 2026, são 89 referências válidas no [dia 2](../bases/enem/2026-regular-d2-c7/README.md), com uma anulada excluída, e 95 no [dia 1](../bases/enem/2026-regular-d1-c1/README.md), com nenhuma anulada entre as chaves consultadas. Os cadernos do dia 1 de [2025](../bases/enem/2025-regular-d1-c1/README.md), [2024](../bases/enem/2024-regular-d1-c1/README.md) [2023](../bases/enem/2023-regular-d1-c1/README.md) [2022](../bases/enem/2022-regular-d1-c1/README.md) [2021](../bases/enem/2021-regular-d1-c1/README.md) [2020](../bases/enem/2020-regular-d1-c1/README.md), [2019](../bases/enem/2019-regular-d1-c1/README.md), [2018](../bases/enem/2018-regular-d1-c1/README.md) e [2017](../bases/enem/2017-regular-d1-c1/README.md) têm 95 referências cada, também sem anuladas nas chaves consultadas. Cada lote de 95 do dia 1 inclui 85 comuns e duas opções mutuamente alternativas de cinco questões de idioma. Cada participante responde a 90. Redação não integra este índice. Os relatórios registram as limitações de transporte dos PDFs. No [dia 2 de 2022](../bases/enem/2022-regular-d2-c7/README.md), a chave pública e a seleção usada no cálculo retrospectivo do microEnem têm escopos distintos. O [dia 2 de 2021](../bases/enem/2021-regular-d2-c7/README.md) exclui a questão 138 anulada do azul. O [dia 2 da edição 2020](../bases/enem/2020-regular-d2-c7/README.md) é do impresso aplicado em 2021 e exclui duas anuladas. O [dia 2 de 2019](../bases/enem/2019-regular-d2-c7/README.md) mantém o endereço original do caderno no diretório histórico do Inep. O [dia 2 de 2018](../bases/enem/2018-regular-d2-c7/README.md) exclui a questão 163 azul anulada. O índice não usa o gabarito para corrigir exercícios nem depende do PDF responder para listar as referências.

A [matriz de cobertura](./COBERTURA-ENEM.md) distingue o recorte indexado dos cadernos pendentes.

## Reproduzir

Node 24, na raiz. Não precisa de rede, chaves ou instalação:

    node pesquisa/gerar-acervo.mjs
    node pesquisa/gerar-acervo.mjs --check
    sha256sum -c pesquisa/acervo-enem.sha256
    node --test tests/*.test.mjs

O gerador só lê os dezessete lotes autorizados em bases/enem. Invoca os carregadores **sem chave**, valida que não há correção/resolução e seleciona explicitamente edição, URL do PDF oficial, número, página, disciplina, assunto e habilidade; inclui o ano de aplicação se diferente da edição, e no dia 1 o idioma ou a página do texto-base, quando aplicável. As anuladas não entram. Nenhum enunciado, alternativa, imagem, PDF, chave ou manifesto de resposta é copiado. Em retificação, atualizar primeiro o lote-fonte e rodar novamente a geração, os testes e o deploy; rollback não deve republicar item anulado. Cada edição/caderno novo exige revisão de escopo e extensão explícita do gerador.

Netlify serve apenas prepara/. O índice JSON é carregado ao abrir Questões. O filtro roda no navegador: não transmite busca, e acervo não recolhe respostas, usa login, chama /v1 ou modifica armazenamento da prévia. A sessão de navegação mantém filtros e foco ao voltar de uma questão. Os permalinks existentes, como #questoes/2023-91, permanecem. As cinco variantes de idioma de cada língua têm sufixos distintos, como #questoes/2026-1-en e #questoes/2026-1-es.

## Teste de interface

Com Playwright e Chromium instalados:

    python3 tests/browser_acervo_publico.py
    python3 tests/browser_motion.py

PREPARA_BROWSER e PREPARA_CHROMIUM apontam para o executável Chromium quando necessário. O teste roda em localhost usando os arquivos estáticos reais; o único erro simulado é a indisponibilidade do índice antes de repetir a consulta. O PDF não é baixado pelo teste. Sem JavaScript, há acesso direto ao acervo oficial do Inep.
