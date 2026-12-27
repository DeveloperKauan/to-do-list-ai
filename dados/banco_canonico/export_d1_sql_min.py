#!/usr/bin/env python3
"""Private offline SQL export for the single canonical Prepara SQLite.
Does not contact Cloudflare. Deliberately omits image BLOB rows; original untouched.
Use only a sealed authorized local snapshot, not a live writer or public artifact.
"""
import math
import os
from pathlib import Path
import sqlite3
import sys

ORDER = ("provas", "questoes", "alternativas", "alineas", "fontes", "respostas", "imagens",
         "tri_item_parametro_documental", "tri_item_exclusao_documental",
         "propostas_redacao", "criterios_redacao_consulta")
# Extensões documentais opcionais. Apenas o contrato de metadados selado;
# uma coluna futura (inclusive dado de aluno) não entra por coincidência de nome.
OPTIONAL_METADATA_COLUMNS = {
    "tri_item_parametro_documental": (
        "questao_id", "co_item", "co_prova", "co_posicao_inep", "tp_lingua_inep",
        "codigo_habilidade", "nu_param_a_original", "nu_param_b_original",
        "nu_param_c_original", "fonte_item_sha256", "fonte_dic_sha256", "fonte_commit",
    ),
    "tri_item_exclusao_documental": (
        "questao_id", "co_item", "co_prova", "co_posicao_inep", "tp_lingua_inep",
        "in_item_aban", "anulada_publica_catalogo_na_observacao",
        "fonte_item_sha256", "fonte_dic_sha256", "fonte_commit",
    ),
    "propostas_redacao": (
        "id", "exame", "edicao", "ano_aplicacao", "serie", "fase", "dia",
        "aplicacao", "caderno_id", "proposta", "data_aplicacao", "data_prevista_no_edital",
        "titulo_exato", "tema_resumo", "formato", "estado", "fonte_json", "catalogo_sha256",
        "correcao_habilitada", "pontuacao_habilitada", "treino_habilitado", "publicado",
    ),
    "criterios_redacao_consulta": (
        "exame", "edicao_referencia", "fonte", "formato", "dimensoes_resumidas_json",
        "limite", "catalogo_sha256", "correcao_habilitada", "pontuacao_habilitada", "publicado",
    ),
}
OPTIONAL_METADATA_GATES = {
    "propostas_redacao": ("correcao_habilitada", "pontuacao_habilitada", "treino_habilitado", "publicado"),
    "criterios_redacao_consulta": ("correcao_habilitada", "pontuacao_habilitada", "publicado"),
}
MAX_SQL_BYTES = 100_000

def ident(s):
    return '"' + s.replace('"', '""') + '"'

def literal(v):
    if v is None:
        return "NULL"
    if type(v) is int:
        return str(v)
    if type(v) is float and math.isfinite(v):
        return repr(v)
    if type(v) is str:
        # SQLite literal preserves apostrophes, semicolons and line breaks.
        # NUL cannot occur in a SQL string literal; a UTF-8 hex cast preserves it.
        if "\x00" in v:
            return "CAST(X'" + v.encode("utf-8").hex() + "' AS TEXT)"
        return "'" + v.replace("'", "''") + "'"
    raise ValueError("Unsupported value (non-finite number or BLOB outside omitted media table)")

