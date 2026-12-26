"""Materializador privado V6, schema v2 multi-caderno, geração 121.
Somente predecessor físico selado e novos pinos QA. Não importa DDL, não altera
base/sidecars antigos, não consulta chave, não publica ou ativa treino.
Dependências fixas: materializador V5 e leitores privados V1–V3 revisados.
"""
import argparse
import json
import sqlite3
import materializar_erro_comum_v5 as v5
import consulta_complementos_privados as r1
import consulta_complementos_privados_v3 as r3

BASE_SHA=v5.BASE_SHA; ORIGEM_SHA=v5.ORIGIN_SHA
ACCESS_SHA=r3.ACESS_SHA_V3; PREVIOUS_SHA=r3.ERRO_SHA_V3
SCHEMA="prepara-erro-comum-privado-sidecar-v2"
FIS_AUTOR="84dfecfdb37a7d55a6256d5845d872436bc5af0649d5cb1bdfbc186a3689cb7e"
FIS_QA="e57dbc609f70586dd7c280767a466187772a3f582f3a42c3b78baad6e8de1cfa"
FIS_SCHEMA="prepara.qa_independente.erro_comum.provao.multi_caderno_fisica.v1"
FIS_AUT_SCHEMA="prepara.provao.erro-comum-autoral-cas-multi-caderno-fisica/1"
MATH={
"94f93c65e8cdeee844189910c6a861d49aeb63ef29d0d29bbeac8f02e4f7aa0c":
 ("9d8344b28a634b308f35fe0135a15122d757ae6a87ea73cf7b592f502bc8d788",
 "provao-sp-2024-seed2405-serie1-extra-v1-d2-c161",1,"extra","reaplicacao",(1,2,3,6,7,9,10,16,17),(11,)),
"d06e12f190be2cad908f4974baf4c8281cc1b80577f5d2fdb854b64aa55541b1":
 ("7fd21fac62f7d0e393d08506bac6c7570ed731d7cb2e5e7127d0e5b2f069a0dd",
 "provao-sp-2024-seed2405-serie2-principal-v1-d2-c251",2,"principal","principal",(3,4,5,9,10,15),()),
"8909188f8af75ccadc324d70cf7b5e0b528286d85b9bd06cec3f5aee1b708a8c":
 ("99f2a8e5629f2e60830e22bb17e490149414bfa114b3a32a9057ca01c8302e81",
 "provao-sp-2024-seed2405-serie3-principal-v1-d2-c351",3,"principal","principal",(2,7,9,13,16,17,18),(15,)),
}
FIS={
 "provao-sp-2024-seed2405-serie2-extra-v1-d1-c211":(2024,2,"extra","reaplicacao",(25,26,28,29)),
 "provao-sp-2024-seed2405-serie3-principal-v1-d1-c301":(2024,3,"principal","principal",(28,29,30,31)),
 "provao-sp-2025-seed2503-serie2-extra-v1-d1-c211":(2025,2,"extra","reaplicacao",(25,26,29,30)),
}
PARTIAL="provao-sp-2024-seed2405-serie3-principal-v1-d1-c301-q28"
RESSALVAS=frozenset(("provao-sp-2024-seed2405-serie2-extra-v1-d1-c211-q28",
                      "provao-sp-2024-seed2405-serie3-principal-v1-d1-c301-q31"))
MATH_IDS=frozenset(f"{x[1]}-q{p:02d}" for x in MATH.values() for p in x[5])
FIS_IDS=frozenset(f"{c}-q{p:02d}" for c,x in FIS.items() for p in x[4])
NEW_PAIRS={**{h:x[0] for h,x in MATH.items()},FIS_AUTOR:FIS_QA}
MATH_CHECKS="identity sourceMetadata preimageNull preimageText preimageResolution preimagePack asset unified applicationLabels noReserve qaAncestral postimage gate noDigitsOrOptionLabel visualSource accessibilityExact noPriorDidactic antiSpoiler"
FIS_CHECKS="origemUnificadoExatos identidadeComposta fonteEPropriaFolha estadoSemRestricao preimageSQLNull textoResolucaoPacoteSHA recorteSHABytes pngLegivel evidenciaAnteriorApenas propostaSHA gatesZero ausenteSidecar87 didatica"
COLS=("id","autor_sha256","qa_sha256","caderno_id","posicao","pagina_pdf","erro_comum","proposta_sha256",
      "source_text_sha256","existing_resolution_sha256","origin_pack_sha256","asset_sha256","asset_bytes",
      "prova_sha256","folha_sha256","preimagem","tem_erro_comum_base","estado_base","qa_independente_erro_comum",
      "aplicado_base","qa_humana","direitos_independentes","folha_definitiva","treino_ativo","pontuavel","publicado")
LOTE_COLS=("autor_sha256","qa_sha256","qa_schema","caderno_id","quantidade")
MAN_COLS=("id","schema","base_sha256","origem_sha256","escopo","qa_humana","direitos_independentes","folha_definitiva","treino_ativo","pontuavel","publicado")
GATES=("aplicado_base","qa_humana","direitos_independentes","folha_definitiva","treino_ativo","pontuavel","publicado")
_rec=v5.Recusado; exigir=v5.exigir; sha=v5.sha; shat=v5.sha_text; hexsha=v5.sha_ok
_n=v5._n;_zero=v5._zero;_true=v5._true;_false=v5._false
_one=v5._uma
def _shape(o,keys):
    exigir(type(o) is dict and set(o)==set(keys.split()),"shape")
