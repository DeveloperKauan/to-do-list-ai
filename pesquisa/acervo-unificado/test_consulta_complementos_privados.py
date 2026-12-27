"""All synthetic fixtures. No official content, private source or real DB."""
import copy
import hashlib
import json
import sqlite3
import unittest
from unittest.mock import patch
import consulta_complementos_privados as m

PVBOOK=m.ER_LOTES[next(iter(m.ER_LOTES))][1]
PV=PVBOOK+"-q99"
EN="enem-fixture-d2-c7-q099"
FU="fuvest-2018-f1-v-q099"
ENBOOK="enem-fixture-d2-c7"
FUBOOK="fuvest-2018-f1-v"
RECT="[1,2,3,4]"; BLOB=b"fixture image"
DIG=m._shab(BLOB); PROVA=m._shat("prova sintética"); FOLHA=m._shat("folha sintética")
QA=next(iter(m.AC_LOTES)); AUT=sorted(m.AC_LOTES[QA][1])[0]
ER_AUT=next(iter(m.ER_LOTES)); ER_QA=m.ER_LOTES[ER_AUT][0]
def js(o):return json.dumps(o,ensure_ascii=False,separators=(",",":"))
def mem():
    c=sqlite3.connect(":memory:");c.row_factory=sqlite3.Row
    c.create_function("sha_text",1,m._shat);c.create_function("sha_blob",1,m._shab)
    return c
def insert(c,t,d):
    c.execute("INSERT INTO "+t+"("+",".join(d)+") VALUES("+",".join("?" for _ in d)+")",tuple(d.values()))
def base_meta(c,id,slot,exam,year,book,pos,lang,typ,t,opts,n,pf,sf,**more):
    d=dict(id=id,slot=slot,origem_id=id,chave_documental=js([exam,year,book,pos,lang]),exame=exam,edicao=year,
        caderno_id=book,aplicacao="regular" if exam!="provao" else "reaplicacao",
        aplicacao_fonte="regular" if exam!="provao" else "reaplicacao",serie=1,dia=2,posicao=pos,pagina_pdf=3,
        idioma=lang,tipo_conteudo=typ,estado="montada_privada",restricao=None,tem_texto=t,tem_opcoes_texto=opts,
        tem_erro_comum=0,tem_resolucao=1,n_assets=n,n_contextos_materiais=0,n_recortes_contexto=0,n_contextos_documentais=0,
        qa_independente=0,acessibilidade_pendente=None,prova_fonte=pf,folha_fonte=sf,qa_humana=0,
        folha_definitiva=0,treino_ativo=0,pontuavel=0,publicado=0)
    d.update(more);insert(c,"ocorrencia",d)
