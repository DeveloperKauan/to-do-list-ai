# Próximo passo da sessão

`proximoPasso` é uma decisão pura do servidor por aluno, prova e trilha. Não chama IA, não grava dados, não pontua nem calcula domínio. A UI permanece inalterada. Teste: `node --test tests/sessao.test.mjs`.

## Uso

```js
import {proximoPasso} from './motor/sessao.mjs';

const passo = proximoPasso({
  prova:'ENEM',
  trilha:{disciplina:'Matemática', assunto:'Função afim', habilidade:'Interpretar gráficos'},
  agora:'2026-01-01T00:00:00Z',
  segundosRestantes:1500,
  itens,         // todos os grupos públicos, com estimativas em segundos
  tentativas,    // corrigidas, validadas e ordenadas por aluno
  vistosAntes,   // IDs de outras exposições anteriores ao histórico
  explicacao     // opcional; só usada para o erro que aguarda leitura
});
```

- `itens`: unir as páginas de `criarCatalogo(...).buscar().itens` de um lote estável, incluindo o histórico relevante e todas as variantes, e adicionar `segundos` inteiro positivo a cada grupo. A ordem define a preferência entre opções que cabem. Sem duração não oferecer. O orçamento é **restante**, atualizado pelo chamador após cada ação; não há cronômetro interno.
- A trilha é o trio exato do catálogo. Seleção limitada a objetivas oficiais com classificação e resolução revisadas e uma única trilha. Itens que misturam habilidades não isolam a causa de um erro. O chamador pode escolher outra trilha para sondar sem atribuir essa causa. Se qualquer variante foi anulada, excluir o ID inteiro **antes** de filtrar no catálogo; o motor também rejeita tais grupos.
- `tentativas`: registros autorizados do caderno, sem duplicatas de `tentativaId`, em ordem cronológica. Campos: `tentativaId, id, ocorrencia, versao, em, acertou, correcao, dica, chute, ambiente`. Usar a correção do servidor, não a alegada pelo cliente. Datas UTC com `Z`, segundos e opcionalmente três casas decimais. Enriquecer cada erro com `explicacaoEm` somente se o servidor confirmou a leitura do apoio correspondente. Esse registro de leitura fica separado do caderno; não há persistência desta etapa aqui.
- `explicacao`: `{tentativaId, texto, revisada:true, segundos}`, texto breve revisado e vinculado à tentativa. Nunca inserir como HTML. Não encaminhar esse objeto junto com o enunciado. Não inventar material quando faltar revisão.
- `vistosAntes`: IDs canônicos vistos **antes** do histórico fornecido. A mesma questão não é nova em outro caderno. Para não perder exposições no intervalo, incluir também as questões abertas e puladas no histórico, como eventos sem nota (`acertou:null`, ID de evento único). A efetividade da exclusão depende de IDs canônicos e de histórico completo.

## Resultado

1. `questao` traz apenas identificação, etapa, ambiente e tempo. A sondagem inicial é um diagnóstico. Se houver erro, `explicar` devolve apenas o apoio específico. Após a leitura, a transferência usa outro ID em treino. Acerto com dica, chute ou ausência de registro de assistência não comprova independência.
2. Após acerto independente, `aguardar` informa quando testar de novo. O intervalo de 72 h é uma regra inicial configurável para mais (`intervaloHoras`), não uma estimativa individual. Nova exposição à mesma trilha adia a revisão. Se o acervo já se esgotou, não prometer retorno.
3. Na data, `questao` de revisão pede avaliação em item inédito. Só o acerto sem dica nem chute em avaliação ou simulado, após o intervalo, permite `concluir`. Um novo erro pede explicação novamente. Concluir descreve o par de tentativas, não um diagnóstico de domínio. A análise estatística utiliza seus próprios critérios de amostra e janela temporal.
4. `pausar` informa o mínimo de segundos necessário; `trocar_foco` sinaliza ausência de apoio revisado ou questão elegível. Não trocar silenciosamente de prova ou habilidade. O aluno pode escolher outra trilha. Reconsultar no mesmo estado não consome uma ação.

Veja a [auditoria de contagem e exposição](diagnostico-auditoria.md). Se o servidor sabe que o item já tinha sido mostrado, envie `exposicaoInedita:false`; isso exclui a tentativa da evidência independente mesmo sem resposta anterior. A marca não vem do cliente.
