#!/usr/bin/env python3
"""Materializador local privado: representações acessíveis, não banco/score/runtime.
Recebe arquivos JSON exatos do autor e QA. Verifica hashes e base; não consulta gabaritos.
Sem --output, somente RAM. Novo lote = mais pares --batch; não altera arquivo anterior.
"""
import argparse, collections, hashlib, json, os, pathlib, re, sqlite3, stat, sys

BASE_SHA = "c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b"
BASE_BYTES = 416501760
LOTE1 = "6359df6f6361407084e596471cb429c6a2ef8a5015697253fadf7f58678a883e"
LOTE2 = "8ead5d7d7a685ae2842e7fc65e6b874a6ae8c32fe3a34f15b7100e77113169d3"
LOTE3 = "6c521d2c89acab3a722ce1e15addaff3f61b4586d656e0024f7a80c195401fc9"
AUTOR3 = "d6f70bf7d11d4b7702dab0b67011c85ddf6c948407aa290f7fc226e05e8c2e98"
LOTE4 = "17021bad60cfd0ada1fa778f266d7ff334b1112a2a63087a2a85082598b1ffdf"
AUTOR4 = "76ab8fad9dc8f06e97d5d58c81a5452f69f9e74bb7fc37cd3c0861798a256d3f"
C161_CADERNO = "provao-sp-2024-seed2405-serie1-extra-v1-d2-c161"
C161_POSICOES = (1,2,3,6,7,9,10,11,16,17)
C161_Q16_PRE = "04836dfd7891f3c9d985e50bb699b1830539466f02921c1560e2892555704478"
C161_Q16_POST = "b408522ddeec7feecad627ce4def837662169a8e424df9c8aba317cbc08c83ce"
ACESSIBILIDADE_47_SHA = "29b38e7e1cc895a4e9a82b5ecf9f207889754af859cd6fce301cb4f49a7bcb09"
LOTE5 = "8fcfce6086ffab750bbf1ce3f5daac8d23bb9d53369e1deda31748b0a934938c"
AUTOR5 = "21af4f632b25a8afddad8b51c2d0a21f0da7a139f68939546dbf3900d13bba87"
ACESSIBILIDADE_57_SHA = "0e5dc0ccfb62edb862bfbbb8f955392b5c298e355e7dc5cf206c02f5a5a814aa"
ENEM_ANTERIORES_LOTE4 = (("482fa5ee5e5fbd49f49d70b974bad6978256335ed76ee5a31031f52197eec37e",5,5),("666e955eecae1c4ba016027005d3a751c6dc061880959b47ebc9421fda00d955",11,23),(AUTOR3,12,29))
LOTE6 = "4dcde1c4aa9908327a6b4781b43d84639a6586c36ec759138cc674e048198f42"
AUTOR6 = "afaa59f0e5fc2333c91bc968210e4d1ce39fb6b6da44b88070d4597ed8b0e2e9"
C161_26_CADERNO = "provao-sp-2026-seed2602-serie1-extra-v1-d2-c161"
C161_26_POSICOES = (1,2,4,6,7,8,9,10,12,13,14,15,16,17,18)
C161_26_CAS = {
    8: ("0bc759665e7ead80ae94f2798a4c8dc164f95d599d939443b6a554e7ba046b89",
        "b7d452c58e0c176e8e23e8445e6bf179a5445ee0ddb18efcd1e1c538be275900",1336,
        "06bd4f84300dd9b197b7c5e3b5522397e5d03c5ed46e883ccd4bc0129604aa5c",
        "1fdc63ead1cf83d2b634d975d83c78e108b222c2fb784a2ac30e3c5a51a309b3"),
    10: ("2eec2e73fdd7ca0839b59b573d8d201f27a7cb87f27ec24ab67349227875ed50",
         "d775c30bd3f83e378e484515e71f3ab70986025b309beb5623ca695732d0e92c",1381,
         "dba0acf6b63facc4cee43b96669c51c0a79046190d860d131c57ed759c903316",
         "c3e86f90ab57dd690f007c312c044502ccf569f93bbf485579d34430da078741"),
}
LOTE7 = "f099846fad1b5ddb0af3d060af816bce575018b6ee3f0ee19aef2ef7b78df1c0"
AUTOR7 = "34e205471cebb6f1dff174cd2d411f46d045b2940c3495aec13255c4fbbd6896"
ACESSIBILIDADE_72_SHA = "7632bf0671be03953ad1fe0946ed45de725e184a3c7160639ff9f939b13d7549"
ENEM_ANTERIORES_LOTE5 = ENEM_ANTERIORES_LOTE4+((AUTOR5,15,15),)
LOTES_102 = {LOTE1,LOTE2,LOTE3,LOTE4,LOTE5,LOTE6,LOTE7}
LOTE8 = "850a3e2666fabd0c865b40893992bcf678a9e037c33f5376777689e3f4a3f580"
AUTOR8 = "8f5f9c925b12534d638c0a399d396b42fde13cf6b4be89f9ab1938e841b5f063"
C251_25_CADERNO = "provao-sp-2025-seed2503-serie2-principal-v1-d2-c251"
C251_25_POSICOES = (1,2,3,4,6,7,8,9,12,16,17,18)
LOTE9 = "b5a0ec53bcd85bd83ee99a2b38205b7e1f677a84eea3d8fe6c08b41fd46c7802"
AUTOR9 = "824711fb86397c898ee3a680219235c49edcd7e5537e7bb8836d6b5da6a53daa"
LOTE10 = "079b637689532d4c297418fe641eeaea03d659aab7b68567c5ff96b7299f4712"
AUTOR10 = "c18f7b89190d306ff87aa3c5b89d2f29212590aed659908f9f697e0bf6763a0e"
ACESSIBILIDADE_102_SHA = "1eeaa7b600afb92460d5ae9ae3f571e996602d1fea97c916ddc54a7cc2377f4d"
ENEM_ANTERIORES_LOTE6 = ENEM_ANTERIORES_LOTE5+((AUTOR7,15,18),)
ENEM_ANTERIORES_LOTE7 = ENEM_ANTERIORES_LOTE6+((AUTOR9,15,30),)
LOTES_131 = LOTES_102|{LOTE8,LOTE9,LOTE10}
LOTE11 = "c9e37a6ec00ac39ac7b7cd3c5af18456881748050602befdc2f16e50251ff7d0"
AUTOR11 = "b890081bf524e20edd2ded5abc86ea6a27135a16eb4bc352f3644164dd5f270c"
LOTE12 = "1c56d94a5f1724b334220cc8967e3f9001f69214dd96ae9288721c109ff4e0e5"
AUTOR12 = "8af798416b1624cb5f37eb51a689887a56c04f7ea31b1b726685aa50a83794af"
C012_23_CADERNO = "provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012"
C012_23_POSICOES = (1,2,3,4,5,8,9,10,13,14,15,16,17,19)
C151_25_CADERNO = "provao-sp-2025-seed2503-serie1-principal-v1-d2-c151"
C151_25_POSICOES = (1,2,4,5,6,7,8,10,13,15,16,17,18)
ACESSIBILIDADE_131_SHA = "f05420e04f752f8564a78d852d1617d4beee4425b702b851fa2b15bf49583639"
LOTES_158 = LOTES_131|{LOTE11,LOTE12}
PIN_SHA = {
    LOTE1: (14, {
        "6495b98787dde2838dd5a86daa09c4e733e9a7418c305bc1143990a115527ab8",
        "482fa5ee5e5fbd49f49d70b974bad6978256335ed76ee5a31031f52197eec37e",
        "e48403723fefadc349fc0de3089650e14e376d7af037cad56b86287fc5f3f38f"}),
    LOTE2: (21, {
        "70f75ad693b93179692cc3852185af26e874291648826a0518877a92c67cf626",
        "666e955eecae1c4ba016027005d3a751c6dc061880959b47ebc9421fda00d955"}),
}
SCHEMAS = {"prepara.provao.sidecar_transcricao_acessivel_privada/1":"provao",
           "prepara-enem-v23-acessibilidade-textual-candidatas-mt/1":"enem",
           "prepara.fuvest.acessibilidade-descricao-visual-candidata/1":"fuvest"}
class Refusa(ValueError): pass
def exigir(ok, codigo):
    if not ok: raise Refusa(codigo)
def sha(b): return hashlib.sha256(b).hexdigest()
def shat(s): return sha(s.encode("utf-8")) if s is not None else None
def serial(obj): return json.dumps(obj,ensure_ascii=False,separators=(",",":"),allow_nan=False)
def hjson(obj): return shat(serial(obj))
def hexsha(x): return type(x) is str and re.fullmatch(r"[a-f0-9]{64}", x) is not None
def textsafe(s, maxn=20000):
    exigir(type(s) is str and 0<len(s)<=maxn and s.strip() and
           not any(ord(ch)<32 and ch not in "\n\t" for ch in s) and
           not re.search(r"(?:/workspace/|/agent_notes/|/home/agent/|file://|sandbox:)",s), "texto_invalido")
    return s
def shape(o, keys, optional=()):
    exigir(type(o) is dict and set(keys)<=set(o)<=set(keys)|set(optional), "shape_invalido")
def intmin(x,v=0): return type(x) is int and x>=v
def dup_check(pairs):
    out={}
    for k,v in pairs:
        exigir(k not in out, "json_chave_duplicada");out[k]=v
    return out
def parse(b):
    exigir(len(b)<=2_000_000, "entrada_grande")
    return json.loads(b.decode("utf-8"), object_pairs_hook=dup_check,
                      parse_constant=lambda _: (_ for _ in ()).throw(Refusa("json_nao_finito")))
MAX_PIN_BYTES=2_000_000
def stat_ident(st):
    return (st.st_dev,st.st_ino,st.st_mode,st.st_uid,st.st_nlink,st.st_size,st.st_mtime_ns,st.st_ctime_ns)
def private_regular(st):
    return stat.S_ISREG(st.st_mode) and st.st_uid==os.getuid() and st.st_nlink==1 and (st.st_mode&0o077)==0
def regular_meta(p):
    """Entrada regular privada de titular local, sem symlink/alias ou hardlink."""
    p=p.absolute()
    try:
        st=p.lstat()
        exigir(p.resolve(strict=True)==p and stat.S_ISREG(st.st_mode),"entrada_nao_regular")
        exigir(private_regular(st),"entrada_nao_privada")
    except OSError as e:raise Refusa("entrada_nao_regular") from e
    return p,st
def hashfile(p):
    # Hash pelo FD exato conferido contra lstat antes/depois, nunca seguir
    # symlink ou bloquear em FIFO. Evita troca acidental, não é isolamento
    # contra outro processo hostil do mesmo UID.
    p,st=regular_meta(p)
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,"rb") as f:
        local=os.fstat(f.fileno())
        exigir(private_regular(local) and stat_ident(local)==stat_ident(st),"entrada_mudou")
        h=hashlib.file_digest(f,"sha256").hexdigest()
        exigir(stat_ident(os.fstat(f.fileno()))==stat_ident(st),"entrada_mudou")
        _,after=regular_meta(p)
        exigir(stat_ident(after)==stat_ident(st),"entrada_mudou")
    return h
def sealed_db(p,expected_sha,expected_bytes=None):
    """Não usar immutable=1 sobre SQLite com journal externo presente."""
    p,st=regular_meta(p)
    exigir(not any(os.path.lexists(str(p)+suffix) for suffix in ("-wal","-shm","-journal")),"sqlite_nao_selado")
    exigir(hexsha(expected_sha) and (expected_bytes is None or st.st_size==expected_bytes) and
           hashfile(p)==expected_sha,"base_sha")
    p,after=regular_meta(p)
    exigir(stat_ident(st)==stat_ident(after) and
           not any(os.path.lexists(str(p)+suffix) for suffix in ("-wal","-shm","-journal")),"sqlite_nao_selado")
    return p,after
def fora_git(parent):
    # Empty .git directories may be environment placeholders. Genuine worktree
    # marker, .git file/symlink, Git metadata (including HEAD), or bare repo
    # markers in ANY ancestor fail closed. Never create private data in a checkout.
    marcadores=("HEAD","config","index","objects","refs","commondir","gitdir","packed-refs")
    for a in (parent,*parent.parents):
        g=a/".git"
        if a.name==".git":return False
        if os.path.lexists(g):
            if g.is_symlink() or not g.is_dir() or any(os.path.lexists(g/m) for m in marcadores):return False
        if os.path.lexists(a/"HEAD") and any(os.path.lexists(a/m) for m in ("objects","refs","config","packed-refs")):
            return False
    return True
def validar_destino(out):
    exigir(out.is_absolute() and out.suffix==".sqlite" and out.parent.resolve()==out.parent and
           not os.path.lexists(out),"destino_invalido")
    try:st=out.parent.stat()
    except OSError as e:raise Refusa("diretorio_nao_privado") from e
    exigir(stat.S_ISDIR(st.st_mode) and st.st_uid==os.getuid() and (st.st_mode&0o777)==0o700,"diretorio_nao_privado")
    exigir(fora_git(out.parent),"destino_git")
    return st
def read_pin(p):
    p,st=regular_meta(p);exigir(0<st.st_size<=MAX_PIN_BYTES,"pino_tamanho")
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,"rb") as f:
        local=os.fstat(f.fileno())
        exigir(private_regular(local) and stat_ident(local)==stat_ident(st),"pino_mudou")
        b=f.read(MAX_PIN_BYTES+1)
        exigir(len(b)==st.st_size and len(b)<=MAX_PIN_BYTES and stat_ident(os.fstat(f.fileno()))==stat_ident(st),"pino_mudou")
        _,after=regular_meta(p)
        exigir(stat_ident(after)==stat_ident(st),"pino_mudou")
    return b
def preflight_cli(ns):
    # Slots conhecidos: QA14+3 autores, QA21+2 e dez QA de autor único. O SHA do
    # lote/autor ainda é exigido pelo adapter; a forma/quantidade e destino
    # são validados ANTES de ler qualquer conteúdo de candidato.
    exigir((ns.previous is None)==(ns.previous_sha256 is None),"anterior_parametros")
    sizes=[len(a) for a in ns.batch]
    counts=collections.Counter(sizes)
    exigir(1<=len(sizes)<=12 and all(n in (2,3,4) for n in sizes) and
           counts[2]<=10 and counts[3]<=1 and counts[4]<=1,"lotes_args")
    if ns.output is not None:validar_destino(ns.output)
    ns.base,bst=sealed_db(ns.base,BASE_SHA,BASE_BYTES)
    seen={(bst.st_dev,bst.st_ino)}
    if ns.previous is not None:
        ns.previous,pst=sealed_db(ns.previous,ns.previous_sha256)
        key=(pst.st_dev,pst.st_ino);exigir(key not in seen,"entrada_duplicada");seen.add(key)
    groups=[]
    for a in ns.batch:
        group=[]
        for path in a:
            p,st=regular_meta(pathlib.Path(path))
            key=(st.st_dev,st.st_ino)
            exigir(key not in seen,"entrada_duplicada");seen.add(key)
            exigir(0<st.st_size<=MAX_PIN_BYTES,"pino_tamanho")
            group.append(p)
        groups.append(group)
    ns.batch=groups
    return ns
