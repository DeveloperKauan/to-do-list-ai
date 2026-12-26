"""V3 delta fixtures, substantially reusing V1/V2 synthetic setup; no real data."""
import json
import unittest
from unittest.mock import patch
import consulta_complementos_privados as v1
import consulta_complementos_privados_v2 as v2
import consulta_complementos_privados_v3 as m
import test_consulta_complementos_privados as fx
import test_consulta_complementos_privados_v2 as fx2

def novel_en(b,a,id=None):
    if id is None:id=next(iter(m.EN_IDS))
    year,pos,cid=m.EN_IDS[id]
    b.execute("ALTER TABLE ocorrencia ADD COLUMN ano_aplicacao")
    b.execute("ALTER TABLE ocorrencia ADD COLUMN variante")
    key=fx.js(["enem",year,cid,pos,"comum"])
    b.execute("""UPDATE ocorrencia SET id=?,origem_id=?,chave_documental=?,edicao=?,ano_aplicacao=?,caderno_id=?,posicao=?,
          aplicacao='regular',aplicacao_fonte='regular',dia=2,idioma='comum',serie=NULL,variante='C7-Azul' WHERE id=?""",
       (id,id,key,year,year,cid,pos,fx.EN))
    b.execute("UPDATE raw_enem__questao SET nominal_id=? WHERE nominal_id=?",(id,fx.EN))
    b.execute("UPDATE raw_enem__imagem SET nominal_id=? WHERE nominal_id=?",(id,fx.EN))
    b.execute("UPDATE raw_enem__fonte SET caderno_id=?",(cid,))
    b.execute("UPDATE raw_enem__nominal SET id=?,caderno_id=?,posicao=? WHERE id=?",(id,cid,pos,fx.EN))
    a.execute("UPDATE representacao SET id_ocorrencia=?,origem_id=?,chave_documental=?,qa_sha256=?,autor_sha256=? WHERE id_ocorrencia=?",
       (id,id,key,m.EN_QA,m.EN_AUTOR,fx.EN))
    a.execute("INSERT INTO lote VALUES(?,?,?,?)",(m.EN_QA,15,fx.js([m.EN_AUTOR]),"go_escopo_privado_candidato"))
    a.execute("UPDATE evidencia_recorte SET id_ocorrencia=? WHERE id_ocorrencia=?",(id,fx.EN))
    a.execute("UPDATE parecer_transcricao SET id_ocorrencia=?,parecer_sha256=? WHERE id_ocorrencia=?",(id,m.EN_QA,fx.EN))
    return id

def novel_erro(b,e,author,pos=1):
    q,cid,year,serie,positions=m.E_NEW[author]
    id=f"{cid}-q{pos:02d}"
    fx2.retarget_base(b,id,cid,pos,serie)
    b.execute("UPDATE ocorrencia SET edicao=?,chave_documental=? WHERE id=?",(year,fx.js(["provao",year,cid,pos,None]),id))
    b.execute("UPDATE raw_provao__fonte SET edicao=?",(year,))
    e.execute("UPDATE complemento_erro_comum SET id=?,caderno_id=?,posicao=?,autor_sha256=?,qa_sha256=? WHERE id=?",(id,cid,pos,author,q,fx.PV))
    e.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(author,q,cid,15,m.QA3))
    return id

