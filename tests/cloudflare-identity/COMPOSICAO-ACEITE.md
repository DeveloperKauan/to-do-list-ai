# Prova local composta — JWT, concessão e escritor Prepara

**Somente fixture.** Nenhum cadastro, login oficial, acesso de aluno, pagamento,
upload real, domínio, configuração do provedor ou deployment. O teste usa
`.invalid`, subjects fictícios A/B, RSA/HMAC descartáveis gerados no driver e
binding efêmero de Miniflare. Não registrar JWT, concessão, claims ou chaves.

## O que foi provado no Workerd real

O Worker de teste aceita uma rota POST vazia e origem exatas, autentica JWT
RS256 pelo verificador JOSE já selado (mesmo código), e não usa titular,
dispositivo ou claims fornecidos no corpo/header não verificado. A admissão
explícita emite 32 bytes aleatórios de concessão opaca; o DO mantém somente
SHA256, referência de identidade autenticada, slot sintético, expiração e
revogação. Na operação, apenas o digest atravessa o binding interno, com
referência derivada pelo Worker, nunca do cliente.

A composição chama o adapter DO já provado, não reimplementa o escritor
canônico. O modo novo tem marcador próprio e esquema fixo de 8 objetos.
Concessão e fence de dispositivo são checadas dentro da transação síncrona
sobre a MESMA SQLite DO; a operação canônica atravessa fence interno
aninhado. Revogação muda ambas as linhas na mesma transação e só confirma
após sync local. Contraprova: exceção induzida após alterar as duas linhas,
**antes** do commit, desfaz ambas as alterações; leitura/mutação ainda
funcionam. Revogação confirmada nega A1, não A2.

A primeira versão que tentou KV síncrono na mesma SQLite passou o canário
rollback SQL/KV, mas falhou no restart: Workerd cria a tabela interna
`_cf_KV`, e o guard exato original de 7 objetos recusou. Não mascarar o
catálogo. O ajuste usa uma tabela SQL explícita em modo distinto e mantém
guard fechado. Contraexemplos de modo antigo→novo (7), novo→antigo (8),
objeto SQL inesperado (9) e `_cf_KV` inesperado (9) são recusados sem
modificar o catálogo existente.

A suíte local comprova:
- JWT ausente/inválido/issuer-aud incorreto e concessão ausente/forjada
  não escrevem; origem/corpo/query e header de identidade não autorizam.
- A1/A2 tokens distintos do mesmo sujeito obtêm grants diferentes e
  compartilham treino/recibo, B não herda concessão de A, mesmo com email
  igual, e não consulta/abre o treino A nem A o de B.
- Uma resposta de abertura descartada após avanço mantém o mesmo recibo
  quando A2 consulta e repete. Isso não simula queda de rede real.
- Falha induzida na revogação desfaz grant e fence, e depois a revogação
  confirmada impede leitura e mutação A1 (inclusive com JWT novo do
  mesmo sujeito); A2 pula a questão e B conserva estado próprio.
- Reinício físico com armazenamento local explícito conserva A/B e
  revogação; aos 60s grants expiram, enquanto JWT de fixture ainda é
  válido. Sem ressuscitar slot ou fallback a D1/arquivo/browser.
- Entrada HTTP direta do DO é 404; DTO não expõe hash, referência,
  dispositivo ou titular; concessão bruta só na emissão para o harness,
  não persistida. Todas respostas de aplicação não-cacheáveis, egress 0.

Limites: três slots fixos, um objeto DAL de QA (não o futuro DO por
titular), relógio do teste, RSA/JWKS local e HMAC efêmero mantido pelo
driver entre reinícios. Os slots são alocados internamente por referência
verificada, sem conta real. O grant é bearer opaco, não vínculo a hardware;
um mesmo sujeito com o segredo de outra sessão poderia apresentá-lo. Não
há browser/cookie/CSRF, emissão idempotente/reemissão, introspecção ou
revogação do provedor, JWKS remota, recuperação de chave HMAC, Portal de
Conta, storage de redação nem sandbox oficial. O adapter de baixo nível
continua fixture com métodos para seus atores fixos, não deve ser
exportado como fronteira de identidade.

## Executar (opt-in)

Com os locks exatos dos testes anteriores instalados:

```sh
cd tests/cloudflare
npm ci --ignore-scripts --no-audit --no-fund
npm run qa
cd ../cloudflare-identity
npm ci --ignore-scripts --no-audit --no-fund
npm run qa
npm run qa:native
node --test access-do-composicao-runtime.qa.mjs
```

Nenhum novo pacote; JOSE 6.3.1 e esbuild/Miniflare/workerd já fixados.
Os testes nativos usam loopback/DB descartável e bloqueiam outbound.
O worker composto não é arquivo de deploy e fica em tests/.

## Próximo gate real (não executar com esta fixture)

1. Autorizar host/ambiente QA separado do site público, namespace SQLite
   exclusivo e identidade oficial de teste; fixar versão/bundle/schema e
   realizar dry run. Verificar rotas privadas/Access, nenhum preview aberto,
   nenhum asset/fixture/segredo em distribuição.
2. Implementar fronteira oficial separada: JWT/JWKS rotativa do provedor
   escolhido, identidade estável issuer+subject e mapeamento persistente
   seguro; grant opaco por sessão em cookie Secure/HttpOnly/SameSite,
   proteção CSRF/origem, admissão idempotente, revogação e reemissão
   deliberadas. DO por titular, mesma transação primária. Sem migração
   automática A3, sem ocultar divergência de schema. Access Free limita
   50 usuários e é só opção QA, não identidade pública presumida.
3. Com duas sessões A e uma B autorizadas, provar caminho real no
   navegador hospedado: login, leitura primária, continuidade, isolamento,
   reenvio, expiração e revogação A1 sem interromper A2, restart/versão
   compatível. Testar fixtures puramente sintéticas antes de aluno real.
4. Só evidência positiva de todas as operações e testes negativos autoriza
   decidir promoção. Qualquer discrepância de autoridade, dados ou gate é
   NO-GO: fechar acesso sem perda/restauração arbitrária de dados, não
   contornar com store paralelo. Rollback de código apenas para versão
   compatível com schema/bindings; não recriar classe/namespace.

A ação mínima futura do Kauan, quando a implantação exigir, é autorizar
o ambiente/identidade e fornecer acesso pelo fluxo oficial, não enviar
segredos por chat. Até lá manter cadastro, cobrança, redações reais e
pontuação/publicação de questões fechados. Referência completa de rollout
em `servidor/AUTORIDADE-CONTA-CLOUDFLARE-PROMOCAO.md`.
