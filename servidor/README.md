# Conexão local do Prepara

Camada de servidor para catálogo e tentativa objetiva de treino. **Não está publicada, não inicializa por conta própria, e não muda a prévia.** Em Node 24, execute `node --test tests/api-prepara.test.mjs`: cria somente um arquivo temporário e escuta só em loopback durante os testes.

## Contrato de integração

- `criarApi({registros, fonte, versaoLote, tentativas, autenticar, chavePrivada, origem})` devolve um servidor HTTP não iniciado. `registros` é a versão autorizada e imutável do lote privado, inclusive as anulações. `fonte` implementa a interface de `motor/integracao.md`. Não empacotar uma fonte, a solução ou a base no frontend. Trocar o rótulo sempre que trocar o lote; se um conteúdo for revogado, a instância antiga deve parar de servir antes da atualização. Manter vetos por ID mesmo quando outra variante continua no inventário.
- `abrirTentativas(caminhoAbsoluto)` abre SQLite local. Usar um diretório POSIX privativo do processo e fora de diretórios publicados, backups compartilhados e logs de requisições. O arquivo inicial é 0600 e não é aceito se for compartilhado. A chave deve ser aleatória (ao menos 32 bytes), privada, injetada, igual entre reinícios e nunca versionada. Rotação sem migração invalida a leitura de tentativas antigas.
- O servidor que integra deve fornecer `autenticar(token)`, que verifica credencial e devolve um UUID v4 opaco e estável daquela conta ou `null`. Não use e-mail, nome, ID escolar, sessão de exemplo ou uma identidade enviada pelo cliente. Os POSTs esperam `Authorization: Bearer …`; não usar token em URLs ou armazenamento acessível ao JavaScript de terceiros. Se o cliente informar `Origin`, precisa ser a própria origem configurada. Sem CORS. Limite de corpo: 2 KB, JSON. Limite local: 100 novas tentativas/dia por conta; reutilizar uma operação não conta de novo.
- O servidor trata cada tentativa apenas como **treino sem dica desta API**. Não interpretar `chute` ou `dica` como diagnóstico de domínio. O cliente marca uma alternativa e informa chute; o dono, o relógio, a edição do conteúdo, o ambiente e a correção não vêm do cliente.

## Interface HTTP proposta

| Requisição | Entrada | Retorno |
|---|---|---|
| `GET /v1/catalog` | Busca opcional `q` (só metadados), filtros repetíveis e `limite`/`cursor` | `{lote,total,proximo,itens,facetas}`. Ocorrências não contêm gabarito, solução, revisão interna ou identificador de aluno. A URL, quando disponível, é a do caderno autorizado, não introduz transcrição ou HTML. |
| `POST /v1/tentativas` | `{operacao,id,versao,ocorrencia}`. Uma operação UUID v4 deve ser preservada no reenvio da própria abertura. | `{recibo,item,estado:'aberta',correcao:null}`. Só objetiva oficial e ativa. Repetir a abertura da mesma operação retorna o mesmo recibo, conforme estiver no banco. |
| `POST /v1/tentativas/responder` | `{recibo,alternativa,chute}` (A–E, booleano) | Mesma resposta, agora em `respondida` com `correcao:{estado,acertou,explicacao}`. Reenviar recibo, alternativa e chute iguais após timeout recupera a mesma correção. A segunda resposta diferente não sobrescreve a primeira. |
| `POST /v1/tentativas/consultar` | `{recibo}` | Recupera o estado e a correção, se houver, apenas do dono da tentativa. Nenhuma alternativa é devolvida. |

Todos os retornos têm `Cache-Control: no-store`. Cursor vale só para a mesma consulta e lote. Recebido `401`, restabelecer sessão; `404`, não buscar outra conta; `409 questao_atualizada`, refazer a busca antes de abrir nova tentativa; `409 resposta_ja_registrada`, recuperar o recibo; `410`, abrir uma nova tentativa; `429`, voltar depois; `503`, oferecer reenvio com a mesma operação/recibo. Uma tentativa aberta expira após duas horas; uma resposta anterior fica acessível somente ao dono e na mesma versão do lote. Os resultados pedagógicos são devolvidos após a confirmação da gravação.

A persistência é transacional. Guarda somente identificador opaco da tentativa, vínculo de ocorrência, horário, dono derivado por HMAC, compromisso autenticado da alternativa/chute e devolutiva/evento. Nunca guarda token, alternativa bruta, e-mail, nome ou redação. **Ainda são dados privados de desempenho.** Exigir política de retenção e exclusão antes de gravar tentativas reais. `limparAntes(epochMs)` é uma função da operação local, não uma rota de usuário. Não logar headers, corpos ou consultas digitadas em proxies.

Veja também a [homologação efêmera](HOMOLOGACAO.md), que exercita retomada, prazo e percurso adaptativo em loopback.
## Antes de ativar a interface

Fornecer o adaptador de identidade real, um acervo com direitos e gabaritos verificados e uma política documentada de retenção, exclusão e backups, especialmente para menores. Validar TLS, limites, revogação em todas as instâncias e tratamento de 401/409/410/429/503 com JavaScript e acessibilidade. O SQLite aqui não é compartilhado entre máquinas. Não carregar questões das fixtures na interface. Redação, dicas, cronômetro, avaliação, encerramento de simulados, histórico de exposições e diagnóstico ao vivo não são endpoints deste lote.
