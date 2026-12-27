"""V7 delta: synthetic metadata/receipt/language/scope, no source material."""
import unittest
from unittest.mock import patch
import consulta_complementos_privados as v1
import consulta_complementos_privados_v5 as v5
import consulta_complementos_privados_v6 as v6
import consulta_complementos_privados_v7 as m
import test_consulta_complementos_privados as fx
import test_consulta_complementos_privados_v2 as fx2
import test_consulta_complementos_privados_v5 as fx5
import test_consulta_complementos_privados_v6 as fx6

def fixture_new(b,e,id):
    c=id.rsplit("-q",1)[0];p=int(id.rsplit("-q",1)[1])
    ah,s=next((h,x) for h,x in m.NEW_ER.items() if c in x[3] and p in x[3][c][6])
    qh,profile,qs,books=s;year,serie,day,ap,apf,disc,positions=books[c]
    fx2.retarget_base(b,id,c,p,serie);fx5.identity(b,id,year,serie,ap,apf,day,disc)
    idioma=m._idioma(disc)
    b.execute("UPDATE ocorrencia SET idioma=?,chave_documental=? WHERE id=?",(idioma,fx.js(["provao",year,c,p,idioma]),id))
    fx6.err_tables(e);e.execute("DELETE FROM lote")
    e.execute("INSERT INTO recebimento VALUES(?,?,?,?,?,?)",(ah,*m.PARENTS[ah]))
    e.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(ah,qh,c,len(positions),qs))
    e.execute("UPDATE complemento_erro_comum SET id=?,caderno_id=?,posicao=?,autor_sha256=?,qa_sha256=? WHERE id=?",(id,c,p,ah,qh,fx.PV))
    origin="qa_item_historia_integral" if disc=="História" else "qa_item_ingles_integral_somente_redacao"
    e.execute("INSERT INTO escopo_didatico VALUES(?,?,?,?,?,?,0)",(id,disc,"somente_redacao_erro_comum","integral_recorte",origin,0))
    return id,disc,idioma

