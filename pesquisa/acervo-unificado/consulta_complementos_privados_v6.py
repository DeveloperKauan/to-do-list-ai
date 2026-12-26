"""Offline private reader V6 for the exact generation-6 pair.
Add-only; V1-V5 delegates unchanged. No authorization, API, write, score,
accessible release, publication, key retrieval, or full-question eligibility.
"""
import re
import consulta_complementos_privados as v1
import consulta_complementos_privados_v4 as v4
import consulta_complementos_privados_v5 as v5

MODO_V1=v5.MODO_V1;MODO_V2=v5.MODO_V2;MODO_V3=v5.MODO_V3;MODO_V4=v5.MODO_V4;MODO_V5=v5.MODO_V5
MODO_V6="somente-complementos-editoriais-privados-v6"
BASE_SHA=v5.BASE_SHA
ACESS_SHA_V6="aa8d233df92eb0075c5c6dd2e5bc0a0ad2711d914b798ef77a830ac20c27f252"
ERRO_SHA_V6="f1ee9d3840d3b2b9e1dc035202a5a22585d4de28d45a149105fbc6f370f11c6a"
PINS_V6=((BASE_SHA,416501760),(ACESS_SHA_V6,634880),(ERRO_SHA_V6,438272))
PLAN_SHA="01871df44334ea3d3f2de486b554bbf8d86ec4fe12f66ae1bd344e2018bbd030"
ACCESS_ID_SHA="a45a8fd01bf8f9b655d6ac83d1166935d7395ad89cc34241f4bc2b66422a55b3"
ERRO_ID_SHA="191944fc57fa70c1ce7fceb9d3435a840b4e7ab718734c68a53f107e398a7f94"

C012="provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012"
C151="provao-sp-2025-seed2503-serie1-principal-v1-d2-c151"
C012_POS=(1,2,3,4,5,8,9,10,13,14,15,16,17,19)
C151_POS=(1,2,4,5,6,7,8,10,13,15,16,17,18)
C012_QA="c9e37a6ec00ac39ac7b7cd3c5af18456881748050602befdc2f16e50251ff7d0"
C012_AUTOR="b890081bf524e20edd2ded5abc86ea6a27135a16eb4bc352f3644164dd5f270c"
C151_QA="1c56d94a5f1724b334220cc8967e3f9001f69214dd96ae9288721c109ff4e0e5"
C151_AUTOR="8af798416b1624cb5f37eb51a689887a56c04f7ea31b1b726685aa50a83794af"
C012_IDS=frozenset(f"{C012}-q{p:02d}" for p in C012_POS)
C151_IDS=frozenset(f"{C151}-q{p:02d}" for p in C151_POS)
NEW_AC={C012_QA:(C012_AUTOR,14,C012_IDS,C012,2023,"reaplicacao","reaplicacao",C012_POS),
        C151_QA:(C151_AUTOR,13,C151_IDS,C151,2025,"principal","principal",C151_POS)}
NEW_AC_IDS=C012_IDS|C151_IDS
AC_LOTES={**v5.AC_LOTES_V5,**{q:(s[1],{s[0]}) for q,s in NEW_AC.items()}}
# Coexistence newly observed, not a QA link; all new access27 correspond to
# pre-existing err rows from precisely these two original receipts.
COEXIST_IDS=v5.PV25_IDS|NEW_AC_IDS
OLD_LINK_IDS=v5.LINK_IDS
LEGACY_ERR_C012="3e8629715f12c6e6434633731a7a365a126ae5a8fbbe705570367660aecf6615"
LEGACY_ERR_C151="c961be720518ef7e952dca336c1b639c9e4920f8ef0fbab1129018ff54efac73"

