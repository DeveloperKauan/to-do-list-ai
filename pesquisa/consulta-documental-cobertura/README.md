# Cobertura documental agregada Unicamp F2 (V3)

Candidato separado da consulta documental de ocorrências. Um balanço do acervo, não um banco de questões liberadas. Os dez recortes de ingresso 2018–2027 são da F2 dia 2 (COMUM, CET ou CBS segundo a edição), não a segunda fase integral.

- 198 posições nominais: 25 com QA pedagógica de escopo restrito, 4 visual HOLD, 36 factual HOLD e 133 reservas.
- 130 alíneas filhas das posições, não questões adicionais (50 + 8 + 72).
- Das 198 posições, 56 já coincidem com as três fichas públicas documentais F2 de 2025–27; 142 nominais das sete coortes de 2018–24 não têm referência na consulta documental vigente. Não somar 198 + 56, nem somar alíneas, gerações anteriores ou F1.
- Nenhuma autorização de treino, pontuação, correção ou publicação de exercício. QA de escopo não equivale a rubrica oficial ou literalidade.

## Gerar em pasta privada e separada

Na raiz do repositório, Node.js 24 (sem credenciais, servidor, fonte privada ou rede):

```sh
node pesquisa/consulta-documental-cobertura/gerar.mjs ../cobertura-documental-v3
node --test tests/consulta-documental-cobertura-v3.test.mjs
```

O gerador usa exclusivamente o manifesto V3 de `pesquisa/unicamp-cobertura/f2-2018-2027-revisao-v3.json` (SHA-256 `b0a13c9c0dd7e9ef433b6f135bec66db1ff05fb12233c2de23dd6629ec1de4eb`). Confere identidade, estados, contagens e fingerprint nominal; recusa versões antigas, coortes duplicadas e dados divergentes. Verifica a projeção vigente da consulta documental (72 cadernos/4.146 referências; Unicamp 5/200, F2 3/56) contra seu pino; reconciliador não cria ocorrências. Saem apenas `cobertura.json` e `consulta.mjs` em diretório novo 0700, arquivos 0600; diretório existente é recusado. A projeção JSON tem 4.086 bytes e SHA-256 `010f312b5f06b761acced614966bef47bb97e1397e5c4a7aeb8d4d441c5cae3d`.

Não transportar manifesto integral, hashes de bancos privados, caminhos, URLs, conteúdo, chave de prova, IDs por questão ou dados de pessoas. Nada disso faz parte dos assets. Não servir a pasta de fontes. Não substituir o par da consulta documental existente: o contrato, bytes e filtros de `catalogo.json` continuam inalterados.

## Consulta local de cobertura

```js
import {carregarCobertura} from './consulta.mjs';
const leitor = await carregarCobertura();
const resultado = leitor.buscarCobertura('prova=Unicamp&fase=2&dia=2&caderno=CET');
// 7 coortes, 144 pais, incluídas 38 referências documentais; 106 sem referência documental.
```

Os filtros aceitos são `prova`, `edicao` (ingresso), `anoAplicacao`, `fase`, `dia`, `caderno`, `cursor` e `limite`. Valores repetidos do mesmo filtro são OR, entre filtros são AND, sem duplicação. A resposta contém `totais` de todas as coortes filtradas e `coortes` da página, não ocorrências; `proximo` pagina coortes. Zero resultados significa "não coberto neste balanço", não inexistência de prova. Não se pode selecionar questões individuais, chaves, disciplinas ou estágios de correção por essa consulta.

`abrirCobertura(bytes)` verifica tamanho e SHA do JSON, cria cópia e devolve somente `buscarCobertura`. O mesmo hash deve acompanhar a versão do leitor; troca incompatível falha. `carregarCobertura()` exige contexto seguro e mesma origem, omite credenciais, recusa redirecionamento e MIME incorreto. Não há autenticação nem transmissão da pesquisa. Somente a dupla gerada, revisada e autorizada poderá futuramente ser servida numa origem isolada; não misturar arquivos com o catálogo ou frontend e não usar fallback privado. Nenhuma publicação, hosting ou integração com a interface faz parte deste candidato.