def _unique(rows,key,n):
    exigir(type(rows) is list and len(rows)==n,"n_rows")
    d={}
    for x in rows:
        k=x[key];exigir(k not in d,"id_duplicado");d[k]=x
    return d
def _sel(pairs):
    exigir(type(pairs) in (tuple,list) and len(pairs)==4,"quatro_pares")
    seen=set()
    for p in pairs:
        exigir(type(p) in (tuple,list) and len(p)==4,"par_shape")
        _,ah,_,qh=p
        exigir(hexsha(ah) and hexsha(qh) and NEW_PAIRS.get(ah)==qh and ah not in seen,"par_nao_selado")
        seen.add(ah)
    exigir(seen==set(NEW_PAIRS),"pares_incompletos")
def _docs(pairs):
    d={}
    for ab,ah,qb,qh in pairs:
        a=v5.ler_json(ab,ah);q=v5.ler_json(qb,qh);d[ah]=(a,q,qh,len(ab))
    return d

DDL = """
CREATE TABLE manifesto(
 id INTEGER PRIMARY KEY CHECK(id=1),
 schema TEXT NOT NULL CHECK(schema='prepara-erro-comum-privado-sidecar-v2'),
 base_sha256 TEXT NOT NULL CHECK(length(base_sha256)=64),
 origem_sha256 TEXT NOT NULL CHECK(length(origem_sha256)=64),
 escopo TEXT NOT NULL CHECK(escopo='complemento_didatico_privado_offline'),
 qa_humana INTEGER NOT NULL CHECK(qa_humana=0),
 direitos_independentes INTEGER NOT NULL CHECK(direitos_independentes=0),
 folha_definitiva INTEGER NOT NULL CHECK(folha_definitiva=0),
 treino_ativo INTEGER NOT NULL CHECK(treino_ativo=0),
 pontuavel INTEGER NOT NULL CHECK(pontuavel=0),
 publicado INTEGER NOT NULL CHECK(publicado=0),
 geracao INTEGER NOT NULL CHECK(geracao=4),
 anterior_sha256 TEXT NOT NULL CHECK(length(anterior_sha256)=64),
 acesso_origem_sha256 TEXT NOT NULL CHECK(length(acesso_origem_sha256)=64),
 acesso_origem_geracao INTEGER NOT NULL CHECK(acesso_origem_geracao=3)
);
CREATE TABLE recebimento(
 autor_sha256 TEXT PRIMARY KEY CHECK(length(autor_sha256)=64),
 qa_sha256 TEXT NOT NULL UNIQUE CHECK(length(qa_sha256)=64),
 qa_schema TEXT NOT NULL,
 qtde_lotes INTEGER NOT NULL CHECK(qtde_lotes>0),
 qtde_itens INTEGER NOT NULL CHECK(qtde_itens>0),
 perfil TEXT NOT NULL CHECK(perfil IN('legado_caderno','matematica_acessibilidade','fisica_multi_caderno')),
 UNIQUE(autor_sha256,qa_sha256,qa_schema)
) WITHOUT ROWID;
CREATE TABLE lote(
 autor_sha256 TEXT NOT NULL CHECK(length(autor_sha256)=64),
 qa_sha256 TEXT NOT NULL CHECK(length(qa_sha256)=64),
 qa_schema TEXT NOT NULL,
 caderno_id TEXT NOT NULL,
 quantidade INTEGER NOT NULL CHECK(quantidade>0),
 PRIMARY KEY(autor_sha256,qa_sha256,caderno_id),
 FOREIGN KEY(autor_sha256,qa_sha256,qa_schema) REFERENCES recebimento(autor_sha256,qa_sha256,qa_schema)
) WITHOUT ROWID;
"""
# The fixed complemento DDL is reused verbatim from reviewed V5 code, never
# taken from the predecessor or other external database.
DDL += "CREATE TABLE complemento_erro_comum(" + v5.DDL.split("CREATE TABLE complemento_erro_comum(",1)[1]
DDL += """
CREATE TABLE vinculo_acessibilidade(
 id TEXT PRIMARY KEY REFERENCES complemento_erro_comum(id),
 acesso_origem_sha256 TEXT NOT NULL CHECK(length(acesso_origem_sha256)=64),
 acesso_origem_geracao INTEGER NOT NULL CHECK(acesso_origem_geracao=3),
 tipo TEXT NOT NULL CHECK(tipo='transcricao_enunciado_opcoes'),
 versao INTEGER NOT NULL CHECK(versao=1),
 payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64),
 preimage_sha256 TEXT NOT NULL CHECK(length(preimage_sha256)=64),
 autor_acesso_sha256 TEXT NOT NULL CHECK(length(autor_acesso_sha256)=64),
 qa_acesso_sha256 TEXT NOT NULL CHECK(length(qa_acesso_sha256)=64),
 resultado TEXT NOT NULL CHECK(resultado='GO_SIDECAR_PRIVADO'),
 escopo TEXT NOT NULL,
 asset_sha256 TEXT NOT NULL CHECK(length(asset_sha256)=64),
 asset_bytes INTEGER NOT NULL CHECK(asset_bytes>0),
 pagina_pdf INTEGER NOT NULL CHECK(pagina_pdf>0),
 qa_didatica_distinta INTEGER NOT NULL CHECK(qa_didatica_distinta=1)
) WITHOUT ROWID;
CREATE TABLE escopo_fisica(
 id TEXT PRIMARY KEY REFERENCES complemento_erro_comum(id),
 qa_escopo TEXT NOT NULL CHECK(qa_escopo='somente_redacao_erro_comum'),
 inspecao_recorte TEXT NOT NULL CHECK(inspecao_recorte IN('integral_recorte','parcial_suficiente_erro_comum')),
 ressalva_questao INTEGER NOT NULL CHECK(ressalva_questao IN(0,1)),
 elegibilidade_integral_atestada INTEGER NOT NULL CHECK(elegibilidade_integral_atestada=0)
) WITHOUT ROWID;
"""
INSERT_COMP="INSERT INTO complemento_erro_comum("+",".join(COLS)+") VALUES("+",".join("?" for _ in COLS)+")"
def _init():
    c=sqlite3.connect(":memory:");c.execute("PRAGMA foreign_keys=ON");c.execute("PRAGMA trusted_schema=OFF")
    c.create_function("sha_text",1,r1._shat,deterministic=True);c.executescript(DDL)
    return c
