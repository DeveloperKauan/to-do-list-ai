"""Private offline materializer V9, schema v4 generation7, 228+23=251.
Exact three approved receipts and plans; no source reopens, raw question export,
application to base, API, authorization, access/score/publication, or overwrite.
"""
import argparse
import json
import sqlite3
import materializar_erro_comum_v5 as v5
import materializar_erro_comum_v6 as v6
import materializar_erro_comum_v7 as v7
import materializar_erro_comum_v8 as v8
import consulta_complementos_privados as r1
import consulta_complementos_privados_v4 as r4
import consulta_complementos_privados_v5 as r5
import consulta_complementos_privados_v6 as r6

BASE_SHA=v8.BASE_SHA;ORIGEM_SHA=v8.ORIGEM_SHA
SCHEMA="prepara-erro-comum-privado-sidecar-v4"
PREVIOUS_SHA=r6.ERRO_SHA_V6
ACCESS_COMPARE=r6.ACESS_SHA_V6
ACCESS_ORIGIN=v8.ACCESS_ORIGIN
PLAN_BASE_SHA="4ab6c6ed1b389a51171c450a0dde2a54bbeb1be17e2523b97e0e7b401334ecc8"
PLAN_OVERLAY_SHA="3a5357dc05bc587b82641d4ae0ddc1e774126c4115dee9fba2a317e273926d6a"
PLAN_ANCHOR_SHA="9c3dbca45fca5e59df40393d7b1ac17b5461c2f69efc766f1f3ca9311367fd90"
FINGERPRINTS={"old":r6.ERRO_ID_SHA,"new19":"88c63ffd77c466459b9fd68577db185b59c4e221b54cab3c1a07fca6ceefd1e1",
  "new4":"6084e03503f68947842573e2090137c3649c6b3b3af215b1868f8aedd0545854","total247":"ea28d2fe28042bde26721859a2a5000d0cee340ce79cc48cb98cc0543e87209b",
  "total":"80b48d6c7c42e2013116342f16b324e3c401968ce6b58a3895e43bc201def09a","access":r6.ACCESS_ID_SHA}
SPEC={
 "5e203a66b150c2a704a19abc0e8aa76a5bfcf9cf0534cbaf62622791f5d79bc3":("9cb7f5ff29c7780ee1f6b2f242daad1550818bcfb871c946a2d697e18df1aa1a","hist1","historia_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-historia/1","prepara.qa_independente.erro_comum.provao.multi_caderno_historia.v1",43308,20531,130,{
  "provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012":(2023,1,2,"reaplicacao","reaplicacao","História",[28]),
  "provao-sp-2024-seed2405-serie1-extra-v1-d2-c161":(2024,1,2,"extra","reaplicacao","História",[22]),
  "provao-sp-2024-seed2405-serie3-extra-v1-d2-c361":(2024,3,2,"extra","reaplicacao","História",[19]),
  "provao-sp-2025-seed2503-serie1-principal-v1-d2-c151":(2025,1,2,"principal","principal","História",[20,21,22]),
  "provao-sp-2026-seed2602-serie1-extra-v1-d2-c161":(2026,1,2,"extra","reaplicacao","História",[26,23]),
  "provao-sp-2026-seed2602-serie2-extra-v1-d2-c261":(2026,2,2,"extra","reaplicacao","História",[19,25]),
 }),
 "e529f0611385a70b2b20d62264b77a6344335355201791ca018049318ec68844":("6816163e668556cfecd003757805f3e72a72d9ea1a997fc9788b6bc88fb250da","english1","ingles_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-ingles/1","prepara.qa_independente.erro_comum.provao.multi_caderno_ingles.v1",31698,26644,126,{
  "provao-sp-2025-seed2503-serie1-principal-v1-d1-c101":(2025,1,1,"principal","principal","Inglês",[23,24]),
  "provao-sp-2025-seed2503-serie2-extra-v1-d1-c211":(2025,2,1,"extra","reaplicacao","Inglês",[22]),
  "provao-sp-2026-seed2602-serie3-extra-v1-d1-c311":(2026,3,1,"extra","reaplicacao","Inglês",[19,20]),
  "provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011":(2023,1,1,"reaplicacao","reaplicacao","Língua Inglesa",[22]),
  "provao-sp-2023-seed2303-serie2-primeira-v1-d1-c013":(2023,2,1,"principal","principal","Língua Inglesa",[21,23]),
  "provao-sp-2024-seed2405-serie3-principal-v1-d1-c301":(2024,3,1,"principal","principal","Língua Inglesa",[23]),
 }),
 "b44326acefa0c62f8595a3ffd8fa3c46d29ad17079bdd41566a3435f722aada4":("17037ab0ee6af28660db33d6b1c614ca7b44dd46913da195aeff80dc37e5a01f","historia2","historia_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-historia/1","prepara.qa_independente.erro_comum.provao.multi_caderno_historia.v1",22586,10991,52,{
  "provao-sp-2024-seed2405-serie2-principal-v1-d2-c251":(2024,2,2,"principal","principal","História",[20,23]),
  "provao-sp-2025-seed2503-serie2-principal-v1-d2-c251":(2025,2,2,"principal","principal","História",[25]),
  "provao-sp-2026-seed2602-serie2-extra-v1-d2-c261":(2026,2,2,"extra","reaplicacao","História",[24]),
 }),
}
PAIRS={h:x[0] for h,x in SPEC.items()}
NEW_IDS=frozenset(f"{c}-q{p:02d}" for *_,books in SPEC.values() for c,s in books.items() for p in s[6])
NEW4=frozenset(f"{c}-q{p:02d}" for _,lab,*_,books in SPEC.values() if lab=="historia2" for c,s in books.items() for p in s[6])
NEW19=NEW_IDS-NEW4
NEW_DISC={f"{c}-q{p:02d}":s[5] for *_,books in SPEC.values() for c,s in books.items() for p in s[6]}
COLS=v8.COLS;KEYS=v8.KEYS
MAN_OLD=v8.MAN_COLS;MAN_COLS=MAN_OLD+("plano_base_sha256","plano_overlay_sha256")
OLD_COUNTS=v8.NEW_COUNTS
NEW_COUNTS={"recebimento":24,"lote":82,"complemento_erro_comum":251,"vinculo_acessibilidade":34,"escopo_fisica":45,"escopo_didatico":72}
exigir=v5.exigir;_shape=v6._shape;_one=v5._uma;_n=v5._n;_zero=v5._zero;_true=v5._true;_false=v5._false;_unique=v6._unique
sha=v5.sha;shat=v5.sha_text;hexsha=v5.sha_ok;INSERT_COMP=v6.INSERT_COMP

