"""Offline private reader V5 for the exact sealed generation-5 pair.
No writes, HTTP, authorization, score, accessible release, or publication.
V1-V4 delegate unchanged. Different editions and different QA scopes stay separate.
"""
import re
import consulta_complementos_privados as v1
import consulta_complementos_privados_v4 as v4

MODO_V1=v4.MODO_V1;MODO_V2=v4.MODO_V2;MODO_V3=v4.MODO_V3;MODO_V4=v4.MODO_V4
MODO_V5="somente-complementos-editoriais-privados-v5"
BASE_SHA=v4.BASE_SHA
ACESS_SHA_V5="f05420e04f752f8564a78d852d1617d4beee4425b702b851fa2b15bf49583639"
ERRO_SHA_V5="b485b77d3f1b9a7ad86fb1d4ee72bd340a6533f37884c248033da6fc66c8d29c"
PINS_V5=((BASE_SHA,416501760),(ACESS_SHA_V5,524288),(ERRO_SHA_V5,323584))

PV25_CID="provao-sp-2025-seed2503-serie2-principal-v1-d2-c251"
PV25_POS=(1,2,3,4,6,7,8,9,12,16,17,18)
PV25_IDS=frozenset(f"{PV25_CID}-q{i:02d}" for i in PV25_POS)
PV25_QA="850a3e2666fabd0c865b40893992bcf678a9e037c33f5376777689e3f4a3f580"
PV25_AUTOR="8f5f9c925b12534d638c0a399d396b42fde13cf6b4be89f9ab1938e841b5f063"
EN6_QA="b5a0ec53bcd85bd83ee99a2b38205b7e1f677a84eea3d8fe6c08b41fd46c7802"
EN6_AUTOR="824711fb86397c898ee3a680219235c49edcd7e5537e7bb8836d6b5da6a53daa"
EN7_QA="079b637689532d4c297418fe641eeaea03d659aab7b68567c5ff96b7299f4712"
EN7_AUTOR="c18f7b89190d306ff87aa3c5b89d2f29212590aed659908f9f697e0bf6763a0e"
def _enem_ids(positions):
    return {f"enem-{year}-regular-nacional-d2-c7-azul-q{pos:03d}-comum":
       (year,2021 if year==2020 else year,pos,f"enem-{year}-regular-nacional-d2-c7-azul")
       for year,ps in positions.items() for pos in ps}
EN6_IDS=_enem_ids({2018:(137,150,156,167,174),2019:(150,163),2020:(149,),2021:(163,166,171),2022:(137,139,147),2025:(178,)})
EN7_IDS=_enem_ids({2019:(142,173)})
EN_NEW_IDS={**EN6_IDS,**EN7_IDS}
NEW_AC={PV25_QA:(PV25_AUTOR,12,PV25_IDS),EN6_QA:(EN6_AUTOR,15,frozenset(EN6_IDS)),EN7_QA:(EN7_AUTOR,2,frozenset(EN7_IDS))}
NEW_AC_IDS=PV25_IDS|frozenset(EN_NEW_IDS)
AC_LOTES_V5={**v4.AC_LOTES_V4,**{q:(n,{a}) for q,(a,n,_) in NEW_AC.items()}}

