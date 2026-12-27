# Catálogo documental local

Na raiz do repositório com Node.js 24, execute

```sh
node servidor/consulta-documental-local.mjs
```

O comando imprime uma única origem HTTP com 127.0.0.1 e a porta atribuída pelo sistema.
Use Ctrl+C para encerrar. Em outro terminal, informe essa origem sem barra final.

```sh
read -r ORIGEM
curl -fsS "$ORIGEM/health"
curl -fsS "$ORIGEM/v1/catalog?prova=Unicamp&fase=2&dia=2&caderno=CET"
curl -fsS "$ORIGEM/v1/catalog?limite=30&cursor=0"
```

O campo `total` conta cadernos. O campo `proximo` fornece o próximo cursor até chegar
a `null`. No lote verificado são 72 cadernos com 4.146 referências documentais.
O filtro CET acima retorna 18 posições de ingresso 2027 e 20 de 2025.
A falta de idioma continua explícita pela ausência do campo. Um filtro de idioma
só retorna referências que informam esse idioma.

## Limites da bancada

- A fábrica fixa lê os dois índices públicos de `prepara/` e as cinco fichas de
  `bases/unicamp/`. Os leitores conferem os hashes antes da escuta. Nenhum PDF é lido.
- Somente `GET /health` e `GET /v1/catalog` estão disponíveis. A segunda rota delega
  diretamente o pedido ao servidor de `criarApi`, que permanece sem porta própria.
  O parser, os filtros e a projeção são os mesmos de `servidor/api.mjs`.
- Não envie cookies, credenciais ou dados pessoais. O comando dispensa login e banco.
  A API exige um buffer de 32 bytes criado em memória a cada execução. Não é emitido
  token nem há caminho para usar esse buffer em uma operação privada. As funções de
  autenticação e armazenamento lançam erro se chamadas.
- Pedido inválido de catálogo retorna 400. Outra rota GET retorna 404. POST retorna
  405 antes de chamar a API. Não há arquivos estáticos, laboratório, correção ou score.

Para verificar o processo real em loopback, inclusive a paginação integral, execute

```sh
node --test tests/consulta-documental-local.test.mjs
```

## Integração futura após autorização de deploy

No ambiente Node autorizado, empacote os leitores, os módulos do motor e os sete
JSONs nas mesmas posições relativas. Monte `consultaDocumentalComposta()` antes de
sinalizar prontidão. Conecte somente o GET de catálogo ao transporte aprovado, com
a mesma restrição de rotas e dependências privadas indisponíveis. Mantenha a saúde
interna. Não exponha a porta da bancada. Revise origem, limites de tráfego e logs
antes da liberação. Repita a comparação integral e os vetos no ambiente de aceite.

O comando depende de HTTP e sistema de arquivos do Node. Um Worker exigirá transporte
e fornecimento local dos índices compatíveis com o runtime, com os mesmos hashes e
uma nova validação. Atualizações legítimas de acervo exigem revisão dos pinos nos
leitores e dos valores esperados no teste.