NEW_ER={
'222f98d5282b223a6ca2b319001687e82a4ef0f29bbd2de7518aa1d957991dac':('daae05b7db227090cbd63a02f8b849a89ea80b83d4de5dac1b0b0cf1fb40b16a','fisica_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_fisica.v1',{
  'provao-sp-2024-seed2405-serie3-extra-v1-d1-c311':(2024, 3, 1, 'extra', 'reaplicacao', 'Física', (26,)),
  'provao-sp-2025-seed2503-serie1-principal-v1-d1-c101':(2025, 1, 1, 'principal', 'principal', 'Física', (30,)),
  'provao-sp-2026-seed2602-serie1-extra-v1-d1-c111':(2026, 1, 1, 'extra', 'reaplicacao', 'Física', (28,)),
 }),
'551c99d003fbecaa1bdf43107ba45ff885c799221b7d211b828b1ee65e62ccb0':('beec99b35aa8a83325c176393a2d3c5327d1f4e18de2102fcc3c95116d97e5ea','quimica_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_quimica.v1',{
  'provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011':(2023, 1, 1, 'reaplicacao', 'reaplicacao', 'Química', (44,)),
  'provao-sp-2024-seed2405-serie1-extra-v1-d1-c111':(2024, 1, 1, 'extra', 'reaplicacao', 'Química', (35,)),
  'provao-sp-2024-seed2405-serie3-principal-v1-d1-c301':(2024, 3, 1, 'principal', 'principal', 'Química', (36,)),
  'provao-sp-2025-seed2503-serie1-principal-v1-d1-c101':(2025, 1, 1, 'principal', 'principal', 'Química', (38,)),
  'provao-sp-2025-seed2503-serie3-extra-v1-d1-c311':(2025, 3, 1, 'extra', 'reaplicacao', 'Química', (34, 40)),
  'provao-sp-2026-seed2602-serie3-extra-v1-d1-c311':(2026, 3, 1, 'extra', 'reaplicacao', 'Química', (36,)),
 }),
'31d05bde903bcdf5ec745b2a9c4d8871d86a97fb954f0bce8b30d14dfedcfb0b':('b1e80d70f1cb361568f2c62cd6c5e1554c21cc2a98dd394cfdac901770a924cf','biologia_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_biologia.v1',{
  'provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011':(2023, 1, 1, 'reaplicacao', 'reaplicacao', 'Biologia', (29,)),
  'provao-sp-2024-seed2405-serie1-extra-v1-d1-c111':(2024, 1, 1, 'extra', 'reaplicacao', 'Biologia', (37, 47)),
  'provao-sp-2024-seed2405-serie2-extra-v1-d1-c211':(2024, 2, 1, 'extra', 'reaplicacao', 'Biologia', (45,)),
  'provao-sp-2025-seed2503-serie3-extra-v1-d1-c311':(2025, 3, 1, 'extra', 'reaplicacao', 'Biologia', (41, 43)),
  'provao-sp-2026-seed2602-serie3-extra-v1-d1-c311':(2026, 3, 1, 'extra', 'reaplicacao', 'Biologia', (46,)),
  'provao-sp-2024-seed2405-serie3-extra-v1-d1-c311':(2024, 3, 1, 'extra', 'reaplicacao', 'Biologia', (48,)),
 }),
'd77462c6a25cff4bd70c2af381743fff13a37d8a663d12544265d3a74eac713d':('e5e811c92f2d2e0b30e798c649ad52693397c0f1c1e3612e82efe7c2c60a062d','geografia_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_geografia.v1',{
  'provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012':(2023, 1, 2, 'reaplicacao', 'reaplicacao', 'Geografia', (21, 22)),
  'provao-sp-2024-seed2405-serie1-extra-v1-d2-c161':(2024, 1, 2, 'extra', 'reaplicacao', 'Geografia', (30,)),
  'provao-sp-2024-seed2405-serie2-extra-v1-d2-c261':(2024, 2, 2, 'extra', 'reaplicacao', 'Geografia', (30,)),
  'provao-sp-2024-seed2405-serie2-principal-v1-d2-c251':(2024, 2, 2, 'principal', 'principal', 'Geografia', (30, 32)),
  'provao-sp-2024-seed2405-serie3-extra-v1-d2-c361':(2024, 3, 2, 'extra', 'reaplicacao', 'Geografia', (28,)),
  'provao-sp-2025-seed2503-serie1-principal-v1-d2-c151':(2025, 1, 2, 'principal', 'principal', 'Geografia', (32, 34)),
  'provao-sp-2025-seed2503-serie3-extra-v1-d2-c361':(2025, 3, 2, 'extra', 'reaplicacao', 'Geografia', (30,)),
  'provao-sp-2026-seed2602-serie1-extra-v1-d2-c161':(2026, 1, 2, 'extra', 'reaplicacao', 'Geografia', (27, 32)),
 }),
'd4929131bc26820ac229bf9eda5e1308c196f941f04587763dd3f4219dbdd222':('708420050d582b621999a2551d45d9ff70121fe2c57b27473d249b151f612530','geografia_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_geografia.v1',{
  'provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012':(2023, 1, 2, 'reaplicacao', 'reaplicacao', 'Geografia', (27,)),
  'provao-sp-2024-seed2405-serie1-extra-v1-d2-c161':(2024, 1, 2, 'extra', 'reaplicacao', 'Geografia', (29,)),
  'provao-sp-2024-seed2405-serie2-extra-v1-d2-c261':(2024, 2, 2, 'extra', 'reaplicacao', 'Geografia', (27,)),
  'provao-sp-2024-seed2405-serie2-principal-v1-d2-c251':(2024, 2, 2, 'principal', 'principal', 'Geografia', (29,)),
  'provao-sp-2024-seed2405-serie3-principal-v1-d2-c351':(2024, 3, 2, 'principal', 'principal', 'Geografia', (32,)),
  'provao-sp-2025-seed2503-serie1-principal-v1-d2-c151':(2025, 1, 2, 'principal', 'principal', 'Geografia', (27, 28, 30, 33)),
  'provao-sp-2025-seed2503-serie2-principal-v1-d2-c251':(2025, 2, 2, 'principal', 'principal', 'Geografia', (28, 29, 31)),
 }),
'2a294bc2c1ee17f41a23806bf11d5a3fc39f374c31f7cd507e0ea30d59e347ec':('b60bbc0c4eea12e2a3229008215719036499c457c84b0b81582bc3eb58550c5d','filosofia_sociologia_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_filosofia_sociologia.v1',{
  'provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012':(2023, 1, 2, 'reaplicacao', 'reaplicacao', 'Filosofia', (35, 36)),
  'provao-sp-2024-seed2405-serie3-principal-v1-d2-c351':(2024, 3, 2, 'principal', 'principal', 'Filosofia', (40,)),
  'provao-sp-2025-seed2503-serie1-principal-v1-d2-c151':(2025, 1, 2, 'principal', 'principal', 'Filosofia', (40,)),
  'provao-sp-2024-seed2405-serie2-principal-v1-d2-c251':(2024, 2, 2, 'principal', 'principal', 'Sociologia', (36, 39)),
  'provao-sp-2026-seed2602-serie2-extra-v1-d2-c261':(2026, 2, 2, 'extra', 'reaplicacao', 'Sociologia', (37,)),
  'provao-sp-2026-seed2602-serie1-extra-v1-d2-c161':(2026, 1, 2, 'extra', 'reaplicacao', 'Filosofia', (35, 39, 41)),
 }),
}
NEW_ER_IDS=frozenset(f"{c}-q{p:02d}" for q,profile,qs,books in NEW_ER.values() for c,s in books.items() for p in s[6])
FIS_NEW_IDS=frozenset(f"{c}-q{p:02d}" for q,profile,qs,books in NEW_ER.values() if profile=="fisica_multi_caderno" for c,s in books.items() for p in s[6])
NONFIS_IDS=NEW_ER_IDS-FIS_NEW_IDS
FIS_IDS=v5.FIS_IDS|FIS_NEW_IDS
PARTIAL="provao-sp-2024-seed2405-serie1-extra-v1-d1-c111-q35"
RESSALVA="provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012-q22"
PARENTS={**v5.PARENTS,**{h:(q,qs,len(books),sum(len(s[6]) for s in books.values()),profile) for h,(q,profile,qs,books) in NEW_ER.items()}}
CHILD={**v5.CHILD,**{(h,q,c):(qs,len(s[6])) for h,(q,profile,qs,books) in NEW_ER.items() for c,s in books.items()}}
NEW_DISC={f"{c}-q{p:02d}":s[5] for q,profile,qs,books in NEW_ER.values() for c,s in books.items() for p in s[6]}
_EXC=v4._EXC;_exigir=v1._exigir;_one=v1._one;_json=v1._json;_sha=v1._sha;_shat=v1._shat
_int=v1._int;_rows=v1._rows;_shape=v1._shape;_text=v1._text;_flags=v1._flags

