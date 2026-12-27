"""Offline reader V4 for the two sealed generation-4 sidecars.
Add-only: V1/V2/V3 modes delegate to their original modules. No writes, HTTP,
account authorization, score, accessible release, or publication.
"""
import consulta_complementos_privados as v1
import consulta_complementos_privados_v2 as v2
import consulta_complementos_privados_v3 as v3

MODO_V1=v1.MODO
MODO_V2=v2.MODO_V2
MODO_V3=v3.MODO_V3
MODO_V4="somente-complementos-editoriais-privados-v4"
BASE_SHA=v1.BASE_SHA
ACESS_SHA_V1=v1.ACESS_SHA; ERRO_SHA_V1=v1.ERRO_SHA
ACESS_SHA_V2=v2.ACESS_SHA_V2; ERRO_SHA_V2=v2.ERRO_SHA_V2
ACESS_SHA_V3=v3.ACESS_SHA_V3; ERRO_SHA_V3=v3.ERRO_SHA_V3
ACESS_SHA_V4="1eeaa7b600afb92460d5ae9ae3f571e996602d1fea97c916ddc54a7cc2377f4d"
ERRO_SHA_V4="8a666d6ba638167a200c9397821b93df1796be920fc3bc36bf3a057b120e512b"
PINS_V4=((BASE_SHA,416501760),(ACESS_SHA_V4,401408),(ERRO_SHA_V4,225280))

