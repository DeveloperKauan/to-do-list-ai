"""Leitura privada offline de dois complementos selados (v1).
Não é API, identidade, autenticação, leitor de gabarito, acessibilidade atestada,
treino ou publisher. Não modifica, ATTACH, mescla, nem substitui o leitor base.
Arquivo e operador confiáveis; não isola outro processo hostil do mesmo UID.
"""
from pathlib import Path
import hashlib
import json
import math
import os
import re
import sqlite3
import stat
import unicodedata

MODO = "somente-complementos-editoriais-privados-v1"
BASE_SHA = "c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b"
ACESS_SHA = "29b38e7e1cc895a4e9a82b5ecf9f207889754af859cd6fce301cb4f49a7bcb09"
ERRO_SHA = "691fad663c05adab285ae98e6227108dc37a5d84a2fcdbeb829404eb68c2f46a"
ORIGEM_PV_SHA = "90e1c41f775d8c6212327a05a0a81f033bf3ea1989befad7b14bcd468111c760"
PINS = ((BASE_SHA,416501760),(ACESS_SHA,204800),(ERRO_SHA,86016))
AC_LOTES = {
    "6359df6f6361407084e596471cb429c6a2ef8a5015697253fadf7f58678a883e":(14,{
        "6495b98787dde2838dd5a86daa09c4e733e9a7418c305bc1143990a115527ab8",
        "482fa5ee5e5fbd49f49d70b974bad6978256335ed76ee5a31031f52197eec37e",
        "e48403723fefadc349fc0de3089650e14e376d7af037cad56b86287fc5f3f38f"}),
    "8ead5d7d7a685ae2842e7fc65e6b874a6ae8c32fe3a34f15b7100e77113169d3":(21,{
        "70f75ad693b93179692cc3852185af26e874291648826a0518877a92c67cf626",
        "666e955eecae1c4ba016027005d3a751c6dc061880959b47ebc9421fda00d955"}),
    "6c521d2c89acab3a722ce1e15addaff3f61b4586d656e0024f7a80c195401fc9":(12,{
        "d6f70bf7d11d4b7702dab0b67011c85ddf6c948407aa290f7fc226e05e8c2e98"}),
}
ER_LOTES = {
    "3e8629715f12c6e6434633731a7a365a126ae5a8fbbe705570367660aecf6615":
        ("f39e790df24b9f56a29df37420ebd12900bd0d5f7173a42378bd6cf52816c981","provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012",15,"prepara.provao.qa-erros-comuns-cas.v1"),
    "c961be720518ef7e952dca336c1b639c9e4920f8ef0fbab1129018ff54efac73":
        ("55c426ba909a67610ce2104aaac6cebd95f6c7c91cde6010f886023db5a543ae","provao-sp-2025-seed2503-serie1-principal-v1-d2-c151",15,"prepara.qa.independente.erro_comum_privado/1"),
    "3605d0e1c42d06c2061b00247f3aacd7fdb9923f7a5144fa68bd0e950f63ada8":
        ("37dc08c10002fc90131e893bcee1cce6e7e8464dfe761616abccb763b00924e6","provao-sp-2025-seed2503-serie3-extra-v1-d2-c361",15,"prepara.qa.independente.erro_comum_privado/1"),
}

_RE_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,255}\Z")
_RE_SHA = re.compile(r"[0-9a-f]{64}\Z")
_GATES_BASE = ("qa_humana","folha_definitiva","treino_ativo","pontuavel","publicado")
_GATES_AC = ("direitos","qa_humana","acessibilidade_integral","folha_definitiva","publicavel","treino_ativo","pontuavel","publicado")
_GATES_ER = ("aplicado_base","qa_humana","direitos_independentes","folha_definitiva","treino_ativo","pontuavel","publicado")
MAX_JSON = 256000
class _Negada(ValueError):pass
def _exigir(ok):
    if not ok:raise _Negada("complemento_indisponivel")
def _id(x):return type(x) is str and _RE_ID.fullmatch(x) is not None
def _sha(x):return type(x) is str and _RE_SHA.fullmatch(x) is not None
def _shab(b):return hashlib.sha256(b).hexdigest() if type(b) is bytes else None
def _shat(s):return _shab(s.encode("utf8")) if type(s) is str else None
def _zero(x):return type(x) is int and x==0
def _bit(x):return type(x) is int and x in (0,1)
def _flags(row,keys):_exigir(all(_zero(row[k]) for k in keys))
def _int(x,lo=0,hi=2**31-1):return type(x) is int and lo<=x<=hi
def _obj_pairs(pairs):
    d={}
    for k,v in pairs:
        _exigir(k not in d);d[k]=v
    return d
def _no_nan(_):raise _Negada("complemento_indisponivel")
def _json(s):
    _exigir(type(s) is str and 0<len(s.encode("utf8"))<=MAX_JSON)
    return json.loads(s,object_pairs_hook=_obj_pairs,parse_constant=_no_nan)
