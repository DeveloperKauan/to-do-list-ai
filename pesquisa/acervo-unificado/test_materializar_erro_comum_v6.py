"""V6 synthetic tests only; no real base/payload/pin files or filesystem writes."""
import copy
import hashlib
import sqlite3
import unittest
from unittest.mock import patch
import materializar_erro_comum_v6 as m
import materializar_erro_comum_v5 as v5

def dig(x):return hashlib.sha256(x.encode()).hexdigest()
def row(id,ah,qh,c,p):
    s="Erro comum sintético"
    return (id,ah,qh,c,p,1,s,dig(s),dig("texto"),dig("res"),dig("pack"),dig("asset"),10,dig("prova"),dig("folha"),
            "SQL_NULL",0,"montada_privada",1,0,0,0,0,0,0,0)
def old_fixture():
    d=sqlite3.connect(":memory:");d.execute("PRAGMA foreign_keys=ON");d.executescript(v5.DDL)
    d.execute("INSERT INTO manifesto VALUES(1,?,?,?,'complemento_didatico_privado_offline',0,0,0,0,0,0)",(v5.SCHEMA,m.BASE_SHA,m.ORIGEM_SHA))
    for ah,(qh,c,n,qs) in v5.TRUSTED_LOTES.items():
        d.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(ah,qh,qs,c,n))
        for p in range(1,n+1):d.execute(m.INSERT_COMP,row(f"{c}-fixture-{p}",ah,qh,c,p))
    return d
def access_fixture():
    a=sqlite3.connect(":memory:")
    a.executescript("""
    CREATE TABLE representacao(id_ocorrencia,tipo,versao,payload_sha256,preimage_sha256,autor_sha256,qa_sha256,slot,origem_id,direitos,qa_humana,acessibilidade_integral,folha_definitiva,publicavel,treino_ativo,pontuavel,publicado);
    CREATE TABLE parecer_transcricao(id_ocorrencia,tipo,versao,resultado,escopo);
    CREATE TABLE evidencia_recorte(id_ocorrencia,tipo,versao,asset_sha256,asset_id,asset_bytes,pagina_pdf);
    """)
    for id in sorted(m.MATH_IDS)+[f"fixture-access-{i}" for i in range(50)]:
        vals=(id,"transcricao_enunciado_opcoes",1,dig("payload"),dig("preimage"),dig("autor-acesso"),dig("qa-acesso"),"provao",id,0,0,0,0,0,0,0,0)
        a.execute("INSERT INTO representacao VALUES("+",".join("?" for _ in vals)+")",vals)
        a.execute("INSERT INTO parecer_transcricao VALUES(?,?,?,?,?)",(id,"transcricao_enunciado_opcoes",1,"GO_SIDECAR_PRIVADO","texto_nativo_cotejado_visual|sem_figura"))
        a.execute("INSERT INTO evidencia_recorte VALUES(?,?,?,?,?,?,?)",(id,"transcricao_enunciado_opcoes",1,dig("asset"),"asset",10,1))
    return a
def full_fixture():
    old=old_fixture();access=access_fixture();d=m._init();m._manifesto(d);ids_old=m._copy_old(d,old)
    for ah,(qh,c,_,_,_,ps,_) in m.MATH.items():
        m._receipt(d,ah,qh,v5.QA2,[(c,len(ps))],"matematica_acessibilidade")
        for p in ps:
            id=f"{c}-q{p:02d}";d.execute(m.INSERT_COMP,row(id,ah,qh,c,p))
            link=(id,m.ACCESS_SHA,3,"transcricao_enunciado_opcoes",1,dig("payload"),dig("preimage"),dig("autor-acesso"),dig("qa-acesso"),"GO_SIDECAR_PRIVADO","texto_nativo_cotejado_visual|sem_figura",dig("asset"),10,1,1)
            d.execute("INSERT INTO vinculo_acessibilidade VALUES("+",".join("?" for _ in link)+")",link)
    m._receipt(d,m.FIS_AUTOR,m.FIS_QA,m.FIS_SCHEMA,[(c,4) for c in m.FIS],"fisica_multi_caderno")
    for c,(_,_,_,_,ps) in m.FIS.items():
        for p in ps:
            id=f"{c}-q{p:02d}";d.execute(m.INSERT_COMP,row(id,m.FIS_AUTOR,m.FIS_QA,c,p))
            d.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id==m.PARTIAL else "integral_recorte",int(id in m.RESSALVAS)))
    return d,old,access,ids_old