PV26_QA="4dcde1c4aa9908327a6b4781b43d84639a6586c36ec759138cc674e048198f42"
PV26_AUTOR="afaa59f0e5fc2333c91bc968210e4d1ce39fb6b6da44b88070d4597ed8b0e2e9"
PV26_CID="provao-sp-2026-seed2602-serie1-extra-v1-d2-c161"
PV26_NORM={1:0,2:0,4:1,6:0,7:1,8:2,9:4,10:1,12:0,13:9,14:0,15:0,16:0,17:1,18:0}
PV26_IDS=frozenset(f"{PV26_CID}-q{i:02d}" for i in PV26_NORM)
PV26_CAS={
  8:{"campo":"estrutura.figura.descricao","pre_campo_sha256":"06bd4f84300dd9b197b7c5e3b5522397e5d03c5ed46e883ccd4bc0129604aa5c",
     "post_campo_sha256":"1fdc63ead1cf83d2b634d975d83c78e108b222c2fb784a2ac30e3c5a51a309b3",
     "pre_estrutura_sha256":"0bc759665e7ead80ae94f2798a4c8dc164f95d599d939443b6a554e7ba046b89",
     "post_estrutura_sha256":"b7d452c58e0c176e8e23e8445e6bf179a5445ee0ddb18efcd1e1c538be275900"},
  10:{"campo":"estrutura.figura.descricao","pre_campo_sha256":"dba0acf6b63facc4cee43b96669c51c0a79046190d860d131c57ed759c903316",
      "post_campo_sha256":"c3e86f90ab57dd690f007c312c044502ccf569f93bbf485579d34430da078741",
      "pre_estrutura_sha256":"2eec2e73fdd7ca0839b59b573d8d201f27a7cb87f27ec24ab67349227875ed50",
      "post_estrutura_sha256":"d775c30bd3f83e378e484515e71f3ab70986025b309beb5623ca695732d0e92c"}
}
EN5_QA="f099846fad1b5ddb0af3d060af816bce575018b6ee3f0ee19aef2ef7b78df1c0"
EN5_AUTOR="34e205471cebb6f1dff174cd2d411f46d045b2940c3495aec13255c4fbbd6896"
EN5_POS={2017:(180,),2018:(175,),2019:(151,153,158),2020:(138,144,161),2022:(146,172,174),2025:(162,171),2026:(150,171)}
EN5_IDS={
   f"enem-{year}-regular-nacional-d2-c7-azul-q{p:03d}-comum":(year,2021 if year==2020 else year,p,f"enem-{year}-regular-nacional-d2-c7-azul")
   for year,positions in EN5_POS.items() for p in positions
}
AC_LOTES_V4={**v3.AC_LOTES_V3,PV26_QA:(15,{PV26_AUTOR}),EN5_QA:(15,{EN5_AUTOR})}
MATH={
"94f93c65e8cdeee844189910c6a861d49aeb63ef29d0d29bbeac8f02e4f7aa0c":
 ("9d8344b28a634b308f35fe0135a15122d757ae6a87ea73cf7b592f502bc8d788",
 "provao-sp-2024-seed2405-serie1-extra-v1-d2-c161",1,"extra","reaplicacao",(1,2,3,6,7,9,10,16,17)),
"d06e12f190be2cad908f4974baf4c8281cc1b80577f5d2fdb854b64aa55541b1":
 ("7fd21fac62f7d0e393d08506bac6c7570ed731d7cb2e5e7127d0e5b2f069a0dd",
 "provao-sp-2024-seed2405-serie2-principal-v1-d2-c251",2,"principal","principal",(3,4,5,9,10,15)),
"8909188f8af75ccadc324d70cf7b5e0b528286d85b9bd06cec3f5aee1b708a8c":
 ("99f2a8e5629f2e60830e22bb17e490149414bfa114b3a32a9057ca01c8302e81",
 "provao-sp-2024-seed2405-serie3-principal-v1-d2-c351",3,"principal","principal",(2,7,9,13,16,17,18)),
}
FIS_AUTOR="84dfecfdb37a7d55a6256d5845d872436bc5af0649d5cb1bdfbc186a3689cb7e"
FIS_QA="e57dbc609f70586dd7c280767a466187772a3f582f3a42c3b78baad6e8de1cfa"
FIS_SCHEMA="prepara.qa_independente.erro_comum.provao.multi_caderno_fisica.v1"
MATH_SCHEMA="prepara.qa.independente.erro_comum_privado/1"
FIS={
 "provao-sp-2024-seed2405-serie2-extra-v1-d1-c211":(2024,2,"extra","reaplicacao",(25,26,28,29)),
 "provao-sp-2024-seed2405-serie3-principal-v1-d1-c301":(2024,3,"principal","principal",(28,29,30,31)),
 "provao-sp-2025-seed2503-serie2-extra-v1-d1-c211":(2025,2,"extra","reaplicacao",(25,26,29,30)),
}
MATH_IDS=frozenset(f"{t[1]}-q{p:02d}" for t in MATH.values() for p in t[5])
FIS_IDS=frozenset(f"{c}-q{p:02d}" for c,t in FIS.items() for p in t[4])
PARTIAL="provao-sp-2024-seed2405-serie3-principal-v1-d1-c301-q28"
RESSALVAS=frozenset(("provao-sp-2024-seed2405-serie2-extra-v1-d1-c211-q28","provao-sp-2024-seed2405-serie3-principal-v1-d1-c301-q31"))
# Per-child identity including caderno; no single-caderno fiction for Physics.
PARENTS={h:(q,qs,1,n,"legado_caderno") for h,(q,c,n,qs) in v3.ER_LOTES_V3.items()}
PARENTS.update({h:(x[0],MATH_SCHEMA,1,len(x[5]),"matematica_acessibilidade") for h,x in MATH.items()})
PARENTS[FIS_AUTOR]=(FIS_QA,FIS_SCHEMA,3,12,"fisica_multi_caderno")
CHILD={(h,q,c):(qs,n) for h,(q,c,n,qs) in v3.ER_LOTES_V3.items()}
CHILD.update({(h,x[0],x[1]):(MATH_SCHEMA,len(x[5])) for h,x in MATH.items()})
CHILD.update({(FIS_AUTOR,FIS_QA,c):(FIS_SCHEMA,4) for c in FIS})
_EXC=(ValueError,TypeError,OSError,v1.sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError)
_exigir=v1._exigir;_one=v1._one;_json=v1._json;_sha=v1._sha;_shat=v1._shat
_int=v1._int;_rows=v1._rows;_shape=v1._shape;_text=v1._text;_flags=v1._flags

