# Prepara — admissão corrente e saída local/vinculada em QA privada V2.3

Candidato add-only, separado do V2.2 de continuidade e integridade e do delta logout auditado. Nenhum deploy, cadastro consumidor, identidade oficial, pagamento, banco real, questões oficiais ou frontend. Mantém writer canônico, bootstrap, Access, esquema, classe e configuração fechada de rotas/previews. Integra as partes do delta logout auditado (revoke idempotente e forget-browser), acrescenta leitura de admissão e esclarece parsing de cookie alvo ambíguo. As provas são locais.

## Retomada privada entre aparelhos

O mesmo Worker aceita cinco POSTs sob `/_qa/conta/`, com Origin HTTPS da aplicação, `X-Prepara-Check: qa-progress-v2`, sessão Access e cookie de aparelho obtido por challenge/admit. O Worker verifica o JWT RS256 com as chaves públicas do emissor, audiência, validade e sujeito autorizado. A referência interna vem do sujeito verificado. Nenhuma identidade entra pelo JSON.

- `progress/resume` recebe corpo vazio e consulta o último rascunho do titular. O estado inicial é `{"revisao":0,"rascunho":null}`.
- `progress/save` recebe `application/json` de até 1024 bytes com a revisão lida e um rascunho de `motor/progresso-convidado.mjs` contendo `ref` (id, versao, ocorrencia), tentativa, versaoLote, perfilAlternativas, escolha e dica. Retorna o estado salvo. Repetir o último envio idêntico mantém a revisão. Em 409, reler antes de conciliar. Uma dica registrada no rascunho corrente não pode ser desmarcada na mesma tentativa.
- `progress/complete` recebe o mesmo JSON do último estado salvo, com escolha preenchida. Uma única transação D1 copia o rascunho já persistido para o histórico, avança a revisão e deixa `rascunho` nulo. A repetição idêntica enquanto essa for a revisão corrente confirma o mesmo resultado. Divergência ou revisão superada retorna 409.
- `progress/history` recebe corpo vazio e devolve `proveniencia: convidado_nao_verificado` e `historico`, até 160 conclusões mais recentes em ordem decrescente de revisão. Cada entrada preserva revisão de conclusão, campos do rascunho e uso de dica. A leitura não altera o ponto de retomada.
- Dados inválidos retornam 400. Falha de identidade ou concessão retorna 403. Configuração, binding ou esquema ausentes retornam 503. O DO serializa as operações com a revogação do aparelho. O D1 consulta a primária e condiciona a escrita à revisão e à validade. São armazenamentos separados. Se a confirmação se perder, consultar de novo com sessão válida.

Há um único ponto de retomada por titular. A origem interna vem da concessão de abertura e permanece a mesma quando outro aparelho edita ou conclui aquela tentativa. A chave única no D1 combina titular, origem e número da tentativa. A origem não sai na resposta. Uma nova admissão independente pode ter outra origem mesmo no mesmo aparelho. Não há prova permanente de instalação. Rascunhos anteriores à migração compartilham a origem reservada `legacy` por titular. Depois da conclusão legada, o número fica reservado para esse titular em todas as origens.

Os dados de estudo são declarados pelo cliente. Abrir material exige revalidar a ocorrência e a versão na fonte autorizada. A importação não corrige respostas nem concede domínio.

Para validar localmente, executar `node --test tests/current.acceptance.mjs` e `npm run preflight`. O teste aplica `migrations/0001_progresso.sql` e `migrations/0002_historico.sql` nessa ordem no D1 descartável. Para um futuro aceite privado, fixar o `database_id` de QA_D1 na configuração privada antes de usar Wrangler remoto e aplicar as migrações pendentes no banco dedicado antes de atualizar o Worker. O arquivo versionado não aponta para banco real. Manter o DO e a aplicação Access privados, configurar ACCOUNT_ENV, QA_ORIGIN, ACCESS_TEAM, ACCESS_AUD e os segredos QA_SUBJECTS, PARTITION_KEY e QA_BOOTSTRAP_KEY sob o contrato existente. As rotas públicas continuam desativadas.