def abrir_base(p):
    p,_=sealed_db(p,BASE_SHA,BASE_BYTES)
    c=sqlite3.connect(p.resolve().as_uri()+"?mode=ro&immutable=1",uri=True)
    c.row_factory=sqlite3.Row;c.execute("PRAGMA query_only=ON");c.execute("PRAGMA trusted_schema=OFF")
    c.create_function("shat",1,shat);c.create_function("shab",1,lambda x:sha(x) if type(x) is bytes else None)
    return c
def one(c,sql,args):
    a=c.execute(sql,args).fetchall()
    exigir(len(a)==1,"vinculo_nao_unico")
    return a[0]
def flagzero(x): return type(x) is int and x==0
def false_dict(o):
    exigir(type(o) is dict and all(v is False or type(v) is int and v==0 for v in o.values()),"gate_origem")
def target(c,id,slot,book=None,pos=None,page=None,idioma=None):
    o=one(c,"""SELECT id,slot,origem_id,chave_documental,exame,edicao,caderno_id,posicao,idioma,pagina_pdf,
        estado,restricao,tipo_conteudo,tem_texto,tem_opcoes_texto,acessibilidade_pendente,
        n_contextos_materiais,n_recortes_contexto,n_contextos_documentais,treino_ativo,pontuavel,publicado,
        folha_definitiva,qa_humana FROM ocorrencia WHERE id=?""",(id,))
    exigir(o["slot"]==slot and o["origem_id"]==id and o["estado"]=="montada_privada" and o["restricao"] is None,
           "nominal_nao_montada")
    exigir(all(flagzero(o[x]) for x in ("treino_ativo","pontuavel","publicado","folha_definitiva","qa_humana")),"gate_base")
    exigir(json.loads(o["chave_documental"])==[o["exame"],o["edicao"],o["caderno_id"],o["posicao"],o["idioma"]],
           "chave_documental")
    if book is not None: exigir(o["caderno_id"]==book and o["posicao"]==pos,"caderno_posicao")
    if page is not None: exigir(o["pagina_pdf"]==page,"pagina_base")
    exigir(o["idioma"]==idioma,"idioma")
    return dict(o)
def require_source(c,slot,sha_expected):
    src=one(c,"SELECT sha256 FROM banco WHERE slot=? AND funcao='conteudo_privado'",(slot,))
    exigir(src[0]==sha_expected,"fonte_slot_sha")
def assert_all_zero_context(o):
    exigir(all(x==0 for x in (o["n_contextos_materiais"],o["n_recortes_contexto"],o["n_contextos_documentais"])),"contexto_pendente")
def frac(o):
    shape(o,("tipo","sinal","numerador","denominador","evidencia"))
    exigir(o["tipo"]=="fracao" and o["sinal"] in ("positivo","menos") and intmin(o["numerador"],1)
           and intmin(o["denominador"],1) and o["evidencia"]=="visual_exata","fracao_invalida")
    return ("−" if o["sinal"]=="menos" else "")+str(o["numerador"])+"/"+str(o["denominador"])
def notation(o):
    if o.get("tipo")=="fracao": return frac(o)
    shape(o,("tipo","equacoes","evidencia"))
    exigir(o["tipo"]=="sistema_de_duas_equacoes" and o["evidencia"]=="visual_exata" and
           type(o["equacoes"]) is list and len(o["equacoes"])==2,"sistema_invalido")
    return "; ".join(textsafe(e,200) for e in o["equacoes"])
def check_pv_payload(o, allow_table=False, c161_26_pos=None):
    shape(o,("blocos_enunciado","alternativas","figura"))
    blocks=o["blocos_enunciado"]
    exigir(type(blocks) is list and 1<=len(blocks)<=20,"blocos_invalidos")
    notation_count=0
    for b in blocks:
        t=b.get("tipo")
        if t=="paragrafo":
            shape(b,("tipo","texto"));textsafe(b["texto"])
        elif t=="lista_ordenada":
            shape(b,("tipo","itens"));exigir(type(b["itens"]) is list and 1<=len(b["itens"])<=12,"lista_invalida")
            for i,l in enumerate(b["itens"],1):
                shape(l,("rotulo","texto"),("notacao_inline",));exigir(l["rotulo"] in (str(i)+".",str(i)+"º"),"ordem_lista")
                textsafe(l["texto"])
                if "notacao_inline" in l:
                    literal=frac(l["notacao_inline"]);exigir(literal in l["texto"],"fracao_inline");notation_count+=1
        elif t=="lista_nao_ordenada":
            shape(b,("tipo","itens"));exigir(type(b["itens"]) is list and 1<=len(b["itens"])<=12,"lista_invalida")
            for a in b["itens"]:textsafe(a)
        elif t=="tabela_textual" and c161_26_pos is not None:
            shape(b,("tipo","cabecalhos","linhas"))
            heads=b["cabecalhos"];lines=b["linhas"]
            # Duas formas exatas, por ocorrência: não converter cabeçalho ausente
            # em categoria imaginada e não alargar a validação de outros lotes.
            dims={7:(2,4),13:(5,1)}.get(c161_26_pos)
            exigir(dims is not None and type(heads) is list and len(heads)==dims[0] and
                   type(lines) is list and len(lines)==dims[1],"c161_26_tabela_shape")
            if c161_26_pos==13:
                exigir(heads[0]=="" and type(heads[0]) is str,"c161_26_canto_ausente")
                for v in heads[1:]:textsafe(v,200)
            else:
                for v in heads:textsafe(v,200)
            exigir(len(set(heads))==len(heads),"c161_26_tabela_header")
            for linha in lines:
                exigir(type(linha) is list and len(linha)==len(heads),"c161_26_tabela_linha")
                for cell in linha:textsafe(cell,200)
            exigir(len({tuple(l) for l in lines})==len(lines),"c161_26_tabela_repetida")
        elif t=="tabela_textual" and allow_table:
            shape(b,("tipo","cabecalhos","linhas"))
            heads=b["cabecalhos"];lines=b["linhas"]
            exigir(type(heads) is list and len(heads)==2 and len(set(textsafe(v) for v in heads))==2 and
                   type(lines) is list and len(lines)==5,"tabela_shape")
            for linha in lines:
                exigir(type(linha) is list and len(linha)==len(heads),"tabela_linha")
                for cell in linha:textsafe(cell,200)
            exigir(len({tuple(l) for l in lines})==len(lines),"tabela_linha_repetida")
        elif t=="quadro_textual":
            shape(b,("tipo","ordem_visual","texto","formula_textual"),("enfase_visual",))
            exigir(b["ordem_visual"] in ("esquerda","direita"),"ordem_quadro")
            textsafe(b["texto"]);textsafe(b["formula_textual"],500)
            if "enfase_visual" in b: exigir(textsafe(b["enfase_visual"]) in b["texto"],"enfase")
        else:raise Refusa("tipo_bloco")
    alt=o["alternativas"];exigir(type(alt) is list and len(alt)==5,"alternativas_count")
    for label,a in zip("ABCDE",alt):
        shape(a,("rotulo","texto"),("notacao",));exigir(a["rotulo"]==label,"ordem_alternativas");textsafe(a["texto"])
        if "notacao" in a:
            exigir(notation(a["notacao"])==a["texto"],"notacao_texto");notation_count+=1
    exigir(len({a["texto"] for a in alt})==5,"alternativas_repetidas")
    g=o["figura"]
    if g is not None:
        shape(g,("tipo","descricao","inserir_apos_bloco","origem"),("rotulos_nativos_incorporados",))
        exigir(g["tipo"]=="diagrama" and g["origem"]=="recorte_visual_original_conferido" and
               intmin(g["inserir_apos_bloco"],1) and g["inserir_apos_bloco"]<=len(blocks),"figura_localizador")
        textsafe(g["descricao"])
        for l in g.get("rotulos_nativos_incorporados",[]):
            # Q08/2026: o rótulo nativo inclui parênteses tipográficos; a
            # descrição pós-CAS mantém literalmente a legenda em frase.
            # Única correspondência pontuacional autorizada pelo pino QA.
            equivalente=(c161_26_pos==8 and l=="(Figura fora de escala)" and
                         "Figura fora de escala." in g["descricao"])
            exigir(textsafe(l) in g["descricao"] or equivalente,"rotulo_visual_ausente")
    tables=sum(b["tipo"]=="tabela_textual" for b in blocks)
    exigir(tables<=1 and not (tables and g),"tabela_escopo")
    escopo="diagrama_descrita" if g else "tabela_textual" if tables else "quadros_textuais" if any(b["tipo"]=="quadro_textual" for b in blocks) else "sem_figura"
    return notation_count,escopo
def check_c161_normalizacoes(x,payload,escopo):
    # Delta limitado aos dez IDs e ao pino autor/QA. Não usar normalização
    # declarada para inferir símbolos faltantes ou aceitar notação de outro lote.
    pos=x["posicao"];changes=x["normalizacoes_visuais"]
    expected={1:2,2:1,3:13,6:0,7:0,9:0,10:0,11:7,16:1,17:0}
    exigir(x["caderno_id"]==C161_CADERNO and pos in C161_POSICOES and
           type(changes) is list and len(changes)==expected[pos],"c161_normalizacoes_count")
    exigir((escopo=="tabela_textual")==(pos==2),"c161_tabela_escopo")
    if pos==2:
        b=next(v for v in payload["blocos_enunciado"] if v["tipo"]=="tabela_textual")
        exigir(len(b["cabecalhos"])==2 and len(b["linhas"])==5,"c161_tabela")
    stem=[]
    for b in payload["blocos_enunciado"]:
        if "texto" in b:stem.append(b["texto"])
        if b["tipo"]=="tabela_textual":stem.extend(b["cabecalhos"]);stem.extend(v for line in b["linhas"] for v in line)
        if "formula_textual" in b:stem.append(b["formula_textual"])
    if payload["figura"]:stem.append(payload["figura"]["descricao"]);stem.extend(payload["figura"].get("rotulos_nativos_incorporados",[]))
    allow={"enunciado":" ".join(stem),**{"alternativa_"+v["rotulo"]:v["texto"] for v in payload["alternativas"]}}
    seen=set()
    for change in changes:
        shape(change,("campo","nativo","visual"))
        field=change["campo"];pre=textsafe(change["nativo"],200);post=textsafe(change["visual"],200)
        exigir(field in allow and pre!=post and post in allow[field] and (field,pre,post) not in seen,"c161_normalizacao_span")
        seen.add((field,pre,post))
    notar=pos in (1,3,11,16)
    exigir(x["modo"]==("notacao_visual_conferida" if notar else "texto_nativo_cotejado_visual"),"c161_modo")
    return changes
def check_c161_26_normalizacoes(c,x,payload,escopo):
    pos=x["posicao"];changes=x["normalizacoes_visuais"]
    expected={1:0,2:0,4:1,6:0,7:1,8:2,9:4,10:1,12:0,13:9,14:0,15:0,16:0,17:1,18:0}
    exigir(x["caderno_id"]==C161_26_CADERNO and pos in C161_26_POSICOES and
           type(changes) is list and len(changes)==expected[pos],"c161_26_normalizacoes_count")
    figs={6:1,8:1,9:1,10:1,12:1,16:2}
    exigir(escopo==("tabela_textual" if pos in (7,13) else "diagrama_descrita" if pos in figs else "sem_figura"),
           "c161_26_escopo")
    blocks=payload["blocos_enunciado"];g=payload["figura"]
    exigir(all(b["tipo"] in ("paragrafo","tabela_textual") for b in blocks),"c161_26_bloco")
    if pos in (7,13):
        exigir(len(blocks)==3 and blocks[1]["tipo"]=="tabela_textual","c161_26_tabela_pos")
    if pos in figs:
        exigir(g["inserir_apos_bloco"]==figs[pos] and
               g["rotulos_nativos_incorporados"]==(["(Figura fora de escala)"] if pos==8 else []),
               "c161_26_figura_pos")
    stem=[]
    for block in blocks:
        if block["tipo"]=="paragrafo":stem.append(block["texto"])
        else:
            stem.extend(block["cabecalhos"]);stem.extend(v for row in block["linhas"] for v in row)
    if g:stem.append(g["descricao"]);stem.extend(g["rotulos_nativos_incorporados"])
    fields={"enunciado":" ".join(stem),**{"alternativa_"+v["rotulo"]:v["texto"] for v in payload["alternativas"]}}
    seen=set()
    for change in changes:
        shape(change,("campo","nativo","visual"))
        f=change["campo"];pre=textsafe(change["nativo"],200);post=textsafe(change["visual"],200)
        exigir(f in fields and pre!=post and post in fields[f] and (f,pre,post) not in seen,
               "c161_26_normalizacao_span")
        # Confirmar a existência do span nativo sem retornar texto bruto.
        exigir(one(c,"SELECT instr(texto,?)>0 FROM raw_provao__questao WHERE id=?",(pre,x["id"]))[0]==1,
               "c161_26_normalizacao_nativo")
        seen.add((f,pre,post))
    exigir(x["modo"]==("notacao_visual_conferida" if expected[pos] else "texto_nativo_cotejado_visual"),
           "c161_26_modo")
    return changes

def cas_c161_26(x,r,raw,escopo):
    pos=x["posicao"];original=x["estrutura"]
    if pos not in C161_26_CAS:
        exigir(r["parecer"]=="GO_SIDECAR_PRIVADO" and "correction" not in r,"c161_26_qa_sem_cas")
        return original,None
    exigir(r["parecer"]=="HOLD_ORIGINAL_GO_CORRECAO_CAS_EXATA" and escopo=="diagrama_descrita" and
           x["id"]==C161_26_CADERNO+"-q%02d"%pos and "correction" in r,"c161_26_qa_cas")
    pre_sha,post_sha,post_bytes,field_pre,field_post=C161_26_CAS[pos];corr=r["correction"]
    shape(corr,("field","from","from_sha256","to","to_sha256","pre_structure_sha256",
                "corrected_structure_sha256","corrected_structure_utf8_bytes","all_other_fields_unchanged","parecer"))
    exigir(corr["field"]=="estrutura.figura.descricao" and corr["all_other_fields_unchanged"] is True and
           corr["parecer"]=="GO_SIDECAR_PRIVADO somente após CAS exata, sem aplicação realizada" and
           shat(raw)==corr["pre_structure_sha256"]==pre_sha,"c161_26_cas_pre")
    exigir(original["figura"]["descricao"]==corr["from"] and shat(corr["from"])==corr["from_sha256"]==field_pre and
           shat(textsafe(corr["to"]))==corr["to_sha256"]==field_post and corr["from"]!=corr["to"],"c161_26_cas_campo")
    payload=json.loads(raw);payload["figura"]["descricao"]=corr["to"];after=serial(payload)
    exigir(shat(after)==corr["corrected_structure_sha256"]==post_sha and
           len(after.encode())==corr["corrected_structure_utf8_bytes"]==post_bytes,"c161_26_cas_post")
    back=json.loads(after);back["figura"]["descricao"]=corr["from"]
    exigir(serial(back)==raw,"c161_26_cas_outros_campos")
    return payload,{"campo":corr["field"],"pre_campo_sha256":field_pre,"post_campo_sha256":field_post,
                    "pre_estrutura_sha256":pre_sha,"post_estrutura_sha256":post_sha}