def _manifesto(c):
    c.execute("INSERT INTO manifesto VALUES(1,?,?,?,'complemento_didatico_privado_offline',0,0,0,0,0,0,4,?,?,3)",
              (SCHEMA,BASE_SHA,ORIGEM_SHA,PREVIOUS_SHA,ACCESS_SHA))
def _receipt(d,ah,qh,qs,children,perfil):
    exigir(len(children)>0 and len({x[0] for x in children})==len(children),"cadernos_duplicados")
    d.execute("INSERT INTO recebimento VALUES(?,?,?,?,?,?)",(ah,qh,qs,len(children),sum(x[1] for x in children),perfil))
    d.executemany("INSERT INTO lote VALUES(?,?,?,?,?)",[(ah,qh,qs,c,n) for c,n in children])
def _copy_old(d,old):
    """Caller verified pinned old87 with V3 (all raw CAS). Whitelist columns."""
    ref=sqlite3.connect(":memory:")
    try:
        ref.executescript(v5.DDL)
        for t,cols in (("manifesto",MAN_COLS),("lote",LOTE_COLS),("complemento_erro_comum",COLS)):
            exigir(tuple(x[1] for x in old.execute("PRAGMA table_xinfo("+t+")"))==cols and
              _one(old,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0]==
              _one(ref,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0],"schema_anterior")
    finally:ref.close()
    oldrows=list(old.execute("SELECT "+",".join(LOTE_COLS)+" FROM lote"))
    exigir(len(oldrows)==6 and {r[0] for r in oldrows}==set(v5.TRUSTED_LOTES),"old_lotes")
    for ah,qh,qs,cid,n in oldrows:
        exigir(v5.TRUSTED_LOTES[ah]==(qh,cid,n,qs),"old_lote")
        _receipt(d,ah,qh,qs,[(cid,n)],"legado_caderno")
    oldrows=list(old.execute("SELECT "+",".join(COLS)+" FROM complemento_erro_comum"))
    exigir(len(oldrows)==87 and len({x[0] for x in oldrows})==87,"old_rows")
    d.executemany(INSERT_COMP,[tuple(x) for x in oldrows])
    return frozenset(x[0] for x in oldrows)
def _bases(a):
    exigir(a["bases"]["origem"]["sha256"]==ORIGEM_SHA and a["bases"]["unificadoV1"]["sha256"]==BASE_SHA,"base_pino")
    _false(a["gates"],"qaRedacaoErroComumIndependente qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado")
    _zero(a["gates"],"deltaHistorico")
def _identity(ident,cid,year,serie,day,ap,ap_f,discip):
    exigir((ident["cadernoId"],ident["edicao"],ident["serie"],ident["dia"],ident["aplicacao"],ident["aplicacaoFonte"],ident["variante"],ident["disciplina"])==
       (cid,year,serie,day,ap,ap_f,"V1",discip),"identidade")
def _source_pair(b,l,ident):
    fs=l["provaFolhaCustodia"]
    exigir(type(fs) is list and len(fs)==2 and {f["papel"] for f in fs}=={"prova","gabarito"},"par_provas")
    m={f["papel"]:f for f in fs};p,g=m["prova"],m["gabarito"]
    exigir(p["fonte_id"]!=g["fonte_id"],"fonte_dupla")
    v5._fonte(b,p,ident,"prova",ident["aplicacaoFonte"]);v5._fonte(b,g,ident,"gabarito",ident["aplicacaoFonte"])
    return p,g