# Fixed DDL from reviewed v8, never supplied by DB or by an author. Only
# manifest, receipt profile and non-Physics scope broaden to exact new values.
DDL=v8.DDL.replace("CHECK(schema='prepara-erro-comum-privado-sidecar-v3')","CHECK(schema='prepara-erro-comum-privado-sidecar-v4')",1)
DDL=DDL.replace("geracao INTEGER NOT NULL CHECK(geracao=6)","geracao INTEGER NOT NULL CHECK(geracao=7)",1)
DDL=DDL.replace("acesso_comparacao_sha256 TEXT NOT NULL CHECK(acesso_comparacao_sha256='"+v8.ACCESS_COMPARE+"')",
       "acesso_comparacao_sha256 TEXT NOT NULL CHECK(acesso_comparacao_sha256='"+ACCESS_COMPARE+"')",1)
DDL=DDL.replace("acesso_comparacao_geracao INTEGER NOT NULL CHECK(acesso_comparacao_geracao=5)","acesso_comparacao_geracao INTEGER NOT NULL CHECK(acesso_comparacao_geracao=6)",1)
DDL=DDL.replace("plano_metadata_sha256 TEXT NOT NULL CHECK(plano_metadata_sha256='"+v8.PLAN_SHA+"')\n);",
   "plano_metadata_sha256 TEXT NOT NULL CHECK(plano_metadata_sha256='"+PLAN_ANCHOR_SHA+"'),\n plano_base_sha256 TEXT NOT NULL CHECK(plano_base_sha256='"+PLAN_BASE_SHA+"'),\n plano_overlay_sha256 TEXT NOT NULL CHECK(plano_overlay_sha256='"+PLAN_OVERLAY_SHA+"')\n);",1)
DDL=DDL.replace("'filosofia_sociologia_multi_caderno'))","'filosofia_sociologia_multi_caderno','historia_multi_caderno','ingles_multi_caderno'))",1)
DDL=DDL.replace("'Geografia','Filosofia','Sociologia')),\n qa_escopo","'Geografia','Filosofia','Sociologia','História','Inglês','Língua Inglesa')),\n qa_escopo",1)
DDL=DDL.replace("origem_inspecao='qa_lote_integral_recorte')),","origem_inspecao='qa_lote_integral_recorte')\n   OR (disciplina='História' AND inspecao_recorte='integral_recorte' AND origem_inspecao='qa_item_historia_integral')\n   OR (disciplina IN('Inglês','Língua Inglesa') AND inspecao_recorte='integral_recorte' AND origem_inspecao='qa_item_ingles_integral_somente_redacao')),",1)

def _init():
    d=sqlite3.connect(":memory:");d.execute("PRAGMA foreign_keys=ON");d.execute("PRAGMA trusted_schema=OFF")
    d.create_function("sha_text",1,r1._shat,deterministic=True);d.executescript(DDL);return d
def _manifesto(d):
    d.execute("INSERT INTO manifesto VALUES(1,?,?,?,'complemento_didatico_privado_offline',0,0,0,0,0,0,7,?,?,4,?,6,?,?,?)",
        (SCHEMA,BASE_SHA,ORIGEM_SHA,PREVIOUS_SHA,ACCESS_ORIGIN,ACCESS_COMPARE,PLAN_ANCHOR_SHA,PLAN_BASE_SHA,PLAN_OVERLAY_SHA))
def _insert_rows(d,t,rows):v8._insert_rows(d,t,rows)
def _finger(ids):return shat("\n".join(sorted(ids)))
def _copy_old(d,old):
    ref=v8._init()
    try:
        r1._tables(old,("manifesto",*COLS))
        for t,cols in {"manifesto":MAN_OLD,**COLS}.items():
            exigir(tuple(x[1] for x in old.execute("PRAGMA table_xinfo("+t+")"))==cols and
             _one(old,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0]==_one(ref,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0],"ddl_predecessor")
        for t,cols in COLS.items():
            rows=list(old.execute("SELECT "+",".join(cols)+" FROM "+t))
            exigir(len(rows)==OLD_COUNTS[t],"contagem_predecessor");_insert_rows(d,t,rows)
    finally:ref.close()
    ids=frozenset(r[0] for r in old.execute("SELECT id FROM complemento_erro_comum"))
    exigir(len(ids)==228 and _finger(ids)==FINGERPRINTS["old"] and not ids&NEW_IDS,"ids_predecessor");return ids
