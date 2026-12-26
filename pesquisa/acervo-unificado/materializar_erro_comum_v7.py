"""V7: private schema-2 generation 5 (176 didactic complements).
New file only from frozen predecessor121 and five new pino pairs. Requires
C161/2026 conditional didactic QA + separate physical binding and access QA.
Never rewrites the earlier 22 provenance links. No score/rights/production.
"""
import argparse
import json
import sqlite3
import materializar_erro_comum_v5 as v5
import materializar_erro_comum_v6 as v6
import consulta_complementos_privados as r1
import consulta_complementos_privados_v4 as r4

BASE_SHA=v6.BASE_SHA;ORIGEM_SHA=v6.ORIGEM_SHA;SCHEMA=v6.SCHEMA
OLD_ACCESS=v6.ACCESS_SHA;ACCESS_SHA=r4.ACESS_SHA_V4;PREVIOUS_SHA=r4.ERRO_SHA_V4
BINDING_SHA="ddb761766bc3875f136a93f175f513d926bf7720ebe1a3f3c963cf9fa0166796"
ACCESS_QA_SHA="9f99c67afba5e627565b76b1a31e4a3be1a2afec43cda60df061ff08bfd85420"
C251_AUTOR="8f2e5da21f345489b9ea28e7c7c4a50a4c573ac3a8f1da24c97f7b18266aa9e4"
C251_QA="68bf144cabbac3532a6c1f8008bef0f7eb3a2cde2a55081604c354b835f36cde"
C251_CID="provao-sp-2025-seed2503-serie2-principal-v1-d2-c251"
C251_POS=frozenset((1,2,3,4,6,7,8,9,11,12,16,17,18))
C161_AUTOR="3539ae053cf5a8b24a8c5debe4545d600c149e9dfdcd8a3747ef2ff0f93bf4f5"
C161_QA="72755cd7b076e2b0b1b637acdfe4929af7ba22d0271746022ac5abbabb86317b"
C161_CID="provao-sp-2026-seed2602-serie1-extra-v1-d2-c161"
C161_POS=frozenset((1,2,6,8,9,10,12,13,14,16,17,18))
C251_IDS=frozenset(f"{C251_CID}-q{p:02d}" for p in C251_POS)
C161_IDS=frozenset(f"{C161_CID}-q{p:02d}" for p in C161_POS)
FIS={
  "b2fbe7ba909026de7dd93393b05039472f5caf43f2d4cc3d51f5142f4640620e": {
    "qa": "2d4439f35ccc912d61de41da4df086b907762f5dcd12e63d1864798f37f1afb5",
    "profile": "Physics2",
    "books": {
      "provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011": [
        2023,
        1,
        "reaplicacao",
        "reaplicacao",
        [
          36
        ]
      ],
      "provao-sp-2023-seed2303-serie2-primeira-v1-d1-c013": [
        2023,
        2,
        "principal",
        "principal",
        [
          36,
          37,
          39
        ]
      ],
      "provao-sp-2024-seed2405-serie3-extra-v1-d1-c311": [
        2024,
        3,
        "extra",
        "reaplicacao",
        [
          28,
          29,
          30
        ]
      ],
      "provao-sp-2025-seed2503-serie3-extra-v1-d1-c311": [
        2025,
        3,
        "extra",
        "reaplicacao",
        [
          28,
          29
        ]
      ],
      "provao-sp-2026-seed2602-serie3-extra-v1-d1-c311": [
        2026,
        3,
        "extra",
        "reaplicacao",
        [
          28,
          29
        ]
      ]
    }
  },
  "620e12b27ec5599ae8da62e996aa06bf19585c76349aeb03c27d1db01f880ad4": {
    "qa": "c06f439829964115e2d08fdb9ed9547188814846ae47047791cc234b3aac102c",
    "profile": "Physics3",
    "books": {
      "provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011": [
        2023,
        1,
        "reaplicacao",
        "reaplicacao",
        [
          34
        ]
      ],
      "provao-sp-2024-seed2405-serie1-extra-v1-d1-c111": [
        2024,
        1,
        "extra",
        "reaplicacao",
        [
          27,
          30,
          32
        ]
      ],
      "provao-sp-2024-seed2405-serie2-extra-v1-d1-c211": [
        2024,
        2,
        "extra",
        "reaplicacao",
        [
          27,
          30
        ]
      ],
      "provao-sp-2024-seed2405-serie3-extra-v1-d1-c311": [
        2024,
        3,
        "extra",
        "reaplicacao",
        [
          31
        ]
      ],
      "provao-sp-2025-seed2503-serie3-extra-v1-d1-c311": [
        2025,
        3,
        "extra",
        "reaplicacao",
        [
          27,
          32
        ]
      ],
      "provao-sp-2026-seed2602-serie1-extra-v1-d1-c111": [
        2026,
        1,
        "extra",
        "reaplicacao",
        [
          32
        ]
      ],
      "provao-sp-2026-seed2602-serie3-extra-v1-d1-c311": [
        2026,
        3,
        "extra",
        "reaplicacao",
        [
          26,
          31
        ]
      ]
    }
  },
  "5a5fee7b97c0ce7c3cdd7bafc1b6f9f5ae8da59224cfd963592b3d942245c41d": {
    "qa": "edae009edb7eb68d474054a6bb9e0915c04587915f60ad8e427694e0b683ffd9",
    "profile": "Physics4",
    "books": {
      "provao-sp-2023-seed2303-serie2-primeira-v1-d1-c013": [
        2023,
        2,
        "principal",
        "principal",
        [
          40
        ]
      ],
      "provao-sp-2024-seed2405-serie1-extra-v1-d1-c111": [
        2024,
        1,
        "extra",
        "reaplicacao",
        [
          25
        ]
      ],
      "provao-sp-2024-seed2405-serie3-principal-v1-d1-c301": [
        2024,
        3,
        "principal",
        "principal",
        [
          26
        ]
      ],
      "provao-sp-2025-seed2503-serie1-principal-v1-d1-c101": [
        2025,
        1,
        "principal",
        "principal",
        [
          25,
          31
        ]
      ],
      "provao-sp-2026-seed2602-serie1-extra-v1-d1-c111": [
        2026,
        1,
        "extra",
        "reaplicacao",
        [
          29,
          30
        ]
      ]
    }
  }
}
FIS_IDS=frozenset(f"{c}-q{p:02d}" for spec in FIS.values() for c,x in spec["books"].items() for p in x[4])
NEW_PARTIAL=frozenset(("provao-sp-2024-seed2405-serie1-extra-v1-d1-c111-q30","provao-sp-2025-seed2503-serie1-principal-v1-d1-c101-q25"))
NEW_RESSALVAS=frozenset(("provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011-q36",))
PAIRS={**{h:s["qa"] for h,s in FIS.items()},C251_AUTOR:C251_QA,C161_AUTOR:C161_QA}
FIS_SCHEMA=v6.FIS_SCHEMA
QA3=v5.QA3
FIS_CTRL="origin_unified_same null identity state asset support gates source_join"
FIS_QA_CHECKS=v6.FIS_CHECKS
C251_QA_CHECKS="identidade fontes preimagem_sql preimagem_unificado texto_hash resolucao_hash pacote_hash asset join estado evidencia_anterior gates cas didatica"
C161_QA_CHECKS="recorte_visual_sha existing_resolution_cotejo anti_spoiler no_risk_operacional preimage_null source_identity disjoint_existing_sidecars post_correction_only_if_needed"
COLS={
"recebimento":("autor_sha256","qa_sha256","qa_schema","qtde_lotes","qtde_itens","perfil"),
"lote":v6.LOTE_COLS,
"complemento_erro_comum":v6.COLS,
"vinculo_acessibilidade":("id","acesso_origem_sha256","acesso_origem_geracao","tipo","versao","payload_sha256","preimage_sha256","autor_acesso_sha256","qa_acesso_sha256","resultado","escopo","asset_sha256","asset_bytes","pagina_pdf","qa_didatica_distinta"),
"escopo_fisica":("id","qa_escopo","inspecao_recorte","ressalva_questao","elegibilidade_integral_atestada"),
}
KEYS={"recebimento":("autor_sha256",),"lote":("autor_sha256","qa_sha256","caderno_id"),"complemento_erro_comum":("id",),"vinculo_acessibilidade":("id",),"escopo_fisica":("id",)}
OLD_COUNTS={"recebimento":10,"lote":12,"complemento_erro_comum":121,"vinculo_acessibilidade":22,"escopo_fisica":12}
NEW_COUNTS={"recebimento":15,"lote":31,"complemento_erro_comum":176,"vinculo_acessibilidade":34,"escopo_fisica":42}
MAN_COLS=v6.MAN_COLS+("geracao","anterior_sha256","acesso_origem_sha256","acesso_origem_geracao")
exigir=v5.exigir;_shape=v6._shape;_one=v5._uma;_n=v5._n;_zero=v5._zero;_true=v5._true;_false=v5._false;_unique=v6._unique
sha=v5.sha;shat=v5.sha_text;hexsha=v5.sha_ok
INSERT_COMP=v6.INSERT_COMP