def _base_item(b,i,ident,positions,pf,sf,ah,qh,physics):
    id=i["id"];pos=i["posicao"];page=i["sourcePage"];c=ident["cadernoId"]
    exigir(type(pos) is int and pos in positions and type(page) is int and 1<=page<=pf["paginas"] and
        id==i["canonicalId"]==f"{c}-q{pos:02d}" and i["cadernoId"]==c and
        i["proofSourceId"]==pf["fonte_id"] and i["sheetSourceId"]==sf["fonte_id"],"id_item")
    o=r1._target(b,id)
    exigir((o["slot"],o["exame"],o["edicao"],o["caderno_id"],o["serie"],o["dia"],o["aplicacao"],o["aplicacao_fonte"],
       o["posicao"],o["pagina_pdf"],o["idioma"],o["tipo_conteudo"],o["tem_texto"],o["tem_opcoes_texto"],o["tem_erro_comum"],o["tem_resolucao"],o["n_assets"])==
      ("provao","provao",ident["edicao"],c,ident["serie"],ident["dia"],ident["aplicacao"],ident["aplicacaoFonte"],
       pos,page,None,"recorte_integral_texto_auxiliar",0,0,0,1,1),"base_item")
    exigir(tuple(_one(b,"SELECT variante,disciplina FROM ocorrencia WHERE id=?",(id,)))==("V1",ident["disciplina"]) and
       all(o[k]==0 for k in ("n_contextos_materiais","n_recortes_contexto","n_contextos_documentais")),"perfil_base")
    k=i["bindings"];asset=i["asset"];cas=i["cas"];proposta=cas["proposed"];post=cas["proposedSha256"]
    h=(k["sourceTextSha256"],k["existingResolutionSha256"],k["originPackSha256"])
    exigir(k["originalState"]=="montada_privada" and k["originalRestriction"] is None and
       all(hexsha(x) for x in (*h,asset["sha256"],post)) and v5._nro(asset["bytes"]) and asset["visualInspecionado"] is True,"bindings")
    exigir(cas["field"]=="questao.erro_comum" and cas["applied"] is False and
       cas["originPreimage"]=={"type":"sql_null","value":None,"predicate":"erro_comum IS NULL"} and
       cas["unifiedPreimage"]=={"field":"raw_provao__questao.erro_comum","type":"sql_null","value":None,"temErroComum":0} and
       cas["hashEncoding"]=="UTF-8 text exact, no newline","cas_pre")
    _true(i["qc"],"sourceRecorteHash priorOwnSheetCotejoEvidence semChave semValorFinal qaNovaRedacaoPendente "+
          ("lexicalAndPhysicsCoherence" if physics else "lexicalAndMathCoherence"))
    if physics:
        _shape(i["controleFisico"],"origin_unified_same null identity state asset support gates source_join")
        _true(i["controleFisico"],"origin_unified_same null identity state asset support gates source_join")
    # A new proposal is already QA-pinned; the additional lexical guard never
    # claims evaluation of the question's content or absence of all PII.
    r1._text(proposta,600)
    exigir(proposta==proposta.strip() and all(not v5.unicodedata.category(ch).startswith("C") for ch in proposta)
       and shat(proposta)==post and not v5.re.search(r"(?i)(?:https?://|www\.|file:|/agent_notes(?:/|\b)|/workspace(?:/|\b)|/tmp(?:/|\b)|[a-z]:[\\/]|bearer\s|api[_ -]?key|(?:token|senha|credential|credencial)\s*[:=]|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|[a-z0-9_-]{28,})",proposta),
       "proposta")
    r=_one(b,"""SELECT q.caderno_id,q.posicao,q.pagina_pdf,q.erro_comum IS NULL,q.revisao_status,q.tipo_conteudo,
      sha_text(q.texto),sha_text(q.resolucao),sha_text(q.pacote_json),m.sha256,sha_blob(m.bytes),length(m.bytes),m.tipo,
      q.prova_fonte,q.folha_fonte,q.folha_definitiva,q.treino_ativo,q.pontuavel,q.publicado
      FROM raw_provao__questao q JOIN raw_provao__imagem m ON m.questao_id=q.id WHERE q.id=? AND m.asset_id=?""",(id,asset["id"]))
    exigir(tuple(r)==(c,pos,page,1,"privada_pendente","recorte_integral_texto_auxiliar",*h,asset["sha256"],asset["sha256"],asset["bytes"],"recorte_integral",
       o["prova_fonte"],o["folha_fonte"],0,0,0,0) and (o["prova_fonte"],o["folha_fonte"])==(pf["fonte_id"],sf["fonte_id"]) and
       _one(b,"SELECT count(*) FROM raw_provao__imagem WHERE questao_id=?",(id,))[0]==1,"preimage_raw")
    r1._no_reserva_pv(b,o)
    return (id,ah,qh,c,pos,page,proposta,post,*h,asset["sha256"],asset["bytes"],pf["sha256"],sf["sha256"],
            "SQL_NULL",0,"montada_privada",1,0,0,0,0,0,0,0)