def _select(pairs,base_sha,overlay_sha,anchor_sha):
    exigir((base_sha,overlay_sha,anchor_sha)==(PLAN_BASE_SHA,PLAN_OVERLAY_SHA,PLAN_ANCHOR_SHA) and type(pairs) in (tuple,list) and len(pairs)==3,"tres_pares_planos")
    seen=set()
    for p in pairs:
        exigir(type(p) in (tuple,list) and len(p)==4,"par_shape")
        _,ah,_,qh=p;exigir(hexsha(ah) and hexsha(qh) and PAIRS.get(ah)==qh and ah not in seen,"par_nao_selado");seen.add(ah)
    exigir(seen==set(PAIRS),"pares_incompletos")
def _plan_item(x,ah,overlay):
    qh,lab,profile,asc,qsc,ab,qb,checks,books=SPEC[ah]
    author=x["author"];qa=x["qa"];fchildren=x["children" if overlay else "childrenMetadata"]
    exigir((author["sha256"],qa["sha256"],x["label"],x["perfil" if overlay else "profile"],author["schema"],qa["schema"],author["bytes"],qa["bytes"],qa["checksDeclarados52" if overlay else "controles_declarados"])==
      (ah,qh,lab,profile,asc,qsc,ab,qb,checks),"plano_par")
    exigir(type(fchildren) is list and len(fchildren)==len(books),"plano_children")
    seen=set()
    for f in fchildren:
        i=f["identidade"];c=i["cadernoId"];exigir(c in books and c not in seen,"plano_child");seen.add(c)
        year,serie,day,ap,apf,disc,positions=books[c];v6._identity(i,c,year,serie,day,ap,apf,disc)
        ids={f"{c}-q{p:02d}" for p in positions};exigir(len(f["ids"])==len(ids) and set(f["ids"])==ids,"plano_ids")
    exigir(seen==set(books),"plano_child_set")
    return set(f"{c}-q{p:02d}" for c,s in books.items() for p in s[6])
def _plans(base,overlay,anchor):
    exigir(base["status"]=="PLANO_CONDICIONAL_247_NAO_MATERIALIZADO" and overlay["status"]=="PLANO_CONDICIONAL_251_NAO_MATERIALIZADO" and
       anchor["status"]=="PRECONDICOES_FISICAS_228_E_ACCESS158_GO_AGUARDA_READER_V6_MATERIALIZADOR251","planos_estado")
    z=base["predecessorEsperado"];exigir(z["planSha256"]==v8.PLAN_SHA and z["expectedIds228"]==228 and z["expectedIdsFingerprint"]==FINGERPRINTS["old"] and
      z["physical228Sha256"] is None and z["materializado"] is False,"plano_historico")
    exigir(base["bases"]=={"origemV30Sha256":ORIGEM_SHA,"unificadoV1Sha256":BASE_SHA},"plano_bases")
    z=base["fingerprints"];exigir(z["novos19"]==FINGERPRINTS["new19"] and z["uniao247"]==FINGERPRINTS["total247"] and z["intersecaoNovos19Com228"]==z["intersecaoEntreNovos"]==0,"plano_fingerprint")
    exigir(len(NEW19)==19 and len(NEW4)==4 and len(NEW_IDS)==23 and _finger(NEW19)==FINGERPRINTS["new19"] and _finger(NEW4)==FINGERPRINTS["new4"],"spec")
    sl=base["lotes"];exigir(type(sl) is list and len(sl)==2,"plano_lotes");seen=set();a=set()
    for x in sl:
        ah=x["author"]["sha256"];exigir(ah in SPEC and ah not in seen and SPEC[ah][1]!="historia2","plano_autor");seen.add(ah);a|=_plan_item(x,ah,False)
    exigir(a==NEW19,"plano19")
    x=overlay["novoLote"];ah=x["author"]["sha256"];exigir(ah in SPEC and ah not in seen and SPEC[ah][1]=="historia2","plano_overlay")
    exigir(_plan_item(x,ah,True)==NEW4 and overlay["anterior"]["sha256"]==PLAN_BASE_SHA and overlay["anterior"]["fingerprint247"]==FINGERPRINTS["total247"],"plano4")
    z=overlay["disjuncao"];exigir(z["novos4Intersecao247"]==0 and z["idsNovos4Sha256"]==FINGERPRINTS["new4"] and z["ids251Sha256"]==FINGERPRINTS["total"],"plano_total")
    exigir(overlay["bindingsBase"]=={"origem":ORIGEM_SHA,"unificado":BASE_SHA},"plano_overlay_bases")
    z=anchor["antecessoresPlano"];exigir(z["base247"]["sha256"]==PLAN_BASE_SHA and z["overlay251"]["sha256"]==PLAN_OVERLAY_SHA,"ancora_planos")
    e=anchor["didatico228"];ac=anchor["comparador158"];z=anchor["medicaoConjuntos"];t=anchor["planejado251"]
    exigir(e["sha256"]==PREVIOUS_SHA and e["bytes"]==438272 and e["geracao"]==6 and e["qa"]["sha256"]=="493e9e3cda017e2527f0db50ed760469649f2bae6a411076da67aa605e124400" and
      ac["sha256"]==ACCESS_COMPARE and ac["bytes"]==634880 and ac["geracao"]==6 and ac["idsSha256"]==FINGERPRINTS["access"] and ac["qa"]["sha256"]=="a4259003e6b176927c10784dc7c6106a75c51468651c3923eabdc518069fc01d" and ac["qa"]["parecer"]=="GO_FISICO_PRIVADO_ACCESS158","ancora_fisica")
    exigir(t["idsFingerprint"]==FINGERPRINTS["total"] and t["nominaisEsperados"]==251 and t["disjuntosFisicamente"] is True and
      z["intersecaoAccess158Com251"]==73 and z["uniaoAccess158Com251"]==336 and z["novos23IntersecaoAccess158"]==0 and z["formalLinks34"]==34 and z["novasLigacoesPermitidas"]==0 and
      len(z["idsCoexistenciasSemVinculo"])==39 and set(z["idsCoexistenciasSemVinculo"])==r6.COEXIST_IDS,"ancora_conjuntos")
    for p,k in ((base,"materializado"),(overlay,"materializado"),(anchor,"materializado251")):
        _false(p["gates"],k+" aplicadoBase qaHumana direitosIndependentes folhaDefinitiva acessibilidadeIntegral treinoAtivo pontuavel publicado");_zero(p["gates"],"deltaHistorico")
    f=anchor["manifestoFuturo"];exigir((f["acesso_origem_geracao"],f["acesso_origem_sha256"],f["acesso_comparacao_geracao"],f["acesso_comparacao_sha256"],f["anterior_sha256"])==(4,ACCESS_ORIGIN,6,ACCESS_COMPARE,PREVIOUS_SHA),"ancora_manifesto")