def check_c251_25_payload(x):
    # Novos formatos somente no caderno/id indicado pelo pino deste lote.
    # Não flexibilizar o parser antigo nem inferir texto de área não inspecionada.
    pos=x["posicao"];p=x["estrutura"]
    exigir(x["caderno_id"]==C251_25_CADERNO and pos in C251_25_POSICOES and
           x["id"]==C251_25_CADERNO+"-q%02d"%pos,"c251_25_identidade")
    shape(p,("blocos_enunciado","alternativas","figura"))
    seq={1:("paragrafo",)*2,2:("paragrafo",)*2,3:("paragrafo","tabela_textual_agrupada","paragrafo","paragrafo"),
         4:("paragrafo",)*2,6:("paragrafo",)*3,7:("paragrafo",)*3,
         8:("paragrafo","paragrafo","tabela_textual","paragrafo","paragrafo"),
         9:("paragrafo","formula_textual","paragrafo","paragrafo","formula_textual","paragrafo"),
         12:("paragrafo",)*3,16:("paragrafo",)*3,17:("paragrafo",)*2,18:("paragrafo",)*4}
    blocks=p["blocos_enunciado"]
    exigir(type(blocks) is list and tuple(b.get("tipo") for b in blocks)==seq[pos],"c251_25_blocos")
    stem=[];formula={}
    def cells(rows,ncol,nrow):
        exigir(type(rows) is list and len(rows)==nrow,"c251_25_tabela_linhas")
        for row in rows:
            exigir(type(row) is list and len(row)==ncol,"c251_25_tabela_colunas")
            for v in row:textsafe(v,200)
        exigir(len({tuple(row) for row in rows})==nrow,"c251_25_tabela_repetida")
        stem.extend(v for row in rows for v in row)
    for idx,b in enumerate(blocks,1):
        t=b["tipo"]
        if t=="paragrafo":
            shape(b,("tipo","texto"));stem.append(textsafe(b["texto"]))
        elif t=="formula_textual":
            shape(b,("tipo","texto","origem"))
            exigir(pos==9 and idx in (2,5) and b["origem"]=="literal_visual_sem_texto_nativo","c251_25_formula_escopo")
            formula["bloco_"+str(idx)]=textsafe(b["texto"],300)
        elif t=="tabela_textual_agrupada":
            shape(b,("tipo","cabecalhos","grupos"));heads=b["cabecalhos"];groups=b["grupos"]
            exigir(pos==3 and type(heads) is list and len(heads)==3 and heads[0]=="" and type(heads[0]) is str and
                   len(set(textsafe(v,200) for v in heads[1:]))==2,"c251_25_canto_ausente")
            exigir(type(groups) is list and len(groups)==2,"c251_25_tabela_grupos")
            stem.extend(heads)
            for i,g in enumerate(groups):
                shape(g,("titulo","cabecalhos_impressos","linhas"))
                exigir(g["cabecalhos_impressos"] is (i==0),"c251_25_header_grupo")
                stem.append(textsafe(g["titulo"],200));cells(g["linhas"],3,2)
            exigir(groups[0]["titulo"]!=groups[1]["titulo"] and
                   [r[0] for r in groups[0]["linhas"]]==[r[0] for r in groups[1]["linhas"]],"c251_25_grupos_distintos")
        elif t=="tabela_textual":
            shape(b,("tipo","cabecalhos","linhas"));heads=b["cabecalhos"]
            exigir(pos==8 and type(heads) is list and len(heads)==2 and len(set(textsafe(v,200) for v in heads))==2,
                   "c251_25_tabela_header")
            stem.extend(heads);cells(b["linhas"],2,5)
        else:raise Refusa("c251_25_tipo_bloco")
    alt=p["alternativas"]
    exigir(type(alt) is list and len(alt)==5,"c251_25_alternativas")
    for l,a in zip("ABCDE",alt):
        shape(a,("rotulo","texto"));exigir(a["rotulo"]==l,"c251_25_ordem");textsafe(a["texto"])
    exigir(len({a["texto"] for a in alt})==5,"c251_25_alternativas_repetidas")
    g=p["figura"];figpos={6:(1,2),7:(1,),12:(1,),16:(2,),17:(1,),18:(2,)}
    if pos in figpos:
        if pos==6:
            shape(g,("tipo","elementos"));exigir(g["tipo"]=="diagramas_em_sequencia" and
                  type(g["elementos"]) is list and len(g["elementos"])==2,"c251_25_figuras_sequencia")
            gs=g["elementos"]
        else:gs=[g]
        for f,idx in zip(gs,figpos[pos]):
            shape(f,("tipo","descricao","inserir_apos_bloco","origem","rotulos_nativos_incorporados"))
            exigir(f["tipo"]=="diagrama" and f["origem"]=="recorte_visual_original_conferido" and
                   type(f["inserir_apos_bloco"]) is int and f["inserir_apos_bloco"]==idx and
                   type(f["rotulos_nativos_incorporados"]) is list,"c251_25_figura_pos")
            desc=textsafe(f["descricao"]);stem.append(desc)
            for label in f["rotulos_nativos_incorporados"]:
                exigir(textsafe(label) in desc,"c251_25_rotulo_visual");stem.append(label)
    else:exigir(g is None,"c251_25_figura_indevida")
    scope={3:"tabela_textual_agrupada",6:"diagramas_em_sequencia",8:"tabela_textual",
           9:"formula_visual_qa_focal",17:"diagrama_e_opcoes_visuais_literais"}.get(pos,
           "diagrama_descrita" if pos in figpos else "sem_figura")
    fields={"enunciado":" ".join(stem),**{"alternativa_"+a["rotulo"]:a["texto"] for a in alt}}
    return scope,fields,formula

def native_options_empty(t):
    # Apenas classificação de ausência do texto de opção; não retornar texto
    # nativo ou opção. Q17 tem somente os cinco marcadores do PDF original.
    if type(t) is not str:return 0
    parts=re.split(r"(?m)^\(([A-E])\)[\t ]*",t)
    return int(len(parts)==11 and parts[1::2]==list("ABCDE") and all(not a.strip() for a in parts[2::2]))

def check_c251_25_evidencia(c,x,fields,formula):
    pos=x["posicao"];norm=x["normalizacoes_visuais"];ins=x["insercoes_visuais_literal"]
    expectnorm={7:1,9:2,12:1,17:2}.get(pos,0)
    expectins={9:2,17:5}.get(pos,0)
    exigir(type(norm) is list and len(norm)==expectnorm and type(ins) is list and len(ins)==expectins,
           "c251_25_evidencia_count")
    seen=set()
    for v in norm:
        shape(v,("campo","nativo","visual"))
        fld=v["campo"];a=textsafe(v["nativo"],300);b=textsafe(v["visual"],300)
        exigir(fld=="enunciado" and a!=b and b in fields[fld] and (fld,a,b) not in seen,"c251_25_normalizacao_span")
        exigir(one(c,"SELECT instr(texto,?)>0 FROM raw_provao__questao WHERE id=?",(a,x["id"]))[0]==1,
               "c251_25_normalizacao_nativo")
        seen.add((fld,a,b))
    expected={}
    if pos==9:
        exigir(set(formula)=={"bloco_2","bloco_5"},"c251_25_formula_escopo")
        expected={k:("enunciado",v) for k,v in formula.items()}
    elif pos==17:
        exigir(not formula,"c251_25_formula_indevida")
        expected={"opcao_"+l:("alternativa_"+l,fields["alternativa_"+l]) for l in "ABCDE"}
        c.create_function("native_options_empty",1,native_options_empty)
        exigir(one(c,"SELECT native_options_empty(texto) FROM raw_provao__questao WHERE id=?",(x["id"],))[0]==1,
               "c251_25_opcoes_nativas_presentes")
    else:exigir(not formula,"c251_25_formula_indevida")
    seen=set()
    for v in ins:
        shape(v,("campo","local","visual","nativo_ausente"));loc=v["local"];visual=textsafe(v["visual"],300)
        exigir(loc in expected and loc not in seen and v["nativo_ausente"] is True and
               (v["campo"],visual)==expected[loc],"c251_25_insercao_vinculo")
        # Confere ausência do literal (QA de pin separada confirma que a
        # expressão, não apenas o Unicode, falta no nativo).
        exigir(one(c,"SELECT instr(texto,?)=0 FROM raw_provao__questao WHERE id=?",(visual,x["id"]))[0]==1,
               "c251_25_insercao_presente_nativo")
        seen.add(loc)
    exigir(seen==set(expected) and x["modo"]==("notacao_visual_conferida" if norm or ins else "texto_nativo_cotejado_visual"),
           "c251_25_modo")
    return norm,ins
def check_pv_158_payload(x,book):
    pos=x["posicao"];p=x["estrutura"]
    ids=C012_23_POSICOES if book==C012_23_CADERNO else C151_25_POSICOES if book==C151_25_CADERNO else ()
    exigir(x["caderno_id"]==book and pos in ids and x["id"]==book+"-q%02d"%pos,"pv158_identidade")
    first=book==C012_23_CADERNO
    if first:
        seq={1:("paragrafo",)*2,2:("paragrafo",)*2,3:("paragrafo",),4:("paragrafo",),5:("paragrafo",),
             8:("paragrafo","lista_nao_ordenada","paragrafo"),9:("paragrafo","tabela_textual","paragrafo"),
             10:("paragrafo",),13:("paragrafo",)*2,14:("paragrafo",),15:("paragrafo",)*2,
             16:("paragrafo",)*2,17:("paragrafo",),19:("paragrafo",)}
        fig_ids=(1,15)
    else:
        seq={1:("paragrafo",)*2,2:("paragrafo",)*2,4:("paragrafo",)*2,5:("paragrafo",)*2,
             6:("paragrafo","paragrafo","tabela_textual","paragrafo"),7:("paragrafo",)*4,8:("paragrafo",)*4,
             10:("paragrafo",)*3,13:("paragrafo","tabela_textual","paragrafo"),15:("paragrafo",)*3,
             16:("paragrafo",)*2,17:("paragrafo",)*3,18:("paragrafo",)*3}
        fig_ids=(5,6,7,8,10,13,16,17)
    shape(p,("blocos_enunciado","alternativas","figura"));blocks=p["blocos_enunciado"]
    exigir(type(blocks) is list and tuple(v.get("tipo") for v in blocks)==seq[pos],"pv158_blocos")
    stem=[];visual_table=None
    for i,v in enumerate(blocks,1):
        t=v["tipo"]
        if t=="paragrafo":
            shape(v,("tipo","texto"));stem.append(textsafe(v["texto"]))
        elif t=="lista_nao_ordenada":
            shape(v,("tipo","itens"));exigir(first and pos==8 and type(v["itens"]) is list and len(v["itens"])==3,"pv158_lista")
            for item in v["itens"]:stem.append(textsafe(item))
        elif t=="tabela_textual":
            visual=not first and pos==13
            shape(v,("tipo","cabecalhos","linhas","origem") if visual else ("tipo","cabecalhos","linhas"))
            dim=(2,2) if first and pos==9 else (2,4) if not first and pos==6 else (2,7) if visual else None
            h=v["cabecalhos"];rr=v["linhas"]
            exigir(dim is not None and type(h) is list and len(h)==dim[0] and
                   len(set(textsafe(a,200) for a in h))==dim[0] and type(rr) is list and len(rr)==dim[1],"pv158_tabela_shape")
            for row in rr:
                exigir(type(row) is list and len(row)==dim[0],"pv158_tabela_linha")
                for cell in row:textsafe(cell,200)
            exigir(len({tuple(row) for row in rr})==dim[1],"pv158_tabela_repetida")
            if visual:
                exigir(i==2 and v["origem"]=="literal_visual_sem_texto_nativo","pv158_tabela_origem")
                visual_table={"literal":"\n".join(" | ".join(row) for row in [h]+rr),"cabecalhos":h}
            else:stem.extend(h);stem.extend(c for row in rr for c in row)
        else:raise Refusa("pv158_tipo_bloco")
    alts=p["alternativas"];exigir(type(alts) is list and len(alts)==5,"pv158_alternativas")
    for k,a in zip("ABCDE",alts):
        shape(a,("rotulo","texto"));exigir(a["rotulo"]==k,"pv158_ordem");textsafe(a["texto"])
    exigir(len({a["texto"] for a in alts})==5,"pv158_alternativas_repetidas")
    g=p["figura"]
    if pos in fig_ids:
        shape(g,("tipo","descricao","inserir_apos_bloco","origem","rotulos_nativos_incorporados"))
        exigir(g["tipo"]=="diagrama" and g["origem"]=="recorte_visual_original_conferido" and
               type(g["inserir_apos_bloco"]) is int and g["inserir_apos_bloco"]==1 and
               type(g["rotulos_nativos_incorporados"]) is list,"pv158_figura_pos")
        desc=textsafe(g["descricao"]);stem.append(desc)
        labels=g["rotulos_nativos_incorporados"]
        exigir(len(labels)==(12 if first and pos==1 else 5 if first and pos==15 else 0),"pv158_rotulos_count")
        for label in labels:
            exigir(textsafe(label) in desc,"pv158_rotulo_visual");stem.append(label)
    else:exigir(g is None,"pv158_figura_indevida")
    scope=({1:"diagrama_e_formula_inline_visual",9:"tabela_e_opcoes_visuais_literais"} if first else
           {6:"diagrama_e_tabela_textual",13:"diagrama_e_tabela_visual_literal"}).get(pos,
           "diagrama_descrita" if pos in fig_ids else "sem_figura")
    return scope,{"enunciado":" ".join(stem),**{"alternativa_"+v["rotulo"]:v["texto"] for v in alts}},visual_table