# Fixed schema from reviewed V6 code. Only two table definitions change:
# manifesto generation/anchor, and vinculo access SHA/gen pairs. All other
# table definitions remain textual identical; never read DDL from old file.
DDL=v6.DDL.replace("geracao INTEGER NOT NULL CHECK(geracao=4)","geracao INTEGER NOT NULL CHECK(geracao=5)",1)
DDL=DDL.replace("acesso_origem_geracao INTEGER NOT NULL CHECK(acesso_origem_geracao=3)\n);",
                "acesso_origem_geracao INTEGER NOT NULL CHECK(acesso_origem_geracao=4)\n);",1)
DDL=DDL.replace("acesso_origem_geracao INTEGER NOT NULL CHECK(acesso_origem_geracao=3),",
 "acesso_origem_geracao INTEGER NOT NULL CHECK((acesso_origem_geracao=3 AND acesso_origem_sha256='"+OLD_ACCESS+"') OR (acesso_origem_geracao=4 AND acesso_origem_sha256='"+ACCESS_SHA+"')),",1)
def _init():
    d=sqlite3.connect(":memory:");d.execute("PRAGMA foreign_keys=ON");d.execute("PRAGMA trusted_schema=OFF")
    d.create_function("sha_text",1,r1._shat,deterministic=True);d.executescript(DDL);return d
def _manifesto(d):
    d.execute("INSERT INTO manifesto VALUES(1,?,?,?,'complemento_didatico_privado_offline',0,0,0,0,0,0,5,?,?,4)",(SCHEMA,BASE_SHA,ORIGEM_SHA,PREVIOUS_SHA,ACCESS_SHA))
def _insert_rows(d,t,rows):
    cols=COLS[t]
    d.executemany("INSERT INTO "+t+"("+",".join(cols)+") VALUES("+",".join("?" for _ in cols)+")",[tuple(x) for x in rows])
