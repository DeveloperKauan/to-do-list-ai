# Estado do primeiro backtest

**0 de 20 cortes com nota oficial avaliada.** A rodada verificou os PDFs públicos existentes nas cinco edições, com anulações e hashes. Não fabricou rótulos, baseline ou parâmetros e não trouxe qualquer registro de aluno.

## Conferência executada

Escopo: caderno **7 azul**, 2º dia, aplicação nacional impressa regular. A [tabela de proveniência](proveniencia-d2-c7.json) registra link direto, SHA-256, aviso baseado no metadado PDF, datas do exame/gabarito e confirmação de que as 90 posições são únicas. Não guarda alternativas, enunciados nem chave.

| Enem | CN válidas | MT válidas | Anuladas | ModDate no PDF atual da prova |
|---|---:|---:|---|---|
| 2021 | 45 | 44 | 138 | 15/11/2021 |
| 2022 | 45 | 44 | 157 | 30/08/2022 |
| 2023 | 45 | 44 | 164 | 08/07/2026 |
| 2024 | 44 | 45 | 129 | 09/07/2026 |
| 2025 | 43 | 44 | 123, 132, 174 | 09/07/2026 |

```sh
# PDFs locais, fora do checkout; requer Node 24, pdfinfo e pdftotext.
node pesquisa/tri/proveniencia.mjs 2022 "$PROVA" "$GABARITO"
node --test tests/tri*.test.mjs
```

`ModDate` é **indício**, não prova de mudança de conteúdo, data de publicação ou vazamento. Um metadado anterior também não prova identidade dos bytes. Não encontramos instantâneo primário datado ou hash contemporâneo para confrontar esses PDFs atuais. Uma conferência futura deve comparar o arquivo contemporâneo; se os hashes divergirem, comparar ordenação, texto, figuras e máscara do gabarito, antes de usar perfis. Não usar só texto quando uma figura pode alterar a dificuldade. O código não desbloqueia notas por contagem de posições ou data de metadado.

Duas janelas: antes de abrir a chave publicada, a estimativa oficial por padrão fica indisponível; no fim do dia de divulgação, pode-se usar a versão então pública. A notícia com data só sustenta a segunda janela em granularidade **dia**. Para simular uma hora específica, é necessário registro da hora da divulgação e dos insumos vistos naquele momento. Note que o material previsto para o dia da prova não é a versão hoje exibida indistintamente.

## Corte piloto e bloqueios

A [contraprova retrospectiva](CONTROLE-2022.md) verificou também o código de prova, a exclusão técnica adicional no pacote pós-2022 e a escala. Ela não altera o corte prospectivo.

