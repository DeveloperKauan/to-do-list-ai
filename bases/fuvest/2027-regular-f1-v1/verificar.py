"""Reproduz a conferência sem imprimir chaves. Entrada: dois PDFs e cotejo privados."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys

import fitz


def exigir(ok, erro):
    if not ok:
        raise SystemExit(erro)


p, g, e = map(Path, sys.argv[1:])
base = Path(__file__).resolve().parent
m = json.loads((base / 'manifesto.json').read_text())
audit = json.loads(e.read_text())
for nome, arquivo in [('prova', p), ('chave', g)]:
    exigir(hashlib.sha256(arquivo.read_bytes()).hexdigest() == m['espelhosConferidos'][nome]['sha256'],
           f'Divergência de hash do espelho: {nome}.')
raw = subprocess.check_output(['pdftotext', '-raw', p, '-']).decode()
marcador = r'\{\s*(\d{1,2})\s*\}'
pp = Counter((int(q), i) for i, s in enumerate(raw.split('\f'), 1) for q in re.findall(marcador, s))
with fitz.open(p) as d:
    fp = Counter((int(q), i) for i, s in enumerate(d, 1) for q in re.findall(marcador, s.get_text()))
audit_q = audit['questoes']
exigir(fp == pp and sorted(i for i, _ in fp.elements()) == list(range(1, 81))
       and [s['numero'] for s in audit_q] == list(range(1, 81))
       and all(a['linha'] < b['linha'] for a, b in zip(audit_q, audit_q[1:])),
       'Prova com posição ausente ou divergente.')
exigir(audit['fonteProva'] == m['prova']['url'] and audit['fonteChave'] == m['chaveOficial']['url']
       and audit['retificado'] == m['chaveOficial']['retificadaEm'],
       'Fonte oficial alterada, precisa reconferir.')
pv = lambda i: subprocess.check_output(['pdftotext', '-f', str(i), '-l', str(i), '-layout', g, '-']).decode()
tabela = re.findall(r'([A-E*])\s+(\d{1,2})\s+(\d{1,2})\s+(\d{1,2})\s+(\d{1,2})\b', pv(2))
assert len(tabela) == 80
cruz = sorted(tabela, key=lambda r: int(r[1]))
exigir([list(r) for r in cruz] == audit['correspondencias'], 'Correspondência retificada não coincide.')
p1 = [l.split() for l in pv(1).splitlines() if re.fullmatch(r'\s*(?:\d{1,2}\s+[A-E*]\s*){8}', l)]
exigir(len(p1) == 40, 'Tabela chave: número de linhas incorreto.')
mapas = []
for j, fonte in enumerate(audit['chavePorVersao']):
    assert len(fonte) == 40
    col = [l[4*j:4*j+4] for l in p1]
    exigir(fonte == col, 'Chave de versão diverge da fonte oficial.')
    mp = {int(x): v for a,b,c,d in col for x,v in ((a,b),(c,d))}
    exigir(set(mp) == set(range(1,81)), 'Chave incompleta.')
    exigir([x for x,v in mp.items() if v == '*'] == [m['exclusao'][f'V{j+1}']], 'Anulação não coincide.')
    mapas.append(mp)
exigir(all(mapas[i][int(x)] == r[0] for r in cruz for i,x in enumerate(r[1:])),
       'Tabela por versão e tabela de equivalência divergem.')
rows = json.loads((base / 'itens.json').read_text())
exigir([r['numero'] for r in rows] == [n for n in range(1, 81) if n != m['exclusao']['V1']],
       'Catálogo incompleto ou contém item anulado.')
print('80 posições V1 em duas leituras locais; 320 posições na chave e 80 correspondências oficiais; 79 registros válidos.')
