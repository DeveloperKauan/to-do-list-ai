# Ponte de metadados do banco privado para quarentena

O módulo `pesquisa/provao-rascunho-metadados.mjs` conecta uma projeção fechada de metadados ao inspetor de recebimento já existente. Não importa respostas, enunciados, alternativas, soluções, blobs, caminhos ou IDs do Drive. O chamador usa aliases para documentos, valida o caderno e as páginas no índice público, mantém uma posição por ocorrência e separa reservas e imagens declaradas. O resumo não revela as referências dos arquivos e não vira catálogo de treino.

O teste físico de projeção com o banco privado (sem selecionar campos de conteúdo) reconciliou quatro cadernos completos nominalmente: C010/2023 (40 candidatas + 2 reservas), C012/2023 (38 + 4), C014/2023 (42 + 0), C151/2024 (37 + 5), total de 168 posições, 157 candidatas e 11 reservas. As 157 não são questões liberadas. Todos os gates públicos e de pontuação ficaram em zero; nenhum selo de estrutura ou de apoio é fabricado.

Teste: `node --test tests/provao-rascunho-metadados.test.mjs`. O formato fechado fica definido no módulo e nos exemplos sintéticos. Antes de montar runtime e liberar conteúdo, faltam validação do escopo de direitos, comprovação documental da definitividade onde aplicável, revisão humana, verificação de bytes/componentes e controle de acesso. Este módulo não publica, serve ou corrige questões.

## Regressões da montagem privada

A nova categoria de mídia `recorte_continuacao` é suplementar: não substitui o recorte inicial da questão, não acrescenta posição e não libera correção. IDs locais de figuras das cinco alternativas podem incluir letras maiúsculas, preservadas sem normalização ou aceitação de caminhos. A projeção física mais recente reconciliou 17 cadernos nominalmente fechados, 744 posições (646 candidatas privadas, 98 reservas), 582 vínculos de mídia, zero aptas e zero faltas do recorte inicial obrigatório. Nenhum arquivo, hash de fonte, enunciado, resposta ou dado pessoal é publicado por esse teste. As posições restantes continuam em preparação.

## Extensão às fontes oficiais 2025–2026

A ponte aceita os cadernos V1 presentes no índice das quatro edições, com o mesmo controle de identidade e zero promoção. O índice 2026 não contém total de páginas: a maior página registrada é somente um limite inferior, não comprovação física. O total informado ainda precisa de verificação externa dos bytes. As exclusões permanecem reservas e C201/000 segue fora do índice. A projeção real do banco em montagem reconciliou 26 cadernos (24 de 2023/24 e dois de 2025), 1170 posições (993 candidatas, 177 reservas), 940 vínculos de mídia, zero aptas e zero falta do recorte inicial obrigatório. Para 2026, há apenas custódia e teste sintético desta ponte, não publicação de questões.
