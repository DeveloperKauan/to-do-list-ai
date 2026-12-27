# Consulta privada de Unicamp F1 — histórico 2018–22

Este leitor é uma biblioteca Python de consulta offline aos snapshots HOLD. Não inclui API, autenticação, usuário real, tentativa, correção automática, TRI, ativação ou publicação. A flag private é uma defesa explícita adicional, não credencial. O chamador autenticado precisa resolver a autoridade local confiável, aprovada previamente; nunca derive um manifesto de arquivo não confiável ou de parâmetros HTTP.

O manifesto prepara.unicamp.legado.authority/1 inclui scope PRIVATE_HOLD_ONLY, slot, geracao, profile, SHA-256, tamanho, cardinalidades e partição de estados, pinos de fonte e SHA de QA física GO_SNAPSHOT_EXATO. Esses valores são controlados pelo operador. Não se devolve manifesto, URL fonte, recibos internos, SHA de payload ou bytes ao consumidor. File mode 0600, link único, sem symlink no arquivo, tamanho e SHA antes do parse, SQLite em memória query-only, esquema canônico, FK, integridade e validações por linha. O digest é obrigatório mesmo quando a validação estrutural isolada passa.

    with LeitorLegado(snapshot, manifest_confiavel,
                      slot_esperado="2021-2022-dias",
                      geracao_esperada="2021-2022-dias-v2-eg8-qz45",
                      modo_privado=True) as leitor:
        metadados = leitor.listar_apoios(edicao=2021, dia=2, caderno="QZ")

Gerações explícitas: 2018-qx-v1, 2019-qx-v1, 2020-qx-v1, 2021-2022-dias-v1, 2021-2022-dias-v2-eg8-qz45. As duas últimas são gerações do mesmo slot lógico; nunca somar as duas. Caderno designa par de folha documentado, sem inferir equivalência das variantes. D1 EG e D2 QZ são provas diferentes. Q45 D2 é apoio somente de espelho, sem primária nominal. Q60 2019 é anulação sinalizada em espelho, não promoção primária. Condicionais são leitura explicativa, não questão selecionável ou corrigida.

## Interface

- resumo(): cardinalidades e prova/área/dia/par.
- listar_apoios(), listar_documental(), listar_condicionais(): filtros opcionais edicao, fase, dia, caderno, tema, busca, estado, limite (1–100), offset; resultado items, total, limite, offset. Fase/edição/dia são ints; caderno par exato; estados fora do método são recusados. Busca em metadados e representação factual, nunca em solução, dica ou fonte.
- abrir_apoio(id): enunciado factual, alternativas representadas, como começar e duas dicas; contexto factual quando vinculado. Não entrega a resolução nem observação editorial potencialmente reveladora.
- abrir_resolucao(id, confirmar_spoiler=True): solução autoral completa e erro comum, com aviso de spoiler; não equivale a chave operacional.
- abrir_condicional(id, confirmar_spoiler=False): leitura sem opções; confirmação explícita abre explicação condicional completa.
- tentar/pontuar/corrigir/ativar/publicar: sempre recusam; nenhum writer.
- close(): termina a consulta local.

O leitor valida os campos mínimos de conteúdo e rejeita localizadores privados/URLs reconhecidos em textos retornáveis. Isso não é garantia geral de DLP para texto arbitrário. A autoridade de snapshot fixa é requisito de segurança; os pinos aprovados não devem ser escritos por usuários. O uso de parse de SQLite em memória não representa o ambiente de produção.

## Testes

python -B test_leitor_legado.py

As fixtures são sintéticas, com schema/identidades canônicas e conteúdo fictício. Os arquivos de autoridade reais, seus hashes, fontes, DB e ferramentas privadas de recuperação **não fazem parte** do pacote compartilhável.
