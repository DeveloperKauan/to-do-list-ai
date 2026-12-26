"""Extensão add-only do leitor privado: geração 2 dos dois sidecars.
V1 permanece a função original; V2 é opt-in explícito, somente leitura.
Não modifica banco/índice/leitor V1. Não API, score, chave ou release.
"""
import consulta_complementos_privados as v1

MODO_V1 = v1.MODO
MODO_V2 = "somente-complementos-editoriais-privados-v2"
BASE_SHA = v1.BASE_SHA
ACESS_SHA_V1 = v1.ACESS_SHA
ERRO_SHA_V1 = v1.ERRO_SHA
ACESS_SHA_V2 = "0e5dc0ccfb62edb862bfbbb8f955392b5c298e355e7dc5cf206c02f5a5a814aa"
ERRO_SHA_V2 = "835782666a7efa0bb370cbae5bd75c30ab9ba4c449d9608d9d65d9cc0a06a09f"
PINS_V2 = ((BASE_SHA,416501760),(ACESS_SHA_V2,249856),(ERRO_SHA_V2,106496))
C161_QA="17021bad60cfd0ada1fa778f266d7ff334b1112a2a63087a2a85082598b1ffdf"
C161_AUTOR="76ab8fad9dc8f06e97d5d58c81a5452f69f9e74bb7fc37cd3c0861798a256d3f"
C161_CADERNO="provao-sp-2024-seed2405-serie1-extra-v1-d2-c161"
# Exact count and modality witnessed in the author/QA pino; no generic normalization.
C161_NORMALIZACOES={1:2,2:1,3:13,6:0,7:0,9:0,10:0,11:7,16:1,17:0}
C161_IDS=frozenset(f"{C161_CADERNO}-q{i:02d}" for i in C161_NORMALIZACOES)
Q16_CAS={
    "campo":"estrutura.figura.descricao",
    "pre_campo_sha256":"1e4b03a6b7f63519634a4c89dd521fa5a15a58ded2fe1d2dbb90b8d12edd0fcf",
    "post_campo_sha256":"4d16337820230c6562eab414ea9c4416594804e51cc9db4640f2d826a0e2c983",
    "pre_estrutura_sha256":"04836dfd7891f3c9d985e50bb699b1830539466f02921c1560e2892555704478",
    "post_estrutura_sha256":"b408522ddeec7feecad627ce4def837662169a8e424df9c8aba317cbc08c83ce",
}
C261_AUTOR="bbd231459a6f7a447a16ea4b32a513afec4fe803dd1028de6635ddb3346e031e"
C261_QA="ccbaa7bff786e7410aa9937eea8fe2a7f62e5d9c74e8373ac0d8cd44a552f0b2"
C261_CADERNO="provao-sp-2024-seed2405-serie2-extra-v1-d2-c261"
C261_POS=frozenset((1,2,7,8,9,10,11,12,13,14,15,18))
C261_IDS=frozenset(f"{C261_CADERNO}-q{i:02d}" for i in C261_POS)
C261_LOTE=(C261_QA,C261_CADERNO,12,"prepara.qa.independente.erro_comum_privado/1")
AC_LOTES_V2={**v1.AC_LOTES,C161_QA:(10,{C161_AUTOR})}
ER_LOTES_V2={**v1.ER_LOTES,C261_AUTOR:C261_LOTE}

# Pinned V1 validators reused without altering any global state.
_exigir=v1._exigir
_shape=v1._shape
_rows=v1._rows
_text=v1._text
_one=v1._one
_json=v1._json
_sha=v1._sha
_shat=v1._shat
_flags=v1._flags
_int=v1._int
_Negada=v1._Negada