def _payload_pv26(o,pre,pos,mode,scope,h):
    _exigir(type(pos) is int and pos in PV26_NORM)
    _shape(o,"blocos_enunciado alternativas figura")
    _shape(pre,"texto_auxiliar_sha256 texto_auxiliar_utf8_bytes alternativas_json asset_alt pacote_json_sha256 sidecar evidencia_normalizacoes_visuais",
       "correcao_qa_cas" if pos in PV26_CAS else "")
    blocks=_rows(o["blocos_enunciado"],1,20);stem=[];tables=0
    dims={7:(2,4),13:(5,1)}
    for b in blocks:
        _exigir(type(b) is dict)
        if b.get("tipo")=="paragrafo":
            _shape(b,"tipo texto");stem.append(_text(b["texto"]))
        elif b.get("tipo")=="tabela_textual" and pos in dims:
            _shape(b,"tipo cabecalhos linhas");tables+=1
            nc,nr=dims[pos]
            heads=_rows(b["cabecalhos"],nc,nc)
            if pos==13:
                _exigir(type(heads[0]) is str and heads[0]=="")
                for s in heads[1:]:_text(s,200)
            else:
                for s in heads:_text(s,200)
            lines=[tuple(_text(s,200) for s in _rows(row,nc,nc)) for row in _rows(b["linhas"],nr,nr)]
            _exigir(len(set(heads))==nc and len(set(lines))==nr)
            stem.extend(heads);stem.extend(s for row in lines for s in row)
        else:raise v1._Negada("complemento_indisponivel")
    _exigir(tables==(1 if pos in dims else 0))
    if pos in dims:_exigir(len(blocks)==3 and blocks[1]["tipo"]=="tabela_textual")
    opts={}
    for label,a in zip("ABCDE",_rows(o["alternativas"],5,5)):
        _shape(a,"rotulo texto");_exigir(a["rotulo"]==label);opts["alternativa_"+label]=_text(a["texto"])
    _exigir(len(set(opts.values()))==5)
    g=o["figura"]
    figs={6:1,8:1,9:1,10:1,12:1,16:2}
    if pos in figs:
        _shape(g,"tipo descricao inserir_apos_bloco origem rotulos_nativos_incorporados")
        _exigir(g["tipo"]=="diagrama" and g["origem"]=="recorte_visual_original_conferido" and
           _int(g["inserir_apos_bloco"],1,len(blocks)) and g["inserir_apos_bloco"]==figs[pos] and
           g["rotulos_nativos_incorporados"]==(["(Figura fora de escala)"] if pos==8 else []))
        d=_text(g["descricao"]);stem.append(d)
        for l in _rows(g["rotulos_nativos_incorporados"],0,100):
            # Only this punctuation-equivalence in the sealed Q08 post-CAS.
            equivalente=pos==8 and l=="(Figura fora de escala)" and "Figura fora de escala." in d
            _exigir(_text(l) in d or equivalente);stem.append(l)
        _exigir(scope=="diagrama_descrita")
    else:_exigir(g is None and scope==("tabela_textual" if pos in dims else "sem_figura"))
    _exigir(mode==("notacao_visual_conferida" if pos in (4,7,8,9,10,13,17) else "texto_nativo_cotejado_visual"))
    allow={"enunciado":" ".join(stem),**opts};seen=set()
    changes=_rows(pre["evidencia_normalizacoes_visuais"],PV26_NORM[pos],PV26_NORM[pos])
    for c in changes:
        _shape(c,"campo nativo visual");field=c["campo"];old=_text(c["nativo"],200);new=_text(c["visual"],200)
        _exigir(type(field) is str and field in allow and old!=new and new in allow[field] and (field,old,new) not in seen)
        seen.add((field,old,new))
    if pos in PV26_CAS:
        x=pre.get("correcao_qa_cas");_shape(x,"campo pre_campo_sha256 post_campo_sha256 pre_estrutura_sha256 post_estrutura_sha256")
        _exigir(x==PV26_CAS[pos] and h==x["post_estrutura_sha256"] and _shat(g["descricao"])==x["post_campo_sha256"])
    else:_exigir("correcao_qa_cas" not in pre)
    core={k:pre[k] for k in ("texto_auxiliar_sha256","texto_auxiliar_utf8_bytes","alternativas_json","asset_alt","pacote_json_sha256","sidecar")}
    return core,len(changes),pos in PV26_CAS

