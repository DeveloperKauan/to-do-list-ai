"""V7 metadata/schema fixtures in RAM; no real content, no file writes."""
import copy
import sqlite3
import unittest
from unittest.mock import patch
import materializar_erro_comum_v7 as m
import materializar_erro_comum_v6 as v6
import test_materializar_erro_comum_v6 as fx

def all_fixture():
    old,old87,a,_=fx.full_fixture()
    d=m._init();m._manifesto(d);ids=m._copy_old(d,old)
    for ah,s in m.FIS.items():
        v6._receipt(d,ah,s["qa"],v6.FIS_SCHEMA,[(c,len(x[4])) for c,x in s["books"].items()],"fisica_multi_caderno")
        for c,x in s["books"].items():
            for p in x[4]:
                id=f"{c}-q{p:02d}";d.execute(m.INSERT_COMP,fx.row(id,ah,s["qa"],c,p))
                d.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id in m.NEW_PARTIAL else "integral_recorte",int(id in m.NEW_RESSALVAS)))
    v6._receipt(d,m.C251_AUTOR,m.C251_QA,m.QA3,[(m.C251_CID,13)],"legado_caderno")
    for p in m.C251_POS:d.execute(m.INSERT_COMP,fx.row(f"{m.C251_CID}-q{p:02d}",m.C251_AUTOR,m.C251_QA,m.C251_CID,p))
    v6._receipt(d,m.C161_AUTOR,m.C161_QA,m.v5.QA2,[(m.C161_CID,12)],"matematica_acessibilidade")
    for p in m.C161_POS:
        id=f"{m.C161_CID}-q{p:02d}";d.execute(m.INSERT_COMP,fx.row(id,m.C161_AUTOR,m.C161_QA,m.C161_CID,p))
        vals=(id,"transcricao_enunciado_opcoes",1,fx.dig("new payload"),fx.dig("new preimage"),fx.dig("new author"),fx.dig("new qa"),"provao",id,0,0,0,0,0,0,0,0)
        a.execute("INSERT INTO representacao VALUES("+",".join("?" for _ in vals)+")",vals)
        a.execute("INSERT INTO parecer_transcricao VALUES(?,?,?,?,?)",(id,"transcricao_enunciado_opcoes",1,"GO_SIDECAR_PRIVADO","texto_nativo_cotejado_visual|sem_figura"))
        a.execute("INSERT INTO evidencia_recorte VALUES(?,?,?,?,?,?,?)",(id,"transcricao_enunciado_opcoes",1,fx.dig("asset"),"asset",10,1))
        link=(id,m.ACCESS_SHA,4,"transcricao_enunciado_opcoes",1,fx.dig("new payload"),fx.dig("new preimage"),fx.dig("new author"),fx.dig("new qa"),"GO_SIDECAR_PRIVADO","texto_nativo_cotejado_visual|sem_figura",fx.dig("asset"),10,1,1)
        m._insert_rows(d,"vinculo_acessibilidade",[link])
    for i in range(18):
        id=f"synthetic-access-new-{i}"
        vals=(id,"transcricao_enunciado_opcoes",1,fx.dig("p"),fx.dig("p0"),fx.dig("a"),fx.dig("q"),"enem",id,0,0,0,0,0,0,0,0)
        a.execute("INSERT INTO representacao VALUES("+",".join("?" for _ in vals)+")",vals)
    return d,old,old87,a,ids

