# Nota do Enem: laboratório local, não uma nota oficial

**Estado:** verificação de um caderno real e testes de implementação. **0/20 cortes avaliados com notas oficiais.** Não há estimativa liberada para alunos. A interface, o Netlify e a base de questões não mudam. Não há microdados, parâmetros inventados, chaves nem resultados individuais nesta pasta.

Veja o [estado do primeiro backtest](EVIDENCIAS.md) e a [conferência de fontes](proveniencia-d2-c7.json), incluindo como gerar a curva a partir de agregados autorizados.
A [contraprova retrospectiva de MT 2022](CONTROLE-2022.md) separa a chave pública, o cálculo posterior e a nota final que ainda falta avaliar.

## Reproduzir o que já foi verificado

Node 24, sem dependências adicionais. Na raiz do repositório:

```sh
node --test tests/tri.test.mjs
node pesquisa/tri/rodar.mjs janelas
```

Para conferir o [caderno 7 azul](https://download.inep.gov.br/enem/provas_e_gabaritos/2023_PV_impresso_D2_CD7.pdf) e seu [gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2023_GB_impresso_D2_CD7.pdf), guarde os PDFs fora do repositório. Informe os caminhos em PROVA e GABARITO. Requer Python 3 e pdftotext:

```sh
python3 bases/enem/2023-regular-d2-c7/verificar.py "$PROVA" "$GABARITO" --chave-privada |
  node pesquisa/tri/conferir-2023.mjs
```

O verificador existente compara os hashes com o [manifesto](../../bases/enem/2023-regular-d2-c7/manifesto.json). A chave passa pelo pipe; a saída não contém letras. Resultado: 45 válidas em Natureza e 44 em Matemática; a 164 não entra. Isso confere a estrutura atual, **não prova** que os bytes de hoje eram idênticos na data original nem valida uma nota.

## Protocolo contra vazamento

O [catálogo do Inep](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/enem) lista notas de 2021 a 2025. Congele as cinco edições por inteiro: nenhum rótulo, taxa coletiva de acerto ou parâmetro calibrado dessas edições serve para ajustar o modelo, nem no teste de 2025. Não escolher uma versão olhando o erro nesses anos. Se isso ocorrer, a comparação vira exploratória e precisa de nova edição intocada.

Escopo: aplicação impressa regular, calendário nacional, LC/CH (dia 1) e CN/MT (dia 2). Não misturar redação, reaplicação, PPL, digital, calendários locais ou cadernos especiais. Datas de corte ao fim de cada dia em Brasília:

| Edição | Prova 1 / 2 | Divulgação oficial 1 / 2 |
|---|---|---|
| 2021 | 21/11 e 28/11 | [01/12](https://download.inep.gov.br/assuntos/noticias/institucional/fortalecimento_institucional_inep_atividades_realizadas_dezembro_2021.pdf#page=14) |
| 2022 | 13/11 e 20/11 | [23/11](https://www.gov.br/pt-br/noticias/educacao-e-pesquisa/2022/11/gabarito-oficial-do-exame-foi-divulgado-pelo-inep-nesta-quarta-feira) |
| 2023 | 05/11 e 12/11 | [14/11](https://www.gov.br/secom/pt-br/acompanhe-a-secom/noticias/2023/11/divulgados-os-gabaritos-e-cadernos-de-questoes-do-enem/) |
| 2024 | 03/11 e 10/11 | [14/11](https://www.gov.br/secom/pt-br/acompanhe-a-secom/noticias/2024/11/enem-2024-gabaritos-e-cadernos-de-questoes-estao-disponiveis-no-portal-do-inep) |
| 2025 | 09/11 e 16/11 | [13/11](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias?b_start%3Aint=570) e [19/11](https://www.gov.br/secom/pt-br/acompanhe-a-secom/noticias/2025/11/enem-2025-divulgados-gabaritos-e-cadernos-de-questoes-do-2o-dia/) |

- **prova**: só respostas, sem chave oficial, perfis ou anulações futuras. Sem estimativa. Um eventual gabarito independente exigiria versão com data verificável e outro experimento.
- **gabarito**: usar a versão publicada naquela data e a máscara de anulações então conhecida. Se a versão original não puder ser comprovada, omitir chave e perfis. Uma retificação posterior não entra retroativamente. A base de itens 2022, por exemplo, foi ajustada em agosto de 2024.
- Antes de abrir alvos, documentar origem, data e hash de cada arquivo, regra de perfis, programa de recorte, revisão do código e população. Conferir se os perfis são reprodutíveis exclusivamente a partir do enunciado e de uma regra congelada, sem acesso ao comportamento coletivo. Nunca atribuir perfis com base em classificação feita depois de observar os alvos. SHA-256 identifica bytes, não comprova sozinho a data de publicação ou a independência da classificação.
- Data da edição não equivale à disponibilidade. O Inep registra a [primeira abertura dos parâmetros](https://download.inep.gov.br/assuntos/noticias/institucional/fortalecimento_institucional_inep_atividades_realizadas_fevereiro_2022.pdf#page=16) em fevereiro de 2022. Para os itens de 2020 adota-se [19/02/2022](https://www.gov.br/casacivil/pt-br/assuntos/colegiados/comissao-mista-de-reavaliacao-de-informacoes-cmri/decisoes-de-recurso-de-4a-instancia/sistema-deliberacoes/2022/decisao-111-2022-nup-23546-023397-2022-60.pdf#page=2). Esse recurso não pode participar de 2021. O [arquivo isolado](https://download.inep.gov.br/enem/parametros_2020.xlsx) deu HTTP 503 nesta rodada; nenhum parâmetro foi importado.

## Estimadores

`congelar(plano).prever({ano,area,caderno,idioma,respostas})` roda localmente. Não aceita nota, frequência ou outros campos.

1. **Curva por acertos:** média histórica do mesmo número de itens válidos e acertos, com pelo menos 30 observações. Sem célula, abstenção. Não converte 44 em 45.
2. **Candidato por padrão:** perfil histórico projetado por item, não parâmetros reais da edição-alvo. O [guia do Inep, seção 6](https://download.inep.gov.br/publicacoes/institucionais/avaliacoes_e_exames_da_educacao_basica/entenda_a_sua_nota_no_enem_guia_do_participante.pdf#page=26) descreve 3PL e EAP. Hipóteses desta implementação: P = c + (1−c)·logística(a·(θ−b)), prior normal padrão, θ de −8 a 8 em passos de 0,05, média posterior transformada em 500 + 100θ. Os perfis devem estar nessa parametrização. Quantis 5% e 95% representam incerteza no modelo, **não** garantia de cobertura da nota oficial. Sem perfis confiáveis, abstenção.

## Entradas privadas e execução

Trabalhar fora do checkout, sem enviar respostas a terceiros. Não usar inscrição, escola, posição geográfica ou dados pessoais. Não carregar ZIPs brutos aqui. Separar por ano e área. Os testes contêm vetores **artificiais** apenas para conferir a matemática.

Plano em JSON (campos exatos; datas ISO AAAA-MM-DD, hashes hexadecimais SHA-256):

- `ano, area, fase, historico, cadernos`. Histórico nulo ou `{area,ate,publicadoEm,fonteSha256,regraSha256,curva,origemPerfis,perfis}`. Ano máximo 2020, última disponibilidade dos insumos antes da prova. Curva: lista de `{validas,acertos,n,media}`. Perfis: lista de `{perfil,a,b,c}`. Origem: `projecao_cega` independente ou `inep_2020` para agregação histórica dessa fonte; nula se lista vazia.
- Cada caderno: `{caderno,idioma,provaSha256,gabarito,perfis}`. Número impresso 1–4 ou 5–8 (mapear por edição, não confundir com CO_PROVA). Em LC, separar en/es, selecionar as cinco posições da língua escolhida e as 40 comuns. Demais áreas: idioma nulo. Gabarito nulo ou `{publicadoEm,sha256,chave}`, 45 caracteres A–E, hífen em anuladas. Perfis nulos ou 45 nomes na mesma ordem, nulo em cada anulada.
- Alvos: apenas recorte anônimo autorizado de presentes elegíveis; documento de origem `{ano,area,publicadoEm,arquivoSha256,linhasSha256}` com hash da fonte oficial e do fluxo mínimo UTF-8, LF ao fim de cada linha. Cada linha NDJSON: `{ano,area,caderno,idioma,respostas,nota,n}`. Respostas: 45 letras A–E; ponto e asterisco são branco e marcação inválida (erros); `?` é dado desconhecido (abstenção). Nota oficial da área ou null (não é zero); n é multiplicidade inteira positiva. Uma ocorrência por prova de cada participante; deduplicar e reconciliar totais na origem. Não enviar o recorte nem indicar caminhos pessoais em logs.

```sh
# Congele antes dos resultados: PAINEL contém os 20 planos pós-gabarito.
node pesquisa/tri/rodar.mjs painel "$PAINEL"
# Registre o selo global e os 20 selos com data independente, fora do Git.
# Para cada plano, use o selo individual publicado no painel.
node pesquisa/tri/rodar.mjs avaliar "$PLANO" "$SELO" "$ORIGEM" < "$RECORTE"
# RELATORIOS contém as 20 saídas locais em uma lista JSON.
node pesquisa/tri/rodar.mjs comparar "$PAINEL" "$SELO_GLOBAL" "$RELATORIOS"
```

Para inspecionar uma janela isolada, use `rodar.mjs congelar "$PLANO"`. Os selos incluem o código do estimador e do avaliador e a configuração em sua ordem original. O executor não verifica assinaturas externas: os relatórios devem vir da execução local auditada, não de arquivos enviados por terceiros.

## Interpretação

A nota só entra na avaliação após prever. O relatório informa frequência sem nota, sem chave e incompleta; cobertura = estimadas / com nota, viés = previsão − nota, MAE, RMSE e P50/P90/P95 do erro absoluto (histograma de 0,1 ponto), cobertura e largura do intervalo. Há resultados por acertos e no mesmo conjunto de respostas para os dois métodos. Abaixo de 30 não se mostram métricas; um estrato pequeno bloqueia o detalhamento. A saída continua privada: supressão não é garantia de anonimização.

O painel não aceita uma média que esconda um ano ruim: exige os 20 cortes, todas as versões previstas com nota, mínimo de 30 e cobertura pareada integral. Só identifica menor MAE se o candidato vencer a curva em **todos**. Isso não prova superioridade de mercado. Para concorrentes, exigir simulador reproduzível e datado, mesmas entradas e janelas, comparação pareada e incerteza; não enviar respostas de estudantes. Sem essa evidência, não há ranking.

**Ainda falta:** obter agregados e regras de perfil auditáveis, comprovar as versões históricas dos gabaritos, preparar recortes autorizados, executar e auditar os 20 cortes e comparar terceiros em condições iguais. Se não houver insumos para 2021, o painel deve permanecer inconclusivo.