def check_pv_158_evidencia(c,x,book,fields,visual_table):
    pos=x["posicao"];first=book==C012_23_CADERNO;norm=x["normalizacoes_visuais"];ins=x["insercoes_visuais_literal"]
    nn=({3:11,16:1,17:1} if first else {5:5,15:5,18:1}).get(pos,0)
    ni=({1:1,9:5} if first else {13:1}).get(pos,0)
    exigir(type(norm) is list and len(norm)==nn and type(ins) is list and len(ins)==ni,"pv158_evidencia_count")
    seen=set()
    for v in norm:
        shape(v,("campo","nativo","visual"))
        fld=v["campo"];pre=textsafe(v["nativo"],300);post=textsafe(v["visual"],300)
        exigir(fld in fields and pre!=post and post in fields[fld] and (fld,pre,post) not in seen,
               "pv158_normalizacao_span")
        exigir(one(c,"SELECT instr(texto,?)>0 FROM raw_provao__questao WHERE id=?",(pre,x["id"]))[0]==1,
               "pv158_normalizacao_nativo");seen.add((fld,pre,post))
    expected={}
    if first and pos==1:
        b=x["estrutura"]["blocos_enunciado"][1]["texto"]
        exigir(b.count("√7")==1 and " √7" in b and visual_table is None,"pv158_inline_literal")
        expected={"bloco_2_inline":("enunciado","√7")}
        # Compare the surrounding fragment after removing ONLY the inserted
        # glyph. SQL returns a boolean, never the extracted raw question.
        c.create_function("native_fragment_ws",2,lambda t,f:int(type(t) is str and type(f) is str and f in re.sub(r"\s+"," ",t).strip()))
        exigir(one(c,"SELECT native_fragment_ws(texto,?) FROM raw_provao__questao WHERE id=?",
                   (b.replace(" √7","",1),x["id"]))[0]==1,"pv158_inline_contexto")
    elif first and pos==9:
        exigir(visual_table is None,"pv158_tabela_indevida")
        expected={"opcao_"+l:("alternativa_"+l,fields["alternativa_"+l]) for l in "ABCDE"}
        c.create_function("native_options_empty",1,native_options_empty)
        exigir(one(c,"SELECT native_options_empty(texto) FROM raw_provao__questao WHERE id=?",(x["id"],))[0]==1,
               "pv158_opcoes_nativas_presentes")
    elif not first and pos==13:
        exigir(type(visual_table) is dict,"pv158_tabela_ausente")
        expected={"bloco_2_tabela":("enunciado",visual_table["literal"])}
        # The full visual table and both headings are absent from auxiliary
        # text. Do not require all numbers to be absent elsewhere in stem.
        for h in visual_table["cabecalhos"]:
            exigir(one(c,"SELECT instr(texto,?)=0 FROM raw_provao__questao WHERE id=?",(h,x["id"]))[0]==1,
                   "pv158_tabela_header_nativo")
    else:exigir(visual_table is None,"pv158_tabela_indevida")
    seen=set()
    for v in ins:
        shape(v,("campo","local","visual","nativo_ausente"));loc=v["local"];literal=textsafe(v["visual"],2000)
        exigir(loc in expected and loc not in seen and v["nativo_ausente"] is True and
               (v["campo"],literal)==expected[loc],"pv158_insercao_vinculo")
        exigir(one(c,"SELECT instr(texto,?)=0 FROM raw_provao__questao WHERE id=?",(literal,x["id"]))[0]==1,
               "pv158_insercao_presente_nativo")
        seen.add(loc)
    exigir(seen==set(expected) and x["modo"]==("notacao_visual_conferida" if norm or ins else "texto_nativo_cotejado_visual"),
           "pv158_modo")
    return norm,ins
def check_en_payload(x):
    en=textsafe(x["enunciado"]);opts=x["alternativas"]
    exigir(type(opts) is list and len(opts)==5,"alternativas_count")
    for t in opts:textsafe(t)
    exigir(len(set(opts))==5,"alternativas_repetidas")
    exigir(shat(en)==x["enunciado_sha256"] and hjson(opts)==x["alternativas_json_sha256"],"post_hash")
    o=x["estrutura_editorial"]
    shape(o,("listas",),("formulas_inline","notacao_literal","variaveis_italicas_na_fonte","credito_literal"))
    exigir(intmin(o["listas"]) and o["listas"]<=10, "listas")
    for f in o.get("formulas_inline",[]):
        shape(f,("literal","variaveis_italicas_na_fonte"));exigir(textsafe(f["literal"],300) in en,"formula_ausente")
        exigir(type(f["variaveis_italicas_na_fonte"]) is list,"variaveis")
        for v in f["variaveis_italicas_na_fonte"]:textsafe(v,25)
    for literal in o.get("notacao_literal",[]):textsafe(literal,300)
    for literal in o.get("variaveis_italicas_na_fonte",[]):textsafe(literal,30)
    if "credito_literal" in o:exigir(textsafe(o["credito_literal"]) in en,"credito_nao_literal")
    return {"enunciado":en,"alternativas":opts,"estrutura_editorial":o}
def pv(c,author,x,r,c161=False,c161_26=False,c251_25=False,pv158_book=None):
    exigir(sum(bool(v) for v in (c161,c161_26,c251_25,pv158_book))<=1,"lote_provao_ambiguo")
    id=x["id"];o=target(c,id,"provao",x["caderno_id"],x["posicao"],x["pagina_pdf"])
    assert_all_zero_context(o)
    exigir(o["tipo_conteudo"]=="recorte_integral_texto_auxiliar" and o["tem_opcoes_texto"]==0,"tipo_provao")
    require_source(c,"provao",author["db_base_sha256"])
    if "unificado_base_sha256" in author:
        exigir(author["unificado_base_sha256"]==BASE_SHA and x["unificado"]["id"]==id and
               x["unificado"]["slot"]=="provao" and x["unificado"]["chave_documental"]==json.loads(o["chave_documental"]),"unificado_referencia")
    z=one(c,"""SELECT shat(q.texto),length(CAST(q.texto AS BLOB)),shat(q.pacote_json),q.alternativas_json IS NULL,
         i.alt IS NULL,i.sha256,shab(i.bytes),length(i.bytes),json_extract(q.pacote_json,'$.rect_points'),
         json_extract(q.pacote_json,'$.png_bytes'),f.sha256,g.sha256,f.custodia_verificada,g.custodia_verificada,i.tipo
         FROM raw_provao__questao q JOIN raw_provao__imagem i ON i.questao_id=q.id
         JOIN raw_provao__fonte f ON q.prova_fonte=f.fonte_id JOIN raw_provao__fonte g ON q.folha_fonte=g.fonte_id
         WHERE q.id=? AND i.asset_id=?""",(id,x["asset_id"]))
    pre=x["preimage"]
    exigir(pre["alternativas_json"]==pre["asset_alt"]=="SQL_NULL" and pre["sidecar"]=="AUSENTE","preimage_provao")
    exigir(tuple(z[:5])==(pre["texto_auxiliar_sha256"],pre["texto_auxiliar_utf8_bytes"],pre["pacote_json_sha256"],1,1) and
           z[0]==x["texto_nativo_sha256"]==r["preimage_text_sha256"],"preimage_provao")
    exigir(z[5]==z[6]==x["crop_png_sha256"]==r["source_asset_sha256"] and
           z[7]==z[9] and json.loads(z[8])==x["rect_points"] and z[10]==x["prova_sha256"] and
           z[11]==x["folha_sha256"] and z[12]==z[13]==1 and z[14]=="recorte_integral","asset_provao")
    exigir(x["asset_id"]==r["source_asset"],"asset_vinculo")
    if c161_26:
        exigir(x["caderno_id"]==C161_26_CADERNO and x["posicao"] in C161_26_POSICOES and
               x["unificado"]["preimage_concordante"] is True and
               x["unificado"]["asset_blob_sha256"]==z[5] and x["unificado"]["asset_blob_bytes"]==z[7],"c161_26_asset_preimage")
    if c251_25:
        exigir(x["caderno_id"]==C251_25_CADERNO and x["posicao"] in C251_25_POSICOES and
               x["unificado"]["preimage_concordante"] is True and
               x["unificado"]["asset_blob_sha256"]==z[5] and x["unificado"]["asset_blob_bytes"]==z[7],
               "c251_25_asset_preimage")
        escopo,fields,formula=check_c251_25_payload(x);n=0
    elif pv158_book is not None:
        exigir(x["caderno_id"]==pv158_book and x["unificado"]["preimage_concordante"] is True and
               x["unificado"]["asset_blob_sha256"]==z[5] and x["unificado"]["asset_blob_bytes"]==z[7] and
               r["source_asset_bytes"]==z[7] and r["source_page"]==x["pagina_pdf"] and r["proof_meta_sha256"]==z[10] and
               r["sheet_meta_sha256"]==z[11] and r["preimage_pack_sha256"]==z[2],"pv158_asset_preimage")
        escopo,fields,visual_table=check_pv_158_payload(x,pv158_book);n=0
    else:
        n,escopo=check_pv_payload(x["estrutura"],allow_table=c161,
                                 c161_26_pos=x["posicao"] if c161_26 else None)
    modo=x.get("modo","texto_nativo_cotejado_visual")
    if c161:
        changes=check_c161_normalizacoes(x,x["estrutura"],escopo)
        exigir(n==0 and r["mode"]==modo,"modo_c161")
    elif c161_26:
        changes=check_c161_26_normalizacoes(c,x,x["estrutura"],escopo)
        exigir(n==0 and r["mode"]==modo,"modo_c161_26")
    elif c251_25:
        changes,insertions=check_c251_25_evidencia(c,x,fields,formula)
        exigir(r["mode"]==modo and r["parecer"]=="GO_SIDECAR_PRIVADO" and "correction" not in r and
               x["qa"]["correcao_ou_chave_nao_consultada"] is True,"c251_25_qa_literal")
    elif pv158_book is not None:
        changes,insertions=check_pv_158_evidencia(c,x,pv158_book,fields,visual_table)
        exigir(r["mode"]==modo and r["parecer"]=="GO_SIDECAR_PRIVADO" and "correction" not in r and r["applied"] is False and
               r["post_structure_bytes"]==x["postimage"]["estrutura_utf8_bytes"] and
               x["qa"]["correcao_ou_chave_nao_consultada"] is True,"pv158_qa_literal")
    else:
        exigir((modo=="notacao_visual_conferida" and n>0 and r.get("mode")==modo) or
               (modo=="texto_nativo_cotejado_visual" and n==0 and r.get("mode",modo)==modo),"modo_provao")
    # Primeiro hash da estrutura exata do autor, sempre; correção QA apenas
    # depois. Não substituir payload original sem preimagem concordante.
    original=x["estrutura"];raw=serial(original)
    exigir(shat(raw)==x["postimage"]["estrutura_sha256"]==r["post_structure_sha256"] and len(raw.encode())==x["postimage"]["estrutura_utf8_bytes"], "post_provao")
    payload=original;preimage={**pre}
    if c161:
        preimage["evidencia_normalizacoes_visuais"]=changes
        if x["posicao"]==16:
            exigir(r["parecer"]=="HOLD_ORIGINAL_GO_CORRECAO_CAS_EXATA" and id==C161_CADERNO+"-q16","c161_qa_cas")
            corr=r["correction"]
            shape(corr,("field","from","from_sha256","to","to_sha256","pre_structure_sha256",
                        "corrected_structure_sha256","corrected_structure_utf8_bytes","all_other_fields_unchanged","parecer"))
            exigir(corr["field"]=="estrutura.figura.descricao" and escopo=="diagrama_descrita" and
                   corr["all_other_fields_unchanged"] is True and corr["parecer"]=="GO_SIDECAR_PRIVADO somente após CAS exata, sem aplicação realizada" and
                   shat(raw)==corr["pre_structure_sha256"]==C161_Q16_PRE,"c161_cas_pre")
            exigir(original["figura"]["descricao"]==corr["from"] and shat(corr["from"])==corr["from_sha256"] and
                   shat(textsafe(corr["to"]))==corr["to_sha256"] and corr["from"]!=corr["to"],"c161_cas_campo")
            # Nova estrutura exata; trocar um campo, sem alterar o autor.
            payload=json.loads(raw);payload["figura"]["descricao"]=corr["to"]
            after=serial(payload)
            exigir(shat(after)==corr["corrected_structure_sha256"]==C161_Q16_POST and
                   len(after.encode())==corr["corrected_structure_utf8_bytes"],"c161_cas_post")
            back=json.loads(after);back["figura"]["descricao"]=corr["from"]
            exigir(serial(back)==raw,"c161_cas_outros_campos")
            check_pv_payload(payload,allow_table=True);check_c161_normalizacoes(x,payload,escopo)
            preimage["correcao_qa_cas"]={"campo":corr["field"],"pre_campo_sha256":corr["from_sha256"],
                "post_campo_sha256":corr["to_sha256"],"pre_estrutura_sha256":corr["pre_structure_sha256"],
                "post_estrutura_sha256":corr["corrected_structure_sha256"]}
        else:
            exigir(r["parecer"]=="GO_SIDECAR_PRIVADO" and "correction" not in r,"c161_qa_sem_cas")
    elif c161_26:
        preimage["evidencia_normalizacoes_visuais"]=changes
        payload,correction=cas_c161_26(x,r,raw,escopo)
        if correction is not None:
            check_pv_payload(payload,c161_26_pos=x["posicao"])
            check_c161_26_normalizacoes(c,x,payload,escopo)
            preimage["correcao_qa_cas"]=correction
    elif c251_25:
        preimage["evidencia_normalizacoes_visuais"]=changes
        preimage["evidencia_insercoes_visuais_literal"]=insertions
        preimage["qa_escopo_visual"]={"inspecao":"parcial_focal_formulas" if x["posicao"]==9 else "recorte_integral",
                                   "acessibilidade_integral_atestada":False}
    elif pv158_book is not None:
        preimage["evidencia_normalizacoes_visuais"]=changes
        preimage["evidencia_insercoes_visuais_literal"]=insertions
        preimage["qa_escopo_visual"]={"inspecao":"recorte_integral","acessibilidade_integral_atestada":False}
    for k in ("qa_independente","qa_humana","direitos_componentes","acessibilidade_integral","publicado","treino_ativo","pontuavel","folha_definitiva"):
        exigir(x["qa"].get(k) is False,"gate_autor")
    evidence={"asset_id":x["asset_id"],"papel":"recorte_integral","pagina_pdf":x["pagina_pdf"],"rect":x["rect_points"],"prova_sha256":z[10],"folha_sha256":z[11],"asset_sha256":z[5],"asset_bytes":z[7],"texto_nativo_sha256":z[0]}
    return o,"transcricao_enunciado_opcoes",modo,escopo,payload,preimage,evidence