def _one(c,sql,args=()):
    rows=c.execute(sql,args).fetchmany(2)
    _exigir(len(rows)==1)
    return rows[0]
def _maybe(c,sql,args=()):
    rows=c.execute(sql,args).fetchmany(2);_exigir(len(rows)<=1)
    return rows[0] if rows else None
def _shape(o,required,optional=""):
    _exigir(type(o) is dict and set(required.split())<=set(o)<=set(required.split())|set(optional.split()))
def _text(s,limit=25000):
    _exigir(type(s) is str and 0<len(s)<=limit and bool(s.strip()) and
        all(c in "\t\n" or not unicodedata.category(c).startswith("C") for c in s) and
        not re.search(r"(?:/agent_notes/|/workspace/|/home/agent/|file://|sandbox:)",s))
    return s
def _rows(v,minimum,maximum):
    _exigir(type(v) is list and minimum<=len(v)<=maximum);return v
def _notation(o):
    _exigir(type(o) is dict)
    if o.get("tipo")=="fracao":
        _shape(o,"tipo sinal numerador denominador evidencia")
        _exigir(o["sinal"] in ("positivo","menos") and _int(o["numerador"],1) and _int(o["denominador"],1) and o["evidencia"]=="visual_exata")
        return ("−" if o["sinal"]=="menos" else "")+f'{o["numerador"]}/{o["denominador"]}'
    _shape(o,"tipo equacoes evidencia")
    _exigir(o["tipo"]=="sistema_de_duas_equacoes" and o["evidencia"]=="visual_exata")
    return "; ".join(_text(x,200) for x in _rows(o["equacoes"],2,2))
def _payload_pv(o,mode,scope):
    _shape(o,"blocos_enunciado alternativas figura")
    blocks=_rows(o["blocos_enunciado"],1,20);notation=0
    for b in blocks:
        _exigir(type(b) is dict)
        k=b.get("tipo")
        if k=="paragrafo":
            _shape(b,"tipo texto");_text(b["texto"])
        elif k=="lista_ordenada":
            _shape(b,"tipo itens")
            for i,x in enumerate(_rows(b["itens"],1,12),1):
                _shape(x,"rotulo texto","notacao_inline")
                _exigir(x["rotulo"] in (f"{i}.",f"{i}º"));_text(x["texto"])
                if "notacao_inline" in x:
                    _exigir(_notation(x["notacao_inline"]) in x["texto"]);notation+=1
        elif k=="lista_nao_ordenada":
            _shape(b,"tipo itens")
            for x in _rows(b["itens"],1,12):_text(x)
        elif k=="quadro_textual":
            _shape(b,"tipo ordem_visual texto formula_textual","enfase_visual")
            _exigir(b["ordem_visual"] in ("esquerda","direita"));_text(b["texto"]);_text(b["formula_textual"],500)
            if "enfase_visual" in b:_exigir(_text(b["enfase_visual"]) in b["texto"])
        else:raise _Negada("complemento_indisponivel")
    alt=_rows(o["alternativas"],5,5);seen=set()
    for label,a in zip("ABCDE",alt):
        _shape(a,"rotulo texto","notacao")
        _exigir(a["rotulo"]==label and _text(a["texto"]) not in seen);seen.add(a["texto"])
        if "notacao" in a:_exigir(_notation(a["notacao"])==a["texto"]);notation+=1
    g=o["figura"]
    if g is not None:
        _shape(g,"tipo descricao inserir_apos_bloco origem","rotulos_nativos_incorporados")
        _exigir(g["tipo"]=="diagrama" and g["origem"]=="recorte_visual_original_conferido" and _int(g["inserir_apos_bloco"],1,len(blocks)))
        _text(g["descricao"])
        for x in _rows(g.get("rotulos_nativos_incorporados",[]),0,100):_exigir(_text(x) in g["descricao"])
    _exigir(scope==("diagrama_descrita" if g is not None else "quadros_textuais" if any(b["tipo"]=="quadro_textual" for b in blocks) else "sem_figura"))
    _exigir(mode==("notacao_visual_conferida" if notation else "texto_nativo_cotejado_visual"))
def _payload_en(o,mode,scope):
    _shape(o,"enunciado alternativas estrutura_editorial")
    en=_text(o["enunciado"]);opts=[_text(x) for x in _rows(o["alternativas"],5,5)]
    _exigir(len(set(opts))==5 and (mode,scope)==("transcricao_visual_enem","sem_figura"))
    s=o["estrutura_editorial"]
    _shape(s,"listas","formulas_inline notacao_literal variaveis_italicas_na_fonte credito_literal")
    _exigir(_int(s["listas"],0,10))
    for f in _rows(s.get("formulas_inline",[]),0,100):
        _shape(f,"literal variaveis_italicas_na_fonte")
        _exigir(_text(f["literal"],300) in en)
        for x in _rows(f["variaveis_italicas_na_fonte"],0,100):_text(x,25)
    for k,maxn in (("notacao_literal",300),("variaveis_italicas_na_fonte",30)):
        for x in _rows(s.get(k,[]),0,100):_text(x,maxn)
    if "credito_literal" in s:_exigir(_text(s["credito_literal"]) in en)