def fis_doc():
    a={"schema":m.FIS_AUT_SCHEMA,"bases":{"origem":{"sha256":m.ORIGEM_SHA},"unificadoV1":{"sha256":m.BASE_SHA}},
       "gates":dict.fromkeys("qaRedacaoErroComumIndependente qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado".split(),False),
       "controles":dict.fromkeys("selecionadas idsUnicos deltaErrosComunsPretendido recortesSHAConfirmados recortesInspecionados preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricao solucoesExistentes disjuncao57Mais30".split(),12),"lotes":[]}
    a["gates"]["deltaHistorico"]=0
    a["controles"].update(cadernos=3,paresDocumentais=3,checagensFisicas=96,checagensFisicasOk=96,controleTematicoApoio=36,controleTematicoApoioOk=36,semChaveOuResultadoNaProposta=True,basesInalteradas=True,aplicadas=0,gatesAlterados=0,provaFolhaReabertas=0)
    q={"schema":m.FIS_SCHEMA,"sourcePino":{"sha256":m.FIS_AUTOR},"bases":a["bases"],
        "sidecarAnterior":{"sha256":m.PREVIOUS_SHA,"existentes":87,"overlap":0},
        "resultado":{"candidatas":12,"goCasPrivado":12,"recortesHash":12,"controles":156,"controlesOk":156,
        "recomputacoesNumericas":9,"inspecaoVisualIntegral":11,"inspecaoVisualParcialSuficiente":1,"hold":0,"aplicadas":0},
        "gates":dict.fromkeys("qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado".split(),False),"identidades":[],"sourceMetadata":[],"items":[]}
    q["gates"].update(qaIndependenteDasRedacoes=True,deltaHistorico=0)
    for c,(year,serie,ap,apf,ps) in m.FIS.items():
        ident={"cadernoId":c,"edicao":year,"serie":serie,"dia":1,"aplicacao":ap,"aplicacaoFonte":apf,"variante":"V1","disciplina":"Física"}
        q["identidades"].append(ident);lot={"identidade":ident,"provaFolhaCustodia":[],"items":[]};a["lotes"].append(lot)
        for role in ("prova","gabarito"):
            f={"fonte_id":c+"-"+role,"edicao":year,"aplicacao":apf,"serie":serie,"dia":"ling-nat","papel":role,"sha256":dig(role+c),"tamanho_bytes":5,"paginas":5,"custodia_verificada":True,"definitiva":False,"shaFisicoReconferido":False}
            lot["provaFolhaCustodia"].append(f);q["sourceMetadata"].append(dict(f))
        for p in ps:
            id=f"{c}-q{p:02d}"
            h={"sourceTextSha256":dig("texto"),"existingResolutionSha256":dig("res"),"originPackSha256":dig("pack")}
            item={"id":id,"cadernoId":c,"posicao":p,"bindings":h,"asset":{"sha256":dig("asset"),"bytes":10},"cas":{"proposedSha256":dig("Erro comum sintético")}}
            lot["items"].append(item)
            q["items"].append({"id":id,"cadernoId":c,"posicao":p,"estado":"GO_CAS_PRIVADO","applied":False,
               "preimage":{"type":"sql_null","value":None,"unificadoTemErroComum":0},"postimageSha256":item["cas"]["proposedSha256"],
               "bindings":{**h,"assetSha256":dig("asset"),"assetBytes":10},"checks":dict.fromkeys(m.FIS_CHECKS.split(),True)})
    return a,q,m.FIS_QA,0