def _copy_old(d,old):
    ref=v6._init()
    try:
        for t,cols in {"manifesto":MAN_COLS,**COLS}.items():
            exigir(tuple(x[1] for x in old.execute("PRAGMA table_xinfo("+t+")"))==cols and
              _one(old,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0]==
              _one(ref,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0],"ddl_predecessor")
        for t,cols in COLS.items():
            rows=list(old.execute("SELECT "+",".join(cols)+" FROM "+t))
            exigir(len(rows)==OLD_COUNTS[t],"contagem_predecessor")
            _insert_rows(d,t,rows)
    finally:ref.close()
    return frozenset(r[0] for r in old.execute("SELECT id FROM complemento_erro_comum"))

def _sel(pairs,binding_sha,access_qa_sha):
    exigir(type(pairs) in (list,tuple) and len(pairs)==5,"cinco_pares")
    exigir(binding_sha==BINDING_SHA and access_qa_sha==ACCESS_QA_SHA,"binding_terceiro_pino")
    ids=set()
    for p in pairs:
        exigir(type(p) in (list,tuple) and len(p)==4,"shape_pino")
        _,ah,_,qh=p;exigir(hexsha(ah) and hexsha(qh) and PAIRS.get(ah)==qh and ah not in ids,"par_nao_selado");ids.add(ah)
    exigir(ids==set(PAIRS),"pares_incompletos")
def _docs(pairs,binding_bytes,binding_sha,access_qa_bytes,access_qa_sha):
    data={ah:(v5.ler_json(ab,ah),v5.ler_json(qb,qh),qh,len(ab)) for ab,ah,qb,qh in pairs}
    return data,v5.ler_json(binding_bytes,binding_sha),v5.ler_json(access_qa_bytes,access_qa_sha)
def _qa_g3(q,a,ah,n,kindchecks):
    exigir(q["sourcePino"]["sha256"]==ah and q["bases"]==a["bases"],"origem_qa")
    _n(q["resultado"],"candidatas goCasPrivado",n);_n(q["resultado"],"controles controlesOk",kindchecks*n);_zero(q["resultado"],"hold aplicadas")
    _true(q["gates"],"qaIndependenteDasRedacoes");_false(q["gates"],"qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado");_zero(q["gates"],"deltaHistorico")
def _common_author(a,n,physics=False):
    v6._bases(a)
    _n(a["controles"],("selecionadas" if physics else "propostas")+" idsUnicos recortesSHAConfirmados recortesInspecionados preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricao solucoesExistentes ausentesSidecar87",n)
    _true(a["controles"],"semChaveOuResultadoNaProposta basesInalteradas");_zero(a["controles"],"aplicadas gatesAlterados provaFolhaReabertas")
def _source_qa(qa,f):
    keys="fonte_id edicao aplicacao serie dia papel sha256 tamanho_bytes paginas custodia_verificada definitiva".split()
    exigir(all(qa[k]==f[k] for k in keys) and qa["shaFisicoReconferido"] is False and qa["definitiva"] is False and qa["custodia_verificada"] is True,"source_qa_meta")
def _qa_bind_row(i,r,physics,checks):
    h=i["bindings"];asset=i["asset"]
    exigir(r["posicao"]==i["posicao"] and type(r["posicao"]) is int and r["estado"]=="GO_CAS_PRIVADO" and r["applied"] is False and
      r["preimage"]=={"type":"sql_null","value":None,"unificadoTemErroComum":0} and type(r["preimage"]["unificadoTemErroComum"]) is int and
      r["postimageSha256"]==i["cas"]["proposedSha256"] and
      r["bindings"]=={"sourceTextSha256":h["sourceTextSha256"],"existingResolutionSha256":h["existingResolutionSha256"],"originPackSha256":h["originPackSha256"],"assetSha256":asset["sha256"],"assetBytes":asset["bytes"]} and
      type(r["bindings"]["assetBytes"]) is int,"qa_row")
    if physics:exigir(r["cadernoId"]==i["cadernoId"],"qa_child")
    _shape(r["checks"],checks);_true(r["checks"],checks)