def _math_access(a,id,i,row):
    z=i["accessibilityQAEvidence"];q=row["accessibility"]
    _shape(z,"type version payloadSha256 preimageSha256 authorSha256 qaSha256 result scope sameRecorteSha erroComumSidecarV3Absent newDidacticQAPending")
    _shape(q,"sidecar_sha256 tipo versao payload_sha256 preimage_sha256 autor_sha256 qa_sha256 resultado escopo same_asset_sha256")
    exigir(z["type"]=="transcricao_enunciado_opcoes" and type(z["version"]) is int and z["version"]==1 and z["result"]=="GO_SIDECAR_PRIVADO" and
       z["sameRecorteSha"] is True and z["erroComumSidecarV3Absent"] is True and z["newDidacticQAPending"] is True and
       q=={"sidecar_sha256":ACCESS_SHA,"tipo":z["type"],"versao":1,"payload_sha256":z["payloadSha256"],"preimage_sha256":z["preimageSha256"],
          "autor_sha256":z["authorSha256"],"qa_sha256":z["qaSha256"],"resultado":z["result"],"escopo":z["scope"],"same_asset_sha256":i["asset"]["sha256"]} and
       row["didactic_predecessor_sha256"]==PREVIOUS_SHA,"access_pino")
    data=_one(a,"""SELECT r.tipo,r.versao,r.payload_sha256,r.preimage_sha256,r.autor_sha256,r.qa_sha256,p.resultado,p.escopo,e.asset_sha256,e.asset_id,e.asset_bytes,e.pagina_pdf,
      r.slot,r.origem_id,r.direitos,r.qa_humana,r.acessibilidade_integral,r.folha_definitiva,r.publicavel,r.treino_ativo,r.pontuavel,r.publicado
      FROM representacao r JOIN parecer_transcricao p USING(id_ocorrencia,tipo,versao)
      JOIN evidencia_recorte e USING(id_ocorrencia,tipo,versao) WHERE r.id_ocorrencia=?""",(id,))
    asset=i["asset"]
    exigir(tuple(data)==(z["type"],1,z["payloadSha256"],z["preimageSha256"],z["authorSha256"],z["qaSha256"],z["result"],z["scope"],asset["sha256"],asset["id"],asset["bytes"],i["sourcePage"],
       "provao",id,0,0,0,0,0,0,0,0),"access_join")
    return (id,ACCESS_SHA,3,z["type"],1,z["payloadSha256"],z["preimageSha256"],z["authorSha256"],z["qaSha256"],z["result"],z["scope"],asset["sha256"],asset["bytes"],i["sourcePage"],1)

def _math(b,a,old,d,ah,doc):
    au,q,qh,alen=doc;wantqh,c,serie,ap,apf,positions,ex=MATH[ah];n=len(positions)
    exigir(qh==wantqh and au["schema"]=="prepara.provao.erro-comum-autoral-cas/1" and q["schema"]==v5.QA2,"math_schema")
    _bases(au);ident=au["identidade"];_identity(ident,c,2024,serie,2,ap,apf,"Matemática")
    exigir(q["identity"]==ident and q["input"]["sha"]==ah and q["input"]["bytes"]==alen and
       sorted(v["sha256"] for v in q["bases"])==sorted((BASE_SHA,ORIGEM_SHA)),"math_qa_identity")
    _n(au["controles"],"propostas idsUnicos recortesSHAConfirmados recortesInspecionados preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricao solucoesExistentes accessibilityQAAntes accessibilityEvidenciaRecorteExata ausentesErroComumV3",n)
    _true(au["controles"],"semChaveOuResultadoNaProposta basesInalteradas")
    _zero(au["controles"],"aplicadas gatesAlterados provaFolhaReabertas")
    _n(q["results"],"total go",n);_n(q["results"],"controls",18*n);_zero(q["results"],"hold failures applied released priorReservesReopened")
    _false(q["gates"],"aplicado qa_humana direitos folha_definitiva ativo pontuavel publicado");_zero(q["gates"],"delta_historico")
    x=au["sidecars"];y=q["sidecars"]
    exigir(x["accessibilityV3"]["sha256"]==ACCESS_SHA and x["accessibilityV3"]["generation"]==3 and
      x["didacticV3"]["sha256"]==PREVIOUS_SHA and x["didacticV3"]["existingApproved"]==87 and x["sourceBytesUntouched"] is True and
      y["accessibility"]=={"sha256":ACCESS_SHA,"total":72,"provMath":24} and y["didactic"]["sha256"]==PREVIOUS_SHA and y["didactic"]["total"]==87
      and y["metaFailures"]==0,"math_sidecars")
    if n in (9,6):
        exigir(y["didactic"]["overlapNew15"]==0 and y["siblingsDistinct"]==15 and y["totalMetaControlsAcrossSiblings"]==145,"math_siblings")
    else:
        exigir(y["didactic"]["overlapNew7"]==0 and y["distinctWithPrev15"]==22 and y["totalMetaControls"]==72,"math_siblings")
    _n(au["exclusoes"],"selecionadas",n);_n(au["exclusoes"],"nominaisMatematicaGOAccessSemErroComum",n+len(ex))
    exigir(tuple(sorted(au["exclusoes"]["naoSelecionadas"]))==ex,"math_exclusoes")
    items=_unique(au["items"],"id",n);rows=_unique(q["rows"],"id",n)
    exigir(set(items)==set(rows)=={f"{c}-q{p:02d}" for p in positions},"math_ids")
    pf,sf=_source_pair(b,au,ident);_receipt(d,ah,qh,v5.QA2,[(c,n)],"matematica_acessibilidade")
    for id,i in items.items():
        r=rows[id];h=i["bindings"];ass=i["asset"]
        exigir(r["asset_sha256"]==ass["sha256"] and r["preimage"]=="SQL_NULL" and r["preimage_text_sha256"]==h["sourceTextSha256"] and
         r["preimage_resolution_sha256"]==h["existingResolutionSha256"] and r["preimage_pack_sha256"]==h["originPackSha256"] and
         r["proposal_sha256"]==i["cas"]["proposedSha256"] and r["parecer"]=="GO_CAS_PRIVADO_ERRO_COMUM","math_qa_row")
        _shape(r["checks"],MATH_CHECKS);_true(r["checks"],MATH_CHECKS)
        exigir(_one(old,"SELECT count(*) FROM complemento_erro_comum WHERE id=?",(id,))[0]==0,"math_predecessor")
        vals=_base_item(b,i,ident,positions,pf,sf,ah,qh,False)
        link=_math_access(a,id,i,r)
        d.execute(INSERT_COMP,vals)
        d.execute("INSERT INTO vinculo_acessibilidade VALUES("+",".join("?" for _ in link)+")",link)