def fixture():
    b,a,e=mem(),mem(),mem()
    b.executescript("""
    CREATE TABLE ocorrencia(id,slot,origem_id,chave_documental,exame,edicao,caderno_id,aplicacao,aplicacao_fonte,serie,dia,posicao,pagina_pdf,idioma,tipo_conteudo,estado,restricao,tem_texto,tem_opcoes_texto,tem_erro_comum,tem_resolucao,n_assets,n_contextos_materiais,n_recortes_contexto,n_contextos_documentais,qa_independente,acessibilidade_pendente,prova_fonte,folha_fonte,qa_humana,folha_definitiva,treino_ativo,pontuavel,publicado);
    CREATE TABLE raw_provao__questao(id,texto,resolucao,pacote_json,alternativas_json,caderno_id,posicao,pagina_pdf,tipo_conteudo,prova_fonte,folha_fonte,folha_definitiva,treino_ativo,pontuavel,publicado,erro_comum,revisao_status);
    CREATE TABLE raw_provao__imagem(questao_id,asset_id,alt,sha256,bytes,tipo);
    CREATE TABLE raw_provao__fonte(fonte_id,sha256,custodia_verificada,papel,aplicacao,edicao,serie);
    CREATE TABLE raw_provao__reserva(caderno_id,posicao);
    CREATE TABLE raw_enem__questao(nominal_id,tipo,enunciado,alternativas_json,qa_independente,prova_fonte,folha_fonte,qa_humana,folha_definitiva,treino_ativo,pontuavel,publicado);
    CREATE TABLE raw_enem__imagem(nominal_id,asset_id,sha256,conteudo,pagina_pdf,bbox_json,tipo,alt);
    CREATE TABLE raw_enem__fonte(id,sha256,byte_exato,papel,caderno_id);
    CREATE TABLE raw_enem__nominal(id,caderno_id,posicao,idioma,pagina_pdf);
    CREATE TABLE raw_enem__reserva(nominal_id);
    CREATE TABLE raw_enem__contexto_questao(nominal_id);
    CREATE TABLE raw_fuvest2018__question(id,accessible_context_pending,formato);
    CREATE TABLE raw_fuvest2018__question_asset(question_id,asset_id);
    CREATE TABLE raw_fuvest2018__asset(id,source_id,sha256,png,bytes,page,type,crop_json,alt);
    CREATE TABLE raw_fuvest2018__source(id,sha256);
    CREATE TABLE raw_fuvest2018__qa_parecer_privado(id,resultado,parecer_sha256);
    CREATE TABLE raw_fuvest2018__option(question_id,ordinal,body);
    CREATE TABLE raw_fuvest2018__reserve(id);
    CREATE TABLE raw_fuvest2018__annulment(id);
    """)
    a.executescript("""
    CREATE TABLE lote(qa_sha256,total,autores_sha_json,status);
    CREATE TABLE representacao(id_ocorrencia,tipo,versao,slot,origem_id,chave_documental,tipo_conteudo_origem,pagina_pdf,modo,escopo_figura,payload_json,payload_sha256,payload_utf8_bytes,preimage_json,preimage_sha256,autor_sha256,qa_sha256,status,direitos,qa_humana,acessibilidade_integral,folha_definitiva,publicavel,treino_ativo,pontuavel,publicado);
    CREATE TABLE evidencia_recorte(id_ocorrencia,tipo,versao,slot,asset_id,papel,pagina_pdf,rect_json,prova_sha256,folha_sha256,asset_sha256,asset_bytes,texto_nativo_sha256);
    CREATE TABLE parecer_transcricao(id_ocorrencia,tipo,versao,parecer_sha256,payload_sha256,escopo,resultado);
    """)
    e.executescript("""
    CREATE TABLE lote(autor_sha256,qa_sha256,caderno_id,quantidade,qa_schema);
    CREATE TABLE complemento_erro_comum(id,autor_sha256,qa_sha256,caderno_id,posicao,pagina_pdf,erro_comum,proposta_sha256,source_text_sha256,existing_resolution_sha256,origin_pack_sha256,asset_sha256,asset_bytes,prova_sha256,folha_sha256,preimagem,tem_erro_comum_base,estado_base,qa_independente_erro_comum,aplicado_base,qa_humana,direitos_independentes,folha_definitiva,treino_ativo,pontuavel,publicado);
    """)
    pvtype="recorte_integral_texto_auxiliar";pvt="Texto auxiliar sintético";pvr="Resolução sintética"
    pack=js({"rect_points":[1,2,3,4],"png_bytes":len(BLOB)})
    base_meta(b,PV,"provao","provao",2023,PVBOOK,99,None,pvtype,0,0,1,"P","G")
    insert(b,"raw_provao__questao",dict(id=PV,texto=pvt,resolucao=pvr,pacote_json=pack,alternativas_json=None,caderno_id=PVBOOK,posicao=99,pagina_pdf=3,tipo_conteudo=pvtype,prova_fonte="P",folha_fonte="G",folha_definitiva=0,treino_ativo=0,pontuavel=0,publicado=0,erro_comum=None,revisao_status="privada_pendente"))
    insert(b,"raw_provao__imagem",dict(questao_id=PV,asset_id="apv",alt=None,sha256=DIG,bytes=BLOB,tipo="recorte_integral"))
    for fid,h,papel in (("P",PROVA,"prova"),("G",FOLHA,"gabarito")):
        insert(b,"raw_provao__fonte",dict(fonte_id=fid,sha256=h,custodia_verificada=1,papel=papel,aplicacao="reaplicacao",edicao=2023,serie=1))
    pvp={"blocos_enunciado":[{"tipo":"paragrafo","texto":"Escolha uma unidade."}],"alternativas":[{"rotulo":x,"texto":"unidade "+x} for x in "ABCDE"],"figura":None}
    pvpre={"texto_auxiliar_sha256":m._shat(pvt),"texto_auxiliar_utf8_bytes":len(pvt.encode()),"alternativas_json":"SQL_NULL","asset_alt":"SQL_NULL","pacote_json_sha256":m._shat(pack),"sidecar":"AUSENTE"}
    enalt="Figura auxiliar sintética"
    base_meta(b,EN,"enem","enem",2099,ENBOOK,99,"comum","recorte_integral",0,0,1,"EP","EG",qa_independente=1)
    insert(b,"raw_enem__questao",dict(nominal_id=EN,tipo="recorte_integral",enunciado=None,alternativas_json=None,qa_independente=1,prova_fonte="EP",folha_fonte="EG",qa_humana=0,folha_definitiva=0,treino_ativo=0,pontuavel=0,publicado=0))
    insert(b,"raw_enem__imagem",dict(nominal_id=EN,asset_id="aen",sha256=DIG,conteudo=BLOB,pagina_pdf=3,bbox_json=RECT,tipo="recorte_integral",alt=enalt))
    for fid,h,papel,ex in (("EP",PROVA,"prova",0),("EG",FOLHA,"gabarito",1)):
        insert(b,"raw_enem__fonte",dict(id=fid,sha256=h,byte_exato=ex,papel=papel,caderno_id=ENBOOK))
    insert(b,"raw_enem__nominal",dict(id=EN,caderno_id=ENBOOK,posicao=99,idioma="comum",pagina_pdf=3))
    enp={"enunciado":"Compare medidas.","alternativas":["unidade "+x for x in "ABCDE"],"estrutura_editorial":{"listas":0}}
    enpre={"tipo":"recorte_integral","enunciado_sql_null":True,"alternativas_sql_null":True,"qa_independente_material_privado":True,"qa_nova_transcricao":False,"asset_alt_sha256":m._shat(enalt),"prova_byte_exata":False,"folha_byte_exata":True}
    ftyp="objetiva_5_alternativas_graficas";foalt="Descrição anterior sintética"
    base_meta(b,FU,"fuvest2018","fuvest",2018,FUBOOK,99,None,ftyp,1,0,1,"1","2",acessibilidade_pendente=1)
    insert(b,"raw_fuvest2018__question",dict(id=FU,accessible_context_pending=1,formato=ftyp))
    insert(b,"raw_fuvest2018__question_asset",dict(question_id=FU,asset_id="afu"))
    insert(b,"raw_fuvest2018__asset",dict(id="afu",source_id=1,sha256=DIG,png=BLOB,bytes=len(BLOB),page=3,type="conferencia_opcoes_graficas",crop_json=RECT,alt=foalt))
    insert(b,"raw_fuvest2018__source",dict(id=1,sha256=PROVA))
    insert(b,"raw_fuvest2018__qa_parecer_privado",dict(id=FU,resultado="GO_CANDIDATA_PRIVADA",parecer_sha256=m._shat("qa anterior")))
    fop=[];fpreop=[]
    for i,label in enumerate("ABCDE"):
        body=f"Placeholder gráfico {label}";desc=f"Descrição gráfica {label}"
        insert(b,"raw_fuvest2018__option",dict(question_id=FU,ordinal=i,body=body))
        fop.append(dict(ordinal=i,rotulo=label,descricao=desc))
        fpreop.append(dict(ordinal=i,baseline_sha256=m._shat(body),proposed_sha256=m._shat(desc)))
    fup={"descricao_asset":"Descrição parcial sintética","descricoes_opcoes":fop}
    fpre={"asset_alt_sha256":m._shat(foalt),"opcoes":fpreop,"context_pending":1}
    insert(a,"lote",dict(qa_sha256=QA,total=3,autores_sha_json=js([AUT]),status="go_escopo_privado_candidato"))
    specs=[(PV,"transcricao_enunciado_opcoes","texto_nativo_cotejado_visual","sem_figura",pvp,pvpre,"apv","recorte_integral",FOLHA,m._shat(pvt)),
           (EN,"transcricao_enunciado_opcoes","transcricao_visual_enem","sem_figura",enp,enpre,"aen","recorte_integral",FOLHA,None),
           (FU,"descricao_visual_parcial","descricao_visual_fuvest","opcoes_graficas",fup,fpre,"afu","conferencia_opcoes_graficas",None,None)]
    for id,t,modo,scope,pay,pre,asset,papel,fol,nativo in specs:
        o=m._target(b,id);p=js(pay);z=js(pre);h=m._shat(p)
        r=dict(id_ocorrencia=id,tipo=t,versao=1,slot=o["slot"],origem_id=id,chave_documental=o["chave_documental"],tipo_conteudo_origem=o["tipo_conteudo"],pagina_pdf=3,
          modo=modo,escopo_figura=scope,payload_json=p,payload_sha256=h,payload_utf8_bytes=len(p.encode()),preimage_json=z,preimage_sha256=m._shat(z),
          autor_sha256=AUT,qa_sha256=QA,status="qa_escopo_privado_go_candidato",**dict.fromkeys(m._GATES_AC,0))
        insert(a,"representacao",r)
        insert(a,"evidencia_recorte",dict(id_ocorrencia=id,tipo=t,versao=1,slot=o["slot"],asset_id=asset,papel=papel,pagina_pdf=3,rect_json=RECT,
             prova_sha256=PROVA,folha_sha256=fol,asset_sha256=DIG,asset_bytes=len(BLOB),texto_nativo_sha256=nativo))
        insert(a,"parecer_transcricao",dict(id_ocorrencia=id,tipo=t,versao=1,parecer_sha256=QA,payload_sha256=h,escopo=modo+"|"+scope,resultado="GO_SIDECAR_PRIVADO"))
    # A single synthetic error in the same canonical occurrence demonstrates
    # separation of types. The actual pinned 45+47 artifacts are disjoint.
    txt="Não confundir as unidades.";r=dict(id=PV,autor_sha256=ER_AUT,qa_sha256=ER_QA,caderno_id=PVBOOK,posicao=99,pagina_pdf=3,
        erro_comum=txt,proposta_sha256=m._shat(txt),source_text_sha256=m._shat(pvt),existing_resolution_sha256=m._shat(pvr),origin_pack_sha256=m._shat(pack),
        asset_sha256=DIG,asset_bytes=len(BLOB),prova_sha256=PROVA,folha_sha256=FOLHA,preimagem="SQL_NULL",tem_erro_comum_base=0,estado_base="montada_privada",
        qa_independente_erro_comum=1,**dict.fromkeys(m._GATES_ER,0))
    insert(e,"complemento_erro_comum",r)
    insert(e,"lote",dict(autor_sha256=ER_AUT,qa_sha256=ER_QA,caderno_id=PVBOOK,quantidade=15,qa_schema=m.ER_LOTES[ER_AUT][3]))
    return b,a,e