def _physics(b,a,old,d,ah,doc):
    au,q,qh,_=doc;spec=FIS[ah];books=spec["books"];profile=spec["profile"];n=sum(len(x[4]) for x in books.values())
    exigir(au["schema"]==v6.FIS_AUT_SCHEMA and q["schema"]==v6.FIS_SCHEMA and qh==spec["qa"],"fis_schema")
    _common_author(au,n,True);_qa_g3(q,au,ah,n,14 if profile=="Physics4" else 13)
    _n(au["controles"],"cadernos paresDocumentais",len(books));_n(au["controles"],"disjuncaoFisicaAnterior",n)
    _n(au["controles"],"checagensFisicas checagensFisicasOk",(10 if profile=="Physics2" else 8)*n)
    _n(q["resultado"],"recortesHash",n)
    if profile=="Physics2":
        _n(au["controles"],"recomputacoesNumericas",8);_n(q["resultado"],"recomputacoesNumericas",8)
    else:
        _n(au["controles"],"controleTematicoApoio controleTematicoApoioOk",3*n);_n(au["controles"],"controleConceitualOuNumerico controleConceitualOuNumericoOk",n)
        _n(q["resultado"],"recomputacoesNumericas",10 if profile=="Physics3" else 5)
    _n(q["resultado"],"inspecaoVisualIntegral",n if profile=="Physics2" else n-1);_n(q["resultado"],"inspecaoVisualParcialSuficiente",0 if profile=="Physics2" else 1)
    if profile=="Physics4":_n(q["resultado"],"conceituais",2);_n(q["resultado"],"triagensRetidasIntocadas",5);_n(q["resultado"],"previosFisicaDisjuntos",35)
    exigir(q["sidecarAnterior"]["sha256"]==r4.ERRO_SHA_V3 and q["sidecarAnterior"]["existentes"]==87 and q["sidecarAnterior"]["overlap"]==0,"fis_historico")
    ls=au["lotes"]
    exigir(type(ls) is list and len(ls)==len(books),"fis_lotes")
    children={l["identidade"]["cadernoId"]:l for l in ls}
    exigir(set(children)==set(books) and len(children)==len(ls),"fis_cadernos")
    qi=q["identidades"];exigir(type(qi) is list and len(qi)==len(books) and {x["cadernoId"]:x for x in qi}=={c:l["identidade"] for c,l in children.items()},"fis_qa_identidade")
    md=_unique(q["sourceMetadata"],"fonte_id",2*len(books))
    allids={f"{c}-q{p:02d}" for c,x in books.items() for p in x[4]}
    rows=_unique(q["items"],"id",n);exigir(set(rows)==allids,"fis_ids")
    checks=FIS_QA_CHECKS+(" disjuncao35Fisica" if profile=="Physics4" else "")
    v6._receipt(d,ah,qh,v6.FIS_SCHEMA,[(c,len(x[4])) for c,x in books.items()],"fisica_multi_caderno")
    seen=set();sources=set()
    for c,(year,serie,ap,apf,positions) in books.items():
        l=children[c];ident=l["identidade"];v6._identity(ident,c,year,serie,1,ap,apf,"Física")
        pf,sf=v6._source_pair(b,l,ident)
        for f in (pf,sf):
            fid=f["fonte_id"];exigir(fid in md and fid not in sources,"fis_fonte_repetida");sources.add(fid);_source_qa(md[fid],f)
        items=_unique(l["items"],"id",len(positions));exigir(set(items)=={f"{c}-q{p:02d}" for p in positions},"fis_child_ids")
        for id,i in items.items():
            exigir(id not in seen,"fis_dup");seen.add(id);_qa_bind_row(i,rows[id],True,checks)
            full=i["controleFisico"];extra=" absentPreviousPhysics absentDidacticSidecar87" if profile=="Physics2" else ""
            _shape(full,FIS_CTRL+extra);_true(full,FIS_CTRL+extra)
            if profile!="Physics2":
                _shape(i["controleApoio"],"tematico arithmeticOrConcept semResultadoExposto")
                _n(i["controleApoio"],"tematico",3);_true(i["controleApoio"],"arithmeticOrConcept semResultadoExposto")
            # Only a verified projection for the common raw CAS helper; the
            # original pino is unmodified, no derived QA/author or new hash.
            core={**i,"controleFisico":{k:full[k] for k in FIS_CTRL.split()}}
            exigir(_one(old,"SELECT count(*) FROM complemento_erro_comum WHERE id=?",(id,))[0]==0 and
                  _one(a,"SELECT count(*) FROM representacao WHERE id_ocorrencia=?",(id,))[0]==0,"fis_disjuncao_atual")
            vals=v6._base_item(b,core,ident,positions,pf,sf,ah,qh,True);d.execute(INSERT_COMP,vals)
            d.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id in NEW_PARTIAL else "integral_recorte",int(id in NEW_RESSALVAS)))
    exigir(seen==allids and sources==set(md),"fis_particao")
def _math251(b,a,old,d,doc):
    au,q,qh,_=doc;ah=C251_AUTOR;n=13
    exigir(qh==C251_QA and au["schema"]=="prepara.provao.erro-comum-autoral-cas/1" and q["schema"]==QA3,"c251_schema")
    _common_author(au,n);_qa_g3(q,au,ah,n,14)
    ident=au["identidade"];v6._identity(ident,C251_CID,2025,2,2,"principal","principal","Matemática")
    exigir(q["identidade"]==ident and au["sidecarAnterior"]["sha256"]==r4.ERRO_SHA_V3 and au["sidecarAnterior"]["existentes"]==87 and au["sidecarAnterior"]["overlap"]==0,"c251_hist")
    dist=q["disjuncaoSidecars"]
    exigir(type(dist) is list and len(dist)==4 and {(x["sha"],x["count"],x["overlap"]) for x in dist}==
        {(r4.ERRO_SHA_V1,45,0),(r4.ERRO_SHA_V2,57,0),(r4.ERRO_SHA_V3,87,0),(PREVIOUS_SHA,121,0)},"c251_disj")
    _n(au["controles"],"recomputacoesOuIdentidadesMatematicas",12)
    items=_unique(au["items"],"id",n);rows=_unique(q["items"],"id",n);exigir(set(items)==set(rows)==C251_IDS,"c251_ids")
    pf,sf=v6._source_pair(b,au,ident);md=_unique(q["sourceMetadata"],"fonte_id",2)
    exigir(set(md)=={pf["fonte_id"],sf["fonte_id"]},"c251_metadata")
    for f in (pf,sf):_source_qa(md[f["fonte_id"]],f)
    v6._receipt(d,ah,qh,QA3,[(C251_CID,n)],"legado_caderno")
    for id,i in items.items():
        _qa_bind_row(i,rows[id],False,C251_QA_CHECKS)
        exigir(_one(old,"SELECT count(*) FROM complemento_erro_comum WHERE id=?",(id,))[0]==0 and _one(a,"SELECT count(*) FROM representacao WHERE id_ocorrencia=?",(id,))[0]==0,"c251_disj_atual")
        d.execute(INSERT_COMP,v6._base_item(b,i,ident,C251_POS,pf,sf,ah,qh,False))

