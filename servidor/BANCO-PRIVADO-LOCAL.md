# Banco privado de questões (consulta local)

Pré-requisito: Node.js 24 e o SQLite canônico privado já materializado. Use o arquivo original, de acesso exclusivo, após a importação terminar. Não coloque o banco no diretório público do site.

Na raiz do projeto:
```sh
node servidor/banco-privado-local.mjs /caminho/para/prepara-banco-canonico-privado.sqlite3
```

Abra a URL de loopback impressa. A página usa o visual verde atual e permite filtrar exame, edição, fase, dia, variante, disciplina, tipo de material e buscar tema, habilidade ou número. A faceta Artes reúne somente as duas grafias Arte/Artes do ENEM, sem alterar a disciplina original das fichas. Os temas são buscados pelo texto existente, sem inferir habilidade oficial. Abra uma ficha para ver somente o material textual disponível e use o botão para revelar a explicação. Alíneas ficam no pai; metadados, pendências visuais, condicionais e materiais textuais não atestados têm rótulos próprios. Se existir resposta privada compatível, o gesto de resolução pode revelar uma letra publicada sem confirmação de definitividade (ou explicitamente preliminar) ou a resposta das alternativas próprias de um modelo autoral. A validade é um rótulo fechado; não é correção oficial, pontuação, feedback de acerto ou treino. Não há upload, conta ou persistência nesta consulta. O texto não substitui o original e uma ficha sem enunciado não é uma questão completa.

O servidor escuta somente em 127.0.0.1 e lê o arquivo em modo somente leitura. Se o banco escolhido possuir a tabela privada de imagens, a ficha recebe apenas descritores de rasters/figuras aprovados para consulta local; imagens autorais da resolução só aparecem pela ação explícita de resolução, com vínculo exato ao pai e à alínea. A ação `imagem` devolve somente PNG ou SVG autoral previamente selecionado, por identificador, escopo e cabeçalho local. Não disponibiliza o SQLite, arquivos de origem, nomes de caminho, hashes, chaves ou referências de custódia. Bancos legados sem imagens continuam textuais. Esta ferramenta editorial não é autenticação/release pública; não exponha a porta ou copie conteúdo para assets estáticos.

Teste sintético:
```sh
node --test tests/banco-privado-local.test.mjs tests/banco-privado-imagens.test.mjs tests/banco-privado-respostas.test.mjs
```

Para executar também o percurso Chromium, informe PREPARA_CHROMIUM com o caminho do executável (Playwright disponível no ambiente). O teste não usa material privado real.