def _payload_fu(o,mode,scope):
    _shape(o,"descricao_asset descricoes_opcoes")
    _text(o["descricao_asset"]);opts=_rows(o["descricoes_opcoes"],0,5)
    _exigir(mode=="descricao_visual_fuvest" and ((scope=="figura_parcial" and not opts) or (scope=="opcoes_graficas" and len(opts)==5)))
    for i,a in enumerate(opts):
        _shape(a,"ordinal rotulo descricao")
        _exigir(type(a["ordinal"]) is int and a["ordinal"]==i and a["rotulo"]=="ABCDE"[i]);_text(a["descricao"])

def _stamp(s):return (s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns,s.st_ctime_ns,s.st_uid,s.st_mode,s.st_nlink)
def _path(p):
    _exigir(p.is_absolute() and p.resolve(strict=True)==p)
    s=p.stat(follow_symlinks=False);d=p.parent.stat(follow_symlinks=False)
    _exigir(stat.S_ISREG(s.st_mode) and s.st_nlink==1 and stat.S_ISDIR(d.st_mode) and
        s.st_uid==d.st_uid==os.geteuid() and s.st_mode&0o077==0 and d.st_mode&0o077==0)
    for a in (p.parent,*p.parent.parents):
        g=a/".git";_exigir(not (g.is_symlink() or g.is_file() or (g/"HEAD").is_symlink() or (g/"HEAD").is_file()))
    _exigir(not any(os.path.lexists(str(p)+s) for s in ("-wal","-shm","-journal")))
    return _stamp(s)

def _open(p,digest,size):
    _exigir(isinstance(p,(str,Path)))
    p=Path(p);before=_path(p);_exigir(before[2]==size)
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW)
    with os.fdopen(fd,"rb") as f:
        _exigir(_stamp(os.fstat(f.fileno()))==before and hashlib.file_digest(f,"sha256").hexdigest()==digest
                and _stamp(os.fstat(f.fileno()))==before)
    _exigir(_path(p)==before)
    c=sqlite3.connect(p.as_uri()+"?mode=ro&immutable=1",uri=True,cached_statements=0)
    try:
        c.row_factory=sqlite3.Row
        c.execute("PRAGMA query_only=ON");c.execute("PRAGMA trusted_schema=OFF")
        c.execute("PRAGMA temp_store=MEMORY")
        c.create_function("sha_text",1,_shat,deterministic=True);c.create_function("sha_blob",1,_shab,deterministic=True)
        _exigir(_path(p)==before and _one(c,"PRAGMA query_only")[0]==1 and _one(c,"PRAGMA trusted_schema")[0]==0)
        return c,lambda:_exigir(_path(p)==before)
    except BaseException:c.close();raise

def _tables(c,expected):
    t={r[1]:r[2] for r in c.execute("PRAGMA main.table_list") if r[0]=="main" and not r[1].startswith("sqlite_")}
    _exigir(t==dict.fromkeys(expected,"table") and not c.execute("SELECT 1 FROM sqlite_schema WHERE type='trigger' LIMIT 1").fetchone())
    _exigir(_one(c,"PRAGMA quick_check")[0]=="ok" and not c.execute("PRAGMA foreign_key_check").fetchone())
def _target(b,id):
    # No raw body or answer columns. Exact normalized occurrence.
    o=_one(b,"""SELECT id,slot,origem_id,chave_documental,exame,edicao,caderno_id,aplicacao,aplicacao_fonte,serie,dia,
       posicao,pagina_pdf,idioma,tipo_conteudo,estado,restricao,tem_texto,tem_opcoes_texto,tem_erro_comum,tem_resolucao,
       n_assets,n_contextos_materiais,n_recortes_contexto,n_contextos_documentais,qa_independente,acessibilidade_pendente,
       prova_fonte,folha_fonte,qa_humana,folha_definitiva,treino_ativo,pontuavel,publicado FROM ocorrencia WHERE id=?""",(id,))
    _exigir(o["id"]==o["origem_id"]==id and o["estado"]=="montada_privada" and o["restricao"] is None)
    _flags(o,_GATES_BASE)
    _exigir(_id(o["caderno_id"]) and _int(o["posicao"],1) and _int(o["pagina_pdf"],1))
    _exigir(_json(o["chave_documental"])==[o["exame"],o["edicao"],o["caderno_id"],o["posicao"],o["idioma"]])
    _exigir(all(_bit(o[k]) for k in ("tem_texto","tem_opcoes_texto","tem_erro_comum","tem_resolucao")))
    return o
def _rect(s):
    x=_rows(_json(s),4,4)
    _exigir(all(type(v) in (int,float) and math.isfinite(v) for v in x) and x[0]<x[2] and x[1]<x[3])
    return x
