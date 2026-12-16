# Simulados do Prepara

Composição local no servidor, sem endpoint, gravação, cronômetro ou publicação na prévia.
O resultado traz referências para recuperar o caderno autorizado, não permissão de
reproduzir seu conteúdo. Não inclui solução, gabarito, dicas nem o perfil do aluno.

```js
import {criarSimulador} from './motor/simulado.mjs';

// fonte = adaptador privado, conforme integracao.md.
const {montarSimulado, permissoesDoItem} = criarSimulador(fonte);
// lote = inventário privado completo, não o resultado paginado de uma busca.
const rodada = montarSimulado(lote, {
  modo:'avaliacao', segundos:1500, quantidade:3, semente:'rodada-17',
  vistosAntes:[], anuladas:[],
  termo:'', filtros:{prova:['ENEM','Fuvest'], anoAplicacao:[2025,2026], tipo:['objetiva']},
  distribuicao:[
    {habilidade:'Ler gráficos', quantidade:2},
    {habilidade:'Contar casos', quantidade:1}
  ]
});

if (rodada.estado === 'pronto') {
  const item = rodada.itens[0];
  const permissoes = permissoesDoItem(rodada,item,{
    registros:lote, encerrado:false, tentativa:null
  });
  // Conferir exibir antes de recuperar a questão. Em avaliação, dica e corrigir
  // serão false nesse momento. Sem dados suficientes não existe prova parcial.
}
```

## Montagem

- Usar o contrato de ocorrências do catálogo e adicionar `segundos` (estimativa
  editorial inteira por ocorrência). Informar o histórico completo de exposições
  do aluno em `vistosAntes`, por ID canônico, incluindo versões antigas e outros
  cadernos. `[]` significa que ainda não viu nenhuma questão. Informar anulações
  por ID em `anuladas` quando estiverem em inventário à parte. Basta uma variante
  anulada no lote, mesmo não publicada, para bloquear o ID inteiro.
- `modo`, `segundos` (1–86400), `quantidade` (1–300) e `vistosAntes` são obrigatórios.
  As demais opções são facultativas. Não use identificadores pessoais na semente.
  A mesma semente com o mesmo lote, histórico e opções produz a mesma seleção,
  sem depender da ordem dos registros. Outra semente não garante itens inéditos:
  para isso, atualizar o histórico. Conservar a seleção e a versão para retomada.
- `filtros` e `termo` seguem o catálogo, inclusive a distinção entre `edicao` e
  `anoAplicacao`. Com distribuição explícita, cada cota corresponde à habilidade
  **principal** e a consulta deve combinar nessa mesma trilha. As quantidades
  devem somar o total. Sem cotas, a busca também aceita trilhas secundárias.
  Variantes em desacordo sobre a habilidade principal ficam de fora. A presença
  de uma questão interdisciplinar não isola a causa do erro.
- Só entram ocorrências com classificação revisada, publicadas e liberadas para
  metadados. Objetivas exigem correção oficial e resolução revisada. Somente em
  treino são aceitas discursivas com `versaoRubrica:'discursiva-1'` e redações
  com `genero:'dissertativo-argumentativo'` e `versaoRubrica:'argumentativa-1'`.
  Encaminhar essas produções à oficina com consentimento, nunca à pontuação.
- A variante mais curta elegível representa cada ID. A seleção reserva o menor
  tempo viável das vagas restantes antes de escolher um item pelo sorteio.
  É uma heurística reproduzível, não uma amostra uniforme ou previsão de tempo
  individual. `segundosEstimados` é a soma das estimativas dos itens escolhidos.
  Se faltar acervo, mostrar `faltas` por habilidade e propor ampliar a busca;
  se faltar tempo, oferecer `segundosMinimos`. Nenhum filtro é relaxado sozinho.
  Parâmetros inválidos geram TypeError, não ausência de acervo.

## Liberação

Usar sempre a rodada privada congelada, o lote vigente e o estado confiável do
servidor. Confirmar titularidade e vínculo da tentativa com a rodada fora do
módulo. `tentativa` é nula ou um recibo persistido com `tentativaId`, `id`,
`versao`, `ocorrencia` e, se aplicável, `versaoRubrica`. Nova anulação ou item
retirado revoga a exibição e a correção. Não substituir a versão em silêncio.

- Treino: dica só antes da resposta; devolutiva só após tentativa persistida.
- Avaliação: nenhuma dica; devolutiva só de item respondido e após encerramento.
- A aplicação precisa consultar essas permissões antes de exibir, chamar o tutor
  ou corrigir. Este módulo não oferece uma barreira de autenticação, não pontua
  e não infere aprendizagem. O tempo real e o encerramento cabem à aplicação.

Testes exclusivamente sintéticos: `node --test tests/simulado.test.mjs` com Node 24.