def _payload_c161(o,pre,pos,mode,scope,payload_sha):
    """Closed structure limited to the ten existing proposals of C161.
    Only the corrected postimage of Q16 is returned; its held preimage is
    represented by pinned digests, not reconstructed or displayed.
    """
    _exigir(type(pos) is int and pos in C161_NORMALIZACOES)
    _shape(o,"blocos_enunciado alternativas figura")
    _shape(pre,"texto_auxiliar_sha256 texto_auxiliar_utf8_bytes alternativas_json asset_alt pacote_json_sha256 sidecar evidencia_normalizacoes_visuais",
           "correcao_qa_cas" if pos==16 else "")
    blocks=_rows(o["blocos_enunciado"],1,20);stem=[];tables=0
    for b in blocks:
        _exigir(type(b) is dict)
        if b.get("tipo")=="paragrafo":
            _shape(b,"tipo texto");stem.append(_text(b["texto"]))
        elif b.get("tipo")=="tabela_textual" and pos==2:
            _shape(b,"tipo cabecalhos linhas");tables+=1
            heads=[_text(x) for x in _rows(b["cabecalhos"],2,2)]
            _exigir(len(set(heads))==2)
            cells=[tuple(_text(x,200) for x in _rows(line,2,2)) for line in _rows(b["linhas"],5,5)]
            _exigir(len(set(cells))==5)
            stem.extend(heads)
            stem.extend(x for line in cells for x in line)
        else:raise _Negada("complemento_indisponivel")
    _exigir(tables==(1 if pos==2 else 0))
    alt=_rows(o["alternativas"],5,5);opts={}
    for label,a in zip("ABCDE",alt):
        _shape(a,"rotulo texto")
        _exigir(a["rotulo"]==label);opts["alternativa_"+label]=_text(a["texto"])
    _exigir(len(set(opts.values()))==5)
    g=o["figura"]
    if pos in (3,16,17):
        _shape(g,"tipo descricao inserir_apos_bloco origem rotulos_nativos_incorporados")
        _exigir(g["tipo"]=="diagrama" and g["origem"]=="recorte_visual_original_conferido" and _int(g["inserir_apos_bloco"],1,len(blocks)))
        d=_text(g["descricao"]);stem.append(d)
        for x in _rows(g["rotulos_nativos_incorporados"],0,100):
            _exigir(_text(x) in d);stem.append(x)
        _exigir(scope=="diagrama_descrita")
    else:
        _exigir(g is None and scope==("tabela_textual" if pos==2 else "sem_figura"))
    _exigir(mode==("notacao_visual_conferida" if pos in (1,3,11,16) else "texto_nativo_cotejado_visual"))
    allow={"enunciado":" ".join(stem),**opts}
    changes=_rows(pre["evidencia_normalizacoes_visuais"],C161_NORMALIZACOES[pos],C161_NORMALIZACOES[pos])
    seen=set()
    for c in changes:
        _shape(c,"campo nativo visual")
        field=c["campo"];src=_text(c["nativo"],200);dst=_text(c["visual"],200)
        _exigir(type(field) is str and field in allow and src!=dst and dst in allow[field] and (field,src,dst) not in seen)
        seen.add((field,src,dst))
    if pos==16:
        cas=pre.get("correcao_qa_cas")
        _shape(cas,"campo pre_campo_sha256 post_campo_sha256 pre_estrutura_sha256 post_estrutura_sha256")
        _exigir(cas==Q16_CAS and payload_sha==Q16_CAS["post_estrutura_sha256"] and
                _shat(g["descricao"])==Q16_CAS["post_campo_sha256"])
    else:_exigir("correcao_qa_cas" not in pre)
    core={k:pre[k] for k in ("texto_auxiliar_sha256","texto_auxiliar_utf8_bytes","alternativas_json","asset_alt","pacote_json_sha256","sidecar")}
    return core,len(changes),pos==16

