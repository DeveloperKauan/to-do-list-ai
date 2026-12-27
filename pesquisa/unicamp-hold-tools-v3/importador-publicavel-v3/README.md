# Importador editorial de staging HOLD

Transformação local e aditiva para combinar snapshots editoriais de apoio normalizado. Não é API, crawler, publicação ou motor de correção. Não há arquivos de prova, dados reais, pinos privados ou identificadores de bibliotecas no código e nos testes.

A autoridade editorial deve escolher e aprovar previamente o manifesto local de origem. O importador compara tamanho e SHA-256 dos bytes recebidos, verifica integridade e fechamento dos gates, mas não autentica a procedência de um manifesto arbitrário. Não expor a um cliente web. A confirmação de execução privada é deliberada, não autenticação.

Formato de manifesto de origem:

    {"exame":"FICTICIO","sources":[{"file":"entrada.sqlite3","sha256":"<digest>",
      "bytes":12345,"adapter":"PRIMARY_V1",
      "counts":{"HOLD_FATUAL_PRIVADO":1,"HOLD_META":70,"EXCLUSAO_ANULADA_PRIMARIA":1}}],
     "counts":{"HOLD_FATUAL_PRIVADO":1,"HOLD_META":70,"EXCLUSAO_ANULADA_PRIMARIA":1}}

Adaptadores PRIMARY_V1 e MIRROR_V1 têm contratos explícitos de colunas da origem, documentados pelas consultas constantes no código. Não inferem par/variante pela posição. Exigem 72 posições e quatro pares documentais por lote, estados conhecidos, página física desconhecida, nenhuma equivalência transversal, quatro alternativas e duas evidências individuais em cada apoio. Anulação de espelho é diferente de exclusão primária. Preservam contextos factuais vinculados e textos pedagógicos de uso interno, mas nunca leem ou criam uma coluna de resposta/gabarito da questão. Links documentais ficam dentro do staging local, não retornam via leitor.

Comando (apenas em ambiente editorial autorizado):

    python importador_hold.py --fontes /PASTA --manifesto /MANIFESTO --saida /NOVO_STAGING --consulta-privada

A saída JSON contém o SHA e contagens do novo artifact, que podem servir ao leitor manifest-driven. A operação desserializa fontes verificadas em memória, transforma e valida, grava novo arquivo intermediário e faz commit local sem sobrescrever destino. Falta de input, divergência de SHA/contagem/esquema/gates ou impossibilidade de commit são bloqueios, não fallback permissivo.

Testes: python -m unittest -v test_importador_hold.py. As fixtures são inventadas e geradas em diretório temporário.

V2: valida per-row gates exatamente inteiros zero, PK/FK das tabelas de origem, identidade lote/posição/par, campos pedagógicos não vazios e locadores reconhecidos em texto que poderia aparecer no leitor. Não é DLP geral.

V3: pré-validação de posse local de todos os lotes/posições/opções/evidências/contextos antes de merge; atos e estados por adaptador e confirmação local de anulação da variante canônica; quatro pares disjuntos; evidência documental web restrita e ato por posição/adaptador. Um exame canônico explícito no manifesto. Fontes abertas por descriptor regular no-follow e SHA dos bytes. Validar integridade não comprova autenticidade de URL nem direitos de publicação.