def _representacao_v4(b,a,r):
    qa=r["qa_sha256"];id=r["id_ocorrencia"]
    if qa not in (PV26_QA,EN5_QA):
        _exigir(id not in PV26_IDS and id not in EN5_IDS)
        return v3._representacao_v3(b,a,r)
    pv=qa==PV26_QA
    _exigir((id in PV26_IDS if pv else id in EN5_IDS) and r["autor_sha256"]==(PV26_AUTOR if pv else EN5_AUTOR) and
        r["tipo"]=="transcricao_enunciado_opcoes" and type(r["versao"]) is int and r["versao"]==1 and r["status"]=="qa_escopo_privado_go_candidato")
    _flags(r,v1._GATES_AC);o=v1._target(b,id)
    _exigir((r["slot"],r["origem_id"],r["chave_documental"],r["tipo_conteudo_origem"],r["pagina_pdf"])==
              (o["slot"],o["origem_id"],o["chave_documental"],o["tipo_conteudo"],o["pagina_pdf"]))
    _exigir(_sha(r["payload_sha256"]) and _sha(r["preimage_sha256"]) and _shat(r["payload_json"])==r["payload_sha256"] and
       len(r["payload_json"].encode("utf8"))==r["payload_utf8_bytes"] and _shat(r["preimage_json"])==r["preimage_sha256"])
    payload=_json(r["payload_json"]);pre=_json(r["preimage_json"])
    l=_one(a,"SELECT total,autores_sha_json,status FROM lote WHERE qa_sha256=?",(qa,))
    _exigir(l[0]==15 and _json(l[1])==[r["autor_sha256"]] and l[2]=="go_escopo_privado_candidato")
    pk=(id,r["tipo"],r["versao"])
    ev=_one(a,"SELECT * FROM evidencia_recorte WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    pa=_one(a,"SELECT parecer_sha256,payload_sha256,escopo,resultado FROM parecer_transcricao WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    _exigir(ev["slot"]==o["slot"] and v1._id(ev["asset_id"]) and _sha(ev["asset_sha256"]) and _int(ev["asset_bytes"],1,4*1024*1024) and
       _sha(ev["prova_sha256"]) and _sha(ev["folha_sha256"]) and tuple(pa)==(qa,r["payload_sha256"],r["modo"]+"|"+r["escopo_figura"],"GO_SIDECAR_PRIVADO"))
    extra={}
    if pv:
        pos=o["posicao"]
        _exigir(type(pos) is int and pos in PV26_NORM and id==f"{PV26_CID}-q{pos:02d}" and
           (o["slot"],o["exame"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==
           ("provao","provao",PV26_CID,"extra","reaplicacao",2026,1,2))
        core,n,cas=_payload_pv26(payload,pre,pos,r["modo"],r["escopo_figura"],r["payload_sha256"])
        # Exact native span must exist in the pinned auxiliary layer, without
        # returning it or expanding the normalized representation.
        for c in pre["evidencia_normalizacoes_visuais"]:
            _exigir(_one(b,"SELECT instr(texto,?)>0 FROM raw_provao__questao WHERE id=?",(c["nativo"],id))[0]==1)
        v1._base_pv(b,o,ev,core)
        extra={"normalizacoes_visuais_conferidas":n,"correcao_qa_cas_presente":cas}
    else:
        year,year_app,pos,cid=EN5_IDS[id]
        _exigir((o["slot"],o["exame"],o["edicao"],o["posicao"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["dia"],o["idioma"],o["serie"])==
           ("enem","enem",year,pos,cid,"regular","regular",2,"comum",None) and
           tuple(_one(b,"SELECT ano_aplicacao,variante FROM ocorrencia WHERE id=?",(id,)))==(year_app,"C7-Azul"))
        v1._payload_en(payload,r["modo"],r["escopo_figura"]);v1._base_en(b,o,ev,pre)
    return {"situacao":"representacao_privada_proposta","id":id,"versao":1,"tipo":r["tipo"],"modo":r["modo"],"escopo_visual":r["escopo_figura"],
      "tipo_conteudo_base":o["tipo_conteudo"],"texto_base_estruturado":bool(o["tem_texto"]),"opcoes_base_estruturadas":bool(o["tem_opcoes_texto"]),
      "contexto_acessivel_pendente_base":o["acessibilidade_pendente"],"payload":payload,**extra,
      "qa_independente_escopo_proposta":True,"acessibilidade_integral_atestada":False,"substitui_base":False,
      "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,"treino_ativo":False,"pontuavel":False,"publicado":False}

def _parent_child(e,r):
    ah=r["autor_sha256"];qh=r["qa_sha256"];cid=r["caderno_id"]
    _exigir(ah in PARENTS and (ah,qh,cid) in CHILD)
    p=_one(e,"SELECT qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil FROM recebimento WHERE autor_sha256=?",(ah,))
    l=_one(e,"SELECT qa_schema,quantidade FROM lote WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))
    _exigir(tuple(p)==PARENTS[ah] and tuple(l)==CHILD[(ah,qh,cid)] and p[0]==qh)
    return p[4]

def _access_link(a,e,r):
    """Original QA provenance is the exact access72 SHA. Current access102,
    which declares that predecessor, must still contain equal row hashes."""
    id=r["id"]
    z=_one(e,"""SELECT acesso_origem_sha256,acesso_origem_geracao,tipo,versao,payload_sha256,preimage_sha256,autor_acesso_sha256,qa_acesso_sha256,
        resultado,escopo,asset_sha256,asset_bytes,pagina_pdf,qa_didatica_distinta FROM vinculo_acessibilidade WHERE id=?""",(id,))
    _exigir(z[0]==ACESS_SHA_V3 and z[1]==3 and z[2]=="transcricao_enunciado_opcoes" and type(z[3]) is int and z[3]==1 and z[8]=="GO_SIDECAR_PRIVADO" and
       type(z[13]) is int and z[13]==1 and tuple(z[10:13])==(r["asset_sha256"],r["asset_bytes"],r["pagina_pdf"]))
    y=_one(a,"""SELECT r.tipo,r.versao,r.payload_sha256,r.preimage_sha256,r.autor_sha256,r.qa_sha256,p.resultado,p.escopo,
        e.asset_sha256,e.asset_bytes,e.pagina_pdf,r.slot,r.origem_id,r.direitos,r.qa_humana,r.acessibilidade_integral,r.folha_definitiva,r.publicavel,r.treino_ativo,r.pontuavel,r.publicado
        FROM representacao r JOIN parecer_transcricao p USING(id_ocorrencia,tipo,versao)
        JOIN evidencia_recorte e USING(id_ocorrencia,tipo,versao) WHERE r.id_ocorrencia=? AND r.tipo=? AND r.versao=?""",(id,z[2],z[3]))
    _exigir(tuple(y)==(*tuple(z[2:13]),"provao",id,0,0,0,0,0,0,0,0))
    return True

def _physics_scope(e,id):
    p=_one(e,"SELECT qa_escopo,inspecao_recorte,ressalva_questao,elegibilidade_integral_atestada FROM escopo_fisica WHERE id=?",(id,))
    _exigir(tuple(p)==("somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id==PARTIAL else "integral_recorte",int(id in RESSALVAS),0))
    return {"qa_escopo":p[0],"inspecao_recorte":p[1],"ressalva_questao":bool(p[2]),"elegibilidade_integral_atestada":False}

def _erro_v4(b,a,e,r):
    perfil=_parent_child(e,r);id=r["id"];ah=r["autor_sha256"]
    if perfil=="legado_caderno":
        _exigir(id not in MATH_IDS and id not in FIS_IDS and ah in v3.ER_LOTES_V3)
        return v3._erro_v3(b,e,r)
    if perfil=="matematica_acessibilidade":
        _exigir(ah in MATH and id in MATH_IDS)
        qh,cid,serie,ap,apf,positions=MATH[ah];year,day,disc=2024,2,"Matemática"
        annotations={"vinculo_acessibilidade_verificado":_access_link(a,e,r)}
    elif perfil=="fisica_multi_caderno":
        cid=r["caderno_id"]
        _exigir(ah==FIS_AUTOR and r["qa_sha256"]==FIS_QA and cid in FIS and id in FIS_IDS)
        year,serie,ap,apf,positions=FIS[cid];qh,day,disc=FIS_QA,1,"Física"
        annotations={"escopo_fisica":_physics_scope(e,id)}
    else:raise v1._Negada("complemento_indisponivel")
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

def _validar_v4(b,a,e):
    _exigir(_one(b,"SELECT valor FROM metadado WHERE chave='schema'")[0]=="prepara-banco-privado-unificado-v1" and
      _one(b,"SELECT valor FROM metadado WHERE chave='gates'")[0]=="todos fechados" and
      _one(b,"SELECT sha256 FROM banco WHERE slot='provao' AND funcao='conteudo_privado'")[0]==v1.ORIGEM_PV_SHA)
    v1._tables(a,("sidecar_meta","lote","representacao","evidencia_recorte","parecer_transcricao"))
    v1._tables(e,("manifesto","recebimento","lote","complemento_erro_comum","vinculo_acessibilidade","escopo_fisica"))
    _exigir(tuple(_one(a,"SELECT id,schema_version,base_sha256,finalidade,geracao,anterior_sha256 FROM sidecar_meta"))==
       (1,1,BASE_SHA,"revisao_acessibilidade_privada",4,ACESS_SHA_V3))
    _exigir(tuple(_one(e,"""SELECT id,schema,base_sha256,origem_sha256,escopo,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado,
        geracao,anterior_sha256,acesso_origem_sha256,acesso_origem_geracao FROM manifesto"""))==
       (1,"prepara-erro-comum-privado-sidecar-v2",BASE_SHA,v1.ORIGEM_PV_SHA,"complemento_didatico_privado_offline",0,0,0,0,0,0,
        4,ERRO_SHA_V3,ACESS_SHA_V3,3))
    la=list(a.execute("SELECT qa_sha256,total,autores_sha_json,status FROM lote"));_exigir(len(la)==7 and {x[0] for x in la}==set(AC_LOTES_V4))
    for q,n,au,s in la:
        au=_rows(_json(au),1,3);_exigir((n,set(au))==AC_LOTES_V4[q] and len(set(au))==len(au) and s=="go_escopo_privado_candidato" and
           _one(a,"SELECT count(*) FROM representacao WHERE qa_sha256=?",(q,))[0]==n)
    p=list(e.execute("SELECT autor_sha256,qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil FROM recebimento"))
    _exigir(len(p)==10 and {x[0]:tuple(x[1:]) for x in p}==PARENTS)
    for ah,qh,qs,nl,ni,perfil in p:
        _exigir(tuple(_one(e,"SELECT count(*),sum(quantidade) FROM lote WHERE autor_sha256=? AND qa_sha256=? AND qa_schema=?",(ah,qh,qs)))==(nl,ni))
    el=list(e.execute("SELECT autor_sha256,qa_sha256,caderno_id,qa_schema,quantidade FROM lote"))
    _exigir(len(el)==12 and {tuple(x[:3]):tuple(x[3:]) for x in el}==CHILD)
    for ah,qh,cid,qs,n in el:
        _exigir(_one(e,"SELECT count(*) FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))[0]==n)
    _exigir(tuple(_one(a,"SELECT count(*),count(DISTINCT id_ocorrencia) FROM representacao"))==(102,102) and
       _one(a,"SELECT count(*) FROM evidencia_recorte")[0]==102 and _one(a,"SELECT count(*) FROM parecer_transcricao")[0]==102 and
       tuple(_one(e,"SELECT count(*),count(DISTINCT id) FROM complemento_erro_comum"))==(121,121))
    _exigir(_one(e,"SELECT count(*) FROM vinculo_acessibilidade")[0]==22 and _one(e,"SELECT count(*) FROM escopo_fisica")[0]==12)
    ar=set();er=set();pv26=set();en5=set();math=set();fis=set();tally={}
    for r in a.execute("SELECT * FROM representacao"):
        _representacao_v4(b,a,r);id=r["id_ocorrencia"];ar.add(id)
        k=(r["slot"],r["tipo"]);tally[k]=tally.get(k,0)+1
        if r["qa_sha256"]==PV26_QA:pv26.add(id)
        if r["qa_sha256"]==EN5_QA:en5.add(id)
    _exigir(tally=={("provao","transcricao_enunciado_opcoes"):39,("enem","transcricao_enunciado_opcoes"):58,("fuvest2018","descricao_visual_parcial"):5}
       and pv26==PV26_IDS and en5==set(EN5_IDS))
    for r in e.execute("SELECT * FROM complemento_erro_comum"):
        _erro_v4(b,a,e,r);id=r["id"];er.add(id)
        if r["autor_sha256"] in MATH:math.add(id)
        if r["autor_sha256"]==FIS_AUTOR:fis.add(id)
    links={r[0] for r in e.execute("SELECT id FROM vinculo_acessibilidade")};scopes={r[0] for r in e.execute("SELECT id FROM escopo_fisica")}
    _exigir(math==links==MATH_IDS and fis==scopes==FIS_IDS and len(ar)==102 and len(er)==121)
    inter=ar&er
    _exigir(inter==links and len(inter)==22) # observed on these pins, not general assumption
    return {"geracao":4,"representacoes":102,"transcricoes":97,"descricoes_visuais_parciais":5,"erros_comuns_complementares":121,
      "vinculos_acessibilidade":len(links),"escopos_fisica":len(scopes),"intersecao_ids":len(inter),"ids_complementados_distintos":len(ar|er),
      "acessibilidade_integral_atestada":0,"aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}

def abrir_complementos_privados(base,acessibilidade,erros_comuns,*,modo,base_sha256,acessibilidade_sha256,erros_comuns_sha256):
    if type(modo) is str and modo in (MODO_V1,MODO_V2,MODO_V3):
        return v3.abrir_complementos_privados(base,acessibilidade,erros_comuns,modo=modo,base_sha256=base_sha256,
            acessibilidade_sha256=acessibilidade_sha256,erros_comuns_sha256=erros_comuns_sha256)
    cs=[];checks=[]
    try:
        _exigir(type(modo) is str and modo==MODO_V4 and all(_sha(x) for x in (base_sha256,acessibilidade_sha256,erros_comuns_sha256)) and
              (base_sha256,acessibilidade_sha256,erros_comuns_sha256)==(BASE_SHA,ACESS_SHA_V4,ERRO_SHA_V4))
        for p,(h,n) in zip((base,acessibilidade,erros_comuns),PINS_V4):
            c,f=v1._open(p,h,n);cs.append(c);checks.append(f)
        summary=_validar_v4(*cs)
        for f in checks:f()
        return _LeitorV4(cs,checks,summary)
    except _EXC:
        for c in cs:c.close()
        raise ValueError("complementos_indisponiveis") from None

class _LeitorV4(v1._Leitor):
    # V1 state/resumo/close already handles both presence flags per ID.
    def ler_representacao(self,id,*,versao):
        try:
            self._check();_exigir(v1._id(id) and type(versao) is int and versao==1)
            b,a,_=self._cs
            r=v1._maybe(a,"SELECT * FROM representacao WHERE id_ocorrencia=? AND versao=?",(id,versao));_exigir(r is not None)
            out=_representacao_v4(b,a,r);self._check();return out
        except _EXC:return {"situacao":"indisponivel"}
    def ler_erro_comum(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,a,e=self._cs
            r=v1._maybe(e,"SELECT * FROM complemento_erro_comum WHERE id=?",(id,));_exigir(r is not None)
            out=_erro_v4(b,a,e,r);self._check();return out
        except _EXC:return {"situacao":"indisponivel"}