def _physics(b,a,old,d,doc):
    au,q,qh,_=doc;ah=FIS_AUTOR
    exigir(qh==FIS_QA and au["schema"]==FIS_AUT_SCHEMA and q["schema"]==FIS_SCHEMA,"fis_schema")
    _bases(au)
    exigir(q["sourcePino"]["sha256"]==ah and q["bases"]==au["bases"] and
         q["sidecarAnterior"]["sha256"]==PREVIOUS_SHA and q["sidecarAnterior"]["existentes"]==87 and q["sidecarAnterior"]["overlap"]==0,"fis_pin")
    _n(au["controles"],"selecionadas idsUnicos deltaErrosComunsPretendido recortesSHAConfirmados recortesInspecionados preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricao solucoesExistentes disjuncao57Mais30",12)
    _n(au["controles"],"cadernos paresDocumentais",3);_n(au["controles"],"checagensFisicas checagensFisicasOk",96)
    _n(au["controles"],"controleTematicoApoio controleTematicoApoioOk",36)
    _true(au["controles"],"semChaveOuResultadoNaProposta basesInalteradas");_zero(au["controles"],"aplicadas gatesAlterados provaFolhaReabertas")
    _n(q["resultado"],"candidatas goCasPrivado recortesHash",12);_n(q["resultado"],"controles controlesOk",156)
    _n(q["resultado"],"recomputacoesNumericas",9);_n(q["resultado"],"inspecaoVisualIntegral",11);_n(q["resultado"],"inspecaoVisualParcialSuficiente",1)
    _zero(q["resultado"],"hold aplicadas");_true(q["gates"],"qaIndependenteDasRedacoes")
    _false(q["gates"],"qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado");_zero(q["gates"],"deltaHistorico")
    ls=au["lotes"];exigir(type(ls) is list and len(ls)==3,"fis_lotes")
    books={l["identidade"]["cadernoId"]:l for l in ls}
    exigir(set(books)==set(FIS),"fis_books")
    qids=q["identidades"];exigir(type(qids)is list and len(qids)==3,"fis_identidades")
    exigir({x["cadernoId"]:x for x in qids}=={c:l["identidade"] for c,l in books.items()},"fis_identity")
    metadata=q["sourceMetadata"];exigir(type(metadata)is list and len(metadata)==6,"fis_source_meta")
    ms=_unique(metadata,"fonte_id",6)
    rows=_unique(q["items"],"id",12);exigir(set(rows)==FIS_IDS,"fis_ids")
    _receipt(d,ah,qh,FIS_SCHEMA,[(c,4) for c in FIS],"fisica_multi_caderno")
    seen=set();seen_sources=set()
    for c,(year,serie,ap,apf,positions) in FIS.items():
        l=books[c];ident=l["identidade"];_identity(ident,c,year,serie,1,ap,apf,"Física")
        pf,sf=_source_pair(b,l,ident)
        for f in (pf,sf):
            fid=f["fonte_id"];exigir(fid in ms and fid not in seen_sources,"fis_own_source")
            seen_sources.add(fid);r=ms[fid]
            fields="fonte_id edicao aplicacao serie dia papel sha256 tamanho_bytes paginas custodia_verificada definitiva".split()
            exigir(all(r[k]==f[k] for k in fields) and r["shaFisicoReconferido"] is False and r["definitiva"] is False and r["custodia_verificada"] is True,"fis_metadata")
        items=_unique(l["items"],"id",4)
        exigir(set(items)=={f"{c}-q{p:02d}" for p in positions},"fis_child_ids")
        for id,i in items.items():
            exigir(id not in seen,"fis_duplicado");seen.add(id);r=rows[id];h=i["bindings"];asset=i["asset"]
            exigir(r["cadernoId"]==c and r["posicao"]==i["posicao"] and r["estado"]=="GO_CAS_PRIVADO" and r["applied"] is False and
             r["preimage"]=={"type":"sql_null","value":None,"unificadoTemErroComum":0} and type(r["preimage"]["unificadoTemErroComum"]) is int and
             r["postimageSha256"]==i["cas"]["proposedSha256"] and
             r["bindings"]=={"sourceTextSha256":h["sourceTextSha256"],"existingResolutionSha256":h["existingResolutionSha256"],"originPackSha256":h["originPackSha256"],
             "assetSha256":asset["sha256"],"assetBytes":asset["bytes"]} and type(r["bindings"]["assetBytes"])is int,"fis_qa_row")
            _shape(r["checks"],FIS_CHECKS);_true(r["checks"],FIS_CHECKS)
            exigir(_one(old,"SELECT count(*) FROM complemento_erro_comum WHERE id=?",(id,))[0]==0 and
                  _one(a,"SELECT count(*) FROM representacao WHERE id_ocorrencia=?",(id,))[0]==0,"fis_disjuncao")
            vals=_base_item(b,i,ident,positions,pf,sf,ah,qh,True)
            d.execute(INSERT_COMP,vals)
            d.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum",
                       "parcial_suficiente_erro_comum" if id==PARTIAL else "integral_recorte",int(id in RESSALVAS)))
    exigir(seen==FIS_IDS and seen_sources==set(ms),"fis_particao")