def _docs(pairs,plans):
    exigir(type(plans) in (tuple,list) and len(plans)==3,"planos")
    _select(pairs,*(p[1] for p in plans))
    _plans(*(v5.ler_json(b,h) for b,h in plans))
    docs={}
    for ab,ah,qb,qh in pairs:
        sp=SPEC[ah];exigir(len(ab)==sp[5] and len(qb)==sp[6],"pino_bytes")
        docs[ah]=(v5.ler_json(ab,ah),v5.ler_json(qb,qh))
    return docs

def _base_item_new(b,i,ident,positions,pf,sf,ah,qh):
    id=i["id"];pos=i["posicao"];page=i["sourcePage"];c=ident["cadernoId"]
    exigir(type(pos) is int and pos in positions and type(page) is int and 1<=page<=pf["paginas"] and
        id==i["canonicalId"]==f"{c}-q{pos:02d}" and i["cadernoId"]==c and
        i["proofSourceId"]==pf["fonte_id"] and i["sheetSourceId"]==sf["fonte_id"],"id_item")
    o=r1._target(b,id)
    exigir((o["slot"],o["exame"],o["edicao"],o["caderno_id"],o["serie"],o["dia"],o["aplicacao"],o["aplicacao_fonte"],
       o["posicao"],o["pagina_pdf"],o["idioma"],o["tipo_conteudo"],o["tem_texto"],o["tem_opcoes_texto"],o["tem_erro_comum"],o["tem_resolucao"],o["n_assets"])==
      ("provao","provao",ident["edicao"],c,ident["serie"],ident["dia"],ident["aplicacao"],ident["aplicacaoFonte"],
       pos,page,"en" if SPEC[ah][1]=="english1" else None,"recorte_integral_texto_auxiliar",0,0,0,1,1),"base_item")
    exigir(tuple(_one(b,"SELECT variante,disciplina FROM ocorrencia WHERE id=?",(id,)))==("V1",ident["disciplina"]) and
       all(o[k]==0 for k in ("n_contextos_materiais","n_recortes_contexto","n_contextos_documentais")),"perfil_base")
    k=i["bindings"];asset=i["asset"];cas=i["cas"];proposta=cas["proposed"];post=cas["proposedSha256"]
    h=(k["sourceTextSha256"],k["existingResolutionSha256"],k["originPackSha256"])
    exigir(k["originalState"]=="montada_privada" and k["originalRestriction"] is None and
       all(hexsha(x) for x in (*h,asset["sha256"],post)) and v5._nro(asset["bytes"]) and asset["visualInspecionado"] is True,"bindings")
    exigir(cas["field"]=="questao.erro_comum" and cas["applied"] is False and
       cas["originPreimage"]=={"type":"sql_null","value":None,"predicate":"erro_comum IS NULL"} and
       cas["unifiedPreimage"]=={"field":"raw_provao__questao.erro_comum","type":"sql_null","value":None,"temErroComum":0} and
       cas["hashEncoding"]==("UTF-8 SHA-256" if SPEC[ah][1]=="english1" else "UTF-8 text exact, no newline"),"cas_pre")
    # Discipline-specific author QA was checked before this shared CAS.
    # Never project a Chemistry/Biology/Geography flag into Physics/Math.
    exigir(r1._zero(o["qa_independente"]),"qa_base_diferente")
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

