# Oficina local de escrita

A oficina propõe uma revisão, não uma nota. Não decide se a resposta está certa, não verifica fatos e não avalia domínio. O roteiro funciona sem conta, rede, modelo generativo ou persistência. Ainda não há endpoint nem uso na prévia.

## Contrato

- Passe o **registro privado do catálogo**, não uma ocorrência do resultado de busca nem metadados enviados pelo navegador. Ele identifica a proposta (tema ou subitem), a ocorrência exata e a versão. Uma questão anulada, objetiva, inédita ainda não liberada ou de gênero incompatível não entra.
- Use `versaoRubrica: 'discursiva-1'` para `tipo: 'discursiva'` e `'argumentativa-1'` para `tipo: 'redação'` ou `'redacao'` com `genero: 'dissertativo-argumentativo'` conferido pela curadoria. Outra proposta, como carta, exige rubrica própria. Alterações de critérios exigem outra versão.
- `espelhoOficial` é nulo por padrão. Só sinalize `espelhoVerificado: true` no registro após confirmar que `fonteCorrecao` é o espelho da ocorrência, com `correcao: 'oficial'`. Mesmo assim a devolutiva do Prepara continua pedagógica. A fonte não é consultada automaticamente.
- A aplicação deve pedir consentimento antes do envio **de cada versão**, confirmar a titularidade dos textos e limitar o tamanho do corpo. Não coloque texto, seleções ou identificadores de estudante em URLs, telemetria ou logs. Os exemplos aqui e nos testes são fictícios.

```js
import {criarOficina} from './motor/rubrica.mjs';
import {dados, fonte} from './tests/fonte-ficticia.mjs'; // só neste exemplo
const {revisarTexto, acompanharReescrita} = criarOficina(fonte);

const item = dados.find(r => r.tipo === 'discursiva');
const {id, versao, ocorrencia} = item;
const base = {id, versao, ocorrencia, versaoRubrica: 'discursiva-1'};
const antes = {...base, autorizado:true, texto:'1/2'};
const {objetivo} = revisarTexto(item, antes); // justificativa
const depois = {...base, autorizado:true, texto:'Dois de quatro casos equiprováveis: 1/2.',
  marcacoes:[{criterio:'justificativa', inicio:0, trecho:'Dois de quatro casos equiprováveis', estado:'localizei'}]};
const {retomada} = acompanharReescrita(item, antes, depois); // trecho_original_presente: o valor 1/2 continua lá
```

Uma faixa é um intervalo UTF-16 de início inclusivo e fim exclusivo, sobre o valor **exato** enviado. A interface usa `texto.slice(inicio, fim)` e exibe como texto, nunca HTML. Faixa nula significa que não há trecho sugerido. As posições do roteiro são sugestões de leitura, não rótulos previstos. O aluno pode marcar um trecho por critério e indicar `rever` ou `localizei`. Marcação antiga não deve ser reutilizada em outra versão.

A meta prioriza o pedido explícito de revisão, depois um sinal verificável, depois um critério sem marcação. Se o aluno já localizou todos, não se inventa outro problema. Na reescrita, a presença literal do trecho anterior pode refletir outra ocorrência igual: compare as faixas e releia. Mudar o trecho ou localizá-lo por conta própria nunca conta como acerto no diagnóstico.

Verificação: `node --test tests/rubrica.test.mjs` (Node 24).
