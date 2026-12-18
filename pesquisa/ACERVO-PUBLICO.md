# Acervo no site estático

Em **Questões**, o Prepara permite consultar 1.839 referências reais: dia 1 (azul 1) e dia 2 (azul 7), de 2017 a 2026. Todos são da aplicação regular impressa do Enem. Não inclui as outras cores e aplicações. Cada ficha abre o PDF do Inep na página do item. Os rótulos são sugestões editoriais do Prepara, não a classificação da banca. A prévia de diagnóstico e os exemplos com correção continuam separados.

Em 2026, são 89 referências válidas no [dia 2](../bases/enem/2026-regular-d2-c7/README.md), com uma anulada excluída, e 95 no [dia 1](../bases/enem/2026-regular-d1-c1/README.md), com nenhuma anulada entre as chaves consultadas. Os cadernos do dia 1 de [2025](../bases/enem/2025-regular-d1-c1/README.md), [2024](../bases/enem/2024-regular-d1-c1/README.md) [2023](../bases/enem/2023-regular-d1-c1/README.md) [2022](../bases/enem/2022-regular-d1-c1/README.md) [2021](../bases/enem/2021-regular-d1-c1/README.md) [2020](../bases/enem/2020-regular-d1-c1/README.md), [2019](../bases/enem/2019-regular-d1-c1/README.md), [2018](../bases/enem/2018-regular-d1-c1/README.md) e [2017](../bases/enem/2017-regular-d1-c1/README.md) têm 95 referências cada, também sem anuladas nas chaves consultadas. Cada lote de 95 do dia 1 inclui 85 comuns e duas opções mutuamente alternativas de cinco questões de idioma. Cada participante responde a 90. Redação não integra este índice. Os relatórios registram as limitações de transporte dos PDFs. No [dia 2 de 2022](../bases/enem/2022-regular-d2-c7/README.md), a chave pública e a seleção usada no cálculo retrospectivo do microEnem têm escopos distintos. O [dia 2 de 2021](../bases/enem/2021-regular-d2-c7/README.md) exclui a questão 138 anulada do azul. O [dia 2 da edição 2020](../bases/enem/2020-regular-d2-c7/README.md) é do impresso aplicado em 2021 e exclui duas anuladas. O [dia 2 de 2019](../bases/enem/2019-regular-d2-c7/README.md) mantém o endereço original do caderno no diretório histórico do Inep. O [dia 2 de 2018](../bases/enem/2018-regular-d2-c7/README.md) exclui a questão 163 azul anulada. O índice não usa o gabarito para corrigir exercícios nem depende do PDF responder para listar as referências.

A [matriz de cobertura](./COBERTURA-ENEM.md) distingue o recorte indexado dos cadernos pendentes.

## Documentação fora do índice estático

Estes registros ficam no repositório para consulta e não entram no total de 1.839 referências nem na correção do site.

