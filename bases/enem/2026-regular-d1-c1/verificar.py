"""Confere o lote de metadados em relação aos PDFs privados com Poppler."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import subprocess


def exigir(ok, erro):
    if not ok:
        raise SystemExit(erro)


def ler(caminho, sha256):
    exigir(hashlib.sha256(caminho.read_bytes()).hexdigest() == sha256,
           "PDF mudou: reconfira a revisão do Inep antes de usar este lote.")
    return subprocess.check_output(["pdftotext", "-layout", str(caminho.resolve()), "-"]).decode("utf-8")


def main():
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument("prova", type=Path)
    arg.add_argument("gabarito", type=Path)
    op = arg.parse_args()
    base = Path(__file__).resolve().parent
    m = json.loads((base/"manifesto.json").read_text(encoding="utf-8"))
    itens = json.loads((base/"itens.json").read_text(encoding="utf-8"))
    p = ler(op.prova,m["prova"]["sha256"])
    g = ler(op.gabarito,m["gabarito"]["sha256"])
    padrao = r"Q\s*U\s*E\s*S\s*T\s*Ã\s*O\s*(\d{1,2})\b"
    pag = [(int(n),i) for i,s in enumerate(p.split("\f"),1) for n in re.findall(padrao,s,re.I)]
    exigir(Counter(pag)==Counter((i["numero"],i["pagina"]) for i in itens),"Página ou número divergente.")
    # Nesta edição os recortes de idioma seguem a ordem inglesa, depois espanhola.
    exigir(all(a < b for a,b in zip([x["pagina"] for x in itens[:5]],
                                   [x["pagina"] for x in itens[5:10]])),
           "Páginas das variantes de idioma divergentes.")
    g_re = r"^\s*(\d{1,2})\s+([A-E])\s+(?:([A-E])\s+)?(\d{2})\s+([A-E])\s*$"
    pares = re.findall(g_re,g,re.M)
    linhas = {(int(n),int(h)): (a,b,c) for n,a,b,h,c in pares}
    exigir(len(pares)==45 and set(linhas)=={(n,n+45) for n in range(1,46)} and
           all(bool(linhas[n,n+45][1])==(n<=5) for n in range(1,46)),
           "Posições/idiomas incompletos no gabarito ou anulação nova: revisar o lote.")
    ch = [linhas[n,n+45][i] for i in range(2) for n in range(1,6)]
    ch += [linhas[n,n+45][0] for n in range(6,46)] + [linhas[n,n+45][2] for n in range(1,46)]
    exigir(hashlib.sha256("".join(ch).encode()).hexdigest()==m["sha256Sequencia"],
           "Gabarito divergente, inclusive colunas de idioma.")
    print("90 posições por participante; 95 referências e páginas; 0 anuladas. Sem emissão de chave.")


if __name__ == "__main__":
    main()
