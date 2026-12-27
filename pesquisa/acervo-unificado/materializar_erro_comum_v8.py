"""Private materializer V8, generation 6 schema v3, 176+52=228.
No write to base/predecessor, no real question data exported, no endpoint.
Restricted to the exact 6 reviewed receipts and metadata plan.
"""
import argparse
import json
import sqlite3
import materializar_erro_comum_v5 as v5
import materializar_erro_comum_v6 as v6
import materializar_erro_comum_v7 as v7
import consulta_complementos_privados as r1
import consulta_complementos_privados_v4 as r4
import consulta_complementos_privados_v5 as r5

BASE_SHA=v7.BASE_SHA;ORIGEM_SHA=v7.ORIGEM_SHA;SCHEMA="prepara-erro-comum-privado-sidecar-v3"
PREVIOUS_SHA=r5.ERRO_SHA_V5;ACCESS_COMPARE=r5.ACESS_SHA_V5;ACCESS_ORIGIN=r4.ACESS_SHA_V4
PLAN_SHA="01871df44334ea3d3f2de486b554bbf8d86ec4fe12f66ae1bd344e2018bbd030"
FINGERPRINTS={
 "old":"d9e9aa7de2edf2cfe4713c46a9113b2997bde254dd009a8b51ed78e8069d5543",
 "new":"c4db06b58ac9d76b46e5a8a4c4bf33d4b00ddd4134e5d486165a980dc82778e0",
 "total":"191944fc57fa70c1ce7fceb9d3435a840b4e7ab718734c68a53f107e398a7f94",
 "access":"607e49f8ffc33e6126ee780f0f87c815d6da9e4147d52b009eafa520005c523f"}
