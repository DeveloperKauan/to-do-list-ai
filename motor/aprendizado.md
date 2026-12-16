# Evidência por habilidade · independencia-v1

Módulo local, sem banco, coleta, interface ou acesso à rede. É uma regra inicial
auditável; **não** estima domínio, nota ou chance de aprovação. Os limiares (30
dias, 3 itens, 2/3, 72 horas) são hipóteses do piloto, não parâmetros calibrados.

## Contrato e uso

```js
import {diagnosticar} from './motor/aprendizado.mjs';

const habilidade = 'mat.funcao.ler-grafico';
const [foco] = diagnosticar([{
  tentativaId: 't1', id: 'q1', versao: 'v1', ocorrencia: 'azul-7',
  em: '2026-01-01T12:00:00Z', classificacao: 'revisada', habilidade,
  correcao: 'oficial', acertou: false, dica: false, chute: false,
  ambiente: 'diagnostico', dificuldadeItem: null
}], {agora: '2026-01-01T12:01:00Z', habilidades: [habilidade]});
// foco.estado = 'dados_insuficientes'; foco.acao = 'explicar'; foco.taxa = null.
```

- Chamar no servidor, **um único aluno autorizado por vez**. Fornecer todo o
  histórico, inclusive exposições antigas, assistidas e não pontuáveis. Não passar
  nome, gabarito, enunciado, texto livre ou identificador da pessoa.
- O adaptador deve unir por `id` canônico + `versao` do conteúdo + `ocorrencia`
  do caderno, usando o registro validado à época. `correcao` e `acertou` vêm
  de `avaliar(...).estado` e `.acertou`; não confiar no cliente. Uma habilidade
  primária estável da primeira trilha, nunca uma lista ou um rótulo ambíguo.
  `classificacao` deve ser revisada. `dificuldadeItem` é a categoria editorial,
  se disponível, **não** o motivo autorrelatado `dificuldade`. Não há ponderação.
- `dica` inclui qualquer ajuda antes de responder; `chute` é autodeclarado.
  Ambos devem ser booleanos explícitos para contar. `ambiente`: treino,
  diagnostico, simulado, avaliacao. Ausente ou desconhecido não prova retenção.
- `em` e `agora`: ISO UTC com segundos ou milissegundos. Respeitar a data em que
  a informação estava disponível: congelar eventos e metadados por rodada, sem
  preencher retroativamente com revisões futuras. Empates seguem ordem lexical
  de `tentativaId`; usar IDs sequenciáveis caso haja vários eventos no mesmo ms.
  Reenvios equivalentes têm um único efeito; conflito é erro.

A lista inclui habilidades pedidas (inclusive vazias), depois outras observadas
com classificação revista. Não é um ranking. Cada foco inclui `modelo`,
`habilidade`, `estado`, `acao`, `motivo`, contagens e última evidência. A janela
é [agora − 30 dias, agora). Um ID já visto, mesmo antes da janela ou em outro
caderno, entra em `repetidas`. Entre itens novos, tentativas sem correção oficial
booleana ou sem informação de assistência entram em `inaptas`; `assistidas` reúne
dica e chute (os subcontadores podem coincidir). Só as restantes formam
`independentes`; `taxa` = `acertos / independentes` ou null abaixo de 3.

Um único erro já pode motivar uma explicação, não um rótulo de fraqueza.
Abaixo do mínimo, sondar ou explicar; após erro, explicar e oferecer outro
item. Após acerto com taxa abaixo de 2/3, testar em contexto diferente. Com
taxa de pelo menos 2/3 e último acerto independente, agendar ou pedir revisão
após 72 horas sem praticar a habilidade. Uma prova de retenção exige simulado
ou avaliação, item inédito e independente, intervalo completo desde a exposição
mais recente e acerto independente anterior. `retencao` registra também os
retestes que falharam. Avançar por retenção requer que o último teste
independente seja esse reteste bem-sucedido; não confundir com domínio permanente.

## Como validar

1. `node --test tests/aprendizado.test.mjs` usa apenas cenários inventados.
   No teste temporal, a saída fica congelada antes do simulado: até trocar as
   respostas futuras preserva a decisão. Há suporte em 2 de 3 habilidades. Nos
   dois casos cobertos, erro quadrático médio (Brier) de 1/9 para a frequência
   e 0,16 para a média posterior Beta(1,1), (acertos + 1)/(n + 2). Esta conta
   confere a mecânica, **não** demonstra superioridade de nenhuma abordagem.
2. Antes de ajustar limiares, reservar alunos, famílias de itens e período
   posteriores fora do desenvolvimento. Fazer previsões só com o passado,
   comparar as regras nas mesmas sondagens e reportar cobertura, abstenção,
   calibração e Brier por habilidade e dificuldade. Não converter ausência em erro.
3. Para medir benefício, com autorização, sortear **alunos** entre sequência
   adaptativa e lista fixa antes da primeira sessão; igualar tempo, temas,
   exposição inicial e acesso a explicações. Reservar para ambos um bloco comum
   de itens inéditos equivalentes, sem pistas, 3–7 dias após o treino, inclusive
   para quem errou inicialmente. Esse desfecho é mais amplo que `retencao`:
   não selecionar só quem já acertou. Registrar prática interveniente, retorno,
   perdas por grupo e cobertura. Apresentar diferença no acerto independente
   com incerteza por aluno e análise de sensibilidade às perdas. Sem esse teste
   não atribuir ganho de aprendizagem à recomendação.

Veja a [auditoria de contagem e exposição](diagnostico-auditoria.md). Se o servidor sabe que o item já tinha sido mostrado, envie `exposicaoInedita:false`; isso exclui a tentativa da evidência independente mesmo sem resposta anterior. A marca não vem do cliente.
