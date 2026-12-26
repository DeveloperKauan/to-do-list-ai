"""Offline private reader V7: exact access158 (generation6) + error251
(generation7 schema4). Add-only, delegates V1-V6, no writes, API, score,
authorization, public release, or full-question/accessibility attestation.
"""
import consulta_complementos_privados as v1
import consulta_complementos_privados_v4 as v4
import consulta_complementos_privados_v5 as v5
import consulta_complementos_privados_v6 as v6

MODO_V1=v6.MODO_V1;MODO_V2=v6.MODO_V2;MODO_V3=v6.MODO_V3;MODO_V4=v6.MODO_V4;MODO_V5=v6.MODO_V5;MODO_V6=v6.MODO_V6
MODO_V7="somente-complementos-editoriais-privados-v7"
BASE_SHA=v6.BASE_SHA
# This is the same exact access158 file as in V6; there is no new access gen7.
ACESS_SHA_V7=v6.ACESS_SHA_V6
ERRO_SHA_V7="f21871b72a86c28d4594fd731d2d669e4cae82b93e73d088eaf127b93745014a"
PINS_V7=((BASE_SHA,416501760),(ACESS_SHA_V7,634880),(ERRO_SHA_V7,471040))
PLAN_BASE_SHA="4ab6c6ed1b389a51171c450a0dde2a54bbeb1be17e2523b97e0e7b401334ecc8"
PLAN_OVERLAY_SHA="3a5357dc05bc587b82641d4ae0ddc1e774126c4115dee9fba2a317e273926d6a"
PLAN_ANCHOR_SHA="9c3dbca45fca5e59df40393d7b1ac17b5461c2f69efc766f1f3ca9311367fd90"
ACCESS_ID_SHA=v6.ACCESS_ID_SHA
ERRO_ID_SHA="80b48d6c7c42e2013116342f16b324e3c401968ce6b58a3895e43bc201def09a"

