# Ponte de metadados do banco privado para quarentena

O módulo `pesquisa/provao-rascunho-metadados.mjs` conecta uma projeção fechada de metadados ao inspetor de recebimento já existente. Não importa respostas, enunciados, alternativas, soluções, blobs, caminhos ou IDs do Drive. O chamador usa aliases para documentos, valida o caderno e as páginas no índice público, mantém uma posição por ocorrência e separa reservas e imagens declaradas. O resumo não revela as referências dos arquivos e não vira catálogo de treino.

O teste físico de projeção com o banco privado (sem selecionar campos de conteúdo) reconciliou quatro cadernos completos nominalmente: C010/2023 (40 candidatas + 2 reservas), C012/2023 (38 + 4), C014/2023 (42 + 0), C151/2024 (37 + 5), total de 168 posições, 157 candidatas e 11 reservas. As 157 não são questões liberadas. Todos os gates públicos e de pontuação ficaram em zero; nenhum selo de estrutura ou de apoio é fabricado.

Teste: `node --test tests/provao-rascunho-metadados.test.mjs`. O formato fechado fica definido no módulo e nos exemplos sintéticos. Antes de montar runtime e liberar conteúdo, faltam validação do escopo de direitos, comprovação documental da definitividade onde aplicável, revisão humana, verificação de bytes/componentes e controle de acesso. Este módulo não publica, serve ou corrige questões.
