"""Sidecar offline de erros comuns autorais, sem modificar o banco portátil.
Não é API, autorização, importador de conteúdo oficial ou liberação de treino.
O operador já autorizado fixa SHA-256 dos dois pinos privados por lote.
"""
import argparse
import hashlib
import json
import os
import re
import sqlite3
import stat
import unicodedata
from pathlib import Path

BASE_SHA = "c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b"
ORIGIN_SHA = "90e1c41f775d8c6212327a05a0a81f033bf3ea1989befad7b14bcd468111c760"
BASE_SCHEMA = "prepara-banco-privado-unificado-v1"
SCHEMA = "prepara-erro-comum-privado-sidecar-v1"
QA1 = "prepara.provao.qa-erros-comuns-cas.v1"
QA2 = "prepara.qa.independente.erro_comum_privado/1"
QA3 = "prepara.qa_independente.erro_comum.provao.v1"
MAX_PIN = 250_000
MAX_BATCHES = 6
ANTERIOR57_SHA = "835782666a7efa0bb370cbae5bd75c30ab9ba4c449d9608d9d65d9cc0a06a09f"
ANTERIOR57_BYTES = 106496
ANTERIOR_SHA = "691fad663c05adab285ae98e6227108dc37a5d84a2fcdbeb829404eb68c2f46a"
ANTERIOR_BYTES = 86016
# Pinos privados aceitos nesta versão. Rehash de JSON não é autorização.
TRUSTED_LOTES = {
    "3e8629715f12c6e6434633731a7a365a126ae5a8fbbe705570367660aecf6615":
        ("f39e790df24b9f56a29df37420ebd12900bd0d5f7173a42378bd6cf52816c981",
         "provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012",15,QA1),
    "c961be720518ef7e952dca336c1b639c9e4920f8ef0fbab1129018ff54efac73":
        ("55c426ba909a67610ce2104aaac6cebd95f6c7c91cde6010f886023db5a543ae",
         "provao-sp-2025-seed2503-serie1-principal-v1-d2-c151",15,QA2),
    "3605d0e1c42d06c2061b00247f3aacd7fdb9923f7a5144fa68bd0e950f63ada8":
        ("37dc08c10002fc90131e893bcee1cce6e7e8464dfe761616abccb763b00924e6",
         "provao-sp-2025-seed2503-serie3-extra-v1-d2-c361",15,QA2),
    "bbd231459a6f7a447a16ea4b32a513afec4fe803dd1028de6635ddb3346e031e":
        ("ccbaa7bff786e7410aa9937eea8fe2a7f62e5d9c74e8373ac0d8cd44a552f0b2",
         "provao-sp-2024-seed2405-serie2-extra-v1-d2-c261",12,QA2),
    "ce89b7f170226e745d8e0964819c384eb6b7b3e35f874c56de00d9610494f261":
        ("59786cf6181c03656182a0292bb1014b62db3bc4112febfb8747cd0e67b7d4e7",
         "provao-sp-2026-seed2602-serie2-extra-v1-d2-c261",15,QA3),
    "da8705ba28b839d5a3c816c470901d7266b6357f0df67ffda8c0ff1d23682695":
        ("a0eab0e9b548c682d611756bfd861c61256a5b57a97530c60ff6182350393858",
         "provao-sp-2024-seed2405-serie3-extra-v1-d2-c361",15,QA3),
}
C361 = TRUSTED_LOTES["3605d0e1c42d06c2061b00247f3aacd7fdb9923f7a5144fa68bd0e950f63ada8"][1]
AUTOR_C261 = "bbd231459a6f7a447a16ea4b32a513afec4fe803dd1028de6635ddb3346e031e"
C261 = TRUSTED_LOTES[AUTOR_C261][1]
AUTOR_C261_2026="ce89b7f170226e745d8e0964819c384eb6b7b3e35f874c56de00d9610494f261"
AUTOR_C361_2024="da8705ba28b839d5a3c816c470901d7266b6357f0df67ffda8c0ff1d23682695"
NOVOS87=frozenset((AUTOR_C261_2026,AUTOR_C361_2024))
LOTES57=frozenset(TRUSTED_LOTES)-NOVOS87
LOTES45=LOTES57-{AUTOR_C261}
C261_2026=TRUSTED_LOTES[AUTOR_C261_2026][1]
C361_2024=TRUSTED_LOTES[AUTOR_C361_2024][1]
LABELS_DISTINTOS = frozenset((C361,C261,C261_2026,C361_2024))
QA3_POS={C261_2026:frozenset((1,2,3,4,5,6,7,8,9,10,11,12,14,15,17)),
         C361_2024:frozenset((1,2,4,5,6,9,10,11,12,13,14,15,16,17,18))}
# Plans are release-specific constants, never supplied by external pinos.
PLAN57=(ANTERIOR_SHA,ANTERIOR_BYTES,LOTES45,LOTES57,45,57)
PLAN87=(ANTERIOR57_SHA,ANTERIOR57_BYTES,LOTES57,frozenset(TRUSTED_LOTES),57,87)
HASH = re.compile(r"^[0-9a-f]{64}$")
CAB = re.compile(r"^provao-sp-[0-9]{4}-seed[0-9]+-serie[123]-[a-z]+-v[0-9]+-d[12]-c[0-9]{3}$")

class Recusado(ValueError):
    pass