**2022, Matemática, caderno 7, fim de 23/11/2022**, é o candidato a primeiro corte: a [comunicação oficial](https://www.gov.br/pt-br/noticias/educacao-e-pesquisa/2022/11/gabarito-oficial-do-exame-foi-divulgado-pelo-inep-nesta-quarta-feira) confirma a data da publicação, os dois PDFs atuais não indicam edição posterior e há 44 itens válidos. Ainda não está elegível para medir erro:

| Papel | Fonte examinada | Decisão |
|---|---|---|
| Prova/chave contemporâneas | [Acervo 2022 do Inep](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2022) e notícia de 23/11 | Estrutura e hashes atuais verificados; equivalência histórica ainda não comprovada. A base de itens do ZIP de 2022 teve retificação em 2024; não usá-la para construir a chave de 2022. |
| Baseline por acertos | Edições anteriores ao bloco 2021–25; o [Inep documenta a publicação da nova versão de 2020](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/censo-escolar/divulgados-microdados-simplificados-dos-censos-escolares) em 18/02/2022 | Temporalmente candidata para 2022, não para 2021. O link oficial do pacote retornou HTTP 503 ao consultar cabeçalho. Não encontramos tabela oficial de notas por total de acertos, número de itens válidos, modalidade e área. |
| Perfis 3PL | [Parâmetros de itens 2020](https://download.inep.gov.br/enem/parametros_2020.xlsx), publicação indicada em 19/02/2022 pela [decisão administrativa](https://www.gov.br/casacivil/pt-br/assuntos/colegiados/comissao-mista-de-reavaliacao-de-informacoes-cmri/decisoes-de-recurso-de-4a-instancia/sistema-deliberacoes/2022/decisao-111-2022-nup-23546-023397-2022-60.pdf#page=2) | A página oficial apresenta o link; a planilha retornou 503. Mesmo acessível, seus parâmetros de 2020 não são os de 2022: falta regra cega de projeção, separada por área. |
| Nota oficial e padrão | [Microdados do Enem](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/enem) | Sem recorte mínimo local autorizado. Não baixar ZIP integral com questionário e variáveis além da análise. O cabeçalho do pacote 2025 também retornou 503; apresentações oficiais acessadas por índice não forneceram o cruzamento necessário. Média/máxima geral não permite medir erro nas mesmas respostas. |
| Canal protegido | [SEDAP do Inep](https://www.gov.br/inep/pt-br/areas-de-atuacao/gestao-do-conhecimento-e-estudos-educacionais/cgdi/servico-de-acesso-a-dados-protegidos-sedap/base-de-dados) / [SEDAP+](https://www.gov.br/inep/pt-br/areas-de-atuacao/gestao-do-conhecimento-e-estudos-educacionais/cgdi/plataforma-sedap/plataforma-sedap-2/) | O primeiro lista Enem 2009–2025 mediante autorização em sala protegida; o segundo trabalha com agregados com ruído. Não houve pedido de acesso. Usar só resultados agregados aprovados; não assumir que o SEDAP+ admite padrões de resposta ou erro pareado exato. |

## Executar quando os insumos estiverem disponíveis

1. **Separar equipes e artefatos.** Quem monta modelo e baseline não acessa os alvos. Registrar o identificador do corte, hora/fuso, escala, modalidade, língua (LC), versões, datas e fontes primárias, hashes dos arquivos, regra cega e limites de população. Um avaliador independente confere e guarda o recorte. Para afirmar desempenho nas cinco edições, publicar o selo dos 20 planos antes de abrir qualquer alvo. Um piloto isolado é exploratório; usar uma edição nova para validação se o resultado do piloto influenciar o modelo.
2. **Construir a curva histórica.** Em ambiente autorizado, reconciliar versão contemporânea da chave com as notas de edições anteriores; usar apenas aplicação regular impressa, escopo compatível, área e itens válidos. Agrupar edições separadamente em `validas,acertos,n,somaDecimos`, exportando apenas grupos autorizados com n≥30, sem cruzamento de características pessoais. `somaDecimos` é a soma de notas oficiais em décimos inteiros. Um documento por lote explicita `edicao,area,publicadoEm,fonteSha256,fonte,celulas`. `publicadoEm` é a disponibilidade do último **insumo original e equivalente**, não a data em que a tabela foi materializada. O extrator deve seguir a regra congelada; não aproximar por distribuição normal, não usar redação ou total agregado.
3. **Preparar e congelar.** `node pesquisa/tri/rodar.mjs curva "$AGREGADOS" 2022 MT` verifica e agrega por média ponderada, com hashes dos agregados e das fontes. Insira o campo `historico` resultante do arquivo de saída no plano. Não use parâmetros 2020 para um teste 2021 nem qualquer rótulo de 2021–2025 para calibrar a curva. Guarde a tabela de proveniência e as evidências externamente. Para o EAP, incluir apenas perfis derivados pela regra cega documentada; se faltarem, avaliar **só** a cobertura e o erro do baseline, não forçar a comparação.
4. **Avaliar sem exportar alunos.** Mapear o código de prova para caderno usando dicionário oficial verificado pelo custodiante. Selecionar presença e escala de nota da área. As únicas entradas necessárias durante a avaliação são caderno, língua quando aplicável, respostas da área e nota; nenhuma coluna de identificação, endereço, escola, demografia ou redação. Se o acesso é por sala protegida, execute o avaliador dentro dela e obtenha liberação apenas do relatório agregado; não exporte padrões raros, mesmo sem identificador nominal. Reconcile o tamanho do recorte e a exclusão de ausentes, anulações e valores nulos. O alvo deve usar nota oficial final; uma anulação divulgada depois do corte continua proibida na entrada e pode explicar erro no alvo.
5. **Comparar.** Executar `congelar`, `avaliar`, `painel` e `comparar` conforme [README](README.md). Para iniciativas concorrentes, usar entrada idêntica e disponibilizada na mesma janela, sem compartilhar registros de participantes, com plano pareado e intervalos e regra de abstenção preestabelecidos. Um MAE menor que a curva em um caderno/área/ano não permite declarar superioridade geral.

Se a falta de versão contemporânea continuar, pode-se rodar avaliação retrospectiva separada para depuração, marcada como tal. Não misturá-la com o backtest requerido.
