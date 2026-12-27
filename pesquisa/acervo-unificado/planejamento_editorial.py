"""Planejamento editorial offline: somente metadados do leitor privado v1.

Não abre o SQLite diretamente, não chama resolver/apoio/mídia/contexto,
não escreve, não publica e não transforma presença em autorização. O chamador
é um operador autorizado com o leitor privado já aberto e selado.
"""
from __future__ import annotations

from collections import defaultdict
import base64
import hashlib
import json
import re
import unicodedata

_ID=re.compile(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,255}\Z")
_EXAMES=frozenset(("provao","enem","fuvest"))
_ESTADOS=frozenset(("montada_privada","montada_privada_hold","reserva",
                   "hold_candidata","hold_reserva","exclusao_documental",
                   "anulada","pendente_fonte"))
_MONTADAS=frozenset(("montada_privada","montada_privada_hold"))
_RECORTES=frozenset(("recorte_integral","recorte_integral_texto_auxiliar"))
_GRAFICO="objetiva_5_alternativas_graficas"
_TIPOS={
    "provao":frozenset(("texto_conferido","texto_com_recorte_contexto","recorte_integral_texto_auxiliar")),
    "enem":frozenset(("recorte_integral","texto_completo","texto_e_figura")),
    "fuvest":frozenset(("objetiva_5_alternativas","objetiva_5_alternativas_graficas")),
}
_SHA=re.compile(r"[0-9a-f]{64}\Z")
_GATES=("qa_humana","folha_definitiva","treino_ativo","pontuavel","publicado")
_PRESENCA=("tem_texto","tem_opcoes_texto","tem_inicio","tem_dicas",
           "tem_resolucao","tem_erro_comum")
_NCOUNTS=("n_assets","n_contextos_materiais","n_recortes_contexto","n_contextos_documentais")
_LABELS=("area","disciplina","assunto","habilidade")
_GROUPS=frozenset(("exame","edicao",*_LABELS,"assunto_autoral"))
_NATIVE_FILTERS=frozenset(("exame","edicao","ano_aplicacao","caderno_id","aplicacao",
                           "serie","fase","dia","variante","idioma","estado",
                           "disciplina","assunto","habilidade"))
_META_FIELDS=frozenset(("id","exame","edicao","ano_aplicacao","caderno_id","aplicacao",
                       "fase","dia","serie","variante","idioma","posicao","pagina_pdf",
                       *_LABELS,"assunto_autoral","estado","tipo_conteudo",*_PRESENCA,
                       *_NCOUNTS,"qa_independente",*_GATES,"acessibilidade_pendente",
                       "visual_checked","restricao_presente"))
_QUEUE_FIELDS=("id","exame","edicao","caderno_id","posicao","pagina_pdf",
               "area","disciplina","assunto","estado","tipo_conteudo")
_PENDENCIAS=frozenset(("todas","inicio_ausente","dicas_ausentes","resolucao_ausente",
    "erro_comum_ausente","avaliar_recorte_integral","avaliar_opcoes_graficas",
    "avaliar_contexto_material","acessibilidade_pendente_declarada",
    "acessibilidade_sem_flag","verificar_evidencia_acessibilidade","area_documental_ausente","disciplina_documental_ausente",
    "assunto_documental_ausente","verificar_pino_qa_independente",
    "fonte_documental_pendente"))
_MAX_N=20_000
_ESC="metadados_editoriais_privados"

class ErroPlanejamento(ValueError):
    pass

def _erro():
    # No caller input, raw fields, identifiers or paths in errors.
    raise ErroPlanejamento("planejamento_indisponivel")

def _requer(x):
    if not x:
        _erro()

def _id(x):
    return type(x) is str and _ID.fullmatch(x) is not None

def _bit(x):
    return type(x) is int and x in (0,1)

def _zero(x):
    return type(x) is int and x==0

def _ausente(x):
    return x is None or not x.strip()

def _label(x):
    return x is None or type(x) is str and len(x)<=2048

def _texto_filtro(x,n=256):
    return type(x) is str and 1<=len(x)<=n and bool(x.strip()) and all(ord(ch)>=32 and ord(ch)!=127 for ch in x)

def _buscavel(s):
    # Discovery only: case and accents; do not change stored labels.
    s=unicodedata.normalize("NFKD",s.casefold())
    return " ".join("".join(c for c in s if not unicodedata.combining(c)).split())

