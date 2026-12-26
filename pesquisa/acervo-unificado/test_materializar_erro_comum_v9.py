"""V9 metadata/schema and language identity tests in RAM, synthetic only."""
import copy
import sqlite3
import unittest
from unittest.mock import patch
import materializar_erro_comum_v9 as m
import materializar_erro_comum_v6 as v6
import test_materializar_erro_comum_v6 as fx
import test_materializar_erro_comum_v8 as fx8
import test_consulta_complementos_privados as readerfx
import test_consulta_complementos_privados_v2 as readerfx2

def spec(lab):return next((h,x) for h,x in m.SPEC.items() if x[1]==lab)
def synthetic_gen():
    old,p176,access,_,_=fx8.synthetic_gen();p176.close()
    # The earliest fixture uses synthetic caderno-fixture ids. Retarget 27
    # synthetic legacy rows to the exact new access identity sets, keeping
    # receipt and every unrelated row intact. No actual exam material.
    for book,targets,ah in ((m.r6.C012,m.r6.C012_IDS,m.r6.LEGACY_ERR_C012),(m.r6.C151,m.r6.C151_IDS,m.r6.LEGACY_ERR_C151)):
        rows=[r[0] for r in old.execute("SELECT id FROM complemento_erro_comum WHERE autor_sha256=? ORDER BY id",(ah,))]
        assert len(rows)==15
        old.execute("UPDATE complemento_erro_comum SET posicao=posicao+1000 WHERE autor_sha256=?",(ah,))
        for before,id in zip(rows,sorted(targets)):
            old.execute("UPDATE complemento_erro_comum SET id=?,posicao=? WHERE id=?",(id,int(id.rsplit("-q",1)[1]),before))
            vals=(id,"transcricao_enunciado_opcoes",1,fx.dig("p"),fx.dig("p0"),fx.dig("a"),fx.dig("q"),"provao",id,0,0,0,0,0,0,0,0)
            access.execute("INSERT INTO representacao VALUES("+",".join("?" for _ in vals)+")",vals)
    oldids=frozenset(r[0] for r in old.execute("SELECT id FROM complemento_erro_comum"))
    A={r[0] for r in access.execute("SELECT id_ocorrencia FROM representacao")}
    fps={**m.FINGERPRINTS,"old":m._finger(oldids),"total":m._finger(oldids|m.NEW_IDS),"total247":m._finger(oldids|m.NEW19),"access":m._finger(A)}
    d=m._init();m._manifesto(d)
    with patch.object(m,"FINGERPRINTS",fps):ids=m._copy_old(d,old)
    for ah,x in m.SPEC.items():
        qh,lab,profile,_,qs,_,_,_,books=x
        v6._receipt(d,ah,qh,qs,[(c,len(s[6])) for c,s in books.items()],profile)
        for c,s in books.items():
            for p in s[6]:
                id=f"{c}-q{p:02d}";d.execute(m.INSERT_COMP,fx.row(id,ah,qh,c,p))
                d.execute("INSERT INTO escopo_didatico VALUES(?,?,?,?,?,?,?)",(id,*m._expected_scope(id,s[5])))
    return d,old,access,ids,fps

def item_qa(lab):
    ah,x=spec(lab);qh,_,_,_,qs,_,_,_,books=x
    c,s=next(iter(books.items()));p=s[6][0];id=f"{c}-q{p:02d}";disc=s[5]
    h={"sourceTextSha256":fx.dig("t"),"existingResolutionSha256":fx.dig("r"),"originPackSha256":fx.dig("p")}
    en=lab=="english1"
    ctrl=m.v7.FIS_CTRL+(" absentDidacticSidecar87 absentDidacticSidecar121 absentDidacticSidecar176 priorRasterStructuralCoverage" if en else " absentDidacticSidecar121 absentDidacticSidecar176")
    qc="sourceRecorteHash priorOwnSheetCotejoEvidence semChave qaNovaRedacaoPendente "+("lexicalConceptualCoherence semResultado" if en else "lexicalAndHistoryCoherence semValorFinal")
    i={"id":id,"posicao":p,"sourcePage":3,"proofSourceId":"P","sheetSourceId":"G","cadernoId":c,"bindings":h,
      "asset":{"sha256":fx.dig("a"),"bytes":10,"visualEscopo":"integral"},"cas":{"proposedSha256":fx.dig("new")},
      "controleFisico":dict.fromkeys(ctrl.split(),True),"qc":dict.fromkeys(qc.split(),True)}
    r={"id":id,"posicao":p,"cadernoId":c,"estado":"GO_CAS_PRIVADO","applied":False,
       "preimage":{"type":"sql_null","value":None,"unificadoTemErroComum":0},"postimageSha256":i["cas"]["proposedSha256"],
       "bindings":{**h,"assetSha256":i["asset"]["sha256"],"assetBytes":10},
       "checks":dict.fromkeys((m.EN_QA_CHECKS if en else m.HIST_QA_CHECKS).split(),True)}
    if en:r.update(disciplina=disc,visualEscopo="integral_privado_somente_redacao",proofSha256=fx.dig("prova"),sheetSha256=fx.dig("folha"))
    else:r.update(sourcePage=3,proofSourceId="P",sheetSourceId="G",ausenteSidecar176=True,ausentePlano228=True,visualEscopo="integral")
    return i,r,{"disciplina":disc},{"fonte_id":"P","sha256":fx.dig("prova")},{"fonte_id":"G","sha256":fx.dig("folha")}