def exigir(v, codigo):
    if not v:
        raise Recusado(codigo)

def sha(b):
    exigir(isinstance(b, bytes), "bytes_invalidos")
    return hashlib.sha256(b).hexdigest()

def sha_text(s):
    exigir(isinstance(s, str), "texto_invalido")
    return sha(s.encode("utf-8"))

def sha_ok(v):
    return isinstance(v, str) and HASH.fullmatch(v) is not None

def _dict_pairs(pares):
    d = {}
    for k, v in pares:
        exigir(k not in d, "chave_json_duplicada")
        d[k] = v
    return d

def ler_json(dados, esperado):
    exigir(isinstance(dados, bytes) and 0 < len(dados) <= MAX_PIN, "tamanho_pino")
    exigir(sha_ok(esperado) and sha(dados) == esperado, "sha_pino")
    def invalido(_):
        raise Recusado("json_numero_invalido")
    o = json.loads(dados.decode("utf-8"), object_pairs_hook=_dict_pairs, parse_constant=invalido)
    exigir(isinstance(o, dict), "pino_objeto")
    return o

def _false(o, ks):
    exigir(all(o.get(k) is False for k in ks.split()), "gate_nao_fechado")

def _true(o, ks):
    exigir(all(o.get(k) is True for k in ks.split()), "checagem_ausente")

def _zero(o, ks):
    exigir(all(type(o.get(k)) is int and o[k] == 0 for k in ks.split()), "contador_nao_zero")

def _n(o, ks, n):
    exigir(all(type(o.get(k)) is int and o[k] == n for k in ks.split()), "contagem_lote")

def _nro(v):
    return type(v) is int and v > 0

def _uma(db, sql, args=()):
    rows = db.execute(sql,args).fetchmany(2)
    exigir(len(rows)==1, "join_nao_unico")
    return rows[0]

def _fonte(db, f, ident, papel, aplicacao_fonte):
    # Campos de localização são comparados localmente, jamais gravados no sidecar.
    exigir(f["papel"] == papel and f["edicao"] == ident["edicao"]
           and f["aplicacao"] == aplicacao_fonte and f["serie"] == ident["serie"]
           and f["dia"] == ("mat-hum" if ident["dia"] == 2 else "ling-nat")
           and f["custodia_verificada"] is True and f["definitiva"] is False
           and sha_ok(f["sha256"]) and _nro(f["tamanho_bytes"]) and _nro(f["paginas"]),
           "fonte_pino")
    dado = _uma(db, """SELECT edicao,aplicacao,serie,dia,papel,sha256,tamanho_bytes,paginas,custodia_verificada
                       FROM raw_provao__fonte WHERE fonte_id=?""",(f["fonte_id"],))
    exigir(tuple(dado)==(f["edicao"],f["aplicacao"],f["serie"],f["dia"],papel,
                         f["sha256"],f["tamanho_bytes"],f["paginas"],1), "fonte_base")

def _qa_rows(a, q, a_sha, a_len, n):
    exigir(q["schema"] in (QA1,QA2,QA3), "schema_qa")
    if q["schema"] == QA1:
        exigir(q["source_pin"]["sha256"]==a_sha and q["bases"]==a["bases"]
               and q["scope"]==a["escopo"]
               and q["veredito"]=="GO_15_cas_privados_condicional_a_revalidacao"
               and n==15, "qa_c012_pino")
        _n(q["controles"],"ids recortes_visuais cotejo_sha_asset_origem_unificado source_text_resolution_pack_bindings preimage_sql_null_origem preimage_sql_null_unificado tem_erro_comum_0 montada_sem_restricao postimage_sha_utf8 sem_valor_final_ou_chave propostas_go",n)
        _zero(q["controles"],"hold aplicadas")
        _true(q["gates"],"qa_independente_redacao_erro_comum")
        _false(q["gates"],"qa_humana direitos_independentes folha_definitiva treino_ativo pontuavel publicado")
        _zero(q["gates"],"delta_historico")
    elif q["schema"]==QA2:
        exigir(q["input"]["sha"]==a_sha and q["input"]["bytes"]==a_len
               and q["identity"]==a["identidade"] and
               sorted(v["sha256"] for v in q["bases"])==sorted((BASE_SHA,ORIGIN_SHA)),
               "qa_c151_pino")
        _n(q["results"],"total go",n)
        _n(q["results"],"controls",(14 if a["identidade"]["cadernoId"] in LABELS_DISTINTOS else 13)*n)
        _zero(q["results"],"hold failures applied released priorReservesReopened")
        _false(q["gates"],"aplicado qa_humana direitos folha_definitiva ativo pontuavel publicado")
        _zero(q["gates"],"delta_historico")
    else:
        exigir(q["sourcePino"]["sha256"]==a_sha and q["bases"]==a["bases"]
               and q["identidade"]==a["identidade"] and a["identidade"]["cadernoId"] in QA3_POS
               and n==15,"qa3_pino")
        _n(q["resultado"],"candidatas goCasPrivado",n)
        _n(q["resultado"],"controles controlesOk",14*n)
        _zero(q["resultado"],"hold aplicadas")
        _true(q["gates"],"qaIndependenteDasRedacoes")
        _false(q["gates"],"qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado")
        _zero(q["gates"],"deltaHistorico")
        # Source metadata only: exact own source pair; no claim of PDF recheck.
        src=q["sourceMetadata"]
        exigir(isinstance(src,list) and len(src)==2 and {f["papel"] for f in src}=={"prova","gabarito"},
               "qa3_fontes")
        af={f["papel"]:f for f in a["provaFolhaCustodia"]}
        for f in src:
            orig=af[f["papel"]]
            fields="fonte_id edicao aplicacao serie dia papel sha256 tamanho_bytes paginas custodia_verificada definitiva".split()
            exigir(all(f[k]==orig[k] for k in fields) and f["shaFisicoReconferido"] is False
                   and f["definitiva"] is False and f["custodia_verificada"] is True,
                   "qa3_fonte_metadado")
        _true(a["controles"],"basesInalteradas")
        _zero(a["controles"],"provaFolhaReabertas")
    items = q["items"] if q["schema"]==QA3 else q["rows"]
    exigir(isinstance(items,list) and len(items)==n, "qa_num_rows")
    d={}
    for i in items:
        exigir(i["id"] not in d, "qa_id_duplicado")
        d[i["id"]]=i
    return d