SPEC={
 "222f98d5282b223a6ca2b319001687e82a4ef0f29bbd2de7518aa1d957991dac":("daae05b7db227090cbd63a02f8b849a89ea80b83d4de5dac1b0b0cf1fb40b16a","physics5","fisica_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-fisica/1","prepara.qa_independente.erro_comum.provao.multi_caderno_fisica.v1",19380,9445,42,{
  "provao-sp-2024-seed2405-serie3-extra-v1-d1-c311":(2024,3,1,"extra","reaplicacao","Física",[26]),
  "provao-sp-2025-seed2503-serie1-principal-v1-d1-c101":(2025,1,1,"principal","principal","Física",[30]),
  "provao-sp-2026-seed2602-serie1-extra-v1-d1-c111":(2026,1,1,"extra","reaplicacao","Física",[28]),
 }),
 "551c99d003fbecaa1bdf43107ba45ff885c799221b7d211b828b1ee65e62ccb0":("beec99b35aa8a83325c176393a2d3c5327d1f4e18de2102fcc3c95116d97e5ea","chem1","quimica_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-quimica/1","prepara.qa_independente.erro_comum.provao.multi_caderno_quimica.v1",34801,17446,94,{
  "provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011":(2023,1,1,"reaplicacao","reaplicacao","Química",[44]),
  "provao-sp-2024-seed2405-serie1-extra-v1-d1-c111":(2024,1,1,"extra","reaplicacao","Química",[35]),
  "provao-sp-2024-seed2405-serie3-principal-v1-d1-c301":(2024,3,1,"principal","principal","Química",[36]),
  "provao-sp-2025-seed2503-serie1-principal-v1-d1-c101":(2025,1,1,"principal","principal","Química",[38]),
  "provao-sp-2025-seed2503-serie3-extra-v1-d1-c311":(2025,3,1,"extra","reaplicacao","Química",[34,40]),
  "provao-sp-2026-seed2602-serie3-extra-v1-d1-c311":(2026,3,1,"extra","reaplicacao","Química",[36]),
 }),
 "31d05bde903bcdf5ec745b2a9c4d8871d86a97fb954f0bce8b30d14dfedcfb0b":("b1e80d70f1cb361568f2c62cd6c5e1554c21cc2a98dd394cfdac901770a924cf","bio1","biologia_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-biologia/1","prepara.qa_independente.erro_comum.provao.multi_caderno_biologia.v1",30132,18455,106,{
  "provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011":(2023,1,1,"reaplicacao","reaplicacao","Biologia",[29]),
  "provao-sp-2024-seed2405-serie1-extra-v1-d1-c111":(2024,1,1,"extra","reaplicacao","Biologia",[37,47]),
  "provao-sp-2024-seed2405-serie2-extra-v1-d1-c211":(2024,2,1,"extra","reaplicacao","Biologia",[45]),
  "provao-sp-2025-seed2503-serie3-extra-v1-d1-c311":(2025,3,1,"extra","reaplicacao","Biologia",[41,43]),
  "provao-sp-2026-seed2602-serie3-extra-v1-d1-c311":(2026,3,1,"extra","reaplicacao","Biologia",[46]),
  "provao-sp-2024-seed2405-serie3-extra-v1-d1-c311":(2024,3,1,"extra","reaplicacao","Biologia",[48]),
 }),
 "d77462c6a25cff4bd70c2af381743fff13a37d8a663d12544265d3a74eac713d":("e5e811c92f2d2e0b30e798c649ad52693397c0f1c1e3612e82efe7c2c60a062d","geo1","geografia_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-geografia/1","prepara.qa_independente.erro_comum.provao.multi_caderno_geografia.v1",46634,31301,156,{
  "provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012":(2023,1,2,"reaplicacao","reaplicacao","Geografia",[21,22]),
  "provao-sp-2024-seed2405-serie1-extra-v1-d2-c161":(2024,1,2,"extra","reaplicacao","Geografia",[30]),
  "provao-sp-2024-seed2405-serie2-extra-v1-d2-c261":(2024,2,2,"extra","reaplicacao","Geografia",[30]),
  "provao-sp-2024-seed2405-serie2-principal-v1-d2-c251":(2024,2,2,"principal","principal","Geografia",[30,32]),
  "provao-sp-2024-seed2405-serie3-extra-v1-d2-c361":(2024,3,2,"extra","reaplicacao","Geografia",[28]),
  "provao-sp-2025-seed2503-serie1-principal-v1-d2-c151":(2025,1,2,"principal","principal","Geografia",[32,34]),
  "provao-sp-2025-seed2503-serie3-extra-v1-d2-c361":(2025,3,2,"extra","reaplicacao","Geografia",[30]),
  "provao-sp-2026-seed2602-serie1-extra-v1-d2-c161":(2026,1,2,"extra","reaplicacao","Geografia",[27,32]),
 }),
 "d4929131bc26820ac229bf9eda5e1308c196f941f04587763dd3f4219dbdd222":("708420050d582b621999a2551d45d9ff70121fe2c57b27473d249b151f612530","geo2","geografia_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-geografia/1","prepara.qa_independente.erro_comum.provao.multi_caderno_geografia.v1",47411,30847,156,{
  "provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012":(2023,1,2,"reaplicacao","reaplicacao","Geografia",[27]),
  "provao-sp-2024-seed2405-serie1-extra-v1-d2-c161":(2024,1,2,"extra","reaplicacao","Geografia",[29]),
  "provao-sp-2024-seed2405-serie2-extra-v1-d2-c261":(2024,2,2,"extra","reaplicacao","Geografia",[27]),
  "provao-sp-2024-seed2405-serie2-principal-v1-d2-c251":(2024,2,2,"principal","principal","Geografia",[29]),
  "provao-sp-2024-seed2405-serie3-principal-v1-d2-c351":(2024,3,2,"principal","principal","Geografia",[32]),
  "provao-sp-2025-seed2503-serie1-principal-v1-d2-c151":(2025,1,2,"principal","principal","Geografia",[27,28,30,33]),
  "provao-sp-2025-seed2503-serie2-principal-v1-d2-c251":(2025,2,2,"principal","principal","Geografia",[28,29,31]),
 }),
 "2a294bc2c1ee17f41a23806bf11d5a3fc39f374c31f7cd507e0ea30d59e347ec":("b60bbc0c4eea12e2a3229008215719036499c457c84b0b81582bc3eb58550c5d","philosophy_sociology1","filosofia_sociologia_multi_caderno","prepara.provao.erro-comum-autoral-cas-multi-caderno-filosofia-sociologia/1","prepara.qa_independente.erro_comum.provao.multi_caderno_filosofia_sociologia.v1",29552,27869,150,{
  "provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012":(2023,1,2,"reaplicacao","reaplicacao","Filosofia",[35,36]),
  "provao-sp-2024-seed2405-serie3-principal-v1-d2-c351":(2024,3,2,"principal","principal","Filosofia",[40]),
  "provao-sp-2025-seed2503-serie1-principal-v1-d2-c151":(2025,1,2,"principal","principal","Filosofia",[40]),
  "provao-sp-2024-seed2405-serie2-principal-v1-d2-c251":(2024,2,2,"principal","principal","Sociologia",[36,39]),
  "provao-sp-2026-seed2602-serie2-extra-v1-d2-c261":(2026,2,2,"extra","reaplicacao","Sociologia",[37]),
  "provao-sp-2026-seed2602-serie1-extra-v1-d2-c161":(2026,1,2,"extra","reaplicacao","Filosofia",[35,39,41]),
 }),
}
PAIRS={h:x[0] for h,x in SPEC.items()}
NEW_IDS=frozenset(f"{c}-q{p:02d}" for *_,books in SPEC.values() for c,s in books.items() for p in s[6])
FIS_NEW=frozenset(f"{c}-q{p:02d}" for _,label,_,_,_,_,_,_,books in SPEC.values() if label=="physics5" for c,s in books.items() for p in s[6])
NONFIS_NEW=NEW_IDS-FIS_NEW
PARTIAL="provao-sp-2024-seed2405-serie1-extra-v1-d1-c111-q35"
RESSALVA="provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012-q22"
COLS={**v7.COLS,"escopo_didatico":("id","disciplina","qa_escopo","inspecao_recorte","origem_inspecao","ressalva_questao","elegibilidade_integral_atestada")}
KEYS={**v7.KEYS,"escopo_didatico":("id",)}
OLD_COUNTS=v7.NEW_COUNTS
NEW_COUNTS={"recebimento":21,"lote":67,"complemento_erro_comum":228,"vinculo_acessibilidade":34,"escopo_fisica":45,"escopo_didatico":49}
MAN_OLD=v7.MAN_COLS
MAN_COLS=MAN_OLD+("acesso_comparacao_sha256","acesso_comparacao_geracao","plano_metadata_sha256")
NEW_PROFILES=("quimica_multi_caderno","biologia_multi_caderno","geografia_multi_caderno","filosofia_sociologia_multi_caderno")
exigir=v5.exigir;_shape=v6._shape;_one=v5._uma;_n=v5._n;_zero=v5._zero;_true=v5._true;_false=v5._false;_unique=v6._unique
sha=v5.sha;shat=v5.sha_text;hexsha=v5.sha_ok;INSERT_COMP=v6.INSERT_COMP

