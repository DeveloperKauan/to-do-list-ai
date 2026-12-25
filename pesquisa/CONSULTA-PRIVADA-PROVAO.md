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

Por padrão, tags provêm somente do decodificador de referências públicas, com classificação sugerida. Assunto/habilidade não documentados continuam nulos, não inferidos a partir de texto, título ou dados privados. Não usar texto livre da DB como tag de busca sem revisão.

## Vocabulário de assunto controlado (opt-in)

Passe `manifestoTags` **somente** quando houver um manifesto fechado de etiquetas privadas V2 válido pelo contrato em `pesquisa/TAGS-PRIVADAS-PROVAO.md`. A omissão preserva o DTO, resumo e filtros anteriores; `null` ou V1 são recusados. O modo precisa corresponder (fixture com fixture; recebimento declarado com projeção de tags declarada), e a validação usa o mesmo índice público exato. Não leia `assunto_sugerido`, enunciados, dicas, resolução ou resposta da DB para construir a consulta. O vocabulário V1 proposto não é matriz oficial. O selo da etiqueta identifica a revisão declarada daquele vínculo documental, não compara nem certifica o conteúdo/bytes do recebimento privado. Novo recebimento ou alteração de catálogo exige recotejo explícito; nenhuma versão de tag libera a questão.

```js
const consulta = criarConsultaPrivadaProvao({
  indicePublico, modo: 'recebimento_privado_declarado', projecoes, manifestoTags
});
const lista = consulta.buscar({filtros: {
  codigoAssunto: ['mat.geometria-medidas','mat.algebra-funcoes'],
  estadoEtiqueta: ['sugerida_pendente','revisao_editorial_declarada'],
  edicao: ['2025','2026']
}});
```

A extensão acrescenta `etiquetas` à ficha (modo, versão do vocabulário, estado e códigos/rótulos fixos, revisão apenas declarada) e contagens ao resumo, sem preencher nem substituir `assunto`/`habilidade` do catálogo. Um vínculo positivo ou retido se aplica **somente** às candidatas privadas retidas. Nas reservas e referências sem projeção, `nao_aplicada_neste_recorte` não expõe individualmente os códigos ou rótulos nem torna a posição pesquisável por eles; o resumo identifica a quantidade de registros do manifesto fora das candidatas. `sem_registro`, `retida` e `sugerida_pendente` continuam distintos. Nunca promover para treinável, corrigível ou público.

O filtro `codigoAssunto` aceita códigos exatos do vocabulário, únicos, combinados com OR dentro dessa faceta (cada ocorrência conta uma vez), AND com os demais filtros. `estadoEtiqueta` usa apenas os estados enumerados. A faceta de códigos considera os outros filtros e ignora apenas a própria seleção, reaproveitando o buscador original em subconjuntos de IDs; os outros filtros/facetas continuam com a semântica do buscador local. O termo pode buscar os rótulos/códigos controlados das candidatas, além dos metadados públicos originais, nunca conteúdo bruto. O resumo e as fichas continuam com zero verificação de revisão humana, direitos, ativação, pontuação e publicação.

## Prova e limites

`node --test tests/provao-consulta-privada.test.mjs` usa apenas projeções e SQLite em memória sintéticos, incluindo exclusões nominais, modo, filtros, paginação, ausência, privacidade e readback. As etiquetas da fixture são exclusivamente sintéticas (multi-etiqueta, facetas, deduplicação, supressão de reservas e ausências, modo e V2). Não acessa a DB real. O módulo não tem CLI, sink de armazenamento, transporte HTTP, API de aluno, UI ou método de ativação. Antes de uma **prévia visual real**: autorização de acesso do titular, isolamento da infraestrutura privada, revisão dos escopos de direitos, verificação dos bytes/vínculos/representações e política explícita de escopo da prévia; gabarito e solução em classe de acesso separada. Antes da experiência de treino: tudo anterior mais QA humana, acessibilidade e verificação de folha definitiva e revisão pedagógica, reaproveitando as fronteiras editoriais já existentes. Nenhuma dessas condições é comprovada aqui.
