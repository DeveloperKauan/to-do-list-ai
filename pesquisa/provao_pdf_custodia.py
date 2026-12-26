"""Custódia privada de localizadores PDF, Provão 2023/24. Nunca extrai conteúdo para saída."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import unicodedata

import pymupdf as fitz

SCHEMA = "prepara.provao.custodia-pdf.v1"
RECIBO = "prepara.provao.par-pdf.v1"
REVISAO = "prepara.provao.localizadores-revisados.v1"
COORD = "pymupdf-crop-local-nao-rotacionado-pt"
MAX_PDF = 50 * 1024 * 1024
MAX_JSON = 5 * 1024 * 1024
MAX_PAGINAS = 100
SHA = re.compile(r"[0-9a-f]{64}")
CABECALHO = re.compile(r"QUESTAO\s+(0?[1-9]|[1-9][0-9])")
MOTIVOS = {
    "anulada_documentada", "musica_ou_duvida", "ilegivel_ou_raster_pendente",
    "visual_ou_contexto_pendente", "editorial_ou_seguranca",
    "direitos_ou_fonte_pendente", "linha_folha_pendente",
}
GATES = {"publicavel": False, "treinavel": False, "corrigivel": False,
         "pontuavel": False, "corpo_exportado": False, "recorte_renderizado": False}


class CustodiaError(ValueError):
    """Mensagem sanitizada; não carrega trechos nem nomes do PDF."""


def exigir(ok, mensagem):
    if not ok:
        raise CustodiaError(mensagem)


def fechado(obj, campos, mensagem):
    exigir(type(obj) is dict and set(obj) == set(campos.split()), mensagem)


def sha(b):
    return hashlib.sha256(b).hexdigest()


def canonico(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"), allow_nan=False).encode("utf-8")


def json_exato(b):
    def pares(items):
        d = {}
        for k, v in items:
            exigir(k not in d, "JSON com chave duplicada")
            d[k] = v
        return d

    try:
        exigir(type(b) is bytes and 0 < len(b) <= MAX_JSON, "JSON fora dos limites")
        return json.loads(b.decode("utf-8"), object_pairs_hook=pares,
                          parse_constant=lambda _: exigir(False, "JSON não finito"))
    except (UnicodeError, json.JSONDecodeError):
        raise CustodiaError("JSON inválido") from None


def hash_valido(v):
    return type(v) is str and SHA.fullmatch(v) is not None


def inteiro(v, a, b):
    return type(v) is int and a <= v <= b


def retangulo(v, limite=None):
    exigir(type(v) is list and len(v) == 4 and all(
        type(n) in (int, float) and -10000 <= n <= 10000 and math.isfinite(n)
        for n in v), "Retângulo inválido")
    x0, y0, x1, y1 = v
    exigir(x0 < x1 and y0 < y1, "Retângulo vazio")
    if limite is not None:
        a, b, c, d = limite
        exigir(a <= x0 < x1 <= c and b <= y0 < y1 <= d, "Retângulo fora da página")
    return list(v)


def _identidade(base, recibo):
    exigir(type(base) is dict and base.get("schema") == "prepara.provao.consulta.v1"
           and base.get("prova") == "Provão Paulista Seriado", "Base não suportada")
    ano = base.get("edicao")
    edital = {2023: "SEED2303", 2024: "SEED2405"}.get(ano)
    exigir(edital is not None and base.get("edital") == edital, "Edição fora do lote")
    cid = recibo["caderno_id"]
    exigir(type(cid) is str and cid in base["cadernos"], "Caderno não pertence à base")
    c = base["cadernos"][cid]
    serie, dia, codigo = c["serie"], c["dia"], c["codigo"]
    exigir(inteiro(serie, 1, 3) and inteiro(dia, 1, 2)
           and type(codigo) is str and re.fullmatch(r"[0-9]{3}", codigo)
           and type(c["versao"]) is int and c["versao"] == 1, "Identidade inválida")
    app = c["aplicacao"]
    # A aplicação nominal (2023) difere do componente do ID.
    comp = ({"principal": "primeira", "reaplicacao": "segunda"} if ano == 2023
            else {"principal": "principal", "extra": "extra"}).get(app)
    esperado = f"provao-sp-{ano}-{edital.lower()}-serie{serie}-{comp}-v1-d{dia}-c{codigo}"
    exigir(comp is not None and cid == esperado, "Aplicação/código não correspondem ao ID")
    n = c["posicoes_fisicas"]
    pags = c["paginas_pdf"]
    exigir(type(n) is int and n in (42, 48) and inteiro(pags, 1, MAX_PAGINAS),
           "Cobertura documental não suportada")
    refs, fora = {}, {}
    for r in base["referencias"]:
        if r["caderno_id"] != cid:
            continue
        q, p = r["posicao_publica"], r["pagina_fisica"]
        exigir(inteiro(q, 1, n) and inteiro(p, 1, pags) and q not in refs
               and r["id"] == f"{cid}-q{q:02}", "Referência inconsistente")
        grupos = r["grupos_contexto_ids"]
        grupos_inicio = {}
        exigir(type(grupos) is list and all(type(g) is str for g in grupos)
               and len(set(grupos)) == len(grupos), "Grupos inconsistentes")
        for gid in grupos:
            exigir(re.fullmatch(re.escape(cid) + r"-ctx-[0-9]{2}-[0-9]{2}", gid) is not None
                   and gid in base["grupos_contexto"], "Grupo não pertence ao caderno")
            g = base["grupos_contexto"][gid]
            exigir(g["caderno_id"] == cid and r["id"] in g["referencias_ids"]
                   and inteiro(g["pagina_fisica_inicio"], 1, pags), "Vínculo de contexto inválido")
            grupos_inicio[gid] = g["pagina_fisica_inicio"]
        refs[q] = {"id": r["id"], "posicao": q, "pagina_documental": p,
                   "grupos_contexto": grupos_inicio}
    for r in base["posicoes_excluidas"]:
        if r["caderno_id"] != cid:
            continue
        q = r["posicao_publica"]
        exigir(inteiro(q, 1, n) and q not in refs and q not in fora, "Exclusão inconsistente")
        # Não transformar cautela editorial em anulação.
        motivo = r.get("motivo_documental")
        fora[q] = ("cautela_editorial_analito_divergente_nao_anulacao"
                   if motivo == "cautela_editorial_analito_divergente_nao_anulacao"
                   else "excluida_documental_sem_reclassificar")
    exigir(set(refs) | set(fora) == set(range(1, n + 1))
           and len(refs) == c["referencias_documentais"], "Cobertura não fecha")
    return {"caderno_id": cid, "edicao": ano, "edital": edital, "serie": serie,
            "aplicacao": app, "dia": dia, "versao": 1, "codigo": codigo,
            "paginas_prova": pags, "posicoes_fisicas": n}, refs, fora


def _documento(b):
    exigir(type(b) is bytes and 0 < len(b) <= MAX_PDF and b.startswith(b"%PDF-"),
           "PDF fora dos limites ou formato inválido")
    try:
        d = fitz.open(stream=b, filetype="pdf")
    except Exception:
        raise CustodiaError("PDF não abriu") from None
    if not d.is_pdf or d.is_encrypted or d.is_repaired or not 0 < len(d) <= MAX_PAGINAS:
        d.close()
        raise CustodiaError("PDF cifrado, reparado ou fora dos limites")
    return d


def _pagina(p):
    frame = list(p.rect * p.derotation_matrix)
    retangulo(frame)
    exigir(0 < frame[2] - frame[0] <= 3000 and 0 < frame[3] - frame[1] <= 3000,
           "Dimensão de página fora dos limites")
    return {"pagina": p.number + 1, "frame": frame, "rotacao": p.rotation,
            "cropbox": retangulo(list(p.cropbox)), "mediabox": retangulo(list(p.mediabox))}


def _prova(d, refs):
    paginas = []
    achados = {q: [] for q in refs}
    for p in d:
        m = _pagina(p)
        # Apenas palavras nativas em RAM; não executar OCR nem carregar blobs de imagem.
        words = p.get_text("words")
        m["texto_nativo_detectado"] = bool(words)
        m["imagem_pdf_indicada"] = bool(p.get_images())
        paginas.append(m)
        linhas = {}
        for w in words:
            linhas.setdefault((w[5], w[6]), []).append(w)
        for ws in linhas.values():
            ws.sort(key=lambda w: w[7])
            linha = " ".join(w[4] for w in ws)
            linha = "".join(ch for ch in unicodedata.normalize("NFD", linha.upper())
                            if unicodedata.category(ch) != "Mn")
            match = CABECALHO.fullmatch(linha.strip())
            if match is None or int(match[1]) not in refs:
                continue
            q = int(match[1])
            b = [min(w[0] for w in ws), min(w[1] for w in ws),
                 max(w[2] for w in ws), max(w[3] for w in ws)]
            # Texto cortado por CropBox nunca ganha locador recortado/inventado.
            try:
                rect = retangulo(b, m["frame"])
            except CustodiaError:
                continue
            achados[q].append({"pagina": m["pagina"], "retangulo": rect})
    return paginas, achados


def inventariar(base_bytes, prova_bytes, folha_bytes, recibo):
    """Recibo é atestação externa de identidade, não prova de definitividade/licença."""
    fechado(recibo, "schema caderno_id base_sha256 prova_sha256 folha_sha256 "
            "origem identidade_par natureza_folha reservas_conhecidas", "Recibo inválido")
    exigir(recibo["schema"] == RECIBO and recibo["origem"] == "titular_fornecida"
           and recibo["identidade_par"] == "conferida_documentalmente"
           and recibo["natureza_folha"] in ("nao_confirmada", "preliminar", "definitiva_documentada"),
           "Par sem identidade documental atestada")
    for campo, b, limite in (("base_sha256", base_bytes, MAX_JSON),
                              ("prova_sha256", prova_bytes, MAX_PDF),
                              ("folha_sha256", folha_bytes, MAX_PDF)):
        exigir(type(b) is bytes and 0 < len(b) <= limite and hash_valido(recibo[campo])
               and sha(b) == recibo[campo], "Digest de entrada divergente")
    exigir(recibo["prova_sha256"] != recibo["folha_sha256"], "Prova e folha são o mesmo PDF")
    try:
        identidade, refs, fora = _identidade(json_exato(base_bytes), recibo)
    except (KeyError, TypeError, AttributeError):
        raise CustodiaError("Base documental malformada") from None
    reservas = {}
    exigir(type(recibo["reservas_conhecidas"]) is list, "Ledger de reservas obrigatório")
    for item in recibo["reservas_conhecidas"]:
        fechado(item, "posicao motivo", "Reserva conhecida inválida")
        q, motivo = item["posicao"], item["motivo"]
        exigir(inteiro(q, 1, identidade["posicoes_fisicas"]) and q in refs and q not in reservas
               and type(motivo) is str and motivo in MOTIVOS, "Reserva conhecida inconsistente")
        reservas[q] = motivo
    abertas = {q: r for q, r in refs.items() if q not in reservas}
    with _documento(prova_bytes) as prova, _documento(folha_bytes) as folha:
        exigir(len(prova) == identidade["paginas_prova"], "Número de páginas não coincide")
        try:
            pags, achados = _prova(prova, abertas)
            # Folha: geometria somente, sem ler texto, letra, alternativa ou tabela.
            pags_folha = [_pagina(p) for p in folha]
        except CustodiaError:
            raise
        except Exception:
            raise CustodiaError("Falha ao inspecionar geometria PDF") from None
    for q, r in refs.items():
        if q in reservas:
            r.update(cabecalhos_candidatos=[], detector="nao_aplicado_reserva",
                     revisao="reserva_preexistente", motivo_reserva=reservas[q], localizadores=None)
            continue
        a = sorted(achados[q], key=lambda h: (h["pagina"], h["retangulo"][1], h["retangulo"][0]))
        r["cabecalhos_candidatos"] = a
        r["detector"] = ("ausente" if not a else "ambiguo" if len(a) > 1 else
                         "pagina_divergente" if a[0]["pagina"] != r["pagina_documental"]
                         else "candidato_na_pagina")
        r["revisao"] = "pendente"
        r["localizadores"] = None
    inv = {"schema": SCHEMA, "coordenadas": COORD, "identidade": identidade,
           "recibo": dict(recibo), "paginas_prova": pags, "paginas_folha": pags_folha,
           "referencias": [refs[q] for q in sorted(refs)],
           "exclusoes": [{"posicao": q, "motivo": fora[q]} for q in sorted(fora)],
           "gates": dict(GATES)}
    inv["inventario_sha256"] = sha(canonico(inv))
    return inv


def _locador(loc, paginas):
    exigir(inteiro(loc.get("pagina"), 1, len(paginas)), "Página física inválida")
    p = paginas[loc["pagina"] - 1]
    return {"pagina": loc["pagina"], "retangulo": retangulo(loc.get("retangulo"), p["frame"])}


def aplicar_revisao(inv, revisao):
    """Somente em inventário recém-gerado; revisão cria uma cópia, nunca ativa ou pontua."""
    exigir(type(inv) is dict and inv.get("schema") == SCHEMA and inv.get("gates") == GATES
           and "revisao_sha256" not in inv and hash_valido(inv.get("inventario_sha256"))
           and sha(canonico({k: v for k, v in inv.items() if k != "inventario_sha256"}))
           == inv["inventario_sha256"], "Inventário alterado ou já revisado")
    fechado(revisao, "schema inventario_sha256 itens", "Revisão inválida")
    exigir(revisao["schema"] == REVISAO and revisao["inventario_sha256"] == inv["inventario_sha256"]
           and type(revisao["itens"]) is list, "Revisão pertence a outro inventário")
    copia = json_exato(canonico(inv))
    refs = {r["id"]: r for r in copia["referencias"]}
    unicos = set()
    questoes_por_geometria = {}
    linhas_por_geometria = {}

    def geometria(loc):
        # int e float com o mesmo valor representam o mesmo retângulo físico.
        return loc["pagina"], tuple(loc["retangulo"])

    def unico_por_id(ledger, loc, identidade):
        chave = geometria(loc)
        exigir(chave not in ledger or ledger[chave] == identidade,
               "Localizador atribuído a dois IDs distintos")
        ledger[chave] = identidade

    for rv in revisao["itens"]:
        exigir(type(rv) is dict and type(rv.get("id")) is str and rv["id"] in refs
               and rv["id"] not in unicos, "ID fora do lote, excluído ou duplicado")
        unicos.add(rv["id"])
        r = refs[rv["id"]]
        exigir(r["revisao"] == "pendente", "Reserva conhecida não pode ser reaberta")
        if rv.get("decisao") == "reserva":
            fechado(rv, "id decisao motivo", "Reserva não admite recortes")
            exigir(type(rv["motivo"]) is str and rv["motivo"] in MOTIVOS, "Motivo de reserva inválido")
            r["revisao"] = "reserva"
            r["motivo_reserva"] = rv["motivo"]
            continue
        fechado(rv, "id decisao musica seguranca leitura visual recortes_prova linha_folha",
                "Campos de revisão inválidos")
        exigir(rv["decisao"] == "localizadores_confirmados"
               and rv["musica"] == "ausencia_confirmada"
               and rv["seguranca"] == "sem_reserva_confirmada"
               and rv["leitura"] in ("texto_conferido", "raster_conferido")
               and rv["visual"] in ("sem_figura_confirmada", "figura_presente"),
               "Triagem ainda exige reserva")
        locs = []
        chaves = set()
        questao = []
        grupos = {}
        figuras = 0
        exigir(type(rv["recortes_prova"]) is list and 1 <= len(rv["recortes_prova"]) <= 30,
               "Recortes inválidos")
        for loc in rv["recortes_prova"]:
            exigir(type(loc) is dict, "Recorte inválido")
            papel = loc.get("papel")
            exigir(papel in ("questao", "contexto", "figura"), "Papel inválido")
            fechado(loc, "papel pagina retangulo" + (" grupo_id" if papel == "contexto" else ""),
                    "Campos de recorte inválidos")
            l = _locador(loc, copia["paginas_prova"])
            l["papel"] = papel
            if papel == "questao":
                questao.append(l["pagina"])
                unico_por_id(questoes_por_geometria, l, rv["id"])
            elif papel == "contexto":
                exigir(type(loc["grupo_id"]) is str and loc["grupo_id"] in r["grupos_contexto"],
                       "Grupo de outra questão")
                l["grupo_id"] = loc["grupo_id"]
                grupos.setdefault(loc["grupo_id"], []).append(l["pagina"])
            else:
                figuras += 1
            chave = (papel, geometria(l), l.get("grupo_id"))
            exigir(chave not in chaves, "Recorte duplicado")
            chaves.add(chave)
            locs.append(l)
        exigir(bool(questao) and questao == sorted(questao)
               and questao[0] == r["pagina_documental"], "Início da questão não coincide")
        exigir(set(grupos) == set(r["grupos_contexto"]) and all(
            min(grupos[gid]) == inicio for gid, inicio in r["grupos_contexto"].items()),
            "Contexto documental não localizado no início esperado")
        exigir((figuras > 0) == (rv["visual"] == "figura_presente"), "Figura não localizada")
        exigir(rv["leitura"] == "raster_conferido" or all(
            copia["paginas_prova"][l["pagina"] - 1]["texto_nativo_detectado"] for l in locs),
            "Página sem texto nativo exige conferência raster")
        fechado(rv["linha_folha"], "pagina retangulo", "Linha da folha inválida")
        linha = _locador(rv["linha_folha"], copia["paginas_folha"])
        unico_por_id(linhas_por_geometria, linha, rv["id"])
        r["revisao"] = "localizadores_confirmados"
        r["localizadores"] = {"recortes_prova": locs, "linha_folha": linha,
                              "leitura_atestada": rv["leitura"], "visual_atestado": rv["visual"],
                              "direitos": "pendentes"}
    copia["revisao_sha256"] = sha(canonico(revisao))
    return copia


def _abrir_pai(path, *, absoluto=False):
    """Resolve componentes pela dir_fd sem jamais seguir links simbólicos."""
    exigir(os.name == "posix", "Custódia local exige POSIX")
    p = Path(path)
    exigir(not absoluto or p.is_absolute(), "Saída precisa de caminho absoluto")
    if not p.is_absolute():
        p = Path.cwd() / p
    exigir(p.anchor == "/" and bool(p.name) and ".." not in p.parts,
           "Caminho local não canônico")
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
    fd = os.open("/", flags)
    try:
        for parte in p.parts[1:-1]:
            filho = os.open(parte, flags, dir_fd=fd)
            os.close(fd)
            fd = filho
        return p, fd
    except Exception:
        os.close(fd)
        raise


def _ler(path, limite):
    p, pai = _abrir_pai(path)
    try:
        fd = os.open(p.name, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW | os.O_CLOEXEC,
                     dir_fd=pai)
    finally:
        os.close(pai)
    try:
        antes = os.fstat(fd)
        exigir(stat.S_ISREG(antes.st_mode) and 0 < antes.st_size <= limite,
               "Entrada não é arquivo regular dentro dos limites")
        with os.fdopen(fd, "rb", closefd=False) as f:
            b = f.read(limite + 1)
        depois = os.fstat(fd)
        exigir(len(b) == antes.st_size and
               (antes.st_dev, antes.st_ino, antes.st_size, antes.st_mtime_ns, antes.st_ctime_ns)
               == (depois.st_dev, depois.st_ino, depois.st_size, depois.st_mtime_ns, depois.st_ctime_ns),
               "Entrada mudou durante a leitura")
        return b
    finally:
        os.close(fd)


def _fora_checkout_real(pai):
    """Sonda Git offline somente leitura; qualquer resultado incerto bloqueia."""
    # .git por si só não prova checkout; também verificar cada ancestral, para
    # que um marcador artificial ou inválido no filho não masque repo real acima.
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update(LC_ALL="C", GIT_OPTIONAL_LOCKS="0", GIT_TERMINAL_PROMPT="0",
               GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull,
               GIT_CONFIG_SYSTEM=os.devnull, GIT_DISCOVERY_ACROSS_FILESYSTEM="1")
    for a in (pai, *pai.parents):
        try:
            r = subprocess.run(["git", "-C", str(a), "rev-parse", "--git-dir"],
                               env=env, stdin=subprocess.DEVNULL, capture_output=True,
                               timeout=5, check=False)
        except (OSError, subprocess.TimeoutExpired):
            raise CustodiaError("Não foi possível confirmar saída fora de Git") from None
        exigir(r.returncode != 0, "Saída proibida em repositório Git")
        exigir(r.returncode == 128 and r.stdout == b"" and
               r.stderr.strip() == b"fatal: not a git repository (or any of the parent directories): .git",
               "Não foi possível confirmar saída fora de Git")


def _guardar_privado(path, obj):
    # Caminho absoluto e canônico, diretório do titular preexistente; a escrita
    # usa o descriptor validado, não re-resolve o nome fornecido pelo chamador.
    p, pai = _abrir_pai(path, absoluto=True)
    try:
        st = os.fstat(pai)
        exigir(stat.S_ISDIR(st.st_mode) and stat.S_IMODE(st.st_mode) == 0o700
               and st.st_uid == os.getuid() == os.geteuid(),
               "Use diretório POSIX próprio com modo 0700")
        _fora_checkout_real(p.parent)
        # Após a sonda, verificar novamente sem seguir links que o caminho
        # aponta ao mesmo diretório. Não prometer atomicidade frente a um
        # processo concorrente que tenha os mesmos privilégios do titular.
        _, atual = _abrir_pai(p, absoluto=True)
        try:
            st2 = os.fstat(atual)
            exigir((st.st_dev, st.st_ino, st.st_uid, st.st_mode)
                   == (st2.st_dev, st2.st_ino, st2.st_uid, st2.st_mode),
                   "Diretório mudou durante a conferência")
        finally:
            os.close(atual)
        b = canonico(obj) + b"\n"
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW | os.O_CLOEXEC
        fd = os.open(p.name, flags, 0o600, dir_fd=pai)
        with os.fdopen(fd, "wb") as f:
            os.fchmod(f.fileno(), 0o600)
            f.write(b)
    finally:
        os.close(pai)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Inventário privado de localizadores, sem conteúdo")
    for campo in ("base", "prova", "folha", "recibo", "saida"):
        parser.add_argument("--" + campo, required=True)
    parser.add_argument("--revisao")
    a = parser.parse_args(argv)
    try:
        inv = inventariar(_ler(a.base, MAX_JSON), _ler(a.prova, MAX_PDF),
                          _ler(a.folha, MAX_PDF), json_exato(_ler(a.recibo, MAX_JSON)))
        if a.revisao:
            inv = aplicar_revisao(inv, json_exato(_ler(a.revisao, MAX_JSON)))
        _guardar_privado(a.saida, inv)
    except CustodiaError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    except (OSError, ValueError, TypeError, KeyError):
        print("Falha local de custódia; nenhuma promoção efetuada.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