FIS_NEW={
 "b2fbe7ba909026de7dd93393b05039472f5caf43f2d4cc3d51f5142f4640620e":("2d4439f35ccc912d61de41da4df086b907762f5dcd12e63d1864798f37f1afb5",{
  "provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011":(2023,1,"reaplicacao","reaplicacao",(36,)),
  "provao-sp-2023-seed2303-serie2-primeira-v1-d1-c013":(2023,2,"principal","principal",(36,37,39)),
  "provao-sp-2024-seed2405-serie3-extra-v1-d1-c311":(2024,3,"extra","reaplicacao",(28,29,30)),
  "provao-sp-2025-seed2503-serie3-extra-v1-d1-c311":(2025,3,"extra","reaplicacao",(28,29)),
  "provao-sp-2026-seed2602-serie3-extra-v1-d1-c311":(2026,3,"extra","reaplicacao",(28,29))}),
 "620e12b27ec5599ae8da62e996aa06bf19585c76349aeb03c27d1db01f880ad4":("c06f439829964115e2d08fdb9ed9547188814846ae47047791cc234b3aac102c",{
  "provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011":(2023,1,"reaplicacao","reaplicacao",(34,)),
  "provao-sp-2024-seed2405-serie1-extra-v1-d1-c111":(2024,1,"extra","reaplicacao",(27,30,32)),
  "provao-sp-2024-seed2405-serie2-extra-v1-d1-c211":(2024,2,"extra","reaplicacao",(27,30)),
  "provao-sp-2024-seed2405-serie3-extra-v1-d1-c311":(2024,3,"extra","reaplicacao",(31,)),
  "provao-sp-2025-seed2503-serie3-extra-v1-d1-c311":(2025,3,"extra","reaplicacao",(27,32)),
  "provao-sp-2026-seed2602-serie1-extra-v1-d1-c111":(2026,1,"extra","reaplicacao",(32,)),
  "provao-sp-2026-seed2602-serie3-extra-v1-d1-c311":(2026,3,"extra","reaplicacao",(26,31))}),
 "5a5fee7b97c0ce7c3cdd7bafc1b6f9f5ae8da59224cfd963592b3d942245c41d":("edae009edb7eb68d474054a6bb9e0915c04587915f60ad8e427694e0b683ffd9",{
  "provao-sp-2023-seed2303-serie2-primeira-v1-d1-c013":(2023,2,"principal","principal",(40,)),
  "provao-sp-2024-seed2405-serie1-extra-v1-d1-c111":(2024,1,"extra","reaplicacao",(25,)),
  "provao-sp-2024-seed2405-serie3-principal-v1-d1-c301":(2024,3,"principal","principal",(26,)),
  "provao-sp-2025-seed2503-serie1-principal-v1-d1-c101":(2025,1,"principal","principal",(25,31)),
  "provao-sp-2026-seed2602-serie1-extra-v1-d1-c111":(2026,1,"extra","reaplicacao",(29,30))})
}
FIS_NEW_IDS=frozenset(f"{cid}-q{p:02d}" for _,books in FIS_NEW.values() for cid,spec in books.items() for p in spec[4])
NEW_PARTIAL=frozenset(("provao-sp-2024-seed2405-serie1-extra-v1-d1-c111-q30","provao-sp-2025-seed2503-serie1-principal-v1-d1-c101-q25"))
NEW_RESSALVAS=frozenset(("provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011-q36",))
C251_AUTOR="8f2e5da21f345489b9ea28e7c7c4a50a4c573ac3a8f1da24c97f7b18266aa9e4"
C251_QA="68bf144cabbac3532a6c1f8008bef0f7eb3a2cde2a55081604c354b835f36cde"
C251_POS=(*PV25_POS,11)
C251_IDS=PV25_IDS|{f"{PV25_CID}-q11"}
C161_AUTOR="3539ae053cf5a8b24a8c5debe4545d600c149e9dfdcd8a3747ef2ff0f93bf4f5"
C161_QA="72755cd7b076e2b0b1b637acdfe4929af7ba22d0271746022ac5abbabb86317b"
C161_POS=(1,2,6,8,9,10,12,13,14,16,17,18)
C161_IDS=frozenset(f"{v4.PV26_CID}-q{p:02d}" for p in C161_POS)
QA3="prepara.qa_independente.erro_comum.provao.v1"
PARENTS={**v4.PARENTS,**{h:(q,v4.FIS_SCHEMA,len(books),sum(len(s[4]) for s in books.values()),"fisica_multi_caderno") for h,(q,books) in FIS_NEW.items()},
  C251_AUTOR:(C251_QA,QA3,1,13,"legado_caderno"),C161_AUTOR:(C161_QA,v4.MATH_SCHEMA,1,12,"matematica_acessibilidade")}
CHILD={**v4.CHILD,**{(h,q,c):(v4.FIS_SCHEMA,len(s[4])) for h,(q,books) in FIS_NEW.items() for c,s in books.items()},
  (C251_AUTOR,C251_QA,PV25_CID):(QA3,13),(C161_AUTOR,C161_QA,v4.PV26_CID):(v4.MATH_SCHEMA,12)}
NEW_ER_IDS=FIS_NEW_IDS|C251_IDS|C161_IDS
NEW_ER_AUTORS=frozenset(FIS_NEW)|{C251_AUTOR,C161_AUTOR}
LINK_IDS=v4.MATH_IDS|C161_IDS
FIS_IDS=v4.FIS_IDS|FIS_NEW_IDS

