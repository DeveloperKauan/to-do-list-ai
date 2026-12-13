# Prepara

Cursinho digital independente para vestibulares, com diagnóstico por habilidade, aulas, questões comentadas, progresso e tutor demonstrativo.

## Executar localmente

```sh
python -m http.server 4173 --directory prepara
```

Abra http://localhost:4173/. Não é necessário instalar dependências ou compilar.

## Publicar no Netlify

Importe este repositório em um novo projeto e selecione a branch `main`. O `netlify.toml` publica `prepara/` na raiz do domínio, sem build. Para configuração manual: deixe o diretório base e o comando de build vazios e use `prepara` como diretório de publicação.

## Testes

```sh
node --test tests/prepara.test.mjs
```

Use Node.js 24. A versão atual é uma prévia de interface com dados demonstrativos; IA, banco real de questões e serviços de produção ainda não estão integrados. Consulte [PREPARA.md](PREPARA.md) para a arquitetura e próximos passos.

## Versão anterior

A To-Do List original está preservada na branch [`reserva-todo-list`](https://github.com/DeveloperKauan/to-do-list-ai/tree/reserva-todo-list). Se houver um deploy antigo ligado à `main`, troque sua branch de produção para `reserva-todo-list` (publicação na raiz, sem build) para continuar servindo a lista de tarefas.