def _binding_qa(binding,accessqa):
    exigir(binding["schema"]=="prepara.qa.independente.erro_comum_privado_binding/1" and
       binding["previousDidacticQA"]["sha256"]==C161_QA and binding["author"]["sha256"]==C161_AUTOR and
       binding["accessibilityPhysicalQA"]["sha256"]==ACCESS_QA_SHA and binding["base"]["sha256"]==BASE_SHA and
       binding["accessibility"]=={"sha256":ACCESS_SHA,"generation":4,"total":102} and
       binding["didacticExisting"]=={"sha256":PREVIOUS_SHA,"generation":4,"total":121,"all12absent":True,"membershipOnlyNotFullQA":True},"binding_pins")
    _n(binding["results"],"didacticGoBindingVerified",12);_n(binding["results"],"postCasOnly",2)
    _zero(binding["results"],"hold applied physical_binding_pending");_true(binding["results"],"predecessor121Unchanged")
    exigir(binding["verification"]["controls"]==117 and binding["verification"]["failed"]==[] and
       sum(binding["verification"]["checks"].values())==117,"binding_controls")
    _false(binding["gates"],"aplicado_base qa_humana direitos folha_definitiva acessibilidade_integral publicavel treino pontuavel publicado")
    exigir(accessqa["schema"]=="prepara.qa.independente.sidecar_acessibilidade/1" and accessqa["parecer"]=="GO_FISICO_PRIVADO_ACCESS102" and
       accessqa["base"]["sha256"]==BASE_SHA and accessqa["candidate"]=={"sha256":ACCESS_SHA,"bytes":401408,"mode":"0600","geracao":4} and
       accessqa["previous"]["sha256"]==OLD_ACCESS and accessqa["previous"]["representacoes"]==72 and accessqa["previous"]["rowsExact"]==221 and
       accessqa["physical"]["controls"]==1024 and accessqa["physical"]["failures"]==[] and
       accessqa["physical"]["counts"]=={"sidecar_meta":1,"lote":7,"representacao":102,"evidencia_recorte":102,"parecer_transcricao":102} and
       accessqa["guard"]["ok"]==16,"access_qa")
    _false(accessqa["gates"],"direitos qa_humana acessibilidade_integral folha_definitiva publicavel treino_ativo pontuavel publicado")
    rows=_unique(binding["verification"]["rows"],"id",12);exigir(set(rows)==C161_IDS,"binding_ids")
    return rows

