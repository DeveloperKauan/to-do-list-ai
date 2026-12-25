# Consulta privada de revisão documental do Provão

Este módulo preparatório não é um endpoint, UI, acervo do estudante ou fonte de correção. Não abre a DB, não lê arquivos de mídia, não autentica usuários e não grava nada. O chamador editorial offline entrega o índice público confiável e uma projeção de metadados por caderno, já no formato de `pesquisa/provao-rascunho-metadados.mjs`. Os aliases de fonte, hashes, nomes de arquivos, bytes, texto, respostas, alternativas, soluções, créditos brutos e dados pessoais não integram o resultado.

## Contrato

`criarConsultaPrivadaProvao({indicePublico, modo, projecoes})` valida cada caderno com a ponte e seu manifesto de recebimento existentes. Use um dos modos `fixture_sintetica_sem_recebimento` ou `recebimento_privado_declarado`; não misture os dois. Cada projeção cobre suas posições nominais, inclusive reservas. Não se cria uma referência para uma posição ausente do índice público: ela só entra na contagem de reservas fora do índice.

A visão em RAM preserva uma identidade por posição. Não combina edições, séries, aplicações, dias ou variantes. A DB privada continua sendo o repositório original; o resultado é um snapshot descartável e deve ser recriado a cada revisão. Ausência de projeção não é ausência de prova, anulação, aprovação ou zero de mídia observada.

```js
const consulta = criarConsultaPrivadaProvao({
  indicePublico, // JSON público local e validado, não conteúdo do aluno
  modo: 'recebimento_privado_declarado',
  projecoes     // projeções fechadas, aliases definidos offline
});
const lista = consulta.buscar({
  filtros: {
    edicao: ['2025','2026'],
    serie: ['3'],
    estado: ['candidata_privada_retida']
  },
  termo: 'Física',
  cursor: 0
});
const detalhe = lista.itens.length
  ? consulta.previsualizar(lista.itens[0].id)
  : null;
```

Filtros permitidos: `edicao`, `serie`, `aplicacao`, `dia`, `cadernoId`, `disciplina`, `idiomaDocumentado`, `assunto`, `habilidade`, `estado`, `tipoConteudo`. Valores são listas de strings. A pesquisa reutiliza o motor documental existente (AND entre campos, OR entre valores, normalização de acento/caixa, 12 por página, facetas). O termo busca apenas os metadados da ficha, não enunciado, alternativa, dica, resposta ou resolução. O modo, posição, dados e filtros nunca vêm de uma sessão de aluno.

O estado distingue candidata privada **retida**, reserva privada ou referência de consulta sem projeção. A contagem de vínculos visuais é declarada, não conferência dos bytes; é nula quando não houve projeção. A revisão, a estrutura, o apoio, os direitos, a folha definitiva, o conteúdo acessível, as respostas e todos os gates de treino/pontuação/publicação permanecem indisponíveis/falsos. O detalhe seleciona ID canônico exato e devolve somente a ficha de metadados; não converte esse rascunho em exercício oficial ou autoral. IDs fora do índice não se tornam pesquisáveis.

Tags provêm somente do decodificador de referências públicas, com classificação sugerida. Assunto/habilidade não documentados são nulos, não inferidos a partir de texto, título ou dados privados. Para expandir tags editoriais 2023–25 ou outras fontes, é necessária uma projeção de vocabulário controlado e revisão explícita por ocorrência, separada do conteúdo bruto. Não usar texto livre da DB como tag de busca sem revisão.

## Prova e limites

`node --test tests/provao-consulta-privada.test.mjs` usa apenas projeções e SQLite em memória sintéticos, incluindo exclusões nominais, modo, filtros, paginação, ausência, privacidade e readback. Não acessa a DB real. O módulo não tem CLI, sink de armazenamento, transporte HTTP, API de aluno, UI ou método de ativação. Antes de uma **prévia visual real**: autorização de acesso do titular, isolamento da infraestrutura privada, revisão dos escopos de direitos, verificação dos bytes/vínculos/representações e política explícita de escopo da prévia; gabarito e solução em classe de acesso separada. Antes da experiência de treino: tudo anterior mais QA humana, acessibilidade e verificação de folha definitiva e revisão pedagógica, reaproveitando as fronteiras editoriais já existentes. Nenhuma dessas condições é comprovada aqui.