def _no_reserva_pv(b,o):
    _exigir(_one(b,"SELECT count(*) FROM raw_provao__reserva WHERE caderno_id=? AND posicao=?",(o["caderno_id"],o["posicao"]))[0]==0)

def _base_pv(b,o,ev,pre):
    _exigir(o["slot"]=="provao" and o["exame"]=="provao" and o["idioma"] is None and o["tipo_conteudo"]=="recorte_integral_texto_auxiliar"
            and (o["tem_texto"],o["tem_opcoes_texto"],o["n_assets"])==(0,0,1))
    _exigir(all(o[k]==0 for k in ("n_contextos_materiais","n_recortes_contexto","n_contextos_documentais")))
    _shape(pre,"texto_auxiliar_sha256 texto_auxiliar_utf8_bytes alternativas_json asset_alt pacote_json_sha256 sidecar")
    _exigir(pre["alternativas_json"]==pre["asset_alt"]=="SQL_NULL" and pre["sidecar"]=="AUSENTE")
    _exigir(ev["papel"]=="recorte_integral" and ev["pagina_pdf"]==o["pagina_pdf"] and _sha(ev["texto_nativo_sha256"]))
    _exigir(_sha(pre["texto_auxiliar_sha256"]) and _sha(pre["pacote_json_sha256"]) and _int(pre["texto_auxiliar_utf8_bytes"],1))
    r=_one(b,"""SELECT sha_text(q.texto),length(CAST(q.texto AS BLOB)),sha_text(q.pacote_json),
     q.alternativas_json IS NULL,i.alt IS NULL,i.sha256,sha_blob(i.bytes),length(i.bytes),
     json_extract(q.pacote_json,'$.rect_points'),json_extract(q.pacote_json,'$.png_bytes'),f.sha256,g.sha256,
     f.custodia_verificada,g.custodia_verificada,i.tipo,q.caderno_id,q.posicao,q.pagina_pdf,q.tipo_conteudo,
     q.prova_fonte,q.folha_fonte,q.folha_definitiva,q.treino_ativo,q.pontuavel,q.publicado,
     f.papel,g.papel,f.aplicacao,g.aplicacao,f.edicao,g.edicao,f.serie,g.serie
     FROM raw_provao__questao q JOIN raw_provao__imagem i ON i.questao_id=q.id
     JOIN raw_provao__fonte f ON f.fonte_id=q.prova_fonte JOIN raw_provao__fonte g ON g.fonte_id=q.folha_fonte
     WHERE q.id=? AND i.asset_id=?""",(o["id"],ev["asset_id"]))
    _exigir(tuple(r[:8])==(pre["texto_auxiliar_sha256"],pre["texto_auxiliar_utf8_bytes"],pre["pacote_json_sha256"],1,1,ev["asset_sha256"],ev["asset_sha256"],ev["asset_bytes"])
            and pre["texto_auxiliar_sha256"]==ev["texto_nativo_sha256"] and _rect(r[8])==_rect(ev["rect_json"]) and r[9]==ev["asset_bytes"])
    _exigir(tuple(r[10:])==(ev["prova_sha256"],ev["folha_sha256"],1,1,"recorte_integral",o["caderno_id"],o["posicao"],o["pagina_pdf"],
                o["tipo_conteudo"],o["prova_fonte"],o["folha_fonte"],0,0,0,0,"prova","gabarito",o["aplicacao_fonte"],o["aplicacao_fonte"],o["edicao"],o["edicao"],o["serie"],o["serie"]))
    _exigir(_one(b,"SELECT count(*) FROM raw_provao__imagem WHERE questao_id=?",(o["id"],))[0]==1)
    _no_reserva_pv(b,o)
