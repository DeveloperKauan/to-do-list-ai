# Assistente geral e especialidades locais

Contrato para ligar os recursos já existentes. Não é chat público, IA generativa, autenticação, adesão a um serviço ou nova API HTTP. Não chama rede. Os testes usam só dados artificiais; nada é gravado.

## Um ponto de entrada

`criarAssistente(portas).atender({acao}, contextoDoServidor)` recebe uma ação declarada. Com `acao:null` ou sem ação reconhecida, o assistente geral oferece as opções apropriadas à tela, sem adivinhar intenção de uma pergunta. A mesma ação, iniciada do assistente geral ou na tela que a comporta, tem a mesma regra. A operação é síncrona. O terceiro argumento opcional é `{sinal}`, com `AbortSignal` criado no servidor. Uma ação cancelada antes da delegação não lê recursos; cancelamento cooperativo durante o callback descarta sua resposta e não transmite a causa. Não promete interromper CPU, I/O, requisição HTTP ou desfazer uma operação; as três portas locais são de leitura. Não passar os callbacks ou o contexto do navegador, de um prompt ou de uma ferramenta de terceiros.

| Especialidade | Ações e lugar | O que pode devolver quando há suporte |
|---|---|---|
| **Tutor** | Pedir pista ou ver resolução na aula/questão. | Pista editorial ou resolução da ocorrência e versão ativas, separadas. A resolução só após tentativa confirmada que pertença ao item e ao titular. Sem apoio revisado, abstém. Não pede o gabarito. |
| **Linguagens e redação** | Revisar na tela de texto. | A porta `revisarVersaoLocal` resolve a referência da versão autorizada e usa a [oficina](rubrica.md), devolvendo o objetivo pedagógico e intervalo do trecho. A saída não traz texto bruto, nota, porcentagem de aprovação ou alegação de revisão pela banca. A porta associa explicitamente a resposta à versão do texto. |
| **Organização e editais** | Conferir regra no calendário; escolher o que estudar na aula/estudo. | Fato curado do documento vigente, com prova, edição, fase, aplicação, evento, URL, documento, página/item e datas. O inventário interno precisa acompanhar retificações; URL oficial não prova vigência nem conteúdo. Só usa o ato com `documentoId` e `versao` iguais ao recorte vigente do índice curado `editalVigente` na data. `validaAte` é o limite exclusivo do ato, não a data da inscrição; nulo significa ausência de limite conferida pelo editor. A ausência de índice, ato substituído ou prazo de vigência vencido impede afirmar a regra. Se a curadoria não pode confirmar, não anuncia prazo. Para estudo, `proximoPassoLocal` usa a [sequência](sessao.md) e o tempo declarado, sem prometer montar a agenda ou ler calendários pessoais. |
| **Analista de desempenho** | Entender desempenho no estudo. | A porta `diagnosticarLote` usa o [modelo do lote vigente](integracao.md), recorte exato de prova, edição, matriz, versão e competência, e apenas eventos autorizados do próprio histórico. Devolve denominador de tentativas independentes, acertos e próximo passo. Menos de três, ou sem taxa, é baixa evidência. Não reproduz nota, probabilidade de passar, domínio ou garantia de retenção. |

Os modos de apoio e análise só funcionam quando o servidor confirma que **não há avaliação em andamento**; estado desconhecido bloqueia. Só a consulta documental de edital, que não cita solução, não depende desse estado. Os outros modos não recebem chaves, identidade, pagamentos, enunciados, redações, histórico individual ou parâmetros de nota como entrada HTTP. Não se pode delegar de uma área para outra sem pedir a ação correspondente e validar o contexto.

Um [leitor documental opcional](retrato-edital.md) pode responder com data histórica ou previsão datada, mas nunca certifica vigência, não substitui ato negado ou revogado e não fornece prazos à capa.

## Fronteiras para integrar

- O adaptador determina tela, versão ativa, titularidade, fonte, cortes, escopo e permissões. Nunca aceitar `avaliacaoEmAndamento:false`, `autorizada:true`, `vigente` ou `confirmada:true` do usuário. A prévia pública não muda.
- As portas recebem referências opacas e só resolvem dados na sessão autorizada. O diagnóstico deve filtrar o recorte antes de chamar o motor, sem incluir outras provas, classificações ou conteúdos revogados. O ambiente de simulado continua com a [política de fechamento e correção](retomada.md).
- Distinguir `precisa_contexto`, `sem_evidencia`, `baixa_evidencia` e `indisponivel`, além de `cancelado`, do retorno `orientacao_local`. Erro interno não vira resposta fabricada nem aparece em formato bruto. Quando a tela tiver um erro, manter a tarefa original do aluno acessível.
- Ainda faltam: aprovadores de pistas e editais, armazenamento adequado para uma versão de escrita se houver piloto, integração autenticada e validação com alunos. Não ativar funções de conversa, pesquisa externa, notas, agenda ou perfil compartilhado por inferência deste contrato.

```sh
node --test tests/assistente*.test.mjs
node --test tests/*.test.mjs
```