_EXC=v4._EXC
_exigir=v1._exigir;_one=v1._one;_json=v1._json;_sha=v1._sha;_shat=v1._shat
_int=v1._int;_rows=v1._rows;_shape=v1._shape;_text=v1._text;_flags=v1._flags

def _native_options_empty(t):
    if type(t) is not str:return 0
    parts=re.split(r"(?m)^\(([A-E])\)[\t ]*",t)
    return int(len(parts)==11 and parts[1::2]==list("ABCDE") and all(not x.strip() for x in parts[2::2]))

def _payload_pv25(b,id,o,pre,pos,mode,scope):
    # Strict new shapes only for the 12 sealed IDs; no generic image/formula fallback.
    _exigir(type(pos) is int and pos in PV25_POS and id==f"{PV25_CID}-q{pos:02d}")
    _shape(o,"blocos_enunciado alternativas figura")
    _shape(pre,"texto_auxiliar_sha256 texto_auxiliar_utf8_bytes alternativas_json asset_alt pacote_json_sha256 sidecar evidencia_normalizacoes_visuais evidencia_insercoes_visuais_literal qa_escopo_visual")
    seq={1:("paragrafo",)*2,2:("paragrafo",)*2,3:("paragrafo","tabela_textual_agrupada","paragrafo","paragrafo"),
         4:("paragrafo",)*2,6:("paragrafo",)*3,7:("paragrafo",)*3,8:("paragrafo","paragrafo","tabela_textual","paragrafo","paragrafo"),
         9:("paragrafo","formula_textual","paragrafo","paragrafo","formula_textual","paragrafo"),
         12:("paragrafo",)*3,16:("paragrafo",)*3,17:("paragrafo",)*2,18:("paragrafo",)*4}
    blocks=_rows(o["blocos_enunciado"],len(seq[pos]),len(seq[pos]))
    _exigir(all(type(x) is dict for x in blocks) and tuple(x.get("tipo") for x in blocks)==seq[pos])
    stem=[];formula={}
    def cells(rows,ncol,nrow):
        values=[tuple(_text(x,200) for x in _rows(row,ncol,ncol)) for row in _rows(rows,nrow,nrow)]
        _exigir(len(set(values))==nrow);stem.extend(x for row in values for x in row)
        return values
    for idx,x in enumerate(blocks,1):
        t=x["tipo"]
        if t=="paragrafo":
            _shape(x,"tipo texto");stem.append(_text(x["texto"]))
        elif t=="formula_textual":
            _shape(x,"tipo texto origem")
            _exigir(pos==9 and idx in (2,5) and x["origem"]=="literal_visual_sem_texto_nativo")
            formula[f"bloco_{idx}"]=_text(x["texto"],300)
        elif t=="tabela_textual_agrupada":
            _shape(x,"tipo cabecalhos grupos");heads=_rows(x["cabecalhos"],3,3)
            _exigir(pos==3 and type(heads[0]) is str and heads[0]=="" and len({_text(v,200) for v in heads[1:]})==2)
            stem.extend(heads);groups=_rows(x["grupos"],2,2)
            gs=[]
            for i,g in enumerate(groups):
                _shape(g,"titulo cabecalhos_impressos linhas")
                _exigir(g["cabecalhos_impressos"] is (i==0));stem.append(_text(g["titulo"],200))
                gs.append(cells(g["linhas"],3,2))
            _exigir(groups[0]["titulo"]!=groups[1]["titulo"] and [v[0] for v in gs[0]]==[v[0] for v in gs[1]])
        else:
            _shape(x,"tipo cabecalhos linhas");heads=_rows(x["cabecalhos"],2,2)
            _exigir(t=="tabela_textual" and pos==8 and len({_text(v,200) for v in heads})==2)
            stem.extend(heads);cells(x["linhas"],2,5)
    opts={}
    for label,x in zip("ABCDE",_rows(o["alternativas"],5,5)):
        _shape(x,"rotulo texto");_exigir(x["rotulo"]==label);opts[f"alternativa_{label}"]=_text(x["texto"])
    _exigir(len(set(opts.values()))==5)
    g=o["figura"];figpos={6:(1,2),7:(1,),12:(1,),16:(2,),17:(1,),18:(2,)}
    if pos in figpos:
        if pos==6:
            _shape(g,"tipo elementos");_exigir(g["tipo"]=="diagramas_em_sequencia")
            figs=_rows(g["elementos"],2,2)
        else:figs=[g]
        for f,idx in zip(figs,figpos[pos]):
            _shape(f,"tipo descricao inserir_apos_bloco origem rotulos_nativos_incorporados")
            _exigir(f["tipo"]=="diagrama" and f["origem"]=="recorte_visual_original_conferido" and type(f["inserir_apos_bloco"]) is int and f["inserir_apos_bloco"]==idx)
            desc=_text(f["descricao"]);stem.append(desc)
            for l in _rows(f["rotulos_nativos_incorporados"],0,100):_exigir(_text(l) in desc);stem.append(l)
    else:_exigir(g is None)
    expected_scope={3:"tabela_textual_agrupada",6:"diagramas_em_sequencia",8:"tabela_textual",9:"formula_visual_qa_focal",17:"diagrama_e_opcoes_visuais_literais"}.get(pos,"diagrama_descrita" if pos in figpos else "sem_figura")
    _exigir(scope==expected_scope)
    # Scope attested is explicitly focal on Q09. Never infer full visual QA.
    vis=pre["qa_escopo_visual"];_shape(vis,"inspecao acessibilidade_integral_atestada")
    visual="parcial_focal_formulas" if pos==9 else "recorte_integral"
    _exigir(vis["inspecao"]==visual and vis["acessibilidade_integral_atestada"] is False)
    norm_n={7:1,9:2,12:1,17:2}.get(pos,0);ins_n={9:2,17:5}.get(pos,0)
    norm=_rows(pre["evidencia_normalizacoes_visuais"],norm_n,norm_n)
    ins=_rows(pre["evidencia_insercoes_visuais_literal"],ins_n,ins_n)
    allow={"enunciado":" ".join(stem),**opts};seen=set()
    for x in norm:
        _shape(x,"campo nativo visual");field=x["campo"];old=_text(x["nativo"],300);new=_text(x["visual"],300)
        _exigir(field=="enunciado" and old!=new and new in allow[field] and (field,old,new) not in seen)
        _exigir(_one(b,"SELECT instr(texto,?)>0 FROM raw_provao__questao WHERE id=?",(old,id))[0]==1)
        seen.add((field,old,new))
    expected={}
    if pos==9:
        _exigir(set(formula)=={"bloco_2","bloco_5"})
        expected={k:("enunciado",v) for k,v in formula.items()}
    elif pos==17:
        _exigir(not formula)
        expected={f"opcao_{l}":(f"alternativa_{l}",opts[f"alternativa_{l}"]) for l in "ABCDE"}
        b.create_function("native_options_empty",1,_native_options_empty,deterministic=True)
        _exigir(_one(b,"SELECT native_options_empty(texto) FROM raw_provao__questao WHERE id=?",(id,))[0]==1)
    else:_exigir(not formula)
    seen=set()
    for x in ins:
        _shape(x,"campo local visual nativo_ausente");loc=x["local"];literal=_text(x["visual"],300)
        _exigir(type(loc) is str and loc in expected and loc not in seen and x["nativo_ausente"] is True and (x["campo"],literal)==expected[loc])
        _exigir(_one(b,"SELECT instr(texto,?)=0 FROM raw_provao__questao WHERE id=?",(literal,id))[0]==1)
        seen.add(loc)
    _exigir(seen==set(expected) and mode==("notacao_visual_conferida" if norm or ins else "texto_nativo_cotejado_visual"))
    core={k:pre[k] for k in ("texto_auxiliar_sha256","texto_auxiliar_utf8_bytes","alternativas_json","asset_alt","pacote_json_sha256","sidecar")}
    return core,len(norm),len(ins),visual