# Fixed reviewed DDL, not taken from any input DB. Only manifesto and
# recebimento change; 4 original other table definitions are identical.
DDL=v7.DDL.replace("CHECK(schema='prepara-erro-comum-privado-sidecar-v2')","CHECK(schema='prepara-erro-comum-privado-sidecar-v3')",1)
DDL=DDL.replace("geracao INTEGER NOT NULL CHECK(geracao=5)","geracao INTEGER NOT NULL CHECK(geracao=6)",1)
DDL=DDL.replace("acesso_origem_geracao INTEGER NOT NULL CHECK(acesso_origem_geracao=4)\n);",
    "acesso_origem_geracao INTEGER NOT NULL CHECK(acesso_origem_geracao=4),\n acesso_comparacao_sha256 TEXT NOT NULL CHECK(acesso_comparacao_sha256='"+ACCESS_COMPARE+"'),\n acesso_comparacao_geracao INTEGER NOT NULL CHECK(acesso_comparacao_geracao=5),\n plano_metadata_sha256 TEXT NOT NULL CHECK(plano_metadata_sha256='"+PLAN_SHA+"')\n);",1)
DDL=DDL.replace("'fisica_multi_caderno'))","'fisica_multi_caderno',"+",".join("'"+p+"'" for p in NEW_PROFILES)+"))",1)
DDL+="""
CREATE TABLE escopo_didatico(
 id TEXT PRIMARY KEY REFERENCES complemento_erro_comum(id),
 disciplina TEXT NOT NULL CHECK(disciplina IN('Química','Biologia','Geografia','Filosofia','Sociologia')),
 qa_escopo TEXT NOT NULL CHECK(qa_escopo='somente_redacao_erro_comum'),
 inspecao_recorte TEXT NOT NULL CHECK(inspecao_recorte IN('integral_recorte','parcial_suficiente_erro_comum')),
 origem_inspecao TEXT NOT NULL CHECK(
   (disciplina='Química' AND ((inspecao_recorte='integral_recorte' AND origem_inspecao='qa_item_integral_privado')
         OR (inspecao_recorte='parcial_suficiente_erro_comum' AND origem_inspecao='qa_item_parcial_comando_opcoes_diagrama_abstido' AND id='provao-sp-2024-seed2405-serie1-extra-v1-d1-c111-q35')))
   OR (disciplina='Biologia' AND inspecao_recorte='integral_recorte' AND origem_inspecao='qa_item_integral_conceitual')
   OR (disciplina IN('Geografia','Filosofia','Sociologia') AND inspecao_recorte='integral_recorte' AND origem_inspecao='qa_lote_integral_recorte')),
 ressalva_questao INTEGER NOT NULL CHECK(ressalva_questao IN(0,1) AND (ressalva_questao=0 OR (disciplina='Geografia' AND id='provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012-q22'))),
 elegibilidade_integral_atestada INTEGER NOT NULL CHECK(elegibilidade_integral_atestada=0)
) WITHOUT ROWID;
"""
def _init():
    d=sqlite3.connect(":memory:");d.execute("PRAGMA foreign_keys=ON");d.execute("PRAGMA trusted_schema=OFF")
    d.create_function("sha_text",1,r1._shat,deterministic=True);d.executescript(DDL);return d
def _manifesto(d):
    d.execute("INSERT INTO manifesto VALUES(1,?,?,?,'complemento_didatico_privado_offline',0,0,0,0,0,0,6,?,?,4,?,5,?)",
      (SCHEMA,BASE_SHA,ORIGEM_SHA,PREVIOUS_SHA,ACCESS_ORIGIN,ACCESS_COMPARE,PLAN_SHA))
def _insert_rows(d,t,rows):
    cols=COLS[t];d.executemany("INSERT INTO "+t+"("+",".join(cols)+") VALUES("+",".join("?" for _ in cols)+")",[tuple(x) for x in rows])