def _math161(b,a,old,d,doc,binding,accessqa):
    au,q,qh,_=doc;ah=C161_AUTOR;n=12
    exigir(qh==C161_QA and au["schema"]=="prepara.provao.erro-comum-autoral-cas/1" and q["schema"]==v5.QA2,"c161_schema")
    v6._bases(au);ident=au["identidade"];v6._identity(ident,C161_CID,2026,1,2,"extra","reaplicacao","Matemática")
    exigir(q["identity"]==ident and q["input"]["sha256"]==ah and q["bases"]=={"portable":BASE_SHA,"provao_v30":ORIGEM_SHA},"c161_qa_identity")
    _n(au["controles"],"propostas idsUnicos recortesSHAConfirmados recortesInspecionados preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricaoQuestao solucoesExistentes estruturasOriginaisSHAConferidos estruturasEfetivasSHAConferidos ausentesAccess72 ausentesDidatico87",n)
    _n(au["controles"],"pinosTranscricaoHashVerificados correcoesExatasRAM goTranscricaoCondicionalCAS",2);_n(au["controles"],"goTranscricaoOriginal",10)
    _n(au["controles"],"recomputacoesMatematicas",11);_zero(au["controles"],"aplicadas gatesAlterados provaFolhaReabertas novosVinculosFisicos");_true(au["controles"],"semChaveOuResultadoNaProposta basesInalteradas")
    x=au["sidecars"];y=q["sidecars"]
    exigir(x["accessibilityV3"]["sha256"]==OLD_ACCESS and x["didacticV3"]["sha256"]==r4.ERRO_SHA_V3 and x["newPhysicalBinding"]["status"]=="PENDENTE" and
      y["access72"]==OLD_ACCESS and y["didatico87"]==r4.ERRO_SHA_V3 and y["physicalBindingPending"] is True and
      y["author_documental"]==r4.PV26_AUTOR and y["qa_documental"]==r4.PV26_QA,"c161_hist_condicional")
    exigir(q["results"]["metadata"]==105 and q["results"]["failures"]==[] and q["results"]["goConditional"]==12 and q["results"]["holdDidatico"]==0 and
       q["results"]["physicalBindingPending"]==12 and q["results"]["applied"]==0 and q["results"]["casPostOnly"]==2 and
       q["results"]["recortesOwnShaVisual"]==12 and q["results"]["preimageNullOriginAndPortable"]==12,"c161_results")
    _false(q["gates"],"treino score publicacao custodiaDefinitiva qaHumana direitos apply")
    items=_unique(au["items"],"id",n);rows=_unique(q["rows"],"id",n)
    require=_binding_qa(binding,accessqa)
    exigir(set(items)==set(rows)==set(require)==C161_IDS,"c161_ids")
    pf,sf=v6._source_pair(b,au,ident);v6._receipt(d,ah,qh,v5.QA2,[(C161_CID,n)],"matematica_acessibilidade")
    for id,i in items.items():
        r=rows[id];ln=require[id];x=i["accessibilityQAEvidence"];z=r["accessibilityDocumental"];ev=ln["accessibility"];asset=i["asset"];h=i["bindings"]
        post=i["cas"]["proposedSha256"]
        exigir(r["parecer"]=="GO_CAS_PRIVADO_ERRO_COMUM_CONDICIONAL_VINCULO_FISICO" and r["asset_sha256"]==asset["sha256"] and r["preimage"]=="SQL_NULL" and
          (r["preimage_text_sha256"],r["preimage_resolution_sha256"],r["preimage_pack_sha256"],r["proposal_sha256"])==(h["sourceTextSha256"],h["existingResolutionSha256"],h["originPackSha256"],post),"c161_qa_row")
        _shape(r["checks"],C161_QA_CHECKS);_true(r["checks"],C161_QA_CHECKS)
        exigir(ln["parecer"]=="GO_CAS_PRIVADO_ERRO_COMUM_VINCULO_FISICO_CONFERIDO_NAO_APLICADO" and ln["proposal_sha256"]==post and
           ln["didactic_predecessor_sha256"]==PREVIOUS_SHA and ln["preimage"]=="SQL_NULL" and
           (ln["preimage_text_sha256"],ln["preimage_resolution_sha256"],ln["preimage_pack_sha256"])==(h["sourceTextSha256"],h["existingResolutionSha256"],h["originPackSha256"]),"c161_binding_row")
        exigir(x["authorSha256"]==z["author_sha256"]==r4.PV26_AUTOR and x["qaSha256"]==z["qa_sha256"]==r4.PV26_QA and
           x["originalStructureSha256"]==z["originalStructureSha256"] and x["effectiveStructureSha256"]==z["effectiveStructureSha256"] and
           x["effectiveBytes"]==z["effectiveBytes"] and x["sameRecorteSha"] is True and x["physicalSidecarLinkPending"] is True and
           x["absentAccess72"] is True and x["absentDidactic87"] is True and x["newDidacticQAPending"] is True and
           z["physicalBindingPending"] is True and z["asset_sha256"]==asset["sha256"],"c161_documental")
        pos=i["posicao"];corrected=pos in r4.PV26_CAS
        exigir(x["exactCorrectionRequired"] is corrected and x["qaCorrectionAppliedInMemoryOnly"] is corrected,
          "c161_cas_flag")
        if corrected:
            cas=r4.PV26_CAS[pos]
            exigir(x["result"]=="HOLD_ORIGINAL_GO_CORRECAO_CAS_EXATA" and ln["cas"]==cas and
              x["originalStructureSha256"]==cas["pre_estrutura_sha256"] and x["effectiveStructureSha256"]==cas["post_estrutura_sha256"] and
              z["correction"]=={"field":cas["campo"],"preSha256":cas["pre_estrutura_sha256"],"postSha256":cas["post_estrutura_sha256"],
              "preFieldSha256":cas["pre_campo_sha256"],"postFieldSha256":cas["post_campo_sha256"]},"c161_post_only")
        else:exigir(x["result"]=="GO_SIDECAR_PRIVADO" and x["originalStructureSha256"]==x["effectiveStructureSha256"] and z["correction"] is None and ln["cas"] is None,"c161_no_cas")
        _shape(ev,"sidecar_sha256 sidecar_generation tipo versao payload_sha256 preimage_sha256 autor_sha256 qa_sha256 resultado escopo same_asset_sha256 asset_bytes pagina_pdf")
        exigir(ev["sidecar_sha256"]==ACCESS_SHA and ev["sidecar_generation"]==4 and ev["tipo"]=="transcricao_enunciado_opcoes" and type(ev["versao"]) is int and ev["versao"]==1 and
          ev["payload_sha256"]==x["effectiveStructureSha256"] and ev["autor_sha256"]==r4.PV26_AUTOR and ev["qa_sha256"]==r4.PV26_QA and
          ev["resultado"]=="GO_SIDECAR_PRIVADO" and ev["same_asset_sha256"]==asset["sha256"] and ev["asset_bytes"]==asset["bytes"] and ev["pagina_pdf"]==i["sourcePage"],"c161_access_evidence")
        ar=_one(a,"""SELECT r.tipo,r.versao,r.payload_sha256,r.preimage_sha256,r.autor_sha256,r.qa_sha256,p.resultado,p.escopo,e.asset_sha256,e.asset_bytes,e.pagina_pdf,e.asset_id,
          r.slot,r.origem_id,r.payload_utf8_bytes,r.modo,r.direitos,r.qa_humana,r.acessibilidade_integral,r.folha_definitiva,r.publicavel,r.treino_ativo,r.pontuavel,r.publicado
          FROM representacao r JOIN parecer_transcricao p USING(id_ocorrencia,tipo,versao) JOIN evidencia_recorte e USING(id_ocorrencia,tipo,versao) WHERE r.id_ocorrencia=?""",(id,))
        exigir(tuple(ar)==(ev["tipo"],ev["versao"],ev["payload_sha256"],ev["preimage_sha256"],ev["autor_sha256"],ev["qa_sha256"],ev["resultado"],ev["escopo"],
           ev["same_asset_sha256"],ev["asset_bytes"],ev["pagina_pdf"],asset["id"],"provao",id,x["effectiveBytes"],x["mode"],0,0,0,0,0,0,0,0),"c161_current_access")
        exigir(_one(old,"SELECT count(*) FROM complemento_erro_comum WHERE id=?",(id,))[0]==0,"c161_old_absent")
        d.execute(INSERT_COMP,v6._base_item(b,i,ident,C161_POS,pf,sf,ah,qh,False))
        link=(id,ACCESS_SHA,4,ev["tipo"],1,ev["payload_sha256"],ev["preimage_sha256"],ev["autor_sha256"],ev["qa_sha256"],ev["resultado"],ev["escopo"],ev["same_asset_sha256"],ev["asset_bytes"],ev["pagina_pdf"],1)
        _insert_rows(d,"vinculo_acessibilidade",[link])