def enem(c,author,x,r):
    id=x["id"];o=target(c,id,"enem",x["caderno_id"],x["posicao"],x["pagina_pdf"],"comum")
    assert_all_zero_context(o)
    exigir(o["tipo_conteudo"]=="recorte_integral" and o["tem_texto"]==o["tem_opcoes_texto"]==0 and x["contextos"]==0 and x["forma_candidata"]=="texto_completo_com_copia_integral_preservada","tipo_enem")
    require_source(c,"enem",author["base"]["sqlite_sha256"])
    crop=x["crop"]
    z=one(c,"""SELECT q.tipo,q.enunciado IS NULL,q.alternativas_json IS NULL,q.qa_independente,
         i.sha256,shab(i.conteudo),length(i.conteudo),i.pagina_pdf,i.bbox_json,i.tipo,shat(i.alt),
         f.sha256,g.sha256,f.byte_exato,g.byte_exato
         FROM raw_enem__questao q JOIN raw_enem__imagem i ON q.nominal_id=i.nominal_id
         JOIN raw_enem__fonte f ON q.prova_fonte=f.id JOIN raw_enem__fonte g ON q.folha_fonte=g.id
         WHERE q.nominal_id=? AND i.asset_id=?""",(id,crop["asset_id"]))
    exigir(tuple(z[:4])==("recorte_integral",1,1,1) and x["preimage"]=={"tipo":"recorte_integral","enunciado_sql_null":True,"alternativas_sql_null":True,"qa_independente_material_privado":True,"qa_nova_transcricao":False} and r["preimage"]=="SQL_NULL_enunciado_e_alternativas","preimage_enem")
    exigir(z[4]==z[5]==crop["sha256"]==r["source_asset_sha256"] and z[6]==crop["bytes"] and
           z[7]==o["pagina_pdf"] and json.loads(z[8])==crop["bbox"] and z[9]==crop["tipo"]=="recorte_integral" and
           crop["asset_id"]==r["source_asset"] and z[11]==x["prova_sha256"] and z[12]==x["folha_sha256"] and
           type(x["prova_byte_exata"]) is bool and z[13]==int(x["prova_byte_exata"]) and z[14]==1 and x["folha_byte_exata"] is True,"asset_enem")
    exigir(one(c,"SELECT count(*) FROM raw_enem__contexto_questao WHERE nominal_id=?",(id,))[0]==0,"contexto_enem")
    payload=check_en_payload(x)
    exigir(r["post_enunciado_sha256"]==x["enunciado_sha256"] and r["post_alternativas_sha256"]==x["alternativas_json_sha256"],"post_enem")
    false_dict(x["gates"]);exigir(x["aplicado"] is False and x["qa_independente_da_transcricao_pendente"] is True,"gate_autor")
    pre={**x["preimage"],"asset_alt_sha256":z[10],"prova_byte_exata":x["prova_byte_exata"],"folha_byte_exata":x["folha_byte_exata"]}
    evidence={"asset_id":crop["asset_id"],"papel":z[9],"pagina_pdf":z[7],"rect":crop["bbox"],"prova_sha256":z[11],"folha_sha256":z[12],"asset_sha256":z[4],"asset_bytes":z[6],"texto_nativo_sha256":None}
    return o,"transcricao_enunciado_opcoes","transcricao_visual_enem","sem_figura",payload,pre,evidence
def fu(c,author,x,r):
    id=x["id"];m=re.fullmatch(r"fuvest-(2018|2019|2021|2022|2024|2026)-f1-(v1|v)-q([0-9]{3})",id)
    exigir(m is not None,"identidade_fuvest")
    year,variant,pos=m.groups();slot="fuvest"+year;book=id.rsplit("-q",1)[0]
    exigir(x["posicao"]==int(pos) and x["canonicalId"]==f"fuvest:{year}:f1:regular:{variant.upper()}:q{pos}","identidade_autor_fuvest")
    o=target(c,id,slot,book,int(pos))
    exigir(o["acessibilidade_pendente"]==1 and x["contextPendingBefore"]==x["contextPendingAfter"]==1 and
           o["tipo_conteudo"] in ("objetiva_5_alternativas","objetiva_5_alternativas_graficas"),"acessibilidade_fuvest")
    require_source(c,slot,author["sourceBank"]["sha256"])
    a=x["sourceAsset"];cas=x["assetAltCAS"]; P="raw_"+slot+"__"
    z=one(c,f"""SELECT a.id,a.type,a.page,a.crop_json,a.width,a.height,a.bytes,a.sha256,shab(a.png),length(a.png),
         shat(a.alt),q.accessible_context_pending,s.sha256,qa.resultado,qa.parecer_sha256
         FROM {P}question q JOIN {P}question_asset l ON l.question_id=q.id JOIN {P}asset a ON a.id=l.asset_id
         JOIN {P}source s ON s.id=a.source_id JOIN {P}qa_parecer_privado qa ON qa.id=q.id
         WHERE q.id=? AND a.id=?""",(id,a["id"]))
    exigir(tuple(z[:8])==(a["id"],a["type"],a["page"],a["crop_json"],a["width"],a["height"],a["bytes"],a["sha256"]) and
           z[8]==z[7]==r["source_asset_sha256"] and z[9]==a["bytes"] and a["id"]==r["source_asset"]==cas["rowKey"] and
           z[10]==cas["preimageSha256"]==r["preimage_alt_sha256"]==shat(cas["preimage"]) and
           z[11]==1 and z[12]==author["sourceDocIdentity"]["proofSHA"] and
           z[13]==x["qaParecer"]["resultado"] and z[14]==x["qaParecer"]["sha256"],"asset_fuvest")
    exigir(cas["field"]=="asset.alt" and cas["applied"] is False and textSafeAlt(cas["proposed"]) and
           shat(cas["proposed"])==cas["proposedSha256"]==r["post_alt_sha256"],"post_fuvest")
    proposed=[];source_hashes=[]
    opts=x["optionDescriptions"];ps=r["option_description_proposals"]
    exigir(type(opts) is list and len(opts) in (0,5) and type(ps) is list and len(ps)==len(opts),"opcoes_visuais")
    if opts:exigir(o["tipo_conteudo"]=="objetiva_5_alternativas_graficas","opcoes_visuais_tipo")
    for i,(option,review) in enumerate(zip(opts,ps)):
        exigir(option["ordinal"]==review["ordinal"]==i and option["sourceAssetSha256"]==z[7] and
               option["originalBodyRetained"] is True and option["applied"] is False,"ordem_opcao_visual")
        pre=one(c,f"SELECT shat(body) FROM {P}option WHERE question_id=? AND ordinal=?",(id,i))[0]
        exigir(pre==option["baselineSha256"]==review["preimage_sha256"]==shat(option["baselineBody"]) and
               shat(textsafe(option["description"]))==option["descriptionSha256"]==review["proposed_sha256"],"hash_opcao_visual")
        proposed.append({"ordinal":i,"rotulo":"ABCDE"[i],"descricao":option["description"]})
        source_hashes.append({"ordinal":i,"baseline_sha256":pre,"proposed_sha256":option["descriptionSha256"]})
    false_dict(author["gates"])
    payload={"descricao_asset":cas["proposed"],"descricoes_opcoes":proposed}
    pre={"asset_alt_sha256":z[10],"opcoes":source_hashes,"context_pending":1}
    evidence={"asset_id":a["id"],"papel":a["type"],"pagina_pdf":a["page"],"rect":json.loads(a["crop_json"]),"prova_sha256":z[12],"folha_sha256":None,"asset_sha256":z[7],"asset_bytes":z[9],"texto_nativo_sha256":None}
    return o,"descricao_visual_parcial","descricao_visual_fuvest","opcoes_graficas" if opts else "figura_parcial",payload,pre,evidence
def textSafeAlt(s):textsafe(s);return True

DDL = """
CREATE TABLE sidecar_meta(id INTEGER PRIMARY KEY CHECK(id=1),schema_version INTEGER NOT NULL CHECK(schema_version=1),
base_sha256 TEXT NOT NULL, finalidade TEXT NOT NULL CHECK(finalidade='revisao_acessibilidade_privada'),
geracao INTEGER NOT NULL CHECK(geracao>=1), anterior_sha256 TEXT);
CREATE TABLE lote(qa_sha256 TEXT PRIMARY KEY, total INTEGER NOT NULL CHECK(total>0), autores_sha_json TEXT NOT NULL,
status TEXT NOT NULL CHECK(status='go_escopo_privado_candidato'));
CREATE TABLE representacao(id_ocorrencia TEXT NOT NULL, tipo TEXT NOT NULL CHECK(tipo IN ('transcricao_enunciado_opcoes','descricao_visual_parcial')),
versao INTEGER NOT NULL CHECK(versao>=1), slot TEXT NOT NULL, origem_id TEXT NOT NULL, chave_documental TEXT NOT NULL,
tipo_conteudo_origem TEXT NOT NULL, pagina_pdf INTEGER NOT NULL CHECK(pagina_pdf>0), modo TEXT NOT NULL, escopo_figura TEXT NOT NULL,
payload_json TEXT NOT NULL, payload_sha256 TEXT NOT NULL, payload_utf8_bytes INTEGER NOT NULL CHECK(payload_utf8_bytes>0),
preimage_json TEXT NOT NULL, preimage_sha256 TEXT NOT NULL, autor_sha256 TEXT NOT NULL, qa_sha256 TEXT NOT NULL REFERENCES lote(qa_sha256),
status TEXT NOT NULL CHECK(status='qa_escopo_privado_go_candidato'),
direitos INTEGER NOT NULL DEFAULT 0 CHECK(direitos=0),qa_humana INTEGER NOT NULL DEFAULT 0 CHECK(qa_humana=0),
acessibilidade_integral INTEGER NOT NULL DEFAULT 0 CHECK(acessibilidade_integral=0),folha_definitiva INTEGER NOT NULL DEFAULT 0 CHECK(folha_definitiva=0),
publicavel INTEGER NOT NULL DEFAULT 0 CHECK(publicavel=0),treino_ativo INTEGER NOT NULL DEFAULT 0 CHECK(treino_ativo=0),
pontuavel INTEGER NOT NULL DEFAULT 0 CHECK(pontuavel=0),publicado INTEGER NOT NULL DEFAULT 0 CHECK(publicado=0),
PRIMARY KEY(id_ocorrencia,tipo,versao));
CREATE TABLE evidencia_recorte(id_ocorrencia TEXT NOT NULL,tipo TEXT NOT NULL,versao INTEGER NOT NULL,
slot TEXT NOT NULL,asset_id TEXT NOT NULL,papel TEXT NOT NULL,pagina_pdf INTEGER NOT NULL CHECK(pagina_pdf>0),
rect_json TEXT NOT NULL,prova_sha256 TEXT NOT NULL,folha_sha256 TEXT,asset_sha256 TEXT NOT NULL,
asset_bytes INTEGER NOT NULL CHECK(asset_bytes>0),texto_nativo_sha256 TEXT,
PRIMARY KEY(id_ocorrencia,tipo,versao,slot,asset_id),
FOREIGN KEY(id_ocorrencia,tipo,versao) REFERENCES representacao(id_ocorrencia,tipo,versao));
CREATE TABLE parecer_transcricao(id_ocorrencia TEXT NOT NULL,tipo TEXT NOT NULL,versao INTEGER NOT NULL,
parecer_sha256 TEXT NOT NULL REFERENCES lote(qa_sha256),payload_sha256 TEXT NOT NULL,escopo TEXT NOT NULL,
resultado TEXT NOT NULL CHECK(resultado='GO_SIDECAR_PRIVADO'),
PRIMARY KEY(id_ocorrencia,tipo,versao,parecer_sha256),
FOREIGN KEY(id_ocorrencia,tipo,versao) REFERENCES representacao(id_ocorrencia,tipo,versao));
CREATE INDEX representacao_slot ON representacao(slot,tipo,modo,id_ocorrencia,versao);
"""
def init():
    d=sqlite3.connect(":memory:");d.execute("PRAGMA foreign_keys=ON");d.execute("PRAGMA trusted_schema=OFF")
    d.executescript(DDL);d.execute("INSERT INTO sidecar_meta VALUES(1,1,?,'revisao_acessibilidade_privada',1,NULL)",(BASE_SHA,));d.commit();return d
def verify_enem_literal(c,qa,authors_bytes,*,lote_sha,autor_sha,schema,numero,prefix):
    exigir(qa.get("schema")==schema and
           qa["source_pin"]["sha256"]==autor_sha and qa["veredito"]==f"GO_{numero}_transcricoes_literais_privadas_por_CAS",prefix+"_schema")
    gates=dict(qa["gates"]);exigir(gates.pop("qa_independente_transcricao_privada") is True,prefix+"_transcricao")
    false_dict(gates)
    exigir(len(authors_bytes)==1 and sha(authors_bytes[0])==autor_sha and len(qa["rows"])==numero,prefix+"_pin")
    a=parse(authors_bytes[0])
    exigir(a["schema"]=="prepara-enem-v23-acessibilidade-textual-candidatas-mt/1" and
           qa["base_sha256"]==a["base"]["sqlite_sha256"],prefix+"_base")
    source={x["id"]:x for x in a["ocorrencias"]}
    exigir(len(source)==len(a["ocorrencias"])==numero,prefix+"_cobertura")
    accepted=[];seen=set()
    for q in qa["rows"]:
        id=q["id"];exigir(id in source and id not in seen,prefix+"_id");seen.add(id);x=source[id]
        exigir(q["qa_transcricao_visual"]==q["qa_simbolos_creditos_ordem"]=="GO" and
               all(q[k] is False for k in ("aplicado","acessibilidade_integral_atestada","score","release")) and
               q["preimage"]=={"tipo":"recorte_integral","enunciado":"sql_null","alternativas_json":"sql_null","qa_material_privada":1,"contextos":0},
               prefix+"_resultado")
        o=one(c,"SELECT edicao,ano_aplicacao,posicao,pagina_pdf FROM ocorrencia WHERE id=?",(id,))
        exigir(tuple(o)==(q["edicao"],q["ano_aplicacao"],q["q"],q["pagina_pdf"]) and x["ano_aplicacao"]==q["ano_aplicacao"] and
               q["source_prova_sha256"]==x["prova_sha256"] and q["prova_byte_exata"] is x["prova_byte_exata"],prefix+"_identidade")
        r={"id":id,"preimage":"SQL_NULL_enunciado_e_alternativas","source_asset":x["crop"]["asset_id"],
           "source_asset_sha256":q["crop_sha256"],"post_enunciado_sha256":q["enunciado_sha256"],
           "post_alternativas_sha256":q["alternativas_json_sha256"]}
        o,t,mode,scope,payload,pre,ev=enem(c,a,x,r)
        accepted.append((o,t,mode,scope,payload,pre,ev,autor_sha,lote_sha))
    exigir(seen==set(source),prefix+"_cobertura")
    return lote_sha,[autor_sha],accepted
def verify_lote3(c,qa,authors_bytes):
    return verify_enem_literal(c,qa,authors_bytes,lote_sha=LOTE3,autor_sha=AUTOR3,
        schema="prepara.enem-v23.mt-acessibilidade-textual-qa-lote3.v1",numero=12,prefix="qa3")
def verify_lote5(c,qa,authors_bytes):
    exigir(qa["coverage"]["nominais"]==qa["coverage"]["go"]==qa["coverage"]["folha_meta_sha_exato"]==15 and
           qa["coverage"]["hold"]==qa["coverage"]["correcoes"]==qa["coverage"]["aplicadas"]==0 and
           qa["coverage"]["retidas_nesta_triagem_intocadas"]==15,"qa5_cobertura")
    return verify_enem_literal(c,qa,authors_bytes,lote_sha=LOTE5,autor_sha=AUTOR5,
        schema="prepara.enem-v23.mt-acessibilidade-textual-qa-lote4.v1",numero=15,prefix="qa5")