def _validar_linha(r):
    _requer(type(r) is dict and set(r)==_META_FIELDS)
    _requer(_id(r["id"]) and _id(r["caderno_id"]) and
            type(r["exame"]) is str and r["exame"] in _EXAMES and type(r["estado"]) is str and r["estado"] in _ESTADOS and
            type(r["edicao"]) is int and 1900<=r["edicao"]<=2100 and
            type(r["posicao"]) is int and r["posicao"]>0 and
            (r["pagina_pdf"] is None or type(r["pagina_pdf"]) is int and r["pagina_pdf"]>0))
    _requer(all(_label(r[k]) for k in (*_LABELS,"assunto_autoral","tipo_conteudo")))
    _requer(all(_bit(r[k]) for k in (*_PRESENCA,"restricao_presente")) and
            all(_zero(r[k]) for k in _GATES) and
            all(type(r[k]) is int and 0<=r[k]<=100_000 for k in _NCOUNTS) and
            all(r[k] is None or _bit(r[k]) for k in ("qa_independente","acessibilidade_pendente","visual_checked")))
    if r["estado"] not in _MONTADAS:
        _requer(r["tipo_conteudo"] is None and all(_zero(r[k]) for k in _PRESENCA) and
                all(_zero(r[k]) for k in ("n_assets","n_contextos_materiais","n_recortes_contexto")))
    else:
        kind=r["tipo_conteudo"]
        _requer(type(kind) is str and kind in _TIPOS[r["exame"]])
        esperado=(0,0) if kind in _RECORTES else (1,0) if kind==_GRAFICO else (1,1)
        _requer((r["tem_texto"],r["tem_opcoes_texto"])==esperado)
    return r

def _selecao(filtros, areas, sem_area_documentada, termo, incluir_sugestoes_autorais):
    if filtros is not None:
        _requer(type(filtros) is dict and all(type(k) is str and k in _NATIVE_FILTERS for k in filtros))
    _requer(type(sem_area_documentada) is bool and type(incluir_sugestoes_autorais) is bool)
    if areas is not None:
        values=[areas] if type(areas) is str else areas
        _requer(type(values) in (list,tuple) and 1<=len(values)<=20 and
                all(_texto_filtro(x) for x in values) and len(set(values))==len(values))
        areas=frozenset(values)
    if termo is not None:
        _requer(_texto_filtro(termo,120))
        termo=_buscavel(termo)
        _requer(bool(termo))
    return filtros,areas,sem_area_documentada,termo,incluir_sugestoes_autorais

def _linhas(acervo, filtros):
    # Reader maintains identity, read-only and authorizer. Only the nominal method.
    cursor=None
    prev=None
    n=0
    while True:
        try:
            pagina=acervo.listar(filtros=filtros,limite=100,cursor=cursor)
        except (ValueError,TypeError,AttributeError,RuntimeError):
            _erro()
        _requer(type(pagina) is dict and set(pagina)=={"itens","proximo","escopo"} and
                pagina["escopo"]==_ESC and type(pagina["itens"]) is list and len(pagina["itens"])<=100)
        for r in pagina["itens"]:
            r=_validar_linha(r)
            _requer(prev is None or r["id"]>prev)
            prev=r["id"];n+=1
            _requer(n<=_MAX_N)
            yield r
        nxt=pagina["proximo"]
        if nxt is None:
            break
        _requer(_id(nxt) and len(pagina["itens"])==100 and nxt==prev and
                (cursor is None or nxt>cursor))
        cursor=nxt

def _selecionadas(acervo, *, filtros=None, areas=None, sem_area_documentada=False,
                   termo=None, incluir_sugestoes_autorais=False):
    f,a,missing,t,sugg=_selecao(filtros,areas,sem_area_documentada,termo,incluir_sugestoes_autorais)
    for r in _linhas(acervo,f):
        if a is not None or missing:
            if not ((a is not None and r["area"] in a) or (missing and _ausente(r["area"]))):
                continue
        via_sugestao_somente=False
        if t is not None:
            doc=any(not _ausente(r[k]) and t in _buscavel(r[k]) for k in _LABELS)
            sug=sugg and not _ausente(r["assunto_autoral"]) and t in _buscavel(r["assunto_autoral"])
            if not (doc or sug):
                continue
            via_sugestao_somente=not doc and sug
        yield r,via_sugestao_somente

def _candidata(r):
    return r["estado"]=="montada_privada" and _zero(r["restricao_presente"])

