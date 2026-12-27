# Consulta editorial no Worker Access QA (opt-in)

Integração experimental do leitor D1 textual ao Worker privado existente, sem implantação. O fluxo de admissão, revogação, progresso, importação e treinamento não muda.

- Rota única: `POST /_qa/conta/banco?acao=listar|detalhe|resolucao`; demais parâmetros são os do leitor privado. POST mantém a exigência existente de `Origin` explícita do browser, apesar de a operação ser somente leitura. Não há corpo. O browser usa a concessão vigente no cookie HttpOnly, o header existente `X-Prepara-Check: qa-progress-v2` e a proteção de origem do Access. Não recebe nem monta JWT/identidade do usuário. Sem fallback GET ou CORS.
- Desabilitada por padrão. `QA_BANCO_MODO=consulta-editorial-qa-privada` é opt-in do operador que autoriza **explicitamente os dois titulares QA configurados** para o acervo editorial daquela geração, e não qualquer aluno/titular de produção. A configuração de exemplo usa IDs fictícios e omite as credenciais e a origem reais. Não realizar deploy desse exemplo.
- `QA_BANCO_D1` é binding editorial dedicado, imutável e previamente selado. `QA_D1` é o banco de progresso e não é aceito como fallback. A configuração real deve confirmar IDs de bancos distintos, escopo do titular e autorização editorial antes de permitir corpus verdadeiro; esta prova usa apenas fixture inventada.
- Reusa a verificação Access e o método `current` da autoridade primária, com o titular/grant extraídos do mesmo pedido. O grant é verificado antes e depois da leitura assíncrona D1, com validade JWT revalidada. Não há novo cookie, geração, protocolo de login, provisionamento, escrita de progresso, treino ou pontuação.
- Resposta privada e sem cache; a ficha não contém letra de resposta nem solução. A resolução por ação explícita consulta apenas pai/alínea válidos e rótulos de autoridade atuais. Conteúdo de reservas, mídia BLOB, caminhos, fontes e detalhes de erro não são retornados. Mídia continua exclusiva do leitor SQLite local, sem fallback em PDF/URL.
- O import usa os dois módulos compartilhados em `servidor/`. A árvore completa do repositório, ou bundle previamente verificado, é necessária; não substituir o ZIP/pino anterior do Worker por apenas este index.

## Prova focal local

```sh
PREPARA_D1_TOOLCHAIN=/caminho/real/package.json node --test tests/banco-privado-access-workerd.qa.mjs
```

Requer Miniflare, esbuild e jose locais já instalados. O teste usa duas identidades JWT e concessões P-256 inventadas, terceiro titular excluído, JWKS interceptada, dois D1 exclusivamente sintéticos, consultas positivas, concessão alheia/ausente/revogada e origem errada negadas, revogação de A não afeta B, erro fechado antes da importação, nenhum dado real ou egress. O teste do catálogo não modifica os dados de progresso. O arquivo `wrangler.banco-qa.fixture.jsonc` é só uma configuração dummy (sem rotas, workers.dev, previews ou credenciais), não um passo de implantação.

Autorização hospedada, provisionamento, credenciais verdadeiras, mídia D1, integração do navegador de produção e acesso de estudantes continuam fora desta entrega. A versão QA anterior permanece recuperável; a mudança do blob exige nova geração explícita do pino da bancada Green antes de usá-la com esse Worker.