NEW_ER={
'5e203a66b150c2a704a19abc0e8aa76a5bfcf9cf0534cbaf62622791f5d79bc3':('9cb7f5ff29c7780ee1f6b2f242daad1550818bcfb871c946a2d697e18df1aa1a','historia_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_historia.v1',{
  'provao-sp-2023-seed2303-serie1-segunda-v1-d2-c012':(2023, 1, 2, 'reaplicacao', 'reaplicacao', 'História', (28,)),
  'provao-sp-2024-seed2405-serie1-extra-v1-d2-c161':(2024, 1, 2, 'extra', 'reaplicacao', 'História', (22,)),
  'provao-sp-2024-seed2405-serie3-extra-v1-d2-c361':(2024, 3, 2, 'extra', 'reaplicacao', 'História', (19,)),
  'provao-sp-2025-seed2503-serie1-principal-v1-d2-c151':(2025, 1, 2, 'principal', 'principal', 'História', (20, 21, 22)),
  'provao-sp-2026-seed2602-serie1-extra-v1-d2-c161':(2026, 1, 2, 'extra', 'reaplicacao', 'História', (26, 23)),
  'provao-sp-2026-seed2602-serie2-extra-v1-d2-c261':(2026, 2, 2, 'extra', 'reaplicacao', 'História', (19, 25)),
 }),
'e529f0611385a70b2b20d62264b77a6344335355201791ca018049318ec68844':('6816163e668556cfecd003757805f3e72a72d9ea1a997fc9788b6bc88fb250da','ingles_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_ingles.v1',{
  'provao-sp-2025-seed2503-serie1-principal-v1-d1-c101':(2025, 1, 1, 'principal', 'principal', 'Inglês', (23, 24)),
  'provao-sp-2025-seed2503-serie2-extra-v1-d1-c211':(2025, 2, 1, 'extra', 'reaplicacao', 'Inglês', (22,)),
  'provao-sp-2026-seed2602-serie3-extra-v1-d1-c311':(2026, 3, 1, 'extra', 'reaplicacao', 'Inglês', (19, 20)),
  'provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011':(2023, 1, 1, 'reaplicacao', 'reaplicacao', 'Língua Inglesa', (22,)),
  'provao-sp-2023-seed2303-serie2-primeira-v1-d1-c013':(2023, 2, 1, 'principal', 'principal', 'Língua Inglesa', (21, 23)),
  'provao-sp-2024-seed2405-serie3-principal-v1-d1-c301':(2024, 3, 1, 'principal', 'principal', 'Língua Inglesa', (23,)),
 }),
'b44326acefa0c62f8595a3ffd8fa3c46d29ad17079bdd41566a3435f722aada4':('17037ab0ee6af28660db33d6b1c614ca7b44dd46913da195aeff80dc37e5a01f','historia_multi_caderno','prepara.qa_independente.erro_comum.provao.multi_caderno_historia.v1',{
  'provao-sp-2024-seed2405-serie2-principal-v1-d2-c251':(2024, 2, 2, 'principal', 'principal', 'História', (20, 23)),
  'provao-sp-2025-seed2503-serie2-principal-v1-d2-c251':(2025, 2, 2, 'principal', 'principal', 'História', (25,)),
  'provao-sp-2026-seed2602-serie2-extra-v1-d2-c261':(2026, 2, 2, 'extra', 'reaplicacao', 'História', (24,)),
 }),
}
NEW_ER_IDS=frozenset(f"{c}-q{p:02d}" for q,profile,qs,books in NEW_ER.values() for c,s in books.items() for p in s[6])
NEW_DISC={f"{c}-q{p:02d}":s[5] for q,profile,qs,books in NEW_ER.values() for c,s in books.items() for p in s[6]}
PARENTS={**v6.PARENTS,**{h:(q,qs,len(books),sum(len(s[6]) for s in books.values()),profile) for h,(q,profile,qs,books) in NEW_ER.items()}}
CHILD={**v6.CHILD,**{(h,q,c):(qs,len(s[6])) for h,(q,profile,qs,books) in NEW_ER.items() for c,s in books.items()}}
NONFIS_IDS=v6.NONFIS_IDS|NEW_ER_IDS
FIS_IDS=v6.FIS_IDS
OLD_LINK_IDS=v6.OLD_LINK_IDS
COEXIST_IDS=v6.COEXIST_IDS
AC_LOTES=v6.AC_LOTES
_EXC=v6._EXC;_exigir=v1._exigir;_one=v1._one;_json=v1._json;_sha=v1._sha;_shat=v1._shat
_int=v1._int;_rows=v1._rows;_shape=v1._shape;_text=v1._text;_flags=v1._flags

def _finger(ids):return _shat("\n".join(sorted(ids)))
def _idioma(disc):
    _exigir(disc in ("História","Inglês","Língua Inglesa"))
    return None if disc=="História" else "en"

