# Exercício autoral não é questão oficial

O rascunho semanal não foi publicado, importado ou aprovado; não há exercício real neste lote. O módulo privado cria o contrato e os testes. Não adiciona rota, armazenamento, interface, recomendação automática ou nota oficial.

| Superfície | Permissão | Devolução |
|---|---|---|
| Gabarito de prova oficial | Ocorrência ativa autorizada como oficial; a fonte tem de concordar. | Acerto oficial. Explicação só quando a resolução dessa versão está revisada. Não exibe chave nem aceita o estado inventado pelo adaptador. |
| Autoral revisado | ID com prefixo autoral-, versão/escopo/matriz exatos, fonte própria atribuída e dois recibos vinculados ao SHA-256 da atividade. | Enunciado e alternativas, sem chave nem comentários. Em treino e após recibo confirmado pelo servidor, só a devolutiva da alternativa escolhida. Marca editorial. Sem nota, evento oficial, caderno automático ou evidência psicométrica. |
| Rascunho, revogado ou revisão reservada | Não há abertura pela biblioteca de prática. | Sem exercício ou feedback; zero material no payload. |
| Simulado em andamento | Contexto da sessão no servidor; feedback oficial apenas quando o redutor gravar fim válido. | Bloqueia prática e apoio autoral. Não pontua treino em nome da rodada. |

O escopo do exercício usa prova, edição, matriz, versão da matriz e competência; isso é **destino para estudo**, não autoria da banca. A versão exige parecer e confirmação de direitos em registros diferentes, anteriores ou iguais à liberação. O selo inclui enunciado, alternativas, correção e comentários, papel (prática ou revisão reservada) e fonte, e não certifica por si só quem revisou. Trocar conteúdo invalida a liberação anterior; rascunho não substitui release; revogação não reativa versão anterior. O papel e o escopo não mudam no mesmo ID.

## Integração futura

- Somente o backend injeta o catálogo curado, contexto de sessão e recibo já autenticado e confirmado. Não repassar POST do navegador a `devolverAposTentativaConfirmada`: a função é um cálculo puro, não autentica nem persiste. O backend futuro mantém o recibo preso ao titular, à versão e à alternativa original, e não repete reenvios como novas tentativas. Não tratar seu comentário como explicação oficial.
- O laboratório não libera questão de revisão reservada. Antes de integrar, garantir a etapa, o intervalo e a ausência de exposições da sessão. Não incluir chave ou comentário em JSON de conteúdo aberto e não usar exercício autoral como fallback silencioso de uma questão oficial.
- Operador precisa obter revisão editorial e direitos reais, confirmar a associação com a competência e homologar retorno/erros antes de exibir. Sem comprovação, manter ausência. Texto autoral não permite copiar enunciado de vestibular. Manter fontes e arquivos da curadoria fora do bundle.

Testes: `node --test tests/exercicio-autoral.test.mjs`. Somente exemplos sintéticos.