def verificar_disjuncao_lote5(batches):
    # Candidatas e posições retidas nas triagens anteriores formam um conjunto
    # de exclusão documental; não olhar o conteúdo das retidas nem promovê-las.
    qrows=[parse(qb) for qb,_ in batches if sha(qb)==LOTE5]
    if not qrows:return
    exigir(len(qrows)==1,"qa5_duplicado")
    qa=qrows[0];d=qa["disjuncao"]
    autores={}
    pins={i[0] for i in ENEM_ANTERIORES_LOTE4}|{AUTOR5}
    for _,bs in batches:
        for by in bs:
            h=sha(by)
            if h in pins:
                exigir(h not in autores,"qa5_autor_duplicado")
                autores[h]=parse(by)
    exigir(set(autores)==pins,"qa5_autores_anteriores")
    def triagem(a,nc,nr):
        exigir(a.get("schema")=="prepara-enem-v23-acessibilidade-textual-candidatas-mt/1","qa5_schema_autor")
        c=[x["id"] for x in a["ocorrencias"]];r=[x["id"] for x in a["retidas_na_triagem_nova"]]
        exigir(len(c)==nc and len(r)==nr and len(set(c))==nc and len(set(r))==nr and not set(c)&set(r),
               "qa5_triagem_particao")
        exigir(all(type(id) is str and id.startswith("enem-") for id in c+r),"qa5_id_triagem")
        return set(c),set(r)
    oldgo=set();oldret=set()
    for h,nc,nr in ENEM_ANTERIORES_LOTE4:
        g,r=triagem(autores[h],nc,nr)
        exigir(not (g|r)&(oldgo|oldret),"qa5_anteriores_sobrepostos")
        oldgo|=g;oldret|=r
    newgo,newret=triagem(autores[AUTOR5],15,15)
    exigir(len(oldgo)==28 and len(oldret)==57 and len(oldgo|oldret)==85 and
           len(newgo|newret)==30 and not (newgo|newret)&(oldgo|oldret),"qa5_disjuncao")
    exigir({(v["sha256"],v["go"],v["retidas"]) for v in d["anterior"]}==set(ENEM_ANTERIORES_LOTE4) and
           d["ids_anteriores_unicos"]==85 and d["go_anteriores"]==28 and d["retidas_anteriores"]==57 and
           d["ids_novos_unicos"]==30 and d["candidatas_novas"]==15 and d["retidas_novas"]==15 and d["intersecao"]==0 and
           {v["id"] for v in qa["rows"]}==newgo,"qa5_ledger_disjuncao")
    controls=autores[AUTOR5]["controles"]
    exigir(controls["triadas"]==30 and controls["candidatas_literais"]==15 and controls["retidas_nesta_triagem"]==15 and
           controls["anterior_exclusao_28_go_57_retidas"]==85 and controls["intersecao_com_anteriores"]==0 and
           controls["reservas"]==controls["contextos_adicionais"]==0,"qa5_autor_disjuncao")
def verify_lote4(c,qa,authors_bytes):
    exigir(qa.get("schema")=="prepara.qa.independente.normalizacao_privada/1" and
           qa["input"]["sha"]==AUTOR4 and len(authors_bytes)==1 and
           sha(authors_bytes[0])==AUTOR4 and len(authors_bytes[0])==qa["input"]["bytes"] and len(qa["rows"])==10,"c161_qa_pin")
    false_dict(qa["gates"])
    exigir(qa["results"]["go_exact_original"]==9 and qa["results"]["hold_original"]==1 and
           qa["results"]["go_after_exact_cas_proposed"]==1 and qa["results"]["applied"]==0 and
           qa["results"]["released"]==0,"c161_qa_result")
    a=parse(authors_bytes[0])
    exigir(a["schema"]=="prepara.provao.sidecar_transcricao_acessivel_privada/1" and
           a["unificado_base_sha256"]==BASE_SHA and len(a["rows"])==10,"c161_autor")
    source={x["id"]:x for x in a["rows"]}
    expect={C161_CADERNO+"-q"+("%02d"%i) for i in C161_POSICOES}
    exigir(set(source)==expect and len(set(source))==len(a["rows"]),"c161_cobertura_autor")
    accepted=[];seen=set();cas_count=0
    for r in qa["rows"]:
        id=r["id"];exigir(id in source and id not in seen,"c161_id_qa");seen.add(id)
        exigir(type(r["checks"]) is dict and len(r["checks"])==14 and all(v is True for v in r["checks"].values()),"c161_qa_falhou")
        x=source[id]
        o,t,mode,scope,payload,pre,ev=pv(c,a,x,r,c161=True)
        cas_count+=int("correcao_qa_cas" in pre)
        accepted.append((o,t,mode,scope,payload,pre,ev,AUTOR4,LOTE4))
    exigir(seen==expect and len(accepted)==10 and cas_count==1,"c161_cobertura_qa")
    return LOTE4,[AUTOR4],accepted
def verify_lote6(c,qa,authors_bytes):
    exigir(qa.get("schema")=="prepara.qa.independente.normalizacao_privada/1" and
           qa["input"]["sha256"]==AUTOR6 and len(authors_bytes)==1 and
           sha(authors_bytes[0])==AUTOR6 and len(authors_bytes[0])==qa["input"]["bytes"]==49391 and
           len(qa["rows"])==15,"c161_26_qa_pin")
    gates=dict(qa["gates"]);exigir(gates.pop("qa_redacao_transcricao_independente") is True,"c161_26_qa_transcricao")
    false_dict(gates)
    z=qa["results"]
    exigir(z["total"]==15 and z["go_exact_original"]==13 and z["hold_original"]==2 and
           z["go_after_exact_cas_proposed"]==2 and z["controls"]==210 and
           z["failed_hash_or_metadata"]==0 and z["visual_corrections"]==2 and
           z["applied"]==z["released"]==z["priorReservesReopened"]==0 and
           z["normalizedNative"]["body"]==15 and z["normalizedNative"]["options"]==75 and
           z["normalizedNative"]["exact"]==90 and
           z["prior_sidecar"]=={"sha256":ACESSIBILIDADE_72_SHA,"representacoes":72,"new_ids_absent":15},
           "c161_26_qa_result")
    a=parse(authors_bytes[0])
    exigir(a["schema"]=="prepara.provao.sidecar_transcricao_acessivel_privada/1" and
           a["unificado_base_sha256"]==BASE_SHA and a["sidecar_anterior_sha256"]==ACESSIBILIDADE_72_SHA and
           a["n"]==len(a["rows"])==15,"c161_26_autor")
    source={x["id"]:x for x in a["rows"]};expect={C161_26_CADERNO+"-q%02d"%i for i in C161_26_POSICOES}
    exigir(set(source)==expect and len(source)==len(a["rows"]),"c161_26_cobertura_autor")
    accepted=[];seen=set();cas=set()
    for r in qa["rows"]:
        id=r["id"];exigir(id in source and id not in seen,"c161_26_id_qa");seen.add(id)
        exigir(type(r["checks"]) is dict and len(r["checks"])==14 and all(v is True for v in r["checks"].values()),
               "c161_26_qa_falhou")
        x=source[id]
        o,t,mode,scope,payload,pre,ev=pv(c,a,x,r,c161_26=True)
        if "correcao_qa_cas" in pre:cas.add(x["posicao"])
        accepted.append((o,t,mode,scope,payload,pre,ev,AUTOR6,LOTE6))
    exigir(seen==expect and len(accepted)==15 and cas==set(C161_26_CAS),"c161_26_cobertura_qa")
    return LOTE6,[AUTOR6],accepted

def verify_lote7(c,qa,authors_bytes):
    cov=qa["coverage"]
    exigir(cov["nominais"]==cov["go"]==cov["folha_meta_sha_exato"]==cov["crops_sha_igual"]==
           cov["preimage_sql_null_dupla"]==cov["prova_meta_sha_exato"]==15 and
           cov["postimage_hashes"]==30 and cov["opcoes_visuais"]==75 and
           cov["hold"]==cov["correcoes"]==cov["aplicadas"]==0 and cov["retidas_nesta_triagem_intocadas"]==18,
           "qa7_cobertura")
    return verify_enem_literal(c,qa,authors_bytes,lote_sha=LOTE7,autor_sha=AUTOR7,
        schema="prepara.enem-v23.mt-acessibilidade-textual-qa-lote5.v1",numero=15,prefix="qa7")

def verificar_disjuncao_lote7(batches):
    # Os 115 IDs anteriores (43 GO, 72 retidos) e os 33 novos (15 GO,
    # 18 retidos) não se intersectam. Só se consultam identidades das retidas.
    qrows=[parse(qb) for qb,_ in batches if sha(qb)==LOTE7]
    if not qrows:return
    exigir(len(qrows)==1,"qa7_duplicado")
    qa=qrows[0];d=qa["disjuncao"];autores={}
    pins={v[0] for v in ENEM_ANTERIORES_LOTE5}|{AUTOR7}
    for _,bs in batches:
        for by in bs:
            h=sha(by)
            if h in pins:
                exigir(h not in autores,"qa7_autor_duplicado");autores[h]=parse(by)
    exigir(set(autores)==pins,"qa7_autores_anteriores")
    def triagem(a,nc,nr):
        exigir(a.get("schema")=="prepara-enem-v23-acessibilidade-textual-candidatas-mt/1","qa7_schema_autor")
        cs=[x["id"] for x in a["ocorrencias"]];rs=[x["id"] for x in a["retidas_na_triagem_nova"]]
        exigir(len(cs)==nc and len(rs)==nr and len(set(cs))==nc and len(set(rs))==nr and not set(cs)&set(rs),
               "qa7_triagem_particao")
        exigir(all(type(i) is str and i.startswith("enem-") for i in cs+rs),"qa7_id_triagem")
        return set(cs),set(rs)
    oldgo=set();oldret=set()
    for h,nc,nr in ENEM_ANTERIORES_LOTE5:
        g,r=triagem(autores[h],nc,nr);exigir(not (g|r)&(oldgo|oldret),"qa7_anteriores_sobrepostos")
        oldgo|=g;oldret|=r
    newgo,newret=triagem(autores[AUTOR7],15,18)
    exigir((len(oldgo),len(oldret),len(oldgo|oldret),len(newgo|newret))==(43,72,115,33) and
           not (newgo|newret)&(oldgo|oldret),"qa7_disjuncao")
    exigir({(v["sha256"],v["go"],v["retidas"]) for v in d["anterior"]}==set(ENEM_ANTERIORES_LOTE5) and
           (d["ids_anteriores_unicos"],d["go_anteriores"],d["retidas_anteriores"],d["ids_novos_unicos"],
            d["candidatas_novas"],d["retidas_novas"],d["intersecao"])==(115,43,72,33,15,18,0) and
           {v["id"] for v in qa["rows"]}==newgo,"qa7_ledger_disjuncao")
    a=autores[AUTOR7];controls=a["controles"]
    exigir(a["lote"]==5 and
           tuple(a["base"]["lote%d_sha256"%i] for i in range(1,5))==tuple(v[0] for v in ENEM_ANTERIORES_LOTE5) and
           (controls["triadas"],controls["candidatas_literais"],controls["retidas_nesta_triagem"],
            controls["anterior_exclusao_43_go_72_retidas"],controls["intersecao_com_anteriores"],
            controls["reservas"],controls["contextos_adicionais"])==(33,15,18,115,0,0,0),"qa7_autor_disjuncao")
def verify_lote8(c,qa,authors_bytes):
    exigir(qa.get("schema")=="prepara.qa.independente.normalizacao_privada/1" and
           qa["input"]["sha256"]==AUTOR8 and len(authors_bytes)==1 and sha(authors_bytes[0])==AUTOR8 and
           len(authors_bytes[0])==qa["input"]["bytes"]==44444 and len(qa["rows"])==12,"c251_25_qa_pin")
    gates=dict(qa["gates"]);exigir(gates.pop("qa_redacao_transcricao_independente") is True,"c251_25_qa_transcricao")
    false_dict(gates);z=qa["results"];native=z["normalizedNative"];vis=z["visualInspections"]
    exigir(z["total"]==z["go_exact_original"]==12 and
           z["hold_original"]==z["go_after_exact_cas_proposed"]==z["failed_hash_or_metadata"]==
           z["visual_corrections"]==z["applied"]==z["released"]==z["priorReservesReopened"]==0 and z["controls"]==168 and
           (native["body"],native["optionsNative"],native["exactNative"],native["visualOnlyOptions"],
            native["visualOnlyFormulas"],native["visualOnlyExact"],native["normalizacoesDeclaradas"])==(12,55,67,5,2,7,6) and
           vis=={"integralRecorte":11,"parcialSuficienteEscopoFormula":1,"partialId":C251_25_CADERNO+"-q09"} and
           z["prior_sidecar"]=={"sha256":ACESSIBILIDADE_102_SHA,"representacoes":102,"new_ids_absent":12} and
           z["indice_presence_only"]["checked"] is False,"c251_25_qa_result")
    a=parse(authors_bytes[0]);exigir(a["schema"]=="prepara.provao.sidecar_transcricao_acessivel_privada/1" and
           a["unificado_base_sha256"]==BASE_SHA and a["sidecar_anterior_sha256"]==ACESSIBILIDADE_102_SHA and
           a["n"]==len(a["rows"])==12,"c251_25_autor")
    meta=a["origem_didatica"]
    exigir(meta["autor_sha256"]=="8f2e5da21f345489b9ea28e7c7c4a50a4c573ac3a8f1da24c97f7b18266aa9e4" and
           meta["qa_sha256"]=="68bf144cabbac3532a6c1f8008bef0f7eb3a2cde2a55081604c354b835f36cde" and
           meta["posicoes_autorizadas"]==[1,2,3,4,6,7,8,9,11,12,16,17,18] and
           meta["qa_transcricao_distinta"] is True and meta["nenhum_valor_erro_comum_lido"] is True and
           meta["qa_erro_comum_nao_atesta_transcricao"] is True,"c251_25_origem_separada")
    source={x["id"]:x for x in a["rows"]};expect={C251_25_CADERNO+"-q%02d"%i for i in C251_25_POSICOES}
    exigir(set(source)==expect and len(source)==len(a["rows"]),"c251_25_cobertura_autor")
    seen=set();accepted=[]
    for r in qa["rows"]:
        id=r["id"];exigir(id in source and id not in seen,"c251_25_id_qa");seen.add(id)
        exigir(type(r["checks"]) is dict and len(r["checks"])==14 and all(v is True for v in r["checks"].values()) and
               r["parecer"]=="GO_SIDECAR_PRIVADO" and "correction" not in r,"c251_25_qa_falhou")
        o,t,mode,scope,payload,pre,ev=pv(c,a,source[id],r,c251_25=True)
        accepted.append((o,t,mode,scope,payload,pre,ev,AUTOR8,LOTE8))
    exigir(seen==expect and len(accepted)==12,"c251_25_cobertura_qa")
    return LOTE8,[AUTOR8],accepted

def verify_lote9(c,qa,authors_bytes):
    cov=qa["coverage"]
    exigir(cov["nominais"]==cov["go"]==cov["folha_meta_sha_exato"]==cov["crops_sha_igual"]==
           cov["preimage_sql_null_dupla"]==cov["prova_meta_sha_exato"]==15 and
           cov["postimage_hashes"]==30 and cov["opcoes_visuais"]==75 and
           cov["hold"]==cov["correcoes"]==cov["aplicadas"]==0 and cov["retidas_nesta_triagem_intocadas"]==30,
           "qa9_cobertura")
    return verify_enem_literal(c,qa,authors_bytes,lote_sha=LOTE9,autor_sha=AUTOR9,
        schema="prepara.enem-v23.mt-acessibilidade-textual-qa-lote6.v1",numero=15,prefix="qa9")

