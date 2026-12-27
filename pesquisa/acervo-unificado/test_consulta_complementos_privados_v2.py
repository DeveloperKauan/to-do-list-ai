"""Synthetic V2 delta tests; uses V1 synthetic fixture, no real exam material."""
import json
import unittest
from unittest.mock import patch
import consulta_complementos_privados as v1
import consulta_complementos_privados_v2 as m
import test_consulta_complementos_privados as fx

def cid(pos):return m.C161_CADERNO+f"-q{pos:02d}"
def cor(pos):return m.C261_CADERNO+f"-q{pos:02d}"
def synthetic_payload(pos=2):
    blocks=[{"tipo":"paragrafo","texto":"Área de uma unidade sintética: m²."}]
    if pos==2:blocks.append({"tipo":"tabela_textual","cabecalhos":["Medida","Unidade"],"linhas":[[str(i),"u"] for i in range(5)]})
    g=None
    if pos in (3,16,17):
        g={"tipo":"diagrama","descricao":"Figura parcial m².","inserir_apos_bloco":1,"origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":[]}
    p={"blocos_enunciado":blocks,"alternativas":[{"rotulo":label,"texto":"unidade "+label} for label in "ABCDE"],"figura":g}
    pre={"texto_auxiliar_sha256":v1._shat("s"),"texto_auxiliar_utf8_bytes":1,"alternativas_json":"SQL_NULL","asset_alt":"SQL_NULL",
       "pacote_json_sha256":v1._shat("{}"),"sidecar":"AUSENTE","evidencia_normalizacoes_visuais":
         [{"campo":"enunciado","nativo":"m2","visual":"m²"}] if pos in (2,16) else []}
    return p,pre

def update_rep(a,id,payload,pre):
    ps=fx.js(payload);zs=fx.js(pre);h=v1._shat(ps)
    a.execute("UPDATE representacao SET payload_json=?,payload_sha256=?,payload_utf8_bytes=?,preimage_json=?,preimage_sha256=? WHERE id_ocorrencia=?",
      (ps,h,len(ps.encode()),zs,v1._shat(zs),id))
    a.execute("UPDATE parecer_transcricao SET payload_sha256=? WHERE id_ocorrencia=?",(h,id))

def retarget_base(b,id,book,pos,series):
    b.execute("UPDATE ocorrencia SET id=?,origem_id=?,chave_documental=?,caderno_id=?,posicao=?,edicao=2024,serie=?,aplicacao='extra',aplicacao_fonte='reaplicacao' WHERE id=?",
      (id,id,fx.js(["provao",2024,book,pos,None]),book,pos,series,fx.PV))
    b.execute("UPDATE raw_provao__questao SET id=?,caderno_id=?,posicao=? WHERE id=?",(id,book,pos,fx.PV))
    b.execute("UPDATE raw_provao__imagem SET questao_id=? WHERE questao_id=?",(id,fx.PV))
    b.execute("UPDATE raw_provao__fonte SET edicao=2024,serie=?,aplicacao='reaplicacao'",(series,))

def trans_c161(b,a,pos=2):
    id=cid(pos);retarget_base(b,id,m.C161_CADERNO,pos,1)
    o=v1._target(b,id);oldpre=json.loads(a.execute("SELECT preimage_json FROM representacao WHERE id_ocorrencia=?",(fx.PV,)).fetchone()[0])
    payload,pre=synthetic_payload(pos)
    pre={**oldpre,"evidencia_normalizacoes_visuais":pre["evidencia_normalizacoes_visuais"]}
    mode="notacao_visual_conferida" if pos in (1,3,11,16) else "texto_nativo_cotejado_visual"
    scope="diagrama_descrita" if pos in (3,16,17) else "tabela_textual" if pos==2 else "sem_figura"
    a.execute("UPDATE representacao SET id_ocorrencia=?,origem_id=?,chave_documental=?,qa_sha256=?,autor_sha256=?,modo=?,escopo_figura=? WHERE id_ocorrencia=?",
      (id,id,o["chave_documental"],m.C161_QA,m.C161_AUTOR,mode,scope,fx.PV))
    a.execute("INSERT INTO lote VALUES(?,?,?,?)",(m.C161_QA,10,fx.js([m.C161_AUTOR]),"go_escopo_privado_candidato"))
    a.execute("UPDATE evidencia_recorte SET id_ocorrencia=? WHERE id_ocorrencia=?",(id,fx.PV))
    a.execute("UPDATE parecer_transcricao SET id_ocorrencia=?,parecer_sha256=?,escopo=? WHERE id_ocorrencia=?",(id,m.C161_QA,mode+"|"+scope,fx.PV))
    update_rep(a,id,payload,pre)
    return id,payload,pre

