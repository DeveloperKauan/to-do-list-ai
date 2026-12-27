"""Leitor editorial offline do snapshot unificado; nunca API, autorização ou produção.

O chamador é um operador já autorizado no computador privado. O SHA esperado
vem de um manifesto privado confiável. Não expor este objeto em HTTP, não
registrar retornos, não servir bytes nem usar como fonte de treino/correção.
O arquivo selado e diretório são privativos do mesmo UID. Este leitor não
isola outro processo hostil do mesmo UID.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import stat

MODO = "somente-leitura-editorial-unificado-v1"
SCHEMA = "prepara-banco-privado-unificado-v1"
_SLOTS_F = frozenset("fuvest"+str(y) for y in (2018, 2019, 2021, 2022, 2024, 2026))
_SLOTS = frozenset(("provao", "enem", "hold_enem")) | _SLOTS_F
_ESTADOS = frozenset(("montada_privada", "montada_privada_hold", "reserva",
                      "hold_candidata", "hold_reserva", "exclusao_documental",
                      "anulada", "pendente_fonte"))
_FLAGS = ("qa_humana", "folha_definitiva", "treino_ativo", "pontuavel", "publicado")
_PRESENCA = ("tem_texto", "tem_opcoes_texto", "tem_inicio", "tem_dicas",
             "tem_resolucao", "tem_erro_comum")
_MEDIA_COUNTS = ("n_assets", "n_contextos_materiais", "n_recortes_contexto")
_META = ("id", "exame", "edicao", "ano_aplicacao", "caderno_id", "aplicacao",
         "fase", "dia", "serie", "variante", "idioma", "posicao", "pagina_pdf",
         "area", "disciplina", "assunto", "assunto_autoral", "habilidade", "estado",
         "tipo_conteudo", *_PRESENCA, *_MEDIA_COUNTS, "n_contextos_documentais",
         "qa_independente", *_FLAGS, "acessibilidade_pendente", "visual_checked")
_REF = _META + ("slot", "origem_id", "aplicacao_fonte", "estado_origem",
                "restricao", "prova_fonte", "folha_fonte", "autoridade_folha_aplicavel")
_FILTROS = frozenset(("exame", "edicao", "ano_aplicacao", "caderno_id", "aplicacao",
                      "serie", "fase", "dia", "variante", "idioma", "estado",
                      "disciplina", "assunto", "habilidade"))
_INTEIROS = {"edicao": (1900, 2100), "ano_aplicacao": (1900, 2100),
             "serie": (1, 3), "fase": (1, 2), "dia": (1, 2)}
_ENUMS = {"exame": frozenset(("provao", "enem", "fuvest")), "estado": _ESTADOS,
           "idioma": frozenset(("comum", "en", "es")),
           "aplicacao": frozenset(("principal", "extra", "reaplicacao", "regular"))}
_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,255}\Z")
_SHA = re.compile(r"[0-9a-f]{64}\Z")
_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*\Z")
_MAX_BLOB = 4*1024*1024
_MAX_TEXT = 400_000
_PNG = b"\x89PNG\r\n\x1a\n"
# Match Python str.strip whitespace in the SQL-only structural checks.
_SQL_WS = "char("+",".join(map(str,(9,10,11,12,13,28,29,30,31,32,133,160,5760,*range(8192,8203),8232,8233,8239,8287,12288)))+")"
def _sql_nonempty(expr):
    # Only called with static internal column/JSON expressions.
    return f"(length(trim({expr},{_SQL_WS}))>0 AND length({expr})<={_MAX_TEXT})"


class _Negada(Exception):
    pass


def _exigir(cond):
    if not cond:
        raise _Negada()


def _id(x):
    return type(x) is str and _ID.fullmatch(x) is not None


def _sha(x):
    return type(x) is str and _SHA.fullmatch(x) is not None


def _zero(x):
    return type(x) is int and x == 0


def _bit(x):
    return type(x) is int and x in (0, 1)


def _texto(x):
    return type(x) is str and 0 < len(x) <= _MAX_TEXT and bool(x.strip())


def _ft(slot, nome):
    # Both arguments are server-side constants after allowlisting the slot.
    _exigir(slot in _SLOTS_F and nome in (
        "occurrence", "source", "question", "option", "support", "answer_authority",
        "reserve", "annulment", "asset", "question_asset"))
    return "raw_"+slot+"__"+nome


def _allow(**tables):
    return {t: frozenset(cols.split()) for t, cols in tables.items()}


def _indisponivel():
    return {"situacao": "indisponivel"}


def _filtros(filtros):
    if filtros is None:
        return [], []
    if type(filtros) is not dict or len(filtros) > len(_FILTROS):
        raise ValueError("consulta_invalida")
    clauses, args = [], []
    for k, v in filtros.items():
        if type(k) is not str or k not in _FILTROS:
            raise ValueError("consulta_invalida")
        values = v if type(v) in (list, tuple) else [v]
        if not 1 <= len(values) <= 20:
            raise ValueError("consulta_invalida")
        checked = []
        for x in values:
            if k in _INTEIROS:
                a, b = _INTEIROS[k]
                if type(x) is not int or not a <= x <= b:
                    raise ValueError("consulta_invalida")
            else:
                if (type(x) is not str or not 1 <= len(x) <= 256 or
                        not x.strip() or any(ord(ch) < 32 or ord(ch) == 127 for ch in x) or
                        (k in _ENUMS and x not in _ENUMS[k]) or
                        (k == "caderno_id" and not _id(x))):
                    raise ValueError("consulta_invalida")
            if x in checked:
                raise ValueError("consulta_invalida")
            checked.append(x)
        clauses.append(k+" IN ("+",".join("?" for _ in checked)+")")
        args.extend(checked)
    return clauses, args


def _stamp(s):
    return (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns)


def _verificar_path(p):
    # The path is chosen by a trusted offline operator, not by a request.
    _exigir(p.is_absolute() and p.resolve(strict=True) == p)
    s = p.stat(follow_symlinks=False)
    d = p.parent.stat(follow_symlinks=False)
    _exigir(stat.S_ISREG(s.st_mode) and stat.S_ISDIR(d.st_mode) and
            s.st_uid == os.geteuid() == d.st_uid and s.st_mode & 0o077 == 0 and
            d.st_mode & 0o077 == 0)
    # Reject a real checkout/worktree, not a bare empty ancestor sentinel.
    _exigir(not any((x/".git").is_file() or (x/".git"/"HEAD").is_file()
                    for x in (p.parent, *p.parent.parents)))
    _exigir(not any(os.path.lexists(str(p)+suffix) for suffix in
                    ("-wal", "-shm", "-journal")))
    return _stamp(s)


def _validar_db(db):
    # Bootstrap, before installing the read authorizer. Only metadata/aggregates.
    _exigir(db.execute("PRAGMA query_only").fetchone()[0] == 1)
    _exigir(db.execute("PRAGMA trusted_schema").fetchone()[0] == 0)
    _exigir(all(r[1] in ("main", "temp") for r in db.execute("PRAGMA database_list")))
    table_types = {r[1]: r[2] for r in db.execute("PRAGMA main.table_list") if r[0] == "main"}
    _exigir(all(table_types.get(t) == "table" for t in
                ("metadado", "banco", "tabela_origem", "ocorrencia", "hold_anotacao")))
    _exigir(db.execute("SELECT valor FROM main.metadado WHERE chave='schema'").fetchone()[0] == SCHEMA)
    _exigir(db.execute("SELECT valor FROM main.metadado WHERE chave='gates'").fetchone()[0] == "todos fechados")
    slots = [r[0] for r in db.execute("SELECT slot FROM main.banco")]
    _exigir(len(slots) == len(_SLOTS) and set(slots) == _SLOTS)
    raw_names = set()
    for slot, nome, local in db.execute("SELECT slot,nome,nome_local FROM main.tabela_origem"):
        _exigir(slot in _SLOTS and type(nome) is str and _NAME.fullmatch(nome) and
                local == "raw_"+slot+"__"+nome and local not in raw_names and
                table_types.get(local) == "table")
        raw_names.add(local)
    esperadas = frozenset(["raw_enem__caderno","raw_enem__contexto","raw_enem__contexto_questao","raw_enem__fonte","raw_enem__fonte_revisao","raw_enem__imagem","raw_enem__metadado","raw_enem__nominal","raw_enem__pack_revisao_privado","raw_enem__questao","raw_enem__reserva","raw_enem__reserva_revisao","raw_fuvest2018__annulment","raw_fuvest2018__answer_authority","raw_fuvest2018__asset","raw_fuvest2018__occurrence","raw_fuvest2018__option","raw_fuvest2018__qa_overlay_privado","raw_fuvest2018__qa_parecer_privado","raw_fuvest2018__question","raw_fuvest2018__question_asset","raw_fuvest2018__question_format_metadata","raw_fuvest2018__reserve","raw_fuvest2018__source","raw_fuvest2018__support","raw_fuvest2018__tranche","raw_fuvest2019__annulment","raw_fuvest2019__answer_authority","raw_fuvest2019__asset","raw_fuvest2019__occurrence","raw_fuvest2019__option","raw_fuvest2019__qa_overlay_privado","raw_fuvest2019__qa_parecer_privado","raw_fuvest2019__question","raw_fuvest2019__question_asset","raw_fuvest2019__question_format_metadata","raw_fuvest2019__reserve","raw_fuvest2019__source","raw_fuvest2019__support","raw_fuvest2019__tranche","raw_fuvest2021__annulment","raw_fuvest2021__answer_authority","raw_fuvest2021__asset","raw_fuvest2021__occurrence","raw_fuvest2021__option","raw_fuvest2021__qa_overlay_privado","raw_fuvest2021__qa_parecer_privado","raw_fuvest2021__question","raw_fuvest2021__question_asset","raw_fuvest2021__question_format_metadata","raw_fuvest2021__reserve","raw_fuvest2021__source","raw_fuvest2021__support","raw_fuvest2021__tranche","raw_fuvest2022__annulment","raw_fuvest2022__answer_authority","raw_fuvest2022__asset","raw_fuvest2022__occurrence","raw_fuvest2022__option","raw_fuvest2022__qa_parecer_privado","raw_fuvest2022__question","raw_fuvest2022__question_asset","raw_fuvest2022__question_format_metadata","raw_fuvest2022__reserve","raw_fuvest2022__source","raw_fuvest2022__support","raw_fuvest2022__tranche","raw_fuvest2024__answer_authority","raw_fuvest2024__asset","raw_fuvest2024__occurrence","raw_fuvest2024__option","raw_fuvest2024__qa_parecer_privado","raw_fuvest2024__question","raw_fuvest2024__question_asset","raw_fuvest2024__reserve","raw_fuvest2024__source","raw_fuvest2024__support","raw_fuvest2024__tranche","raw_fuvest2026__annulment","raw_fuvest2026__answer_authority","raw_fuvest2026__asset","raw_fuvest2026__occurrence","raw_fuvest2026__option","raw_fuvest2026__qa_overlay_privado","raw_fuvest2026__qa_parecer_privado","raw_fuvest2026__question","raw_fuvest2026__question_asset","raw_fuvest2026__reserve","raw_fuvest2026__source","raw_fuvest2026__support","raw_fuvest2026__tranche","raw_hold_enem__hold_aviso","raw_hold_enem__hold_caderno","raw_hold_enem__hold_fonte","raw_hold_enem__hold_ocorrencia","raw_hold_enem__hold_pino","raw_provao__fonte","raw_provao__imagem","raw_provao__metadado","raw_provao__qa_cas_privado","raw_provao__qa_evidencia_privada","raw_provao__qa_lote_metadado_privado","raw_provao__questao","raw_provao__reserva"])
    _exigir(raw_names == esperadas == {t for t in table_types if t.startswith("raw_")})
    base_tables = {"banco","tabela_origem","indice_origem","metadado","catalogo_documental","ocorrencia","hold_anotacao","entrega_privacidade"}
    _exigir({t for t,k in table_types.items() if not t.startswith("sqlite_") and k=="table"} == base_tables | esperadas)
    _exigir({t for t,k in table_types.items() if k=="view"} == {"cobertura_por_edicao","consulta_privada_metadados"})
    _exigir(not any(k not in ("table","view") for t,k in table_types.items() if not t.startswith("sqlite_")))
    _exigir(not db.execute("SELECT 1 FROM main.sqlite_schema WHERE type='trigger' LIMIT 1").fetchone())
    required = {"raw_provao__"+t for t in ("questao", "fonte", "imagem", "reserva", "qa_evidencia_privada")}
    required |= {"raw_enem__"+t for t in ("questao", "nominal", "caderno", "fonte", "reserva",
                                         "imagem", "contexto", "contexto_questao")}
    for s in _SLOTS_F:
        required |= {_ft(s, t) for t in ("occurrence", "source", "question", "option", "support",
                                         "answer_authority", "reserve", "asset", "question_asset")}
        if s in ("fuvest2018", "fuvest2019", "fuvest2021", "fuvest2022", "fuvest2026"):
            required.add(_ft(s, "annulment"))
    _exigir(required <= raw_names)
    _exigir(set(_REF) <= {r[1] for r in db.execute("PRAGMA main.table_info(ocorrencia)")})
    where = " OR ".join("typeof("+k+")<>'integer' OR "+k+" IS NOT 0" for k in _FLAGS)
    _exigir(db.execute("SELECT COUNT(*) FROM main.ocorrencia WHERE "+where).fetchone()[0] == 0)
    _exigir(db.execute("SELECT COUNT(*) FROM main.ocorrencia WHERE slot='hold_enem'").fetchone()[0] == 0)
    _exigir(db.execute("PRAGMA quick_check").fetchone()[0] == "ok")
    _exigir(db.execute("PRAGMA foreign_key_check").fetchone() is None)


def abrir_consulta_privada(caminho, *, modo, sha256_esperado):
    """Open one pinned and sealed private file, read-only. No default path."""
    db = None
    try:
        _exigir(type(modo) is str and modo == MODO and _sha(sha256_esperado))
        _exigir(isinstance(caminho, (str, Path)))
        p = Path(caminho)
        _exigir(p.is_absolute())
        before = _verificar_path(p)
        fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW)
        with os.fdopen(fd, "rb") as f:
            _exigir(_stamp(os.fstat(f.fileno())) == before)
            _exigir(hashlib.file_digest(f, "sha256").hexdigest() == sha256_esperado)
            _exigir(_stamp(os.fstat(f.fileno())) == before)
        _exigir(_verificar_path(p) == before)
        db = sqlite3.connect(p.as_uri()+"?mode=ro&immutable=1", uri=True, cached_statements=0)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA temp_store=MEMORY")
        _validar_db(db)
        _exigir(_verificar_path(p) == before)
        def check():
            _exigir(_verificar_path(p) == before)
        return _Leitor(db, check)
    except (_Negada, OSError, ValueError, TypeError, IndexError, sqlite3.Error):
        if db is not None:
            db.close()
        raise ValueError("snapshot_indisponivel") from None


class _Leitor:
    """Internal process-local reader. Public entry is abrir_consulta_privada."""
    def __init__(self, db, check):
        self._db = db
        self._check = check
        self._closed = False
        self._permitidas = {}
        self._funcoes = frozenset()
        db.row_factory = sqlite3.Row
        db.set_authorizer(self._autorizar)

    def _autorizar(self, action, a, b, database, trigger):
        if trigger is not None:
            return sqlite3.SQLITE_DENY
        if action == sqlite3.SQLITE_SELECT:
            return sqlite3.SQLITE_OK
        if action == sqlite3.SQLITE_READ and database == "main" and b in self._permitidas.get(a, ()):
            return sqlite3.SQLITE_OK
        if action == sqlite3.SQLITE_FUNCTION and b in self._funcoes:
            return sqlite3.SQLITE_OK
        return sqlite3.SQLITE_DENY

    def _rows(self, sql, pars=(), *, allow, funcs=()):
        _exigir(not self._closed)
        self._check()
        # No caller SQL. Every statement and identifier is selected internally.
        self._permitidas = allow
        self._funcoes = frozenset(funcs)
        try:
            out = self._db.execute(sql, pars).fetchall()
            self._check()
            return [dict(r) for r in out]
        finally:
            self._permitidas = {}
            self._funcoes = frozenset()

    def _one(self, sql, pars=(), *, allow, funcs=()):
        rows = self._rows(sql, pars, allow=allow, funcs=funcs)
        _exigir(len(rows) == 1)
        return rows[0]

    def fechar(self):
        if not self._closed:
            self._closed = True
            self._db.close()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.fechar()

    def listar(self, *, filtros=None, limite=50, cursor=None):
        """Only nominal metadata; cursor is an exact last ID, not authority."""
        if type(limite) is not int or not 1 <= limite <= 100 or (cursor is not None and not _id(cursor)):
            raise ValueError("consulta_invalida")
        clauses, args = _filtros(filtros)
        if cursor is not None:
            clauses.append("id > ? COLLATE BINARY")
            args.append(cursor)
        sql = "SELECT "+",".join(_META)+",restricao IS NOT NULL AS restricao_presente FROM main.ocorrencia"
        if clauses:
            sql += " WHERE "+" AND ".join(clauses)
        sql += " ORDER BY id COLLATE BINARY LIMIT ?"
        args.append(limite+1)
        try:
            rows = self._rows(sql, tuple(args), allow={"ocorrencia": frozenset((*_META,"restricao"))})
            page = rows[:limite]
            _exigir(all(all(_zero(r[k]) for k in _FLAGS) for r in page))
            return {"itens": page, "proximo": page[-1]["id"] if len(rows)>limite else None,
                    "escopo": "metadados_editoriais_privados"}
        except (_Negada, sqlite3.Error, OSError, TypeError, ValueError):
            raise ValueError("consulta_indisponivel") from None

    def _ref(self, qid):
        _exigir(_id(qid))
        state = self._one("SELECT id,estado,restricao IS NOT NULL AS restrita,"+",".join(_FLAGS)+" FROM main.ocorrencia WHERE id=? COLLATE BINARY",
                          (qid,),allow={"ocorrencia":frozenset(("id","estado","restricao",*_FLAGS))})
        _exigir(state["id"]==qid and state["estado"]=="montada_privada" and _zero(state["restrita"]) and all(_zero(state[k]) for k in _FLAGS))
        r = self._one("SELECT "+",".join(_REF)+" FROM main.ocorrencia WHERE id=? COLLATE BINARY",
                      (qid,), allow={"ocorrencia": frozenset(_REF)})
        _exigir(r["id"] == qid == r["origem_id"] and r["slot"] in _SLOTS-{ "hold_enem" } and
                r["estado"] == "montada_privada" and r["restricao"] is None and
                all(_zero(r[k]) for k in _FLAGS) and all(_bit(r[k]) for k in _PRESENCA) and
                all(type(r[k]) is int and 0<=r[k]<=64 for k in _MEDIA_COUNTS) and
                _id(r["caderno_id"]) and type(r["posicao"]) is int and r["posicao"] > 0 and
                type(r["pagina_pdf"]) is int and r["pagina_pdf"] > 0)
        if r["slot"] == "provao":
            _exigir(r["exame"] == "provao")
            self._provao(r)
        elif r["slot"] == "enem":
            _exigir(r["exame"] == "enem")
            self._enem(r)
        else:
            _exigir(r["exame"] == "fuvest" and r["slot"] in _SLOTS_F)
            self._fuvest(r)
        return r

    def _provao(self, r):
        q = self._one("SELECT id,caderno_id,posicao,pagina_pdf,prova_fonte,folha_fonte,tipo_conteudo,revisao_status,folha_definitiva,treino_ativo,pontuavel,publicado FROM main.raw_provao__questao WHERE id=?",
            (r["origem_id"],), allow=_allow(raw_provao__questao="id caderno_id posicao pagina_pdf prova_fonte folha_fonte tipo_conteudo revisao_status folha_definitiva treino_ativo pontuavel publicado"))
        _exigir(all(q[k] == r[k] for k in ("id", "caderno_id", "posicao", "pagina_pdf", "prova_fonte", "folha_fonte", "tipo_conteudo")) and q["revisao_status"] == r["estado_origem"] == "privada_pendente" and all(_zero(q[k]) for k in _FLAGS[1:]))
        _exigir(_id(q["prova_fonte"]) and _id(q["folha_fonte"]) and q["prova_fonte"] != q["folha_fonte"])
        fs = self._rows("SELECT fonte_id,edicao,aplicacao,serie,dia,papel,paginas,custodia_verificada FROM main.raw_provao__fonte WHERE fonte_id IN (?,?)",
            (q["prova_fonte"], q["folha_fonte"]), allow=_allow(raw_provao__fonte="fonte_id edicao aplicacao serie dia papel paginas custodia_verificada"))
        _exigir(len(fs)==2)
        fs = {x["fonte_id"]: x for x in fs}
        for k, role in (("prova_fonte","prova"),("folha_fonte","gabarito")):
            f = fs.get(q[k])
            _exigir(f is not None and f["papel"] == role and f["custodia_verificada"] == 1 and
                    f["edicao"] == r["edicao"] and f["serie"] == r["serie"] and
                    f["aplicacao"] == r["aplicacao_fonte"] and
                    {"ling-nat":1,"mat-hum":2}.get(f["dia"]) == r["dia"])
        _exigir(q["pagina_pdf"] <= fs[q["prova_fonte"]]["paginas"])
        _exigir(not self._rows("SELECT id FROM main.raw_provao__qa_evidencia_privada WHERE id=? AND (resultado='HOLD_EDITORIAL' OR (criterio='rotulos_alternativas' AND resultado='pendente_triagem'))",
            (r["id"],), allow=_allow(raw_provao__qa_evidencia_privada="id criterio resultado")))
        _exigir(not self._rows("SELECT posicao FROM main.raw_provao__reserva WHERE caderno_id=? AND posicao=?",
            (r["caderno_id"], r["posicao"]), allow=_allow(raw_provao__reserva="caderno_id posicao")))

    def _enem(self, r):
        n = self._one("SELECT n.id,n.caderno_id,n.posicao,n.pagina_pdf,n.idioma,n.estado,c.edicao,c.ano_aplicacao,c.dia,c.aplicacao FROM main.raw_enem__nominal n JOIN main.raw_enem__caderno c ON c.id=n.caderno_id WHERE n.id=?",
            (r["origem_id"],), allow=_allow(raw_enem__nominal="id caderno_id posicao pagina_pdf idioma estado", raw_enem__caderno="id edicao ano_aplicacao dia aplicacao"))
        _exigir(all(n[k] == r[k] for k in ("id","caderno_id","posicao","pagina_pdf","idioma","edicao","ano_aplicacao","dia","aplicacao")) and n["estado"] == "consultavel")
        q = self._one("SELECT nominal_id,prova_fonte,folha_fonte,tipo,qa_humana,folha_definitiva,treino_ativo,pontuavel,publicado FROM main.raw_enem__questao WHERE nominal_id=?",
            (r["origem_id"],), allow=_allow(raw_enem__questao="nominal_id prova_fonte folha_fonte tipo qa_humana folha_definitiva treino_ativo pontuavel publicado"))
        _exigir(q["nominal_id"] == r["id"] and q["tipo"] == r["tipo_conteudo"] and
                all(q[k] == r[k] and _id(q[k]) for k in ("prova_fonte","folha_fonte")) and
                q["prova_fonte"] != q["folha_fonte"] and all(_zero(q[k]) for k in _FLAGS))
        for k, role in (("prova_fonte","prova"),("folha_fonte","gabarito")):
            f = self._one("SELECT id,caderno_id,papel,paginas,sha256 FROM main.raw_enem__fonte WHERE id=?",
                (q[k],), allow=_allow(raw_enem__fonte="id caderno_id papel paginas sha256"))
            _exigir(f["id"] == q[k] and f["caderno_id"] == r["caderno_id"] and f["papel"] == role and _sha(f["sha256"]))
            if role == "prova":
                _exigir(r["pagina_pdf"] <= f["paginas"])
        _exigir(not self._rows("SELECT nominal_id FROM main.raw_enem__reserva WHERE nominal_id=?", (r["id"],), allow=_allow(raw_enem__reserva="nominal_id")))
        _exigir(not self._rows("SELECT nominal_id FROM main.hold_anotacao WHERE nominal_id=?", (r["id"],), allow=_allow(hold_anotacao="nominal_id")))

    def _fuvest(self, r):
        slot=r["slot"]
        o, q, s, a, reserve = (_ft(slot,t) for t in ("occurrence","question","source","answer_authority","reserve"))
        _exigir(r["edicao"] == int(slot[-4:]) and r["fase"] == 1 and r["aplicacao"] == "regular")
        v = self._one(f"SELECT id,source_id,position,page,status,active,scoring,rights_independent,qa_human,published FROM main.{o} WHERE id=?", (r["origem_id"],), allow={o:frozenset("id source_id position page status active scoring rights_independent qa_human published".split())})
        _exigir(v["id"] == r["id"] and v["position"] == r["posicao"] and v["page"] == r["pagina_pdf"] and
                v["status"] == r["estado_origem"] == "candidata_completa_em_bancada_extracao_literal_e_recortes" and
                str(v["source_id"]) == r["prova_fonte"] and all(_zero(v[k]) for k in ("active","scoring","rights_independent","qa_human","published")))
        qv = self._one(f"SELECT id,formato FROM main.{q} WHERE id=?", (r["id"],), allow={q:frozenset(("id","formato"))})
        _exigir(qv["formato"] == r["tipo_conteudo"])
        aa_cols = "id applicable" if slot=="fuvest2024" else "id applicable sheet_id"
        av = self._one(f"SELECT {','.join(aa_cols.split())} FROM main.{a} WHERE id=?", (r["id"],), allow={a:frozenset(aa_cols.split())})
        _exigir(_zero(av["applicable"]) and _zero(r["autoridade_folha_aplicavel"]))
        def fonte(sid):
            return self._one(f"SELECT id,sha256,json_extract(metadata_json,'$.tipo') AS tipo,json_type(metadata_json,'$.folhaPaginaPdf') AS folha_tipo FROM main.{s} WHERE id=?",
                (sid,), allow={s:frozenset(("id","sha256","metadata_json"))}, funcs=("json_extract","json_type"))
        fs=fonte(v["source_id"])
        _exigir(_sha(fs["sha256"]))
        if slot=="fuvest2024":
            _exigir(fs["tipo"]=="caderno_e_folha_retificada_em_pdf_combinado" and fs["folha_tipo"]=="integer" and r["folha_fonte"]==str(v["source_id"]))
        else:
            _exigir(type(av["sheet_id"]) is int and av["sheet_id"]!=v["source_id"] and r["folha_fonte"]==str(av["sheet_id"]) and fs["tipo"]=="caderno_fonte_institucional_alternativa")
            ff=fonte(av["sheet_id"])
            _exigir(_sha(ff["sha256"]) and ff["folha_tipo"]=="integer" and ff["tipo"] in ("folha_fonte_institucional_alternativa_propria","folha_retificada_fonte_institucional_alternativa"))
            an=_ft(slot,"annulment")
            _exigir(not self._rows(f"SELECT id FROM main.{an} WHERE id=?", (r["id"],), allow={an:frozenset(("id",))}))
        _exigir(not self._rows(f"SELECT id FROM main.{reserve} WHERE id=?", (r["id"],), allow={reserve:frozenset(("id",))}))

    def _descritores(self, r):
        qid=r["id"]
        ctx=[]
        if r["slot"]=="provao":
            ims=self._rows("SELECT asset_id AS id,tipo,sha256,length(bytes) AS tamanho_bytes FROM main.raw_provao__imagem WHERE questao_id=? ORDER BY asset_id COLLATE BINARY", (qid,),
                allow=_allow(raw_provao__imagem="asset_id tipo sha256 bytes questao_id"), funcs=("length",))
            _exigir(sum(x["tipo"]=="recorte_contexto" for x in ims)==r["n_recortes_contexto"])
            _exigir(all(x["tipo"] in ("figura","recorte_contexto","recorte_continuacao","recorte_integral") for x in ims))
            if r["tipo_conteudo"]=="recorte_integral_texto_auxiliar":
                _exigir(sum(x["tipo"]=="recorte_integral" for x in ims)==1)
        elif r["slot"]=="enem":
            ims=self._rows("SELECT asset_id AS id,tipo,sha256,length(conteudo) AS tamanho_bytes,pagina_pdf FROM main.raw_enem__imagem WHERE nominal_id=? ORDER BY asset_id COLLATE BINARY", (qid,),
                allow=_allow(raw_enem__imagem="asset_id tipo sha256 conteudo pagina_pdf nominal_id"), funcs=("length",))
            ctx=self._rows("SELECT c.id,c.sha256,length(c.conteudo) AS tamanho_bytes,c.pagina_pdf,c.fonte_id FROM main.raw_enem__contexto_questao l JOIN main.raw_enem__contexto c ON c.id=l.contexto_id WHERE l.nominal_id=? ORDER BY c.id COLLATE BINARY", (qid,),
                allow=_allow(raw_enem__contexto_questao="nominal_id contexto_id", raw_enem__contexto="id sha256 conteudo pagina_pdf fonte_id"), funcs=("length",))
            _exigir(all(x["tipo"] in ("figura","recorte_integral") for x in ims))
            _exigir(all(x["fonte_id"]==r["prova_fonte"] for x in ctx))
            for x in ctx:
                x.pop("fonte_id")
                x["tipo"]="recorte_contexto"
            if r["tipo_conteudo"]=="recorte_integral":
                _exigir(any(x["tipo"]=="recorte_integral" for x in ims))
            if r["tipo_conteudo"]=="texto_e_figura":
                _exigir(any(x["tipo"]=="figura" for x in ims))
        else:
            a,l=_ft(r["slot"],"asset"),_ft(r["slot"],"question_asset")
            ims=self._rows(f"SELECT a.id,a.type AS tipo,a.sha256,a.bytes AS tamanho_bytes,a.page AS pagina_pdf,a.source_id FROM main.{l} l JOIN main.{a} a ON a.id=l.asset_id WHERE l.question_id=? ORDER BY l.ordinal,a.id COLLATE BINARY", (qid,),
                allow={a:frozenset("id type sha256 bytes page source_id".split()),l:frozenset("asset_id question_id ordinal".split())})
            _exigir(all(str(x["source_id"])==r["prova_fonte"] for x in ims))
            for x in ims:
                x.pop("source_id")
            if r["tipo_conteudo"]=="objetiva_5_alternativas_graficas":
                _exigir(any(x["tipo"]=="conferencia_opcoes_graficas" for x in ims))
        _exigir(len(ims)==r["n_assets"] and len(ctx)==r["n_contextos_materiais"] and
                len({x["id"] for x in ims})==len(ims) and len({x["id"] for x in ctx})==len(ctx))
        _exigir(all(_id(x["id"]) and _sha(x["sha256"]) and _texto(x["tipo"]) and
                    type(x["tamanho_bytes"]) is int and 0<x["tamanho_bytes"]<=_MAX_BLOB and
                    ("pagina_pdf" not in x or type(x["pagina_pdf"]) is int and x["pagina_pdf"]>0)
                    for x in ims+ctx))
        return ims,ctx

    def _estrutura(self, r):
        # Boolean checks only. Never load raw alternatives while reading a hint/media.
        qid=r["id"]
        if r["slot"] in ("enem","provao"):
            t="raw_"+r["slot"]+"__questao"
            ident="id" if r["slot"]=="provao" else "nominal_id"
            col="texto" if r["slot"]=="provao" else "enunciado"
            kind=r["tipo_conteudo"]
            crop=kind in ("recorte_integral","recorte_integral_texto_auxiliar")
            _exigir((r["slot"]=="provao" and kind in ("texto_conferido","texto_com_recorte_contexto","recorte_integral_texto_auxiliar")) or
                    (r["slot"]=="enem" and kind in ("texto_completo","texto_e_figura","recorte_integral")))
            if crop:
                _exigir(r["tem_texto"]==r["tem_opcoes_texto"]==0)
                check_text=_sql_nonempty(col) if r["slot"]=="provao" else f"({col} IS NULL OR {_sql_nonempty(col)})"
                v=self._one(f"SELECT coalesce(({check_text}) AND alternativas_json IS NULL,0) AS ok FROM main.{t} WHERE {ident}=?",
                    (qid,),allow={t:frozenset((ident,col,"alternativas_json"))},funcs=("length","trim","coalesce","char"))
                _exigir(v["ok"]==1)
            else:
                _exigir(r["tem_texto"]==r["tem_opcoes_texto"]==1)
                checks=" AND ".join(f"json_type(alternativas_json,'$[{i}]')='text' AND "+_sql_nonempty(f"json_extract(alternativas_json,'$[{i}]')") for i in range(5))
                sql=f"SELECT CASE WHEN json_valid(alternativas_json) THEN coalesce({_sql_nonempty(col)} AND json_type(alternativas_json)='array' AND json_array_length(alternativas_json)=5 AND ({checks}),0) ELSE 0 END AS ok FROM main.{t} WHERE {ident}=?"
                v=self._one(sql,(qid,),allow={t:frozenset((ident,col,"alternativas_json"))},
                            funcs=("json_valid","json_type","json_array_length","json_extract","length","trim","coalesce","char"))
                _exigir(v["ok"]==1)
        else:
            q=_ft(r["slot"],"question")
            v=self._one(f"SELECT coalesce({_sql_nonempty('enunciado')},0) AS ok FROM main.{q} WHERE id=?", (qid,),
                        allow={q:frozenset(("id","enunciado"))},funcs=("length","trim","coalesce","char"))
            _exigir(v["ok"]==1 and r["tem_texto"]==1)
            kind=r["tipo_conteudo"]
            if kind=="objetiva_5_alternativas_graficas":
                _exigir(r["tem_opcoes_texto"]==0)
            else:
                _exigir(kind=="objetiva_5_alternativas" and r["tem_opcoes_texto"]==1)
                t=_ft(r["slot"],"option")
                a=self._rows(f"SELECT ordinal,coalesce({_sql_nonempty('body')},0) AS ok FROM main.{t} WHERE question_id=? ORDER BY ordinal",
                            (qid,),allow={t:frozenset(("ordinal","body","question_id"))}, funcs=("length","trim","coalesce","char"))
                _exigir([x["ordinal"] for x in a]==list(range(5)) and all(x["ok"]==1 for x in a))

    def _ambiente(self, qid):
        r=self._ref(qid)
        self._estrutura(r)
        ims,ctx=self._descritores(r)
        return r,ims,ctx

    def resolver(self, qid):
        """Corpo editorial somente; solução e dicas não são carregadas aqui."""
        try:
            r,ims,ctx=self._ambiente(qid)
            kind=r["tipo_conteudo"]
            aux=None
            opts=None
            if r["slot"]=="provao":
                d=self._one("SELECT texto,alternativas_json FROM main.raw_provao__questao WHERE id=?", (qid,),
                    allow=_allow(raw_provao__questao="id texto alternativas_json"))
                if kind=="recorte_integral_texto_auxiliar":
                    _exigir(r["tem_texto"]==r["tem_opcoes_texto"]==0 and d["alternativas_json"] is None and _texto(d["texto"]))
                    text=None
                    aux=d["texto"]
                else:
                    _exigir(kind in ("texto_conferido","texto_com_recorte_contexto") and r["tem_texto"]==r["tem_opcoes_texto"]==1)
                    text=d["texto"]
                    opts=json.loads(d["alternativas_json"])
            elif r["slot"]=="enem":
                d=self._one("SELECT enunciado,alternativas_json FROM main.raw_enem__questao WHERE nominal_id=?", (qid,),
                    allow=_allow(raw_enem__questao="nominal_id enunciado alternativas_json"))
                if kind=="recorte_integral":
                    _exigir(r["tem_texto"]==r["tem_opcoes_texto"]==0 and d["alternativas_json"] is None)
                    text=None
                    aux=d["enunciado"]
                    _exigir(aux is None or _texto(aux))
                else:
                    _exigir(kind in ("texto_completo","texto_e_figura") and r["tem_texto"]==r["tem_opcoes_texto"]==1)
                    text=d["enunciado"]
                    opts=json.loads(d["alternativas_json"])
            else:
                q=_ft(r["slot"],"question")
                text=self._one(f"SELECT enunciado FROM main.{q} WHERE id=?", (qid,),
                    allow={q:frozenset(("id","enunciado"))})["enunciado"]
                _exigir(r["tem_texto"]==1)
                if kind=="objetiva_5_alternativas_graficas":
                    _exigir(r["tem_opcoes_texto"]==0)
                    # Deliberately never read placeholder bodies.
                else:
                    _exigir(kind=="objetiva_5_alternativas" and r["tem_opcoes_texto"]==1)
                    o=_ft(r["slot"],"option")
                    rows=self._rows(f"SELECT ordinal,body FROM main.{o} WHERE question_id=? ORDER BY ordinal", (qid,),
                        allow={o:frozenset(("ordinal","body","question_id"))})
                    _exigir([x["ordinal"] for x in rows]==list(range(5)))
                    opts=[x["body"] for x in rows]
            _exigir((r["tem_texto"]==1 and _texto(text)) or (r["tem_texto"]==0 and text is None))
            _exigir((r["tem_opcoes_texto"]==1 and type(opts) is list and len(opts)==5 and all(_texto(x) for x in opts)) or (r["tem_opcoes_texto"]==0 and opts is None))
            return {"situacao":"montada_privada", "metadados":{k:r[k] for k in _META},
                    "enunciado":text,"texto_auxiliar":aux,"alternativas_textuais":opts,
                    "opcoes_graficas":kind=="objetiva_5_alternativas_graficas",
                    "recorte_integral":kind in ("recorte_integral","recorte_integral_texto_auxiliar"),
                    "imagens":ims,"contextos":ctx}
        except (_Negada, sqlite3.Error, OSError, ValueError, TypeError, KeyError, OverflowError):
            return _indisponivel()

    def ler_apoio(self, qid, etapa):
        """Explicit stage; solution optional erro_comum. No answer field."""
        if type(etapa) is not str or etapa not in ("como_comecar","dica_1","dica_2","resolucao"):
            return _indisponivel()
        try:
            r,_,_=self._ambiente(qid)
            flag={"como_comecar":"tem_inicio","dica_1":"tem_dicas","dica_2":"tem_dicas","resolucao":"tem_resolucao"}[etapa]
            _exigir(r[flag]==1)
            idx={"dica_1":0,"dica_2":1}.get(etapa)
            if r["slot"] in ("provao","enem"):
                t="raw_"+r["slot"]+"__questao"
                ident="id" if r["slot"]=="provao" else "nominal_id"
                if idx is not None:
                    x=self._one(f"SELECT json_array_length(dicas_json) AS n,json_extract(dicas_json,?) AS texto FROM main.{t} WHERE {ident}=?", (f"$[{idx}]",qid),
                        allow={t:frozenset((ident,"dicas_json"))}, funcs=("json_array_length","json_extract"))
                    _exigir(x["n"]==2)
                elif etapa=="resolucao":
                    x=self._one(f"SELECT resolucao AS texto,erro_comum FROM main.{t} WHERE {ident}=?", (qid,), allow={t:frozenset((ident,"resolucao","erro_comum"))})
                else:
                    x=self._one(f"SELECT como_comecar AS texto FROM main.{t} WHERE {ident}=?", (qid,), allow={t:frozenset((ident,"como_comecar"))})
            else:
                t=_ft(r["slot"],"support")
                col={"como_comecar":"inicio","dica_1":"dica1","dica_2":"dica2","resolucao":"resolucao"}[etapa]
                if etapa=="resolucao":
                    x=self._one(f"SELECT {col} AS texto,erro_comum FROM main.{t} WHERE id=?", (qid,), allow={t:frozenset(("id",col,"erro_comum"))})
                else:
                    x=self._one(f"SELECT {col} AS texto FROM main.{t} WHERE id=?", (qid,), allow={t:frozenset(("id",col))})
            _exigir(_texto(x["texto"]))
            out={"situacao":"apoio_privado","etapa":etapa,"texto":x["texto"]}
            if etapa=="resolucao":
                erro=x["erro_comum"]
                _exigir((r["tem_erro_comum"]==1 and _texto(erro)) or (r["tem_erro_comum"]==0 and erro in (None,"")))
                out["erro_comum"]=erro if r["tem_erro_comum"]==1 else None
            return out
        except (_Negada, sqlite3.Error, OSError, ValueError, TypeError, KeyError, OverflowError):
            return _indisponivel()

    def _png(self, b, desc):
        _exigir(type(b) is bytes and len(b)==desc["tamanho_bytes"] and b.startswith(_PNG) and
                hashlib.sha256(b).hexdigest()==desc["sha256"])
        return b

    def ler_midia(self, qid, asset_id):
        """Only bytes of the exact occurrence+asset, privately, after SHA."""
        try:
            _exigir(_id(asset_id))
            r,ims,_=self._ambiente(qid)
            found=[x for x in ims if x["id"]==asset_id]
            _exigir(len(found)==1)
            desc=found[0]
            if r["slot"]=="provao":
                x=self._one("SELECT bytes AS png,alt FROM main.raw_provao__imagem WHERE questao_id=? AND asset_id=?",(qid,asset_id),allow=_allow(raw_provao__imagem="questao_id asset_id bytes alt"))
            elif r["slot"]=="enem":
                x=self._one("SELECT conteudo AS png,alt FROM main.raw_enem__imagem WHERE nominal_id=? AND asset_id=?",(qid,asset_id),allow=_allow(raw_enem__imagem="nominal_id asset_id conteudo alt"))
            else:
                a,l=_ft(r["slot"],"asset"),_ft(r["slot"],"question_asset")
                x=self._one(f"SELECT a.png,a.alt FROM main.{l} l JOIN main.{a} a ON a.id=l.asset_id WHERE l.question_id=? AND a.id=?",(qid,asset_id),allow={a:frozenset(("id","png","alt")),l:frozenset(("asset_id","question_id"))})
            _exigir(x["alt"] is None or type(x["alt"]) is str and len(x["alt"])<=_MAX_TEXT)
            return {"situacao":"midia_privada","descritor":desc,"mime":"image/png","bytes":self._png(x["png"],desc),"alt":x["alt"] if _texto(x["alt"]) else None}
        except (_Negada, sqlite3.Error, OSError, ValueError, TypeError, KeyError, OverflowError):
            return _indisponivel()

    def ler_contexto(self, qid, contexto_id):
        """Shared ENEM context requires this exact member's link."""
        try:
            _exigir(_id(contexto_id))
            r,_,ctx=self._ambiente(qid)
            found=[x for x in ctx if x["id"]==contexto_id]
            _exigir(r["slot"]=="enem" and len(found)==1)
            desc=found[0]
            x=self._one("SELECT c.conteudo AS png,c.credito FROM main.raw_enem__contexto_questao l JOIN main.raw_enem__contexto c ON c.id=l.contexto_id WHERE l.nominal_id=? AND c.id=? AND c.fonte_id=?",(qid,contexto_id,r["prova_fonte"]),
                allow=_allow(raw_enem__contexto_questao="nominal_id contexto_id",raw_enem__contexto="id fonte_id conteudo credito"))
            _exigir(x["credito"] is None or type(x["credito"]) is str and len(x["credito"])<=_MAX_TEXT)
            return {"situacao":"contexto_privado","descritor":desc,"mime":"image/png","bytes":self._png(x["png"],desc),"credito":x["credito"] if _texto(x["credito"]) else None}
        except (_Negada, sqlite3.Error, OSError, ValueError, TypeError, KeyError, OverflowError):
            return _indisponivel()
