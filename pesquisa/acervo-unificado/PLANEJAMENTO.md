# Planejamento editorial offline v1

O módulo complementar usa apenas `listar` do leitor privado já aberto e pinado. Não abre SQLite diretamente, não lê enunciados, respostas, apoios, mídias ou reservas, não escreve banco e não promove gates. Destina-se à organização editorial privada, não a pesquisa textual de questões ou à interface do aluno.

```python
from planejamento_editorial import resumir, fila_editorial, exportar_fila_completa_json

resumo = resumir(
    acervo,
    filtros={"exame": "provao"},
    termo="geometria",
    agrupar_por=("exame", "disciplina", "assunto"),
)
fila = fila_editorial(
    acervo,
    pendencia="erro_comum_ausente",
    filtros={"exame": "provao"},
    limite=50,
)
# JSON fica no processo privado; não imprimir ou servir, não enviar a GitHub.
fila_bytes = exportar_fila_completa_json(
    acervo, pendencia="erro_comum_ausente"
)
```

- Filtros documentais exatos continuam delegados ao leitor. `areas=["LC","Linguagens"]` seleciona os rótulos literais, OR, sem definir equivalência. `sem_area_documentada=True` inclui os ausentes, não inventa classificação.
- `termo` procura substring nos rótulos de área, disciplina, assunto e habilidade, insensível a acentos e maiúsculas. Não procura enunciado. Sugestão autoral só entra com `incluir_sugestoes_autorais=True`; o resumo conta a correspondência apenas por sugestão separadamente. Não substitui assunto documental ou promove tag. Agrupar por `assunto_autoral` exige o mesmo opt-in.
- O resumo distingue nominais, montagens físicas, candidatas sem restrição, retenções, reservas, HOLD/fonte e exclusões. Texto e opções estruturados não significam questão acessível; recorte integral e opção gráfica não viram texto; tipo e flags são conferidos pela allowlist exata de cada exame antes da contagem. Os contextos materiais registrados contam vínculos explícitos, não provam ausência de contexto quando zero (por exemplo, Fuvest usa assets). Acessibilidade pendente, flag ausente e flag não pendente declarada são três situações; nenhuma atesta leitor de tela. A pendência `verificar_evidencia_acessibilidade` reúne flag 0 ou ausente, pedindo localizar evidência existente, sem revalidar automaticamente toda questão.
- A fila inclui somente montagens privadas sem restrição, mais metadado de ocorrência sem restrição com estado explícito `pendente_fonte` na tarefa documental. Não inclui IDs de HOLD, reserva, anulação ou exclusão, não manda reabrir material. Pendência de QA significa conferir pinos existentes primeiro, não repetir QA; ausência de etiqueta documental não se completa por inferência.
- `fila_editorial` é paginada até 200 itens; `proximo` é token opaco de paginação; use os mesmos filtros e pendência. O token confere fingerprint de seleção, digest do conjunto de IDs e último ID existente. Mudança de filtro, pendência ou conjunto de IDs é recusada; descarte o cursor ao alterar a consulta. O token não é assinatura, prova do snapshot ou autorização. `exportar_fila_json` retorna uma página JSON. `exportar_fila_completa_json` retorna fila completa em memória, teto 5.000, rejeitando excedente em vez de truncar. Os registros de fila contêm identidade nominal, rótulos documentais e enum de pendência, sem corpo, respostas, paths, fonte bruta, mídia ou razão de reserva. Qualquer gravação/entrega deve ficar no armazenamento autorizado e privado.

Execute testes sintéticos com os dois módulos no mesmo diretório de revisão:

```sh
python -B test_planejamento_editorial.py
```

A ausência de um caderno do índice consolidado não é detectável pela fila de posições existentes. O módulo não afirma que a cobertura nacional, direitos, QA humana, folha definitiva, acessibilidade ou produção estejam concluídos.