class TestDeltaV3(unittest.TestCase):
    def setUp(self):self.b,self.a,self.e=fx.fixture()
    def tearDown(self):
        for c in (self.b,self.a,self.e):c.close()
    def rep(self,id):
        r=self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
        return m._representacao_v3(self.b,self.a,r)
    def err(self,id):
        r=self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone()
        return m._erro_v3(self.b,self.e,r)
    def test_v1v2_unchanged_dispatch(self):
        for id in (fx.PV,fx.EN,fx.FU):
            r=self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
            self.assertEqual(m._representacao_v3(self.b,self.a,r),v2._representacao_v2(self.b,self.a,r))
        r=self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(fx.PV,)).fetchone()
        self.assertEqual(m._erro_v3(self.b,self.e,r),v2._erro_v2(self.b,self.e,r))
        self.assertNotIn(m.EN_QA,v2.AC_LOTES_V2);self.assertNotIn(m.E26_AUTOR,v2.ER_LOTES_V2)
    def test_c161_and_c261_old_deltas_dispatch(self):
        id,p,pre=fx2.trans_c161(self.b,self.a)
        r=self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
        self.assertEqual(m._representacao_v3(self.b,self.a,r),v2._representacao_v2(self.b,self.a,r))
        b,a,e=fx.fixture()
        try:
            id=fx2.error_c261(b,e);r=e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone()
            self.assertEqual(m._erro_v3(b,e,r),v2._erro_v2(b,e,r))
        finally:
            for c in (b,a,e):c.close()
    def test_generations_pin_before_open(self):
        combos=((m.MODO_V3,m.ACESS_SHA_V2,m.ERRO_SHA_V3),(m.MODO_V3,m.ACESS_SHA_V3,m.ERRO_SHA_V2),
                (m.MODO_V2,m.ACESS_SHA_V3,m.ERRO_SHA_V3),(m.MODO_V1,m.ACESS_SHA_V3,m.ERRO_SHA_V3),
                (m.MODO_V3,m.ACESS_SHA_V1,m.ERRO_SHA_V1),("unknown",m.ACESS_SHA_V3,m.ERRO_SHA_V3))
        for mode,a,e in combos:
            with patch.object(v1,"_open",side_effect=AssertionError("must not open")) as rd:
                with self.assertRaises(ValueError):m.abrir_complementos_privados("b","a","e",modo=mode,base_sha256=m.BASE_SHA,acessibilidade_sha256=a,erros_comuns_sha256=e)
                rd.assert_not_called()
        for mode,a,e in ((m.MODO_V1,m.ACESS_SHA_V1,m.ERRO_SHA_V1),(m.MODO_V2,m.ACESS_SHA_V2,m.ERRO_SHA_V2)):
            with patch.object(v2,"abrir_complementos_privados",return_value="prior") as delegate:
                out=m.abrir_complementos_privados("b","a","e",modo=mode,base_sha256=m.BASE_SHA,acessibilidade_sha256=a,erros_comuns_sha256=e)
                self.assertEqual(out,"prior");delegate.assert_called_once()
    def test_new_enem_go_same_shape(self):
        id=novel_en(self.b,self.a);out=self.rep(id)
        self.assertEqual(out["tipo"],"transcricao_enunciado_opcoes")
        self.assertEqual(set(out["payload"]),{"enunciado","alternativas","estrutura_editorial"})
        for k in ("texto_base_estruturado","opcoes_base_estruturadas","substitui_base","acessibilidade_integral_atestada","treino_ativo","pontuavel","publicado"):self.assertIs(out[k],False)
    def test_enem_year_application_variant(self):
        id=novel_en(self.b,self.a)
        for field,good,bad in (("ano_aplicacao",m.EN_IDS[id][0],2099),("variante","C7-Azul","C1-Azul"),("aplicacao_fonte","regular","extra"),("idioma","comum","en")):
            self.b.execute("UPDATE ocorrencia SET "+field+"=? WHERE id=?",(bad,id))
            with self.assertRaises(v1._Negada):self.rep(id)
            self.b.execute("UPDATE ocorrencia SET "+field+"=? WHERE id=?",(good,id))
        self.assertEqual(self.rep(id)["id"],id)
    def test_enem_wrong_qa_author_and_version(self):
        id=novel_en(self.b,self.a)
        self.a.execute("UPDATE representacao SET autor_sha256=? WHERE id_ocorrencia=?",(fx.AUT,id))
        with self.assertRaises(v1._Negada):self.rep(id)
        self.a.execute("UPDATE representacao SET autor_sha256=?,versao=2 WHERE id_ocorrencia=?",(m.EN_AUTOR,id))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_enem_no_old_qa_fallback(self):
        id=novel_en(self.b,self.a)
        self.a.execute("UPDATE representacao SET qa_sha256=?,autor_sha256=? WHERE id_ocorrencia=?",(fx.QA,fx.AUT,id))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_enem_source_cas(self):
        id=novel_en(self.b,self.a)
        self.b.execute("UPDATE raw_enem__fonte SET byte_exato=0 WHERE papel='gabarito'")
        with self.assertRaises(v1._Negada):self.rep(id)
        self.b.execute("UPDATE raw_enem__fonte SET byte_exato=1 WHERE papel='gabarito'")
        self.b.execute("INSERT INTO raw_enem__contexto_questao VALUES(?)",(id,))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_enem_resealed_unknown_field(self):
        id=novel_en(self.b,self.a)
        row=self.a.execute("SELECT payload_json,preimage_json FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
        p=json.loads(row[0]);pre=json.loads(row[1]);p["resposta"]="A"
        fx2.update_rep(self.a,id,p,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_two_qa3_identities_go(self):
        for author in (m.E26_AUTOR,m.E24_AUTOR):
            b,a,e=fx.fixture()
            try:
                id=novel_erro(b,e,author)
                out=m._erro_v3(b,e,e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone())
                self.assertEqual(out["situacao"],"erro_comum_complementar_privado")
                self.assertEqual(out["preimagem_base"],"SQL_NULL")
                for k in ("aplicado_base","pontuavel","publicado","treino_ativo","folha_definitiva","direitos_confirmados"):self.assertIs(out[k],False)
            finally:
                for c in (b,a,e):c.close()
    def test_qa3_schema_and_cross_pino(self):
        id=novel_erro(self.b,self.e,m.E26_AUTOR)
        self.e.execute("UPDATE lote SET qa_schema='prepara.qa.independente.erro_comum_privado/1' WHERE autor_sha256=?",(m.E26_AUTOR,))
        with self.assertRaises(v1._Negada):self.err(id)
        self.e.execute("UPDATE lote SET qa_schema=? WHERE autor_sha256=?",(m.QA3,m.E26_AUTOR))
        self.e.execute("UPDATE complemento_erro_comum SET qa_sha256=? WHERE id=?",(m.E24_QA,id))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_qa3_excluded_position_and_wrong_year(self):
        id=novel_erro(self.b,self.e,m.E26_AUTOR,pos=13)
        with self.assertRaises(v1._Negada):self.err(id)
        b,a,e=fx.fixture()
        try:
            id=novel_erro(b,e,m.E24_AUTOR)
            b.execute("UPDATE ocorrencia SET edicao=2025 WHERE id=?",(id,))
            with self.assertRaises(v1._Negada):m._erro_v3(b,e,e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone())
        finally:
            for c in (b,a,e):c.close()
    def test_qa3_sql_null_asset_and_source(self):
        id=novel_erro(self.b,self.e,m.E26_AUTOR)
        self.b.execute("UPDATE raw_provao__questao SET erro_comum='null' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
        self.b.execute("UPDATE raw_provao__questao SET erro_comum=NULL WHERE id=?",(id,))
        self.b.execute("UPDATE raw_provao__fonte SET aplicacao='principal' WHERE papel='prova'")
        with self.assertRaises(v1._Negada):self.err(id)
        self.b.execute("UPDATE raw_provao__fonte SET aplicacao='reaplicacao' WHERE papel='prova'")
        self.b.execute("UPDATE raw_provao__imagem SET bytes=? WHERE questao_id=?",(b"another",id))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_v3_postcheck_stale(self):
        calls=[]
        def stale():
            calls.append(1)
            if len(calls)==2:raise v1._Negada("stale")
        l=m._LeitorV3([self.b,self.a,self.e],[stale],{})
        unavailable={"situacao":"indisponivel"}
        self.assertEqual(l.ler_representacao(fx.PV,versao=1),unavailable)
        calls.clear();self.assertEqual(l.ler_erro_comum(fx.PV),unavailable)
        calls.clear();self.assertEqual(l.estado(fx.PV),unavailable)

if __name__=="__main__":unittest.main()
