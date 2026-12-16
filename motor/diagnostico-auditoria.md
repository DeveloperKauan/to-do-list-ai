# Auditoria offline: aprendizagem e próximo passo

Base d636eb2. Casos inteiramente sintéticos. Verificam contagem, condições de apoio e encaminhamento do analista. **Não são notas, eficácia, retenção comprovada nem pilotagem com estudantes.**

| Caso | Decisão | Observado no laboratório |
|---|---|---|
| Duas ou três tentativas | Dois itens independentes: abstenção. Três: pode informar contagem da prática e orientar, não classificar o nível. | 2/2 → baixa evidência; 2/3 com último erro → explicar. |
| Acerto por chute/dica | Assistida, fora do numerador e denominador independentes. | Quatro envios, incluindo uma repetição e dois assistidos → 1/1 independente, não 4/4. |
| Outra cor do mesmo item | ID canônico já visto; não é transferência nem evidência nova. | A repetição não aumenta o denominador. |
| Matéria/habilidade homônimas | Sequência exige a trilha inteira; o adaptador do analista exige prova/edição/matriz/competência exatas. | Trilha de Física não é sugerida para Matemática. Resposta do diagnóstico com competência errada é recusada. |
| Revisão tardia | Item inédito, sem ajuda e em avaliação ≥72 h depois pode encerrar o **percurso local de revisão**. Não vira garantia. | Após 73 h, questão inédita → concluir; variante de um item visto → não concluir; com três tentativas independentes, a evidência posterior observada não é eficácia. |
| Simulado interrompido | Sem resposta não é erro. Questão exibida permanece conhecida, mesmo em outra cor ou sem tentativa registrada. | Antes, acertá-la no treino dava `aguardar` como se fosse primeira exposição. Depois, sugere item de transferência inédito. |

## Correção e fronteiras

A homologação guarda a primeira exposição por ID canônico e pelo recibo de treino ou a rodada que a mostrou. Um acerto posterior em item já exposto pode ter correção normalmente, mas leva `exposicaoInedita:false` ao motor privado. A sequência e o diagnóstico respeitam o sinal; abrir o mesmo item ou retomar a rodada não muda a primeira exposição. Nenhuma nova rota, coluna pessoal ou gravação persistente. O número de tentativas exigido e o intervalo experimental não mudaram.

Onde só há históricos legados, `exposicaoInedita` ausente conserva a deduplicação por IDs registrados, não certifica ineditismo. O tempo entre revisões usa eventos disponíveis na sessão, não atividades fora da plataforma. Não prova que um item foi lido, apenas que o servidor o exibiu. A evidência não cruza reinícios da homologação. O motor legado agrega pelo rótulo recebido: filtrar pela dimensão editorial exata antes de avaliar. Nos exemplos, o assistente rejeitou competência discordante; ele não verifica uma porta que devolva a etiqueta certa por cima de registros misturados.

Antes de avaliar eficácia: congele o baseline atual; compare em ordem temporal usando a mesma população/autorização, exposições reconhecidas, itens posteriores distintos e sem ajuda, janela e definição de oportunidade fixadas. Reporte cobertura e abstenção junto a erro/calibração ou teste de retenção definido previamente, com incerteza. Não escolha modelo pela tabela acima.

```sh
node --test tests/auditoria-diagnostico.test.mjs
node --test tests/*.test.mjs
```