class TestV9Schema(unittest.TestCase):
    def setUp(self):self.d,self.old,self.a,self.ids,self.fps=synthetic_gen()
    def tearDown(self):
        for x in (self.d,self.old,self.a):x.close()
    def check(self):
        with patch.object(m,"FINGERPRINTS",self.fps):return m._readback(self.d,self.old,self.a,self.ids)
    def reject(self):self.assertRaises(m.v5.Recusado,self.check)
    def test_complete(self):self.assertEqual(self.check(),(73,336))
    def test_preserve_old_scope(self):
        self.d.execute("UPDATE escopo_didatico SET ressalva_questao=0 WHERE id=?",(m.v8.RESSALVA,));self.reject()
    def test_old_payload_reseal(self):
        id=next(iter(self.ids));s="Alteração sintética";self.d.execute("UPDATE complemento_erro_comum SET erro_comum=?,proposta_sha256=? WHERE id=?",(s,fx.dig(s),id));self.reject()
    def test_link_no_relabel(self):
        id=next(iter(m.r4.MATH_IDS));self.d.execute("UPDATE vinculo_acessibilidade SET acesso_origem_sha256=?,acesso_origem_geracao=4 WHERE id=?",(m.ACCESS_ORIGIN,id));self.reject()
    def test_manifest_origin_vs_compare(self):
        self.d.execute("UPDATE manifesto SET acesso_origem_sha256=?",(m.ACCESS_COMPARE,));self.reject()
    def test_manifest_plan_pins(self):
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("UPDATE manifesto SET plano_overlay_sha256=?",(m.PLAN_BASE_SHA,))
    def test_english_canonical_label_not_alias(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="Inglês");self.d.execute("UPDATE escopo_didatico SET disciplina='Língua Inglesa' WHERE id=?",(id,));self.reject()
    def test_history_scope_not_promoted(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="História")
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("UPDATE escopo_didatico SET elegibilidade_integral_atestada=1 WHERE id=?",(id,))
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("UPDATE escopo_didatico SET origem_inspecao='qa_lote_integral_recorte' WHERE id=?",(id,))
    def test_new_vs_old_same_caderno_receipt(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="História");c=id.rsplit("-q",1)[0]
        ah,qh=self.d.execute("SELECT autor_sha256,qa_sha256 FROM complemento_erro_comum WHERE id=?",(id,)).fetchone()
        other=self.d.execute("SELECT id,autor_sha256,qa_sha256 FROM complemento_erro_comum WHERE caderno_id=? AND autor_sha256<>? LIMIT 1",(c,ah)).fetchone()
        self.assertIsNotNone(other);oid,bh,rh=other
        self.d.execute("UPDATE complemento_erro_comum SET autor_sha256=?,qa_sha256=? WHERE id=?",(bh,rh,id))
        self.d.execute("UPDATE complemento_erro_comum SET autor_sha256=?,qa_sha256=? WHERE id=?",(ah,qh,oid));self.reject()
    def test_new_overlap_reject(self):
        self.a.execute("UPDATE representacao SET id_ocorrencia=? WHERE id_ocorrencia=(SELECT id_ocorrencia FROM representacao WHERE id_ocorrencia LIKE 'synthetic-gen5-%' LIMIT 1)",(next(iter(m.NEW_IDS)),));self.reject()
    def test_fingerprint_247(self):
        with patch.object(m,"FINGERPRINTS",{**self.fps,"total247":"e"*64}):
            with self.assertRaises(m.v5.Recusado):m._readback(self.d,self.old,self.a,self.ids)
