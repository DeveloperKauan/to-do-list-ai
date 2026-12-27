# Consulta documental por arquivos estáticos

Candidato isolado para Workers Static Assets, sem Worker de aplicação, tela, rota
HTTP de pesquisa ou alteração do piloto. A projeção documental é pública por
inteiro. Se a consulta exigir identidade ou autorização, este desenho não serve.

## Gerar e comparar

Na raiz do repositório, com Node.js 24, execute

```sh
node pesquisa/consulta-documental-estatica/gerar.mjs ../assets-documentais
node --test tests/consulta-documental-estatica.test.mjs
```

O gerador recusa pasta existente. A saída nova contém somente `catalogo.json`
e `consulta.mjs`. A fábrica existente valida os sete arquivos públicos por SHA-256.
O gerador confere o conjunto completo de 72 cadernos e 4.146 referências e o pino
dos bytes exatos da projeção antes de gravar. O teste compara o resultado com o
servidor Node real iniciado em loopback e encerrado no fim. Nenhuma rota de
tentativa integra os arquivos gerados.

## Contrato de uso futuro

Em página HTTPS na mesma origem, a integração autorizada poderá consumir o módulo
da pasta de saída. Exemplo de uso a partir de um módulo no mesmo diretório

```js
import {carregarConsulta} from './consulta.mjs';
const leitor = await carregarConsulta();
const pagina = leitor.buscar('prova=Unicamp&fase=2&dia=2&caderno=CET');
```

Carregue uma vez e use `buscar` com a query serializada de `/v1/catalog`. Nenhuma
busca é transmitida. `total` conta cadernos após os filtros de ocorrência. Use
`proximo` como cursor até ser nulo. As exceções trazem o código de erro do leitor.
`abrirConsulta(bytes)` recebe Uint8Array do mesmo JSON para leitura offline.
Apenas o SHA-256 fixado no módulo é aceito. A cópia verificada fica em memória.
A página recebe cópias dos resultados. O download inicial é integral mesmo quando
o filtro retorna uma só referência. Não há atualização de uma sessão já aberta.

O carregador verifica contexto seguro e mesma origem, omite credenciais na leitura
do JSON e rejeita redirecionamento. Isso não autentica ninguém. Cabe ao transporte
validar Host e Origin brutos, que o cliente de arquivos estáticos não controla.
O hash detecta mistura de versões e corrupção. Ele pressupõe um módulo confiável.
Os dois arquivos devem ser revisados e trocados juntos. Mudanças nos índices ou
nos filtros exigem rever os pinos e repetir a paridade com o servidor.

## Limites e aceite

A projeção atual ocupa 2.626.928 bytes e o módulo, 3.801 bytes. gzip local de cada
arquivo soma 160.217 bytes. A compressão de transporte e o custo em memória no
celular dependem do ambiente. O limite publicado para o Free é de 20.000 arquivos
e 25 MiB por arquivo. As leituras de Static Assets são gratuitas quando atendidas
diretamente. A busca no cliente evita depender dos 10 ms de CPU por requisição
de um Worker Free. Não há prova de tempo de execução na nuvem.

- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/

Somente a pasta gerada é candidata a servir arquivos. Não apontar para a árvore
de fontes nem para o pacote de revisão. Usar origem isolada sem sessão e sem
fallback para SPA ou Worker privado. Antes de liberar, confirmar em ambiente
autorizado o carregamento no navegador, os tipos MIME, a distribuição simultânea
do par, os erros para rotas ausentes e os limites do plano vigente.
