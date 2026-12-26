"""Read-only offline add-only generation 3. Prior modes delegate unchanged.
This is an editorial snapshot reader, not HTTP, auth, score, accessible release.
"""
import consulta_complementos_privados as v1
import consulta_complementos_privados_v2 as v2

MODO_V1=v1.MODO
MODO_V2=v2.MODO_V2
MODO_V3="somente-complementos-editoriais-privados-v3"
BASE_SHA=v1.BASE_SHA
ACESS_SHA_V1=v1.ACESS_SHA
ERRO_SHA_V1=v1.ERRO_SHA
ACESS_SHA_V2=v2.ACESS_SHA_V2
ERRO_SHA_V2=v2.ERRO_SHA_V2
ACESS_SHA_V3="7632bf0671be03953ad1fe0946ed45de725e184a3c7160639ff9f939b13d7549"
ERRO_SHA_V3="f72537f3d4f413eb2b1b380bd448ec5b9330e23e719e6139ccfd53f17e07e054"
PINS_V3=((BASE_SHA,416501760),(ACESS_SHA_V3,290816),(ERRO_SHA_V3,135168))

EN_QA="8fcfce6086ffab750bbf1ce3f5daac8d23bb9d53369e1deda31748b0a934938c"
EN_AUTOR="21af4f632b25a8afddad8b51c2d0a21f0da7a139f68939546dbf3900d13bba87"
EN_POS={2018:(141,162,164),2019:(152,168),2022:(140,163,165,167,175,178),2026:(152,161,168,178)}
EN_IDS={
    f"enem-{year}-regular-nacional-d2-c7-azul-q{pos:03d}-comum":
      (year,pos,f"enem-{year}-regular-nacional-d2-c7-azul") for year,positions in EN_POS.items() for pos in positions
}
QA3="prepara.qa_independente.erro_comum.provao.v1"
E26_AUTOR="ce89b7f170226e745d8e0964819c384eb6b7b3e35f874c56de00d9610494f261"
E26_QA="59786cf6181c03656182a0292bb1014b62db3bc4112febfb8747cd0e67b7d4e7"
E26_CID="provao-sp-2026-seed2602-serie2-extra-v1-d2-c261"
E24_AUTOR="da8705ba28b839d5a3c816c470901d7266b6357f0df67ffda8c0ff1d23682695"
E24_QA="a0eab0e9b548c682d611756bfd861c61256a5b57a97530c60ff6182350393858"
E24_CID="provao-sp-2024-seed2405-serie3-extra-v1-d2-c361"
E_NEW={
    E26_AUTOR:(E26_QA,E26_CID,2026,2,frozenset((1,2,3,4,5,6,7,8,9,10,11,12,14,15,17))),
    E24_AUTOR:(E24_QA,E24_CID,2024,3,frozenset((1,2,4,5,6,9,10,11,12,13,14,15,16,17,18))),
}
E_NEW_IDS=frozenset(f"{c}-q{p:02d}" for _,c,_,_,positions in E_NEW.values() for p in positions)
AC_LOTES_V3={**v2.AC_LOTES_V2,EN_QA:(15,{EN_AUTOR})}
ER_LOTES_V3={**v2.ER_LOTES_V2,**{h:(q,c,15,QA3) for h,(q,c,_,_,_) in E_NEW.items()}}

_exigir=v1._exigir
_one=v1._one
_json=v1._json
_sha=v1._sha
_shat=v1._shat
_int=v1._int
_text=v1._text
_flags=v1._flags
_rows=v1._rows

