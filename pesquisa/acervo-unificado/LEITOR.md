# Consulta editorial offline do banco unificado (v1)

Este módulo lê exclusivamente uma cópia portátil privada, selada e recebida pelo operador autorizado. Não é servidor, autorização, conta, motor de correção ou publicação. Não conectar ao site estático, API, hospedagem ou enviar o SQLite para GitHub. Não registrar enunciados, dicas, resolução, mídias ou resultados de leitura em logs.

## Uso local

Python 3.12, biblioteca padrão. O SQLite deve estar em diretório privado (0700), arquivo regular 0600, sem symlinks e sem WAL/SHM/journal, fora de checkout. Use o SHA-256 esperado de um manifesto privado confiável, não um hash vindo de uma requisição. O reader valida a marca de schema e tabelas físicas da cópia portátil v1, com todos os gates zerados, e abre em mode=ro/query_only/immutable. Não aceita SQL, path ou pareamento enviados por um aluno. A integridade pressupõe um operador e processos confiáveis do próprio UID.

```python
from pathlib import Path
from consulta_privada import abrir_consulta_privada, MODO

with abrir_consulta_privada(
    Path("/diretorio-privado/banco.sqlite"),
    modo=MODO,
    sha256_esperado=sha_privado_conferido,
) as acervo:
    pagina = acervo.listar(
        filtros={"exame": "enem", "edicao": [2025, 2026], "dia": 2},
        limite=50,
    )
    # Somente consumo no processo editorial privado; não imprimir/servir.
    # item = acervo.resolver(id_exato_da_ocorrencia)
    # passo = acervo.ler_apoio(id_exato_da_ocorrencia, "como_comecar")
```

- `listar(filtros, limite, cursor)`: metadados nominais com estado e flags de presença, não o corpo. Filtros exatos por exame, edição, ano_aplicação, caderno, aplicação, série, fase, dia, variante, idioma, estado, disciplina, assunto e habilidade; OR na mesma faceta, AND entre elas. O cursor é o último ID, somente paginação com os mesmos filtros, não autoridade. IDs EN/ES continuam distintos; ausência do filtro idioma não escolhe variante.
- `resolver(id)`: somente montagem privada sem restrição, com fonte/caderno/variante, gates e estrutura revalidados. Distingue enunciado estruturado, texto auxiliar e recorte integral; cinco opções textuais só se reais. Fuvest com opções gráficas não apresenta strings fictícias. Descritores de mídias e contextos não incluem bytes. Não contém resposta/gabarito, correção ou solução.
- `ler_apoio(id, etapa)`: etapas explícitas `como_comecar`, `dica_1`, `dica_2`, `resolucao`. Resolução é o texto didático privado previamente produzido e pode explicar a resposta, não consulta a chave. Erro comum é retornado somente quando presente, nunca fabricado.
- `ler_midia(id, asset_id)` / `ler_contexto(id, contexto_id)`: vínculo composto exato da ocorrência e fonte, integridade SHA256, limite de 4 MiB, assinatura PNG, bytes somente em memória local. Não usar a assinatura como prova de acessibilidade/validade visual. Contexto compartilhado não autoriza leitura através de outro ID sem vínculo.
- HOLD físico, HOLD documental, reserva, anulação, exclusão, ausência ou restrição de rótulo retornam indisponível para o conteúdo. A lista interna mantém estado/flag de restrição. Não corrigir automaticamente, preencher faltas, promover QA ou liberar gate.

A separação de consultas SQL e o authorizer limitam o leitor aos campos explicitamente usados; estas proteções não constituem controle de identidade em ambiente hostil e não substituem autorização real por aluno. Não expor o objeto Python, o SQLite ou o conteúdo a um processo público. Este módulo requer a cópia portátil com auditoria de entrega privada, não a construção intermediária.

## Testes

Coloque `consulta_privada.py` e `test_consulta_privada.py` no mesmo diretório de revisão. Execute:

```sh
python -B test_consulta_privada.py
```

As fixtures são inventadas em memória, sem questões oficiais, credenciais, rede ou política de identidade real. O teste de leitura da cópia real, se autorizado, deve manter todo payload no processo e reportar apenas contagens/booleanos, sem publicar o arquivo. Qualquer uso por aluno, sincronização com conta, direitos por componente, acessibilidade, revisão humana, vigência de folha ou correção requer fronteiras e evidências separadas.