def synthetic_binding():
    b={"schema":"prepara.qa.independente.erro_comum_privado_binding/1","previousDidacticQA":{"sha256":m.C161_QA},
       "author":{"sha256":m.C161_AUTOR},"accessibilityPhysicalQA":{"sha256":m.ACCESS_QA_SHA},"base":{"sha256":m.BASE_SHA},
       "accessibility":{"sha256":m.ACCESS_SHA,"generation":4,"total":102},
       "didacticExisting":{"sha256":m.PREVIOUS_SHA,"generation":4,"total":121,"all12absent":True,"membershipOnlyNotFullQA":True},
       "results":{"didacticGoBindingVerified":12,"postCasOnly":2,"hold":0,"applied":0,"physical_binding_pending":0,"predecessor121Unchanged":True},
       "verification":{"controls":117,"checks":{"synthetic":117},"failed":[],"rows":[{"id":id} for id in sorted(m.C161_IDS)]},
       "gates":dict.fromkeys("aplicado_base qa_humana direitos folha_definitiva acessibilidade_integral publicavel treino pontuavel publicado".split(),False)}
    a={"schema":"prepara.qa.independente.sidecar_acessibilidade/1","parecer":"GO_FISICO_PRIVADO_ACCESS102",
       "base":{"sha256":m.BASE_SHA},"candidate":{"sha256":m.ACCESS_SHA,"bytes":401408,"mode":"0600","geracao":4},
       "previous":{"sha256":m.OLD_ACCESS,"representacoes":72,"rowsExact":221},
       "physical":{"controls":1024,"failures":[],"counts":{"sidecar_meta":1,"lote":7,"representacao":102,"evidencia_recorte":102,"parecer_transcricao":102}},
       "guard":{"ok":16},"gates":dict.fromkeys("direitos qa_humana acessibilidade_integral folha_definitiva publicavel treino_ativo pontuavel publicado".split(),False)}
    return b,a

class TestGeneration5Schema(unittest.TestCase):
    def setUp(self):self.d,self.old,self.old87,self.access,self.ids=all_fixture()
    def tearDown(self):
        for d in (self.d,self.old,self.old87,self.access):d.close()
    def check(self):return m._readback(self.d,self.old,self.access,self.ids)
    def reject(self):self.assertRaises(m.v5.Recusado,self.check)
    def test_full_counts_and_overlap(self):self.assertEqual(self.check(),(34,244))
    def test_old_link_relabel_even_valid_pair_denied(self):
        id=next(iter(v6.MATH_IDS))
        self.d.execute("UPDATE vinculo_acessibilidade SET acesso_origem_geracao=4,acesso_origem_sha256=? WHERE id=?",(m.ACCESS_SHA,id))
        self.reject()
    def test_wrong_generation_hash_constraint(self):
        id=next(iter(v6.MATH_IDS))
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("UPDATE vinculo_acessibilidade SET acesso_origem_geracao=4 WHERE id=?",(id,))
    def test_new_link_wrong_current_digest(self):
        id=next(iter(m.C161_IDS))
        self.access.execute("UPDATE representacao SET payload_sha256=? WHERE id_ocorrencia=?",("f"*64,id))
        self.reject()
    def test_old_scope_drift(self):
        self.d.execute("UPDATE escopo_fisica SET ressalva_questao=0 WHERE id=?",(next(iter(v6.RESSALVAS)),))
        self.reject()
    def test_new_physics_partial_promotion(self):
        self.d.execute("UPDATE escopo_fisica SET inspecao_recorte='integral_recorte' WHERE id=?",(next(iter(m.NEW_PARTIAL)),))
        self.reject()
    def test_parent_cross_caderno_distinct(self):
        c="provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011"
        self.assertEqual(self.d.execute("SELECT count(*) FROM lote WHERE caderno_id=?",(c,)).fetchone()[0],2)
        ah=next(iter(m.FIS));spec=m.FIS[ah]
        with self.assertRaises(sqlite3.IntegrityError):
            self.d.execute(m.INSERT_COMP,fx.row("fake",ah,spec["qa"],"wrong-caderno",1))
    def test_old_lote_drift(self):
        ah=self.old.execute("SELECT autor_sha256 FROM lote LIMIT 1").fetchone()[0]
        self.d.execute("UPDATE lote SET quantidade=quantidade+1 WHERE autor_sha256=?",(ah,));self.reject()
    def test_new_cid_count_shift(self):
        h=next(iter(m.FIS));c1,c2=list(m.FIS[h]["books"])[:2]
        self.d.execute("UPDATE lote SET quantidade=quantidade+1 WHERE autor_sha256=? AND caderno_id=?",(h,c1))
        self.d.execute("UPDATE lote SET quantidade=quantidade-1 WHERE autor_sha256=? AND caderno_id=?",(h,c2));self.reject()
    def test_extra_binding_pins_before_open(self):
        pairs=[("a",h,"q",q) for h,q in m.PAIRS.items()]
        for selected,bh,ah in ((pairs,None,m.ACCESS_QA_SHA),(pairs,m.BINDING_SHA,"f"*64),(pairs[:-1],m.BINDING_SHA,m.ACCESS_QA_SHA)):
            with patch.object(m.r1,"_open",side_effect=AssertionError("must not open")) as p:
                with self.assertRaises(m.v5.Recusado):m.construir("b","a","e",selected,binding_bytes=b"",binding_sha=bh,access_qa_bytes=b"",access_qa_sha=ah)
                p.assert_not_called()
    def test_old87_parent_no_rewrite(self):
        id=next(iter(self.ids));s="modified"
        self.d.execute("UPDATE complemento_erro_comum SET erro_comum=?,proposta_sha256=? WHERE id=?",(s,fx.dig(s),id));self.reject()