class TestContrato(unittest.TestCase):
    def setUp(self):self.b,self.a,self.e=fixture()
    def tearDown(self):
        for c in (self.b,self.a,self.e):c.close()
    def rep(self,id):
        r=self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
        return m._representacao(self.b,self.a,r)
    def err(self):
        return m._erro(self.b,self.e,self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(PV,)).fetchone())
    def reject_rep(self,id):self.assertRaises(m._Negada,self.rep,id)
    def reject_err(self):self.assertRaises(m._Negada,self.err)
    def test_GO_types(self):
        for id in (PV,EN,FU):
            o=self.rep(id);self.assertEqual(o["situacao"],"representacao_privada_proposta")
            for k in ("treino_ativo","pontuavel","publicado","folha_definitiva","qa_humana","direitos_confirmados","acessibilidade_integral_atestada","substitui_base"):self.assertIs(o[k],False)
        x=self.rep(FU);self.assertEqual(x["tipo"],"descricao_visual_parcial")
        self.assertEqual(set(x["payload"]),{"descricao_asset","descricoes_opcoes"})
        self.assertIs(x["opcoes_base_estruturadas"],False);self.assertEqual(x["contexto_acessivel_pendente_base"],1)
        y=self.rep(PV);self.assertIs(y["texto_base_estruturado"],False);self.assertIs(y["opcoes_base_estruturadas"],False)
        self.assertEqual(self.err()["preimagem_base"],"SQL_NULL")
    def test_payload_digest(self):
        self.a.execute("UPDATE representacao SET payload_json='{}' WHERE id_ocorrencia=?",(PV,));self.reject_rep(PV)
    def test_unknown_field_after_reseal(self):
        r=self.a.execute("SELECT payload_json FROM representacao WHERE id_ocorrencia=?",(PV,)).fetchone()[0]
        p=json.loads(r);p["alternativas"][0]["correta"]=True;s=js(p);h=m._shat(s)
        self.a.execute("UPDATE representacao SET payload_json=?,payload_sha256=?,payload_utf8_bytes=? WHERE id_ocorrencia=?",(s,h,len(s.encode()),PV))
        self.a.execute("UPDATE parecer_transcricao SET payload_sha256=? WHERE id_ocorrencia=?",(h,PV))
        self.reject_rep(PV)
    def test_qa_scope_wrong(self):
        self.a.execute("UPDATE parecer_transcricao SET escopo='outro' WHERE id_ocorrencia=?",(PV,));self.reject_rep(PV)
    def test_qa_duplicate(self):
        self.a.execute("INSERT INTO parecer_transcricao SELECT * FROM parecer_transcricao WHERE id_ocorrencia=?",(PV,));self.reject_rep(PV)
    def test_ev_duplicate(self):
        self.a.execute("INSERT INTO evidencia_recorte SELECT * FROM evidencia_recorte WHERE id_ocorrencia=?",(PV,));self.reject_rep(PV)
    def test_ev_sibling(self):
        self.a.execute("UPDATE evidencia_recorte SET asset_id='aen' WHERE id_ocorrencia=?",(PV,));self.reject_rep(PV)
    def test_ev_slot(self):
        self.a.execute("UPDATE evidencia_recorte SET slot='enem' WHERE id_ocorrencia=?",(PV,));self.reject_rep(PV)
    def test_chave(self):
        self.a.execute("UPDATE representacao SET chave_documental='[]' WHERE id_ocorrencia=?",(PV,));self.reject_rep(PV)
    def test_base_hold_and_restricao(self):
        self.b.execute("UPDATE ocorrencia SET estado='montada_privada_hold' WHERE id=?",(PV,));self.reject_rep(PV);self.reject_err()
        self.b.execute("UPDATE ocorrencia SET estado='montada_privada',restricao='teste' WHERE id=?",(PV,));self.reject_rep(PV);self.reject_err()
    def test_base_gate(self):
        self.b.execute("UPDATE ocorrencia SET pontuavel=1 WHERE id=?",(PV,));self.reject_rep(PV);self.reject_err()
    def test_provao_preimage_alt(self):
        self.b.execute("UPDATE raw_provao__imagem SET alt='null' WHERE questao_id=?",(PV,));self.reject_rep(PV)
    def test_provao_asset(self):
        self.b.execute("UPDATE raw_provao__imagem SET bytes=? WHERE questao_id=?",(b"other",PV));self.reject_rep(PV);self.reject_err()
    def test_provao_pack(self):
        self.b.execute("UPDATE raw_provao__questao SET pacote_json='{}' WHERE id=?",(PV,));self.reject_rep(PV);self.reject_err()
    def test_provao_error_preimage(self):
        self.b.execute("UPDATE raw_provao__questao SET erro_comum='null' WHERE id=?",(PV,));self.reject_err()
    def test_error_flag_zero(self):
        self.b.execute("UPDATE ocorrencia SET tem_erro_comum=1 WHERE id=?",(PV,));self.reject_err()
    def test_error_historical_resolution(self):
        self.b.execute("UPDATE raw_provao__questao SET resolucao='modificada' WHERE id=?",(PV,));self.reject_err()
    def test_error_qa_pair(self):
        self.e.execute("UPDATE complemento_erro_comum SET qa_sha256=?",("f"*64,));self.reject_err()
    def test_error_post(self):
        self.e.execute("UPDATE complemento_erro_comum SET erro_comum='novo'");self.reject_err()
    def test_enem_sql_null(self):
        self.b.execute("UPDATE raw_enem__questao SET enunciado='null'");self.reject_rep(EN)
    def test_enem_context(self):
        self.b.execute("INSERT INTO raw_enem__contexto_questao VALUES(?)",(EN,));self.reject_rep(EN)
    def test_enem_leaf(self):
        self.b.execute("UPDATE raw_enem__fonte SET byte_exato=0 WHERE papel='gabarito'");self.reject_rep(EN)
    def test_fuvest_option_baseline(self):
        self.b.execute("UPDATE raw_fuvest2018__option SET body='novo' WHERE ordinal=0");self.reject_rep(FU)
    def test_fuvest_context_pending(self):
        self.b.execute("UPDATE raw_fuvest2018__question SET accessible_context_pending=0");self.reject_rep(FU)
    def test_fuvest_type_promotion(self):
        self.a.execute("UPDATE representacao SET tipo='transcricao_enunciado_opcoes' WHERE id_ocorrencia=?",(FU,));self.reject_rep(FU)
    def test_qa_gate(self):
        self.a.execute("UPDATE representacao SET acessibilidade_integral=1 WHERE id_ocorrencia=?",(PV,));self.reject_rep(PV)
    def test_exact_public_pins(self):
        with patch.object(m,"_open",side_effect=AssertionError("nao abrir")) as p:
            with self.assertRaises(ValueError): m.abrir_complementos_privados("b","a","e",modo=m.MODO,base_sha256=m.BASE_SHA,acessibilidade_sha256="f"*64,erros_comuns_sha256=m.ERRO_SHA)
            p.assert_not_called()
    def test_explicit_read_and_estado(self):
        r=m._Leitor([self.b,self.a,self.e],[lambda:None]*3,{"gates":0})
        estado=r.estado(PV);self.assertTrue(estado["erro_comum_complementar"]);self.assertNotIn("payload",estado)
        self.assertNotIn("texto",estado);self.assertIs(estado["acessibilidade_integral_atestada"],False)
        invalido={"situacao":"indisponivel"}
        for v in (True,0,2,"1",None):self.assertEqual(r.ler_representacao(PV,versao=v),invalido)
        self.assertEqual(r.ler_erro_comum(EN),invalido)
        self.assertEqual(r.estado("fixture-ausente"),invalido)
        self.assertEqual(r.ler_representacao(PV,versao=1)["tipo"],"transcricao_enunciado_opcoes")
        self.assertEqual(r.ler_erro_comum(PV)["etapa"],"erro_comum")
        r.close();self.assertEqual(r.ler_representacao(PV,versao=1),invalido)
        with self.assertRaises(ValueError):r.resumo()
    def test_changed_file_check(self):
        def changed():raise m._Negada()
        r=m._Leitor([self.b,self.a,self.e],[changed],{})
        self.assertEqual(r.ler_erro_comum(PV),{"situacao":"indisponivel"})
        self.assertEqual(r.estado(PV),{"situacao":"indisponivel"})
    def test_duplicate_json_nan(self):
        for s in ('{"a":1,"a":2}','{"a":NaN}'):
            with self.assertRaises(m._Negada):m._json(s)
if __name__=="__main__":unittest.main()