HIST_QA_CHECKS=v6.FIS_CHECKS.replace("ausenteSidecar87","ausenteSidecar121")
EN_QA_CHECKS="origemUnificadoExatos identidadeComposta estadoSemRestricao preimageSQLNull textoResolucaoPacoteSHA gatesZero propostaSHA ausenteSidecar176 fonteEPropriaFolha assetShaBytes estruturaRecorte inspecaoVisualIntegralSegura didaticaAntiSpoiler disjuncaoPlano228Retidas"
def _author_qa(au,q,ah):
    qh,lab,profile,asc,qsc,ab,qb,checks,books=SPEC[ah];n=sum(len(s[6]) for s in books.values())
    exigir(au["schema"]==asc and q["schema"]==qsc,"schemas");v6._bases(au)
    _n(au["controles"],"selecionadas idsUnicos recortesSHAConfirmados recortesInspecionados visuaisIntegrais preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricao solucoesExistentes ausentesSidecar121 ausentesSidecar176",n)
    _n(au["controles"],"cadernos paresDocumentais",len(books));_true(au["controles"],"semChaveOuResultadoNaProposta basesInalteradas")
    _zero(au["controles"],"aplicadas gatesAlterados provaFolhaReabertas")
    if lab=="english1":
        exigir(q["sourcePino"]["sha256"]==ah and q["sourcePino"]["bytes"]==ab and q["bases"]=={"origem":{"sha256":ORIGEM_SHA},"unificadoV1":{"sha256":BASE_SHA}},"qa_english_pino")
        _n(au["controles"],"checagensFisicas checagensFisicasOk",120);_n(au["controles"],"inglesSelecionadas",5);_n(au["controles"],"linguaInglesaSelecionadas",4)
        _n(q["resultado"],"candidatas goCasPrivado recortesHash inspecaoVisualIntegral redacaoDidatica disjuncaoPlano228Retidas qaQuestaoBasePermaneceZero",n)
        _n(q["resultado"],"controles controlesOk",checks);_n(q["resultado"],"fisicosMetadata",99);_n(q["resultado"],"inglesGO",5);_n(q["resultado"],"linguaInglesaGO",4);_n(q["resultado"],"triagensRetidasIntocadas",24)
        _zero(q["resultado"],"hold aplicadas");_true(q["gates"],"qaIndependenteDasRedacoes")
        _false(q["gates"],"qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado");_zero(q["gates"],"deltaHistorico")
        z=q["sidecarAnterior"];p=q["plano228"]
        exigir(z["sha256"]==r5.ERRO_SHA_V5 and z["count"]==176 and z["overlap"]==0 and p["sha256"]==v8.PLAN_SHA and p["novos"]==52 and p["overlap"]==0,"qa_english_historico")
    else:
        exigir(lab in ("hist1","historia2") and q["input"]["sha256"]==ah and q["bases"]==au["bases"] and q["previousEvidence"]==au["previousEvidence"],"qa_hist_pino")
        _n(au["controles"],"checagensFisicas checagensFisicasOk",10*n);_n(au["controles"],"conceituais",n)
        c=q["controls"];_n(c,"selected visualIntegral conceptual doubleNull assetAndTextResolutionPackBindings go",n)
        _n(c,"cadernos metadataPairs",len(books));_n(c,"metadataSourceRows",2*len(books));_n(c,"checks checksPass",checks)
        _zero(c,"priorSidecar121Overlap priorSidecar176Overlap planned228Overlap hold applied")
        _true(q["gates"],"qa_independente_redacao_privada");_false(q["gates"],"qa_humana direitos folha_definitiva acessibilidade_integral pontuavel treino_ativo publicado")
        _n(c,"triagensRetidasUntouched",9 if lab=="hist1" else 7);_n(c,"remainingMetadataOnlyUntouched",54 if lab=="hist1" else 43)
        z=q["previousEvidence"];p=q["planned228"]
        exigir(z["didacticPhysical"]["sha256"]==r4.ERRO_SHA_V4 and z["didacticPhysical"]["count"]==121 and z["didacticPhysical"]["overlap"]==0 and
          z["didacticAdditional"]["sha256"]==r5.ERRO_SHA_V5 and z["didacticAdditional"]["count"]==176 and z["didacticAdditional"]["overlap"]==0 and
          p["sha256"]==v8.PLAN_SHA and p["distinctFutureIds"]==52 and p["overlap"]==0 and p["materialized"] is False,"qa_hist_historico")
        if lab=="historia2":
            x=q["priorLote1"];_zero(c,"priorLote1Overlap");_n(c,"priorLote1RetidasUntouched",9)
            exigir(x["sha256"]=="5e203a66b150c2a704a19abc0e8aa76a5bfcf9cf0534cbaf62622791f5d79bc3" and x["qaSha256"]=="9cb7f5ff29c7780ee1f6b2f242daad1550818bcfb871c946a2d697e18df1aa1a" and x["proposals"]==10 and x["oldRetained"]==9 and x["overlap"]==x["retainedOverlap"]==0,"qa_hist1")
    return lab,n