class TestBindingProfile(unittest.TestCase):
    def test_go_profile_synthetic(self):
        b,a=synthetic_binding();self.assertEqual(set(m._binding_qa(b,a)),m.C161_IDS)
    def test_p4_requires_distinct_14th_check(self):
        item={"posicao":1,"cadernoId":"fixture","bindings":{"sourceTextSha256":fx.dig("t"),"existingResolutionSha256":fx.dig("r"),"originPackSha256":fx.dig("p")},
              "asset":{"sha256":fx.dig("a"),"bytes":8},"cas":{"proposedSha256":fx.dig("new")}}
        row={"posicao":1,"cadernoId":"fixture","estado":"GO_CAS_PRIVADO","applied":False,
             "preimage":{"type":"sql_null","value":None,"unificadoTemErroComum":0},"postimageSha256":item["cas"]["proposedSha256"],
             "bindings":{**item["bindings"],"assetSha256":item["asset"]["sha256"],"assetBytes":8},
             "checks":dict.fromkeys(m.FIS_QA_CHECKS.split(),True)}
        m._qa_bind_row(item,row,True,m.FIS_QA_CHECKS)
        with self.assertRaises(m.v5.Recusado):m._qa_bind_row(item,row,True,m.FIS_QA_CHECKS+" disjuncao35Fisica")
        row["checks"]["disjuncao35Fisica"]=True
        m._qa_bind_row(item,row,True,m.FIS_QA_CHECKS+" disjuncao35Fisica")
        row["cadernoId"]="sibling"
        with self.assertRaises(m.v5.Recusado):m._qa_bind_row(item,row,True,m.FIS_QA_CHECKS+" disjuncao35Fisica")
    def test_binding_predecessor_and_pending_and_pins(self):
        for mode in ("pending","previous","qa_access","wrong_rows","control","access_go","access_sha"):
            b,a=synthetic_binding()
            if mode=="pending":b["results"]["physical_binding_pending"]=1
            elif mode=="previous":b["didacticExisting"]["sha256"]=m.r4.ERRO_SHA_V3
            elif mode=="qa_access":b["accessibilityPhysicalQA"]["sha256"]="f"*64
            elif mode=="wrong_rows":b["verification"]["rows"][0]["id"]="some-other-id"
            elif mode=="control":b["verification"]["checks"]["synthetic"]=116
            elif mode=="access_go":a["parecer"]="HOLD"
            else:a["candidate"]["sha256"]=m.OLD_ACCESS
            with self.assertRaises(m.v5.Recusado):m._binding_qa(b,a)

if __name__=="__main__":unittest.main()
