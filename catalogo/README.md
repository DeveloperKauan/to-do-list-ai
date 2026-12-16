# Catálogo de questões do Prepara

Somente servidor local (Node 24.2+), sem dependências. A prévia Netlify continua lendo a demo; nada desta pasta nem de tests/ é publicado. Os exemplos são **inteiramente fictícios**: links de portais apenas para testar a validação, não são evidências de prova ou revisão.

    node --test tests/*.test.mjs
    node catalogo/http.mjs tests/fixtures/catalogo.json
    curl 'http://127.0.0.1:8787/v1/catalog?q=funcao&prova=ENEM&prova=Fuvest&anoAplicacao=2025&anoAplicacao=2026&limite=1'

A consulta retorna dois IDs no total. Repita os parâmetros e acrescente cursor=1 para buscar o segundo. Cursor é deslocamento em lote imutável; reinicie ao mudar o lote ou a consulta. Limite 1–100 (20 por padrão). Só use no loopback. Este corte do GET /v1/catalog não inclui aulas, login, estatística nem persistência.

Filtros: prova, edicao, anoAplicacao, fase, serie, dia, tipo, origem, idioma, aplicacao, caderno, dificuldade, correcao, resolucao, classificacao, disciplina, assunto, habilidade. Repita a chave para aceitar qualquer dos valores. Campos diferentes devem coincidir **na mesma ocorrência e na mesma trilha**. q pesquisa todas as palavras nos metadados, sem acentos e sem distinção de caixa. Anuladas ficam fora da busca, das facetas e de todos os cadernos do mesmo ID. Guarde a anulação confirmada como registro técnico privado. Ausência não pontua. Cada opção conta IDs distintos após aplicar todos os demais filtros e q. Não some contagens: uma questão pode mobilizar várias habilidades. A consulta é linear no lote, sem necessidade de servidor de índices para o piloto.

## Entrada privada (JSON de ocorrências)

- Veja tests/fixtures/catalogo.json. Usar somente registros liberados (publicado=true e permissao=metadados); isso não autoriza cópia de enunciados, imagens ou soluções. Validar manualmente a destinação de url (caderno, nunca gabarito), créditos, direitos e host antes de marcar. Nunca incluir tokens ou dados de aluno.
- id identifica conteúdo validado; ocorrencia é única por aplicação/caderno/idioma/número/subitem. Não agrupar por número, cor ou similaridade automática. Conservar uma versão ativa por ID no lote e manter versões antigas privadas para histórico. Inglês e espanhol são itens diferentes. edicao corresponde ao rótulo da banca, anoAplicacao ao calendário real. Registrar número como texto, inclusive subitem.
- trilhas: a primeira é principal; cada uma descreve disciplina → assunto → habilidade. Sem classificação, usar [] e pendente; para hipótese usar sugerida, para revisada exigir revisorClassificacao. Não estimar dificuldade sem validação.
- correcao: oficial (objetiva exige gabarito A–E da ocorrência), anulada ou pendente. Registrar fonteCorrecao nos dois primeiros casos. Provisória fica pendente. resolucao: pendente ou revisada (solucao e revisor privados). A busca não expõe chaves, respostas ou explicações. avaliar pressupõe entrada validada e tentativa já autorizada e persistida. Anuladas, pendentes e discursivas não viram erro. A API de tentativas ainda não está conectada.