## Importação consentida de visitante

`POST /_qa/conta/progress/import` usa a mesma sessão Access, cookie, Origin e marcador de progresso. O corpo `application/json` de até 256 KiB contém exatamente `{consentimento:true,revisao,progresso}`. Obter `revisao` de `progress/resume` e usar a estrutura V3 de `prepara-convidado-v3:questoes` em `progresso`. Nenhum identificador de titular ou origem é aceito.

Após consentimento explícito, usar a chave P-256 da admissão e os quatro cabeçalhos de prova de `admit`. Para este POST, assinar em ECDSA/SHA-256 os bytes UTF-8 de `JSON.stringify(['prepara-qa-bootstrap:import:v3',id,pub,corpo,challenge])`, com o objeto exato enviado na mesma ordem. Usar o desafio da admissão confirmada ainda dentro dos seus 60 segundos. Se expirou, repetir challenge/admit com a mesma chave e concessão vigente antes de assinar de novo. Revogação, ausência de prova ou troca de titular impedem o acesso. A prova vincula a solicitação à chave atual e ao conteúdo consentido. O armazenamento anterior ao login não atesta autoria, identidade permanente da instalação ou gesto humano. A integração do gesto no navegador fica pendente.

O servidor concilia por origem da concessão e tentativa. Um reenvio já incorporado devolve o estado atual, inclusive após conclusão em outro aparelho. O D1 grava o lote e o cursor em uma transação. Há até 160 entradas por lista V3 e apenas um rascunho pendente na conta. Conflito de resposta, origem ambígua, revisão desatualizada com alteração ou dois rascunhos pendentes retornam 409 sem importação parcial. Conservar a cópia local, reler e pedir confirmação de uma seleção compatível. A migração não apaga dados do navegador. Não fazer importação automática em outra admissão.

## Leitura de admissão

POST /_qa/conta/current, mesmo Origin HTTPS da API privada, JWT Access verificado do sujeito permitido, marcador X-Prepara-Check: qa-progress-v2, corpo vazio, sem query, target, headers de bootstrap ou credenciais de aplicação alternativas. Não inicia treino, registra grant, altera validade, renova cookie, responde identificação, revela referência do titular, devolve token ou expõe dados de progresso. Não grava sessão. Sem cache.

- HTTP 200 {"status":"admissao_confirmada"}: a requisição apresentou uma concessão válida, correspondente ao titular no DO primário, vinculada ao bootstrap, vigente e não revogada. Verificação na mesma transactionSync e autoridade primária, sem inicialização ou escrita. Este status independe de existência de treino ou integridade do ledger pedagógico (que continua protegida separadamente).
- HTTP 200 {"status":"sem_concessao_corrente"}: a requisição autenticada e corretamente configurada não apresentou cookie QA alvo. É ausência do cookie alvo APRESENTADO NESTA REQUISIÇÃO; não prova ausência de outro dispositivo, revogação global, saída do provedor ou estado mais novo após a resposta. Não consulta nem inicializa DO nesse caso. Outros cookies não implicam concessão.
- HTTP 403: JWT, origem, cookie malformado/duplicado/ambíguo, desconhecido, de outro titular, expirado ou revogado. Não significa ausência confirmada nem autoriza limpeza/reatribuição automática. Parser recusa vírgula em Cookie e espaço dentro do nome alvo; nome alvo solto também é ambíguo.
- HTTP 404: método, marcador, rota, query ou headers não aceitos. HTTP 400: corpo não vazio. HTTP 503: configuração/erro de storage/autoridade, não sucesso. Nunca retorna cookie junto a current.

O frontend futuro não deve interpretar status de treino como identidade. Também não recebe marcador de identificação estável pela leitura nem pode concluir que a resposta antiga representa a sessão corrente neste instante. Só uma leitura nova após a transição com geração de contexto válida pode habilitar a experiência; há lacunas de identidade de consumidor, autenticação real e sincronização de navegador ainda pendentes.