def _readback(d,old,access,old_ids):
    # All gates, FK, per-parent/per-child sums, exact type intersections,
    # predecessor whitelist equality, and each postimage SHA.
    tables={"manifesto","recebimento","lote","complemento_erro_comum","vinculo_acessibilidade","escopo_fisica"}
    r1._tables(d,tables)
    exigir(tuple(_one(d,"SELECT count(*),count(DISTINCT id),sum(qa_independente_erro_comum),sum(aplicado_base+qa_humana+direitos_independentes+folha_definitiva+treino_ativo+pontuavel+publicado),sum(sha_text(erro_comum)<>proposta_sha256) FROM complemento_erro_comum"))==(121,121,121,0,0),"count_post")
    exigir(tuple(_one(d,"SELECT count(*),sum(qtde_lotes),sum(qtde_itens) FROM recebimento"))==(10,12,121) and
       tuple(_one(d,"SELECT count(*),sum(quantidade) FROM lote"))==(12,121),"lotes_post")
    exigir(not d.execute("""SELECT 1 FROM recebimento p LEFT JOIN lote l ON p.autor_sha256=l.autor_sha256 AND p.qa_sha256=l.qa_sha256 AND p.qa_schema=l.qa_schema
       GROUP BY p.autor_sha256 HAVING count(l.caderno_id)<>p.qtde_lotes OR sum(l.quantidade)<>p.qtde_itens LIMIT 1""").fetchone()
       and not d.execute("""SELECT 1 FROM lote l LEFT JOIN complemento_erro_comum c ON c.autor_sha256=l.autor_sha256 AND c.qa_sha256=l.qa_sha256 AND c.caderno_id=l.caderno_id
       GROUP BY l.autor_sha256,l.qa_sha256,l.caderno_id HAVING count(c.id)<>l.quantidade LIMIT 1""").fetchone(),"por_lote")
    # Independent exact whitelist of all parents/children, not aggregate pass.
    expected={h:(q,qs,n,1,"legado_caderno") for h,(q,c,n,qs) in v5.TRUSTED_LOTES.items()}
    expected.update({h:(x[0],v5.QA2,len(x[5]),1,"matematica_acessibilidade") for h,x in MATH.items()})
    expected[FIS_AUTOR]=(FIS_QA,FIS_SCHEMA,12,3,"fisica_multi_caderno")
    exigir({r[0]:(r[1],r[2],r[4],r[3],r[5]) for r in d.execute("SELECT * FROM recebimento")}==expected,"parent_pins")
    children={(h,q,c):(qs,n) for h,(q,c,n,qs) in v5.TRUSTED_LOTES.items()}
    children.update({(h,x[0],x[1]):(v5.QA2,len(x[5])) for h,x in MATH.items()})
    children.update({(FIS_AUTOR,FIS_QA,c):(FIS_SCHEMA,4) for c in FIS})
    exigir({(r[0],r[1],r[3]):(r[2],r[4]) for r in d.execute("SELECT * FROM lote")}==children,"child_pins")
    oldmanifest=tuple(_one(old,"SELECT "+",".join(MAN_COLS)+" FROM manifesto"))
    newmanifest=tuple(_one(d,"SELECT "+",".join(MAN_COLS)+" FROM manifesto"))
    exigir(oldmanifest[1]=="prepara-erro-comum-privado-sidecar-v1" and newmanifest[1]==SCHEMA and oldmanifest[:1]+oldmanifest[2:]==newmanifest[:1]+newmanifest[2:] and
      tuple(_one(d,"SELECT geracao,anterior_sha256,acesso_origem_sha256,acesso_origem_geracao FROM manifesto"))==(4,PREVIOUS_SHA,ACCESS_SHA,3),"manifest_transition")
    for row in old.execute("SELECT "+",".join(LOTE_COLS)+" FROM lote"):
        exigir(tuple(row)==tuple(_one(d,"SELECT "+",".join(LOTE_COLS)+" FROM lote WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(row[0],row[1],row[3]))),"old_lote_drift")
    for row in old.execute("SELECT "+",".join(COLS)+" FROM complemento_erro_comum"):
        exigir(tuple(row)==tuple(_one(d,"SELECT "+",".join(COLS)+" FROM complemento_erro_comum WHERE id=?",(row[0],))),"old_comp_drift")
    math=set(x[0] for x in d.execute("SELECT id FROM vinculo_acessibilidade"));phys=set(x[0] for x in d.execute("SELECT id FROM escopo_fisica"))
    ids=set(x[0] for x in d.execute("SELECT id FROM complemento_erro_comum"));A=set(x[0] for x in access.execute("SELECT id_ocorrencia FROM representacao"))
    exigir(math==MATH_IDS and phys==FIS_IDS and ids==old_ids|math|phys and len(old_ids)==87 and
       not (old_ids&(math|phys)) and not math&phys and ids&A==math and len(A)==72,"intersecao")
    # Per-ID auxiliary evidence is not satisfied by the total alone.
    for r in d.execute("SELECT id,acesso_origem_sha256,acesso_origem_geracao,tipo,versao,payload_sha256,preimage_sha256,autor_acesso_sha256,qa_acesso_sha256,resultado,escopo,asset_sha256,asset_bytes,pagina_pdf,qa_didatica_distinta FROM vinculo_acessibilidade"):
        id=r[0]
        z=_one(access,"""SELECT r.tipo,r.versao,r.payload_sha256,r.preimage_sha256,r.autor_sha256,r.qa_sha256,p.resultado,p.escopo,e.asset_sha256,e.asset_bytes,e.pagina_pdf
         FROM representacao r JOIN parecer_transcricao p USING(id_ocorrencia,tipo,versao) JOIN evidencia_recorte e USING(id_ocorrencia,tipo,versao) WHERE r.id_ocorrencia=?""",(id,))
        exigir(tuple(r[1:])==(ACCESS_SHA,3,*tuple(z),1) and
          tuple(_one(d,"SELECT asset_sha256,asset_bytes,pagina_pdf FROM complemento_erro_comum WHERE id=?",(id,)))==tuple(r[11:14]),"vinculo_readback")
    for id,esc,visual,ress,gate in d.execute("SELECT * FROM escopo_fisica"):
        exigir((esc,visual,ress,gate)==("somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id==PARTIAL else "integral_recorte",int(id in RESSALVAS),0),"fis_escopo")
    return len(ids&A),len(ids|A)

def construir(base,acessibilidade,anterior,pares):
    _sel(pares); docs=_docs(pares)
    cs=[];checks=[];d=None
    try:
        for p,(h,n) in zip((base,acessibilidade,anterior),r3.PINS_V3):
            c,check=r1._open(p,h,n);cs.append(c);checks.append(check)
        b,a,old=cs
        # Exact predecessor and access snapshots; rechecks raw CAS of all 87
        # old complements and access evidence, without repeating old JSON pins.
        res=r3._validar_v3(b,a,old)
        exigir(res["erros_comuns_complementares"]==87 and res["representacoes"]==72 and res["intersecao_ids"]==0,"predecessor")
        for f in checks:f()
        d=_init();d.execute("BEGIN IMMEDIATE");_manifesto(d);old_ids=_copy_old(d,old)
        for ah in MATH:_math(b,a,old,d,ah,docs[ah])
        _physics(b,a,old,d,docs[FIS_AUTOR])
        overlap,union=_readback(d,old,a,old_ids)
        for f in checks:f()
        d.commit();blob=d.serialize()
        check=sqlite3.connect(":memory:")
        try:
            check.deserialize(blob);check.execute("PRAGMA foreign_keys=ON");check.execute("PRAGMA query_only=ON");check.execute("PRAGMA trusted_schema=OFF")
            check.create_function("sha_text",1,r1._shat,deterministic=True)
            exigir(_readback(check,old,a,old_ids)==(overlap,union),"deserialize")
        finally:check.close()
        for f in checks:f()
        return blob,{"schema":SCHEMA,"geracao":4,"base_sha256":BASE_SHA,"anterior_sha256":PREVIOUS_SHA,"acesso_origem_sha256":ACCESS_SHA,
          "recebimentos":10,"lotes":12,"complementos":121,"anteriores_preservados":87,"novos":34,"vinculos_acessibilidade":22,"escopos_fisica":12,
          "intersecao_com_acesso72":overlap,"uniao_com_acesso72":union,"sha256":sha(blob),"bytes":len(blob),"aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}
    finally:
        if d is not None:d.close()
        for c in cs:c.close()
def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("--base",required=True);ap.add_argument("--acessibilidade",required=True);ap.add_argument("--anterior",required=True)
    ap.add_argument("--par",nargs=4,action="append",required=True,metavar=("AUTOR_JSON","AUTOR_SHA256","QA_JSON","QA_SHA256"))
    out=ap.add_mutually_exclusive_group(required=True);out.add_argument("--saida");out.add_argument("--somente-verificar",action="store_true")
    args=ap.parse_args()
    try:
        _sel(args.par)
        pares=[(v5._ler_pino(a),ah,v5._ler_pino(q),qh) for a,ah,q,qh in args.par]
        blob,res=construir(args.base,args.acessibilidade,args.anterior,pares)
        if args.saida:v5.escrever_novo(args.saida,blob)
        res["arquivo_criado"]=bool(args.saida);print(json.dumps(res,sort_keys=True))
    except Exception as ex:
        print(json.dumps({"situacao":"recusado","codigo":str(ex) if type(ex) is _rec else "falha_validacao_ou_io"}))
        raise SystemExit(1)
if __name__=="__main__":main()