class TestSchemaV2(unittest.TestCase):
    def setUp(self):self.d,self.old,self.access,self.ids=full_fixture()
    def tearDown(self):
        for c in (self.d,self.old,self.access):c.close()
    def check(self):return m._readback(self.d,self.old,self.access,self.ids)
    def reject(self):self.assertRaises(m._rec,self.check)
    def test_complete_counts_and_overlap(self):self.assertEqual(self.check(),(22,171))
    def test_parent_child_composite(self):
        self.assertEqual(self.d.execute("select count(*) from lote where autor_sha256=?",(m.FIS_AUTOR,)).fetchone()[0],3)
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute(m.INSERT_COMP,row("other",m.FIS_AUTOR,m.FIS_QA,"wrong-caderno",1))
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(m.FIS_AUTOR,"f"*64,m.FIS_SCHEMA,"wrong-caderno",1))
    def test_parent_count_not_aggregate(self):
        self.d.execute("UPDATE recebimento SET qtde_itens=qtde_itens+1 WHERE autor_sha256=?",(m.FIS_AUTOR,));self.reject()
    def test_child_total_swap(self):
        c1,c2=list(m.FIS)[:2]
        self.d.execute("UPDATE lote SET quantidade=quantidade+1 WHERE caderno_id=?",(c1,))
        self.d.execute("UPDATE lote SET quantidade=quantidade-1 WHERE caderno_id=?",(c2,));self.reject()
    def test_vinculo_sibling_digest_swap(self):
        id=next(iter(m.MATH_IDS))
        self.d.execute("UPDATE vinculo_acessibilidade SET payload_sha256=? WHERE id=?",("f"*64,id));self.reject()
    def test_vinculo_count_preserved_wrong_id(self):
        old=next(iter(m.MATH_IDS));new=next(iter(m.FIS_IDS))
        self.d.execute("UPDATE vinculo_acessibilidade SET id=? WHERE id=?",(new,old));self.reject()
    def test_old_payload_reseal_still_rejects(self):
        id=next(iter(self.ids))
        self.d.execute("UPDATE complemento_erro_comum SET erro_comum=?,proposta_sha256=? WHERE id=?",("changed",dig("changed"),id));self.reject()
    def test_gate_constraint(self):
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("UPDATE complemento_erro_comum SET publicado=1")
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("UPDATE escopo_fisica SET elegibilidade_integral_atestada=1")
    def test_fis_partial_to_integral(self):
        self.d.execute("UPDATE escopo_fisica SET inspecao_recorte='integral_recorte' WHERE id=?",(m.PARTIAL,));self.reject()
    def test_fis_ressalva_drop(self):
        self.d.execute("UPDATE escopo_fisica SET ressalva_questao=0 WHERE id=?",(next(iter(m.RESSALVAS)),));self.reject()
    def test_allowlist_before_open(self):
        pairs=[("a",h,"q",q) for h,q in m.NEW_PAIRS.items()]
        for x in (pairs[:-1],pairs+[pairs[0]],[pairs[0]]*4):
            with patch.object(m.r1,"_open",side_effect=AssertionError("no open")) as rd:
                with self.assertRaises(m._rec):m.construir("b","a","e",x)
                rd.assert_not_called()
    def test_math_access_exact_profile(self):
        id=next(iter(m.MATH_IDS))
        item={"asset":{"sha256":dig("asset"),"id":"asset","bytes":10},"sourcePage":1,
             "accessibilityQAEvidence":{"type":"transcricao_enunciado_opcoes","version":1,"payloadSha256":dig("payload"),"preimageSha256":dig("preimage"),"authorSha256":dig("autor-acesso"),"qaSha256":dig("qa-acesso"),"result":"GO_SIDECAR_PRIVADO","scope":"texto_nativo_cotejado_visual|sem_figura","sameRecorteSha":True,"erroComumSidecarV3Absent":True,"newDidacticQAPending":True}}
        z=item["accessibilityQAEvidence"]
        qa={"didactic_predecessor_sha256":m.PREVIOUS_SHA,"accessibility":{"sidecar_sha256":m.ACCESS_SHA,"tipo":z["type"],"versao":1,"payload_sha256":z["payloadSha256"],"preimage_sha256":z["preimageSha256"],"autor_sha256":z["authorSha256"],"qa_sha256":z["qaSha256"],"resultado":z["result"],"escopo":z["scope"],"same_asset_sha256":dig("asset")}}
        self.assertEqual(m._math_access(self.access,id,item,qa)[0],id)
        for key,val in (("qa_sha256","f"*64),("versao",2),("same_asset_sha256","e"*64),("payload_sha256","d"*64)):
            q=copy.deepcopy(qa);q["accessibility"][key]=val
            with self.assertRaises(m._rec):m._math_access(self.access,id,item,q)

class TestPhysicsProfile(unittest.TestCase):
    def run_profile(self,doc):
        # Actual raw CAS is exercised in physical smoke; here only multi-caderno
        # format/QA/child binding receives synthetic row factory, no fake QA pins used.
        d=m._init();old=old_fixture();a=access_fixture()
        try:
            def src(_b,l,_i):return l["provaFolhaCustodia"]
            def val(_b,i,ident,_ps,_pf,_sf,ah,qh,_physics):return row(i["id"],ah,qh,ident["cadernoId"],i["posicao"])
            with patch.object(m,"_source_pair",side_effect=src),patch.object(m,"_base_item",side_effect=val):
                m._physics(None,a,old,d,doc)
            return d.execute("SELECT count(*) FROM complemento_erro_comum").fetchone()[0],d.execute("SELECT count(*) FROM lote").fetchone()[0]
        finally:
            for c in (d,old,a):c.close()
    def test_fis_profile_go(self):self.assertEqual(self.run_profile(fis_doc()),(12,3))
    def test_fis_cross_caderno_qa(self):
        a,q,h,n=fis_doc();q["items"][0]["cadernoId"]=list(m.FIS)[1]
        with self.assertRaises(m._rec):self.run_profile((a,q,h,n))
    def test_fis_mismatched_child_set(self):
        a,q,h,n=fis_doc();a["lotes"][0]["items"][0]["posicao"]=99
        # _base_item mocked, so assert structural child ID mismatch instead.
        a["lotes"][0]["items"][0]["id"]="fake-sibling"
        with self.assertRaises(m._rec):self.run_profile((a,q,h,n))
    def test_fis_meta_and_qa(self):
        for name in ("source","checks","total"):
            a,q,h,n=fis_doc()
            if name=="source":q["sourceMetadata"][0]["shaFisicoReconferido"]=True
            elif name=="checks":q["items"][0]["checks"]["didatica"]=False
            else:q["resultado"]["controlesOk"]=155
            with self.assertRaises(m._rec):self.run_profile((a,q,h,n))

if __name__=="__main__":unittest.main()