def _qa_item(qschema, item, r, h, post, labels_distintos):
    if qschema==QA3:
        exigir(type(r["posicao"]) is int and r["posicao"]==item["posicao"] and r["estado"]=="GO_CAS_PRIVADO"
               and r["preimage"]=={"type":"sql_null","value":None,"unificadoTemErroComum":0}
               and type(r["preimage"]["unificadoTemErroComum"]) is int and r["postimageSha256"]==post
               and r["bindings"]=={"sourceTextSha256":h[0],"existingResolutionSha256":h[1],"originPackSha256":h[2],
                   "assetSha256":item["asset"]["sha256"],"assetBytes":item["asset"]["bytes"]}
               and type(r["bindings"]["assetBytes"]) is int and r["applied"] is False and labels_distintos,
               "qa3_row")
        ck="identidade fontes preimagem_sql preimagem_unificado texto_hash resolucao_hash pacote_hash asset join estado evidencia_anterior gates cas didatica"
        exigir(set(r["checks"])==set(ck.split()),"qa3_checks")
        _true(r["checks"],ck)
        return
    exigir(r["asset_sha256"]==item["asset"]["sha256"], "qa_asset")
    if qschema==QA1:
        exigir(r["q"]==item["posicao"] and r["pagina_pdf"]==item["sourcePage"]
               and r["source_text_sha256"]==h[0] and r["existing_resolution_sha256"]==h[1]
               and r["origin_pack_sha256"]==h[2] and r["postimage_sha256"]==post
               and r["preimage"]=={"tipo":"sql_null","valor":None,"tem_erro_comum":0,"predicado":"erro_comum IS NULL"}
               and r["qa_didatica"]=="GO" and r["qa_anti_spoiler"]=="GO", "qa_row_c012")
        _true(r,"proposta_confere_sha")
        _false(r,"aplicada score release")
    else:
        exigir(r["preimage"]=="SQL_NULL" and r["preimage_text_sha256"]==h[0]
               and r["preimage_resolution_sha256"]==h[1] and r["preimage_pack_sha256"]==h[2]
               and r["proposal_sha256"]==post and r["parecer"]=="GO_CAS_PRIVADO_ERRO_COMUM",
               "qa_row_c151")
        ck="identity sourceMetadata preimageNull preimageText preimageResolution preimagePack asset unified noReserve qaAncestral postimage gate noDigitsOrOptionLabel"
        if labels_distintos: ck+=" applicationLabels"
        exigir(set(r["checks"])==set(ck.split()), "qa_checks")
        _true(r["checks"],ck)

