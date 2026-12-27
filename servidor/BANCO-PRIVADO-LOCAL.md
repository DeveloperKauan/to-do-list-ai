# Banco privado de questões (consulta local)

Pré-requisito: Node.js 24 e o SQLite canônico privado já materializado. Use o arquivo original, de acesso exclusivo, após a importação terminar. Não coloque o banco no diretório público do site.

Na raiz do projeto:
```sh
node servidor/banco-privado-local.mjs /caminho/para/prepara-banco-canonico-privado.sqlite3
```

Abra a URL de loopback impressa. A página usa o visual verde atual e permite filtrar exame, edição, fase, dia, variante, disciplina, tipo de material e buscar tema, habilidade ou número. Abra uma ficha para ver somente o material textual disponível e use o botão para revelar a explicação. Alíneas ficam no pai; metadados, pendências visuais, condicionais e materiais textuais não atestados têm rótulos próprios. Não há gabarito, pontuação, treino, upload, conta ou persistência nesta consulta. O texto não substitui o original e uma ficha sem enunciado não é uma questão completa.

O servidor escuta somente em 127.0.0.1, lê o arquivo em modo somente leitura e não serve o SQLite, imagens ou referências internas. É uma ferramenta editorial para execução local por operador autorizado, não uma autenticação/release pública. Não exponha a porta nem copie o conteúdo para assets estáticos.

Teste sintético:
```sh
node --test tests/banco-privado-local.test.mjs
```

Para executar também o percurso Chromium, informe PREPARA_CHROMIUM com o caminho do executável (Playwright disponível no ambiente). O teste não usa material privado real.
