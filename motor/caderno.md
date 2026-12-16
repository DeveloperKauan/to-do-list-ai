# Caderno local de erros e revisão

Módulo independente, sem rede nem gravação automática. Não muda a prévia Netlify. Na raiz, com Node 24: `node --test tests/caderno.test.mjs`. Os testes usam somente exemplos fictícios.

## Uso

```js
import {criarCaderno, registrarTentativa, proximoEstudo,
  exportarCaderno, importarCaderno} from './motor/caderno.mjs';

const em = '2026-02-01T12:00:00Z';
let c = criarCaderno();
c = registrarTentativa(c, {
  tentativaId:'t1', id:'f1', versao:'v1', ocorrencia:'rosa-5',
  em, correcao:'oficial', acertou:false, dica:false, chute:false,
  dificuldade:'interpretacao', ambiente:'diagnostico',
});
const arquivoLocal = exportarCaderno(c);
const restaurado = importarCaderno(arquivoLocal);
console.log(proximoEstudo(restaurado, em).orientacao);
// Escreva com suas palavras o que a questão pede antes de usar os dados.
```

Cada operação de escrita devolve outro caderno. O anterior permanece intacto. Atribua o novo somente após sucesso. No servidor, obtenha `correcao` de `avaliar(...).estado` e `acertou` do mesmo resultado, nunca do navegador. Não importe respostas locais como evidência oficial.

## Contrato

- Chave da revisão: par **id canônico + versao** do catálogo. Outra cor do mesmo item não abre outra ficha. `ocorrencia` indica a variante do último erro. Para `tentativaId`, use um código aleatório local por tentativa, nunca um identificador do aluno. Códigos de 1–128 caracteres ASCII: letras, números e, após o primeiro, ponto, dois-pontos, hífen ou sublinhado. Datas UTC ISO com segundos e, opcionalmente, três casas de milissegundo. Eventos em ordem por revisão. O mesmo evento de tentativa reprocessado não duplica; conflito de conteúdo recusa a operação.
- `em`, `dica` e `chute` (booleanos explícitos para os dois últimos) são obrigatórios. `ambiente`: treino, diagnostico, simulado, avaliacao ou null. `correcao`: oficial exige acerto booleano; pendente, anulada e revisão necessária exigem null e não alteram a fila. Somente erros confirmados aceitam `dificuldade`, o motivo **autorrelatado**, não a dificuldade editorial. Use a lista exportada `dificuldades`; null significa não informado.
- `relatarDificuldade(c,{id,versao,em,tentativaId,dificuldade})` edita o motivo do último erro sem reescrever o histórico. `arquivar(c,{id,versao,em})` retira da fila. `reagendar(c,{id,versao,em,para})` reabre para a data indicada. Um novo erro reabre imediatamente. `listarRevisoes(c,{arquivadas,dificuldade})` aceita filtros opcionais; por padrão lista somente as ativas, mais antigas primeiro pelo prazo.
- `proximoEstudo(c,agora,ocorrencias)` retorna null quando não há revisão elegível, `agendada` com o prazo ou `agora` com orientação. Para sugerir uma questão diferente, forneça a lista **completa de ocorrências públicas validadas** (itens de todas as páginas, achatados por `itens.flatMap(i => i.ocorrencias)`). Só a mesma trilha principal revisada e um ID nunca visto neste caderno, em objetiva oficial, permitem sugestão. Sem correspondência, `outra:null`. Sem catálogo, só há orientação local, sem conferir mudanças de versão/anulação. Com catálogo, origem inativa ou não oficial sai da sugestão mas não do histórico.
- Erro: revisão imediata. Acerto na mesma questão já devida: nova tentativa sem ajuda após 24 h se houve dica/chute, ou teste em outra após 72 h se não houve. São lembretes experimentais, não intervalos validados nem evidência de domínio. Acerto antecipado não adia o prazo. Só a pessoa arquiva.

## Dados locais

`exportarCaderno(c)` devolve JSON no formato `prepara:caderno:1` com eventos tipados. `importarCaderno(texto)` valida e reconstrói a fila do zero (até 10.000 eventos e 10 milhões de caracteres); não mescla arquivos, não executa conteúdo e não autentica resultados. Não salva nome, contato, texto livre, alternativa, explicação, gabarito ou identificação de conta. Habilidade e classificação vêm do catálogo na leitura. Datas e desempenho são privados: manter o arquivo local, sem publicação, sincronização ou telemetria. Sem integração de interface, login ou persistência de produção neste lote.
