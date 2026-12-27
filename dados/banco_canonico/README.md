# Banco canônico privado
Um SQLite com `provas`, `questoes`, `alternativas`, `alineas` e `fontes`. A view `v_questoes` agrega metadados de prova para filtros. Não é API pública nem banco de gabaritos.

`FATUAL_HOLD` contém modelo autoral factual. `TEXTO_PRIVADO_HOLD_DECLARADO` contém texto local previamente selecionado por autoridade editorial, sem confirmação independente de direitos/literalidade integral. `PEDAGOGIA_HOLD_SEM_ENUNCIADO` pode conter somente explicação, dicas ou erro comum; não é exercício completo. Condicional, documental, visual e anulação permanecem separados. Todos os gates são zero. Nenhuma chave estruturada, nota, BLOB ou prova em PDF é importada.

Uso offline em ambiente privado:
```sh
python importador_canonico.py --manifesto manifesto-local.json --saida banco-privado.sqlite3
python importador_canonico.py --manifesto incremento-local.json --saida banco-privado.sqlite3 --append
python -m unittest test_importador_canonico.py
```
O manifesto local (não incluso) lista `fontes` com tipo e arquivo local, SHA256 e slot; ou `helpers` com módulo local explicitamente pinado, função aprovada e entradas. Tipos de fonte: `f2_documental`, `f2_fisico`, `f2_autoral` (autor/QA com `qa_path` e `qa_sha256`) ou `linhas_aprovadas` (lista JSON de projeções editoriais autorizadas). Um campo opcional `ids` permite selecionar ocorrências aprovadas no incremento. A autoridade editorial deve controlar o manifesto; a ferramenta não verifica direitos nem substitui QA de conteúdo. O append aceita novas coortes e promoções do mesmo ID partindo de posição documental vazia; uma pedagogia sem enunciado pode receber texto local apenas se seus campos pedagógicos forem preservados exatamente. Não há substituição silenciosa de apoio factual, reserva visual ou anulação.

Consulte `v_questoes` com colunas explícitas e filtros; não exponha `fontes`, `autoridade_json`, localizadores ou conteúdo privado. Não mostre `solucao`/`erro_comum` antes de gesto deliberado. Nenhuma rota de tentativa, ativação ou pontuação existe aqui.
