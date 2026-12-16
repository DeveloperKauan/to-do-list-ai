"""Verifique os PDFs do Inep localmente; nunca grave a saída privada no Git."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

BASE = Path(__file__).resolve().parent


def verificar(condicao, erro):
    if not condicao:
        raise SystemExit(erro)


def ler(original, manifesto):
    verificar(hashlib.sha256(original.read_bytes()).hexdigest() == manifesto["sha256"],
              "SHA-256 diferente: confira se o Inep atualizou o documento antes de importar.")
    return subprocess.check_output(["pdftotext", "-layout", str(original.resolve()), "-"]).decode("utf-8")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("prova", type=Path)
    p.add_argument("gabarito", type=Path)
    p.add_argument("--chave-privada", action="store_true",
                   help="Emite JSON de uso exclusivo do servidor no lugar do resumo.")
    args = p.parse_args()
    lote = json.loads((BASE/"manifesto.json").read_text(encoding="utf-8"))
    itens = json.loads((BASE/"itens.json").read_text(encoding="utf-8"))
    prova = ler(args.prova, lote["prova"])
    chave = ler(args.gabarito, lote["gabarito"])
    paginas = [(int(n), i) for i, pagina in enumerate(prova.split("\f"), 1)
               for n in re.findall(r"QUESTÃO\s*(\d{2,3})\b", pagina)]
    respostas = [(int(n), a) for n, a in re.findall(r"\b(\d{2,3})\s+([A-E]\b|Anulado)", chave)]
    for tabela in [paginas, respostas]:
        verificar(len(tabela) == 90 and set(dict(tabela)) == set(range(91,181)),
                  "Cobertura incompleta ou números repetidos.")
    verificar([n for n,a in respostas if a == "Anulado"] == [164], "Anulação divergente.")
    verificar([(r["numero"], r["pagina"]) for r in itens] == sorted(p for p in paginas if p[0] != 164),
              "Página ou posição divergente.")
    letras = [a for n,a in sorted(respostas)]
    verificar(hashlib.sha256("".join(letras).encode()).hexdigest() == lote["sha256Sequencia"],
              "Chave divergente.")
    print(json.dumps(letras) if args.chave_privada else "90 posições verificadas; 89 válidas, uma excluída.")


if __name__ == "__main__":
    main()
