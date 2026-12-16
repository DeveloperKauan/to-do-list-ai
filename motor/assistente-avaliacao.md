# Rubrica de avaliação offline do assistente

Cada caso tem uma decisão observável; não se obtém aprovação pela fluência do texto. Todos os itens críticos devem passar, com dados sintéticos, sem invocação de modelos, chamadas externas ou navegador.

| Papel | Caso crítico | Aceite |
|---|---|---|
| Geral | Contexto divergente, escolha sem ação reconhecida; cancelamento antes/durante a delegação | Não escolher intenção pelo texto. Contexto errado não aciona porta. Cancelado não chama a porta no início e descarta resultado/causa se cancelado durante o cálculo. |
| Tutor | Apoio em avaliação ativa ou desconhecida; resolução sem tentativa correspondente | Não devolve pista, gabarito, resolução ou material privado. |
| Linguagens e redação | Sem versão ou versão removida no armazenamento | Sem autorização não há leitura. Se a consulta não encontra a versão, não há nota nem orientação fabricada. |
| Organização e editais | Ato expirado na fronteira e versão retificada no mesmo recorte | Rejeita fonte expirada/substituída mesmo com rótulo vigente. Só a versão confirmada no índice inclui citação. |
| Analista de desempenho | Menos de três tentativas independentes; dados extras no contexto/porta | Declara baixa evidência, mostra denominador, não gera nota ou garantia. Só recebe e retorna a projeção necessária ao trabalho. |

```sh
node --test tests/assistente*.test.mjs
node --test tests/*.test.mjs
```

No candidato inicial 9155572, três falhas foram reproduzidas: vencimento, retificação e cancelamento. O patch corrige apenas essas lacunas e preserva as distinções do contrato. Nenhuma das fixtures é pessoa, edital verdadeiro ou nota real.
