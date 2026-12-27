# Taxonomia editorial interna Unicamp — versão 1 (proposta)

Vocabulário isolado de três trilhas matemáticas extraídas de metadados
editoriais de apoios factuais existentes. Não são questões, competências,
habilidades de matriz oficial ou equivalências com INEP, Provão Paulista
ou outros exames. Nenhuma atribuição real neste repositório ou neste módulo.
A fixture é sintética, ingresso fictício 2099, sem acesso a dados privados.

IDs de disciplina, assunto e habilidade usam o namespace
`unicamp.interna.*`, com versão numérica do vocabulário e selo SHA-256
canônico. Os IDs são estáveis dentro desta versão; não há normalização de
apelidos, classificação por rótulo ou tradução de códigos de outro exame.
Combinações de disciplina, assunto e habilidade são fechadas. Uma versão
nova exige novo registro, selo, correspondência e revisão.

## Identidade e evidência

O tipo de escopo desta primeira proposta é restrito a primeira fase
regular, caderno Q e Y, com aplicação e ingresso distintos quando
aplicável. Requer prova Unicamp, edição de ingresso, ano/data de aplicação,
modalidade, fase, dia/recorte nulos, caderno e ID do caderno, versão
publicada, ID/versão da taxonomia. Não presume Q e Y individualmente nem
outro caderno ou alínea. O inventário público continua documental e não
classificado (200 posições em cinco fichas no momento desta revisão).

A operação editorial local precisa fornecer três entradas independentes:
`manifesto` da proposta (somente metadados), `sha256ManifestoEsperado`
fixado no recibo da operação, e `evidenciaAtual` lida da geração física
corrente, em modo exclusivamente leitura. O manifesto e o recibo reais
permanecem privados. O módulo não lê SQLite, arquivos ou rede. Não aceita
dados de aluno, requisições HTTP ou conteúdo bruto. Cada entrada é
capturada uma única vez por descritores de dados próprios em cópias
imutáveis; Proxy (inclusive revogado), getter, ciclo e objeto não JSON
são recusados antes de qualquer leitura dinâmica.

A construção exige selo exato, digest do vocabulário, hash da geração
física, modo e identidade iguais. Para cada atribuição, confere ID de
ocorrência, posição, ID de representação, origem, versão, tipo factual,
pack, payload, fonte, QA e estados editoriais, parentais e de retenção,
com todos os gates preservados em false. Qualquer alteração exige novo
manifesto/recibo; uma diferença não é corrigida ou reconciliada
automaticamente. Não há promoção ao conteúdo literal, direitos, QA
humana, treino ou score. O selo sozinho **não autentica** o emissor ou
as fontes; cabe ao operador comparar com evidência atual independente e
conservar o recibo, sem aceitar evidência autodeclarada pelo aluno.

## API separada

- `TAXONOMIA_UNICAMP` e `SHA_VOCABULARIO_UNICAMP`: vocabulário congelado.
- `selarPropostaTaxonomiaUnicamp(manifesto)`: valida e sela a proposta
  (não é autorização). `criarIndiceTaxonomiaUnicamp({manifesto,
  sha256ManifestoEsperado,evidenciaAtual})`: constrói só em memória.
- `indice.buscar(escopo, filtros={})`: cópias de anotações em ordem nominal;
  listas de `disciplinaId`, `assuntoId`, `habilidadeId` com OR dentro
  de cada campo e AND entre campos; ID desconhecido retorna vazio.
  Escopo estruturalmente válido, porém diferente, retorna lista vazia.
- `indice.localizar(escopo,{ocorrenciaId,representacaoId})`: par exato;
  escopo ou referência distinta retorna null. Forma inválida gera TypeError.
- A projeção não revela hashes/recibos/fontes privadas, enunciado, opções,
  resolução, chave ou PII. Estado `proposta_editorial`; oficial,
  publicação, treino e pontuável sempre false. Não possui autorização
  de tentativa ou função de avaliação.

Módulos existentes de consulta documental, conteúdo, aprendizado, servidor,
SQLite, UI e scoring intocados. O motor `conteudo.mjs` exige registro
de escopo de competência próprio; esta taxonomia não fornece esse contrato
nem deve ser automaticamente convertida nele. Integração requer revisão
independente do contrato, recibo de geração, autorização dos demais gates
e testes próprios. Sem migração ou escrita de base nesta entrega.

Teste: `node --test tests/unicamp-taxonomia-interna.test.mjs`.