def _novo_contador():
    return dict(nominais=0,montagens_fisicas=0,candidatas_editoriais_metadado=0,
        montadas_retidas=0,montadas_com_restricao=0,reservas=0,hold_candidatas=0,
        hold_reservas=0,exclusoes_ou_anuladas=0,pendentes_fonte=0,
        montagens_texto_e_opcoes_estruturados=0,montagens_recorte_integral=0,
        montagens_opcoes_graficas=0,montagens_com_contexto_material_registrado=0,
        acessibilidade_pendente_declarada=0,acessibilidade_sem_flag=0,
        acessibilidade_nao_pendente_declarada=0,
        erro_comum_ausente=0,inicio_ausente=0,dicas_ausentes=0,resolucao_ausente=0,
        area_documental_ausente=0,disciplina_documental_ausente=0,assunto_documental_ausente=0,
        montagens_assunto_documental_ausente_com_sugestao=0,
        qa_independente_declarada=0,qa_independente_false=0,qa_independente_desconhecida=0,
        matches_somente_sugestao_autoral=0,links_assets=0,links_contextos_materiais=0,
        recortes_contexto=0,contextos_documentais_referencias=0,
        treino_ativo=0,pontuavel=0,publicado=0)

def _acumular(c,r,sug):
    c["nominais"]+=1
    c["matches_somente_sugestao_autoral"]+=int(sug)
    for k in ("area","disciplina","assunto"):
        c[k+"_documental_ausente"]+=int(_ausente(r[k]))
    c["contextos_documentais_referencias"]+=r["n_contextos_documentais"]
    st=r["estado"]
    if st in _MONTADAS:
        c["montagens_fisicas"]+=1
        c["candidatas_editoriais_metadado"]+=int(_candidata(r))
        c["montadas_retidas"]+=int(st=="montada_privada_hold")
        c["montadas_com_restricao"]+=int(st=="montada_privada" and r["restricao_presente"]==1)
        c["montagens_texto_e_opcoes_estruturados"]+=int(r["tem_texto"]==1 and r["tem_opcoes_texto"]==1)
        c["montagens_recorte_integral"]+=int(r["tipo_conteudo"] in _RECORTES)
        c["montagens_opcoes_graficas"]+=int(r["tipo_conteudo"]==_GRAFICO)
        c["montagens_com_contexto_material_registrado"]+=int(r["n_contextos_materiais"]>0 or r["n_recortes_contexto"]>0)
        a=r["acessibilidade_pendente"]
        c["acessibilidade_pendente_declarada" if a==1 else "acessibilidade_nao_pendente_declarada" if a==0 else "acessibilidade_sem_flag"]+=1
        for k,flag in (("inicio_ausente","tem_inicio"),("dicas_ausentes","tem_dicas"),("resolucao_ausente","tem_resolucao"),("erro_comum_ausente","tem_erro_comum")):
            c[k]+=int(r[flag]==0)
        c["montagens_assunto_documental_ausente_com_sugestao"]+=int(_ausente(r["assunto"]) and not _ausente(r["assunto_autoral"]))
        q=r["qa_independente"]
        c["qa_independente_declarada" if q==1 else "qa_independente_false" if q==0 else "qa_independente_desconhecida"]+=1
        for field,src in (("links_assets","n_assets"),("links_contextos_materiais","n_contextos_materiais"),("recortes_contexto","n_recortes_contexto")):
            c[field]+=r[src]
    else:
        target={"reserva":"reservas","hold_candidata":"hold_candidatas","hold_reserva":"hold_reservas",
                "exclusao_documental":"exclusoes_ou_anuladas","anulada":"exclusoes_ou_anuladas",
                "pendente_fonte":"pendentes_fonte"}[st]
        c[target]+=1
    _requer(c["nominais"]==sum(c[k] for k in ("montagens_fisicas","reservas","hold_candidatas",
                "hold_reservas","exclusoes_ou_anuladas","pendentes_fonte")))
    _requer(c["montagens_fisicas"]==c["candidatas_editoriais_metadado"]+c["montadas_retidas"]+c["montadas_com_restricao"])
    _requer(c["montagens_fisicas"]==c["acessibilidade_pendente_declarada"]+c["acessibilidade_sem_flag"]+c["acessibilidade_nao_pendente_declarada"])