def _validar_lote(db, autor_bytes, a_sha, qa_bytes, q_sha):
    a, q = ler_json(autor_bytes,a_sha), ler_json(qa_bytes,q_sha)
    exigir(a["schema"]=="prepara.provao.erro-comum-autoral-cas/1", "schema_autor")
    exigir(a["bases"]["origem"]["sha256"]==ORIGIN_SHA
           and a["bases"]["unificadoV1"]["sha256"]==BASE_SHA, "base_lote")
    ident=a["identidade"]; cid=ident["cadernoId"]
    exigir(isinstance(cid,str) and CAB.fullmatch(cid) and _nro(ident["edicao"])
           and type(ident["serie"]) is int and ident["serie"] in (1,2,3) and type(ident["dia"]) is int and ident["dia"] == 2
           and ident["disciplina"]=="Matemática", "identidade_lote")
    # Somente quatro cadernos explicitamente identificados têm extra e fonte reaplicação;
    # nenhum alias genérico é criado. Exigimos os dois valores na base.
    labels_distintos = cid in LABELS_DISTINTOS
    if labels_distintos:
        exigir(ident["aplicacao"]=="extra" and ident.get("aplicacaoFonte")=="reaplicacao",
               "rotulos_extra_pino")
        aplicacao_fonte="reaplicacao"
    else:
        exigir("aplicacaoFonte" not in ident and ident["aplicacao"] in ("principal","reaplicacao"),
               "rotulo_aplicacao")
        aplicacao_fonte=ident["aplicacao"]
    _false(a["gates"],"qaRedacaoErroComumIndependente qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado")
    _zero(a["gates"],"deltaHistorico")
    items=a["items"]
    exigir(isinstance(items,list) and 1<=len(items)<=90, "tamanho_lote")
    n=len(items)
    if q["schema"]==QA3:
        exigir(cid in QA3_POS and {i["posicao"] for i in items}==QA3_POS[cid],"qa3_posicoes")
    _n(a["controles"],"propostas recortesSHAConfirmados recortesInspecionados idsUnicos preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricao solucoesExistentes",n)
    _zero(a["controles"],"aplicadas gatesAlterados")
    _true(a["controles"],"semChaveOuResultadoNaProposta")
    _n(a["exclusoes"],"selecionadas",n)
    excluir=a["exclusoes"]["naoSelecionadas"]
    exigir(isinstance(excluir,list) and all(_nro(x) for x in excluir)
           and len(set(excluir))==len(excluir)
           and a["exclusoes"]["nominaisMatematicaSemErroComum"]==n+len(excluir), "exclusoes")
    qr=_qa_rows(a,q,a_sha,len(autor_bytes),n)
    if q["schema"]==QA1:
        exigir(sorted(q["exclusoes_intocadas"])==sorted(excluir), "qa_exclusoes")
    fs=a["provaFolhaCustodia"]
    exigir(len(fs)==2 and {x["papel"] for x in fs}=={"prova","gabarito"}, "par_fonte")
    fs={f["papel"]:f for f in fs}; pf,sf=fs["prova"],fs["gabarito"]
    exigir(pf["fonte_id"]!=sf["fonte_id"], "par_mesma_fonte")
    _fonte(db,pf,ident,"prova",aplicacao_fonte); _fonte(db,sf,ident,"gabarito",aplicacao_fonte)
    saida=[]; vistos=set()
    for i in items:
        id=i["id"]; pos=i["posicao"]; page=i["sourcePage"]
        exigir(_nro(pos) and pos not in excluir and _nro(page) and page<=pf["paginas"]
               and id==f"{cid}-q{pos:02d}" and i["canonicalId"]==id and i["cadernoId"]==cid
               and id not in vistos and id in qr and i["proofSourceId"]==pf["fonte_id"]
               and i["sheetSourceId"]==sf["fonte_id"], "id_posicao")
        vistos.add(id)
        b=i["bindings"]; ass=i["asset"]; cas=i["cas"]; post=cas["proposedSha256"]
        h=(b["sourceTextSha256"],b["existingResolutionSha256"],b["originPackSha256"])
        exigir(all(sha_ok(x) for x in (*h,ass["sha256"],post))
               and b["originalState"]=="montada_privada" and b["originalRestriction"] is None
               and _nro(ass["bytes"]) and ass["visualInspecionado"] is True,
               "bindings_pino")
        exigir(cas["field"]=="questao.erro_comum" and cas["applied"] is False
               and cas["originPreimage"]=={"type":"sql_null","value":None,"predicate":"erro_comum IS NULL"}
               and cas["unifiedPreimage"]=={"field":"raw_provao__questao.erro_comum","type":"sql_null","value":None,"temErroComum":0}
               and cas["hashEncoding"]=="UTF-8 text exact, no newline", "cas_pino")
        _true(i["qc"],"sourceRecorteHash lexicalAndMathCoherence priorOwnSheetCotejoEvidence semChave semValorFinal qaNovaRedacaoPendente")
        s=cas["proposed"]
        exigir(isinstance(s,str) and 1<=len(s)<=600 and s==s.strip()
               and all(not unicodedata.category(c).startswith("C") for c in s)
               and sha_text(s)==post, "proposta_hash")
        # Defesa estrutural adicional, não certificação semântica de anonimato.
        exigir(not re.search(r"(?i)(?:https?://|www\.|file:|/agent_notes(?:/|\b)|/workspace(?:/|\b)|/tmp(?:/|\b)|[a-z]:[\\/]|bearer\s|api[_ -]?key|(?:token|senha|credential|credencial)\s*[:=]|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|[a-z0-9_-]{28,})",s),
               "proposta_localizador")
        _qa_item(q["schema"],i,qr[id],h,post,labels_distintos)
        # Só hashes/booleanos e identidade; não SELECT chave, opções, texto,
        # resolução, pacote ou BLOB inteiros para o Python.
        x=_uma(db, """SELECT o.slot,o.origem_id,o.exame,o.edicao,o.caderno_id,o.aplicacao,o.aplicacao_fonte,o.serie,o.dia,
                     o.variante,o.disciplina,o.posicao,o.pagina_pdf,o.estado,o.restricao IS NULL,
                     o.tem_erro_comum,o.tem_resolucao,o.n_assets,o.tipo_conteudo,
                     o.qa_humana,o.folha_definitiva,o.treino_ativo,o.pontuavel,o.publicado,
                     q.id,q.caderno_id,q.posicao,q.pagina_pdf,q.erro_comum IS NULL,
                     q.revisao_status,q.tipo_conteudo,q.folha_definitiva,q.treino_ativo,q.pontuavel,q.publicado,
                     sha_text(q.texto),sha_text(q.resolucao),sha_text(q.pacote_json),
                     q.prova_fonte=?,q.folha_fonte=?,o.prova_fonte=q.prova_fonte,o.folha_fonte=q.folha_fonte
                     FROM ocorrencia o JOIN raw_provao__questao q ON q.id=o.origem_id
                     WHERE o.id=? AND o.slot='provao'""",(pf["fonte_id"],sf["fonte_id"],id))
        exigir(tuple(x)==("provao",id,"provao",ident["edicao"],cid,ident["aplicacao"],aplicacao_fonte,ident["serie"],ident["dia"],
             ident["variante"],ident["disciplina"],pos,page,"montada_privada",1,
             0,1,1,"recorte_integral_texto_auxiliar",0,0,0,0,0,
             id,cid,pos,page,1,"privada_pendente","recorte_integral_texto_auxiliar",0,0,0,0,
             *h,1,1,1,1), "preimagem_base")
        m=_uma(db, """SELECT tipo,sha256,length(bytes),sha_blob(bytes)
                 FROM raw_provao__imagem WHERE questao_id=? AND asset_id=?""",(id,ass["id"]))
        exigir(tuple(m)==("recorte_integral",ass["sha256"],ass["bytes"],ass["sha256"])
               and _uma(db,"SELECT count(*) FROM raw_provao__imagem WHERE questao_id=?",(id,))[0]==1
               and _uma(db,"SELECT count(*) FROM raw_provao__reserva WHERE caderno_id=? AND posicao=?",(cid,pos))[0]==0,
               "asset_ou_reserva")
        saida.append((id,a_sha,q_sha,cid,pos,page,s,post,*h,ass["sha256"],ass["bytes"],pf["sha256"],sf["sha256"]))
    exigir(vistos==set(qr), "qa_ids_disjuntos")
    return n, q["schema"], cid, saida