def _readback(d,old,access,old_ids):
    r1._tables(d,{"manifesto",*COLS})
    for t,n in NEW_COUNTS.items():exigir(_one(d,"SELECT count(*) FROM "+t)[0]==n,"contagem")
    exigir(tuple(_one(d,"SELECT count(*),count(DISTINCT id),sum(qa_independente_erro_comum),sum(aplicado_base+qa_humana+direitos_independentes+folha_definitiva+treino_ativo+pontuavel+publicado),sum(sha_text(erro_comum)<>proposta_sha256) FROM complemento_erro_comum"))==(176,176,176,0,0),"gates_post")
    exigir(tuple(_one(d,"SELECT sum(qtde_lotes),sum(qtde_itens) FROM recebimento"))==(31,176) and _one(d,"SELECT sum(quantidade) FROM lote")[0]==176 and
      _one(d,"SELECT count(DISTINCT caderno_id) FROM lote")[0]==22,"lotes_post")
    exigir(not d.execute("""SELECT 1 FROM recebimento p LEFT JOIN lote l ON p.autor_sha256=l.autor_sha256 AND p.qa_sha256=l.qa_sha256 AND p.qa_schema=l.qa_schema
       GROUP BY p.autor_sha256 HAVING count(l.caderno_id)<>p.qtde_lotes OR sum(l.quantidade)<>p.qtde_itens LIMIT 1""").fetchone() and
      not d.execute("""SELECT 1 FROM lote l LEFT JOIN complemento_erro_comum c ON c.autor_sha256=l.autor_sha256 AND c.qa_sha256=l.qa_sha256 AND c.caderno_id=l.caderno_id
       GROUP BY l.autor_sha256,l.qa_sha256,l.caderno_id HAVING count(c.id)<>l.quantidade LIMIT 1""").fetchone(),"por_lote")
    prior=tuple(_one(old,"SELECT "+",".join(MAN_COLS)+" FROM manifesto"));new=tuple(_one(d,"SELECT "+",".join(MAN_COLS)+" FROM manifesto"))
    exigir(prior[:11]==new[:11] and prior[11:]==(4,r4.ERRO_SHA_V3,OLD_ACCESS,3) and new[11:]==(5,PREVIOUS_SHA,ACCESS_SHA,4),"manifesto_transicao")
    # All old non-manifest row values, including 22 original access links and
    # 12 original physics scopes, remain exactly equal by their own PK.
    for t,cols in COLS.items():
        ix=[cols.index(k) for k in KEYS[t]];where=" AND ".join(k+"=?" for k in KEYS[t])
        for row in old.execute("SELECT "+",".join(cols)+" FROM "+t):
            exigir(tuple(row)==tuple(_one(d,"SELECT "+",".join(cols)+" FROM "+t+" WHERE "+where,tuple(row[i] for i in ix))),"old_row_drift")
    # Exact new parents and child partitions; no father/caderno alias.
    expected={tuple(r) for r in old.execute("SELECT "+",".join(COLS["recebimento"])+" FROM recebimento")}
    expected.update((ah,s["qa"],v6.FIS_SCHEMA,len(s["books"]),sum(len(x[4]) for x in s["books"].values()),"fisica_multi_caderno") for ah,s in FIS.items())
    expected.update(((C251_AUTOR,C251_QA,QA3,1,13,"legado_caderno"),(C161_AUTOR,C161_QA,v5.QA2,1,12,"matematica_acessibilidade")))
    exigir({tuple(x) for x in d.execute("SELECT "+",".join(COLS["recebimento"])+" FROM recebimento")}==expected,"recebimentos")
    children={tuple(r) for r in old.execute("SELECT "+",".join(COLS["lote"])+" FROM lote")}
    children.update((ah,s["qa"],v6.FIS_SCHEMA,c,len(x[4])) for ah,s in FIS.items() for c,x in s["books"].items())
    children.update(((C251_AUTOR,C251_QA,QA3,C251_CID,13),(C161_AUTOR,C161_QA,v5.QA2,C161_CID,12)))
    exigir({tuple(x) for x in d.execute("SELECT "+",".join(COLS["lote"])+" FROM lote")}==children,"filhos")
    ids={r[0] for r in d.execute("SELECT id FROM complemento_erro_comum")};A={r[0] for r in access.execute("SELECT id_ocorrencia FROM representacao")}
    oldlinks={x[0] for x in old.execute("SELECT id FROM vinculo_acessibilidade")};oldphys={x[0] for x in old.execute("SELECT id FROM escopo_fisica")}
    links={x[0] for x in d.execute("SELECT id FROM vinculo_acessibilidade")};scopes={x[0] for x in d.execute("SELECT id FROM escopo_fisica")}
    newids=FIS_IDS|C251_IDS|C161_IDS
    exigir(len(old_ids)==121 and len(newids)==55 and not old_ids&newids and ids==old_ids|newids and
      links==oldlinks|C161_IDS and scopes==oldphys|FIS_IDS and ids&A==links and len(A)==102,"intersecao")
    for r in d.execute("SELECT "+",".join(COLS["vinculo_acessibilidade"])+" FROM vinculo_acessibilidade"):
        id=r[0];origin=OLD_ACCESS if id in oldlinks else ACCESS_SHA;gen=3 if id in oldlinks else 4
        z=_one(access,"""SELECT r.tipo,r.versao,r.payload_sha256,r.preimage_sha256,r.autor_sha256,r.qa_sha256,p.resultado,p.escopo,e.asset_sha256,e.asset_bytes,e.pagina_pdf
          FROM representacao r JOIN parecer_transcricao p USING(id_ocorrencia,tipo,versao) JOIN evidencia_recorte e USING(id_ocorrencia,tipo,versao)
          WHERE r.id_ocorrencia=? AND r.tipo=? AND r.versao=?""",(id,r[3],r[4]))
        exigir(tuple(r[1:])==(origin,gen,*tuple(z),1) and
          tuple(_one(d,"SELECT asset_sha256,asset_bytes,pagina_pdf FROM complemento_erro_comum WHERE id=?",(id,)))==tuple(r[11:14]),"link_digest")
    for id,esc,visual,ress,gate in d.execute("SELECT * FROM escopo_fisica"):
        if id in oldphys:continue # already exact old-row comparison above
        exigir((esc,visual,ress,gate)==("somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id in NEW_PARTIAL else "integral_recorte",int(id in NEW_RESSALVAS),0),"escopo_fisica")
    exigir(tuple(_one(d,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao) FROM escopo_fisica"))==(39,3,3),"scope_counts")
    return len(ids&A),len(ids|A)

def construir(base,acessibilidade,anterior,pares,*,binding_bytes,binding_sha,access_qa_bytes,access_qa_sha):
    _sel(pares,binding_sha,access_qa_sha)
    docs,binding,accessqa=_docs(pares,binding_bytes,binding_sha,access_qa_bytes,access_qa_sha)
    _binding_qa(binding,accessqa) # before any DB path access
    cs=[];checks=[];d=None
    try:
        for p,(h,n) in zip((base,acessibilidade,anterior),r4.PINS_V4):
            c,f=r1._open(p,h,n);cs.append(c);checks.append(f)
        b,a,old=cs;res=r4._validar_v4(b,a,old)
        exigir(res["representacoes"]==102 and res["erros_comuns_complementares"]==121 and res["intersecao_ids"]==22,"predecessor")
        for f in checks:f()
        d=_init();d.execute("BEGIN IMMEDIATE");_manifesto(d);old_ids=_copy_old(d,old)
        for ah in FIS:_physics(b,a,old,d,ah,docs[ah])
        _math251(b,a,old,d,docs[C251_AUTOR])
        _math161(b,a,old,d,docs[C161_AUTOR],binding,accessqa)
        ov,un=_readback(d,old,a,old_ids)
        for f in checks:f()
        d.commit();blob=d.serialize();check=sqlite3.connect(":memory:")
        try:
            check.deserialize(blob);check.execute("PRAGMA foreign_keys=ON");check.execute("PRAGMA query_only=ON");check.execute("PRAGMA trusted_schema=OFF")
            check.create_function("sha_text",1,r1._shat,deterministic=True)
            exigir(_readback(check,old,a,old_ids)==(ov,un),"deserialize")
        finally:check.close()
        for f in checks:f()
        return blob,{"schema":SCHEMA,"geracao":5,"base_sha256":BASE_SHA,"anterior_sha256":PREVIOUS_SHA,"acesso_origem_sha256":ACCESS_SHA,
          "recebimentos":15,"lotes":31,"complementos":176,"anteriores_preservados":121,"novos":55,"vinculos_acessibilidade":34,
          "vinculos_anteriores_preservados":22,"vinculos_novos":12,"escopos_fisica":42,"intersecao_com_acesso102":ov,"uniao_com_acesso102":un,
          "c161_binding_qa_sha256":BINDING_SHA,"access_physical_qa_sha256":ACCESS_QA_SHA,"sha256":sha(blob),"bytes":len(blob),
          "aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}
    finally:
        if d is not None:d.close()
        for c in cs:c.close()
def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("--base",required=True);ap.add_argument("--acessibilidade",required=True);ap.add_argument("--anterior",required=True)
    ap.add_argument("--par",nargs=4,action="append",required=True,metavar=("AUTOR_JSON","AUTOR_SHA256","QA_JSON","QA_SHA256"))
    ap.add_argument("--qa-vinculo-fisico",nargs=2,required=True,metavar=("JSON","SHA256"))
    ap.add_argument("--qa-acesso-fisico",nargs=2,required=True,metavar=("JSON","SHA256"))
    out=ap.add_mutually_exclusive_group(required=True);out.add_argument("--saida");out.add_argument("--somente-verificar",action="store_true")
    args=ap.parse_args()
    try:
        bv,bh=args.qa_vinculo_fisico;av,ah=args.qa_acesso_fisico
        _sel(args.par,bh,ah)
        pairs=[(v5._ler_pino(a),h,v5._ler_pino(q),qh) for a,h,q,qh in args.par]
        blob,res=construir(args.base,args.acessibilidade,args.anterior,pairs,binding_bytes=v5._ler_pino(bv),binding_sha=bh,
                           access_qa_bytes=v5._ler_pino(av),access_qa_sha=ah)
        if args.saida:v5.escrever_novo(args.saida,blob)
        res["arquivo_criado"]=bool(args.saida);print(json.dumps(res,sort_keys=True))
    except Exception as ex:
        print(json.dumps({"situacao":"recusado","codigo":str(ex) if type(ex) is v5.Recusado else "falha_validacao_ou_io"}))
        raise SystemExit(1)
if __name__=="__main__":main()