def _finger(ids):return shat("\n".join(sorted(ids)))
def _copy_old(d,old):
    ref=v7._init()
    try:
        r1._tables(old,("manifesto",*v7.COLS))
        for t,cols in {"manifesto":MAN_OLD,**v7.COLS}.items():
            exigir(tuple(x[1] for x in old.execute("PRAGMA table_xinfo("+t+")"))==cols and
              _one(old,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0]==
              _one(ref,"SELECT sql FROM sqlite_schema WHERE type='table' AND name=?",(t,))[0],"ddl_predecessor")
        for t,cols in v7.COLS.items():
            rows=list(old.execute("SELECT "+",".join(cols)+" FROM "+t))
            exigir(len(rows)==OLD_COUNTS[t],"contagem_predecessor");_insert_rows(d,t,rows)
    finally:ref.close()
    ids=frozenset(r[0] for r in old.execute("SELECT id FROM complemento_erro_comum"))
    exigir(len(ids)==176 and _finger(ids)==FINGERPRINTS["old"] and not ids&NEW_IDS,"ids_predecessor")
    return ids
def _select(pairs,plan_sha):
    exigir(plan_sha==PLAN_SHA and type(pairs) in (tuple,list) and len(pairs)==6,"seis_pares_plano")
    seen=set()
    for p in pairs:
        exigir(type(p) in (tuple,list) and len(p)==4,"par_shape")
        _,ah,_,qh=p;exigir(hexsha(ah) and hexsha(qh) and PAIRS.get(ah)==qh and ah not in seen,"par_nao_selado");seen.add(ah)
    exigir(seen==set(PAIRS),"pares_incompletos")
def _plan(plan):
    exigir(plan["status"]=="GO_PLANO_METADADOS_NAO_MATERIALIZADO" and plan["origens"]["predecessor"]["sha256"]==PREVIOUS_SHA and
      plan["origens"]["access131"]["sha256"]==ACCESS_COMPARE and plan["origens"]["unificado_v1"]["sha256"]==BASE_SHA and
      plan["origens"]["base_v30"]["sha256"]==ORIGEM_SHA,"plano_base")
    z=plan["disjuncao"];exigir((z["idsBase176Sha256"],z["idsNovos52Sha256"],z["idsTotal228Sha256"],z["idsAcesso131Sha256"])==
      tuple(FINGERPRINTS[k] for k in ("old","new","total","access")) and z["overlapAnteriorNovos"]==z["overlapEntreNovos"]==0,"plano_fingerprint")
    exigir(len(NEW_IDS)==52 and _finger(NEW_IDS)==FINGERPRINTS["new"] and len(FIS_NEW)==3 and len(NONFIS_NEW)==49,"spec_fingerprint")
    seen=set()
    for x in plan["lotes"]:
        ah=x["autor"]["sha256"];exigir(ah in SPEC and ah not in seen,"plano_autor");seen.add(ah)
        qh,lab,perfil,asc,qsc,ab,qb,checks,books=SPEC[ah]
        exigir((x["qa"]["sha256"],x["lote"],x["perfil_proposto"],x["autor"]["schema"],x["qa"]["schema"],x["autor"]["bytes"],x["qa"]["bytes"],x["qa"]["controles_declarados"])==
            (qh,lab,perfil,asc,qsc,ab,qb,checks) and x["qa_somente_redacao"] is True,"plano_par")
        fs=x["filhos"]
        exigir(type(fs) is list and len(fs)==len(books),"plano_filhos")
        got={}
        for f in fs:
            ident=f["identidade"];cid=ident["cadernoId"];exigir(cid in books and cid not in got,"plano_filho")
            year,serie,day,ap,apf,disc,positions=books[cid];v6._identity(ident,cid,year,serie,day,ap,apf,disc)
            ids={f"{cid}-q{p:02d}" for p in positions};exigir(len(f["ids"])==f["quantidade"]==len(ids) and set(f["ids"])==ids,"plano_ids")
            got[cid]=ids
        exigir(len(got)==len(books) and x["lotes_filhos"]==len(books) and x["quantidade"]==sum(len(s[6]) for s in books.values()),"plano_particao")
    exigir(seen==set(SPEC),"plano_completo")
    _false(plan["gates"],"materializado aplicadoBase qaHumana direitosIndependentes folhaDefinitiva acessibilidadeIntegral treinoAtivo pontuavel publicado");_zero(plan["gates"],"deltaHistorico")

def _docs(pairs,plan_bytes,plan_sha):
    _select(pairs,plan_sha);plan=v5.ler_json(plan_bytes,plan_sha);_plan(plan)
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
       cas["hashEncoding"]==("UTF-8 SHA-256" if SPEC[ah][1]=="philosophy_sociology1" else "UTF-8 text exact, no newline"),"cas_pre")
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