def _item(i,r,lab,ident,pf,sf):
    exigir(i["id"]==r["id"] and i["asset"]["visualEscopo"]=="integral","item")
    if lab=="english1":
        ctrl=v7.FIS_CTRL+" absentDidacticSidecar87 absentDidacticSidecar121 absentDidacticSidecar176 priorRasterStructuralCoverage"
        qc="sourceRecorteHash lexicalConceptualCoherence priorOwnSheetCotejoEvidence semChave semResultado qaNovaRedacaoPendente"
        checks=EN_QA_CHECKS
        exigir(ident["disciplina"] in ("Inglês","Língua Inglesa") and r["disciplina"]==ident["disciplina"] and r["visualEscopo"]=="integral_privado_somente_redacao" and
          r["proofSha256"]==pf["sha256"] and r["sheetSha256"]==sf["sha256"],"qa_english_scope")
        origin="qa_item_ingles_integral_somente_redacao"
    else:
        exigir(lab in ("hist1","historia2"),"perfil")
        ctrl=v7.FIS_CTRL+" absentDidacticSidecar121 absentDidacticSidecar176"
        qc="sourceRecorteHash lexicalAndHistoryCoherence priorOwnSheetCotejoEvidence semChave semValorFinal qaNovaRedacaoPendente"
        checks=HIST_QA_CHECKS
        exigir(ident["disciplina"]=="História" and r["visualEscopo"]=="integral" and r["sourcePage"]==i["sourcePage"] and type(r["sourcePage"]) is int and
          r["proofSourceId"]==i["proofSourceId"]==pf["fonte_id"] and r["sheetSourceId"]==i["sheetSourceId"]==sf["fonte_id"] and
          r["ausenteSidecar176"] is True and r["ausentePlano228"] is True,"qa_hist_scope")
        origin="qa_item_historia_integral"
    _shape(i["controleFisico"],ctrl);_true(i["controleFisico"],ctrl)
    _shape(i["qc"],qc);_true(i["qc"],qc)
    v7._qa_bind_row(i,r,True,checks)
    return (i["id"],ident["disciplina"],"somente_redacao_erro_comum","integral_recorte",origin,0,0)

def _batch(b,a,old,d,ah,doc,seen_all):
    au,q=doc;qh,lab,perfil,asc,qsc,ab,qb,checks,books=SPEC[ah];label,n=_author_qa(au,q,ah)
    ls=au["lotes"];exigir(type(ls) is list and len(ls)==len(books),"filhos")
    children={l["identidade"]["cadernoId"]:l for l in ls};exigir(len(children)==len(books) and set(children)==set(books),"filhos_ids")
    if lab=="english1":
        qi=q["identidades"];exigir(type(qi) is list and len(qi)==len(books) and {z["cadernoId"]:z for z in qi}=={c:l["identidade"] for c,l in children.items()},"qa_identidades")
        md=_unique(q["sourceMetadata"],"fonte_id",2*len(books))
    else:
        # History QA binds each ID, source and page; it does NOT supply
        # a separate sourceMetadata array or an independent new PDF hash.
        # Source metadata are author custody + exact physical base joins.
        exigir("sourceMetadata" not in q and "identidades" not in q,"qa_hist_nao_inventar")
        md=None
    expected={f"{c}-q{p:02d}" for c,s in books.items() for p in s[6]}
    rows=_unique(q["items"],"id",n);exigir(set(rows)==expected and not expected&seen_all,"ids_qa")
    checks_count=sum(len(r["checks"]) for r in rows.values());exigir(checks_count==checks,"qa_checks")
    v6._receipt(d,ah,qh,qsc,[(c,len(s[6])) for c,s in books.items()],perfil)
    seen=set();sources=set()
    for c,(year,serie,day,ap,apf,disc,positions) in books.items():
        l=children[c];ident=l["identidade"];_shape(ident,"cadernoId edicao serie aplicacao aplicacaoFonte dia variante disciplina");v6._identity(ident,c,year,serie,day,ap,apf,disc)
        pf,sf=v6._source_pair(b,l,ident)
        for f in (pf,sf):
            fid=f["fonte_id"];exigir(fid not in sources and f["shaFisicoReconferido"] is False and f["definitiva"] is False and f["custodia_verificada"] is True,"source_metadata")
            sources.add(fid)
            if md is not None:exigir(fid in md,"source_qa");v7._source_qa(md[fid],f)
        items=_unique(l["items"],"id",len(positions));exigir(set(items)=={f"{c}-q{p:02d}" for p in positions},"filho_itens")
        for id,i in items.items():
            exigir(id not in seen and id not in seen_all and NEW_DISC[id]==disc,"id_duplicado");seen.add(id)
            scope=_item(i,rows[id],label,ident,pf,sf)
            exigir(_one(old,"SELECT count(*) FROM complemento_erro_comum WHERE id=?",(id,))[0]==0 and
              _one(a,"SELECT count(*) FROM representacao WHERE id_ocorrencia=?",(id,))[0]==0,"disjuncao_fisica")
            vals=_base_item_new(b,i,ident,positions,pf,sf,ah,qh);d.execute(INSERT_COMP,vals)
            d.execute("INSERT INTO escopo_didatico VALUES(?,?,?,?,?,?,?)",scope)
    exigir(seen==expected and len(sources)==2*len(books) and (md is None or sources==set(md)),"particao_lote")
    seen_all.update(seen);return checks_count
def _expected_scope(id,disc):
    exigir(id in NEW_IDS and NEW_DISC[id]==disc,"escopo_id")
    return (disc,"somente_redacao_erro_comum","integral_recorte","qa_item_historia_integral" if disc=="História" else "qa_item_ingles_integral_somente_redacao",0,0)