def _parent_child_v7(e,r):
    ah,qh,cid=r["autor_sha256"],r["qa_sha256"],r["caderno_id"]
    _exigir(ah in PARENTS and (ah,qh,cid) in CHILD)
    p=_one(e,"SELECT qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil FROM recebimento WHERE autor_sha256=?",(ah,))
    l=_one(e,"SELECT qa_schema,quantidade FROM lote WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))
    _exigir(tuple(p)==PARENTS[ah] and tuple(l)==CHILD[(ah,qh,cid)] and p[0]==qh)
    return p[4]

def _scope_new(e,id,disc,idioma):
    _exigir(id in NEW_ER_IDS and NEW_DISC[id]==disc and _idioma(disc)==idioma)
    origin="qa_item_historia_integral" if disc=="História" else "qa_item_ingles_integral_somente_redacao"
    row=_one(e,"SELECT disciplina,qa_escopo,inspecao_recorte,origem_inspecao,ressalva_questao,elegibilidade_integral_atestada FROM escopo_didatico WHERE id=?",(id,))
    _exigir(tuple(row)==(disc,"somente_redacao_erro_comum","integral_recorte",origin,0,0))
    return {"disciplina":row[0],"idioma_ocorrencia":idioma,"qa_escopo":row[1],"inspecao_recorte":row[2],"origem_inspecao":row[3],
      "ressalva_questao":False,"elegibilidade_integral_atestada":False}

def _erro_v7(b,a,e,r):
    id=r["id"];ah=r["autor_sha256"]
    if ah not in NEW_ER:
        _exigir(id not in NEW_ER_IDS)
        return v6._erro_v6(b,a,e,r)
    perfil=_parent_child_v7(e,r);qh,want,qs,books=NEW_ER[ah];cid=r["caderno_id"]
    _exigir(perfil==want and cid in books and id in NEW_ER_IDS)
    year,serie,day,ap,apf,disc,positions=books[cid];idioma=_idioma(disc)
    _exigir(NEW_DISC[id]==disc and v1._maybe(a,"SELECT id_ocorrencia FROM representacao WHERE id_ocorrencia=?",(id,)) is None and
      _one(e,"SELECT count(*) FROM vinculo_acessibilidade WHERE id=?",(id,))[0]==0)
    annotations={"escopo_didatico":_scope_new(e,id,disc,idioma)}
    o=v1._target(b,id);pos=o["posicao"]
    _exigir(r["qa_sha256"]==qh and r["caderno_id"]==cid and type(pos) is int and pos in positions and id==f"{cid}-q{pos:02d}" and
      (o["slot"],o["exame"],o["idioma"],o["caderno_id"],o["aplicacao"],o["aplicacao_fonte"],o["edicao"],o["serie"],o["dia"])==
       ("provao","provao",idioma,cid,ap,apf,year,serie,day) and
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

def _validar_v7(b,a,e):
    _exigir(_one(b,"SELECT valor FROM metadado WHERE chave='schema'")[0]=="prepara-banco-privado-unificado-v1" and
      _one(b,"SELECT valor FROM metadado WHERE chave='gates'")[0]=="todos fechados" and
      _one(b,"SELECT sha256 FROM banco WHERE slot='provao' AND funcao='conteudo_privado'")[0]==v1.ORIGEM_PV_SHA)
    v1._tables(a,("sidecar_meta","lote","representacao","evidencia_recorte","parecer_transcricao"))
    v1._tables(e,("manifesto","recebimento","lote","complemento_erro_comum","vinculo_acessibilidade","escopo_fisica","escopo_didatico"))
    _exigir(tuple(_one(a,"SELECT id,schema_version,base_sha256,finalidade,geracao,anterior_sha256 FROM sidecar_meta"))==
       (1,1,BASE_SHA,"revisao_acessibilidade_privada",6,v5.ACESS_SHA_V5))
    _exigir(tuple(_one(e,"""SELECT id,schema,base_sha256,origem_sha256,escopo,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado,
        geracao,anterior_sha256,acesso_origem_sha256,acesso_origem_geracao,acesso_comparacao_sha256,acesso_comparacao_geracao,plano_metadata_sha256,plano_base_sha256,plano_overlay_sha256 FROM manifesto"""))==
       (1,"prepara-erro-comum-privado-sidecar-v4",BASE_SHA,v1.ORIGEM_PV_SHA,"complemento_didatico_privado_offline",0,0,0,0,0,0,
        7,v6.ERRO_SHA_V6,v4.ACESS_SHA_V4,4,v6.ACESS_SHA_V6,6,PLAN_ANCHOR_SHA,PLAN_BASE_SHA,PLAN_OVERLAY_SHA))
    la=list(a.execute("SELECT qa_sha256,total,autores_sha_json,status FROM lote"));_exigir(len(la)==12 and {x[0] for x in la}==set(AC_LOTES))
    for q,n,au,s in la:
        au=_rows(_json(au),1,3);_exigir((n,set(au))==AC_LOTES[q] and len(set(au))==len(au) and s=="go_escopo_privado_candidato" and
           _one(a,"SELECT count(*) FROM representacao WHERE qa_sha256=?",(q,))[0]==n)
    p=list(e.execute("SELECT autor_sha256,qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil FROM recebimento"))
    _exigir(len(p)==24 and {x[0]:tuple(x[1:]) for x in p}==PARENTS)
    for ah,qh,qs,nl,ni,perfil in p:
        _exigir(tuple(_one(e,"SELECT count(*),sum(quantidade) FROM lote WHERE autor_sha256=? AND qa_sha256=? AND qa_schema=?",(ah,qh,qs)))==(nl,ni))
    el=list(e.execute("SELECT autor_sha256,qa_sha256,caderno_id,qa_schema,quantidade FROM lote"))
    _exigir(len(el)==82 and {tuple(x[:3]):tuple(x[3:]) for x in el}==CHILD)
    for ah,qh,cid,qs,n in el:
        _exigir(_one(e,"SELECT count(*) FROM complemento_erro_comum WHERE autor_sha256=? AND qa_sha256=? AND caderno_id=?",(ah,qh,cid))[0]==n)
    _exigir(tuple(_one(a,"SELECT count(*),count(DISTINCT id_ocorrencia) FROM representacao"))==(158,158) and
       _one(a,"SELECT count(*) FROM evidencia_recorte")[0]==158 and _one(a,"SELECT count(*) FROM parecer_transcricao")[0]==158 and
       tuple(_one(e,"SELECT count(*),count(DISTINCT id) FROM complemento_erro_comum"))==(251,251))
    _exigir(_one(e,"SELECT count(*) FROM vinculo_acessibilidade")[0]==34 and _one(e,"SELECT count(*) FROM escopo_fisica")[0]==45 and _one(e,"SELECT count(*) FROM escopo_didatico")[0]==72)
    ar=set();er=set();acnew=set();ern=set();tally={}
    for r in a.execute("SELECT * FROM representacao"):
        v6._representacao_v6(b,a,r);id=r["id_ocorrencia"];ar.add(id)
        k=(r["slot"],r["tipo"]);tally[k]=tally.get(k,0)+1
        if r["qa_sha256"] in v6.NEW_AC:acnew.add(id)
    _exigir(tally=={("provao","transcricao_enunciado_opcoes"):78,("enem","transcricao_enunciado_opcoes"):75,("fuvest2018","descricao_visual_parcial"):5}
       and acnew==v6.NEW_AC_IDS)
    for r in e.execute("SELECT * FROM complemento_erro_comum"):
        _erro_v7(b,a,e,r);id=r["id"];er.add(id)
        if r["autor_sha256"] in NEW_ER:ern.add(id)
    links={r[0] for r in e.execute("SELECT id FROM vinculo_acessibilidade")};fis={r[0] for r in e.execute("SELECT id FROM escopo_fisica")}
    nonfis={r[0] for r in e.execute("SELECT id FROM escopo_didatico")}
    _exigir(ern==NEW_ER_IDS and links==OLD_LINK_IDS and fis==FIS_IDS and nonfis==NONFIS_IDS and not fis&nonfis and
       len(ar)==158 and len(er)==251 and _finger(ar)==ACCESS_ID_SHA and _finger(er)==ERRO_ID_SHA)
    _exigir(tuple(_one(e,"SELECT count(*),sum(quantidade),count(DISTINCT caderno_id) FROM lote"))==(82,251,22))
    _exigir(tuple(_one(e,"SELECT sum(acesso_origem_geracao=3),sum(acesso_origem_geracao=4) FROM vinculo_acessibilidade"))==(22,12))
    _exigir(tuple(_one(e,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao),sum(elegibilidade_integral_atestada) FROM escopo_fisica"))==(42,3,3,0))
    _exigir(tuple(_one(e,"SELECT sum(inspecao_recorte='integral_recorte'),sum(inspecao_recorte='parcial_suficiente_erro_comum'),sum(ressalva_questao),sum(elegibilidade_integral_atestada) FROM escopo_didatico"))==(71,1,1,0))
    # Physical set union, not sum of complements nor a fabricated link.
    inter=ar&er;coexist=inter-links
    _exigir(links<=inter and coexist==COEXIST_IDS and len(inter)==73 and len(ar|er)==336 and not ar&NEW_ER_IDS)
    return {"geracao":7,"geracao_acessibilidade":6,"representacoes":158,"transcricoes":153,"descricoes_visuais_parciais":5,"erros_comuns_complementares":251,
      "vinculos_acessibilidade":len(links),"coexistencia_sem_vinculo_formal":len(coexist),"escopos_fisica":len(fis),"escopos_didatico":len(nonfis),
      "intersecao_ids":len(inter),"ids_complementados_distintos":len(ar|er),"acessibilidade_integral_atestada":0,
      "aplicados_base":0,"treino_ativo":0,"pontuavel":0,"publicado":0}

def abrir_complementos_privados(base,acessibilidade,erros_comuns,*,modo,base_sha256,acessibilidade_sha256,erros_comuns_sha256):
    if type(modo) is str and modo in (MODO_V1,MODO_V2,MODO_V3,MODO_V4,MODO_V5,MODO_V6):
        return v6.abrir_complementos_privados(base,acessibilidade,erros_comuns,modo=modo,base_sha256=base_sha256,
            acessibilidade_sha256=acessibilidade_sha256,erros_comuns_sha256=erros_comuns_sha256)
    cs=[];checks=[]
    try:
        _exigir(type(modo) is str and modo==MODO_V7 and all(_sha(x) for x in (base_sha256,acessibilidade_sha256,erros_comuns_sha256)) and
              (base_sha256,acessibilidade_sha256,erros_comuns_sha256)==(BASE_SHA,ACESS_SHA_V7,ERRO_SHA_V7))
        for p,(h,n) in zip((base,acessibilidade,erros_comuns),PINS_V7):
            c,f=v1._open(p,h,n);cs.append(c);checks.append(f)
        summary=_validar_v7(*cs)
        for f in checks:f()
        return _LeitorV7(cs,checks,summary)
    except _EXC:
        for c in cs:c.close()
        raise ValueError("complementos_indisponiveis") from None

class _LeitorV7(v1._Leitor):
    # Explicit metadata-only distinction between coexistence and a sealed link.
    # V1-V6 objects retain their unchanged estado() DTO.
    def estado(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,a,e=self._cs
            r=v1._maybe(a,"SELECT tipo,versao,modo,escopo_figura FROM representacao WHERE id_ocorrencia=?",(id,))
            x=v1._maybe(e,"SELECT qa_independente_erro_comum FROM complemento_erro_comum WHERE id=?",(id,))
            z=v1._maybe(e,"SELECT acesso_origem_geracao FROM vinculo_acessibilidade WHERE id=?",(id,))
            _exigir(r is not None or x is not None);o=v1._target(b,id)
            have_both=r is not None and x is not None
            _exigir((z is not None)==(id in OLD_LINK_IDS) and (have_both and z is None)==(id in COEXIST_IDS))
            if z is not None:_exigir(have_both and z[0]==(4 if id in v5.C161_IDS else 3))
            visual=None if r is None or id not in (v5.PV25_IDS|v6.NEW_AC_IDS) else ("parcial_focal_formulas" if id==f"{v5.PV25_CID}-q09" else "recorte_integral")
            scope=None
            if id in FIS_IDS:_exigir(x is not None);scope={"tipo":"fisica",**v6._scope_fis(e,id)}
            if id in NEW_ER_IDS:
                _exigir(x is not None and o["idioma"]==_idioma(NEW_DISC[id]))
                _exigir(tuple(_one(b,"SELECT disciplina FROM ocorrencia WHERE id=?",(id,)))==(NEW_DISC[id],))
                scope={"tipo":"didatico",**_scope_new(e,id,NEW_DISC[id],o["idioma"])}
            elif id in v6.NONFIS_IDS:_exigir(x is not None);scope={"tipo":"didatico",**v6._scope_nonfis(e,id,v6.NEW_DISC[id])}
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
            out=v6._representacao_v6(b,a,r);self._check();return out
        except _EXC:return {"situacao":"indisponivel"}
    def ler_erro_comum(self,id):
        try:
            self._check();_exigir(v1._id(id))
            b,a,e=self._cs
            r=v1._maybe(e,"SELECT * FROM complemento_erro_comum WHERE id=?",(id,));_exigir(r is not None)
            out=_erro_v7(b,a,e,r);self._check();return out
        except _EXC:return {"situacao":"indisponivel"}