def _author_qa(au,q,ah):
    qh,label,perfil,asc,qsc,ab,qb,checks,books=SPEC[ah];n=sum(len(s[6]) for s in books.values())
    exigir(au["schema"]==asc and q["schema"]==qsc and q["sourcePino"]["sha256"]==ah and q["bases"]==au["bases"],"schema_pino")
    if label=="philosophy_sociology1":exigir(q["sourcePino"]["bytes"]==ab,"pino_bytes_qa")
    v6._bases(au)
    _n(au["controles"],"selecionadas idsUnicos recortesSHAConfirmados recortesInspecionados preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricao solucoesExistentes",n)
    _n(au["controles"],"cadernos paresDocumentais",len(books))
    _true(au["controles"],"semChaveOuResultadoNaProposta basesInalteradas");_zero(au["controles"],"aplicadas gatesAlterados provaFolhaReabertas")
    _n(q["resultado"],"candidatas goCasPrivado recortesHash",n);_n(q["resultado"],"controles controlesOk",checks);_zero(q["resultado"],"hold aplicadas")
    _true(q["gates"],"qaIndependenteDasRedacoes");_false(q["gates"],"qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado");_zero(q["gates"],"deltaHistorico")
    # Preserve QA declared control counts versus actual per-row check fields:
    # Chem 94/91; Bio106/104. Do not fabricate extra item controls.
    _n(q["resultado"],"inspecaoVisualIntegral",n-1 if label=="chem1" else n)
    if label!="philosophy_sociology1":_n(q["resultado"],"inspecaoVisualParcialSuficiente",1 if label=="chem1" else 0)
    if label=="physics5":
        _n(au["controles"],"checagensFisicas checagensFisicasOk",33);_n(au["controles"],"disjuncaoFisicaAnterior ausentesRetidas6 ausentesSidecar87",n)
        _n(q["resultado"],"previosFisicaDisjuntos",42);_n(q["resultado"],"triagensRetidasIntocadas",15)
    elif label=="chem1":
        _n(au["controles"],"checagensFisicas checagensFisicasOk",63);_n(au["controles"],"ausentesSidecar87",n)
        _n(q["resultado"],"triagemRetidasIntocadas",14);_true(q["resultado"],"semReabrirFontes")
    elif label=="bio1":
        _n(au["controles"],"checagensFisicas checagensFisicasOk",64);_n(au["controles"],"controleTematicoApoio controleTematicoApoioOk",24)
        _n(q["resultado"],"triagemRetidasIntocadas",21)
    elif label in ("geo1","geo2"):
        _n(au["controles"],"checagensFisicas checagensFisicasOk",108);_n(au["controles"],"ausentesSidecar121",n)
        z=q["plano176"]
        exigir(z["sha256"]=="a83d4ce7aa8a7ec5a2b60ea95f8dbd64c105acff561bdc1ed1f1af2ceeee31db" and z["overlaySha256"]=="59df8f172ed052dbb671b5a7e9477d36204778c8db4561873dbc3387a3edfed7" and z["idsNovosPlanejados"]==55 and z["overlap"]==0,"historico_plano176")
        if label=="geo2":
            z=q["geoAnterior"]
            exigir(z["sha256"]=="d77462c6a25cff4bd70c2af381743fff13a37d8a663d12544265d3a74eac713d" and z["qaSha256"]=="e5e811c92f2d2e0b30e798c649ad52693397c0f1c1e3612e82efe7c2c60a062d" and z["count"]==12 and z["overlap"]==0,"geo1_anterior")
    else:
        exigir(label=="philosophy_sociology1","perfil")
        _n(au["controles"],"checagensFisicas checagensFisicasOk",120);_n(au["controles"],"ausentesSidecar87 ausentesSidecar121",n)
        _n(q["resultado"],"fisicos",140);_n(q["resultado"],"revisoesConceituais",10);_n(q["resultado"],"filosofiaGO",7);_n(q["resultado"],"sociologiaGO",3)
    prev=q["sidecarAnterior"]
    prev121=label.startswith("geo");count=121 if prev121 else 87
    exigir(prev["sha256"]==(r4.ERRO_SHA_V4 if prev121 else r4.ERRO_SHA_V3) and
      prev.get("count" if label=="philosophy_sociology1" else "existentes")==count and prev["overlap"]==0,"historico_qa")
    if label in ("chem1","bio1","philosophy_sociology1"):
        additional=q["sidecarAdicional"]
        exigir(additional["sha256"]==r4.ERRO_SHA_V4 and additional.get("count" if label=="philosophy_sociology1" else "existentes")==121 and additional["overlap"]==0,"historico_121")
    return label,n

def _item_qc(i,r,label):
    ctrl=v7.FIS_CTRL
    key="lexicalAndPhysicsCoherence";end="semValorFinal";checks=v6.FIS_CHECKS
    if label=="physics5":
        ctrl+=" absentPrior42 absentPriorRetained6 absentDidacticSidecar87";checks+=" disjuncao42Fisica"
    elif label=="chem1":ctrl+=" absentDidacticSidecar87";key="lexicalAndChemistryCoherence"
    elif label=="bio1":key="lexicalAndBiologyCoherence"
    elif label in ("geo1","geo2"):
        ctrl+=" absentDidacticSidecar121";key="lexicalAndGeographyCoherence";checks=checks.replace("ausenteSidecar87","ausenteSidecar121")
    else:
        exigir(label=="philosophy_sociology1","perfil")
        ctrl+=" absentDidacticSidecar87 absentDidacticSidecar121 priorRasterStructuralCoverage";key="lexicalConceptualCoherence";end="semResultado";checks+=" ausenteSidecar121 disjuncaoLoteRetidas"
    _shape(i["controleFisico"],ctrl);_true(i["controleFisico"],ctrl)
    qc="sourceRecorteHash priorOwnSheetCotejoEvidence semChave qaNovaRedacaoPendente "+key+" "+end
    _shape(i["qc"],qc);_true(i["qc"],qc)
    if label=="bio1":
        s=i["controleApoio"];_shape(s,"tematico conceitual semResultadoExposto");_n(s,"tematico",3);_true(s,"conceitual semResultadoExposto")
    v7._qa_bind_row(i,r,True,checks) # exact caderno binding for every discipline
    exigir(i["id"]==r["id"],"qa_item_id")

