# Verificação de identidade — homologação privada do Prepara

Componente isolado, não é o login público do Prepara. A configuração distribuída não tem rotas, bindings ou credenciais: workers.dev e URLs de prévia estão desligados, e o verificador devolve 503 sem as seis configurações necessárias. Não foi feito deploy. Não se deve reutilizar o bundle do teste como Worker.

## O que está implementado

O endpoint aceita apenas POST vazio em /_qa/conta/presenca, mesma origem HTTPS e cabeçalho X-Prepara-Check: conta-v1. Só devolve 204 (sem corpo) para identidade humana autorizada pelo Access e pela lista local; a referência do titular permanece interna. Não devolve JWT, chave, e-mail, subject, cookie ou perfil. As respostas não são armazenáveis em cache. Falha ao validar, inclusive por indisponibilidade do JWKS, é 403 sem corpo. Não tente diagnosticar uma conta a partir deste 403.

O módulo usa JOSE com RS256 e JWKS de chaves rotativas da equipe fixada em configuração. A única busca necessária em homologação é GET para https://<equipe>.cloudflareaccess.com/cdn-cgi/access/certs, sem encaminhar credenciais. Checa assinatura, emissor, audiência única, janela temporal, tipo e os dois subjects de QA. Bloqueia service tokens. Cache de chaves de até cinco minutos por isolate; intervalo mínimo de trinta segundos entre recargas quando aparece kid novo. Isso pode fechar temporariamente a verificação durante rotação. Não equivale a revogação instantânea das sessões do provedor.

A referência da conta é derivada de emissor + subject por HMAC de chave exclusiva, não por e-mail. A chave não pode ser rotacionada silenciosamente ou as referências mudam. Se a pessoa for removida e readmitida no Zero Trust, seu subject pode mudar; nenhuma fusão automática.

## Testes locais

Node 24, lock com JOSE 6.3.1, esbuild 0.28.2, Miniflare 5.20261217.1, workerd 1.20261217.1 e Wrangler 4.177.0. Com os pacotes do lock instalados, use npm test e npm run preflight (dry-run). O teste em workerd usa chaves e subjects gerados em memória a cada execução e intercepta TODAS as buscas do Worker; não faz chamadas a um provedor real. A prova de rotação demora 31 s para respeitar o cooldown real do JOSE. A inspeção de referências internas só existe no harness montado em memória, nunca no entrypoint de distribuição. O dry-run não recebe variáveis nem um domínio real.

## Apenas para operador, depois de autorização do ambiente de QA

Separar a API da hospedagem estática, em Worker privado e direto com Access; não criar outra rota para a mesma API sem Access. Confirmar o ambiente no painel antes de autorizar qualquer chamada. Configuração esperada no Worker: ACCOUNT_ENV=prepara-qa-privada-v1, QA_ORIGIN (origem exata HTTPS, sem caminho), ACCESS_TEAM (slug da equipe), ACCESS_AUD (AUD fixo do aplicativo), QA_SUBJECTS (os dois IDs de pessoas de teste previamente autorizadas, separados por vírgula) e PARTITION_KEY (32 bytes aleatórios, em hex, armazenados como secret; não enviar no chat ou no Git). Não colocar identidades, tokens, origem de produção ou chaves no arquivo de exemplo. Atualmente o Worker só comprova presença de identidade, não pode salvar progresso.

## O que continua bloqueado

Esta implementação não cria dispositivo nem conta de aluno, não é o login de consumidor e não chama o writer, DO ou D1. Não promove o SQLite de testes, nem o writer canônico de progresso. Precisam de implementação/acoplamento e aceite separados: concessão opaca por aparelho em cookie Secure/HttpOnly/SameSite, revogação e retomada dentro da transação no DO do titular; recuperação, isolamento e persistência em dois dispositivos reais de QA. O aceite da conta em produção exige login real autorizado, leitura no primário, escrita, retomada em outra sessão e isolamento do segundo titular. Escolher Cloudflare como host não constitui esse aceite.

Fontes: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/ e https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/application-token/.