DDL = """
CREATE TABLE manifesto(
 id INTEGER PRIMARY KEY CHECK(id=1),
 schema TEXT NOT NULL CHECK(schema='prepara-erro-comum-privado-sidecar-v1'),
 base_sha256 TEXT NOT NULL CHECK(length(base_sha256)=64),
 origem_sha256 TEXT NOT NULL CHECK(length(origem_sha256)=64),
 escopo TEXT NOT NULL CHECK(escopo='complemento_didatico_privado_offline'),
 qa_humana INTEGER NOT NULL CHECK(qa_humana=0),
 direitos_independentes INTEGER NOT NULL CHECK(direitos_independentes=0),
 folha_definitiva INTEGER NOT NULL CHECK(folha_definitiva=0),
 treino_ativo INTEGER NOT NULL CHECK(treino_ativo=0),
 pontuavel INTEGER NOT NULL CHECK(pontuavel=0),
 publicado INTEGER NOT NULL CHECK(publicado=0)
);
CREATE TABLE lote(
 autor_sha256 TEXT PRIMARY KEY CHECK(length(autor_sha256)=64),
 qa_sha256 TEXT NOT NULL UNIQUE CHECK(length(qa_sha256)=64),
 qa_schema TEXT NOT NULL,
 caderno_id TEXT NOT NULL,
 quantidade INTEGER NOT NULL CHECK(quantidade>0),
 UNIQUE(autor_sha256,qa_sha256,caderno_id)
) WITHOUT ROWID;
CREATE TABLE complemento_erro_comum(
 id TEXT PRIMARY KEY,
 autor_sha256 TEXT NOT NULL, qa_sha256 TEXT NOT NULL, caderno_id TEXT NOT NULL,
 posicao INTEGER NOT NULL CHECK(posicao>0), pagina_pdf INTEGER NOT NULL CHECK(pagina_pdf>0),
 erro_comum TEXT NOT NULL CHECK(length(erro_comum) BETWEEN 1 AND 600),
 proposta_sha256 TEXT NOT NULL CHECK(length(proposta_sha256)=64),
 source_text_sha256 TEXT NOT NULL CHECK(length(source_text_sha256)=64),
 existing_resolution_sha256 TEXT NOT NULL CHECK(length(existing_resolution_sha256)=64),
 origin_pack_sha256 TEXT NOT NULL CHECK(length(origin_pack_sha256)=64),
 asset_sha256 TEXT NOT NULL CHECK(length(asset_sha256)=64),
 asset_bytes INTEGER NOT NULL CHECK(asset_bytes>0),
 prova_sha256 TEXT NOT NULL CHECK(length(prova_sha256)=64),
 folha_sha256 TEXT NOT NULL CHECK(length(folha_sha256)=64),
 preimagem TEXT NOT NULL DEFAULT 'SQL_NULL' CHECK(preimagem='SQL_NULL'),
 tem_erro_comum_base INTEGER NOT NULL DEFAULT 0 CHECK(tem_erro_comum_base=0),
 estado_base TEXT NOT NULL DEFAULT 'montada_privada' CHECK(estado_base='montada_privada'),
 qa_independente_erro_comum INTEGER NOT NULL DEFAULT 1 CHECK(qa_independente_erro_comum=1),
 aplicado_base INTEGER NOT NULL DEFAULT 0 CHECK(aplicado_base=0),
 qa_humana INTEGER NOT NULL DEFAULT 0 CHECK(qa_humana=0),
 direitos_independentes INTEGER NOT NULL DEFAULT 0 CHECK(direitos_independentes=0),
 folha_definitiva INTEGER NOT NULL DEFAULT 0 CHECK(folha_definitiva=0),
 treino_ativo INTEGER NOT NULL DEFAULT 0 CHECK(treino_ativo=0),
 pontuavel INTEGER NOT NULL DEFAULT 0 CHECK(pontuavel=0),
 publicado INTEGER NOT NULL DEFAULT 0 CHECK(publicado=0),
 UNIQUE(caderno_id,posicao),
 FOREIGN KEY(autor_sha256,qa_sha256,caderno_id) REFERENCES lote(autor_sha256,qa_sha256,caderno_id)
) WITHOUT ROWID;
"""

