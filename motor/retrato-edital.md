# Consulta documental de edital no assistente

O adaptador lê um JSON local pequeno já escolhido e cujo SHA-256 confere. Não lê PDF, não busca novas fontes, não abre o Índice de Vigência e não coloca prazos na capa. O commit e o hash registram a versão do retrato, não uma assinatura da autoridade pública.

## Aceite com o recorte real

| Pedido explícito | Retrato Enem 2026, verificado em 16/12/2026 | O que não afirmar |
|---|---|---|
| Inscrição regular | **Encerrada** em 12/06/2026. O antigo 05/06 não saiu como prazo efetivo. [Retificação](https://mecnormas.mec.gov.br/pesquisa/detalhar/12113) e [cronograma oficial](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/orientacoes/cronograma). | Não reabriu porque mudou o pagamento. |
| Pagamento | Prazo histórico encerrado em **22/06/2026**. [Comunicado do Inep](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/participantes-tem-mais-tempo-para-pagar-a-taxa-de-inscricao-ate-22-6). | Não confundir 22/06 com inscrição ou pagamento disponível. |
| Resultado individual | **18/01/2027 previsto no retrato**, não confirmado em tempo real. Ao chegar a data em São Paulo, vira previsão sem confirmação. [Cronograma](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/orientacoes/cronograma). | Não inferir publicação efetiva ou Sisu. |
| Outra edição ou modalidade | Sem dados para edição 2027 ou modalidade PPL nos eventos entregues. | Não extrapolar pela data de divulgação em 2027 nem pela cor ou pelo nome. |
| Ato declarado revogado | **Verificado só com cenário sintético**: se o contexto normativo apresenta ato revogado ou não comprovado, não usar o retrato para o reabilitar. | Os registros de evolução substituem datas pontuais, não comprovam revogação total de um documento. |

A base de busca não contém ID/versão de um índice de atos vigentes, momento de revogação, validade de cada ato ou confirmação de publicação do resultado depois da previsão. Para responder normativamente, continuar exigindo `regra` e `editalVigente` do [contrato](assistente.md). Nessa rota não existe fallback para a fotografia antiga; o leitor documental funciona apenas quando o chamador não forneceu contexto normativo.

## Executar offline

O teste real usa o [JSON oficial referenciado pela branch de base](https://github.com/DeveloperKauan/to-do-list-ai/blob/8dd5419852b0ad3eb0045e03bfe2b74d2a07646f/bases/conhecimento/enem/2026/edital.json). A curadoria do retrato pertence ao projeto; as fontes citadas são oficiais. No checkout que já contém o commit 8dd5419:

```sh
git show 8dd5419852b0ad3eb0045e03bfe2b74d2a07646f:bases/conhecimento/enem/2026/edital.json > /tmp/enem-2026-retrato.json
PREPARA_RETRATO_ENEM_2026=/tmp/enem-2026-retrato.json node --test tests/assistente-retrato.test.mjs
```

Sem o arquivo real, só esse cenário é pulado. Os testes sintéticos de vigência, retificação e proveniência continuam. Nenhum PDF ou JSON foi copiado para a main.

`criarAssistente({leitorDeRetrato:criarLeitorDeRetrato({bytes,sha256,commit})})` recebe o retrato selado no back-end. A seleção usa `{prova,edicao,fase,aplicacao,evento}`: `inscricoes/regular/fim`, `inscricoes/regular/pagamento` ou `resultado/regular/divulgacao`. As datas são datas civis em São Paulo. Os DTOs trazem fontes oficialmente consultadas, recorte, data do retrato e estado do prazo, sem corpo do edital. Têm sempre `agendaAoVivo:false` e `mostrarNaCapa:false`. Não ativar chamada externa, lançamento na interface ou agenda com base no ensaio.
