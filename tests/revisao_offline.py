"""Revisão local do Prepara. Veja tests/REVISAO-OFFLINE.md."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile

ROOT = Path(__file__).absolute().parents[1]
PY = [sys.executable, '-B']
NODE = ['node', '--test-reporter=tap']
TRANS = Path('pesquisa/cloudflare-conta-transicao-fixture')
GUEST = Path('pesquisa/cloudflare-piloto-convidado-v22')
CAMPOS = ('testes', 'passaram', 'falharam', 'erros', 'cancelados', 'omitidos',
          'todo', 'falhas_esperadas', 'sucessos_inesperados')


def exigir(ok):
    if not ok:
        raise ValueError('contrato inválido')


def contagem(tipo, texto):
    c = dict.fromkeys(CAMPOS, 0)
    if tipo == 'node':
        # Só o bloco final do TAP. Planos e subtotais anteriores não são somados.
        bloco = []
        for linha in reversed(texto.rstrip().splitlines()):
            if not linha.startswith('# '):
                break
            bloco.append(linha)
        n = {}
        for linha in reversed(bloco):
            chave, valor = linha[2:].split()
            exigir(chave not in n)
            if chave == 'duration_ms':
                exigir(re.fullmatch(r'[0-9]+(?:\.[0-9]+)?', valor))
            else:
                exigir(re.fullmatch('[0-9]+', valor))
            n[chave] = valor
        nomes = {'tests': 'testes', 'pass': 'passaram', 'fail': 'falharam',
                 'skipped': 'omitidos', 'todo': 'todo', 'cancelled': 'cancelados'}
        exigir(set(n) - {'suites', 'duration_ms'} == set(nomes))
        for k, campo in nomes.items():
            c[campo] = int(n[k])
    elif tipo == 'python':
        m = re.search(r'^Ran ([0-9]+) tests? in [0-9]+(?:\.[0-9]+)?s\n\s*(OK|FAILED)(?: \(([^()\n]+)\))?\s*\Z', texto, re.M)
        exigir(m)
        c['testes'] = int(m[1])
        nomes = {'errors': 'erros', 'failures': 'falharam', 'skipped': 'omitidos',
                 'expected failures': 'falhas_esperadas', 'unexpected successes': 'sucessos_inesperados'}
        for par in m[3].split(', ') if m[3] else []:
            chave, valor = par.split('=')
            exigir(chave in nomes and re.fullmatch('[0-9]+', valor))
            c[nomes.pop(chave)] = int(valor)
        exigir((m[2] == 'FAILED') == bool(c['falharam'] + c['erros'] + c['sucessos_inesperados']))
        c['passaram'] = c['testes'] - sum(c[k] for k in CAMPOS[2:])
    else:
        raise ValueError('formato desconhecido')
    exigir(c['testes'] > 0 and c['passaram'] >= 0 and sum(c.values()) == 2 * c['testes'])
    return c


def situacao(c, rc):
    if rc or any(c[k] for k in ('falharam', 'erros', 'cancelados', 'sucessos_inesperados')):
        return 'FALHA'
    return 'OK' if c['passaram'] == c['testes'] else 'PARCIAL'


# Pinos públicos da edição. Tamanhos na ordem do SHA256SUMS selado da V22.
EDITAL = (13577, '77e25206954e3553b9d6b19d3b4dede9f8f3bfe041371b476e709727008018c3')
MANIFESTO = (3999, '99fc475a8d550320ec609b20c30157e88e97f137103ac8e45edb2bf71c018de6')
TAMANHOS = (442,2920,920,5227,25057,9635,4708,12190,2443,9318,3518,4475,2901,2564,3067,713,
            6568,9587,10104,8007,24606,4477,4534,10996,23016,3208,1814,17548,2884,3010,2857,
            4477,4534,10996,23016,3208,1814,17548,2884,27,27976,255)


def caminho(p):
    exigir('..' not in p.parts)
    p = p.absolute()
    for parte in (*reversed(p.parents), p):
        exigir(not parte.is_symlink())
    return p


def copiar_validado(src, destino, tamanho, digest):
    st = caminho(src).stat()
    exigir(stat.S_ISREG(st.st_mode) and st.st_size == tamanho)
    with src.open('rb') as f:
        dados = f.read(tamanho + 1)
    exigir(len(dados) == tamanho and sha256(dados).hexdigest() == digest)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(dados)
    return dados


def validar_release(src, destino):
    dados = copiar_validado(src/'SHA256SUMS', destino/'SHA256SUMS', *MANIFESTO)
    nomes = set()
    for linha, tamanho in zip(dados.decode('ascii').splitlines(), TAMANHOS, strict=True):
        digest, nome = linha.split('  ')
        exigir(nome == 'wrangler.jsonc' or nome.startswith('dist/'))
        exigir(nome not in nomes and '..' not in Path(nome).parts)
        nomes.add(nome)
        copiar_validado(src/nome, destino/nome, tamanho, digest)
    for arq in (src/'dist').rglob('*'):
        exigir(not arq.is_symlink() and (arq.is_dir() or arq.relative_to(src).as_posix() in nomes))


def verificar_deps(deps):
    for base, dirs, files in os.walk(deps, onerror=propagar):
        for item in dirs + files:
            p = Path(base)/item
            if p.is_symlink():
                exigir(p.resolve(strict=True).is_relative_to(deps))


def inventario(conhecidos=None):
    # Antes de discovery, das leituras de módulos e de qualquer processo filho.
    caminho(ROOT)
    h = sha256()
    contagens = {}
    deps = caminho(ROOT/'node_modules')
    if deps.exists():
        verificar_deps(deps)
    for raiz in ('tests', 'pesquisa', 'motor', 'servidor', 'prepara', 'bases'):
        contagens[raiz] = 0
        pasta = caminho(ROOT/raiz)
        exigir(pasta.is_dir())
        for base, dirs, files in os.walk(pasta, onerror=propagar):
            dirs.sort()
            for nome in dirs + files:
                exigir(not (Path(base)/nome).is_symlink())
            if 'node_modules' in dirs:
                verificar_deps(Path(base)/'node_modules')
                dirs.remove('node_modules')
            for nome in sorted(files):
                p = Path(base)/nome
                if p.suffix in ('.py', '.js', '.mjs', '.html', '.css') or nome == 'package.json':
                    exigir(p.is_file())
                    if conhecidos is not None:
                        conhecidos.add(p.relative_to(ROOT).as_posix())
                    h.update(p.relative_to(ROOT).as_posix().encode() + b'\0' + sha256(p.read_bytes()).digest())
                    contagens[raiz] += 1
    return {'head': None, 'arquivos': sum(contagens.values()), 'por_raiz': contagens, 'sha256': h.hexdigest()}


def coletar(pasta, padrao, conhecidos):
    # Vincula cada resultado de discovery ao inventário regular já conferido.
    base = caminho(ROOT/pasta)
    exigir(base.is_relative_to(ROOT))
    if not base.exists():
        return []
    exigir(base.is_dir())
    saida = []
    vistos = set()
    for f in sorted(pasta.glob(padrao)):
        p = caminho(ROOT/f)
        exigir(p.is_relative_to(base) and p.is_file())
        rel = p.relative_to(ROOT)
        exigir(rel.as_posix() in conhecidos and rel not in vistos)
        sub = p.relative_to(base)
        exigir(len(sub.parts) == len(Path(padrao).parts) and sub.match(padrao))
        vistos.add(rel)
        saida.append(rel)
    return saida


def propagar(erro):
    raise erro


def executar(cmd, env, cwd=Path('.'), entrada=None):
    with subprocess.Popen(cmd, cwd=cwd, env=env, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          text=True, errors='replace', start_new_session=True) as p:
        try:
            saida, _ = p.communicate(entrada, timeout=300)
            return p.returncode, saida
        except (subprocess.TimeoutExpired, KeyboardInterrupt):
            os.killpg(p.pid, signal.SIGKILL)
            raise


def revisar(args, env, origem):
    resultados = []

    def registrar(nome, estado, detalhe='', **dados):
        resultados.append(dict(modulo=nome, estado=estado, detalhe=detalhe, **dados))
        if not args.json:
            print(estado, nome, detalhe, flush=True)

    def rodar(nome, tipo, cmd, falta='', *, extra=None, **opcoes):
        if falta:
            registrar(nome, 'BLOQUEADO', falta)
            return
        try:
            rc, texto = executar(cmd, env | (extra or {}), **opcoes)
            if rc < 0:
                registrar(nome, 'FALHA', f'processo interrompido por sinal {-rc}', saida=rc)
                return
            if tipo == 'browser':
                registrar(nome, 'FALHA' if rc else 'OK', f'script, saída {rc}', saida=rc)
                return
            c = contagem(tipo, texto)
            estado = situacao(c, rc)
            detalhe = f"{c['passaram']}/{c['testes']} passaram"
            detalhe += ''.join(f', {k}={c[k]}' for k in CAMPOS[2:] if c[k])
            if estado == 'FALHA':
                locais = re.findall(r"location: '[^'\n]*/([\w.-]+\.(?:m?js):\d+):\d+'", texto)
                locais += re.findall(r'^(?:ERROR|FAIL): ([\w.]+)', texto, re.M)
                detalhe += ' | ' + (', '.join(dict.fromkeys(locais)) or f'saída {rc}')
            registrar(nome, estado, detalhe, saida=rc, **c)
        except (ValueError, KeyError):
            registrar(nome, 'FALHA', f'sem contagem válida, saída {rc}', saida=rc)
        except (OSError, subprocess.TimeoutExpired) as erro:
            registrar(nome, 'FALHA', type(erro).__name__)

    def disponivel(cmd):
        try:
            return executar(cmd, env)[0] == 0
        except (OSError, subprocess.TimeoutExpired):
            return False

    try:
        conhecidos = set()
        origem.update(inventario(conhecidos))
        testes_node = coletar(Path('tests'), '*.test.mjs', conhecidos)
        pacotes = coletar(Path('pesquisa'), 'cloudflare-conta-*/package.json', conhecidos)
        aceites = {pkg: coletar(pkg.parent/'tests', '*acceptance.mjs', conhecidos)
                   if (ROOT/pkg.parent/'tests').is_dir() else [] for pkg in pacotes}
        scripts = (coletar(Path('tests'), 'browser_*.py', conhecidos)
                   + coletar(TRANS, 'browser*.py', conhecidos))
    except (OSError, ValueError, RuntimeError):
        registrar('origem', 'FALHA', 'checkout incompleto ou caminho inseguro')
        return resultados

    tmp = Path(env['TMPDIR'])
    release = tmp/'v22'
    for nome, fornecido, padrao in (
        ('edital', args.edital, ROOT/'bases/conhecimento/enem/2026/edital.json'),
        ('release', args.release, ROOT/GUEST),
    ):
        try:
            p = caminho(fornecido or padrao)
            obrigatorio = p/'dist' if nome == 'release' else p
            if fornecido is None and not caminho(obrigatorio).exists():
                registrar(nome, 'BLOQUEADO', 'fixture documental opcional ausente')
            elif nome == 'release':
                validar_release(p, release)
            else:
                copiar_validado(p, tmp/'edital.json', *EDITAL)
                env['PREPARA_RETRATO_ENEM_2026'] = str(tmp/'edital.json')
        except (OSError, ValueError):
            registrar(nome, 'FALHA', 'origem, tamanho ou SHA-256 inválido')
    if any(x['estado'] == 'FALHA' for x in resultados):
        return resultados

    if (ROOT/'.git').exists() and shutil.which('git', path=env['PATH']):
        rc, git = executar(['git', 'rev-parse', '--show-toplevel', '--verify', 'HEAD^{commit}'], env)
        linhas = git.splitlines()
        if not rc and len(linhas) == 2 and linhas[0] == str(ROOT) and re.fullmatch('(?:[0-9a-f]{40}|[0-9a-f]{64})', linhas[1]):
            origem['head'] = linhas[1]
    node = '' if disponivel(['node', '-e', "require('node:sqlite');"
                             "process.exit(parseInt(process.versions.node)<24?1:0)"]) else 'Node 24+ com SQLite indisponível'
    grupos = {'acervo': [], 'treino': [], 'redacao': [], 'demais': []}
    for f in testes_node:
        grupo = ('acervo' if re.search('acervo|consulta|enem|provao|unicamp|inventario', f.name)
                 else 'redacao' if 'redacao' in f.name else
                 'treino' if re.search('treino|api-|plano|green', f.name) else 'demais')
        grupos[grupo].append(f)
    for grupo, files in grupos.items():
        if not files:
            registrar(grupo, 'FALHA', 'nenhum arquivo coletado')
            continue
        rodar(f'Node {grupo} ({len(files)} arquivos)', 'node',
              NODE + ['--test', '--test-concurrency=4', *files], node)

    def unidade(nome, pasta, padrao, falta='', **extra):
        rodar(nome, 'python', PY + ['-m', 'unittest', 'discover', '-s', pasta, '-p', padrao],
              falta, extra=extra)

    unidade('acervo unificado', 'pesquisa/acervo-unificado', 'test*.py')
    hold = 'pesquisa/unicamp-hold-tools-v3'
    for parte in ('importador', 'leitor'):
        unidade('Unicamp V3 ' + parte, f'{hold}/{parte}-publicavel-v3', 'test_*.py')
    unidade('Unicamp V3 integração', hold, 'teste_roundtrip*.py')
    unidade('Unicamp legado', 'pesquisa/unicamp-leitor-legado-v1', 'test_*.py')
    unidade('TRI sintética', 'tests', 'tri_retrospectiva.py')
    pdf = '' if disponivel(PY + ['-c', 'import pymupdf']) else 'PyMuPDF indisponível'
    git = '' if disponivel(['git', '--version']) else 'Git indisponível'
    unidade('Provão sintético', 'tests', 'test_provao_pdf_custodia.py', pdf or git)
    if (release/'SHA256SUMS').is_file():
        unidade('convidado V22 offline', GUEST, 'test_check_hosted_v2.py',
                PREPARA_RELEASE=str(release), PREPARA_HOSTED_SCRIPT=str(ROOT/GUEST/'check_hosted_v2.py'))

    def runtime(nome, pasta, arquivos, deps):
        faltam = [str(p/'node_modules'/d) for p, d in deps if not (p/'node_modules'/d/'package.json').is_file()]
        rodar(nome, 'node', NODE + ['--test', '--test-concurrency=1', *arquivos],
              node or ', '.join(faltam), cwd=pasta)

    cf, ident = Path('tests/cloudflare'), Path('tests/cloudflare-identity')
    motor = [(cf, 'esbuild'), (cf, 'miniflare')]
    auth = [(ident, 'jose')]
    runtime('D1 e DO locais', cf, ['d1-runtime.qa.mjs', 'tentativas-do-runtime.qa.mjs'], motor)
    runtime('identidade Node', ident, ['access-node.qa.mjs'], auth)
    runtime('identidade workerd', ident, ['access-workerd.qa.mjs', 'access-do-composicao-runtime.qa.mjs'], auth + motor)
    for pkg in pacotes:
        pasta = pkg.parent
        arquivos = [f.relative_to(pasta) for f in aceites[pkg]]
        if not arquivos:
            registrar(pasta.name, 'FALHA', 'nenhum teste de aceite')
            continue
        runtime(pasta.name, pasta, arquivos, [(pasta, d) for d in ('jose', 'esbuild', 'miniflare')])
    for v in ('', '-v2'):
        fonte = '\n'.join((TRANS/f'{s}{v}.mjs').read_text() for s in ('controller', 'unit'))
        rodar('transição' + (v or '-v1'), 'node', NODE + ['--input-type=module'], node, entrada=fonte)

    # Usar somente um executável já disponível. O probe não abre páginas.
    probe = ('import sys\nfrom playwright.sync_api import sync_playwright\n'
             'with sync_playwright() as p: p.chromium.launch(executable_path=sys.argv[1] or None).close()')
    candidatos = [args.chromium] if args.chromium else [shutil.which('chromium', path=env['PATH']), shutil.which('google-chrome', path=env['PATH']), '']
    browser = next((b for b in dict.fromkeys(candidatos)
                    if b is not None and disponivel(PY + ['-c', probe, b])), None)
    if not scripts:
        registrar('navegador', 'FALHA', 'nenhum script coletado')
    elif browser is None:
        registrar('navegador', 'BLOQUEADO', f'Playwright/Chromium indisponível, {len(scripts)} scripts',
                  scripts_bloqueados=len(scripts))
    else:
        extra = {k: browser for k in ('PREPARA_BROWSER', 'PREPARA_CHROMIUM', 'PREPARA_QA_CHROMIUM') if browser}
        for f in scripts:
            cmd = PY + [f]
            if f.parent == TRANS:
                cmd += ['--module', f.with_name(f.stem.replace('browser', 'controller') + '.mjs')]
                cmd += ['--chromium', browser or '']
            elif f.stem in ('browser_treino_green_fixture', 'browser_treino_local_terminal'):
                cmd += ['--repo', ROOT]
            precisa_node = f.parent != TRANS and any(t in f.stem for t in ('fixture', 'green', 'treino_local_terminal'))
            rodar(str(f), 'browser', cmd, node if precisa_node else '', extra=extra)
    return resultados


def codigo_saida(linhas):
    estados = {x['estado'] for x in linhas}
    if 'FALHA' in estados or not estados:
        return 1
    return 0 if estados == {'OK'} else 2


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--edital', type=Path)
    parser.add_argument('--release', type=Path)
    parser.add_argument('--chromium')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    for nome in ('edital', 'release'):
        if getattr(args, nome):
            setattr(args, nome, getattr(args, nome).absolute())
    os.chdir(ROOT)
    origem = {'head': None}
    path = os.pathsep.join(p for p in os.get_exec_path()
                           if Path(p).is_absolute() and not Path(p).resolve().is_relative_to(ROOT))
    with tempfile.TemporaryDirectory() as tmp:
        env = dict(PATH=path or os.devnull, HOME=tmp, TMPDIR=tmp, WRANGLER_SEND_METRICS='false', CI='true',
                   GIT_NO_LAZY_FETCH='1', GIT_TERMINAL_PROMPT='0', GIT_CONFIG_NOSYSTEM='1')
        cache = Path.home()/'.cache/ms-playwright'
        if cache.is_dir():
            env['PLAYWRIGHT_BROWSERS_PATH'] = str(cache)
        linhas = revisar(args, env, origem)
    codigo = codigo_saida(linhas)
    totais = {k: sum(x.get(k, 0) for x in linhas) for k in CAMPOS}
    totais['bloqueios'] = sum(x['estado'] == 'BLOQUEADO' for x in linhas)
    totais['scripts_ok'] = sum(x['modulo'].endswith('.py') and x['estado'] == 'OK' for x in linhas)
    print(json.dumps(dict(saida=codigo, origem=origem, totais=totais, modulos=linhas) if args.json
                     else dict(saida=codigo, origem=origem, **totais), ensure_ascii=False))
    return codigo


if __name__ == '__main__':
    sys.exit(main())