def _stat_sig(st):
    return (st.st_dev,st.st_ino,st.st_size,st.st_mtime_ns,st.st_ctime_ns,st.st_uid,st.st_mode)

def _sem_sidecars(p):
    # immutable ignora o journal; sua presença torna a leitura não qualificável
    # sob o digest do arquivo principal. Nem mesmo um symlink pendente é aceito.
    exigir(not any(os.path.lexists(str(p)+s) for s in ("-wal","-shm","-journal")),
           "base_journal_presente")

def _fora_checkout(p):
    # Não excluir marcadores vazios de infraestrutura; detectar checkout real
    # por .git arquivo/worktree ou .git/HEAD. Não ler conteúdo nem mudar metadado.
    for a in (p,*p.parents):
        g=a/".git"
        exigir(not (g.is_symlink() or g.is_file() or (g/"HEAD").is_symlink()
                    or (g/"HEAD").is_file()), "saida_em_checkout")

def _pares_selados(pares):
    exigir(isinstance(pares,(list,tuple)) and 1<=len(pares)<=MAX_BATCHES,"numero_lotes")
    vistos=set()
    for par in pares:
        exigir(isinstance(par,(list,tuple)) and len(par)==4,"shape_par")
        _,ah,_,qh=par
        exigir(sha_ok(ah) and sha_ok(qh) and ah in TRUSTED_LOTES and TRUSTED_LOTES[ah][0]==qh,
               "par_nao_selado")
        exigir(ah not in vistos,"par_duplicado")
        vistos.add(ah)
    return vistos

def _privado(path, *, diretorio=False):
    p=Path(path).absolute()
    exigir(p.resolve(strict=True)==p, "caminho_nao_canonico")
    st=p.stat()
    exigir(st.st_uid==os.getuid() and st.st_mode&0o077==0
           and (stat.S_ISDIR(st.st_mode) if diretorio else (stat.S_ISREG(st.st_mode) and st.st_nlink==1)),
           "permissao_privada")
    return p,st

def _hash_file(p, st):
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW)
    try:
        exigir(_stat_sig(os.fstat(fd))==_stat_sig(st), "arquivo_trocado")
        h=hashlib.sha256()
        with os.fdopen(fd,"rb",closefd=False) as f:
            for b in iter(lambda:f.read(1024*1024),b""): h.update(b)
        exigir(_stat_sig(os.fstat(fd))==_stat_sig(st), "arquivo_alterado")
        return h.hexdigest()
    finally: os.close(fd)

def _ler_pino(p):
    p,st=_privado(p)
    exigir(0<st.st_size<=MAX_PIN, "tamanho_pino")
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW)
    try:
        exigir(_stat_sig(os.fstat(fd))==_stat_sig(st), "pino_trocado")
        with os.fdopen(fd,"rb",closefd=False) as f: dados=f.read(MAX_PIN+1)
        exigir(_stat_sig(os.fstat(fd))==_stat_sig(st), "pino_alterado")
        return dados
    finally: os.close(fd)

def _plano_extensao(selecao, anterior):
    if selecao&NOVOS87:
        exigir(selecao==set(TRUSTED_LOTES) and anterior is not None,"anterior_obrigatorio_extensao")
        return PLAN87
    if AUTOR_C261 in selecao:
        exigir(selecao==LOTES57 and anterior is not None,"anterior_obrigatorio_extensao")
        return PLAN57
    exigir(selecao<=LOTES45 and anterior is None,"anterior_obrigatorio_extensao")
    return None

def _comparar_conteudo(novo, anterior, plano=PLAN57):
    """Comparação lógica exata da geração anterior; nunca importa sua DDL/dados."""
    exigir(plano in (PLAN57,PLAN87),"plano_anterior")
    _,_,antigos,esperados,n_old,n_new=plano
    tabs=("manifesto","lote","complemento_erro_comum")
    for c in (anterior,novo):
        names={x[1]:x[2] for x in c.execute("PRAGMA main.table_list") if x[0]=="main" and not x[1].startswith("sqlite_")}
        exigir(names==dict.fromkeys(tabs,"table") and not c.execute("SELECT 1 FROM sqlite_schema WHERE type='trigger' LIMIT 1").fetchone(),
               "schema_anterior")
        exigir(not c.execute("PRAGMA foreign_key_check").fetchone() and _uma(c,"PRAGMA integrity_check")[0]=="ok",
               "integridade_anterior")
    exigir(_uma(anterior,"SELECT count(*) FROM manifesto")[0]==_uma(novo,"SELECT count(*) FROM manifesto")[0]==1
           and _uma(anterior,"SELECT count(*) FROM lote")[0]==len(antigos) and _uma(novo,"SELECT count(*) FROM lote")[0]==len(esperados)
           and _uma(anterior,"SELECT count(*) FROM complemento_erro_comum")[0]==n_old
           and _uma(novo,"SELECT count(*) FROM complemento_erro_comum")[0]==n_new, "contagem_anterior")
    exigir({x[0] for x in anterior.execute("SELECT autor_sha256 FROM lote")}==antigos and
           {x[0] for x in novo.execute("SELECT autor_sha256 FROM lote")}==esperados,
           "lotes_anterior")
    for t,k in (("manifesto","id"),("lote","autor_sha256"),("complemento_erro_comum","id")):
        # Nomes constantes. Mesmo schema textual, colunas e cada valor,
        # inclusive pre/postimages/gates, não só contagem ou hash agregado.
        exigir(_uma(anterior,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0]
               ==_uma(novo,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0],
               "ddl_anterior")
        cols=list(anterior.execute("PRAGMA table_xinfo("+t+")"))
        exigir([tuple(x) for x in cols]==[tuple(x) for x in novo.execute("PRAGMA table_xinfo("+t+")")],
               "colunas_anterior")
        key=[x[1] for x in cols].index(k)
        for row in anterior.execute("SELECT * FROM "+t):
            r=_uma(novo,"SELECT * FROM "+t+" WHERE "+k+"=?",(row[key],))
            exigir(tuple(r)==tuple(row),"row_anterior_alterada")
    for ah in esperados-antigos:
        exigir(_uma(novo,"SELECT count(*) FROM complemento_erro_comum WHERE autor_sha256=?",(ah,))[0]==TRUSTED_LOTES[ah][2],"delta_lote")
    return n_old

