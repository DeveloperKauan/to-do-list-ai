# Transação de envio e retirada de redação P0 (somente fixture)

Contrato separado de leitura de status/devolutiva. O módulo
`motor/redacao-p0-envio.mjs` não é importado pelo entrypoint do Prepara,
pela API pública nem pela UI green. É uma bancada de Node que aceita
somente os dois arquivos sintéticos de tamanhos e hashes exatos, sem
armazenamento persistente e sem credenciais ou identidade de produção.

## Montagem

`criarEnvioRedacaoP0Fixture({modo:'somente-fixture-envio-redacao-p0-v1',
contextoAtual, requisitar})` acompanha **uma transação** de um aluno
fictício. A montagem confiável fornece o contexto atual, exatamente
`{perfil:'aluno',titular:'alunoA'|'alunoB',geracao:UUID-v4}`, com nova
geração em toda admissão/relogin/troca. Não usar valores vindos de uma
requisição de usuário, DOM ou armazenamento do navegador.

`requisitar(pedido)` só recebe o seletor de rota, método POST, tipo e
corpo/operação necessários. A montagem deve capturar e vincular sua
sessão/cookie **sincronamente ao receber o pedido**, antes de qualquer
await, e usar a autoridade revogável do próprio P0; não aceitar identidade
ou segredo do chamador. O resultado esperado tem exatamente
`{status,dados}`. Cada objeto é lido uma única vez pelos descritores de
dados próprios; accessors, Proxies e campos extras não fazem parte do
contrato. A cópia dos bytes usa os slots intrínsecos de Uint8Array.
Nenhum cookie, token, operação, geração ou titular sai na projeção
do controlador. A montagem real tem de demonstrar a
vinculação e a revogação, não pressupô-las.

A interface futura deve invocar ações somente por intenção explícita:

1. Selecionar uma amostra sintética: `selecionar({tipo,bytes:Uint8Array})`.
   Confere tipo, tamanho e SHA-256, guarda cópia em RAM. Uma seleção
   inválida remove a anterior, sem rede; `cancelar()` apenas antes
   de qualquer pedido.
2. Confirmar envio: `enviar()`. Gera uma única operação opaca interna,
   descarta a seleção antes do await e bloqueia cliques simultâneos,
   nova seleção, cancelamento, retirada e consultas inadequadas.
   `envio_confirmado` só vem de DTO 200/201 compatível, com recibo
   e formato; comentário e outros campos não passam por este caminho.
3. Se a resposta não permitir afirmar o resultado, `envio_inconclusivo`.
   Ação de consultar explicitamente `consultarEnvio()` (mesma operação
   via /operacao, exclusivamente leitura). Um 404, erro de rede ou DTO
   inválido permanece inconclusivo; não é prova de ausência nem licença
   para reenviar. A interface não deve criar nova operação por conta
   própria ou dizer que o arquivo não foi recebido.
4. Com o envio confirmado e após o aluno confirmar a intenção de tirar
   aquele registro, `retirar()` usa exclusivamente a operação de envio
   interna do próprio titular e uma nova operação de retirada. Não há
   API para retirar recibo/identificador arbitrário. Se não houver
   comprovação, `retirada_inconclusiva`; a ação explícita
   `consultarRetirada()` consulta a mesma operação.
5. `removida_no_registro_ativo` só sai com comprovante 200 válido.
   É remoção lógica do registro P0, não apagamento de arquivos,
   memória, backups, logs ou dados físicos. Não mostrar promessa de
   exclusão integral.

`estado()` devolve a projeção atual, congelada, sem efeitos na API.
`situacao:'ok'` não significa envio confirmado: leia o estado exato.
`bloqueada` significa ação inadequada/seleção inválida, sem novo POST;
`inconclusiva` exige consulta, não tentativa nova; `indisponivel`
significa falta de autoridade atual; `descartada` deve ser ignorada
como retorno de contexto substituído, não usada como novo estado visual.
A montagem precisa limpar recibos, seleção e conteúdo visual de uma conta
anterior imediatamente na troca de perfil. O controlador limpa seu
próprio estado RAM na próxima verificação de contexto; não cancela nem
desfaz um HTTP já transmitido.

Não guarda bytes depois de confirmar envio, não guarda PII, dados de
admissão ou arquivos reais. A requisição em voo pode manter sua cópia
até encerrar. Não tenta recuperar operações de geração anterior, outros
dispositivos ou processo reiniciado; uma nova transação parte vazia.
Persistência da associação de titular/operação, tratamento de
inconclusivos durável, armazenamento privado e retenção de arquivos,
revisão humana atribuída, login real, CSRF/autorização, UX, teclado e
revisão de navegador em duas contas continuam requisitos separados de
produção. Tampouco há caminho de reenvio automático, especialmente
após resposta perdida ou 404.

## Evidência executável

`node --test tests/redacao-p0-envio.test.mjs`

Dez testes na fábrica P0 real em SQLite em memória por HTTP loopback,
sem dados reais, com os dois arquivos sintéticos já versionados.
Dois testes adicionais sem rede recusam Proxies/getters em contexto,
candidato, envelope e DTO, inclusive recibo/comprovante variáveis. A
jornada inclui recibo, fila manual, comentário do revisor, consulta do
aluno, retirada com perda simulada de resposta e recuperação do
comprovante. Inclui DTO adulterado, erro anterior à transmissão, 404,
clique simultâneo, troca A→B e relogin com nova geração. As respostas
velhas são retidas pelo transporte depois do retorno HTTP para mostrar
que nenhum contexto novo recebe o resultado anterior. O teste de troca
de contexto não afirma revoke real do cookie; os testes P0 de revogação
existentes cobrem essa semântica no servidor. Nenhuma interface, rota
pública, publicação, conta, cobrança ou upload real criado.