def verify_lote10(c,qa,authors_bytes):
    cov=qa["coverage"]
    exigir(cov["nominais"]==cov["go"]==cov["folha_meta_sha_exato"]==cov["crops_sha_igual"]==
           cov["preimage_sql_null_dupla"]==cov["prova_meta_sha_exato"]==2 and
           cov["postimage_hashes"]==4 and cov["opcoes_visuais"]==10 and
           cov["hold"]==cov["correcoes"]==cov["aplicadas"]==0 and cov["retidas_nesta_triagem_intocadas"]==94,
           "qa10_cobertura")
    exigir({r["id"] for r in qa["rows"]}=={"enem-2019-regular-nacional-d2-c7-azul-q142-comum",
           "enem-2019-regular-nacional-d2-c7-azul-q173-comum"},"qa10_ids")
    return verify_enem_literal(c,qa,authors_bytes,lote_sha=LOTE10,autor_sha=AUTOR10,
        schema="prepara.enem-v23.mt-acessibilidade-textual-qa-lote7.v1",numero=2,prefix="qa10")

def verificar_disjuncao_enem_final(batches,*,lote,autor,anteriores,novo_c,novo_r,numero,prefix):
    # Apenas identidade e classificação metadata das triagens; não se lê
    # conteúdo das retidas. 71 do último lote foram só triadas por metadata.
    qrows=[parse(qb) for qb,_ in batches if sha(qb)==lote]
    if not qrows:return
    exigir(len(qrows)==1,prefix+"_duplicado");qa=qrows[0];d=qa["disjuncao"];autores={}
    pins={v[0] for v in anteriores}|{autor}
    for _,bs in batches:
        for by in bs:
            h=sha(by)
            if h in pins:
                exigir(h not in autores,prefix+"_autor_duplicado");autores[h]=parse(by)
    exigir(set(autores)==pins,prefix+"_autores_anteriores")
    def triagem(a,nc,nr):
        exigir(a.get("schema")=="prepara-enem-v23-acessibilidade-textual-candidatas-mt/1",prefix+"_schema_autor")
        cs=[v["id"] for v in a["ocorrencias"]];rs=[v["id"] for v in a["retidas_na_triagem_nova"]]
        exigir(len(cs)==nc and len(rs)==nr and len(set(cs))==nc and len(set(rs))==nr and not set(cs)&set(rs),
               prefix+"_triagem_particao")
        exigir(all(type(i) is str and i.startswith("enem-") for i in cs+rs),prefix+"_id_triagem")
        return set(cs),set(rs)
    oldgo=set();oldret=set()
    for h,nc,nr in anteriores:
        g,r=triagem(autores[h],nc,nr);exigir(not (g|r)&(oldgo|oldret),prefix+"_anteriores_sobrepostos")
        oldgo|=g;oldret|=r
    newgo,newret=triagem(autores[autor],novo_c,novo_r)
    gc=sum(v[1] for v in anteriores);gr=sum(v[2] for v in anteriores)
    exigir((len(oldgo),len(oldret),len(oldgo|oldret),len(newgo|newret))==(gc,gr,gc+gr,novo_c+novo_r) and
           not (newgo|newret)&(oldgo|oldret),prefix+"_disjuncao")
    exigir({(v["sha256"],v["go"],v["retidas"]) for v in d["anterior"]}==set(anteriores) and
           (d["ids_anteriores_unicos"],d["go_anteriores"],d["retidas_anteriores"],d["ids_novos_unicos"],
            d["candidatas_novas"],d["retidas_novas"],d["intersecao"])==(gc+gr,gc,gr,novo_c+novo_r,novo_c,novo_r,0) and
           {v["id"] for v in qa["rows"]}==newgo,prefix+"_ledger_disjuncao")
    a=autores[autor];ctrl=a["controles"];key="anterior_exclusao_%d_candidatas_%d_retidas"%(gc,gr)
    exigir(a["lote"]==numero and tuple(a["base"]["lote%d_sha256"%i] for i in range(1,numero))==
           tuple(v[0] for v in anteriores) and
           (ctrl["triadas"],ctrl["candidatas_literais"],ctrl["retidas_nesta_triagem"],ctrl[key],
            ctrl["intersecao_com_anteriores"],ctrl["reservas"],ctrl["contextos_adicionais"])==
           (novo_c+novo_r,novo_c,novo_r,gc+gr,0,0,0),prefix+"_autor_disjuncao")
    if numero==7:
        # Distinção entre recorte visto e exclusão decidida só por metadata.
        ret=a["retidas_na_triagem_nova"];counts=collections.Counter(v["triagem"] for v in ret)
        exigir(counts=={"somente_metadados_sem_abrir_recorte":71,"recorte_privado_visual_sem_transcricao":23} and
               all(v["transcrita"] is False and v["estado"]=="retida_triagem_nova_sem_transcricao" for v in ret) and
               (ctrl["triadas_visual"],ctrl["triadas_somente_metadados"],ctrl["retidas_visual"],
                ctrl["retidas_somente_metadados"],ctrl["restantes_metadata_nao_triadas"])==(25,71,23,71,0) and
               (d["retidas_visual_declarado_autor"],d["retidas_somente_metadados_declarado_autor"])==(23,71) and
               len(oldgo|newgo)==75 and len(oldret|newret)==214 and len(oldgo|newgo|oldret|newret)==289,
               prefix+"_triagem_visual_meta")
def verify_pv158(c,qa,authors_bytes,book):
    first=book==C012_23_CADERNO
    exigir(first or book==C151_25_CADERNO,"pv158_caderno")
    lote,autor,num,ab,ids=(LOTE11,AUTOR11,14,44334,C012_23_POSICOES) if first else (LOTE12,AUTOR12,13,45131,C151_25_POSICOES)
    exigir(qa.get("schema")=="prepara.qa.independente.normalizacao_privada/1" and qa["input"]["sha256"]==autor and
           len(authors_bytes)==1 and sha(authors_bytes[0])==autor and len(authors_bytes[0])==qa["input"]["bytes"]==ab and
           len(qa["rows"])==num,"pv158_qa_pin")
    gates=dict(qa["gates"]);exigir(gates.pop("qa_redacao_transcricao_independente") is True,"pv158_qa_transcricao")
    false_dict(gates);z=qa["results"];nat=z["normalizedNative"]
    expected_native={"body":14,"optionsNative":65,"exactNative":79,"visualOnlyOptions":5,"visualOnlyFormulas":1,
        "visualOnlyExact":6,"normalizacoesDeclaradas":13} if first else {"body":13,"optionsNative":65,
        "exactNative":78,"visualOnlyOptions":0,"visualOnlyFormulas":0,"visualOnlyExact":1,
        "normalizacoesDeclaradas":11,"visualOnlyTables":1}
    exigir(z["total"]==z["go_exact_original"]==num and z["controls"]==num*14 and
           z["hold_original"]==z["go_after_exact_cas_proposed"]==z["failed_hash_or_metadata"]==z["visual_corrections"]==
           z["applied"]==z["released"]==z["priorReservesReopened"]==0 and nat==expected_native and
           z["visualInspections"]=={"integralRecorte":num,"parcialSuficienteEscopoFormula":0,"partialId":None} and
           z["prior_sidecar"]=={"sha256":ACESSIBILIDADE_131_SHA,"representacoes":131,"new_ids_absent":num} and
           z["indice_presence_only"]["checked"] is False and z["literal_options"]==num*5,
           "pv158_qa_result")
    if first:
        exigir(z["table2x2"]==z["unordered_list"]==1 and z["diagram"]==2 and
               z["modes"]=={"texto_nativo_cotejado_visual":9,"notacao_visual_conferida":5},"pv158_qa_shape")
    else:
        exigir(z["native_table2x4"]==z["visual_table2x7"]==1 and z["diagram"]==8 and
               z["disjointC01214"] is True and z["modes"]=={"texto_nativo_cotejado_visual":9,"notacao_visual_conferida":4},
               "pv158_qa_shape")
    a=parse(authors_bytes[0]);exigir(a["schema"]=="prepara.provao.sidecar_transcricao_acessivel_privada/1" and
           a["unificado_base_sha256"]==BASE_SHA and a["sidecar_anterior_sha256"]==ACESSIBILIDADE_131_SHA and a["n"]==len(a["rows"])==num,
           "pv158_autor")
    auth_did,qa_did,authorized=("3e8629715f12c6e6434633731a7a365a126ae5a8fbbe705570367660aecf6615",
        "f39e790df24b9f56a29df37420ebd12900bd0d5f7173a42378bd6cf52816c981",[1,2,3,4,5,8,9,10,13,14,15,16,17,18,19]) if first else (
        "c961be720518ef7e952dca336c1b639c9e4920f8ef0fbab1129018ff54efac73",
        "55c426ba909a67610ce2104aaac6cebd95f6c7c91cde6010f886023db5a543ae",[1,2,3,4,5,6,7,8,10,13,14,15,16,17,18])
    meta=a["origem_didatica"]
    exigir(meta["autor_sha256"]==auth_did and meta["qa_sha256"]==qa_did and meta["posicoes_autorizadas"]==authorized and
           meta["qa_transcricao_distinta"] is True and meta["nenhum_valor_erro_comum_lido"] is True and
           meta["qa_erro_comum_nao_atesta_transcricao"] is True and
           qa["origem_didatica"]=={"qa_sha256":qa_did,"matching_assets_text_pack":num,"posicoes":authorized,"not_transcription_qa":True},
           "pv158_origem_separada")
    source={x["id"]:x for x in a["rows"]};expect={book+"-q%02d"%i for i in ids}
    exigir(set(source)==expect and len(source)==len(a["rows"]),"pv158_cobertura_autor")
    checks={"identidade_composta","origem_unificado_sha","preimage_nativo","pacote_sha","preimage_alternativas_alt_null",
            "bbox_pagina_bytes","asset_sha_duplo","fonte_folha_metadados","ausencia_restricao_contexto","ausencia_sidecar_anterior",
            "nativo_cotejado","raster_enunciado_opcoes","figura_estrutura_postimage","gates_zero"}
    seen=set();accepted=[]
    for r in qa["rows"]:
        id=r["id"];exigir(id in source and id not in seen,"pv158_id_qa");seen.add(id)
        exigir(type(r["checks"]) is dict and set(r["checks"])==checks and all(v is True for v in r["checks"].values()) and
               r["parecer"]=="GO_SIDECAR_PRIVADO" and "correction" not in r and r["applied"] is False,"pv158_qa_falhou")
        o,t,mode,scope,payload,pre,ev=pv(c,a,source[id],r,pv158_book=book)
        accepted.append((o,t,mode,scope,payload,pre,ev,autor,lote))
    exigir(seen==expect and len(accepted)==num,"pv158_cobertura_qa")
    return lote,[autor],accepted
def verify_batch(c,qa_bytes,authors_bytes):
    qsha=sha(qa_bytes);qa=parse(qa_bytes)
    if qsha==LOTE3:return verify_lote3(c,qa,authors_bytes)
    if qsha==LOTE4:return verify_lote4(c,qa,authors_bytes)
    if qsha==LOTE5:return verify_lote5(c,qa,authors_bytes)
    if qsha==LOTE6:return verify_lote6(c,qa,authors_bytes)
    if qsha==LOTE7:return verify_lote7(c,qa,authors_bytes)
    if qsha==LOTE8:return verify_lote8(c,qa,authors_bytes)
    if qsha==LOTE9:return verify_lote9(c,qa,authors_bytes)
    if qsha==LOTE10:return verify_lote10(c,qa,authors_bytes)
    if qsha==LOTE11:return verify_pv158(c,qa,authors_bytes,C012_23_CADERNO)
    if qsha==LOTE12:return verify_pv158(c,qa,authors_bytes,C151_25_CADERNO)
    exigir(qa.get("schema")=="prepara.qa.independente.normalizacao_privada/1","schema_qa")
    false_dict(qa["gates"])
    expect_hash={x["sha"]:x["bytes"] for x in qa["inputs"]};exigir(len(expect_hash)==len(qa["inputs"]),"pino_duplicado")
    given={sha(b):b for b in authors_bytes};exigir(len(given)==len(authors_bytes) and set(given)==set(expect_hash),"autores_qa")
    exigir(all(len(b)==expect_hash[h] for h,b in given.items()),"pino_bytes")
    if qsha in PIN_SHA:
        num, hashes=PIN_SHA[qsha];exigir(set(given)==hashes and len(qa["rows"])==num,"lote_pin")
    else:raise Refusa("lote_novo_requer_qa_e_pin_explicito")
    source={}
    for h,b in given.items():
        a=parse(b);kind=SCHEMAS.get(a.get("schema"));exigir(kind is not None,"schema_autor")
        seq=a["rows"] if kind=="provao" else a["ocorrencias"] if kind=="enem" else a["items"]
        for x in seq:
            id=x["id"];exigir(id not in source,"id_autor_duplicado");source[id]=(kind,h,a,x)
    seen=set();accepted=[]
    for r in qa["rows"]:
        id=r["id"];exigir(id in source and id not in seen,"id_qa_divergente");seen.add(id)
        if r["parecer"]!="GO_SIDECAR_PRIVADO":continue
        exigir(type(r["checks"]) is dict and len(r["checks"])>=8 and all(v is True for v in r["checks"].values()),"qa_falhou")
        kind,h,a,x=source[id];exigir({"provao":"Provão","enem":"ENEM","fuvest":"Fuvest"}[kind]==r["exam"],"exame_qa")
        o,t,mode,scope,payload,pre,ev={"provao":pv,"enem":enem,"fuvest":fu}[kind](c,a,x,r)
        accepted.append((o,t,mode,scope,payload,pre,ev,h,qsha))
    exigir(seen==set(source) and len(accepted)>0,"cobertura_qa")
    return qsha,sorted(given),accepted
def insert_batch(d,qsha,hashes,rows):
    with d:
        d.execute("INSERT INTO lote VALUES(?,?,?,'go_escopo_privado_candidato')",(qsha,len(rows),serial(hashes)))
        for o,t,mode,scope,payload,pre,ev,author_sha,qa_sha in rows:
            jd=serial(payload);pd=serial(pre);h=shat(jd)
            d.execute("""INSERT INTO representacao (id_ocorrencia,tipo,versao,slot,origem_id,chave_documental,tipo_conteudo_origem,
                pagina_pdf,modo,escopo_figura,payload_json,payload_sha256,payload_utf8_bytes,preimage_json,preimage_sha256,autor_sha256,qa_sha256,status)
                VALUES(?,?,1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'qa_escopo_privado_go_candidato')""",
                (o["id"],t,o["slot"],o["origem_id"],o["chave_documental"],o["tipo_conteudo"],o["pagina_pdf"],mode,scope,jd,h,len(jd.encode()),pd,shat(pd),author_sha,qa_sha))
            d.execute("""INSERT INTO evidencia_recorte VALUES(?,?,1,?,?,?,?,?,?,?,?,?,?)""",(o["id"],t,o["slot"],ev["asset_id"],ev["papel"],ev["pagina_pdf"],serial(ev["rect"]),ev["prova_sha256"],ev["folha_sha256"],ev["asset_sha256"],ev["asset_bytes"],ev["texto_nativo_sha256"]))
            d.execute("INSERT INTO parecer_transcricao VALUES(?,?,1,?,?,?,'GO_SIDECAR_PRIVADO')",(o["id"],t,qa_sha,h,mode+"|"+scope))