def error_c261(b,e,pos=1):
    id=cor(pos);retarget_base(b,id,m.C261_CADERNO,pos,2)
    e.execute("UPDATE complemento_erro_comum SET id=?,caderno_id=?,posicao=?,autor_sha256=?,qa_sha256=? WHERE id=?",
      (id,m.C261_CADERNO,pos,m.C261_AUTOR,m.C261_QA,fx.PV))
    e.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(m.C261_AUTOR,*m.C261_LOTE))
    return id

class TestDeltaV2(unittest.TestCase):
    def setUp(self):self.b,self.a,self.e=fx.fixture()
    def tearDown(self):
        for c in (self.b,self.a,self.e):c.close()
    def rep(self,id):
        r=self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
        return m._representacao_v2(self.b,self.a,r)
    def err(self,id):
        r=self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone()
        return m._erro_v2(self.b,self.e,r)
    def test_v1_dispatch_equal(self):
        for id in (fx.PV,fx.EN,fx.FU):
            r=self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
            self.assertEqual(m._representacao_v2(self.b,self.a,r),v1._representacao(self.b,self.a,r))
        r=self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(fx.PV,)).fetchone()
        self.assertEqual(m._erro_v2(self.b,self.e,r),v1._erro(self.b,self.e,r))
        self.assertNotIn(m.C161_QA,v1.AC_LOTES);self.assertNotIn(m.C261_AUTOR,v1.ER_LOTES)
    def test_generation_pair_before_open(self):
        for mode,a,e in [(m.MODO_V2,m.ACESS_SHA_V1,m.ERRO_SHA_V2),(m.MODO_V2,m.ACESS_SHA_V2,m.ERRO_SHA_V1),
                         (m.MODO_V1,m.ACESS_SHA_V2,m.ERRO_SHA_V2),("unknown",m.ACESS_SHA_V2,m.ERRO_SHA_V2)]:
            with patch.object(v1,"_open",side_effect=AssertionError("must not open")) as rd:
                with self.assertRaises(ValueError):m.abrir_complementos_privados("b","a","e",modo=mode,base_sha256=m.BASE_SHA,acessibilidade_sha256=a,erros_comuns_sha256=e)
                rd.assert_not_called()
        with patch.object(v1,"abrir_complementos_privados",return_value="v1-original") as delegate:
            out=m.abrir_complementos_privados("b","a","e",modo=m.MODO_V1,base_sha256=m.BASE_SHA,acessibilidade_sha256=m.ACESS_SHA_V1,erros_comuns_sha256=m.ERRO_SHA_V1)
            self.assertEqual(out,"v1-original");delegate.assert_called_once()
    def test_c161_table_go(self):
        id,p,pre=trans_c161(self.b,self.a)
        out=self.rep(id)
        self.assertEqual(out["payload"],p);self.assertEqual(out["escopo_visual"],"tabela_textual")
        self.assertEqual(out["normalizacoes_visuais_conferidas"],1)
        for k in ("texto_base_estruturado","opcoes_base_estruturadas","acessibilidade_integral_atestada","substitui_base","publicado"):self.assertIs(out[k],False)
        self.assertNotIn("preimage",out);self.assertNotIn("evidencia_normalizacoes_visuais",out)
    def test_c161_table_rows_shape(self):
        id,p,pre=trans_c161(self.b,self.a)
        for tamper in ("short","dup","header"):
            z=json.loads(json.dumps(p));table=z["blocos_enunciado"][1]
            if tamper=="short":table["linhas"][0].pop()
            elif tamper=="dup":table["linhas"][1]=table["linhas"][0]
            else:table["cabecalhos"][1]=table["cabecalhos"][0]
            update_rep(self.a,id,z,pre)
            with self.assertRaises(v1._Negada):self.rep(id)
    def test_c161_table_other_position(self):
        p,pre=synthetic_payload(2);pre["evidencia_normalizacoes_visuais"]=[]
        with self.assertRaises(v1._Negada):m._payload_c161(p,pre,6,"texto_nativo_cotejado_visual","sem_figura",v1._shat(fx.js(p)))
    def test_c161_normalization_bad_span_count_field(self):
        id,p,pre=trans_c161(self.b,self.a)
        for change in ([{"campo":"enunciado","nativo":"m2","visual":"absent"}],[],[{"campo":"alternativa_A","nativo":"m2","visual":"m²"}],
                       [{"campo":"enunciado","nativo":"m²","visual":"m²"}]):
            z={**pre,"evidencia_normalizacoes_visuais":change};update_rep(self.a,id,p,z)
            with self.assertRaises(v1._Negada):self.rep(id)
    def test_c161_new_wrong_application(self):
        id,p,pre=trans_c161(self.b,self.a)
        self.b.execute("UPDATE ocorrencia SET aplicacao='reaplicacao' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_c161_qa_wrong_author(self):
        id,p,pre=trans_c161(self.b,self.a)
        self.a.execute("UPDATE representacao SET autor_sha256=? WHERE id_ocorrencia=?",(next(iter(v1.AC_LOTES[fx.QA][1])),id))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_q16_corrected_digest_only(self):
        p,pre=synthetic_payload(16);h=v1._shat(fx.js(p))
        good={**m.Q16_CAS,"post_estrutura_sha256":h,"post_campo_sha256":v1._shat(p["figura"]["descricao"])}
        pre["correcao_qa_cas"]=good
        with patch.object(m,"Q16_CAS",good):
            core,n,corrected=m._payload_c161(p,pre,16,"notacao_visual_conferida","diagrama_descrita",h)
            self.assertTrue(corrected);self.assertEqual(n,1);self.assertNotIn("correcao_qa_cas",core)
            without={k:v for k,v in pre.items() if k!="correcao_qa_cas"}
            with self.assertRaises(v1._Negada):m._payload_c161(p,without,16,"notacao_visual_conferida","diagrama_descrita",h)
            with self.assertRaises(v1._Negada):m._payload_c161(p,pre,16,"notacao_visual_conferida","diagrama_descrita",good["pre_estrutura_sha256"])
            altered={**pre,"correcao_qa_cas":{**good,"campo":"estrutura.alternativas"}}
            with self.assertRaises(v1._Negada):m._payload_c161(p,altered,16,"notacao_visual_conferida","diagrama_descrita",h)
    def test_q16_metadata_not_for_other_id(self):
        p,pre=synthetic_payload(2);pre["correcao_qa_cas"]=dict(m.Q16_CAS)
        with self.assertRaises(v1._Negada):m._payload_c161(p,pre,2,"texto_nativo_cotejado_visual","tabela_textual",v1._shat(fx.js(p)))
    def test_c261_go(self):
        id=error_c261(self.b,self.e);out=self.err(id)
        self.assertEqual(out["situacao"],"erro_comum_complementar_privado");self.assertEqual(out["preimagem_base"],"SQL_NULL")
        for k in ("aplicado_base","pontuavel","publicado","treino_ativo","direitos_confirmados","folha_definitiva"):self.assertIs(out[k],False)
    def test_c261_wrong_application_and_null(self):
        id=error_c261(self.b,self.e)
        self.b.execute("UPDATE ocorrencia SET aplicacao_fonte='principal' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
        self.b.execute("UPDATE ocorrencia SET aplicacao_fonte='reaplicacao' WHERE id=?",(id,))
        self.b.execute("UPDATE raw_provao__questao SET erro_comum='null' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_c261_wrong_pair_and_excluded_position(self):
        id=error_c261(self.b,self.e,pos=3)
        with self.assertRaises(v1._Negada):self.err(id)
    def test_v2_postcheck(self):
        calls=[]
        def stale():
            calls.append(1)
            if len(calls)==2:raise v1._Negada("stale")
        r=m._LeitorV2([self.b,self.a,self.e],[stale],{})
        self.assertEqual(r.ler_representacao(fx.PV,versao=1),{"situacao":"indisponivel"})
        calls.clear()
        self.assertEqual(r.ler_erro_comum(fx.PV),{"situacao":"indisponivel"})

if __name__=="__main__":unittest.main()