def resumir(acervo, *, filtros=None, areas=None, sem_area_documentada=False,
            termo=None, incluir_sugestoes_autorais=False,
            agrupar_por=("exame","disciplina"), limite_grupos=100):
    """Aggregated editorial counts; no claims of access, rights or QA promotion."""
    _requer(type(agrupar_por) in (tuple,list) and 1<=len(agrupar_por)<=4 and
            all(type(x) is str and x in _GROUPS for x in agrupar_por) and
            len(set(agrupar_por))==len(agrupar_por) and
            type(limite_grupos) is int and 1<=limite_grupos<=500)
    _requer("assunto_autoral" not in agrupar_por or incluir_sugestoes_autorais is True)
    total=_novo_contador()
    groups=defaultdict(_novo_contador)
    for r,sug in _selecionadas(acervo,filtros=filtros,areas=areas,sem_area_documentada=sem_area_documentada,
                              termo=termo,incluir_sugestoes_autorais=incluir_sugestoes_autorais):
        _acumular(total,r,sug)
        group=tuple(r[k] if k in ("exame","edicao") or not _ausente(r[k]) else None for k in agrupar_por)
        _acumular(groups[group],r,sug)
    order=sorted(groups,key=lambda k:(-groups[k]["nominais"],tuple((x is None,str(x)) for x in k)))
    grupos=[{"chaves":dict(zip(agrupar_por,k)),"contagens":groups[k]} for k in order[:limite_grupos]]
    return {"schema":"planejamento-editorial-metadados-v1","escopo":_ESC,"total":total,
            "agrupar_por":list(agrupar_por),"n_grupos":len(groups),"grupos":grupos,
            "grupos_omitidos":max(0,len(groups)-limite_grupos),
            "acessibilidade_integral_atestada_pelo_indice":False,
            "fonte_definitiva_atestada_pelo_indice":False}

def _pendencias(r):
    # Retained/reserved/excluded items never enter a payload work queue.
    if r["restricao_presente"]!=0:
        return []
    if r["estado"]=="pendente_fonte":
        return ["fonte_documental_pendente"]
    if not _candidata(r):
        return []
    p=[]
    for flag,k in (("tem_inicio","inicio_ausente"),("tem_dicas","dicas_ausentes"),
                   ("tem_resolucao","resolucao_ausente"),("tem_erro_comum","erro_comum_ausente")):
        if r[flag]==0:
            p.append(k)
    if r["tipo_conteudo"] in _RECORTES:
        p.append("avaliar_recorte_integral")
    if r["tipo_conteudo"]==_GRAFICO:
        p.append("avaliar_opcoes_graficas")
    if r["n_contextos_materiais"]>0 or r["n_recortes_contexto"]>0:
        p.append("avaliar_contexto_material")
    if r["acessibilidade_pendente"]==1:
        p.append("acessibilidade_pendente_declarada")
    else:
        p.append("verificar_evidencia_acessibilidade")
        if r["acessibilidade_pendente"] is None:
            p.append("acessibilidade_sem_flag")
    for k in ("area","disciplina","assunto"):
        if _ausente(r[k]):
            p.append(k+"_documental_ausente")
    if r["qa_independente"]!=1:
        # Check existing evidence first; not a claim that QA has never occurred.
        p.append("verificar_pino_qa_independente")
    return p

def _fingerprint_fila(*,pendencia,filtros,areas,sem_area_documentada,termo,incluir_sugestoes_autorais):
    f,a,missing,t,sugg=_selecao(filtros,areas,sem_area_documentada,termo,incluir_sugestoes_autorais)
    # Canonical selection values; the existing reader validates native filter values.
    # Terms/filter values do not appear in the token itself.
    try:
        value={"schema":"fila-cursor-v1","pendencia":pendencia,"filtros":f or {},
               "areas":None if a is None else sorted(a),"sem_area":missing,
               "termo":t,"sugestoes":sugg}
        b=json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode("utf-8")
    except (TypeError,ValueError,OverflowError):
        _erro()
    return hashlib.sha256(b).hexdigest()

def _cursor_fila(token):
    if token is None:
        return None
    _requer(type(token) is str and 1<=len(token)<=1000 and token.isascii())
    try:
        raw=base64.b64decode(token,altchars=b"-_",validate=True)
        v=json.loads(raw)
    except (ValueError,TypeError,UnicodeError):
        _erro()
    _requer(type(v) is list and len(v)==4 and v[0]=="fila-cursor-v1" and
            type(v[1]) is str and _SHA.fullmatch(v[1]) and _id(v[2]) and
            type(v[3]) is str and _SHA.fullmatch(v[3]))
    # This is an accidental-continuity check, not a signature or authorization.
    return v[1],v[2],v[3]

