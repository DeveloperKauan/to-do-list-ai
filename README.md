# Prepara

Cursinho digital independente para vestibulares, com diagnóstico por habilidade, aulas, questões comentadas, progresso e tutor demonstrativo.

## Espaço de estudo

Cinco áreas: Hoje (com um próximo passo sugerido), Planejar, Estudar, Praticar e Revisar. Há primeiro acesso em três passos (vestibular, certificação ou estudo geral), cronograma, tarefas, cronômetro, checklist, matérias, cursos, fórmulas, leituras, mais cobrados, simulados, redação, caderno de erros, cartões com repetição espaçada, temas e cópia de segurança.

Tudo o que o aluno registra fica em `localStorage` (`prepara:estudos:1`). Não há conta, sincronização nem correção por IA. O código está em `prepara/estudos.js` (dados e regras), `prepara/catalogo.js` (listas iniciais) e `prepara/v-*.js` (telas).

## Executar localmente

```sh
python -m http.server 4173 --directory prepara
```

Abra http://localhost:4173/. Não é necessário instalar dependências ou compilar.

## Publicar no Netlify

Importe este repositório em um novo projeto e selecione a branch `main`. O `netlify.toml` publica `prepara/` na raiz do domínio, sem build. Para configuração manual: deixe o diretório base e o comando de build vazios e use `prepara` como diretório de publicação.

## Testes

```sh
node --test tests/*.test.mjs
```

Use Node.js 24. A versão atual é uma prévia de interface com dados demonstrativos; IA, banco real de questões e serviços de produção ainda não estão integrados. Consulte [PREPARA.md](PREPARA.md) para a arquitetura e próximos passos.

## Versão anterior

A To-Do List original está preservada na branch [`reserva-todo-list`](https://github.com/DeveloperKauan/to-do-list-ai/tree/reserva-todo-list). Se houver um deploy antigo ligado à `main`, troque sua branch de produção para `reserva-todo-list` (publicação na raiz, sem build) para continuar servindo a lista de tarefas.
