# Logout e troca de conta — delta QA privado sobre bootstrap v2

A base do bootstrap V2 permanece intacta. Aplicar apenas a uma cópia isolada do diretório `../cloudflare-conta-bootstrap-qa-v2`. Não promover para produção. O patch não altera writer, schema, identidade, bindings, dados reais ou domínio. 

`logout-v2.patch` SHA-256 e30db9899bf36a120ad223610a530121f19f9af7412b53f57b8ff8fa373429f3; `logout-v2-test.patch` SHA-256 35732b615cc2eb78680f3b18db6324ba19ebca2a6b87f6af4b1958dd90d7fc58. Testar com `git apply --check` antes da aplicação conjunta e executar suite workerd do pacote sob a mesma toolchain local. Não executar deploy.

POST vazio /_qa/conta/forget-browser exige sessão Access verificada, Origin e marcador exatos, configuração fechada, sem query ou comandos de treino. Devolve instrução 204 para expirar o cookie local; não lê cookie nem consulta/escreve DO, não revoga acesso de qualquer conta. Revoke confirma repetidamente 204 somente para concessão anteriormente revogada vinculada ao titular verificado; desconhecida, estrangeira ou expirada sem revogação retornam 403. Não confirma revogação sem cookie. Não é logout global do Access.

QA local: 106 HTTP/SQL em duas execuções; reexecução workerd raiz 1/1, preservação de hashes da base e três arquivos alterados; contraprovas independentes unknown/foreign/expired, idempotência, origem/método/JWT/marker/body e ausência de leitura de cookie/DO. Serializar expurgo antes de nova admissão para evitar limpar concessão recente por resposta tardia. Nenhuma sessão hospedada, UI ou conta real validada; integração pós-conclusão e aceite hospedado permanecem separados.