def _representacao_v2(b,a,r):
    # Old rows still use V1 validation, not new fallback semantics.
    if r["qa_sha256"]!=C161_QA:
        _exigir(r["id_ocorrencia"] not in C161_IDS)
        return v1._representacao(b,a,r)
    id=r["id_ocorrencia"];t=r["tipo"];v=r["versao"]
    _exigir(id in C161_IDS and t=="transcricao_enunciado_opcoes" and type(v) is int and v==1 and
             r["autor_sha256"]==C161_AUTOR and r["status"]=="qa_escopo_privado_go_candidato")
    _flags(r,v1._GATES_AC)
    o=v1._target(b,id);pos=o["posicao"]
    _exigir(o["slot"]=="provao" and o["exame"]=="provao" and o["caderno_id"]==C161_CADERNO and
             type(pos) is int and pos in C161_NORMALIZACOES and id==f"{C161_CADERNO}-q{pos:02d}" and
             (o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==("extra","reaplicacao",2024,1,2))
    _exigir((r["slot"],r["origem_id"],r["chave_documental"],r["tipo_conteudo_origem"],r["pagina_pdf"])==
             (o["slot"],o["origem_id"],o["chave_documental"],o["tipo_conteudo"],o["pagina_pdf"]))
    _exigir(_sha(r["payload_sha256"]) and _sha(r["preimage_sha256"]) and
        _shat(r["payload_json"])==r["payload_sha256"] and len(r["payload_json"].encode("utf8"))==r["payload_utf8_bytes"] and
        _shat(r["preimage_json"])==r["preimage_sha256"])
    p=_json(r["payload_json"]);pre=_json(r["preimage_json"])
    core,n,corrected=_payload_c161(p,pre,pos,r["modo"],r["escopo_figura"],r["payload_sha256"])
    l=_one(a,"SELECT total,autores_sha_json,status FROM lote WHERE qa_sha256=?",(C161_QA,))
    _exigir(l[0]==10 and _json(l[1])==[C161_AUTOR] and l[2]=="go_escopo_privado_candidato")
    pk=(id,t,v)
    ev=_one(a,"SELECT * FROM evidencia_recorte WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    pa=_one(a,"SELECT parecer_sha256,payload_sha256,escopo,resultado FROM parecer_transcricao WHERE id_ocorrencia=? AND tipo=? AND versao=?",pk)
    _exigir(ev["slot"]=="provao" and v1._id(ev["asset_id"]) and _sha(ev["asset_sha256"]) and
         _int(ev["asset_bytes"],1,4*1024*1024) and _sha(ev["prova_sha256"]) and _sha(ev["folha_sha256"]) and
         tuple(pa)==(C161_QA,r["payload_sha256"],r["modo"]+"|"+r["escopo_figura"],"GO_SIDECAR_PRIVADO"))
    # Exact V1 raw CAS, against the original base (no new alternate source).
    v1._base_pv(b,o,ev,core)
    return {"situacao":"representacao_privada_proposta","id":id,"versao":v,"tipo":t,
        "modo":r["modo"],"escopo_visual":r["escopo_figura"],"tipo_conteudo_base":o["tipo_conteudo"],
        "texto_base_estruturado":bool(o["tem_texto"]),"opcoes_base_estruturadas":bool(o["tem_opcoes_texto"]),
        "contexto_acessivel_pendente_base":o["acessibilidade_pendente"],"payload":p,
        "normalizacoes_visuais_conferidas":n,"correcao_qa_cas_presente":corrected,
        "qa_independente_escopo_proposta":True,"acessibilidade_integral_atestada":False,"substitui_base":False,
        "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,
        "treino_ativo":False,"pontuavel":False,"publicado":False}

def _erro_v2(b,e,r):
    if r["autor_sha256"]!=C261_AUTOR:
        _exigir(r["id"] not in C261_IDS)
        return v1._erro(b,e,r)
    id=r["id"];_exigir(id in C261_IDS)
    o=v1._target(b,id);pos=o["posicao"]
    _exigir(o["slot"]=="provao" and o["exame"]=="provao" and o["idioma"] is None and o["caderno_id"]==C261_CADERNO and
         type(pos) is int and pos in C261_POS and id==f"{C261_CADERNO}-q{pos:02d}" and
         (o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==("extra","reaplicacao",2024,2,2) and
         o["tipo_conteudo"]=="recorte_integral_texto_auxiliar" and o["tem_erro_comum"]==0 and o["tem_resolucao"]==1 and o["n_assets"]==1)
    _exigir(o["caderno_id"]==r["caderno_id"] and pos==r["posicao"] and o["pagina_pdf"]==r["pagina_pdf"] and
       r["preimagem"]=="SQL_NULL" and v1._zero(r["tem_erro_comum_base"]) and r["estado_base"]=="montada_privada" and
       type(r["qa_independente_erro_comum"]) is int and r["qa_independente_erro_comum"]==1)
    _flags(r,v1._GATES_ER)
    l=_one(e,"SELECT qa_sha256,caderno_id,quantidade,qa_schema FROM lote WHERE autor_sha256=?",(C261_AUTOR,))
    _exigir(tuple(l)==C261_LOTE and r["qa_sha256"]==C261_QA)
    text=_text(r["erro_comum"],600)
    _exigir(all(_sha(r[k]) for k in ("proposta_sha256","source_text_sha256","existing_resolution_sha256","origin_pack_sha256","asset_sha256","prova_sha256","folha_sha256")) and
              _shat(text)==r["proposta_sha256"] and _int(r["asset_bytes"],1,4*1024*1024))
    x=_one(b,"""SELECT q.caderno_id,q.posicao,q.pagina_pdf,q.erro_comum IS NULL,q.revisao_status,q.tipo_conteudo,
       sha_text(q.texto),sha_text(q.resolucao),sha_text(q.pacote_json),i.sha256,sha_blob(i.bytes),length(i.bytes),i.tipo,
       f.sha256,g.sha256,f.custodia_verificada,g.custodia_verificada,q.prova_fonte,q.folha_fonte,
       q.folha_definitiva,q.treino_ativo,q.pontuavel,q.publicado,f.papel,g.papel,f.aplicacao,g.aplicacao,f.edicao,g.edicao,f.serie,g.serie
       FROM raw_provao__questao q JOIN raw_provao__imagem i ON i.questao_id=q.id
       JOIN raw_provao__fonte f ON f.fonte_id=q.prova_fonte JOIN raw_provao__fonte g ON g.fonte_id=q.folha_fonte WHERE q.id=?""",(id,))
    _exigir(tuple(x)==(C261_CADERNO,pos,o["pagina_pdf"],1,"privada_pendente",o["tipo_conteudo"],
       r["source_text_sha256"],r["existing_resolution_sha256"],r["origin_pack_sha256"],r["asset_sha256"],r["asset_sha256"],r["asset_bytes"],"recorte_integral",
       r["prova_sha256"],r["folha_sha256"],1,1,o["prova_fonte"],o["folha_fonte"],0,0,0,0,"prova","gabarito","reaplicacao","reaplicacao",2024,2024,2,2))
    v1._no_reserva_pv(b,o)
    return {"situacao":"erro_comum_complementar_privado","id":id,"etapa":"erro_comum","texto":text,
       "qa_independente_redacao":True,"preimagem_base":"SQL_NULL","aplicado_base":False,
       "qa_humana":False,"direitos_confirmados":False,"folha_definitiva":False,
       "treino_ativo":False,"pontuavel":False,"publicado":False}

def _validar_v2(b,a,e):
    _exigir(_one(b,"SELECT valor FROM metadado WHERE chave='schema'")[0]=="prepara-banco-privado-unificado-v1" and
       _one(b,"SELECT valor FROM metadado WHERE chave='gates'")[0]=="todos fechados" and
       _one(b,"SELECT sha256 FROM banco WHERE slot='provao' AND funcao='conteudo_privado'")[0]==v1.ORIGEM_PV_SHA)
    v1._tables(a,("sidecar_meta","lote","representacao","evidencia_recorte","parecer_transcricao"))
    v1._tables(e,("manifesto","lote","complemento_erro_comum"))
    _exigir(tuple(_one(a,"SELECT id,schema_version,base_sha256,finalidade,geracao,anterior_sha256 FROM sidecar_meta"))==
       (1,1,BASE_SHA,"revisao_acessibilidade_privada",2,ACESS_SHA_V1))
    _exigir(tuple(_one(e,"SELECT id,schema,base_sha256,origem_sha256,escopo,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado FROM manifesto"))==
       (1,"prepara-erro-comum-privado-sidecar-v1",BASE_SHA,v1.ORIGEM_PV_SHA,"complemento_didatico_privado_offline",0,0,0,0,0,0))
    la=list(a.execute("SELECT qa_sha256,total,autores_sha_json,status FROM lote"))
    _exigir(len(la)==4 and {x[0] for x in la}==set(AC_LOTES_V2))
    for qa,n,aut,s in la:
        aut=_rows(_json(aut),1,3)
        _exigir((n,set(aut))==AC_LOTES_V2[qa] and len(set(aut))==len(aut) and s=="go_escopo_privado_candidato" and
                 _one(a,"SELECT count(*) FROM representacao WHERE qa_sha256=?",(qa,))[0]==n)
    le=list(e.execute("SELECT autor_sha256,qa_sha256,caderno_id,quantidade,qa_schema FROM lote"))
    _exigir(len(le)==4 and {x[0] for x in le}==set(ER_LOTES_V2))
    for ah,qh,cid,n,qs in le:
        _exigir((qh,cid,n,qs)==ER_LOTES_V2[ah] and
          _one(e,"SELECT count(*) FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))[0]==n)
    _exigir(tuple(_one(a,"SELECT count(*),count(DISTINCT id_ocorrencia) FROM representacao"))==(57,57) and
        _one(a,"SELECT count(*) FROM evidencia_recorte")[0]==57 and _one(a,"SELECT count(*) FROM parecer_transcricao")[0]==57 and
        tuple(_one(e,"SELECT count(*),count(DISTINCT id) FROM complemento_erro_comum"))==(57,57))
    ar=set();er=set();new_a=set();new_e=set();tally={};correcoes=0
    for r in a.execute("SELECT * FROM representacao"):
        out=_representacao_v2(b,a,r);id=r["id_ocorrencia"];ar.add(id)
        k=(r["slot"],r["tipo"]);tally[k]=tally.get(k,0)+1
        if r["qa_sha256"]==C161_QA:new_a.add(id);correcoes+=int(out["correcao_qa_cas_presente"])
    _exigir(tally=={("provao","transcricao_enunciado_opcoes"):24,("enem","transcricao_enunciado_opcoes"):28,("fuvest2018","descricao_visual_parcial"):5}
             and new_a==C161_IDS and correcoes==1)
    for r in e.execute("SELECT * FROM complemento_erro_comum"):
        _erro_v2(b,e,r);id=r["id"];er.add(id)
        if r["autor_sha256"]==C261_AUTOR:new_e.add(id)
    _exigir(len(ar)==57 and len(er)==57 and new_e==C261_IDS)
    overlap=len(ar&er)
    _exigir(overlap==0) # witnessed for these two exact sealed artifacts, not inferred from counts
    return {"geracao":2,"representacoes":57,"transcricoes":52,"descricoes_visuais_parciais":5,
            "erros_comuns_complementares":57,"intersecao_ids":overlap,"ids_complementados_distintos":len(ar|er),
            "acessibilidade_integral_atestada":0,"aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}

def abrir_complementos_privados(base,acessibilidade,erros_comuns,*,modo,base_sha256,acessibilidade_sha256,erros_comuns_sha256):
    """No silent upgrade/mixed generations. V1 delegates to original reader."""
    if type(modo) is str and modo==MODO_V1:
        return v1.abrir_complementos_privados(base,acessibilidade,erros_comuns,modo=modo,base_sha256=base_sha256,
             acessibilidade_sha256=acessibilidade_sha256,erros_comuns_sha256=erros_comuns_sha256)
    cs=[];checks=[]
    try:
        _exigir(type(modo) is str and modo==MODO_V2 and all(_sha(x) for x in (base_sha256,acessibilidade_sha256,erros_comuns_sha256)) and
                 (base_sha256,acessibilidade_sha256,erros_comuns_sha256)==(BASE_SHA,ACESS_SHA_V2,ERRO_SHA_V2))
        for p,(h,size) in zip((base,acessibilidade,erros_comuns),PINS_V2):
            c,check=v1._open(p,h,size);cs.append(c);checks.append(check)
        summary=_validar_v2(*cs)
        for check in checks:check()
        return _LeitorV2(cs,checks,summary)
    except (ValueError,TypeError,OSError,v1.sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):
        for c in cs:c.close()
        raise ValueError("complementos_indisponiveis") from None

class _LeitorV2(v1._Leitor):
    # V1 estado/resumo/path postcheck and close stay exact. New read dispatch only.
    def ler_representacao(self,id,*,versao):
        try:
            self._check();_exigir(v1._id(id) and type(versao) is int and versao==1)
            b,a,_=self._cs
            r=v1._maybe(a,"SELECT * FROM representacao WHERE id_ocorrencia=? AND versao=?",(id,versao))
            _exigir(r is not None)
            out=_representacao_v2(b,a,r);self._check();return out
        except (ValueError,TypeError,OSError,v1.sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):return {"situacao":"indisponivel"}
    def ler_erro_comum(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,_,e=self._cs
            r=v1._maybe(e,"SELECT * FROM complemento_erro_comum WHERE id=?",(id,))
            _exigir(r is not None)
            out=_erro_v2(b,e,r);self._check();return out
        except (ValueError,TypeError,OSError,v1.sqlite3.Error,KeyError,IndexError,UnicodeError,OverflowError):return {"situacao":"indisponivel"}
