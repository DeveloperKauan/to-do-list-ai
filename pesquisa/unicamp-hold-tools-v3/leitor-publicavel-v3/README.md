# Leitor editorial HOLD

Código local de somente leitura, separado de qualquer API pública, sessão de aluno, motor de nota ou deploy. Não disponibiliza chave oficial, registro de resposta, tentativa, pontuação ou publicação. A resolução pedagógica privada contém o resultado; só é aberta por confirmação explícita.

O consumidor deve fornecer o snapshot e o manifesto **local, previamente aprovado pela autoridade editorial**. Um manifesto qualquer não autentica um banco: o leitor confirma apenas a integridade dos bytes que recebe e os invariantes HOLD. A opção de consulta privada é uma confirmação explícita de uso, não um mecanismo de autenticação. Não colocar atrás de uma rota pública ou aceitar manifestos de clientes. Nenhuma URL é consultada, e saída contendo localizador externo é recusada.

Formato mínimo do manifesto (campos extras são ignorados sem serem retornados):

    {"exame":"FICTICIO","sha256":"<digest de 64 caracteres hex>",
     "bytes":12345,
     "counts":{"HOLD_FATUAL_PRIVADO":2,"HOLD_META":1}}

Os demais estados válidos são HOLD_VISUAL, HOLD_ANULACAO_ESPELHO e EXCLUSAO_ANULADA_PRIMARIA; ausentes contam como zero. O artefato é lido uma vez em bytes, comparado ao manifesto, e desserializado em SQLite na memória (requer Python com sqlite3.Connection.deserialize). Sem alteração do arquivo, sem fallback permissivo. Consultas não fazem equivalência entre variantes: filtro exige par canônico explícito.

Exemplos de comandos, com caminhos locais autorizados:

    python leitor_hold.py --arquivo SNAPSHOT --manifesto MANIFESTO --consulta-privada resumo
    python leitor_hold.py --arquivo SNAPSHOT --manifesto MANIFESTO --consulta-privada apoios --tema geometria --limite 10
    python leitor_hold.py --arquivo SNAPSHOT --manifesto MANIFESTO --consulta-privada documental --status HOLD_VISUAL
    python leitor_hold.py --arquivo SNAPSHOT --manifesto MANIFESTO --consulta-privada abrir_apoio IDENTIFICADOR
    python leitor_hold.py --arquivo SNAPSHOT --manifesto MANIFESTO --consulta-privada abrir_resolucao IDENTIFICADOR --confirmar-spoiler

Testes: python -m unittest -v test_leitor_hold.py. Fixtures inventadas e geradas em diretório temporário, nenhum banco real incluído.

V2: o leitor também valida tipos e roles de tabelas, PK/FK declaradas, identidade lote/edição/fase/par e numeração nominal; gates por linha devem ser inteiros zero exato (NULL e cancelamento +1/−1 recusados), material e quatro opções não vazias, e joins íntegros. A guarda de conteúdo reconhece URLs e alguns locadores internos. Não constitui filtragem geral de conteúdo arbitrário nem DLP.

V3: o manifesto exige um exame único explícito, com prefixo canônico; todos os lotes devem pertencer a ele. Identidade lógica edição/fase/par não pode se repetir. Não aceita bases multi-exame nem mapeia números entre variantes.