def _readback(d,old,access,old_ids):
    r1._tables(d,("manifesto",*COLS))
    for t,n in NEW_COUNTS.items():exigir(_one(d,"SELECT count(*) FROM "+t)[0]==n,"contagem")
    exigir(tuple(_one(d,"SELECT count(*),count(DISTINCT id),sum(qa_independente_erro_comum),sum(aplicado_base+qa_humana+direitos_independentes+folha_definitiva+treino_ativo+pontuavel+publicado),sum(sha_text(erro_comum)<>proposta_sha256) FROM complemento_erro_comum"))==(251,251,251,0,0),"gates_post")
    exigir(tuple(_one(d,"SELECT sum(qtde_lotes),sum(qtde_itens) FROM recebimento"))==(82,251) and tuple(_one(d,"SELECT sum(quantidade),count(DISTINCT caderno_id) FROM lote"))==(251,22),"lotes_post")
    exigir(not d.execute("""SELECT 1 FROM recebimento p LEFT JOIN lote l ON p.autor_sha256=l.autor_sha256 AND p.qa_sha256=l.qa_sha256 AND p.qa_schema=l.qa_schema
       GROUP BY p.autor_sha256 HAVING count(l.caderno_id)<>p.qtde_lotes OR sum(l.quantidade)<>p.qtde_itens LIMIT 1""").fetchone() and
      not d.execute("""SELECT 1 FROM lote l LEFT JOIN complemento_erro_comum c ON c.autor_sha256=l.autor_sha256 AND c.qa_sha256=l.qa_sha256 AND c.caderno_id=l.caderno_id
       GROUP BY l.autor_sha256,l.qa_sha256,l.caderno_id HAVING count(c.id)<>l.quantidade LIMIT 1""").fetchone(),"por_lote")
    prior=tuple(_one(old,"SELECT "+",".join(MAN_OLD)+" FROM manifesto"));new=tuple(_one(d,"SELECT "+",".join(MAN_COLS)+" FROM manifesto"))
    exigir(prior[:1]==new[:1] and prior[1]==v8.SCHEMA and new[1]==SCHEMA and prior[2:11]==new[2:11] and
      prior[11:]==(6,r5.ERRO_SHA_V5,ACCESS_ORIGIN,4,r5.ACESS_SHA_V5,5,v8.PLAN_SHA) and new[11:]==(7,PREVIOUS_SHA,ACCESS_ORIGIN,4,ACCESS_COMPARE,6,PLAN_ANCHOR_SHA,PLAN_BASE_SHA,PLAN_OVERLAY_SHA),"manifesto_transicao")
    # Preserve every predecessor row by primary key, all columns exact.
    for t,cols in COLS.items():
        ix=[cols.index(k) for k in KEYS[t]];where=" AND ".join(k+"=?" for k in KEYS[t])
        for row in old.execute("SELECT "+",".join(cols)+" FROM "+t):
            exigir(tuple(row)==tuple(_one(d,"SELECT "+",".join(cols)+" FROM "+t+" WHERE "+where,tuple(row[i] for i in ix))),"old_row_drift")
    expected={tuple(r) for r in old.execute("SELECT "+",".join(COLS["recebimento"])+" FROM recebimento")}
    expected.update((ah,x[0],x[4],len(x[8]),sum(len(s[6]) for s in x[8].values()),x[2]) for ah,x in SPEC.items())
    exigir({tuple(x) for x in d.execute("SELECT "+",".join(COLS["recebimento"])+" FROM recebimento")}==expected,"recebimentos")
    childs={tuple(r) for r in old.execute("SELECT "+",".join(COLS["lote"])+" FROM lote")}
    childs.update((ah,x[0],x[4],c,len(s[6])) for ah,x in SPEC.items() for c,s in x[8].items())
    exigir({tuple(x) for x in d.execute("SELECT "+",".join(COLS["lote"])+" FROM lote")}==childs,"filhos")
    ids={r[0] for r in d.execute("SELECT id FROM complemento_erro_comum")};A={r[0] for r in access.execute("SELECT id_ocorrencia FROM representacao")}
    links={r[0] for r in d.execute("SELECT id FROM vinculo_acessibilidade")};oldlinks={r[0] for r in old.execute("SELECT id FROM vinculo_acessibilidade")}
    phys={r[0] for r in d.execute("SELECT id FROM escopo_fisica")};oldphys={r[0] for r in old.execute("SELECT id FROM escopo_fisica")};olddid={r[0] for r in old.execute("SELECT id FROM escopo_didatico")}
    did={r[0] for r in d.execute("SELECT id FROM escopo_didatico")}
    exigir(len(A)==158 and _finger(A)==FINGERPRINTS["access"] and _finger(ids)==FINGERPRINTS["total"] and _finger(old_ids|NEW19)==FINGERPRINTS["total247"] and ids==old_ids|NEW_IDS and not old_ids&NEW_IDS and not A&NEW_IDS and
      links==oldlinks==r6.OLD_LINK_IDS and phys==oldphys==r6.FIS_IDS and did==olddid|NEW_IDS and not phys&did,"particao")
    # New receipt/child and discipline must bind each new ID exactly.
    for ah,x in SPEC.items():
        for c,s in x[8].items():
            want={f"{c}-q{p:02d}" for p in s[6]};got={r[0] for r in d.execute("SELECT id FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,x[0],c))}
            exigir(got==want,"filho_preimage")
            for id in got:
                exigir(tuple(_one(d,"SELECT disciplina,qa_escopo,inspecao_recorte,origem_inspecao,ressalva_questao,elegibilidade_integral_atestada FROM escopo_didatico WHERE id=?",(id,)))==_expected_scope(id,s[5]),"escopo_novo")
    exigir(tuple(_one(d,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao),sum(elegibilidade_integral_atestada) FROM escopo_fisica"))==(42,3,3,0) and
      tuple(_one(d,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao),sum(elegibilidade_integral_atestada) FROM escopo_didatico"))==(71,1,1,0),"escopo_contagem")
    # Old access links exactly copied; current access158 was verified with
    # predecessor228 by reader V6. No new linkage admitted.
    inter=A&ids
    exigir(inter-links==r6.COEXIST_IDS and len(inter)==73 and len(A|ids)==336 and
       tuple(_one(d,"SELECT sum(acesso_origem_geracao=3),sum(acesso_origem_geracao=4) FROM vinculo_acessibilidade"))==(22,12),"intersecao")
    return len(inter),len(A|ids)

def construir(base,acessibilidade,anterior,pares,*,planos):
    docs=_docs(pares,planos)
    cs=[];checks=[];d=None
    try:
        for p,(h,n) in zip((base,acessibilidade,anterior),r6.PINS_V6):
            c,f=r1._open(p,h,n);cs.append(c);checks.append(f)
        b,a,old=cs;res=r6._validar_v6(b,a,old)
        exigir(res["representacoes"]==158 and res["erros_comuns_complementares"]==228 and res["intersecao_ids"]==73,"predecessor")
        for f in checks:f()
        d=_init();d.execute("BEGIN IMMEDIATE");_manifesto(d);old_ids=_copy_old(d,old);seen=set();controls=0
        for ah in SPEC:controls+=_batch(b,a,old,d,ah,docs[ah],seen)
        exigir(seen==NEW_IDS and controls==308,"todos_itens")
        ov,un=_readback(d,old,a,old_ids)
        for f in checks:f()
        d.commit();blob=d.serialize();check=sqlite3.connect(":memory:")
        try:
            check.deserialize(blob);check.execute("PRAGMA foreign_keys=ON");check.execute("PRAGMA query_only=ON");check.execute("PRAGMA trusted_schema=OFF")
            check.create_function("sha_text",1,r1._shat,deterministic=True)
            exigir(_readback(check,old,a,old_ids)==(ov,un),"deserialize")
        finally:check.close()
        for f in checks:f()
        return blob,{"schema":SCHEMA,"geracao":7,"base_sha256":BASE_SHA,"anterior_sha256":PREVIOUS_SHA,"acesso_origem_sha256":ACCESS_ORIGIN,
          "acesso_origem_geracao":4,"acesso_comparacao_sha256":ACCESS_COMPARE,"acesso_comparacao_geracao":6,"plano_metadata_sha256":PLAN_ANCHOR_SHA,
          "plano_base_sha256":PLAN_BASE_SHA,"plano_overlay_sha256":PLAN_OVERLAY_SHA,"recebimentos":24,"lotes":82,"cadernos":22,
          "complementos":251,"anteriores_preservados":228,"novos":23,"vinculos_acessibilidade":34,"vinculos_novos":0,"coexistencias_sem_vinculo":39,
          "escopos_fisica":45,"escopos_didatico":72,"qa_controles_declarados":308,"qa_checks_itens":controls,
          "intersecao_com_acesso158":ov,"uniao_com_acesso158":un,"sha256":sha(blob),"bytes":len(blob),
          "aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}
    finally:
        if d is not None:d.close()
        for c in cs:c.close()
def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("--base",required=True);ap.add_argument("--acessibilidade",required=True);ap.add_argument("--anterior",required=True)
    ap.add_argument("--par",nargs=4,action="append",required=True,metavar=("AUTOR_JSON","AUTOR_SHA256","QA_JSON","QA_SHA256"))
    for name in ("plano-base","plano-overlay","plano-ancora"):ap.add_argument("--"+name,nargs=2,required=True,metavar=("JSON","SHA256"))
    out=ap.add_mutually_exclusive_group(required=True);out.add_argument("--saida");out.add_argument("--somente-verificar",action="store_true")
    args=ap.parse_args()
    try:
        pl=(args.plano_base,args.plano_overlay,args.plano_ancora);_select(args.par,*(p[1] for p in pl))
        pairs=[(v5._ler_pino(a),h,v5._ler_pino(q),qh) for a,h,q,qh in args.par]
        blob,res=construir(args.base,args.acessibilidade,args.anterior,pairs,planos=[(v5._ler_pino(p),h) for p,h in pl])
        if args.saida:v5.escrever_novo(args.saida,blob)
        res["arquivo_criado"]=bool(args.saida);print(json.dumps(res,sort_keys=True))
    except Exception as ex:
        print(json.dumps({"situacao":"recusado","codigo":str(ex) if type(ex) is v5.Recusado else "falha_validacao_ou_io"}))
        raise SystemExit(1)
if __name__=="__main__":main()