def _finger(ids):return _shat("\n".join(sorted(ids)))

def _payload_158(b,id,o,pre,book,pos,mode,scope):
    first=book==C012
    _exigir(type(pos) is int and (pos in C012_POS if first else book==C151 and pos in C151_POS) and id==f"{book}-q{pos:02d}")
    _shape(o,"blocos_enunciado alternativas figura")
    _shape(pre,"texto_auxiliar_sha256 texto_auxiliar_utf8_bytes alternativas_json asset_alt pacote_json_sha256 sidecar evidencia_normalizacoes_visuais evidencia_insercoes_visuais_literal qa_escopo_visual")
    viz=pre["qa_escopo_visual"];_shape(viz,"inspecao acessibilidade_integral_atestada")
    _exigir(viz["inspecao"]=="recorte_integral" and viz["acessibilidade_integral_atestada"] is False)
    if first:
        seq={1:("paragrafo",)*2,2:("paragrafo",)*2,3:("paragrafo",),4:("paragrafo",),5:("paragrafo",),
             8:("paragrafo","lista_nao_ordenada","paragrafo"),9:("paragrafo","tabela_textual","paragrafo"),
             10:("paragrafo",),13:("paragrafo",)*2,14:("paragrafo",),15:("paragrafo",)*2,16:("paragrafo",)*2,17:("paragrafo",),19:("paragrafo",)}
        fig_ids=(1,15)
    else:
        seq={1:("paragrafo",)*2,2:("paragrafo",)*2,4:("paragrafo",)*2,5:("paragrafo",)*2,
             6:("paragrafo","paragrafo","tabela_textual","paragrafo"),7:("paragrafo",)*4,8:("paragrafo",)*4,
             10:("paragrafo",)*3,13:("paragrafo","tabela_textual","paragrafo"),15:("paragrafo",)*3,
             16:("paragrafo",)*2,17:("paragrafo",)*3,18:("paragrafo",)*3}
        fig_ids=(5,6,7,8,10,13,16,17)
    blocks=_rows(o["blocos_enunciado"],len(seq[pos]),len(seq[pos]))
    _exigir(all(type(x) is dict for x in blocks) and tuple(x.get("tipo") for x in blocks)==seq[pos])
    stem=[];visual_table=None
    for i,x in enumerate(blocks,1):
        t=x["tipo"]
        if t=="paragrafo":_shape(x,"tipo texto");stem.append(_text(x["texto"]))
        elif t=="lista_nao_ordenada":
            _shape(x,"tipo itens");_exigir(first and pos==8);stem.extend(_text(s) for s in _rows(x["itens"],3,3))
        elif t=="tabela_textual":
            visual=not first and pos==13
            _shape(x,"tipo cabecalhos linhas"+(" origem" if visual else ""))
            dim=(2,2) if first and pos==9 else (2,4) if not first and pos==6 else (2,7) if visual else None
            _exigir(dim is not None);nc,nr=dim
            heads=[_text(h,200) for h in _rows(x["cabecalhos"],nc,nc)]
            rr=[tuple(_text(c,200) for c in _rows(row,nc,nc)) for row in _rows(x["linhas"],nr,nr)]
            _exigir(len(set(heads))==nc and len(set(rr))==nr)
            if visual:
                _exigir(i==2 and x["origem"]=="literal_visual_sem_texto_nativo")
                visual_table=("\n".join(" | ".join(row) for row in [heads]+rr),heads)
            else:stem.extend(heads);stem.extend(c for row in rr for c in row)
        else:raise v1._Negada("complemento_indisponivel")
    opts={}
    for l,x in zip("ABCDE",_rows(o["alternativas"],5,5)):
        _shape(x,"rotulo texto");_exigir(x["rotulo"]==l);opts["alternativa_"+l]=_text(x["texto"])
    _exigir(len(set(opts.values()))==5)
    g=o["figura"]
    if pos in fig_ids:
        _shape(g,"tipo descricao inserir_apos_bloco origem rotulos_nativos_incorporados")
        _exigir(g["tipo"]=="diagrama" and g["origem"]=="recorte_visual_original_conferido" and type(g["inserir_apos_bloco"]) is int and g["inserir_apos_bloco"]==1)
        d=_text(g["descricao"]);stem.append(d)
        nn=12 if first and pos==1 else 5 if first and pos==15 else 0
        for label in _rows(g["rotulos_nativos_incorporados"],nn,nn):_exigir(_text(label) in d);stem.append(label)
    else:_exigir(g is None)
    wanted=({1:"diagrama_e_formula_inline_visual",9:"tabela_e_opcoes_visuais_literais"} if first else
            {6:"diagrama_e_tabela_textual",13:"diagrama_e_tabela_visual_literal"}).get(pos,"diagrama_descrita" if pos in fig_ids else "sem_figura")
    _exigir(scope==wanted)
    fields={"enunciado":" ".join(stem),**opts}
    nn=({3:11,16:1,17:1} if first else {5:5,15:5,18:1}).get(pos,0)
    ni=({1:1,9:5} if first else {13:1}).get(pos,0)
    norm=_rows(pre["evidencia_normalizacoes_visuais"],nn,nn);ins=_rows(pre["evidencia_insercoes_visuais_literal"],ni,ni);seen=set()
    for x in norm:
        _shape(x,"campo nativo visual");field=x["campo"];old=_text(x["nativo"],300);new=_text(x["visual"],300)
        _exigir(type(field) is str and field in fields and old!=new and new in fields[field] and (field,old,new) not in seen)
        _exigir(_one(b,"SELECT instr(texto,?)>0 FROM raw_provao__questao WHERE id=?",(old,id))[0]==1);seen.add((field,old,new))
    expected={}
    if first and pos==1:
        fragment=blocks[1]["texto"]
        _exigir(fragment.count("√7")==1 and " √7" in fragment and visual_table is None)
        expected={"bloco_2_inline":("enunciado","√7")}
        # Compare native fragment after removing only the reviewed glyph.
        b.create_function("native_fragment_ws",2,lambda t,f:int(type(t) is str and type(f) is str and f in re.sub(r"\s+"," ",t).strip()),deterministic=True)
        _exigir(_one(b,"SELECT native_fragment_ws(texto,?) FROM raw_provao__questao WHERE id=?",(fragment.replace(" √7","",1),id))[0]==1)
    elif first and pos==9:
        _exigir(visual_table is None)
        expected={f"opcao_{l}":(f"alternativa_{l}",opts[f"alternativa_{l}"]) for l in "ABCDE"}
        b.create_function("native_options_empty",1,v5._native_options_empty,deterministic=True)
        _exigir(_one(b,"SELECT native_options_empty(texto) FROM raw_provao__questao WHERE id=?",(id,))[0]==1)
    elif not first and pos==13:
        _exigir(type(visual_table) is tuple)
        expected={"bloco_2_tabela":("enunciado",visual_table[0])}
        for h in visual_table[1]:_exigir(_one(b,"SELECT instr(texto,?)=0 FROM raw_provao__questao WHERE id=?",(h,id))[0]==1)
    else:_exigir(visual_table is None)
    seen=set()
    for x in ins:
        _shape(x,"campo local visual nativo_ausente");loc=x["local"];literal=_text(x["visual"],2000)
        _exigir(type(loc) is str and loc in expected and loc not in seen and x["nativo_ausente"] is True and (x["campo"],literal)==expected[loc])
        _exigir(_one(b,"SELECT instr(texto,?)=0 FROM raw_provao__questao WHERE id=?",(literal,id))[0]==1);seen.add(loc)
    _exigir(seen==set(expected) and mode==("notacao_visual_conferida" if norm or ins else "texto_nativo_cotejado_visual"))
    return {k:pre[k] for k in ("texto_auxiliar_sha256","texto_auxiliar_utf8_bytes","alternativas_json","asset_alt","pacote_json_sha256","sidecar")},nn,ni