def _abrir_anterior(caminho, plano=PLAN57):
    exigir(plano in (PLAN57,PLAN87),"plano_anterior")
    expected_sha,expected_bytes,*_=plano
    p,st=_privado(caminho)
    _sem_sidecars(p)
    exigir(st.st_size==expected_bytes and _hash_file(p,st)==expected_sha,"sha_anterior")
    _sem_sidecars(p)
    exigir(_stat_sig(p.stat())==_stat_sig(st),"anterior_trocado")
    db=sqlite3.connect(p.as_uri()+"?mode=ro&immutable=1",uri=True)
    try:
        db.execute("PRAGMA query_only=ON");db.execute("PRAGMA trusted_schema=OFF")
        def check():
            _sem_sidecars(p);exigir(_stat_sig(p.stat())==_stat_sig(st),"anterior_alterado")
        check()
        return db,check
    except BaseException:
        db.close();raise

def construir(base, pares, *, anterior=None):
    """pares: tuplas (bytes autor, SHA autor, bytes QA, SHA QA).
    Retorna bytes SQLite e resumo de contagem/hash; não grava arquivo.
    """
    selecao=_pares_selados(pares)
    plano=_plano_extensao(selecao,anterior)
    extensao=plano is not None
    p,st=_privado(base)
    _sem_sidecars(p)
    exigir(_hash_file(p,st)==BASE_SHA,"sha_base")
    _sem_sidecars(p)
    src=sqlite3.connect(p.as_uri()+"?mode=ro&immutable=1",uri=True)
    dst=sqlite3.connect(":memory:")
    old=None;check_old=None
    try:
        if extensao:old,check_old=_abrir_anterior(anterior,plano)
        src.execute("PRAGMA query_only=ON")
        src.execute("PRAGMA trusted_schema=OFF")
        src.create_function("sha_text",1,sha_text,deterministic=True)
        src.create_function("sha_blob",1,sha,deterministic=True)
        exigir(_uma(src,"SELECT valor FROM metadado WHERE chave='schema'")[0]==BASE_SCHEMA and
               tuple(_uma(src,"SELECT sha256,exame,funcao FROM banco WHERE slot='provao'"))==(ORIGIN_SHA,"provao","conteudo_privado"),
               "schema_base")
        exigir(_stat_sig(p.stat())==_stat_sig(st),"base_trocada")
        _sem_sidecars(p)
        dst.execute("PRAGMA foreign_keys=ON")
        dst.execute("PRAGMA trusted_schema=OFF")
        dst.executescript(DDL)
        dst.execute("BEGIN IMMEDIATE")
        dst.execute("INSERT INTO manifesto VALUES(1,?,?,?,'complemento_didatico_privado_offline',0,0,0,0,0,0)",
                    (SCHEMA,BASE_SHA,ORIGIN_SHA))
        total=0
        for a,ah,q,qh in pares:
            exigir(ah in TRUSTED_LOTES and TRUSTED_LOTES[ah][0]==qh,"par_nao_selado")
            n,qs,cid,rows=_validar_lote(src,a,ah,q,qh)
            exigir(TRUSTED_LOTES[ah]==(qh,cid,n,qs),"lote_nao_selado")
            dst.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(ah,qh,qs,cid,n))
            dst.executemany("""INSERT INTO complemento_erro_comum(
                 id,autor_sha256,qa_sha256,caderno_id,posicao,pagina_pdf,erro_comum,proposta_sha256,
                 source_text_sha256,existing_resolution_sha256,origin_pack_sha256,asset_sha256,asset_bytes,
                 prova_sha256,folha_sha256) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",rows)
            total+=n
        exigir(_uma(dst,"SELECT count(*) FROM complemento_erro_comum")[0]==total and
               _uma(dst,"SELECT sum(quantidade) FROM lote")[0]==total and
               not dst.execute("""SELECT 1 FROM lote l LEFT JOIN complemento_erro_comum c
                  ON c.autor_sha256=l.autor_sha256 AND c.qa_sha256=l.qa_sha256 AND c.caderno_id=l.caderno_id
                  GROUP BY l.autor_sha256 HAVING count(c.id)<>l.quantidade LIMIT 1""").fetchone() and
               not dst.execute("PRAGMA foreign_key_check").fetchone() and
               _uma(dst,"PRAGMA integrity_check")[0]=="ok", "integridade_sidecar")
        exigir(_stat_sig(p.stat())==_stat_sig(st),"base_alterada")
        _sem_sidecars(p)
        dst.commit()
        blob=dst.serialize()
        # Readback completo em novo SQLite RAM, não confia só no commit.
        chk=sqlite3.connect(":memory:")
        try:
            chk.deserialize(blob)
            chk.execute("PRAGMA foreign_keys=ON")
            chk.execute("PRAGMA query_only=ON")
            chk.execute("PRAGMA trusted_schema=OFF")
            chk.create_function("sha_text",1,sha_text,deterministic=True)
            exigir(tuple(_uma(chk,"SELECT schema,base_sha256,origem_sha256,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado FROM manifesto"))==
                   (SCHEMA,BASE_SHA,ORIGIN_SHA,0,0,0,0,0,0) and
                   tuple(_uma(chk,"SELECT count(*),count(DISTINCT id),sum(qa_independente_erro_comum),sum(aplicado_base+qa_humana+direitos_independentes+folha_definitiva+treino_ativo+pontuavel+publicado),sum(sha_text(erro_comum)<>proposta_sha256) FROM complemento_erro_comum"))==(total,total,total,0,0) and
                   not chk.execute("""SELECT 1 FROM lote l LEFT JOIN complemento_erro_comum c
                       ON c.autor_sha256=l.autor_sha256 AND c.qa_sha256=l.qa_sha256 AND c.caderno_id=l.caderno_id
                       GROUP BY l.autor_sha256 HAVING count(c.id)<>l.quantidade LIMIT 1""").fetchone() and
                   not chk.execute("PRAGMA foreign_key_check").fetchone() and
                   _uma(chk,"PRAGMA integrity_check")[0]=="ok", "readback_sidecar")
            if extensao:
                check_old();preservados=_comparar_conteudo(chk,old,plano);check_old()
            else:preservados=0
        finally: chk.close()
        exigir(_stat_sig(p.stat())==_stat_sig(st),"base_alterada")
        _sem_sidecars(p)
        if extensao:check_old()
        return blob,{"schema":SCHEMA,"base_sha256":BASE_SHA,"lotes":len(pares),"complementos":total,
                     "sha256":sha(blob),"bytes":len(blob),"aplicados_base":0,"treino_ativo":0,
                     "pontuavel":0,"publicado":0,"anterior_sha256":plano[0] if extensao else None,
                     "anteriores_preservados":preservados,"complementos_novos":plano[5]-plano[4] if extensao else 0}
    finally:
        if old is not None:old.close()
        dst.close();src.close()

def escrever_novo(saida, blob):
    """Arquivo novo somente, diretório preexistente privado. Sem overwrite."""
    x=Path(saida).absolute()
    exigir(x.name.endswith(".sqlite") and x.name not in ("",".sqlite") and len(x.name)<=160,"nome_saida")
    parent,st=_privado(x.parent,diretorio=True)
    _fora_checkout(parent)
    dfd=os.open(parent,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    fd=None; criou=False
    try:
        exigir(_stat_sig(os.fstat(dfd))==_stat_sig(st),"destino_trocado")
        _fora_checkout(parent)
        fd=os.open(x.name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=dfd)
        criou=True
        os.fchmod(fd,0o600)
        with os.fdopen(fd,"wb",closefd=False) as f:
            f.write(blob);f.flush();os.fsync(fd)
        exigir(os.fstat(fd).st_size==len(blob) and os.fstat(fd).st_mode&0o777==0o600,"saida_integridade")
        os.fsync(dfd)
    except BaseException:
        if criou:
            os.unlink(x.name,dir_fd=dfd)
        raise
    finally:
        if fd is not None: os.close(fd)
        os.close(dfd)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--base",required=True)
    ap.add_argument("--anterior",help="geracao anterior selada, obrigatória nas extensões 57/87")
    ap.add_argument("--par",nargs=4,action="append",required=True,
                    metavar=("AUTOR_JSON","AUTOR_SHA256","QA_JSON","QA_SHA256"))
    out=ap.add_mutually_exclusive_group(required=True)
    out.add_argument("--saida"); out.add_argument("--somente-verificar",action="store_true")
    args=ap.parse_args()
    try:
        sel=_pares_selados(args.par)
        _plano_extensao(sel,args.anterior)
        pares=[(_ler_pino(a),ah,_ler_pino(q),qh) for a,ah,q,qh in args.par]
        blob,r=construir(args.base,pares,anterior=args.anterior)
        if args.saida: escrever_novo(args.saida,blob)
        r["arquivo_criado"]=bool(args.saida)
        print(json.dumps(r,sort_keys=True,ensure_ascii=False))
    except Exception as e:
        # Não despejar exceções SQL/paths/linha/JSON ou conteúdo privado.
        print(json.dumps({"situacao":"recusado","codigo":str(e) if type(e) is Recusado else "falha_validacao_ou_io"}))
        raise SystemExit(1)

if __name__=="__main__":
    main()
