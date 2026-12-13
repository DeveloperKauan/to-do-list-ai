# Prepara | Passagem para o próximo executor

O Prepara é um cursinho digital independente para vestibulares. A primeira experiência deve responder a três perguntas do aluno. Onde estou errando? Como entendo essa ideia? Consigo aplicar o que aprendi em outra questão?

## Começar pelo front-end entregue

- Execute `python -m http.server 4173 --directory prepara` na raiz e abra [a página inicial](http://localhost:4173/). O front usa módulos ES e precisa de HTTP. Não há dependências de execução nem compilação.
- Rode `node --test tests/prepara.test.mjs` com Node 24. O arquivo `netlify.toml` configura a publicação estática da pasta `prepara/` na raiz do domínio. Importe a branch `main` em um projeto Netlify próprio, sem comando de build. A To-Do List original permanece na branch `reserva-todo-list`; se seu deploy antigo ainda acompanha `main`, altere a branch de produção dele antes de publicar. Não altere o Meu Provão.
- As URLs usam fragmentos. A landing é `#inicio`. A área do aluno começa em `#painel`. O caminho principal é `#diagnostico` → `#resultado` → `#aula/{id}` → `#questao/{id}`. Existem também `#aulas`, `#questoes`, `#redacao` e `#progresso`.
- A prévia tem exemplos locais, respostas guiadas do Miolo e indicações ordenadas pela última tentativa. Não há IA generativa, banco definitivo, inferência estatística, autenticação, pagamentos, telemetria ou sincronização. A seleção de vestibular registra uma preferência visual. Não use a prévia para avaliar estudantes.
- A sessão usa `sessionStorage` por padrão. A opção “Salvar neste navegador” move os dados para `localStorage`. O aluno pode apagá-los em Progresso. A chave exclusiva é `prepara:preview:1`. Descarte esses exemplos na migração para produção, sem enviá-los ao servidor.

| Arquivo em `prepara/` | Responsabilidade | Próxima intervenção |
| --- | --- | --- |
| `ui.js`, `style.css`, `assets/` | Marca, landing, navegação e movimento | Preservar o Miolo, fontes locais, contraste, toque e redução de movimento |
| `app.js` | Rotas, eventos, foco e retomada | Introduzir um cliente assíncrono, cancelar ações obsoletas e tratar espera, erro e reconexão |
| `workspace.js` | Painel, aulas, questões, caderno, redação e progresso | Paginar consultas e ligar os filtros aos dados do servidor |
| `practice.js`, `report.js` | Prática, correção, tutor e relatório da rodada | Separar o enunciado público da correção e do contexto privado da IA |
| `demo.js`, `state.js` | Exemplos e estados de interface | Substituir pelo contrato abaixo. Remover gabaritos do pacote público |

## 1. Conteúdo e contrato de dados

Primeiro entregue um corte vertical de uma disciplina, com duas habilidades e mais de uma questão inédita por habilidade. Só amplie após verificar o percurso completo. Registre a origem, a permissão de uso, a edição, a revisão docente e a versão de cada item. Preveja itens anulados e pedidos de correção. Nunca reutilize os exemplos de interface como um banco validado.

| Recurso proposto | Entrada e saída mínimas |
| --- | --- |
| `GET /v1/catalog` | Objetivo, matéria, habilidade, dificuldade, busca e cursor. Retorna aulas e itens publicados, sem solução |
| `POST /v1/diagnostics` | Objetivo e sessão. Retorna identificador da rodada, posição, total previsto e primeira questão |
| `GET /v1/diagnostics/{id}` | Rodada do próprio aluno, incluindo retomada e tela de correção pendente |
| `POST /v1/attempts` | ID único da tentativa, rodada, versão do item, alternativa, dicas usadas e duração ativa. Retorna correção, justificativas por alternativa, aula vinculada e próximo item |
| `GET /v1/diagnostics/{id}/report` | Respostas e explicações congeladas na versão da rodada, mesmo após novas tentativas |
| `GET /v1/focus` | Prioridades com habilidade, motivo curto, quantidade de evidência, ação indicada e versão do modelo |
| `GET /v1/lessons/{id}` | Objetivo, explicação, exemplo resolvido, armadilha, materiais acessíveis e exercício de transferência |
| `POST /v1/tutor` | Modo, contexto autorizado, pergunta e conversa. Retorna resposta, referências ao conteúdo e ação sugerida |
| `POST /v1/essays/review` | Tema, texto e autorização explícita. Retorna comentários por trecho e pedido de reescrita |
| `GET /v1/me`, `PATCH /v1/me`, `DELETE /v1/me` | Identidade opcional, meta, preferências, sincronização e exclusão. Separar favoritos, notas e textos por aluno |

- Usar IDs estáveis de alternativas. Conferir a resposta no servidor e deduplicar por tentativa. A repetição de uma requisição após falha de conexão deve devolver a mesma correção sem registrar novo acerto.
- Renderizar texto recebido como texto. Para fórmulas, imagens e tabelas, usar formatos permitidos, descrição acessível e validação de URLs. Não interpolar conteúdo remoto nos modelos HTML atuais.
- Preservar o acesso sem cadastro até o primeiro resultado. Oferecer conta para continuar em outro aparelho. Explicar o que será salvo antes de migrar dados.

## 2. Diagnóstico e recomendação

1. Mapear cada questão a uma habilidade principal e a possíveis motivos de erro. Priorizar cobertura na primeira rodada. Ao faltar evidência, informar que ainda é preciso testar.
2. Começar com uma regra auditável e comparar com um modelo bayesiano de acompanhamento por habilidade. Registrar dificuldade, acerto sem ajuda, uso de dica, recência e repetição. Evitar que memorizar o mesmo item conte como domínio.
3. Após um erro, indicar explicação e exercício diferente sobre a mesma ideia. Mostrar ao aluno uma frase concreta, como “Você encontrou o desconto. Agora calcule o preço que sobra”. Separar a fotografia da rodada do progresso posterior.
4. Validar com alunos e itens separados entre treino e avaliação, respeitando a ordem temporal. Comparar calibração e erro de previsão com a regra simples. A métrica pedagógica principal é o acerto posterior **sem dica em uma questão inédita**. Não converter desempenho em probabilidade de aprovação.
5. Selecionar o próximo exercício levando em conta o vestibular escolhido, a cobertura da prova, a incerteza e os pontos fracos. Dar ao aluno a possibilidade de trocar de assunto. Calendário é uma função secundária.

## 3. Miolo e redação

- Implementar modos de dica, correção, explicação de aula e oficina de redação. Antes da tentativa, não enviar o gabarito ao navegador nem revelá-lo na conversa. Depois dela, recuperar a versão revisada do item e a justificativa da alternativa marcada.
- Adaptar o painel lateral atual para pergunta livre, respostas progressivas, cancelamento e nova tentativa. Se o serviço falhar, manter a explicação editorial disponível e identificar a origem da resposta.
- Na redação, solicitar autorização antes de enviar o texto. Dar devolutiva sobre tese, evidências e coesão, com trechos e uma ação de reescrita. Não apresentar nota oficial.
- Manter chaves e chamadas ao provedor no servidor. Definir limites por sessão, orçamento e tempo máximo. Tratar conteúdo do aluno como dado não confiável. Registrar avaliações úteis sem gravar conversas ou redações em analytics. Validar retenção e exclusão para público menor de idade antes do piloto.

## 4. Conversão e lançamento

- Medir a passagem entre início do diagnóstico, primeira resposta, conclusão, abertura da aula sugerida, exercício inédito, acerto independente e retorno em sete dias. Não coletar enunciados, respostas em texto livre ou identificadores desnecessários nos eventos.
- Exibir uma oferta de acompanhamento ou tutoria ampliada depois da primeira entrega de valor, quando houver benefício, preço, capacidade de atendimento e canal confirmados. Não bloquear a correção básica. Prever cancelamento e suporte antes de cobrar.
- Manter os avisos de prévia até ativar cada integração. Publicar o Prepara em endereço próprio com HTTPS. Só então encaminhar visitantes do Meu Provão para a landing, sem compartilhar notas ou dados pessoais pela URL.

## Critérios de aceite

- [ ] Um aluno novo consegue terminar uma rodada no celular, entender o principal erro e abrir a aula correspondente sem conta.
- [ ] Interrupção, recarga, resposta duplicada e perda de conexão não corrompem a rodada nem apagam rascunhos.
- [ ] Refazer um exercício atualiza o progresso e mantém o relatório original. Um exercício repetido não substitui o teste de transferência.
- [ ] O tutor respeita a etapa, aponta a fonte da explicação e admite ausência de informação. A correção básica funciona com o provedor indisponível.
- [ ] Busca, filtros, favoritos, notas e redação funcionam com catálogo real, estados vazios e falhas de rede.
- [ ] Revalidar teclado, leitor de tela, zoom, redução de movimento, Android e Safari no iPhone. Testar telas de 320 a 1440 px e conexão lenta.
- [ ] Confirmar isolamento de contas, exclusão de dados, limites de uso e ausência de segredos e gabaritos no cliente. Manter o aplicativo original disponível na branch `reserva-todo-list`.
