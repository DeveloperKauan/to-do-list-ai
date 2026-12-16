# Conteúdo da semana piloto: contrato editorial

**Sem aula aprovada neste lote.** A estrutura vem do rascunho de oficina local: abertura, conceito, questão de sondagem, prática diferente e revisão reservada. O rascunho e suas respostas não são importados, e nenhum recibo de revisão ou direito foi emitido. Nada muda na produção ou no frontend.

## Preparar e liberar

1. **Escopo exato:** `{prova,edicao,matriz,versaoMatriz,competencia}`, com IDs neutros e versão da matriz declarada no cadastro. Nome de assunto não substitui competência nem mapeia outra edição. `semana` identifica a entrega; uma mudança nos textos, nas fontes ou nos itens exige nova versão do pacote. Manter o manifesto privado e íntegro, separado do aplicativo público.
2. **Pacote:** `{semana,escopo,versao,titulo,segundos,fontes,leitura,itens}`. `versao` crescente no mesmo escopo, `leitura:{abertura,conceito}` com blocos `{fonte,texto}` de texto simples. `itens:{sondagem,transferencia,revisao}` com três referências canônicas distintas `{id,versao,ocorrencia}`, ou `null` quando não houver. A referência a exercício não autoriza transcrever a prova. Não colocar solução da atividade ou texto da revisão reservada em `leitura`. O editor verifica isso: o esquema não deduz direitos, rigor didático ou se um parágrafo antecipa uma resposta.
3. **Fonte e atribuição:** cada entrada `{id,tipo,licenca,url,credito}`. `autoral/licenca-propria` exige direito de uso confirmado pela operação e URL nula. Só este tipo sustenta um bloco local. `externa/somente-link` exige URL oficial HTTPS canônica e crédito, sem copiar terceiros. Atualmente não há ingestão de referências externas para republicação, nem verificação de alcance dos links; essa conferência é obrigação anterior ao aceite de direitos. Campos de fonte não recebem nome de aluno. Exibir apenas créditos aprovados para exibição.
4. **Revisão e direito:** gerar `selarPacote(pacote)`; somente receber do operador autorizado `{sha256,publicarEm,revisao:{registro,em},direitos:{registro,em}}`. Os dois recibos distintos precisam corresponder à revisão editorial e ao direito de uso deste hash, com data anterior ou igual à liberação. São IDs opacos, não nomes nem afirmação de revisão docente. SHA-256 vincula o conteúdo, **não comprova** que as decisões ocorreram: manter a evidência e a aprovação humanas fora do app. Sem os dois recibos íntegros, não oferecer aula.
5. **Atualizar/corrigir:** rascunho superior sem autorização não esconde a versão publicada. Cada consulta usa a maior versão autorizada na data editorial em São Paulo. Revogar por `{sha256,em}`: a última revista e revogada deixa o espaço indisponível, sem restaurar versão antiga por acidente. Publicar correção requer versão nova e outros recibos. A homologação usa foto imutável; para aplicar uma mudança, interromper a instância anterior e abrir outra com o inventário atualizado.

## Leitura e prática

`criarConteudo({competencias,pacotes,liberacoes,revogados,acervo,vinculos})` é puro e efêmero. No HTTP de homologação, injete apenas `editorial={competencias,pacotes,liberacoes,revogados,vinculos}`. A própria sessão fornece `acervo` do lote atual. Não adicionar rota para editar, aprovar ou publicar.

- `POST /v1/local/estudo/aula` recebe só `{semana,escopo}` do titular autenticado em loopback. Nenhuma aba precisa enviar nota, nome, ID escolar ou identidade de revisor. Proíbe leitura de apoio durante avaliação em aberto.
- `consultar` devolve `sem_conteudo` sem revelar rascunhos/pareceres ou `disponivel` com DTO de leitura sem alternativas, gabarito, recibos editoriais ou referências à revisão. `sem_pratica_disponivel` não impede ler a aula liberada. `referencias_elegiveis` significa que as três referências foram verificadas, não que o exercício está conectado na interface.
- A prática exige `vinculos:[{escopo,ref}]` revisados, correspondência exata de prova, edição e versão de cada item no lote, objetiva, correção oficial e classificação e resolução revisadas. Anulações e retirada de autorização pelo lote ativo impedem vinculá-la. Nenhum acerto é inferido de uma leitura.
- `obterReferencia` é exclusivo do motor. Revalida versão, etapa e exposições canônicas. A etapa e o histórico devem vir do servidor: a função não autoriza o aluno a escolher `revisao`; não chamar direto de uma rota. O próximo lote poderá ligar esse ponto à transição para uma questão inédita já liberada, sem dar acesso antecipado ao item reservado.
- Remover rascunhos do improvável diretório público não basta: nenhum pacote aprovado deve ir para `prepara/` enquanto o recorte mistura leitura e itens reservados. Sem token público, sem envio de notas, sem coleta.

```sh
node --test tests/conteudo*.test.mjs
node --test tests/*.test.mjs
```

Os conteúdos que passam nos testes são sintéticos e exclusivos de `tests/`. Para liberar a primeira semana real: designar revisores de conteúdo e direitos, registrar as decisões com artefato imutável e vincular três questões efetivamente aptas ao escopo publicado. A identidade visual não é pré-requisito deste contrato.