def export_sqlite(source, target):
    src = Path(source).resolve(strict=True)
    dst = Path(target).resolve()
    if dst == src or dst.exists():
        raise ValueError("Choose a fresh output SQL path; source and prior files remain unchanged")
    with sqlite3.connect(src.as_uri() + "?mode=ro", uri=True) as c:
        c.execute("PRAGMA query_only=ON")
        c.execute("PRAGMA foreign_keys=ON")
        c.execute("BEGIN")
        if c.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("Source FK integrity failed")
        schemas = c.execute("""SELECT type,name,tbl_name,sql FROM sqlite_schema
             WHERE sql IS NOT NULL AND substr(name,1,7)!='sqlite_'
             ORDER BY rowid""").fetchall()
        tables = {name: sql for typ,name,_,sql in schemas if typ=="table"}
        if not set(ORDER[:5]) <= tables.keys() or not tables.keys() <= set(ORDER):
            raise ValueError("Unexpected schema; do not silently export an unrecognized table")
        for t, allowed in OPTIONAL_METADATA_COLUMNS.items():
            if t not in tables:
                continue
            # table_xinfo inclui colunas geradas/ocultas: jamais exportar um
            # esquema diferente; a fonte continua sendo o snapshot autorizado.
            actual = tuple(row[1] for row in c.execute("PRAGMA table_xinfo("+ident(t)+")"))
            if actual != allowed:
                raise ValueError("Unexpected documentary metadata columns")
            gates = OPTIONAL_METADATA_GATES.get(t, ())
            if gates and c.execute("SELECT count(*) FROM "+ident(t)+" WHERE "+
                                   " OR ".join(ident(g)+" IS NOT 0" for g in gates)).fetchone()[0]:
                raise ValueError("Source documentary metadata gates not zero")
        if c.execute("SELECT count(*) FROM questoes WHERE publicado!=0 OR treino!=0 OR pontuavel!=0 OR qa_liberacao!=0").fetchone()[0]:
            raise ValueError("Source question gates not zero")
        for t in ("respostas", "imagens"):
            if t in tables and c.execute("SELECT count(*) FROM "+ident(t)+" WHERE publicado!=0 OR treino!=0 OR pontuavel!=0").fetchone()[0]:
                raise ValueError("Source private authority/media gates not zero")
        if "respostas" in tables and c.execute("""SELECT count(*) FROM respostas r
              JOIN questoes q ON q.id=r.questao_id
              WHERE r.representacao=q.tipo_representacao AND
                  (r.tipo='RESPOSTA_MODELO_AUTORAL_GO' AND NOT EXISTS
                  (SELECT 1 FROM alternativas a WHERE a.questao_id=r.questao_id AND a.rotulo=r.letra))""").fetchone()[0]:
            raise ValueError("Incompatible current authorial response authority; writer must reconcile explicitly")
        historical = c.execute("SELECT count(*) FROM respostas r JOIN questoes q ON q.id=r.questao_id WHERE r.representacao!=q.tipo_representacao").fetchone()[0] if "respostas" in tables else 0
        wrote = False
        try:
            with os.fdopen(os.open(dst, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8", newline="\n") as f:
                wrote = True
                def emit(sql):
                    statement = sql.rstrip(";") + ";"
                    if len(statement.encode("utf-8")) > MAX_SQL_BYTES:
                        raise ValueError("Statement exceeds 100 KB; no truncated export")
                    f.write(statement + "\n")
                for t in ORDER:
                    if t in tables:
                        emit(tables[t])
                # Install checks/triggers/views before ordered inserts.
                for typ,name,tbl,sql in schemas:
                    if typ in ("index","trigger","view"):
                        emit(sql)
                    elif typ!="table":
                        raise ValueError("Unexpected schema object")
                counts = {}
                for t in ORDER:
                    if t not in tables:
                        continue
                    if t=="imagens":
                        counts[t] = 0
                        continue
                    cols = [row[1] for row in c.execute("PRAGMA table_info("+ident(t)+")")]
                    qcols = ",".join(ident(x) for x in cols)
                    prefix = "INSERT INTO "+ident(t)+"("+qcols+") VALUES("
                    count = 0
                    filter_current = ' WHERE EXISTS (SELECT 1 FROM questoes q WHERE q.id=respostas.questao_id AND q.tipo_representacao=respostas.representacao)' if t == "respostas" else ""
                    for row in c.execute("SELECT "+qcols+" FROM "+ident(t)+filter_current):
                        emit(prefix + ",".join(literal(v) for v in row) + ")")
                        count += 1
                    counts[t] = count
                omitted = c.execute("SELECT count(*) FROM imagens").fetchone()[0] if "imagens" in tables else 0
            return counts, omitted, historical
        except Exception:
            if wrote:
                dst.unlink()
            raise

if __name__ == "__main__":
    if len(sys.argv)!=3:
        raise SystemExit("Usage: python export_d1_sql_min.py SEALED.sqlite3 FRESH.sql")
    counts, omitted, historical = export_sqlite(sys.argv[1], sys.argv[2])
    print("Local SQL only; exported counts:", counts, "image BLOB rows omitted:", omitted, "historical response rows retained only in source:", historical)

