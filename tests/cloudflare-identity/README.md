# Prova opt-in de fronteira JOSE (não login)

Executa exclusivamente `*.invalid`, A/B artificiais e chaves RSA/HMAC efêmeras
geradas em memória. Não usa conta, Access remoto, provider, cookies reais,
grant de aparelho, identidade de produção, DB de aluno ou configuração/app
existente. A mesma matriz de testes executa Node e Workerd local.

```sh
cd tests/cloudflare-identity
npm ci --ignore-scripts --no-audit --no-fund
npm run qa
# Apenas se o pacote vizinho tests/cloudflare estiver previamente instalado:
npm run qa:native
```

Node 24.24.0; jose 6.3.1 exato no lock público. Workerd 1.20261217.1/Miniflare
5.20261217.1/esbuild 0.28.2 vêm do lock já existente de `../cloudflare`.
Instalação de dependência usa registro npm público; testes não fazem egress.
Nenhum segredo, JWKS real, token ou identificação de usuário persistido.

O perfil é propositadamente estreito: emissor e destino `.invalid`,
audience singular, `typ=JWT`, RS256, apenas subjects A/B, limite de idade
de 300s do laboratório, relógio e JWKs locais. `createLocalJWKSet` somente
conjunto público fixado, sem URL de chave definida pelo JWT. Token só
autoriza um pseudônimo de fixture (HMAC efêmero); não cria sessão, não
admite/revoga dispositivo, não retorna identidade. A rotação de chaves
assinantes é testada por chave anterior/atual e remoção; não simula refresh
JWKS em rede nem revogação externa.

Nega assinatura/algoritmo/claims inválidos, serviço sem subject, origem
errada, headers ambíguos, claims de chave injetados, ausência de configuração
e corpo tentando fornecer titular. A/B distintos mesmo com email igual;
A1/A2 token distintos mesmo sujeito têm a mesma referência de fixture.
Não usar essa referência para criar DO real. O teste DO native existente
comprova o escritor e fence separadamente, não compõe essas autoridades.

A aplicação permanece fechada. Provedor escolhido, concessão por aparelho
na mesma autoridade primária, CSRF/cookie, JWKS rotativa oficial,
provisionamento privado e smoke A1/A2/B1 em ambiente hospedado ainda são
requisitos. Cloudflare Access Free protege QA privada (limite 50 usuários),
não é solução automática de conta pública. A fixture enforca audience
singular/clock/claims para seus dados, não se presume compatibilidade com
todos tokens oficiais nem política de expiração de produção.
