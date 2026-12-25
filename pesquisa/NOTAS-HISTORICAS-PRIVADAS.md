# Notas históricas do Provão Paulista — importação privada

O banco offline recebe projeções estruturadas de fontes fornecidas e validadas pelo titular. Os valores não são reauditados: a ferramenta confere o formato, a identificação da fonte, a consistência da importação, a separação de classes e a repetição sem duplicar por fonte/revisão/aba/linha. Não trata registros de aprovados como nota de corte oficial nem infere que linhas de fontes diferentes representem pessoas distintas.

Primeira importação privada (25/12/2026): três fontes, 448 registros não vazios, sendo 311 observações de pontuação e 137 referências sem nota. Ingresso 2025: 138 observações e 137 referências; ingresso 2026: 173 observações. As fontes de uma mesma edição não foram combinadas para gerar estatísticas nem deduplicadas por valor. A planilha de origem, dados individuais e banco preenchido não fazem parte do repositório.

## Uso offline

O módulo `pesquisa/notas-historicas-privadas.mjs` recebe pacotes `prepara.notas-historicas-privadas/1`. Cada pacote identifica fonte, revisão, prova e anos, mais registros com células formatadas/efetivas (somente colunas permitidas), dimensões e escala documentada ou desconhecida. O chamador autorizado produz uma projeção mínima; nenhum formulário bruto, anexo, nome, contato, identificador de aluno ou URL privada é entrada desejada.

Use Node 24, em pasta privada fora do checkout, criada com modo 0700. Exemplo com pacote já construído pelo operador:

```js
import { abrirNotasPrivadas, inspecionarPacoteNotasPrivadas } from './pesquisa/notas-historicas-privadas.mjs';
const banco = abrirNotasPrivadas(caminhoAbsolutoPrivado);
try {
  console.log(inspecionarPacoteNotasPrivadas(pacote));
  banco.importar(pacote);
  console.log(banco.resumo());
} finally {
  banco.fechar();
}
```

`node --test tests/notas-historicas-privadas.test.mjs` executa testes sintéticos, sem registros de estudantes. A ferramenta não expõe servidor, exportação, rota pública, busca ou estimativa. Antes de integrar ao produto: definir proteção por acesso/retenção, fonte e escala comparáveis, política de agregação com supressão de grupos pequenos e risco de reconstrução. Não publicar linhas individuais nem extremos únicos. Issue #11 permanece aberta.