def _base_en(b,o,ev,pre):
    _exigir(o["slot"]=="enem" and o["exame"]=="enem" and o["idioma"]=="comum" and o["tipo_conteudo"]=="recorte_integral"
            and (o["tem_texto"],o["tem_opcoes_texto"],o["n_assets"],o["qa_independente"])==(0,0,1,1))
    _exigir(all(o[k]==0 for k in ("n_contextos_materiais","n_recortes_contexto","n_contextos_documentais")))
    _shape(pre,"tipo enunciado_sql_null alternativas_sql_null qa_independente_material_privado qa_nova_transcricao asset_alt_sha256 prova_byte_exata folha_byte_exata")
    _exigir(pre["tipo"]=="recorte_integral" and pre["enunciado_sql_null"] is True and pre["alternativas_sql_null"] is True and
       pre["qa_independente_material_privado"] is True and pre["qa_nova_transcricao"] is False and
       type(pre["prova_byte_exata"]) is bool and pre["folha_byte_exata"] is True and _sha(pre["asset_alt_sha256"]))
    _exigir(ev["papel"]=="recorte_integral" and ev["pagina_pdf"]==o["pagina_pdf"] and ev["texto_nativo_sha256"] is None)
    r=_one(b,"""SELECT q.tipo,q.enunciado IS NULL,q.alternativas_json IS NULL,q.qa_independente,
       i.sha256,sha_blob(i.conteudo),length(i.conteudo),i.pagina_pdf,i.bbox_json,i.tipo,sha_text(i.alt),
       f.sha256,g.sha256,f.byte_exato,g.byte_exato,q.prova_fonte,q.folha_fonte,q.qa_humana,q.folha_definitiva,
       q.treino_ativo,q.pontuavel,q.publicado,n.caderno_id,n.posicao,n.idioma,n.pagina_pdf,f.papel,g.papel,f.caderno_id,g.caderno_id
       FROM raw_enem__questao q JOIN raw_enem__imagem i ON q.nominal_id=i.nominal_id
       JOIN raw_enem__fonte f ON f.id=q.prova_fonte JOIN raw_enem__fonte g ON g.id=q.folha_fonte
       JOIN raw_enem__nominal n ON n.id=q.nominal_id WHERE q.nominal_id=? AND i.asset_id=?""",(o["id"],ev["asset_id"]))
    _exigir(tuple(r[:8])==("recorte_integral",1,1,1,ev["asset_sha256"],ev["asset_sha256"],ev["asset_bytes"],o["pagina_pdf"]) and _rect(r[8])==_rect(ev["rect_json"]))
    _exigir(tuple(r[9:])==("recorte_integral",pre["asset_alt_sha256"],ev["prova_sha256"],ev["folha_sha256"],int(pre["prova_byte_exata"]),1,o["prova_fonte"],o["folha_fonte"],0,0,0,0,0,o["caderno_id"],o["posicao"],o["idioma"],o["pagina_pdf"],"prova","gabarito",o["caderno_id"],o["caderno_id"]))
    for table in ("raw_enem__reserva","raw_enem__contexto_questao"):
        # Constants only.
        _exigir(_one(b,f"SELECT count(*) FROM {table} WHERE nominal_id=?",(o["id"],))[0]==0)
    _exigir(_one(b,"SELECT count(*) FROM raw_enem__imagem WHERE nominal_id=?",(o["id"],))[0]==1)
def _base_fu(b,o,ev,pre,payload,scope):
    # Only 2018 F1 in this particular sealed sidecar. No dynamic table names.
    _exigir(o["slot"]=="fuvest2018" and o["exame"]=="fuvest" and o["idioma"] is None and o["acessibilidade_pendente"]==1 and o["tem_texto"]==1)
    _exigir((o["tipo_conteudo"],o["tem_opcoes_texto"],scope,ev["papel"]) in (
        ("objetiva_5_alternativas",1,"figura_parcial","imagem_fonte"),
        ("objetiva_5_alternativas_graficas",0,"opcoes_graficas","conferencia_opcoes_graficas")))
    _shape(pre,"asset_alt_sha256 opcoes context_pending")
    _exigir(pre["context_pending"]==1 and _sha(pre["asset_alt_sha256"]) and ev["texto_nativo_sha256"] is None and ev["folha_sha256"] is None)
    r=_one(b,"""SELECT a.sha256,sha_blob(a.png),length(a.png),a.bytes,a.page,a.type,a.crop_json,sha_text(a.alt),
       s.sha256,CAST(s.id AS TEXT),q.accessible_context_pending,q.formato,qa.resultado,qa.parecer_sha256
       FROM raw_fuvest2018__question q JOIN raw_fuvest2018__question_asset l ON l.question_id=q.id
       JOIN raw_fuvest2018__asset a ON a.id=l.asset_id JOIN raw_fuvest2018__source s ON s.id=a.source_id
       JOIN raw_fuvest2018__qa_parecer_privado qa ON qa.id=q.id WHERE q.id=? AND a.id=?""",(o["id"],ev["asset_id"]))
    _exigir(tuple(r[:6])==(ev["asset_sha256"],ev["asset_sha256"],ev["asset_bytes"],ev["asset_bytes"],ev["pagina_pdf"],ev["papel"])
       and ev["pagina_pdf"]==o["pagina_pdf"] and _rect(r[6])==_rect(ev["rect_json"]) and
       tuple(r[7:13])==(pre["asset_alt_sha256"],ev["prova_sha256"],o["prova_fonte"],1,o["tipo_conteudo"],"GO_CANDIDATA_PRIVADA") and _sha(r[13]))
    pp=_rows(pre["opcoes"],len(payload["descricoes_opcoes"]),len(payload["descricoes_opcoes"]))
    for i,(p,d) in enumerate(zip(pp,payload["descricoes_opcoes"])):
        _shape(p,"ordinal baseline_sha256 proposed_sha256")
        _exigir(type(p["ordinal"]) is int and p["ordinal"]==i and _sha(p["baseline_sha256"]) and _sha(p["proposed_sha256"]) and
            _shat(d["descricao"])==p["proposed_sha256"] and
            _one(b,"SELECT sha_text(body) FROM raw_fuvest2018__option WHERE question_id=? AND ordinal=?",(o["id"],i))[0]==p["baseline_sha256"])
    for t in ("raw_fuvest2018__reserve","raw_fuvest2018__annulment"):
        _exigir(_one(b,f"SELECT count(*) FROM {t} WHERE id=?",(o["id"],))[0]==0)
    _exigir(_one(b,"SELECT count(*) FROM raw_fuvest2018__question_asset WHERE question_id=?",(o["id"],))[0]==o["n_assets"])

