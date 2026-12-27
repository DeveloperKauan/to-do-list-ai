# Consulta documental da Unicamp

Adaptador local de leitura para o contrato `prepararLote` e `criarApi`. Importá-lo não inicia serviço. Não há cadastro no frontend, alteração de rotas ou armazenamento.

## O que existe no inventário

`bases/unicamp/consulta-2027-f1-q-y.json` registra um caderno Comvest da primeira fase do ingresso de 2027, aplicado em 2026, com 72 posições. O adaptador usa o ordinal como localizador documental de 1 a 72. O par publicado “Q e Y” é indivisível. A ficha não estabelece equivalência entre variantes, nem comprova enunciado, gabarito, páginas por item, estado de anulação, idioma ou classificação por posição. O código não acessa o PDF. A troca da ficha exige revisão do SHA-256 fixado, calculado com quebras LF.

`tipo: 'documental'`, `permissao: 'metadados'` e `publicado: true` identificam a consulta aos metadados já públicos. O adaptador recusa autorização de tentativa e avaliação. Não há exercício completo, resultado, solução ou pontuação. A fonte aceita subconjuntos para permitir o veto anterior aos filtros e rejeita linhas alteradas.

## Uso isolado

Na raiz da revisão, com Node 24, execute `node --test tests/unicamp-documental.test.mjs`. Exemplo em um módulo na raiz do projeto

```js
import {prepararLote} from './motor/integracao.mjs';
import {consultaUnicamp,rotaCatalogoUnicamp} from './servidor/unicamp-documental.mjs';
const {registros,fonte}=consultaUnicamp();
const lote=prepararLote(registros,fonte);
const pagina=lote.buscar({filtros:{prova:['Unicamp'],edicao:[2027],fase:[1],variante:['Q e Y']}});
const rota=rotaCatalogoUnicamp({edicao:2027,fase:1,variante:'Q e Y'});
```

O contrato HTTP usa `GET /v1/catalog?prova=Unicamp&edicao=2027&fase=1&caderno=Q+e+Y`. O parâmetro local `variante` vira `caderno` no construtor da rota. A API existente continua recusando `variante` diretamente. Use somente um nome por consulta. Omitir idioma preserva todas as ocorrências elegíveis, inclusive as sem informação. Filtrar por idioma exclui as que não o informam. Valores alternativos usam uma lista no adaptador e parâmetros repetidos no HTTP.

A origem e o link do caderno acompanham cada referência. O índice fica em `indiceOficial` no retorno da fábrica. A lista `trilhas` permanece vazia para a ficha pública. As etiquetas sintéticas têm classificação sugerida, com disciplina, assunto e habilidade filtrados na mesma trilha. Os exemplos de 2026 e F2 são exclusivos dos testes. Só a opção explícita `adicionaisSinteticos` adiciona essas linhas, identificadas como SINTETICA e com endereço reservado example.invalid.

Os testes usam a API real em loopback com identidade descartável e funções que falham se a API tocar o armazenamento. Não existe integração com conta, banco ou serviço hospedado. Mantenha o lote separado de fontes de treino.