- **Provão Paulista 2024, C351 V1** (3ª série, principal, dia 2): a [convocação](https://documento.vunesp.com.br/documento/stream/NjUzMTc1NA%3D%3D#page=1) marca **31/10/2024**. O gabarito imprime **31.11.2024**, um literal inválido. A data prevista e o rótulo impresso são distintos; falta uma confirmação do dia efetivo ligada diretamente a esse caderno. Veja o [registro de consulta](../bases/provao-paulista/2024-v1-consulta.json).
- **Provão Paulista 2025, SEED2503** (ingresso em 2026): o [portal da Vunesp](https://provaopaulistaseriado.vunesp.com.br/), em “Provão 2025 - Edital”, lista “Edital - Recursos contra o gabarito”. O ato de 15/12/2025 divulga o resultado da análise dos recursos, incluindo pareceres que deferem anulações, mas não é uma folha de gabarito consolidada por versão. As exclusões já documentadas, incluindo as preventivas, permanecem no [registro V1](../bases/provao-paulista/2025-v1-consulta.json). Os 12 cadernos continuam em consulta documental, sem correção nem pontuação.
- **Provão Paulista 2026, 2ª série, principal, dia 1**: o [portal da Vunesp](https://provaopaulistaseriado.vunesp.com.br/) identifica as quatro versões como **201**. O rodapé da página 3 imprime **000** nos cadernos [V1](https://stcdndev.blob.core.windows.net/lib/SEED2602/SEED2602_201_2EM_CAD01_PROVA-3bed51ef4cf349dc812414fe4a525242.pdf#page=3), [V2](https://stcdndev.blob.core.windows.net/lib/SEED2602/SEED2602_201_2EM_CAD02_PROVA-ce876690e79d455c869bd2e1cc384279.pdf#page=3), [V3](https://stcdndev.blob.core.windows.net/lib/SEED2602/SEED2602_201_2EM_CAD03_PROVA-1f26c489bdbc4ff99cec2c25cd7812ea.pdf#page=3) e [V4](https://stcdndev.blob.core.windows.net/lib/SEED2602/SEED2602_201_2EM_CAD04_PROVA-9212b31a58e2471d8f7269430612bc0e.pdf#page=3). Não há equivalência confirmada entre os códigos ou entre posições das versões. Nenhuma das 48 posições da V1 foi acrescentada ao [registro de consulta](../bases/provao-paulista/2026-v1-consulta.json).
- **Fuvest, primeira fase regular**: o [caderno V1 para ingresso em 2025](https://www.fuvest.br/fuvest2025_primeira_fase_prova_V1.pdf#page=1) (17/11/2024) tem 90 posições no texto indexado. O [caderno V1 para ingresso em 2026](https://www.fuvest.br/fuvest2026-fase1-prova-V1.pdf#page=1) (23/11/2025) declara 90 posições na capa; o [acervo da banca](https://www.fuvest.br/acervo-vestibular-2026/) lista retificação da chave em 26/11/2025. Nos dez ingressos de 2018 a 2027, esta auditoria localizou pelo menos um endereço oficial de caderno da primeira fase por edição, mas não tem nenhum par de caderno integral e chave final verificado por arquivo. Isso não significa que a banca não tenha publicado os gabaritos. Nenhum item foi liberado para prática ou pontuação.

## Reproduzir

Node 24, na raiz. Não precisa de rede, chaves ou instalação:

    node pesquisa/gerar-acervo.mjs
    node pesquisa/gerar-acervo.mjs --check
    sha256sum -c pesquisa/acervo-enem.sha256
    node --test tests/*.test.mjs

O gerador só lê os 20 lotes autorizados em bases/enem (dois cadernos por edição, de 2017 a 2026). Invoca os carregadores **sem chave**, valida que não há correção/resolução e seleciona explicitamente edição, URL do PDF oficial, número, página, disciplina, assunto e habilidade; inclui o ano de aplicação se diferente da edição, e no dia 1 o idioma ou a página do texto-base, quando aplicável. As anuladas não entram. Nenhum enunciado, alternativa, imagem, PDF, chave ou manifesto de resposta é copiado. Em retificação, atualizar primeiro o lote-fonte e rodar novamente a geração, os testes e o deploy; rollback não deve republicar item anulado. Cada edição/caderno novo exige revisão de escopo e extensão explícita do gerador.

Netlify serve apenas prepara/. O índice JSON é carregado ao abrir Questões. O filtro roda no navegador: não transmite busca, e acervo não recolhe respostas, usa login, chama /v1 ou modifica armazenamento da prévia. A sessão de navegação mantém filtros e foco ao voltar de uma questão. Os permalinks existentes, como #questoes/2023-91, permanecem. As cinco variantes de idioma de cada língua têm sufixos distintos, como #questoes/2026-1-en e #questoes/2026-1-es.

## Teste de interface

Com Playwright e Chromium instalados:

    python3 tests/browser_acervo_publico.py
    python3 tests/browser_motion.py

PREPARA_BROWSER e PREPARA_CHROMIUM apontam para o executável Chromium quando necessário. O teste roda em localhost usando os arquivos estáticos reais; o único erro simulado é a indisponibilidade do índice antes de repetir a consulta. O PDF não é baixado pelo teste. Sem JavaScript, há acesso direto ao acervo oficial do Inep.