def _representacao_v3(b,a,r):
    if r["qa_sha256"]!=EN_QA:
        _exigir(r["id_ocorrencia"] not in EN_IDS)
        return v2._representacao_v2(b,a,r)
    id=r["id_ocorrencia"];t=r["tipo"];v=r["versao"]
    _exigir(id in EN_IDS and t=="transcricao_enunciado_opcoes" and type(v) is int and v==1 and
             r["autor_sha256"]==EN_AUTOR and r["status"]=="qa_escopo_privado_go_candidato" and
             (r["modo"],r["escopo_figura"])==("transcricao_visual_enem","sem_figura"))
    _flags(r,v1._GATES_AC)
    year,pos,cid=EN_IDS[id];o=v1._target(b,id)
    _exigir((o["slot"],o["exame"],o["edicao"],o["posicao"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],
              o["dia"],o["idioma"],o["serie"])==("enem","enem",year,pos,cid,"regular","regular",2,"comum",None) and
       tuple(_one(b,"SELECT ano_aplicacao,variante FROM ocorrencia WHERE id=?",(id,)))==(year,"C7-Azul"))
    _exigir((r["slot"],r["origem_id"],r["chave_documental"],r["tipo_conteudo_origem"],r["pagina_pdf"])==
             (o["slot"],o["origem_id"],o["chave_documental"],o["tipo_conteudo"],o["pagina_pdf"]))
    _exigir(_sha(r["payload_sha256"]) and _sha(r["preimage_sha256"]) and
        _shat(r["payload_json"])==r["payload_sha256"] and len(r["payload_json"].encode("utf8"))==r["payload_utf8_bytes"] and
        _shat(r["preimage_json"])==r["preimage_sha256"])
    payload=_json(r["payload_json"]);pre=_json(r["preimage_json"])
    # Same ENEM grammar and raw CAS as V1, NOT a new transcriber.
    v1._payload_en(payload,r["modo"],r["escopo_figura"])
    l=_one(a,"SELECT total,autores_sha_json,status FROM lote WHERE qa_sha256=?",(EN_QA,))
    _exigir(l[0]==15 and _json(l[1])==[EN_AUTOR] and l[2]=="go_escopo_privado_candidato")
    pk=(id,t,v)
    ev=_one(a,"SELECT * FROM evidencia_recorte WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    pa=_one(a,"SELECT parecer_sha256,payload_sha256,escopo,resultado FROM parecer_transcricao WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    _exigir(ev["slot"]=="enem" and v1._id(ev["asset_id"]) and _sha(ev["asset_sha256"]) and
        _int(ev["asset_bytes"],1,4*1024*1024) and _sha(ev["prova_sha256"]) and _sha(ev["folha_sha256"]) and
        tuple(pa)==(EN_QA,r["payload_sha256"],r["modo"]+"|"+r["escopo_figura"],"GO_SIDECAR_PRIVADO"))
    v1._base_en(b,o,ev,pre)
    return {"situacao":"representacao_privada_proposta","id":id,"versao":v,"tipo":t,
        "modo":r["modo"],"escopo_visual":r["escopo_figura"],"tipo_conteudo_base":o["tipo_conteudo"],
        "texto_base_estruturado":bool(o["tem_texto"]),"opcoes_base_estruturadas":bool(o["tem_opcoes_texto"]),
        "contexto_acessivel_pendente_base":o["acessibilidade_pendente"],"payload":payload,
        "qa_independente_escopo_proposta":True,"acessibilidade_integral_atestada":False,"substitui_base":False,
        "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,
        "treino_ativo":False,"pontuavel":False,"publicado":False}

def _erro_v3(b,e,r):
    if r["autor_sha256"] not in E_NEW:
        _exigir(r["id"] not in E_NEW_IDS)
        return v2._erro_v2(b,e,r)
    id=r["id"];ah=r["autor_sha256"];qh,cid,year,serie,positions=E_NEW[ah]
    _exigir(id in E_NEW_IDS and r["qa_sha256"]==qh)
    o=v1._target(b,id);pos=o["posicao"]
    _exigir(type(pos) is int and pos in positions and id==f"{cid}-q{pos:02d}" and
      (o["slot"],o["exame"],o["idioma"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==
       ("provao","provao",None,cid,"extra","reaplicacao",year,serie,2) and
       o["tipo_conteudo"]=="recorte_integral_texto_auxiliar" and o["tem_erro_comum"]==0 and o["tem_resolucao"]==1 and o["n_assets"]==1)
    _exigir(cid==r["caderno_id"] and pos==r["posicao"] and o["pagina_pdf"]==r["pagina_pdf"] and
       r["preimagem"]=="SQL_NULL" and v1._zero(r["tem_erro_comum_base"]) and r["estado_base"]=="montada_privada" and
       type(r["qa_independente_erro_comum"]) is int and r["qa_independente_erro_comum"]==1)
    _flags(r,v1._GATES_ER)
    # Exact QA3 schema and sealed author/QA mapping. Individual original QA
    # records were verified at materialization; no new QA assertions here.
    l=_one(e,"SELECT qa_sha256,caderno_id,quantidade,qa_schema FROM lote WHERE autor_sha256=?",(ah,))
    _exigir(tuple(l)==(qh,cid,15,QA3))
    texto=_text(r["erro_comum"],600)
    _exigir(all(_sha(r[k]) for k in ("proposta_sha256","source_text_sha256","existing_resolution_sha256","origin_pack_sha256",
        "asset_sha256","prova_sha256","folha_sha256")) and _shat(texto)==r["proposta_sha256"] and _int(r["asset_bytes"],1,4*1024*1024))
    x=_one(b,"""SELECT q.caderno_id,q.posicao,q.pagina_pdf,q.erro_comum IS NULL,q.revisao_status,q.tipo_conteudo,
       sha_text(q.texto),sha_text(q.resolucao),sha_text(q.pacote_json),i.sha256,sha_blob(i.bytes),length(i.bytes),i.tipo,
       f.sha256,g.sha256,f.custodia_verificada,g.custodia_verificada,q.prova_fonte,q.folha_fonte,
       q.folha_definitiva,q.treino_ativo,q.pontuavel,q.publicado,f.papel,g.papel,f.aplicacao,g.aplicacao,f.edicao,g.edicao,f.serie,g.serie
       FROM raw_provao__questao q JOIN raw_provao__imagem i ON i.questao_id=q.id
       JOIN raw_provao__fonte f ON f.fonte_id=q.prova_fonte JOIN raw_provao__fonte g ON g.fonte_id=q.folha_fonte WHERE q.id=?""",(id,))
    _exigir(tuple(x)==(cid,pos,o["pagina_pdf"],1,"privada_pendente",o["tipo_conteudo"],
       r["source_text_sha256"],r["existing_resolution_sha256"],r["origin_pack_sha256"],r["asset_sha256"],r["asset_sha256"],r["asset_bytes"],"recorte_integral",
       r["prova_sha256"],r["folha_sha256"],1,1,o["prova_fonte"],o["folha_fonte"],0,0,0,0,"prova","gabarito","reaplicacao","reaplicacao",year,year,serie,serie))
    v1._no_reserva_pv(b,o)
    return {"situacao":"erro_comum_complementar_privado","id":id,"etapa":"erro_comum","texto":texto,
       "qa_independente_redacao":True,"preimagem_base":"SQL_NULL","aplicado_base":False,
       "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,
       "treino_ativo":False,"pontuavel":False,"publicado":False}

def _validar_v3(b,a,e):
    _exigir(_one(b,"SELECT valor FROM metadado WHERE chave='schema'")[0]=="prepara-banco-privado-unificado-v1" and
       _one(b,"SELECT valor FROM metadado WHERE chave='gates'")[0]=="todos fechados" and
       _one(b,"SELECT sha256 FROM banco WHERE slot='provao' AND funcao='conteudo_privado'")[0]==v1.ORIGEM_PV_SHA)
    v1._tables(a,("sidecar_meta","lote","representacao","evidencia_recorte","parecer_transcricao"))
    v1._tables(e,("manifesto","lote","complemento_erro_comum"))
    # Access sidecar predecessor stored; error sidecar DDL deliberately
    # unchanged, predecessor preservation is pinned by materialization QA.
    _exigir(tuple(_one(a,"SELECT id,schema_version,base_sha256,finalidade,geracao,anterior_sha256 FROM sidecar_meta"))==
       (1,1,BASE_SHA,"revisao_acessibilidade_privada",3,ACESS_SHA_V2))
    _exigir(tuple(_one(e,"SELECT id,schema,base_sha256,origem_sha256,escopo,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado FROM manifesto"))==
       (1,"prepara-erro-comum-privado-sidecar-v1",BASE_SHA,v1.ORIGEM_PV_SHA,"complemento_didatico_privado_offline",0,0,0,0,0,0))
    la=list(a.execute("SELECT qa_sha256,total,autores_sha_json,status FROM lote"))
    _exigir(len(la)==5 and {x[0] for x in la}==set(AC_LOTES_V3))
    for qa,n,aut,s in la:
        aut=_rows(_json(aut),1,3)
        _exigir((n,set(aut))==AC_LOTES_V3[qa] and len(set(aut))==len(aut) and s=="go_escopo_privado_candidato" and
                 _one(a,"SELECT count(*) FROM representacao WHERE qa_sha256=?",(qa,))[0]==n)
    le=list(e.execute("SELECT autor_sha256,qa_sha256,caderno_id,quantidade,qa_schema FROM lote"))
    _exigir(len(le)==6 and {x[0] for x in le}==set(ER_LOTES_V3))
    for ah,qh,cid,n,qs in le:
        _exigir((qh,cid,n,qs)==ER_LOTES_V3[ah] and
          _one(e,"SELECT count(*) FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))[0]==n)
    _exigir(tuple(_one(a,"SELECT count(*),count(DISTINCT id_ocorrencia) FROM representacao"))==(72,72) and
       _one(a,"SELECT count(*) FROM evidencia_recorte")[0]==72 and _one(a,"SELECT count(*) FROM parecer_transcricao")[0]==72 and
       tuple(_one(e,"SELECT count(*),count(DISTINCT id) FROM complemento_erro_comum"))==(87,87))
    ar=set();er=set();new_a=set();new_e=set();tally={};c161=set();c261=set()
    for r in a.execute("SELECT * FROM representacao"):
        _representacao_v3(b,a,r);id=r["id_ocorrencia"];ar.add(id)
        k=(r["slot"],r["tipo"]);tally[k]=tally.get(k,0)+1
        if r["qa_sha256"]==EN_QA:new_a.add(id)
        if r["qa_sha256"]==v2.C161_QA:c161.add(id)
    _exigir(tally=={("provao","transcricao_enunciado_opcoes"):24,("enem","transcricao_enunciado_opcoes"):43,("fuvest2018","descricao_visual_parcial"):5}
             and new_a==set(EN_IDS) and c161==v2.C161_IDS)
    for r in e.execute("SELECT * FROM complemento_erro_comum"):
        _erro_v3(b,e,r);id=r["id"];er.add(id)
        if r["autor_sha256"] in E_NEW:new_e.add(id)
        if r["autor_sha256"]==v2.C261_AUTOR:c261.add(id)
    _exigir(len(ar)==72 and len(er)==87 and new_e==E_NEW_IDS and c261==v2.C261_IDS)
    overlap=len(ar&er)
    _exigir(overlap==0) # confirmed for these two exact artifacts, not assumed from sums
    return {"geracao":3,"representacoes":72,"transcricoes":67,"descricoes_visuais_parciais":5,
       "erros_comuns_complementares":87,"intersecao_ids":overlap,"ids_complementados_distintos":len(ar|er),
       "acessibilidade_integral_atestada":0,"aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}

def abrir_complementos_privados(base,acessibilidade,erros_comuns,*,modo,base_sha256,acessibilidade_sha256,erros_comuns_sha256):
    if type(modo) is str and modo in (MODO_V1,MODO_V2):
        # Delegate without changing inputs; old module checks its own pair.
        return v2.abrir_complementos_privados(base,acessibilidade,erros_comuns,modo=modo,base_sha256=base_sha256,
             acessibilidade_sha256=acessibilidade_sha256,erros_comuns_sha256=erros_comuns_sha256)
    cs=[];checks=[]
    try:
        _exigir(type(modo) is str and modo==MODO_V3 and all(_sha(x) for x in (base_sha256,acessibilidade_sha256,erros_comuns_sha256)) and
              (base_sha256,acessibilidade_sha256,erros_comuns_sha256)==(BASE_SHA,ACESS_SHA_V3,ERRO_SHA_V3))
        for p,(h,size) in zip((base,acessibilidade,erros_comuns),PINS_V3):
            c,check=v1._open(p,h,size);cs.append(c);checks.append(check)
        summary=_validar_v3(*cs)
        for check in checks:check()
        return _LeitorV3(cs,checks,summary)
    except (ValueError,TypeError,OSError,v1.sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):
        for c in cs:c.close()
        raise ValueError("complementos_indisponiveis") from None

class _LeitorV3(v1._Leitor):
    """Reuses V1 state/summary/check/close. Body only explicit commands."""
    def ler_representacao(self,id,*,versao):
        try:
            self._check();_exigir(v1._id(id) and type(versao) is int and versao==1)
            b,a,_=self._cs
            r=v1._maybe(a,"SELECT * FROM representacao WHERE id_ocorrencia=? AND versao=?",(id,versao))
            _exigir(r is not None)
            out=_representacao_v3(b,a,r);self._check();return out
        except (ValueError,TypeError,OSError,v1.sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):return {"situacao":"indisponivel"}
    def ler_erro_comum(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,_,e=self._cs
            r=v1._maybe(e,"SELECT * FROM complemento_erro_comum WHERE id=?",(id,))
            _exigir(r is not None)
            out=_erro_v3(b,e,r);self._check();return out
        except (ValueError,TypeError,OSError,v1.sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):return {"situacao":"indisponivel"}