def _representacao_v5(b,a,r):
    qa=r["qa_sha256"];id=r["id_ocorrencia"]
    if qa not in NEW_AC:
        _exigir(id not in NEW_AC_IDS)
        return v4._representacao_v4(b,a,r)
    pv=qa==PV25_QA
    autor,n,ids=NEW_AC[qa]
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
    extra={}
    if pv:
        pos=o["posicao"]
        _exigir(type(pos) is int and pos in PV25_POS and id==f"{PV25_CID}-q{pos:02d}" and
          (o["slot"],o["exame"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==
          ("provao","provao",PV25_CID,"principal","principal",2025,2,2) and
          tuple(_one(b,"SELECT variante,disciplina FROM ocorrencia WHERE id=?",(id,)))==("V1","Matemática"))
        core,norm,ins,visual=_payload_pv25(b,id,payload,pre,pos,r["modo"],r["escopo_figura"])
        v1._base_pv(b,o,ev,core)
        extra={"normalizacoes_visuais_conferidas":norm,"insercoes_visuais_literais_conferidas":ins,
               "qa_escopo_visual":visual,"correcao_qa_cas_presente":False}
    else:
        year,year_app,pos,cid=EN_NEW_IDS[id]
        _exigir((o["slot"],o["exame"],o["edicao"],o["posicao"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["dia"],o["idioma"],o["serie"])==
           ("enem","enem",year,pos,cid,"regular","regular",2,"comum",None) and
           tuple(_one(b,"SELECT ano_aplicacao,variante FROM ocorrencia WHERE id=?",(id,)))==(year_app,"C7-Azul"))
        v1._payload_en(payload,r["modo"],r["escopo_figura"]);v1._base_en(b,o,ev,pre)
    return {"situacao":"representacao_privada_proposta","id":id,"versao":1,"tipo":r["tipo"],"modo":r["modo"],"escopo_visual":r["escopo_figura"],
      "tipo_conteudo_base":o["tipo_conteudo"],"texto_base_estruturado":bool(o["tem_texto"]),"opcoes_base_estruturadas":bool(o["tem_opcoes_texto"]),
      "contexto_acessivel_pendente_base":o["acessibilidade_pendente"],"payload":payload,**extra,
      "qa_independente_escopo_proposta":True,"acessibilidade_integral_atestada":False,"substitui_base":False,
      "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,"treino_ativo":False,"pontuavel":False,"publicado":False}

def _parent_child_v5(e,r):
    ah,qh,cid=r["autor_sha256"],r["qa_sha256"],r["caderno_id"]
    _exigir(ah in PARENTS and (ah,qh,cid) in CHILD)
    p=_one(e,"SELECT qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil FROM recebimento WHERE autor_sha256=?",(ah,))
    l=_one(e,"SELECT qa_schema,quantidade FROM lote WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))
    _exigir(tuple(p)==PARENTS[ah] and tuple(l)==CHILD[(ah,qh,cid)] and p[0]==qh)
    return p[4]

def _access_link_new(a,e,r):
    """Retain source access102 generation4. Current access131 must carry
    the exact bound row, including post-CAS payload. No relabel to gen5."""
    id=r["id"];_exigir(id in C161_IDS)
    z=_one(e,"""SELECT acesso_origem_sha256,acesso_origem_geracao,tipo,versao,payload_sha256,preimage_sha256,autor_acesso_sha256,qa_acesso_sha256,
      resultado,escopo,asset_sha256,asset_bytes,pagina_pdf,qa_didatica_distinta FROM vinculo_acessibilidade WHERE id=?""",(id,))
    _exigir(z[0]==v4.ACESS_SHA_V4 and type(z[1]) is int and z[1]==4 and z[2]=="transcricao_enunciado_opcoes" and
      type(z[3]) is int and z[3]==1 and z[6]==v4.PV26_AUTOR and z[7]==v4.PV26_QA and z[8]=="GO_SIDECAR_PRIVADO" and
      type(z[13]) is int and z[13]==1 and tuple(z[10:13])==(r["asset_sha256"],r["asset_bytes"],r["pagina_pdf"]))
    pos=r["posicao"]
    if pos in v4.PV26_CAS:_exigir(z[4]==v4.PV26_CAS[pos]["post_estrutura_sha256"])
    y=_one(a,"""SELECT r.tipo,r.versao,r.payload_sha256,r.preimage_sha256,r.autor_sha256,r.qa_sha256,p.resultado,p.escopo,
      e.asset_sha256,e.asset_bytes,e.pagina_pdf,r.slot,r.origem_id,r.direitos,r.qa_humana,r.acessibilidade_integral,r.folha_definitiva,r.publicavel,r.treino_ativo,r.pontuavel,r.publicado
      FROM representacao r JOIN parecer_transcricao p USING(id_ocorrencia,tipo,versao)
      JOIN evidencia_recorte e USING(id_ocorrencia,tipo,versao) WHERE r.id_ocorrencia=? AND r.tipo=? AND r.versao=?""",(id,z[2],z[3]))
    _exigir(tuple(y)==(*tuple(z[2:13]),"provao",id,0,0,0,0,0,0,0,0))
    return True

def _physics_scope_new(e,id):
    _exigir(id in FIS_NEW_IDS)
    p=_one(e,"SELECT qa_escopo,inspecao_recorte,ressalva_questao,elegibilidade_integral_atestada FROM escopo_fisica WHERE id=?",(id,))
    _exigir(tuple(p)==("somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id in NEW_PARTIAL else "integral_recorte",int(id in NEW_RESSALVAS),0))
    return {"qa_escopo":p[0],"inspecao_recorte":p[1],"ressalva_questao":bool(p[2]),"elegibilidade_integral_atestada":False}

def _erro_v5(b,a,e,r):
    id=r["id"];ah=r["autor_sha256"]
    if ah not in NEW_ER_AUTORS:
        _exigir(id not in NEW_ER_IDS)
        return v4._erro_v4(b,a,e,r)
    perfil=_parent_child_v5(e,r)
    if ah==C251_AUTOR:
        _exigir(perfil=="legado_caderno" and id in C251_IDS)
        qh,cid,year,serie,day,ap,apf,positions,disc=C251_QA,PV25_CID,2025,2,2,"principal","principal",C251_POS,"Matemática"
        # Coexistence is not formal provenance. Q11 has no representation.
        _exigir(_one(e,"SELECT count(*) FROM vinculo_acessibilidade WHERE id=?",(id,))[0]==0)
        coexist=v1._maybe(a,"SELECT id_ocorrencia FROM representacao WHERE id_ocorrencia=?",(id,)) is not None
        _exigir(coexist==(id in PV25_IDS))
        annotations={"vinculo_acessibilidade_verificado":False,"coexistencia_representacao_sem_vinculo_formal":coexist}
    elif ah==C161_AUTOR:
        _exigir(perfil=="matematica_acessibilidade" and id in C161_IDS)
        qh,cid,year,serie,day,ap,apf,positions,disc=C161_QA,v4.PV26_CID,2026,1,2,"extra","reaplicacao",C161_POS,"Matemática"
        annotations={"vinculo_acessibilidade_verificado":_access_link_new(a,e,r),"origem_vinculo_acessibilidade_geracao":4}
    else:
        _exigir(perfil=="fisica_multi_caderno" and ah in FIS_NEW and id in FIS_NEW_IDS)
        qh,books=FIS_NEW[ah];cid=r["caderno_id"];_exigir(cid in books)
        year,serie,ap,apf,positions=books[cid];day,disc=1,"Física"
        annotations={"escopo_fisica":_physics_scope_new(e,id)}
    o=v1._target(b,id);pos=o["posicao"]
    _exigir(r["qa_sha256"]==qh and r["caderno_id"]==cid and type(pos) is int and pos in positions and id==f"{cid}-q{pos:02d}" and
      (o["slot"],o["exame"],o["idioma"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==
       ("provao","provao",None,cid,ap,apf,year,serie,day) and
       tuple(_one(b,"SELECT variante,disciplina FROM ocorrencia WHERE id=?",(id,)))==("V1",disc) and
       o["tipo_conteudo"]=="recorte_integral_texto_auxiliar" and (o["tem_texto"],o["tem_opcoes_texto"],o["tem_erro_comum"],o["tem_resolucao"],o["n_assets"])==(0,0,0,1,1))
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

def _validar_v5(b,a,e):
    _exigir(_one(b,"SELECT valor FROM metadado WHERE chave='schema'")[0]=="prepara-banco-privado-unificado-v1" and
      _one(b,"SELECT valor FROM metadado WHERE chave='gates'")[0]=="todos fechados" and
      _one(b,"SELECT sha256 FROM banco WHERE slot='provao' AND funcao='conteudo_privado'")[0]==v1.ORIGEM_PV_SHA)
    v1._tables(a,("sidecar_meta","lote","representacao","evidencia_recorte","parecer_transcricao"))
    v1._tables(e,("manifesto","recebimento","lote","complemento_erro_comum","vinculo_acessibilidade","escopo_fisica"))
    _exigir(tuple(_one(a,"SELECT id,schema_version,base_sha256,finalidade,geracao,anterior_sha256 FROM sidecar_meta"))==
       (1,1,BASE_SHA,"revisao_acessibilidade_privada",5,v4.ACESS_SHA_V4))
    _exigir(tuple(_one(e,"""SELECT id,schema,base_sha256,origem_sha256,escopo,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado,
        geracao,anterior_sha256,acesso_origem_sha256,acesso_origem_geracao FROM manifesto"""))==
       (1,"prepara-erro-comum-privado-sidecar-v2",BASE_SHA,v1.ORIGEM_PV_SHA,"complemento_didatico_privado_offline",0,0,0,0,0,0,
        5,v4.ERRO_SHA_V4,v4.ACESS_SHA_V4,4))
    la=list(a.execute("SELECT qa_sha256,total,autores_sha_json,status FROM lote"));_exigir(len(la)==10 and {x[0] for x in la}==set(AC_LOTES_V5))
    for q,n,au,s in la:
        au=_rows(_json(au),1,3);_exigir((n,set(au))==AC_LOTES_V5[q] and len(set(au))==len(au) and s=="go_escopo_privado_candidato" and
           _one(a,"SELECT count(*) FROM representacao WHERE qa_sha256=?",(q,))[0]==n)
    p=list(e.execute("SELECT autor_sha256,qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil FROM recebimento"))
    _exigir(len(p)==15 and {x[0]:tuple(x[1:]) for x in p}==PARENTS)
    for ah,qh,qs,nl,ni,perfil in p:
        _exigir(tuple(_one(e,"SELECT count(*),sum(quantidade) FROM lote WHERE autor_sha256=? AND qa_sha256=? AND qa_schema=?",(ah,qh,qs)))==(nl,ni))
    el=list(e.execute("SELECT autor_sha256,qa_sha256,caderno_id,qa_schema,quantidade FROM lote"))
    _exigir(len(el)==31 and {tuple(x[:3]):tuple(x[3:]) for x in el}==CHILD)
    for ah,qh,cid,qs,n in el:
        _exigir(_one(e,"SELECT count(*) FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))[0]==n)
    _exigir(tuple(_one(a,"SELECT count(*),count(DISTINCT id_ocorrencia) FROM representacao"))==(131,131) and
       _one(a,"SELECT count(*) FROM evidencia_recorte")[0]==131 and _one(a,"SELECT count(*) FROM parecer_transcricao")[0]==131 and
       tuple(_one(e,"SELECT count(*),count(DISTINCT id) FROM complemento_erro_comum"))==(176,176))
    _exigir(_one(e,"SELECT count(*) FROM vinculo_acessibilidade")[0]==34 and _one(e,"SELECT count(*) FROM escopo_fisica")[0]==42)
    ar=set();er=set();acnew=set();ern=set();tally={}
    for r in a.execute("SELECT * FROM representacao"):
        _representacao_v5(b,a,r);id=r["id_ocorrencia"];ar.add(id)
        k=(r["slot"],r["tipo"]);tally[k]=tally.get(k,0)+1
        if r["qa_sha256"] in NEW_AC:acnew.add(id)
    _exigir(tally=={("provao","transcricao_enunciado_opcoes"):51,("enem","transcricao_enunciado_opcoes"):75,("fuvest2018","descricao_visual_parcial"):5}
       and acnew==NEW_AC_IDS)
    for r in e.execute("SELECT * FROM complemento_erro_comum"):
        _erro_v5(b,a,e,r);id=r["id"];er.add(id)
        if r["autor_sha256"] in NEW_ER_AUTORS:ern.add(id)
    links={r[0] for r in e.execute("SELECT id FROM vinculo_acessibilidade")}
    scopes={r[0] for r in e.execute("SELECT id FROM escopo_fisica")}
    _exigir(ern==NEW_ER_IDS and links==LINK_IDS and scopes==FIS_IDS and len(ar)==131 and len(er)==176)
    _exigir(tuple(_one(e,"SELECT count(*),sum(quantidade),count(DISTINCT caderno_id) FROM lote"))==(31,176,22))
    _exigir(tuple(_one(e,"SELECT sum(acesso_origem_geracao=3),sum(acesso_origem_geracao=4) FROM vinculo_acessibilidade"))==(22,12))
    _exigir(tuple(_one(e,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao) FROM escopo_fisica"))==(39,3,3))
    inter=ar&er;only_coexist=inter-links
    _exigir(links<=inter and only_coexist==PV25_IDS and len(inter)==46 and len(ar|er)==261)
    return {"geracao":5,"representacoes":131,"transcricoes":126,"descricoes_visuais_parciais":5,"erros_comuns_complementares":176,
      "vinculos_acessibilidade":len(links),"coexistencia_sem_vinculo_formal":len(only_coexist),"escopos_fisica":len(scopes),
      "intersecao_ids":len(inter),"ids_complementados_distintos":len(ar|er),"acessibilidade_integral_atestada":0,
      "aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}

def abrir_complementos_privados(base,acessibilidade,erros_comuns,*,modo,base_sha256,acessibilidade_sha256,erros_comuns_sha256):
    if type(modo) is str and modo in (MODO_V1,MODO_V2,MODO_V3,MODO_V4):
        return v4.abrir_complementos_privados(base,acessibilidade,erros_comuns,modo=modo,base_sha256=base_sha256,
            acessibilidade_sha256=acessibilidade_sha256,erros_comuns_sha256=erros_comuns_sha256)
    cs=[];checks=[]
    try:
        _exigir(type(modo) is str and modo==MODO_V5 and all(_sha(x) for x in (base_sha256,acessibilidade_sha256,erros_comuns_sha256)) and
              (base_sha256,acessibilidade_sha256,erros_comuns_sha256)==(BASE_SHA,ACESS_SHA_V5,ERRO_SHA_V5))
        for p,(h,n) in zip((base,acessibilidade,erros_comuns),PINS_V5):
            c,f=v1._open(p,h,n);cs.append(c);checks.append(f)
        summary=_validar_v5(*cs)
        for f in checks:f()
        return _LeitorV5(cs,checks,summary)
    except _EXC:
        for c in cs:c.close()
        raise ValueError("complementos_indisponiveis") from None

class _LeitorV5(v1._Leitor):
    # Explicit metadata-only distinction between coexistence and a sealed link.
    # V1-V4 objects retain their unchanged estado() DTO.
    def estado(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,a,e=self._cs
            r=v1._maybe(a,"SELECT tipo,versao,modo,escopo_figura FROM representacao WHERE id_ocorrencia=?",(id,))
            x=v1._maybe(e,"SELECT qa_independente_erro_comum FROM complemento_erro_comum WHERE id=?",(id,))
            z=v1._maybe(e,"SELECT acesso_origem_geracao FROM vinculo_acessibilidade WHERE id=?",(id,))
            _exigir(r is not None or x is not None);v1._target(b,id)
            have_both=r is not None and x is not None
            _exigir((z is not None)==(id in LINK_IDS) and (have_both and z is None)==(id in PV25_IDS))
            if z is not None:_exigir(have_both and z[0]==(4 if id in C161_IDS else 3))
            visual=None if r is None or id not in PV25_IDS else ("parcial_focal_formulas" if id==f"{PV25_CID}-q09" else "recorte_integral")
            ret={"situacao":"complementos_privados","id":id,"representacao":None if r is None else dict(r),"erro_comum_complementar":x is not None,
                 "vinculo_formal_acessibilidade_verificado":z is not None,"origem_vinculo_acessibilidade_geracao":None if z is None else z[0],
                 "coexistencia_sem_vinculo_formal":have_both and z is None,"qa_escopo_visual_lote_novo":visual,
                 "acessibilidade_integral_atestada":False,"aplicado_base":False,"treino_ativo":False,"pontuavel":False,"publicado":False}
            self._check();return ret
        except _EXC:return {"situacao":"indisponivel"}

    def ler_representacao(self,id,*,versao):
        try:
            self._check();_exigir(v1._id(id) and type(versao) is int and versao==1)
            b,a,_=self._cs
            r=v1._maybe(a,"SELECT * FROM representacao WHERE id_ocorrencia=? AND versao=?",(id,versao));_exigir(r is not None)
            out=_representacao_v5(b,a,r);self._check();return out
        except _EXC:return {"situacao":"indisponivel"}
    def ler_erro_comum(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,a,e=self._cs
            r=v1._maybe(e,"SELECT * FROM complemento_erro_comum WHERE id=?",(id,));_exigir(r is not None)
            out=_erro_v5(b,a,e,r);self._check();return out
        except _EXC:return {"situacao":"indisponivel"}
