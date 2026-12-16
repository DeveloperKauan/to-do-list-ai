"""Verifique os PDFs do Inep localmente; nunca grave a saída privada no Git."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess


def verificar(condicao, erro):
    if not condicao:
        raise SystemExit(erro)


def ler(original, manifesto, formato="-layout"):
    verificar(hashlib.sha256(original.read_bytes()).hexdigest() == manifesto["sha256"],
              "SHA-256 diferente: confira se o Inep atualizou o documento antes de importar.")
    return subprocess.check_output(["pdftotext", formato, str(original.resolve()), "-"]).decode("utf-8")


def verificar_lote(base, excluidas, *, anulacao_em_nota=False):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("prova", type=Path)
    p.add_argument("gabarito", type=Path)
    p.add_argument("--chave-privada", action="store_true",
                   help="Emite JSON de uso exclusivo do servidor no lugar do resumo.")
    args = p.parse_args()
    lote = json.loads((base/"manifesto.json").read_text(encoding="utf-8"))
    itens = json.loads((base/"itens.json").read_text(encoding="utf-8"))
    prova = ler(args.prova, lote["prova"])
    chave = ler(args.gabarito, lote["gabarito"], "-raw" if anulacao_em_nota else "-layout")
    paginas = [(int(n), i) for i, pagina in enumerate(prova.split("\f"), 1)
               for n in re.findall(r"Q\s*U\s*E\s*S\s*T\s*Ã\s*O\s*(\d{2,3})\b", pagina, re.I)]
    respostas = [(int(n), a if len(a) == 1 else "Anulado")
                 for n, a in re.findall(r"\b(\d{2,3})\s+([A-E]\b|[Aa]nulad[oa])", chave)]
    if anulacao_em_nota:
        notas = [(int(n), "Anulado") for n in re.findall(r"Questão\s+(\d{2,3})\s+Anulada", chave)]
        verificar(len(notas) == len(excluidas) and len(re.findall(r"(?m)^\s*\*\s*$", chave)) >= len(notas),
                  "Anulações sem as notas de rodapé esperadas.")
        respostas = [(n, a) for n, a in respostas if a != "Anulado"] + notas
    for tabela in [paginas, respostas]:
        verificar(len(tabela) == 90 and set(dict(tabela)) == set(range(91,181)),
                  "Cobertura incompleta ou números repetidos.")
    verificar(sorted(n for n,a in respostas if a == "Anulado") == sorted(excluidas), "Anulação divergente.")
    verificar([(r["numero"], r["pagina"]) for r in itens] == sorted(p for p in paginas if p[0] not in excluidas),
              "Página ou posição divergente.")
    letras = [a for n,a in sorted(respostas)]
    verificar(hashlib.sha256("".join(letras).encode()).hexdigest() == lote["sha256Sequencia"],
              "Chave divergente.")
    print(json.dumps(letras) if args.chave_privada else f"90 posições verificadas; {len(itens)} válidas; {len(excluidas)} excluída(s).")