def verify_sidecar(d):
    exigir(d.execute("PRAGMA integrity_check").fetchone()[0]=="ok" and not d.execute("PRAGMA foreign_key_check").fetchall(),"integridade_destino")
    n=d.execute("SELECT count(*) FROM representacao").fetchone()[0]
    exigir(d.execute("SELECT count(*) FROM evidencia_recorte").fetchone()[0]==n and d.execute("SELECT count(*) FROM parecer_transcricao").fetchone()[0]==n,"contagem_destino")
    # A soma global não prova cobertura por representação. Cada item deste
    # contrato (um recorte exact e um parecer) precisa de sua própria relação.
    exigir(not d.execute("""SELECT 1 FROM representacao r
        LEFT JOIN evidencia_recorte e ON e.id_ocorrencia=r.id_ocorrencia AND e.tipo=r.tipo AND e.versao=r.versao
        GROUP BY r.id_ocorrencia,r.tipo,r.versao HAVING count(e.asset_id)!=1 LIMIT 1""").fetchall(),"cardinalidade_evidencia")
    exigir(not d.execute("""SELECT 1 FROM representacao r
        LEFT JOIN parecer_transcricao p ON p.id_ocorrencia=r.id_ocorrencia AND p.tipo=r.tipo AND p.versao=r.versao
        GROUP BY r.id_ocorrencia,r.tipo,r.versao HAVING count(p.parecer_sha256)!=1 LIMIT 1""").fetchall(),"cardinalidade_parecer")
    exigir(not d.execute("""SELECT 1 FROM evidencia_recorte e JOIN representacao r
        ON e.id_ocorrencia=r.id_ocorrencia AND e.tipo=r.tipo AND e.versao=r.versao
        WHERE e.slot!=r.slot LIMIT 1""").fetchall(),"slot_evidencia")
    exigir(not d.execute("""SELECT 1 FROM lote l LEFT JOIN representacao r ON r.qa_sha256=l.qa_sha256
        GROUP BY l.qa_sha256,l.total HAVING count(r.id_ocorrencia)!=l.total LIMIT 1""").fetchall(),"total_lote")
    rows=d.execute("SELECT payload_json,payload_sha256,payload_utf8_bytes,preimage_json,preimage_sha256,direitos,qa_humana,acessibilidade_integral,folha_definitiva,publicavel,treino_ativo,pontuavel,publicado FROM representacao").fetchall()
    for payload,h,l,pre,ph,*gates in rows:
        exigir(shat(payload)==h and len(payload.encode())==l and shat(pre)==ph and all(flagzero(v) for v in gates),"digest_destino")
    # Nenhuma tabela materializada contém BLOB: conferir storage classes reais.
    names=("sidecar_meta","lote","representacao","evidencia_recorte","parecer_transcricao")
    blob_count=0
    for t in names:
        cols=[v[1] for v in d.execute("PRAGMA table_xinfo("+t+")")]
        blob_count+=d.execute("SELECT count(*) FROM "+t+" WHERE "+" OR ".join("typeof("+k+")='blob'" for k in cols)).fetchone()[0]
    exigir(blob_count==0,"blob_indevido")
    exigir(d.execute("SELECT count(*) FROM parecer_transcricao p JOIN representacao r USING(id_ocorrencia,tipo,versao) WHERE p.payload_sha256!=r.payload_sha256 OR p.parecer_sha256!=r.qa_sha256").fetchone()[0]==0,"parecer_digest")
    return {"representacoes":n,"por_tipo":dict(d.execute("SELECT tipo,count(*) FROM representacao GROUP BY tipo").fetchall()),
            "por_slot":dict(d.execute("SELECT slot,count(*) FROM representacao GROUP BY slot").fetchall()),
            "lotes":d.execute("SELECT count(*) FROM lote").fetchone()[0],"fk":0,"integridade":"ok","gates_ativos":0,"blobs":blob_count}
def verificar_anterior(novo,anterior,anterior_sha256):
    # Rebuild a partir de todos os pinos, nunca editar o anterior. A versão nova
    # só é válida se TODOS registros antigos (payload/evidências/QA) sobrevivem exatos.
    exigir(hexsha(anterior_sha256),"sha_anterior")
    old=anterior.execute("SELECT schema_version,base_sha256,finalidade,geracao FROM sidecar_meta WHERE id=1").fetchone()
    exigir(old is not None and tuple(old[:3])==(1,BASE_SHA,"revisao_acessibilidade_privada") and intmin(old[3],1),"anterior_base")
    before=verify_sidecar(anterior);after=verify_sidecar(novo)
    new_lots={r[0] for r in novo.execute("SELECT qa_sha256 FROM lote")}
    if new_lots&{LOTE11,LOTE12}:
        exigir(anterior_sha256==ACESSIBILIDADE_131_SHA and old[3]==5 and before["representacoes"]==131 and
               {r[0] for r in anterior.execute("SELECT qa_sha256 FROM lote")}==LOTES_131 and new_lots==LOTES_158 and
               after["representacoes"]==158 and after["lotes"]==12,"geracao158_predecessor")
    elif new_lots&{LOTE8,LOTE9,LOTE10}:
        exigir(anterior_sha256==ACESSIBILIDADE_102_SHA and old[3]==4 and before["representacoes"]==102 and
               {r[0] for r in anterior.execute("SELECT qa_sha256 FROM lote")}==LOTES_102 and new_lots==LOTES_131 and
               after["representacoes"]==131 and after["lotes"]==10,"geracao131_predecessor")
    elif new_lots&{LOTE6,LOTE7}:
        exigir(anterior_sha256==ACESSIBILIDADE_72_SHA and old[3]==3 and before["representacoes"]==72 and
               {r[0] for r in anterior.execute("SELECT qa_sha256 FROM lote")}==LOTES_102-{LOTE6,LOTE7} and
               new_lots==LOTES_102 and after["representacoes"]==102 and after["lotes"]==7,
               "geracao102_predecessor")
    exigir(after["representacoes"]>before["representacoes"],"anterior_sem_incremento")
    for table,keycols in (("lote",("qa_sha256",)),("representacao",("id_ocorrencia","tipo","versao")),
                         ("evidencia_recorte",("id_ocorrencia","tipo","versao","slot","asset_id")),
                         ("parecer_transcricao",("id_ocorrencia","tipo","versao","parecer_sha256"))):
        cols=[r[1] for r in anterior.execute("PRAGMA table_xinfo("+table+")")]
        exigir(cols==[r[1] for r in novo.execute("PRAGMA table_xinfo("+table+")")],"anterior_schema")
        positions=[cols.index(k) for k in keycols]
        for row in anterior.execute("SELECT * FROM "+table):
            other=novo.execute("SELECT * FROM "+table+" WHERE "+" AND ".join(k+"=?" for k in keycols),tuple(row[i] for i in positions)).fetchall()
            exigir(len(other)==1 and tuple(other[0])==tuple(row),"anterior_linha_mudou")
    with novo:novo.execute("UPDATE sidecar_meta SET geracao=?,anterior_sha256=? WHERE id=1",(old[3]+1,anterior_sha256))
    return verify_sidecar(novo)
def build_ram(base,batches):
    lots=[sha(qb) for qb,_ in batches]
    if set(lots)&{LOTE11,LOTE12}:
        exigir(len(lots)==12 and set(lots)==LOTES_158,"geracao158_requer_12_lotes")
    elif set(lots)&{LOTE8,LOTE9,LOTE10}:
        exigir(len(lots)==10 and set(lots)==LOTES_131,"geracao131_requer_10_lotes")
    elif set(lots)&{LOTE6,LOTE7}:
        exigir(len(lots)==7 and set(lots)==LOTES_102,"geracao102_requer_7_lotes")
    verificar_disjuncao_lote5(batches)
    verificar_disjuncao_lote7(batches)
    verificar_disjuncao_enem_final(batches,lote=LOTE9,autor=AUTOR9,anteriores=ENEM_ANTERIORES_LOTE6,
                                  novo_c=15,novo_r=30,numero=6,prefix="qa9")
    verificar_disjuncao_enem_final(batches,lote=LOTE10,autor=AUTOR10,anteriores=ENEM_ANTERIORES_LOTE7,
                                  novo_c=2,novo_r=94,numero=7,prefix="qa10")
    c=abrir_base(base);d=init()
    try:
        ids=set()
        for qb,authors in batches:
            qsha,hashes,rows=verify_batch(c,qb,authors)
            current={o["id"] for o,*_ in rows}
            exigir(len(current)==len(rows) and not current&ids,"duplicata_cross_lote")
            ids|=current;insert_batch(d,qsha,hashes,rows)
        sealed_db(base,BASE_SHA,BASE_BYTES)
        report=verify_sidecar(d)
        return d,report
    finally:c.close()
def private_dir(st):
    return stat.S_ISDIR(st.st_mode) and st.st_uid==os.getuid() and (st.st_mode&0o777)==0o700
def dir_ident(st):
    # Directory timestamps change when the file is created; compare identity
    # and permissions, not those timestamps.
    return (st.st_dev,st.st_ino,st.st_mode,st.st_uid)
def write_private(d,out):
    parent_before=validar_destino(out)
    # The complete, verified SQLite image is serialized in RAM. Verify the
    # serialization independently in RAM before any output file is created.
    image=d.serialize()
    check=sqlite3.connect(":memory:")
    try:
        check.deserialize(image);check.execute("PRAGMA foreign_keys=ON");check.execute("PRAGMA trusted_schema=OFF")
        report=verify_sidecar(check)
        exigir(report==verify_sidecar(d),"serializacao_divergente")
    finally:check.close()
    expected=sha(image)
    parent_fd=os.open(out.parent,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    opened=None;completed=False
    try:
        parent_local=os.fstat(parent_fd)
        exigir(private_dir(parent_local) and dir_ident(parent_local)==dir_ident(parent_before) and
               dir_ident(out.parent.stat())==dir_ident(parent_local) and fora_git(out.parent),"destino_mudou")
        # Keep the exclusive FD open for write, sync and readback; SQLite never
        # reopens the user-selected path. Parent dirfd makes cleanup targeted.
        fd=os.open(out.name,os.O_CREAT|os.O_EXCL|os.O_RDWR|os.O_NOFOLLOW,0o600,dir_fd=parent_fd)
        try:
            opened=os.fstat(fd)
            stream=os.fdopen(fd,"r+b")
        except BaseException:
            os.close(fd);raise
        with stream as f:
            exigir(private_regular(opened) and (opened.st_mode&0o777)==0o600,"modo_arquivo")
            exigir(f.write(image)==len(image),"escrita_incompleta")
            f.flush();os.fsync(f.fileno())
            after=os.fstat(f.fileno())
            exigir(private_regular(after) and (after.st_mode&0o777)==0o600 and
                   (after.st_dev,after.st_ino)==(opened.st_dev,opened.st_ino) and after.st_size==len(image),"destino_mudou")
            f.seek(0);actual=hashlib.file_digest(f,"sha256").hexdigest()
            final=os.fstat(f.fileno())
            named=os.stat(out.name,dir_fd=parent_fd,follow_symlinks=False)
            exigir(actual==expected and stat_ident(after)==stat_ident(final)==stat_ident(named) and
                   dir_ident(os.fstat(parent_fd))==dir_ident(parent_local)==dir_ident(out.parent.stat()) and
                   fora_git(out.parent),"readback_destino")
        os.fsync(parent_fd)
        completed=True
        return {**report,"sha256":actual,"bytes":len(image)}
    finally:
        if not completed and opened is not None:
            try:
                found=os.stat(out.name,dir_fd=parent_fd,follow_symlinks=False)
                if (found.st_dev,found.st_ino)==(opened.st_dev,opened.st_ino):
                    os.unlink(out.name,dir_fd=parent_fd)
            except FileNotFoundError:pass
        os.close(parent_fd)
class SafeArgumentParser(argparse.ArgumentParser):
    def error(self,message):
        raise Refusa("argumentos_invalidos")
def validar_geracao_cli(batches,previous_sha256):
    lotes=[sha(qb) for qb,_ in batches]
    if set(lotes)&{LOTE11,LOTE12}:
        exigir(len(lotes)==12 and set(lotes)==LOTES_158 and previous_sha256==ACESSIBILIDADE_131_SHA,
               "geracao158_requer_anterior131")
    elif set(lotes)&{LOTE8,LOTE9,LOTE10}:
        exigir(len(lotes)==10 and set(lotes)==LOTES_131 and previous_sha256==ACESSIBILIDADE_102_SHA,
               "geracao131_requer_anterior102")
    elif set(lotes)&{LOTE6,LOTE7}:
        exigir(len(lotes)==7 and set(lotes)==LOTES_102 and previous_sha256==ACESSIBILIDADE_72_SHA,
               "geracao102_requer_anterior72")
    elif LOTE5 in lotes:
        exigir(len(lotes)==5 and set(lotes)=={LOTE1,LOTE2,LOTE3,LOTE4,LOTE5} and previous_sha256==ACESSIBILIDADE_57_SHA,
               "enem_lote4_requer_anterior57")
    elif LOTE4 in lotes:
        exigir(len(lotes)==4 and set(lotes)=={LOTE1,LOTE2,LOTE3,LOTE4} and previous_sha256==ACESSIBILIDADE_47_SHA,
               "c161_requer_anterior47")
def main():
    ap=SafeArgumentParser()
    ap.add_argument("--base",type=pathlib.Path,required=True)
    ap.add_argument("--batch",action="append",nargs="+",required=True,metavar=("QA_JSON","AUTOR_JSON"))
    ap.add_argument("--output",type=pathlib.Path)
    ap.add_argument("--previous",type=pathlib.Path)
    ap.add_argument("--previous-sha256")
    ns=preflight_cli(ap.parse_args())
    batches=[(read_pin(a[0]),[read_pin(p) for p in a[1:]]) for a in ns.batch]
    validar_geracao_cli(batches,ns.previous_sha256)
    d,report=build_ram(ns.base,batches)
    if ns.previous is not None:
        sealed_db(ns.previous,ns.previous_sha256)
        a=sqlite3.connect(ns.previous.resolve().as_uri()+"?mode=ro&immutable=1",uri=True)
        a.execute("PRAGMA query_only=ON");report=verificar_anterior(d,a,ns.previous_sha256);a.close()
        sealed_db(ns.previous,ns.previous_sha256)
    if ns.output:report=write_private(d,ns.output)
    print(serial(report))
    d.close()
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt):
        # Não divulgar argv, caminhos, dados, SQL ou traceback no canal CLI.
        print("materializacao_recusada",file=sys.stderr)
        sys.exit(1)