## Saída

Revoke: POST /_qa/conta/revoke com o cookie válido e dono verificado. Grant ativo é revogado no DO; 204 com Set-Cookie que expira apenas o cookie do navegador. Repetir exatamente o grant anteriormente revogado do mesmo titular devolve 204 idempotente, inclusive após expiry, sem nova revogação/escrita de treino. Grant desconhecido, alheio, ausente ou expirado sem revogação retorna 403 sem clear. Não revoga Access, outras sessões ou dispositivos. Sem writer pedagógico para revogação.

Forget-browser: POST /_qa/conta/forget-browser com mesma autenticação/origem/marcador e corpo vazio. Não lê nem interpreta cookie, não acessa DO, não confirma estado de grant, não revoga nada. Mesmo 204 expira o cookie local apresentado no browser independentemente de ausência, validade, formato ou dono. Nenhuma ação automática ao falhar acesso. O outro dispositivo/DO continua como antes. Texto deve distinguir "sair desta sessão" de "remover acesso deste navegador".

## Limitação crítica: cookie compartilhado e resposta atrasada

HOLD para integração de troca de conta no navegador. Um Set-Cookie de limpeza de uma revogação/forget A pode chegar depois da admissão B no mesmo cookie jar e limpar a nova concessão B apesar da lógica da primária estar isolada. Invalidar geração da view/JSON não garante bloquear a aplicação do header pelo navegador. Nenhum teste desta versão prova a preservação do cookie mais novo nessa corrida. Não afirmar logout global, saída de todos os dispositivos, troca de conta pronta ou integração frontend. Não operar em outra aba de forma automática; serialização cooperativa e readback ajudam, mas a prova de corrida real com headers retidos ou uma mudança explícita de contrato do servidor ainda são gates separados.

## Evidência de laboratório

Runtime Workerd/SQLite DO local, dois sujeitos autorizados e três concessões sintéticas. Regressões anteriores do bootstrap, continuidade e integridade continuam no pacote. A prova de saída anteriormente auditada foi integrada ao cenário bootstrap sem remover os controles anteriores. Novo cenário current:

- Ausência antes de qualquer admissão, no-cookie com JWT/configuração correta sem autorizar mutação; ausência não inicializa autoridade de DO. JWT/subject/Origin/marker/headers/método/query/body inválidos, cookie alvo malformado/bare/duplicado, desconhecido e configuração incompleta recusados.
- A1/A2 e B válidos; current retorna exclusivamente status. Mesmo cookie A apresentado sob B, ou vice-versa, retorna 403. Pedidos de ausência e forget não revogam grants nem alteram as seis tabelas. Forget sob B com cookie A não muda A: só header destinado ao solicitante. Não simular a aplicação de cookies como prova de navegador.
- Com tentativa A adulterada após dispose local, current confirma a concessão válida, mas resume continua 503 pelo guard de integridade; B e A2 seguem verificáveis. Snapshot inalterado nas leituras.
- Revoke A1 após perda de confirmação, repetição sob o mesmo titular (incluindo outro JWT do mesmo sujeito), tentativa cruzada e readback: A1 negado, A2 e B vigentes; somente a linha A1 revogada. After restart, grant já revogado/expirado confirma replay 204; expirado não revogado B retorna 403 e forget local 204, sem mutação. Snapshots antes/depois idênticos.
- Zero egress real; nenhuma busca de JWKS recebe credenciais. Os bancos, chaves e cookies do teste são descartáveis e não integram a entrega.

npm test no toolchain fixado executa quatro cenários locais; npm run preflight apenas dry-run. Não executar deploy, nem reutilizar dados/revogações de ambientes reais. Contratos anteriores preservados em BOOTSTRAP-V2.md, CONTINUIDADE-V2-1.md e INTEGRIDADE-V2-2.md. Revisão independente e o aceite hospedado de identidade, cookies e troca real continuam exigidos.