def _scope_nonfis(i,r,label,disc):
    id=i["id"];exigir(id in NONFIS_NEW,"escopo_id")
    partial=id==PARTIAL;ress=id==RESSALVA
    if label=="chem1":
        qscope="parcial_comando_e_opcoes_diagrama_abstido" if partial else "integral_privado"
        ascope="faixa do comando e alternativas, diagrama de sensor abstido" if partial else "integral"
        exigir(r["visualEscopo"]==qscope and i["asset"]["visualEscopo"]==ascope and disc=="Química","escopo_quimica")
        origin="qa_item_parcial_comando_opcoes_diagrama_abstido" if partial else "qa_item_integral_privado"
    elif label=="bio1":
        exigir(r["visualEscopo"]=="integral_conceitual" and disc=="Biologia" and not partial and not ress,"escopo_biologia")
        origin="qa_item_integral_conceitual"
    else:
        exigir(label in ("geo1","geo2","philosophy_sociology1") and not partial and "visualEscopo" not in r and
             (disc=="Geografia" if label.startswith("geo") else disc in ("Filosofia","Sociologia")),"escopo_agregado")
        if label=="philosophy_sociology1":exigir(i["asset"]["visualEscopo"]=="integral","escopo_autor")
        # Geo and Filo/Socio QA reports integral at lot level, not per item.
        origin="qa_lote_integral_recorte"
    return (id,disc,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if partial else "integral_recorte",origin,int(ress),0)

def _child_maps(au,q,books,label):
    ls=au["lotes"];exigir(type(ls) is list and len(ls)==len(books),"filhos")
    children={l["identidade"]["cadernoId"]:l for l in ls};exigir(len(children)==len(books) and set(children)==set(books),"filhos_ids")
    qi=q["identidades"];exigir(type(qi) is list and len(qi)==len(books) and {z["cadernoId"]:z for z in qi}=={c:l["identidade"] for c,l in children.items()},"qa_identidades")
    if label=="philosophy_sociology1":
        md=_unique(q["sourceMetadata"],"cadernoId",len(books));exigir(set(md)==set(books),"qa_fonte_filhos")
        for c,x in md.items():_shape(x,"cadernoId provaFolhaCustodia")
    else:md=_unique(q["sourceMetadata"],"fonte_id",2*len(books))
    return children,md

def _batch(b,a,old,d,ah,doc,seen_all):
    au,q=doc;qh,lab,perfil,asc,qsc,ab,qb,controls,books=SPEC[ah];label,n=_author_qa(au,q,ah)
    children,md=_child_maps(au,q,books,label)
    expected={f"{c}-q{p:02d}" for c,s in books.items() for p in s[6]}
    rows=_unique(q["items"],"id",n);exigir(set(rows)==expected and not expected&seen_all,"ids_qa")
    checks_count=sum(len(r["checks"]) for r in rows.values())
    exigir(checks_count==({"chem1":91,"bio1":104}.get(label,controls)),"controles_itens")
    v6._receipt(d,ah,qh,qsc,[(c,len(s[6])) for c,s in books.items()],perfil)
    seen=set();sources=set()
    for cid,(year,serie,day,ap,apf,disc,positions) in books.items():
        l=children[cid];ident=l["identidade"];_shape(ident,"cadernoId edicao serie aplicacao aplicacaoFonte dia variante disciplina")
        v6._identity(ident,cid,year,serie,day,ap,apf,disc)
        pf,sf=v6._source_pair(b,l,ident)
        if label=="philosophy_sociology1":
            byid=_unique(md[cid]["provaFolhaCustodia"],"fonte_id",2);exigir(set(byid)=={pf["fonte_id"],sf["fonte_id"]},"qa_fonte_grupo")
        else:byid=md
        for f in (pf,sf):
            fid=f["fonte_id"];exigir(fid in byid and fid not in sources,"qa_fonte_dedup");sources.add(fid);v7._source_qa(byid[fid],f)
        items=_unique(l["items"],"id",len(positions));exigir(set(items)=={f"{cid}-q{p:02d}" for p in positions},"filho_itens")
        for id,i in items.items():
            exigir(id not in seen and id not in seen_all,"id_duplicado");seen.add(id);_item_qc(i,rows[id],label)
            if label in ("chem1","bio1"):
                exigir(rows[id]["proofSha256"]==pf["sha256"] and rows[id]["sheetSha256"]==sf["sha256"],"qa_prova_folha")
            exigir(_one(old,"SELECT count(*) FROM complemento_erro_comum WHERE id=?",(id,))[0]==0 and
               _one(a,"SELECT count(*) FROM representacao WHERE id_ocorrencia=?",(id,))[0]==0,"disjuncao_fisica")
            vals=_base_item_new(b,i,ident,positions,pf,sf,ah,qh);d.execute(INSERT_COMP,vals)
            if label=="physics5":
                exigir(id in FIS_NEW,"escopo_fisica");d.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum","integral_recorte",0))
            else:d.execute("INSERT INTO escopo_didatico VALUES(?,?,?,?,?,?,?)",_scope_nonfis(i,rows[id],label,disc))
    exigir(seen==expected and len(sources)==2*len(books) and (label=="philosophy_sociology1" or sources==set(md)),"particao_lote")
    seen_all.update(seen)
    return checks_count

