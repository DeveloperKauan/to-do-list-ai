# Homologação local de sessão do Prepara

Sem interface, conta pública, deploy, coleta, pagamentos ou banco persistente. **Somente dados de teste.** O leitor do site público continua chamando as mesmas telas e não importa esta pasta. A API genérica de treino está separada; esta fábrica usa SQLite `:memory:`, histórico em memória e servidor exclusivo `127.0.0.1` com porta efêmera.

```sh
node --test tests/homologacao.test.mjs
node --test tests/*.test.mjs
```

Os testes levantam a API e fazem requisições HTTP em loopback. Só eles importam itens fictícios; não há fixture empacotada no produto. `iniciarHomologacao({registros,fonte,versaoLote})` exige o mesmo contrato de fonte privada do motor. Para um harness local aprovado, use `app.url` e emita no próprio processo `app.emitirCredencialLocal()` antes do primeiro POST. Não imprimir o token, não colocá-lo na URL nem abrir túnel. `app.fechar()` invalida todas as credenciais e descarta o estado. Não há emissão HTTP de token e não se usa nome, e-mail ou credencial real.

## Fluxo

Os POSTs usam JSON (até 2 KiB) e `Authorization: Bearer …`. Os campos são exatos e as respostas não são armazenadas em cache. O [contrato de treino](README.md) continua válido.

| Rota abaixo de `/v1/local/` | Entrada | Resposta |
|---|---|---|
| `rodadas` | `{operacaoId,prova,quantidade,segundos}` | Inicia 1–10 questões revisadas ou devolve indisponibilidade. Reenviar *a mesma* operação retorna a mesma rodada. Até 12 rodadas por titular local. |
| `rodadas/retomar` | `{rodadaId}` | Mesmas ocorrências, versão, prazo, revisão, respostas marcadas e recibos do titular. Nenhuma dica ou correção em aberto. |
| `rodadas/responder` | `{rodadaId,operacaoId,id,versao,ocorrencia,resposta,chute}` | Situação e recibo, quando gravada; não pontua. Mesma operação com mesmo corpo recupera recibo; conflito não sobrescreve. |
| `rodadas/encerrar` | `{rodadaId}` | Confirma fim sem alterar o tempo do fim anterior. |
| `rodadas/devolutiva` | `{rodadaId}` | Só após fim. Não respondida não vira erro. Eventos ficam em memória e são deduplicados. |
| `estudo/proximo` | `{prova,trilha:{disciplina,assunto,habilidade},segundosRestantes}` | Sondagem, explicação revisada, transferência, revisão posterior, pausa ou abstenção. A escolha vem só do lote e histórico confirmado, não de dados que o navegador afirma ter estudado. |
| `estudo/explicacao-lida` | `{tentativaId}` | Confirma leitura sob o relógio do servidor. Repetição devolve o instante original. Leitura não é acerto. |
| `estudo/aula` | `{semana,escopo}` | Apenas leitura revisada e licenciada, sem itens reservados. [Contrato editorial](../motor/conteudo.md). |

O primeiro envio do item é sincronizado na instância, com escrita e recibo antes da resposta HTTP. Outra aba do mesmo titular consegue retomar enquanto o processo continua. O relógio é do servidor: prazo fixo e chegada exatamente no último limite é tardia. O pedido de devolutiva também fecha e registra a rodada vencida antes de mostrar resultado. Uma sessão não lê as respostas da outra. Enquanto a avaliação está aberta, o corretor avulso do mesmo titular não atende os IDs presentes, mesmo em outra versão. O histórico exclui IDs já exibidos como inéditos. Sem continuidade entre reinícios, implantação distribuída ou pretensão de antifraude.

## Antes de um piloto com pessoas

Não autoriza usar o app externo ou gravar dados de aluno. Ainda precisam decisão de privacidade/retenção, encerramento/revogação confiável entre instâncias, persistência transacional, acesso autenticado, acervo e explicações revisadas, clientes reais com acessibilidade e testes de falha. A indicação de 45 s para ler explicação é só do contrato de homologação, não uma medida de leitura. O fluxo de 72 h foi testado com relógio controlado, não com aprendizagem observada em estudantes. Enquanto os cadernos reais não tiverem chave e classificação revisadas, o motor devolve indisponibilidade em vez de pontuar.
