# Revisão offline do Prepara

Na raiz de uma cópia completa e confiável do repositório, em Linux com Python 3.11+
e o diretório temporário fora do checkout, execute

```sh
python3 -B tests/revisao_offline.py
```

Para saída estruturada use `--json`. O processo termina com o mesmo código informado
no campo `saida`. O relatório mostra os resultados por módulo e omite os logs brutos.

| Código | Interpretação |
|---|---|
| 0 | Todas as bancadas executadas com êxito e sem omissões |
| 1 | Falha de teste, erro de execução ou contagem inválida, mesmo com outros bloqueios |
| 2 | Sem falhas nas bancadas executadas, com recurso ausente ou teste omitido |

`testes` soma os totais dos relatórios TAP e unittest, inclusive omissões.
`omitidos`, `todo` e `falhas_esperadas` ficam separados e tornam o resultado
parcial. `falharam`, `erros`, `cancelados` e `sucessos_inesperados` ou processo
com saída diferente de zero indicam falha. Cada grupo precisa de um resumo
final consistente. O TAP exige `tests`, `pass`, `fail`, `skipped`, `todo` e
`cancelled`. `suites` e `duration_ms` são metadados opcionais. Subtotais
anteriores ao plano final não se acumulam. Contadores desconhecidos, repetidos
ou inconsistentes invalidam a contagem. Processo interrompido por sinal é falha,
sem aceitar contagens do seu stdout. Uma bancada bloqueada não acrescenta
testes ao total. `bloqueios` conta módulos bloqueados.
Os scripts de navegador são informados à parte porque cada script pode conferir
vários cenários sem emitir contagem de casos. Um bloqueio coletivo de Chromium
indica a quantidade de scripts em `scripts_bloqueados`.

## Recursos locais

- Node.js 24+ com SQLite para os grupos de `tests/*.test.mjs`, incluindo catálogo,
  treino e redação. A descoberta Python cobre acervo unificado, Unicamp V3,
  legado, TRI e custódia sintética do Provão. Esta última requer PyMuPDF e Git.
- As bancadas Cloudflare usam pacotes já presentes nos respectivos
  `node_modules` de `tests/cloudflare`, `tests/cloudflare-identity` e
  `pesquisa/cloudflare-conta-*/`. Use as versões dos arquivos de lock. A identidade
  nativa reutiliza o runtime de `tests/cloudflare`. As duas transições em memória
  concatenam o controlador com a unidade da mesma versão.
- Playwright para Python e Chromium local. O runner tenta abrir e fechar o binário
  antes dos scripts. Para escolher um executável, use `--chromium /caminho/chromium`.
- O edital Enem 2026 é opcional. A busca padrão é `bases/conhecimento/enem/2026/edital.json`.
  Sem o JSON, o runner registra o bloqueio e o teste Node correspondente relata
  uma omissão. O arquivo de referência está descrito em `motor/retrato-edital.md`.
- O teste sintético do piloto V22 requer o pacote local com `dist/` e
  `SHA256SUMS`. Por padrão verifica `pesquisa/cloudflare-piloto-convidado-v22/`.
  Só o teste de transporte simulado é executado.

Se já tiver os dois materiais, use os caminhos locais, por exemplo

```sh
python3 -B tests/revisao_offline.py --edital /dados/edital.json --release /dados/piloto-v22 --json
```

O runner usa serviços de teste em loopback, HOME temporário, ambiente reduzido e
limite de cinco minutos por processo. Não instala pacotes, procura originais, usa
credenciais reais ou dispara publicação. Não é um sandbox para código desconhecido.
Para investigar uma falha, repita o arquivo indicado com `node --test` ou use
`python3 -B -m unittest discover -s pesquisa/acervo-unificado` para o acervo.

## Entradas e origem

Omitir uma opção de material permite o bloqueio se faltar o edital ou o diretório
`dist` padrão. Fornecer `--edital` ou `--release` torna o material obrigatório.
Caminhos com `..`, links simbólicos, tipo, tamanho ou SHA-256 divergentes geram
saída 1 antes das sondagens de dependências. A V22 exige manifesto fixado,
42 entradas na ordem e nos tamanhos previstos, com seus respectivos hashes,
sem arquivos extras em `dist`. Só as cópias validadas seguem para os testes.
A pasta de release pode conter notas fora de `dist`, ignoradas pelo runner.

`origem.head` vem de Git na própria raiz e vale `null` se não for verificável.
O commit não garante uma árvore limpa. `arquivos` e `por_raiz` descrevem o
inventário local de .py, .js, .mjs, .html, .css e package.json em tests, pesquisa,
motor, servidor, prepara e bases. `sha256` agrega, na ordem dessas raízes, em
profundidade com arquivos e subdiretórios ordenados, caminho relativo UTF-8,
byte nulo e digest SHA-256 binário de cada arquivo. O inventário exclui as
dependências. Links em fontes ou testes interrompem a execução. Cada arquivo
selecionado por discovery deve corresponder a um arquivo regular único no
inventário, contido na pasta e no padrão de descoberta; divergências são
recusadas antes dos subprocessos. Em node_modules
só são aceitos links resolvidos dentro do próprio diretório de dependências.

Use ferramentas locais confiáveis. Python usa `sys.executable`. Node, Git e
a busca por chromium e google-chrome usam apenas entradas absolutas de PATH
fora do checkout. Use `--chromium` com caminho absoluto confiável. O ambiente
dos filhos limita-se a PATH, HOME e TMPDIR em diretório temporário,
CI, métricas Wrangler desligadas, Git sem prompt, sem busca tardia ou configuração
de sistema, cache local do Playwright quando presente e variáveis PREPARA
específicas das entradas ou navegador. Use uma cópia estável e isolada de rede.
O runner não isola imports, ferramentas ou processos maliciosos do sistema.