def _emitir_cursor(fp,ultimo,digest_ids):
    v=["fila-cursor-v1",fp,ultimo,digest_ids]
    return base64.urlsafe_b64encode(json.dumps(v,separators=(",",":")).encode("ascii")).decode("ascii")

def _fila(acervo, *, pendencia, filtros=None, areas=None,
                   sem_area_documentada=False,termo=None,incluir_sugestoes_autorais=False,
                   limite,cursor):
    """Metadata-only. Cursor validates unchanged filter and matched ID set."""
    _requer(type(pendencia) is str and pendencia in _PENDENCIAS and
            type(limite) is int and 1<=limite<=5000)
    fp=_fingerprint_fila(pendencia=pendencia,filtros=filtros,areas=areas,
        sem_area_documentada=sem_area_documentada,termo=termo,
        incluir_sugestoes_autorais=incluir_sugestoes_autorais)
    c=_cursor_fila(cursor)
    _requer(c is None or c[0]==fp)
    ultimo=None if c is None else c[1]
    found=(ultimo is None)
    selected_ids=hashlib.sha256(b"fila-cursor-v1\0")
    total=0
    after=0
    items=[]
    for r,sug in _selecionadas(acervo,filtros=filtros,areas=areas,sem_area_documentada=sem_area_documentada,
                              termo=termo,incluir_sugestoes_autorais=incluir_sugestoes_autorais):
        p=_pendencias(r)
        if not p or (pendencia!="todas" and pendencia not in p):
            continue
        rid=r["id"]
        encoded=rid.encode("ascii")
        selected_ids.update(len(encoded).to_bytes(4,"big"));selected_ids.update(encoded)
        total+=1
        if rid==ultimo:
            found=True
        if ultimo is not None and rid<=ultimo:
            continue
        after+=1
        if len(items)<limite:
            d={k:r[k] for k in _QUEUE_FIELDS}
            d["pendencias"]=p
            d["correspondencia_somente_sugestao_autoral"]=bool(sug)
            items.append(d)
    digest=selected_ids.hexdigest()
    _requer(c is None or found and c[2]==digest)
    return {"schema":"fila-editorial-metadados-v1","escopo":_ESC,
            "pendencia":pendencia,"total":total,"itens":items,
            "proximo":_emitir_cursor(fp,items[-1]["id"],digest) if after>limite else None,
            "conteudo_bruto":False,"treino_ativo":0,"pontuavel":0,"publicado":0,
            "acessibilidade_integral_atestada_pelo_indice":False}

def fila_editorial(acervo, *, pendencia, filtros=None, areas=None,
                   sem_area_documentada=False,termo=None,incluir_sugestoes_autorais=False,
                   limite=100,cursor=None):
    """Metadata-only bounded page; cursor token is checked, never authorization."""
    _requer(type(limite) is int and 1<=limite<=200)
    return _fila(acervo,pendencia=pendencia,filtros=filtros,areas=areas,
        sem_area_documentada=sem_area_documentada,termo=termo,
        incluir_sugestoes_autorais=incluir_sugestoes_autorais,limite=limite,cursor=cursor)

def exportar_fila_completa_json(acervo, *, pendencia, filtros=None, areas=None,
                               sem_area_documentada=False,termo=None,
                               incluir_sugestoes_autorais=False):
    """Private UTF-8 queue, bounded at 5,000; reject rather than truncate."""
    r=_fila(acervo,pendencia=pendencia,filtros=filtros,areas=areas,
        sem_area_documentada=sem_area_documentada,termo=termo,
        incluir_sugestoes_autorais=incluir_sugestoes_autorais,limite=5000,cursor=None)
    _requer(r["proximo"] is None and len(r["itens"])==r["total"])
    return (json.dumps(r,ensure_ascii=False,sort_keys=True,separators=(",",":"))+"\n").encode("utf-8")

def exportar_fila_json(acervo, **consulta):
    """UTF-8 private metadata only; no file path, writing or publication."""
    r=fila_editorial(acervo,**consulta)
    return (json.dumps(r,ensure_ascii=False,sort_keys=True,separators=(",",":"))+"\n").encode("utf-8")