def _representacao(b,a,r):
    # No user-authored selector other than canonical id and exact version 1.
    id=r["id_ocorrencia"];t=r["tipo"];v=r["versao"]
    _exigir(_id(id) and type(v) is int and v==1 and r["status"]=="qa_escopo_privado_go_candidato")
    _flags(r,_GATES_AC)
    o=_target(b,id)
    _exigir((r["slot"],r["origem_id"],r["chave_documental"],r["tipo_conteudo_origem"],r["pagina_pdf"])==
             (o["slot"],o["origem_id"],o["chave_documental"],o["tipo_conteudo"],o["pagina_pdf"]))
    _exigir(_sha(r["payload_sha256"]) and _sha(r["preimage_sha256"]) and
       _shat(r["payload_json"])==r["payload_sha256"] and len(r["payload_json"].encode("utf8"))==r["payload_utf8_bytes"] and
       _shat(r["preimage_json"])==r["preimage_sha256"])
    payload=_json(r["payload_json"]);pre=_json(r["preimage_json"])
    l=_one(a,"SELECT total,autores_sha_json,status FROM lote WHERE qa_sha256=?",(r["qa_sha256"],))
    _exigir(r["qa_sha256"] in AC_LOTES and r["autor_sha256"] in AC_LOTES[r["qa_sha256"]][1] and l[2]=="go_escopo_privado_candidato" and r["autor_sha256"] in _json(l[1]))
    pk=(id,t,v)
    ev=_one(a,"SELECT * FROM evidencia_recorte WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    pa=_one(a,"SELECT parecer_sha256,payload_sha256,escopo,resultado FROM parecer_transcricao WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    _exigir(ev["slot"]==o["slot"] and _id(ev["asset_id"]) and _sha(ev["asset_sha256"]) and _int(ev["asset_bytes"],1,4*1024*1024) and _sha(ev["prova_sha256"])
       and (ev["folha_sha256"] is None or _sha(ev["folha_sha256"])) and tuple(pa)==(r["qa_sha256"],r["payload_sha256"],r["modo"]+"|"+r["escopo_figura"],"GO_SIDECAR_PRIVADO"))
    if o["slot"]=="provao":
        _exigir(t=="transcricao_enunciado_opcoes" and _sha(ev["folha_sha256"]))
        _payload_pv(payload,r["modo"],r["escopo_figura"]);_base_pv(b,o,ev,pre)
    elif o["slot"]=="enem":
        _exigir(t=="transcricao_enunciado_opcoes" and _sha(ev["folha_sha256"]))
        _payload_en(payload,r["modo"],r["escopo_figura"]);_base_en(b,o,ev,pre)
    elif o["slot"]=="fuvest2018":
        _exigir(t=="descricao_visual_parcial")
        _payload_fu(payload,r["modo"],r["escopo_figura"]);_base_fu(b,o,ev,pre,payload,r["escopo_figura"])
    else:raise _Negada("complemento_indisponivel")
    return {"situacao":"representacao_privada_proposta","id":id,"versao":v,"tipo":t,"modo":r["modo"],"escopo_visual":r["escopo_figura"],
       "tipo_conteudo_base":o["tipo_conteudo"],"texto_base_estruturado":bool(o["tem_texto"]),"opcoes_base_estruturadas":bool(o["tem_opcoes_texto"]),
       "contexto_acessivel_pendente_base":o["acessibilidade_pendente"],"payload":payload,
       "qa_independente_escopo_proposta":True,"acessibilidade_integral_atestada":False,"substitui_base":False,
       "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,
       "treino_ativo":False,"pontuavel":False,"publicado":False}

def _erro(b,e,r):
    id=r["id"];o=_target(b,id)
    _exigir(_id(id) and o["slot"]=="provao" and o["exame"]=="provao" and o["idioma"] is None and
       o["tipo_conteudo"]=="recorte_integral_texto_auxiliar" and o["tem_erro_comum"]==0 and o["tem_resolucao"]==1 and o["n_assets"]==1)
    _exigir(o["caderno_id"]==r["caderno_id"] and o["posicao"]==r["posicao"] and o["pagina_pdf"]==r["pagina_pdf"] and
       r["preimagem"]=="SQL_NULL" and _zero(r["tem_erro_comum_base"]) and r["estado_base"]=="montada_privada" and
       type(r["qa_independente_erro_comum"]) is int and r["qa_independente_erro_comum"]==1)
    _flags(r,_GATES_ER)
    labels={"provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012":("reaplicacao","reaplicacao"),"provao-sp-2025-seed2503-serie1-principal-v1-d2-c151":("principal","principal"),"provao-sp-2025-seed2503-serie3-extra-v1-d2-c361":("extra","reaplicacao")}
    _exigir(labels.get(o["caderno_id"])==(o["aplicacao"],o["aplicacao_fonte"]))
    p=_one(e,"SELECT qa_sha256,caderno_id,quantidade,qa_schema FROM lote WHERE autor_sha256=?",(r["autor_sha256"],))
    _exigir(r["autor_sha256"] in ER_LOTES and tuple(p)==ER_LOTES[r["autor_sha256"]] and p[0]==r["qa_sha256"] and p[1]==r["caderno_id"])
    text=_text(r["erro_comum"],600)
    _exigir(all(_sha(r[k]) for k in ("proposta_sha256","source_text_sha256","existing_resolution_sha256","origin_pack_sha256","asset_sha256","prova_sha256","folha_sha256")) and _shat(text)==r["proposta_sha256"] and _int(r["asset_bytes"],1,4*1024*1024))
    x=_one(b,"""SELECT q.caderno_id,q.posicao,q.pagina_pdf,q.erro_comum IS NULL,q.revisao_status,q.tipo_conteudo,
       sha_text(q.texto),sha_text(q.resolucao),sha_text(q.pacote_json),i.sha256,sha_blob(i.bytes),length(i.bytes),i.tipo,
       f.sha256,g.sha256,f.custodia_verificada,g.custodia_verificada,q.prova_fonte,q.folha_fonte,
       q.folha_definitiva,q.treino_ativo,q.pontuavel,q.publicado,f.papel,g.papel,f.aplicacao,g.aplicacao,f.edicao,g.edicao,f.serie,g.serie FROM raw_provao__questao q JOIN raw_provao__imagem i ON i.questao_id=q.id
       JOIN raw_provao__fonte f ON f.fonte_id=q.prova_fonte JOIN raw_provao__fonte g ON g.fonte_id=q.folha_fonte WHERE q.id=?""",(id,))
    _exigir(tuple(x)==(o["caderno_id"],o["posicao"],o["pagina_pdf"],1,"privada_pendente",o["tipo_conteudo"],
       r["source_text_sha256"],r["existing_resolution_sha256"],r["origin_pack_sha256"],r["asset_sha256"],r["asset_sha256"],r["asset_bytes"],"recorte_integral",
       r["prova_sha256"],r["folha_sha256"],1,1,o["prova_fonte"],o["folha_fonte"],0,0,0,0,"prova","gabarito",o["aplicacao_fonte"],o["aplicacao_fonte"],o["edicao"],o["edicao"],o["serie"],o["serie"]))
    _no_reserva_pv(b,o)
    return {"situacao":"erro_comum_complementar_privado","id":id,"etapa":"erro_comum","texto":text,
       "qa_independente_redacao":True,"preimagem_base":"SQL_NULL","aplicado_base":False,
       "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,
       "treino_ativo":False,"pontuavel":False,"publicado":False}

def _validar(b,a,e):
    _exigir(_one(b,"SELECT valor FROM metadado WHERE chave='schema'")[0]=="prepara-banco-privado-unificado-v1" and
       _one(b,"SELECT valor FROM metadado WHERE chave='gates'")[0]=="todos fechados" and
       _one(b,"SELECT sha256 FROM banco WHERE slot='provao' AND funcao='conteudo_privado'")[0]==ORIGEM_PV_SHA)
    _tables(a,("sidecar_meta","lote","representacao","evidencia_recorte","parecer_transcricao"))
    _tables(e,("manifesto","lote","complemento_erro_comum"))
    _exigir(tuple(_one(a,"SELECT id,schema_version,base_sha256,finalidade,geracao,anterior_sha256 FROM sidecar_meta"))==(1,1,BASE_SHA,"revisao_acessibilidade_privada",1,None))
    _exigir(tuple(_one(e,"SELECT id,schema,base_sha256,origem_sha256,escopo,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado FROM manifesto"))==
       (1,"prepara-erro-comum-privado-sidecar-v1",BASE_SHA,ORIGEM_PV_SHA,"complemento_didatico_privado_offline",0,0,0,0,0,0))
    la=list(a.execute("SELECT qa_sha256,total,autores_sha_json,status FROM lote"));_exigir(len(la)==3 and {x[0] for x in la}==set(AC_LOTES))
    for qa,n,aut,s in la:
        aut=_rows(_json(aut),1,3)
        _exigir((n,set(aut))==AC_LOTES[qa] and len(set(aut))==len(aut) and s=="go_escopo_privado_candidato" and
           _one(a,"SELECT count(*) FROM representacao WHERE qa_sha256=?",(qa,))[0]==n)
    le=list(e.execute("SELECT autor_sha256,qa_sha256,caderno_id,quantidade,qa_schema FROM lote"))
    _exigir(len(le)==3 and {x[0] for x in le}==set(ER_LOTES))
    for ah,qh,cid,n,qs in le:
        _exigir((qh,cid,n,qs)==ER_LOTES[ah] and _one(e,"SELECT count(*) FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))[0]==n)
    _exigir(tuple(_one(a,"SELECT count(*),count(DISTINCT id_ocorrencia) FROM representacao"))==(47,47) and
       _one(a,"SELECT count(*) FROM evidencia_recorte")[0]==47 and _one(a,"SELECT count(*) FROM parecer_transcricao")[0]==47 and
       tuple(_one(e,"SELECT count(*),count(DISTINCT id) FROM complemento_erro_comum"))==(45,45))
    # Verify every row with its own proof, digest and preimage, but return only
    # metadata; no body cached or serialized to logs.
    ar=set();er=set();tally={}
    for r in a.execute("SELECT * FROM representacao"):
        _representacao(b,a,r);ar.add(r["id_ocorrencia"])
        k=(r["slot"],r["tipo"]);tally[k]=tally.get(k,0)+1
    _exigir(tally=={("provao","transcricao_enunciado_opcoes"):14,("enem","transcricao_enunciado_opcoes"):28,("fuvest2018","descricao_visual_parcial"):5})
    for r in e.execute("SELECT * FROM complemento_erro_comum"):_erro(b,e,r);er.add(r["id"])
    _exigir(len(ar)==47 and len(er)==45 and not ar&er)
    return {"representacoes":47,"transcricoes":42,"descricoes_visuais_parciais":5,"erros_comuns_complementares":45,
       "ids_complementados_distintos":92,"acessibilidade_integral_atestada":0,"aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}

def abrir_complementos_privados(base,acessibilidade,erros_comuns,*,modo,base_sha256,acessibilidade_sha256,erros_comuns_sha256):
    """All three paths and the sealed expected digests are mandatory; no defaults.
    A caller-supplied hash cannot authorize a different artifact: pinned code
    allowlist below is the independent release boundary.
    """
    cs=[];checks=[]
    try:
        _exigir(type(modo) is str and modo==MODO and all(_sha(x) for x in (base_sha256,acessibilidade_sha256,erros_comuns_sha256)) and (base_sha256,acessibilidade_sha256,erros_comuns_sha256)==(BASE_SHA,ACESS_SHA,ERRO_SHA))
        for p,(h,size) in zip((base,acessibilidade,erros_comuns),PINS):
            c,check=_open(p,h,size);cs.append(c);checks.append(check)
        summary=_validar(*cs)
        for check in checks:check()
        return _Leitor(cs,checks,summary)
    except (ValueError,TypeError,OSError,sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):
        for c in cs:c.close()
        raise ValueError("complementos_indisponiveis") from None

class _Leitor:
    """Process-local offline object. No connection or SQL exposed as API."""
    def __init__(self,cs,checks,resumo):self._cs=cs;self._checks=checks;self._resumo=resumo;self._closed=False
    def __enter__(self):return self
    def __exit__(self,*_):self.close()
    def close(self):
        if not self._closed:
            self._closed=True
            for c in self._cs:c.close()
    def _check(self):
        _exigir(not self._closed)
        for f in self._checks:f()
    def resumo(self):
        try:self._check();return dict(self._resumo)
        except (ValueError,TypeError,OSError,sqlite3.Error):raise ValueError("complementos_indisponiveis") from None
    def estado(self,id):
        """Presence/classification only; no payload/original source/answer."""
        try:
            self._check();_exigir(_id(id))
            b,a,e=self._cs
            r=_maybe(a,"SELECT tipo,versao,modo,escopo_figura FROM representacao WHERE id_ocorrencia=?",(id,))
            x=_maybe(e,"SELECT qa_independente_erro_comum FROM complemento_erro_comum WHERE id=?",(id,))
            _exigir(r is not None or x is not None);_target(b,id)
            ret={"situacao":"complementos_privados","id":id,
                 "representacao":None if r is None else dict(r),"erro_comum_complementar":x is not None,
                 "acessibilidade_integral_atestada":False,"aplicado_base":False,
                 "treino_ativo":False,"pontuavel":False,"publicado":False}
            self._check();return ret
        except (ValueError,TypeError,OSError,sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):return {"situacao":"indisponivel"}
    def ler_representacao(self,id,*,versao):
        try:
            self._check();_exigir(_id(id) and type(versao) is int and versao==1)
            b,a,e=self._cs
            r=_maybe(a,"SELECT * FROM representacao WHERE id_ocorrencia=? AND versao=?",(id,versao))
            _exigir(r is not None)
            ret=_representacao(b,a,r);self._check();return ret
        except (ValueError,TypeError,OSError,sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):return {"situacao":"indisponivel"}
    def ler_erro_comum(self,id):
        try:
            self._check();_exigir(_id(id))
            b,a,e=self._cs
            r=_maybe(e,"SELECT * FROM complemento_erro_comum WHERE id=?",(id,))
            _exigir(r is not None)
            ret=_erro(b,e,r);self._check();return ret
        except (ValueError,TypeError,OSError,sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):return {"situacao":"indisponivel"}