def _expected_scope(id,disc):
    exigir(id in NONFIS_NEW,"escopo_id")
    origin={"Química":"qa_item_integral_privado","Biologia":"qa_item_integral_conceitual","Geografia":"qa_lote_integral_recorte","Filosofia":"qa_lote_integral_recorte","Sociologia":"qa_lote_integral_recorte"}[disc]
    return (disc,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id==PARTIAL else "integral_recorte",
      "qa_item_parcial_comando_opcoes_diagrama_abstido" if id==PARTIAL else origin,int(id==RESSALVA),0)

def _readback(d,old,access,old_ids):
    r1._tables(d,("manifesto",*COLS))
    for t,n in NEW_COUNTS.items():exigir(_one(d,"SELECT count(*) FROM "+t)[0]==n,"contagem")
    exigir(tuple(_one(d,"SELECT count(*),count(DISTINCT id),sum(qa_independente_erro_comum),sum(aplicado_base+qa_humana+direitos_independentes+folha_definitiva+treino_ativo+pontuavel+publicado),sum(sha_text(erro_comum)<>proposta_sha256) FROM complemento_erro_comum"))==(228,228,228,0,0),"gates_post")
    exigir(tuple(_one(d,"SELECT sum(qtde_lotes),sum(qtde_itens) FROM recebimento"))==(67,228) and tuple(_one(d,"SELECT sum(quantidade),count(DISTINCT caderno_id) FROM lote"))==(228,22),"lotes_post")
    exigir(not d.execute("""SELECT 1 FROM recebimento p LEFT JOIN lote l ON p.autor_sha256=l.autor_sha256 AND p.qa_sha256=l.qa_sha256 AND p.qa_schema=l.qa_schema
       GROUP BY p.autor_sha256 HAVING count(l.caderno_id)<>p.qtde_lotes OR sum(l.quantidade)<>p.qtde_itens LIMIT 1""").fetchone() and
      not d.execute("""SELECT 1 FROM lote l LEFT JOIN complemento_erro_comum c ON c.autor_sha256=l.autor_sha256 AND c.qa_sha256=l.qa_sha256 AND c.caderno_id=l.caderno_id
       GROUP BY l.autor_sha256,l.qa_sha256,l.caderno_id HAVING count(c.id)<>l.quantidade LIMIT 1""").fetchone(),"por_lote")
    prior=tuple(_one(old,"SELECT "+",".join(MAN_OLD)+" FROM manifesto"));new=tuple(_one(d,"SELECT "+",".join(MAN_COLS)+" FROM manifesto"))
    exigir(prior[:1]==new[:1] and prior[1]==v7.SCHEMA and new[1]==SCHEMA and prior[2:11]==new[2:11] and
      prior[11:]==(5,r4.ERRO_SHA_V4,ACCESS_ORIGIN,4) and new[11:]==(6,PREVIOUS_SHA,ACCESS_ORIGIN,4,ACCESS_COMPARE,5,PLAN_SHA),"manifesto_transicao")
    # Preserve every predecessor row by primary key, all columns exact.
    for t,cols in v7.COLS.items():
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
    phys={r[0] for r in d.execute("SELECT id FROM escopo_fisica")};oldphys={r[0] for r in old.execute("SELECT id FROM escopo_fisica")}
    did={r[0] for r in d.execute("SELECT id FROM escopo_didatico")}
    exigir(len(A)==131 and _finger(A)==FINGERPRINTS["access"] and _finger(ids)==FINGERPRINTS["total"] and ids==old_ids|NEW_IDS and not old_ids&NEW_IDS and not A&NEW_IDS and
      links==oldlinks==r5.LINK_IDS and phys==oldphys|FIS_NEW and did==NONFIS_NEW and not phys&did,"particao")
    # New receipt/child and discipline must bind each new ID exactly.
    for ah,x in SPEC.items():
        for c,s in x[8].items():
            want={f"{c}-q{p:02d}" for p in s[6]};got={r[0] for r in d.execute("SELECT id FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,x[0],c))}
            exigir(got==want,"filho_preimage")
            for id in got:
                if id in NONFIS_NEW:exigir(tuple(_one(d,"SELECT disciplina,qa_escopo,inspecao_recorte,origem_inspecao,ressalva_questao,elegibilidade_integral_atestada FROM escopo_didatico WHERE id=?",(id,)))==_expected_scope(id,s[5]),"escopo_novo")
                else:exigir(tuple(_one(d,"SELECT qa_escopo,inspecao_recorte,ressalva_questao,elegibilidade_integral_atestada FROM escopo_fisica WHERE id=?",(id,)))==("somente_redacao_erro_comum","integral_recorte",0,0),"escopo_fisica")
    exigir(tuple(_one(d,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao),sum(elegibilidade_integral_atestada) FROM escopo_fisica"))==(42,3,3,0) and
      tuple(_one(d,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao),sum(elegibilidade_integral_atestada) FROM escopo_didatico"))==(48,1,1,0),"escopo_contagem")
    # Old access links are exactly copied, and current pinned access131 was
    # fully verified vs predecessor by reader V5; no new linkage admitted.
    inter=A&ids
    exigir(inter-links==r5.PV25_IDS and len(inter)==46 and len(A|ids)==313 and
       tuple(_one(d,"SELECT sum(acesso_origem_geracao=3),sum(acesso_origem_geracao=4) FROM vinculo_acessibilidade"))==(22,12),"intersecao")
    return len(inter),len(A|ids)

def construir(base,acessibilidade,anterior,pares,*,plano_bytes,plano_sha):
    docs=_docs(pares,plano_bytes,plano_sha)
    cs=[];checks=[];d=None
    try:
        for p,(h,n) in zip((base,acessibilidade,anterior),r5.PINS_V5):
            c,f=r1._open(p,h,n);cs.append(c);checks.append(f)
        b,a,old=cs;res=r5._validar_v5(b,a,old)
        exigir(res["representacoes"]==131 and res["erros_comuns_complementares"]==176 and res["intersecao_ids"]==46,"predecessor")
        for f in checks:f()
        d=_init();d.execute("BEGIN IMMEDIATE");_manifesto(d);old_ids=_copy_old(d,old);seen=set();controls=0
        for ah in SPEC:controls+=_batch(b,a,old,d,ah,docs[ah],seen)
        exigir(seen==NEW_IDS and controls==699,"todos_itens")
        ov,un=_readback(d,old,a,old_ids)
        for f in checks:f()
        d.commit();blob=d.serialize();check=sqlite3.connect(":memory:")
        try:
            check.deserialize(blob);check.execute("PRAGMA foreign_keys=ON");check.execute("PRAGMA query_only=ON");check.execute("PRAGMA trusted_schema=OFF")
            check.create_function("sha_text",1,r1._shat,deterministic=True)
            exigir(_readback(check,old,a,old_ids)==(ov,un),"deserialize")
        finally:check.close()
        for f in checks:f()
        return blob,{"schema":SCHEMA,"geracao":6,"base_sha256":BASE_SHA,"anterior_sha256":PREVIOUS_SHA,"acesso_origem_sha256":ACCESS_ORIGIN,
          "acesso_origem_geracao":4,"acesso_comparacao_sha256":ACCESS_COMPARE,"acesso_comparacao_geracao":5,"plano_metadata_sha256":PLAN_SHA,
          "recebimentos":21,"lotes":67,"cadernos":22,"complementos":228,"anteriores_preservados":176,"novos":52,
          "vinculos_acessibilidade":34,"vinculos_novos":0,"coexistencias_sem_vinculo":12,"escopos_fisica":45,"escopos_didatico":49,
          "qa_controles_declarados":704,"qa_checks_itens":controls,"intersecao_com_acesso131":ov,"uniao_com_acesso131":un,
          "sha256":sha(blob),"bytes":len(blob),"aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}
    finally:
        if d is not None:d.close()
        for c in cs:c.close()

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("--base",required=True);ap.add_argument("--acessibilidade",required=True);ap.add_argument("--anterior",required=True)
    ap.add_argument("--par",nargs=4,action="append",required=True,metavar=("AUTOR_JSON","AUTOR_SHA256","QA_JSON","QA_SHA256"))
    ap.add_argument("--plano",nargs=2,required=True,metavar=("JSON","SHA256"))
    out=ap.add_mutually_exclusive_group(required=True);out.add_argument("--saida");out.add_argument("--somente-verificar",action="store_true")
    args=ap.parse_args()
    try:
        pp,ph=args.plano;_select(args.par,ph)
        pairs=[(v5._ler_pino(a),h,v5._ler_pino(q),qh) for a,h,q,qh in args.par]
        blob,res=construir(args.base,args.acessibilidade,args.anterior,pairs,plano_bytes=v5._ler_pino(pp),plano_sha=ph)
        if args.saida:v5.escrever_novo(args.saida,blob)
        res["arquivo_criado"]=bool(args.saida);print(json.dumps(res,sort_keys=True))
    except Exception as ex:
        print(json.dumps({"situacao":"recusado","codigo":str(ex) if type(ex) is v5.Recusado else "falha_validacao_ou_io"}))
        raise SystemExit(1)
if __name__=="__main__":main()