## Contraprovas sintéticas

Na raiz, execute `python3 -B -m doctest -v tests/REVISAO-OFFLINE.md`.
Os exemplos não instalam ferramentas nem precisam de Node.

```pycon
>>> import runpy, tempfile, shutil, os, subprocess, sys, json
>>> from pathlib import Path
>>> m = runpy.run_path('tests/revisao_offline.py')
>>> contar, estado = m['contagem'], m['situacao']
>>> def rejeita(tipo, texto):
...     try:
...         contar(tipo, texto)
...     except ValueError:
...         return
...     raise AssertionError('resumo aceito indevidamente')
>>> tap = '# tests 4\n# suites 0\n# pass 1\n# fail 0\n# cancelled 1\n# skipped 1\n# todo 1\n# duration_ms 2.3'
>>> c = contar('node', '# pass 91\n# tests 91\n1..4\n' + tap)
>>> assert (c['passaram'], c['cancelados'], c['omitidos'], c['todo'], estado(c, 0)) == (1,1,1,1,'FALHA')
>>> for linha in ('tests 4', 'pass 1', 'fail 0', 'cancelled 1', 'skipped 1', 'todo 1'):
...     rejeita('node', tap.replace('# ' + linha + '\n', ''))
...     rejeita('node', tap + '\n# ' + linha)
>>> rejeita('node', tap.replace('pass 1', 'pass 2'))
>>> rejeita('node', tap + '\n# unknown 1')
>>> py = 'Ran 4 tests in 0.001s\n\n'
>>> c = contar('python', py + 'OK (skipped=1, expected failures=2)')
>>> assert (c['passaram'], c['omitidos'], c['falhas_esperadas'], estado(c, 0)) == (1,1,2,'PARCIAL')
>>> c = contar('python', py + 'FAILED (failures=1, errors=1, unexpected successes=1)')
>>> assert (c['passaram'], c['falharam'], c['erros'], c['sucessos_inesperados'], estado(c, 0)) == (1,1,1,1,'FALHA')
>>> for contadores in ('skipped=5', 'foo=1', 'skipped=1, skipped=1', 'errors=1'):
...     rejeita('python', py + 'OK (' + contadores + ')')
>>> def status(*estados):
...     return m['codigo_saida']([{'estado': x} for x in estados])
>>> assert status('OK') == 0 and status('OK', 'PARCIAL') == status('BLOQUEADO') == 2
>>> assert status('BLOQUEADO', 'FALHA') == status() == 1
>>> def falha(raiz, modulo, *args):
...     r = subprocess.run([sys.executable, '-B', 'tests/revisao_offline.py', '--json', *args],
...                        cwd=raiz, env={'PATH': os.devnull}, capture_output=True, check=False)
...     itens = json.loads(r.stdout)['modulos']
...     assert r.returncode == 1 and any(i['modulo'] == modulo and i['estado'] == 'FALHA' for i in itens)
...     assert all(i['modulo'] in ('origem', 'edital', 'release') for i in itens)
>>> with tempfile.TemporaryDirectory() as tmp:
...     raiz = Path(tmp)/'repo'
...     for d in ('tests','pesquisa','motor','servidor','prepara','bases'):
...         (raiz/d).mkdir(parents=True)
...     _ = shutil.copy('tests/revisao_offline.py', raiz/'tests')
...     for nome in ('edital', 'release'):
...         falha(raiz, nome, '--'+nome, 'ausente')
...         falha(raiz, nome, '--'+nome, 'tests/../bases')
...     _ = (raiz/'x').write_bytes(bytes(m['EDITAL'][0]))
...     falha(raiz, 'edital', '--edital', 'x')
...     _ = (raiz/'bases/SHA256SUMS').write_bytes(bytes(m['MANIFESTO'][0]))
...     falha(raiz, 'release', '--release', 'bases')
...     for link, fonte in (('tests/x.test.mjs', 'x'), ('pesquisa/testes', 'bases')):
...         externo = Path(tmp)/fonte
...         if fonte == 'x':
...             _ = (raiz/fonte).rename(externo)
...         else:
...             externo.mkdir()
...         (raiz/link).symlink_to(externo)
...         falha(raiz, 'origem')
...         (raiz/link).unlink()
>>> from unittest.mock import patch
>>> from hashlib import sha256
>>> def pino(b):
...     return len(b), sha256(b).hexdigest()
>>> def troca_rejeitada(src, dst):
...     try:
...         m['validar_release'](src, dst)
...     except (ValueError, OSError):
...         return
...     raise AssertionError('entrada inválida aceita')
>>> with tempfile.TemporaryDirectory() as tmp:
...     src, dst = Path(tmp)/'src', Path(tmp)/'dst'
...     (src/'dist').mkdir(parents=True)
...     arq = src/'dist/item'
...     manifesto = (pino(b'abc')[1] + '  dist/item\n').encode()
...     _ = (src/'SHA256SUMS').write_bytes(manifesto)
...     with patch.dict(m['validar_release'].__globals__, MANIFESTO=pino(manifesto), TAMANHOS=(3,)):
...         _ = arq.write_bytes(b'abc')
...         m['validar_release'](src, dst)
...         assert (dst/'dist/item').read_bytes() == b'abc'
...         for dados in (b'ab', b'abd'):
...             _ = arq.write_bytes(dados)
...             troca_rejeitada(src, dst)
...         arq.unlink()
...         troca_rejeitada(src, dst)
...         arq.symlink_to(dst/'dist/item')
...         troca_rejeitada(src, dst)

```
