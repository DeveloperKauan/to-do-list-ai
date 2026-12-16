# Acervo no site estático

Em **Questões**, o Prepara permite consultar 354 referências reais: caderno azul 7 do Enem (aplicação regular, segundo dia), 2023–2026. Não inclui os demais cadernos nem edições. Cada ficha abre o PDF do Inep na página do item. Os rótulos são sugestões editoriais do Prepara, não a classificação da banca. A prévia de diagnóstico e os exemplos com correção continuam separados.

Em 2026 são 89 posições válidas e uma anulada excluída. O [relatório do lote de 2026](../bases/enem/2026-regular-d2-c7/README.md) registra a verificação entre cores e a limitação de transporte dos PDFs. O índice não usa o gabarito para corrigir exercícios nem depende do PDF responder para listar as referências.

## Reproduzir

Node 24, na raiz. Não precisa de rede, chaves ou instalação:

    node pesquisa/gerar-acervo.mjs
    node pesquisa/gerar-acervo.mjs --check
    sha256sum -c pesquisa/acervo-enem.sha256
    node --test tests/*.test.mjs

O gerador só lê os quatro lotes autorizados em bases/enem. Invoca os carregadores **sem chave**, valida que não há correção/resolução e seleciona explicitamente edição, URL do PDF oficial, número, página, disciplina, assunto e habilidade. As anuladas não entram. Nenhum enunciado, alternativa, imagem, PDF, chave ou manifesto de resposta é copiado. Em retificação, atualizar primeiro o lote-fonte e rodar novamente a geração, os testes e o deploy; rollback não deve republicar item anulado. Cada edição/caderno novo exige revisão de escopo e extensão explícita do gerador.

Netlify serve apenas prepara/. O índice JSON é carregado ao abrir Questões. O filtro roda no navegador: não transmite busca, e acervo não recolhe respostas, usa login, chama /v1 ou modifica armazenamento da prévia. A sessão de navegação mantém filtros e foco ao voltar de uma questão. Os permalinks são do tipo #questoes/2023-91.

## Teste de interface

Com Playwright e Chromium instalados:

    python3 tests/browser_acervo_publico.py
    python3 tests/browser_motion.py

PREPARA_BROWSER e PREPARA_CHROMIUM apontam para o executável Chromium quando necessário. O teste roda em localhost usando os arquivos estáticos reais; o único erro simulado é a indisponibilidade do índice antes de repetir a consulta. O PDF não é baixado pelo teste. Sem JavaScript, há acesso direto ao acervo oficial do Inep.