class TestV7Delta(unittest.TestCase):
    def setUp(self):self.b,self.a,self.e=fx.fixture()
    def tearDown(self):
        for c in (self.b,self.a,self.e):c.close()
    def err(self,id):return m._erro_v7(self.b,self.a,self.e,self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone())
    def reader(self):return m._LeitorV7([self.b,self.a,self.e],[lambda:None]*3,{})
    def test_exact_same_access_new_error_not_old(self):
        self.assertEqual(m.ACESS_SHA_V7,v6.ACESS_SHA_V6);self.assertNotEqual(m.ERRO_SHA_V7,v6.ERRO_SHA_V6)
        for g in range(1,7):
            with patch.object(v6,"abrir_complementos_privados",return_value="old") as p:
                self.assertEqual(m.abrir_complementos_privados("b","a","e",modo=getattr(m,f"MODO_V{g}"),base_sha256=m.BASE_SHA,acessibilidade_sha256="a"*64,erros_comuns_sha256="b"*64),"old");p.assert_called_once()
        for mode,ah,eh in ((m.MODO_V7,m.ACESS_SHA_V7,v6.ERRO_SHA_V6),(m.MODO_V7,v5.ACESS_SHA_V5,m.ERRO_SHA_V7),(m.MODO_V6,m.ACESS_SHA_V7,m.ERRO_SHA_V7)):
            with patch.object(v1,"_open",side_effect=AssertionError("must not open")) as p:
                with self.assertRaises(ValueError):m.abrir_complementos_privados("b","a","e",modo=mode,base_sha256=m.BASE_SHA,acessibilidade_sha256=ah,erros_comuns_sha256=eh)
                p.assert_not_called()
    def test_all_23_rows_exact(self):
        for id in m.NEW_ER_IDS:
            b,a,e=fx.fixture()
            try:
                _,disc,idioma=fixture_new(b,e,id);r=e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone()
                out=m._erro_v7(b,a,e,r);self.assertEqual(out["escopo_didatico"]["disciplina"],disc);self.assertEqual(out["escopo_didatico"]["idioma_ocorrencia"],idioma)
                self.assertFalse(out["escopo_didatico"]["elegibilidade_integral_atestada"]);self.assertFalse(out["pontuavel"])
                l=m._LeitorV7([b,a,e],[lambda:None]*3,{});s=l.estado(id)
                self.assertEqual(s["escopo_redacao_erro_comum"]["idioma_ocorrencia"],idioma);self.assertIsNone(s["representacao"]);self.assertFalse(s["vinculo_formal_acessibilidade_verificado"])
                self.assertNotIn("texto",s);self.assertNotIn("payload",s)
            finally:
                for c in (b,a,e):c.close()
    def test_english_not_null(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="Inglês");fixture_new(self.b,self.e,id);c=id.rsplit("-q",1)[0];p=int(id.rsplit("-q",1)[1])
        year=self.b.execute("SELECT edicao FROM ocorrencia WHERE id=?",(id,)).fetchone()[0]
        self.b.execute("UPDATE ocorrencia SET idioma=NULL,chave_documental=? WHERE id=?",(fx.js(["provao",year,c,p,None]),id))
        with self.assertRaises(v1._Negada):self.err(id)
        self.assertEqual(self.reader().estado(id),{"situacao":"indisponivel"})
    def test_english_labels_distinct(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="Inglês");fixture_new(self.b,self.e,id)
        self.e.execute("UPDATE escopo_didatico SET disciplina='Língua Inglesa' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
        self.assertEqual(self.reader().estado(id),{"situacao":"indisponivel"})
    def test_history_must_not_have_language(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="História");fixture_new(self.b,self.e,id)
        self.b.execute("UPDATE ocorrencia SET idioma='en' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_new_scope_and_gate(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="História");fixture_new(self.b,self.e,id)
        self.e.execute("UPDATE escopo_didatico SET origem_inspecao='qa_lote_integral_recorte'")
        with self.assertRaises(v1._Negada):self.err(id)
        self.e.execute("UPDATE escopo_didatico SET origem_inspecao='qa_item_historia_integral',elegibilidade_integral_atestada=1")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_cross_receipt_same_book(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="História");fixture_new(self.b,self.e,id)
        c=id.rsplit("-q",1)[0]
        self.e.execute("UPDATE lote SET caderno_id='outro'")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_qa_base_zero_and_source(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="História");fixture_new(self.b,self.e,id)
        self.b.execute("UPDATE ocorrencia SET qa_independente=1 WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
        self.b.execute("UPDATE ocorrencia SET qa_independente=0 WHERE id=?",(id,));self.b.execute("UPDATE raw_provao__fonte SET dia='ling-nat' WHERE papel='prova'")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_no_new_repr_or_link(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="Inglês");fixture_new(self.b,self.e,id)
        self.a.execute("UPDATE representacao SET id_ocorrencia=? WHERE id_ocorrencia=?",(id,fx.PV))
        with self.assertRaises(v1._Negada):self.err(id)
        self.assertEqual(self.reader().estado(id),{"situacao":"indisponivel"})
    def test_older_nonfis_partial_and_coexist_preserved(self):
        id=v6.PARTIAL;fx6.new_err_fixture(self.b,self.e,id);out=self.err(id)
        self.assertEqual(out["escopo_didatico"]["origem_inspecao"],"qa_item_parcial_comando_opcoes_diagrama_abstido")
        self.assertNotIn("idioma_ocorrencia",out["escopo_didatico"])
        self.assertEqual(self.reader().estado(id)["escopo_redacao_erro_comum"]["inspecao_recorte"],"parcial_suficiente_erro_comum")
        b,a,e=fx.fixture()
        try:
            id,_,_=fx6.pv_fixture(b,a,v6.C012,1);fx6.attach_old_error(b,e,id,v6.LEGACY_ERR_C012)
            self.assertTrue(m._LeitorV7([b,a,e],[lambda:None]*3,{}).estado(id)["coexistencia_sem_vinculo_formal"])
        finally:
            for c in (b,a,e):c.close()
    def test_postcheck(self):
        id=next(iter(m.NEW_ER_IDS));fixture_new(self.b,self.e,id);calls=[]
        def stale():
            calls.append(1)
            if len(calls)==2:raise v1._Negada("stale")
        l=m._LeitorV7([self.b,self.a,self.e],[stale],{})
        for fn in (lambda:l.estado(id),lambda:l.ler_erro_comum(id)):
            calls.clear();self.assertEqual(fn(),{"situacao":"indisponivel"})
    def test_partition(self):
        self.assertEqual((len(m.NEW_ER_IDS),len(m.PARENTS),len(m.CHILD),len(m.FIS_IDS),len(m.NONFIS_IDS),len(m.OLD_LINK_IDS),len(m.COEXIST_IDS)),(23,24,82,45,72,34,39))
        self.assertEqual(sum(d=="História" for d in m.NEW_DISC.values()),14);self.assertEqual(sum(d=="Inglês" for d in m.NEW_DISC.values()),5);self.assertEqual(sum(d=="Língua Inglesa" for d in m.NEW_DISC.values()),4)
if __name__=="__main__":unittest.main()