class TestV9Profiles(unittest.TestCase):
    def test_pins_before_open(self):
        p=[("a",h,"q",q) for h,q in m.PAIRS.items()]
        for pairs,plans in ((p[:-1],[(b"",m.PLAN_BASE_SHA),(b"",m.PLAN_OVERLAY_SHA),(b"",m.PLAN_ANCHOR_SHA)]),(p,[(b"",m.PLAN_OVERLAY_SHA),(b"",m.PLAN_BASE_SHA),(b"",m.PLAN_ANCHOR_SHA)]),(p,[ (b"",m.PLAN_BASE_SHA),(b"",m.PLAN_OVERLAY_SHA),(b"","f"*64)])):
            with patch.object(m.r1,"_open",side_effect=AssertionError("must not open")) as op:
                with self.assertRaises(m.v5.Recusado):m.construir("b","a","e",pairs,planos=plans)
                op.assert_not_called()
    def test_history_qas_source_item_not_array(self):
        for lab in ("hist1","historia2"):
            i,r,ident,pf,sf=item_qa(lab);self.assertEqual(m._item(i,r,lab,ident,pf,sf)[4],"qa_item_historia_integral")
            for k,v in (("sourcePage",4),("proofSourceId","sibling"),("ausentePlano228",False)):
                bad={**r,k:v}
                with self.assertRaises(m.v5.Recusado):m._item(i,bad,lab,ident,pf,sf)
    def test_english_item_wrong_label_or_sha(self):
        i,r,ident,pf,sf=item_qa("english1");self.assertEqual(m._item(i,r,"english1",ident,pf,sf)[4],"qa_item_ingles_integral_somente_redacao")
        for k,v in (("disciplina","Língua Inglesa"),("proofSha256","e"*64),("visualEscopo","integral")):
            with self.assertRaises(m.v5.Recusado):m._item(i,{**r,k:v},"english1",ident,pf,sf)
    def test_english_language_exact_physical_cas(self):
        ah,x=spec("english1");qh=x[0];c,s=next(iter(x[8].items()));year,serie,day,ap,apf,disc,positions=s
        p=positions[0];id=f"{c}-q{p:02d}";ident={"cadernoId":c,"edicao":year,"serie":serie,"dia":day,"aplicacao":ap,"aplicacaoFonte":apf,"variante":"V1","disciplina":disc}
        b,a,e=readerfx.fixture()
        try:
            readerfx2.retarget_base(b,id,c,p,serie);b.execute("ALTER TABLE ocorrencia ADD COLUMN variante");b.execute("ALTER TABLE ocorrencia ADD COLUMN disciplina")
            key=readerfx.js(["provao",year,c,p,"en"])
            b.execute("UPDATE ocorrencia SET edicao=?,aplicacao=?,aplicacao_fonte=?,dia=?,variante='V1',disciplina=?,idioma='en',chave_documental=? WHERE id=?",(year,ap,apf,day,disc,key,id))
            b.execute("UPDATE raw_provao__fonte SET edicao=?,aplicacao=?",(year,apf))
            src,res,pack=b.execute("SELECT sha_text(texto),sha_text(resolucao),sha_text(pacote_json) FROM raw_provao__questao WHERE id=?",(id,)).fetchone()
            item={"id":id,"canonicalId":id,"cadernoId":c,"posicao":p,"sourcePage":3,"proofSourceId":"P","sheetSourceId":"G",
              "bindings":{"sourceTextSha256":src,"existingResolutionSha256":res,"originPackSha256":pack,"originalState":"montada_privada","originalRestriction":None},
              "asset":{"id":"apv","sha256":readerfx.DIG,"bytes":len(readerfx.BLOB),"visualInspecionado":True},
              "cas":{"field":"questao.erro_comum","applied":False,"originPreimage":{"type":"sql_null","value":None,"predicate":"erro_comum IS NULL"},
                   "unifiedPreimage":{"field":"raw_provao__questao.erro_comum","type":"sql_null","value":None,"temErroComum":0},"hashEncoding":"UTF-8 SHA-256",
                   "proposed":"Erro sintético","proposedSha256":fx.dig("Erro sintético")}}
            pf={"fonte_id":"P","sha256":readerfx.PROVA,"paginas":5};sf={"fonte_id":"G","sha256":readerfx.FOLHA,"paginas":5}
            self.assertEqual(m._base_item_new(b,item,ident,positions,pf,sf,ah,qh)[0],id)
            b.execute("UPDATE ocorrencia SET idioma=NULL,chave_documental=? WHERE id=?",(readerfx.js(["provao",year,c,p,None]),id))
            with self.assertRaises(m.v5.Recusado):m._base_item_new(b,item,ident,positions,pf,sf,ah,qh)
        finally:
            for d in (b,a,e):d.close()
    def test_plan_item_duplicate_and_wrong_disc(self):
        ah,x=spec("english1");qh,lab,profile,asc,qsc,ab,qb,checks,books=x
        plan={"label":lab,"profile":profile,"author":{"sha256":ah,"schema":asc,"bytes":ab},
              "qa":{"sha256":qh,"schema":qsc,"bytes":qb,"controles_declarados":checks},
              "childrenMetadata":[{"identidade":{"cadernoId":c,"edicao":s[0],"serie":s[1],"dia":s[2],"aplicacao":s[3],"aplicacaoFonte":s[4],"variante":"V1","disciplina":s[5]},
                                  "ids":[f"{c}-q{p:02d}" for p in s[6]]} for c,s in books.items()]}
        self.assertEqual(len(m._plan_item(plan,ah,False)),9)
        bad=copy.deepcopy(plan);bad["childrenMetadata"][0]["identidade"]["disciplina"]="Língua Inglesa"
        with self.assertRaises(m.v5.Recusado):m._plan_item(bad,ah,False)
        bad=copy.deepcopy(plan);bad["childrenMetadata"][0]["ids"].append(bad["childrenMetadata"][0]["ids"][0])
        with self.assertRaises(m.v5.Recusado):m._plan_item(bad,ah,False)
if __name__=="__main__":unittest.main()
