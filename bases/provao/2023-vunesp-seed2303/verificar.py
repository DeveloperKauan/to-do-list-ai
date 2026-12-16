"""Confere o par V1 da 3ª série por código e versão, sem imprimir respostas."""
import hashlib
import json
from collections import Counter
from pathlib import Path
import re
import subprocess
import sys

import fitz


def exigir(ok, msg):
    if not ok:
        raise SystemExit(msg)


def txt(path):
    return subprocess.check_output(['pdftotext', '-layout', str(path), '-']).decode()


base = Path(__file__).resolve().parent
meta = json.loads((base / 'manifesto.json').read_text())
arquivos = list(map(Path, sys.argv[1:]))
exigir(len(arquivos) == 4, 'Informe os dois pares da 3ª série V1: prova D1, chave D1, prova D2, chave D2.')
piloto = sorted((l for l in meta['lotes'] if l['status'] == 'par-v1-conferido'), key=lambda l:l['dia'])
padrao = r'(?i)QUESTÃO\s*(\d{1,2})\b'
for i,l in enumerate(piloto):
    p,g = arquivos[2*i:2*i+2]
    for k,f in [('cadernos',p),('gabaritos',g)]:
        exigir(hashlib.sha256(f.read_bytes()).hexdigest() == l[k][0]['sha256'], 'Hash oficial divergente.')
    pp = txt(p)
    gg = txt(g)
    code = l['codigoConfirmadoV1']
    exigir(f'Saresp2023 | {code}-' in pp and 'Cad01' in pp and
          f'{code}. PROVA OBJETIVA' in gg and 'PRIMEIRA APLICAÇÃO' in gg and 'VERSÃO 1' in gg,
          'Prova ou chave de outro recorte.')
    a = Counter((int(x),n) for n,u in enumerate(pp.split('\f'),1) for x in re.findall(padrao,u))
    with fitz.open(p) as doc:
        b = Counter((int(x),n) for n,u in enumerate(doc,1) for x in re.findall(padrao,u.get_text()))
    numeros = [int(n) for n in re.findall(r'(?m)\b(\d{1,2})\s*[-–]\s*[A-E]\b', gg)]
    esperado = list(range(1,l['posicoesConfirmadasV1']+1))
    exigir(a == b and sorted(n for n,_ in a.elements()) == esperado and sorted(numeros) == esperado,
           'Posição/acesso/gabarito divergente do lote histórico.')
    print(f'{code}: {len(esperado)} posições e páginas conferidas, sem confirmar definitividade.')