def _representacao_v6(b,a,r):
    qa=r["qa_sha256"];id=r["id_ocorrencia"]
    if qa not in NEW_AC:
        _exigir(id not in NEW_AC_IDS)
        return v5._representacao_v5(b,a,r)
    autor,n,ids,book,year,ap,apf,positions=NEW_AC[qa]
    _exigir(id in ids and r["autor_sha256"]==autor and
        r["tipo"]=="transcricao_enunciado_opcoes" and type(r["versao"]) is int and r["versao"]==1 and r["status"]=="qa_escopo_privado_go_candidato")
    _flags(r,v1._GATES_AC);o=v1._target(b,id)
    _exigir((r["slot"],r["origem_id"],r["chave_documental"],r["tipo_conteudo_origem"],r["pagina_pdf"])==
              (o["slot"],o["origem_id"],o["chave_documental"],o["tipo_conteudo"],o["pagina_pdf"]))
    _exigir(_sha(r["payload_sha256"]) and _sha(r["preimage_sha256"]) and _shat(r["payload_json"])==r["payload_sha256"] and
       len(r["payload_json"].encode("utf8"))==r["payload_utf8_bytes"] and _shat(r["preimage_json"])==r["preimage_sha256"])
    payload=_json(r["payload_json"]);pre=_json(r["preimage_json"])
    l=_one(a,"SELECT total,autores_sha_json,status FROM lote WHERE qa_sha256=?",(qa,))
    _exigir(l[0]==n and _json(l[1])==[r["autor_sha256"]] and l[2]=="go_escopo_privado_candidato")
    pk=(id,r["tipo"],r["versao"])
    ev=_one(a,"SELECT * FROM evidencia_recorte WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    pa=_one(a,"SELECT parecer_sha256,payload_sha256,escopo,resultado FROM parecer_transcricao WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    _exigir(ev["slot"]==o["slot"] and v1._id(ev["asset_id"]) and _sha(ev["asset_sha256"]) and _int(ev["asset_bytes"],1,4*1024*1024) and
       _sha(ev["prova_sha256"]) and _sha(ev["folha_sha256"]) and tuple(pa)==(qa,r["payload_sha256"],r["modo"]+"|"+r["escopo_figura"],"GO_SIDECAR_PRIVADO"))
    pos=o["posicao"]
    _exigir(type(pos) is int and pos in positions and id==f"{book}-q{pos:02d}" and
      (o["slot"],o["exame"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==
      ("provao","provao",book,ap,apf,year,1,2) and
      tuple(_one(b,"SELECT variante,disciplina FROM ocorrencia WHERE id=?",(id,)))==("V1","Matemática"))
    core,norm,ins=_payload_158(b,id,payload,pre,book,pos,r["modo"],r["escopo_figura"])
    v1._base_pv(b,o,ev,core)
    extra={"normalizacoes_visuais_conferidas":norm,"insercoes_visuais_literais_conferidas":ins,"qa_escopo_visual":"recorte_integral","correcao_qa_cas_presente":False}
    return {"situacao":"representacao_privada_proposta","id":id,"versao":1,"tipo":r["tipo"],"modo":r["modo"],"escopo_visual":r["escopo_figura"],
      "tipo_conteudo_base":o["tipo_conteudo"],"texto_base_estruturado":bool(o["tem_texto"]),"opcoes_base_estruturadas":bool(o["tem_opcoes_texto"]),
      "contexto_acessivel_pendente_base":o["acessibilidade_pendente"],"payload":payload,**extra,
      "qa_independente_escopo_proposta":True,"acessibilidade_integral_atestada":False,"substitui_base":False,
      "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,"treino_ativo":False,"pontuavel":False,"publicado":False}

def _parent_child_v6(e,r):
    ah,qh,cid=r["autor_sha256"],r["qa_sha256"],r["caderno_id"]
    _exigir(ah in PARENTS and (ah,qh,cid) in CHILD)
    p=_one(e,"SELECT qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil FROM recebimento WHERE autor_sha256=?",(ah,))
    l=_one(e,"SELECT qa_schema,quantidade FROM lote WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))
    _exigir(tuple(p)==PARENTS[ah] and tuple(l)==CHILD[(ah,qh,cid)] and p[0]==qh)
    return p[4]

def _scope_nonfis(e,id,disc):
    _exigir(id in NONFIS_IDS and NEW_DISC[id]==disc)
    origin={"Química":"qa_item_integral_privado","Biologia":"qa_item_integral_conceitual","Geografia":"qa_lote_integral_recorte","Filosofia":"qa_lote_integral_recorte","Sociologia":"qa_lote_integral_recorte"}[disc]
    expect=(disc,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id==PARTIAL else "integral_recorte",
         "qa_item_parcial_comando_opcoes_diagrama_abstido" if id==PARTIAL else origin,int(id==RESSALVA),0)
    row=_one(e,"SELECT disciplina,qa_escopo,inspecao_recorte,origem_inspecao,ressalva_questao,elegibilidade_integral_atestada FROM escopo_didatico WHERE id=?",(id,))
    _exigir(tuple(row)==expect)
    return {"disciplina":row[0],"qa_escopo":row[1],"inspecao_recorte":row[2],"origem_inspecao":row[3],"ressalva_questao":bool(row[4]),"elegibilidade_integral_atestada":False}

def _scope_fis(e,id):
    if id in v4.FIS_IDS:return v4._physics_scope(e,id)
    if id in v5.FIS_NEW_IDS:return v5._physics_scope_new(e,id)
    _exigir(id in FIS_NEW_IDS)
    row=_one(e,"SELECT qa_escopo,inspecao_recorte,ressalva_questao,elegibilidade_integral_atestada FROM escopo_fisica WHERE id=?",(id,))
    _exigir(tuple(row)==("somente_redacao_erro_comum","integral_recorte",0,0))
    return {"qa_escopo":row[0],"inspecao_recorte":row[1],"ressalva_questao":False,"elegibilidade_integral_atestada":False}

def _new_coexist(a,e,r):
    id=r["id"];_exigir(id in NEW_AC_IDS)
    ah=LEGACY_ERR_C012 if id in C012_IDS else LEGACY_ERR_C151
    qa=C012_QA if id in C012_IDS else C151_QA;autor=NEW_AC[qa][0]
    _exigir(r["autor_sha256"]==ah and _one(e,"SELECT count(*) FROM vinculo_acessibilidade WHERE id=?",(id,))[0]==0)
    z=_one(a,"SELECT autor_sha256,qa_sha256,tipo,versao FROM representacao WHERE id_ocorrencia=?",(id,))
    _exigir(tuple(z)==(autor,qa,"transcricao_enunciado_opcoes",1))
    return {"vinculo_acessibilidade_verificado":False,"coexistencia_representacao_sem_vinculo_formal":True}

def _erro_v6(b,a,e,r):
    id=r["id"];ah=r["autor_sha256"]
    if ah not in NEW_ER:
        _exigir(id not in NEW_ER_IDS)
        out=v5._erro_v5(b,a,e,r)
        # Legacy C012/C151 didactic rows can coexist with later proposals,
        # never reinterpret or append a formal link to their old QA.
        return {**out,**_new_coexist(a,e,r)} if id in NEW_AC_IDS else out
    perfil=_parent_child_v6(e,r);qh,want,qs,books=NEW_ER[ah];cid=r["caderno_id"]
    _exigir(perfil==want and cid in books and id in NEW_ER_IDS)
    year,serie,day,ap,apf,disc,positions=books[cid]
    _exigir(NEW_DISC[id]==disc and v1._maybe(a,"SELECT id_ocorrencia FROM representacao WHERE id_ocorrencia=?",(id,)) is None and
      _one(e,"SELECT count(*) FROM vinculo_acessibilidade WHERE id=?",(id,))[0]==0)
    if disc=="Física":annotations={"escopo_fisica":_scope_fis(e,id)}
    else:annotations={"escopo_didatico":_scope_nonfis(e,id,disc)}
    o=v1._target(b,id);pos=o["posicao"]
    _exigir(r["qa_sha256"]==qh and r["caderno_id"]==cid and type(pos) is int and pos in positions and id==f"{cid}-q{pos:02d}" and
      (o["slot"],o["exame"],o["idioma"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==
       ("provao","provao",None,cid,ap,apf,year,serie,day) and
       tuple(_one(b,"SELECT variante,disciplina FROM ocorrencia WHERE id=?",(id,)))==("V1",disc) and
       v1._zero(o["qa_independente"]) and o["tipo_conteudo"]=="recorte_integral_texto_auxiliar" and (o["tem_texto"],o["tem_opcoes_texto"],o["tem_erro_comum"],o["tem_resolucao"],o["n_assets"])==(0,0,0,1,1))
    _exigir(all(o[k]==0 for k in ("n_contextos_materiais","n_recortes_contexto","n_contextos_documentais")) and
       pos==r["posicao"] and o["pagina_pdf"]==r["pagina_pdf"] and r["preimagem"]=="SQL_NULL" and v1._zero(r["tem_erro_comum_base"]) and
       r["estado_base"]=="montada_privada" and type(r["qa_independente_erro_comum"]) is int and r["qa_independente_erro_comum"]==1)
    _flags(r,v1._GATES_ER);texto=_text(r["erro_comum"],600)
    _exigir(all(_sha(r[k]) for k in ("proposta_sha256","source_text_sha256","existing_resolution_sha256","origin_pack_sha256","asset_sha256","prova_sha256","folha_sha256"))
       and _shat(texto)==r["proposta_sha256"] and _int(r["asset_bytes"],1,4*1024*1024))
    x=_one(b,"""SELECT q.caderno_id,q.posicao,q.pagina_pdf,q.erro_comum IS NULL,q.revisao_status,q.tipo_conteudo,
       sha_text(q.texto),sha_text(q.resolucao),sha_text(q.pacote_json),i.sha256,sha_blob(i.bytes),length(i.bytes),i.tipo,
       f.sha256,g.sha256,f.custodia_verificada,g.custodia_verificada,q.prova_fonte,q.folha_fonte,
       q.folha_definitiva,q.treino_ativo,q.pontuavel,q.publicado,f.papel,g.papel,f.aplicacao,g.aplicacao,f.edicao,g.edicao,f.serie,g.serie,f.dia,g.dia
       FROM raw_provao__questao q JOIN raw_provao__imagem i ON i.questao_id=q.id
       JOIN raw_provao__fonte f ON f.fonte_id=q.prova_fonte JOIN raw_provao__fonte g ON g.fonte_id=q.folha_fonte WHERE q.id=?""",(id,))
    source_day="mat-hum" if day==2 else "ling-nat"
    _exigir(tuple(x)==(cid,pos,o["pagina_pdf"],1,"privada_pendente",o["tipo_conteudo"],r["source_text_sha256"],r["existing_resolution_sha256"],
        r["origin_pack_sha256"],r["asset_sha256"],r["asset_sha256"],r["asset_bytes"],"recorte_integral",r["prova_sha256"],r["folha_sha256"],1,1,
        o["prova_fonte"],o["folha_fonte"],0,0,0,0,"prova","gabarito",apf,apf,year,year,serie,serie,source_day,source_day))
    v1._no_reserva_pv(b,o)
    return {"situacao":"erro_comum_complementar_privado","id":id,"etapa":"erro_comum","texto":texto,**annotations,
        "qa_independente_redacao":True,"preimagem_base":"SQL_NULL","aplicado_base":False,"qa_humana":False,"direitos_confirmados":False,
        "folha_definitiva":False,"treino_ativo":False,"pontuavel":False,"publicado":False}

def _validar_v6(b,a,e):
    _exigir(_one(b,"SELECT valor FROM metadado WHERE chave='schema'")[0]=="prepara-banco-privado-unificado-v1" and
      _one(b,"SELECT valor FROM metadado WHERE chave='gates'")[0]=="todos fechados" and
      _one(b,"SELECT sha256 FROM banco WHERE slot='provao' AND funcao='conteudo_privado'")[0]==v1.ORIGEM_PV_SHA)
    v1._tables(a,("sidecar_meta","lote","representacao","evidencia_recorte","parecer_transcricao"))
    v1._tables(e,("manifesto","recebimento","lote","complemento_erro_comum","vinculo_acessibilidade","escopo_fisica","escopo_didatico"))
    _exigir(tuple(_one(a,"SELECT id,schema_version,base_sha256,finalidade,geracao,anterior_sha256 FROM sidecar_meta"))==
       (1,1,BASE_SHA,"revisao_acessibilidade_privada",6,v5.ACESS_SHA_V5))
    _exigir(tuple(_one(e,"""SELECT id,schema,base_sha256,origem_sha256,escopo,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado,
        geracao,anterior_sha256,acesso_origem_sha256,acesso_origem_geracao,acesso_comparacao_sha256,acesso_comparacao_geracao,plano_metadata_sha256 FROM manifesto"""))==
       (1,"prepara-erro-comum-privado-sidecar-v3",BASE_SHA,v1.ORIGEM_PV_SHA,"complemento_didatico_privado_offline",0,0,0,0,0,0,
        6,v5.ERRO_SHA_V5,v4.ACESS_SHA_V4,4,v5.ACESS_SHA_V5,5,PLAN_SHA))
    la=list(a.execute("SELECT qa_sha256,total,autores_sha_json,status FROM lote"));_exigir(len(la)==12 and {x[0] for x in la}==set(AC_LOTES))
    for q,n,au,s in la:
        au=_rows(_json(au),1,3);_exigir((n,set(au))==AC_LOTES[q] and len(set(au))==len(au) and s=="go_escopo_privado_candidato" and
           _one(a,"SELECT count(*) FROM representacao WHERE qa_sha256=?",(q,))[0]==n)
    p=list(e.execute("SELECT autor_sha256,qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil FROM recebimento"))
    _exigir(len(p)==21 and {x[0]:tuple(x[1:]) for x in p}==PARENTS)
    for ah,qh,qs,nl,ni,perfil in p:
        _exigir(tuple(_one(e,"SELECT count(*),sum(quantidade) FROM lote WHERE autor_sha256=? AND qa_sha256=? AND qa_schema=?",(ah,qh,qs)))==(nl,ni))
    el=list(e.execute("SELECT autor_sha256,qa_sha256,caderno_id,qa_schema,quantidade FROM lote"))
    _exigir(len(el)==67 and {tuple(x[:3]):tuple(x[3:]) for x in el}==CHILD)
    for ah,qh,cid,qs,n in el:
        _exigir(_one(e,"SELECT count(*) FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))[0]==n)
    _exigir(tuple(_one(a,"SELECT count(*),count(DISTINCT id_ocorrencia) FROM representacao"))==(158,158) and
       _one(a,"SELECT count(*) FROM evidencia_recorte")[0]==158 and _one(a,"SELECT count(*) FROM parecer_transcricao")[0]==158 and
       tuple(_one(e,"SELECT count(*),count(DISTINCT id) FROM complemento_erro_comum"))==(228,228))
    _exigir(_one(e,"SELECT count(*) FROM vinculo_acessibilidade")[0]==34 and _one(e,"SELECT count(*) FROM escopo_fisica")[0]==45 and _one(e,"SELECT count(*) FROM escopo_didatico")[0]==49)
    ar=set();er=set();acnew=set();ern=set();tally={}
    for r in a.execute("SELECT * FROM representacao"):
        _representacao_v6(b,a,r);id=r["id_ocorrencia"];ar.add(id)
        k=(r["slot"],r["tipo"]);tally[k]=tally.get(k,0)+1
        if r["qa_sha256"] in NEW_AC:acnew.add(id)
    _exigir(tally=={("provao","transcricao_enunciado_opcoes"):78,("enem","transcricao_enunciado_opcoes"):75,("fuvest2018","descricao_visual_parcial"):5}
       and acnew==NEW_AC_IDS)
    for r in e.execute("SELECT * FROM complemento_erro_comum"):
        _erro_v6(b,a,e,r);id=r["id"];er.add(id)
        if r["autor_sha256"] in NEW_ER:ern.add(id)
    links={r[0] for r in e.execute("SELECT id FROM vinculo_acessibilidade")};fis={r[0] for r in e.execute("SELECT id FROM escopo_fisica")}
    nonfis={r[0] for r in e.execute("SELECT id FROM escopo_didatico")}
    _exigir(ern==NEW_ER_IDS and links==OLD_LINK_IDS and fis==FIS_IDS and nonfis==NONFIS_IDS and not fis&nonfis and
       len(ar)==158 and len(er)==228 and _finger(ar)==ACCESS_ID_SHA and _finger(er)==ERRO_ID_SHA)
    _exigir(tuple(_one(e,"SELECT count(*),sum(quantidade),count(DISTINCT caderno_id) FROM lote"))==(67,228,22))
    _exigir(tuple(_one(e,"SELECT sum(acesso_origem_geracao=3),sum(acesso_origem_geracao=4) FROM vinculo_acessibilidade"))==(22,12))
    _exigir(tuple(_one(e,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao),sum(elegibilidade_integral_atestada) FROM escopo_fisica"))==(42,3,3,0))
    _exigir(tuple(_one(e,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao),sum(elegibilidade_integral_atestada) FROM escopo_didatico"))==(48,1,1,0))
    # Physical set union, not sum of complements nor a fabricated link.
    inter=ar&er;coexist=inter-links
    _exigir(links<=inter and coexist==COEXIST_IDS and len(inter)==73 and len(ar|er)==313 and not ar&NEW_ER_IDS)
    return {"geracao":6,"representacoes":158,"transcricoes":153,"descricoes_visuais_parciais":5,"erros_comuns_complementares":228,
      "vinculos_acessibilidade":len(links),"coexistencia_sem_vinculo_formal":len(coexist),"escopos_fisica":len(fis),"escopos_didatico":len(nonfis),
      "intersecao_ids":len(inter),"ids_complementados_distintos":len(ar|er),"acessibilidade_integral_atestada":0,
      "aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}

def abrir_complementos_privados(base,acessibilidade,erros_comuns,*,modo,base_sha256,acessibilidade_sha256,erros_comuns_sha256):
    if type(modo) is str and modo in (MODO_V1,MODO_V2,MODO_V3,MODO_V4,MODO_V5):
        return v5.abrir_complementos_privados(base,acessibilidade,erros_comuns,modo=modo,base_sha256=base_sha256,
            acessibilidade_sha256=acessibilidade_sha256,erros_comuns_sha256=erros_comuns_sha256)
    cs=[];checks=[]
    try:
        _exigir(type(modo) is str and modo==MODO_V6 and all(_sha(x) for x in (base_sha256,acessibilidade_sha256,erros_comuns_sha256)) and
              (base_sha256,acessibilidade_sha256,erros_comuns_sha256)==(BASE_SHA,ACESS_SHA_V6,ERRO_SHA_V6))
        for p,(h,n) in zip((base,acessibilidade,erros_comuns),PINS_V6):
            c,f=v1._open(p,h,n);cs.append(c);checks.append(f)
        summary=_validar_v6(*cs)
        for f in checks:f()
        return _LeitorV6(cs,checks,summary)
    except _EXC:
        for c in cs:c.close()
        raise ValueError("complementos_indisponiveis") from None

class _LeitorV6(v1._Leitor):
    # Explicit metadata-only distinction between coexistence and a sealed link.
    # V1-V5 objects retain their unchanged estado() DTO.
    def estado(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,a,e=self._cs
            r=v1._maybe(a,"SELECT tipo,versao,modo,escopo_figura FROM representacao WHERE id_ocorrencia=?",(id,))
            x=v1._maybe(e,"SELECT qa_independente_erro_comum FROM complemento_erro_comum WHERE id=?",(id,))
            z=v1._maybe(e,"SELECT acesso_origem_geracao FROM vinculo_acessibilidade WHERE id=?",(id,))
            _exigir(r is not None or x is not None);v1._target(b,id)
            have_both=r is not None and x is not None
            _exigir((z is not None)==(id in OLD_LINK_IDS) and (have_both and z is None)==(id in COEXIST_IDS))
            if z is not None:_exigir(have_both and z[0]==(4 if id in v5.C161_IDS else 3))
            visual=None if r is None or id not in (v5.PV25_IDS|NEW_AC_IDS) else ("parcial_focal_formulas" if id==f"{v5.PV25_CID}-q09" else "recorte_integral")
            scope=None
            if id in FIS_IDS:_exigir(x is not None);scope={"tipo":"fisica",**_scope_fis(e,id)}
            if id in NONFIS_IDS:_exigir(x is not None);scope={"tipo":"didatico",**_scope_nonfis(e,id,NEW_DISC[id])}
            ret={"situacao":"complementos_privados","id":id,"representacao":None if r is None else dict(r),"erro_comum_complementar":x is not None,
                 "vinculo_formal_acessibilidade_verificado":z is not None,"origem_vinculo_acessibilidade_geracao":None if z is None else z[0],
                 "coexistencia_sem_vinculo_formal":have_both and z is None,"qa_escopo_visual_lote_novo":visual,"escopo_redacao_erro_comum":scope,
                 "acessibilidade_integral_atestada":False,"aplicado_base":False,"treino_ativo":False,"pontuavel":False,"publicado":False}
            self._check();return ret
        except _EXC:return {"situacao":"indisponivel"}

    def ler_representacao(self,id,*,versao):
        try:
            self._check();_exigir(v1._id(id) and type(versao) is int and versao==1)
            b,a,_=self._cs
            r=v1._maybe(a,"SELECT * FROM representacao WHERE id_ocorrencia=? AND versao=?",(id,versao));_exigir(r is not None)
            out=_representacao_v6(b,a,r);self._check();return out
        except _EXC:return {"situacao":"indisponivel"}
    def ler_erro_comum(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,a,e=self._cs
            r=v1._maybe(e,"SELECT * FROM complemento_erro_comum WHERE id=?",(id,));_exigir(r is not None)
            out=_erro_v6(b,a,e,r);self._check();return out
        except _EXC:return {"situacao":"indisponivel"}
