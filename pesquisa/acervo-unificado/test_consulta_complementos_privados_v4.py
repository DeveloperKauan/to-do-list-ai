"""V4 delta synthetic fixtures; prior test helpers reused, no real exam text."""
import json
import unittest
from unittest.mock import patch
import consulta_complementos_privados as v1
import consulta_complementos_privados_v2 as v2
import consulta_complementos_privados_v3 as v3
import consulta_complementos_privados_v4 as m
import test_consulta_complementos_privados as fx
import test_consulta_complementos_privados_v2 as fx2

def new_err_tables(e):
    e.executescript("""
    CREATE TABLE recebimento(autor_sha256,qa_sha256,qa_schema,qtde_lotes,qtde_itens,perfil);
    CREATE TABLE vinculo_acessibilidade(id,acesso_origem_sha256,acesso_origem_geracao,tipo,versao,payload_sha256,preimage_sha256,autor_acesso_sha256,qa_acesso_sha256,resultado,escopo,asset_sha256,asset_bytes,pagina_pdf,qa_didatica_distinta);
    CREATE TABLE escopo_fisica(id,qa_escopo,inspecao_recorte,ressalva_questao,elegibilidade_integral_atestada);
    """)
def parent(e,ah):
    e.execute("INSERT INTO recebimento VALUES(?,?,?,?,?,?)",(ah,*m.PARENTS[ah]))
def pp26(pos):
    stem=[{"tipo":"paragrafo","texto":"Área de unidade m²."}]
    if pos in (7,13):
        nc,nr=(2,4) if pos==7 else (5,1)
        heads=[f"Coluna{i}" for i in range(nc)]
        if pos==13:heads[0]=""
        stem.append({"tipo":"tabela_textual","cabecalhos":heads,"linhas":[[f"c{i}-{j}" for j in range(nc)] for i in range(nr)]})
        stem.append({"tipo":"paragrafo","texto":"Considere a tabela sintética."})
    g=None
    if pos in (8,10):g={"tipo":"diagrama","descricao":"Figura parcial m² abc."+(" Figura fora de escala." if pos==8 else ""),"inserir_apos_bloco":1,"origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":["(Figura fora de escala)"] if pos==8 else []}
    p={"blocos_enunciado":stem,"alternativas":[{"rotulo":r,"texto":f"unidade {r}"} for r in "ABCDE"],"figura":g}
    pre={"texto_auxiliar_sha256":v1._shat("s"),"texto_auxiliar_utf8_bytes":1,"alternativas_json":"SQL_NULL","asset_alt":"SQL_NULL","pacote_json_sha256":v1._shat("{}"),"sidecar":"AUSENTE","evidencia_normalizacoes_visuais":[]}
    if pos==7:pre["evidencia_normalizacoes_visuais"]=[{"campo":"enunciado","nativo":"m2","visual":"m²"}]
    if pos==13:pre["evidencia_normalizacoes_visuais"]=[{"campo":"enunciado","nativo":f"native{i}","visual":"m²"} for i in range(9)]
    if pos==8:pre["evidencia_normalizacoes_visuais"]=[{"campo":"enunciado","nativo":"m2","visual":"m²"},{"campo":"enunciado","nativo":"ab","visual":"abc"}]
    if pos==10:pre["evidencia_normalizacoes_visuais"]=[{"campo":"enunciado","nativo":"m2","visual":"m²"}]
    return p,pre

def pv26_fixture(b,a,pos=7):
    id=f"{m.PV26_CID}-q{pos:02d}";fx2.retarget_base(b,id,m.PV26_CID,pos,1)
    key=fx.js(["provao",2026,m.PV26_CID,pos,None])
    b.execute("UPDATE ocorrencia SET edicao=2026,chave_documental=? WHERE id=?",(key,id))
    b.execute("UPDATE raw_provao__fonte SET edicao=2026")
    oldpre=json.loads(a.execute("SELECT preimage_json FROM representacao WHERE id_ocorrencia=?",(fx.PV,)).fetchone()[0])
    p,pre=pp26(pos);native="Texto auxiliar sintético "+ " ".join(x["nativo"] for x in pre["evidencia_normalizacoes_visuais"])
    b.execute("UPDATE raw_provao__questao SET texto=? WHERE id=?",(native,id))
    pre={**oldpre,"texto_auxiliar_sha256":v1._shat(native),"texto_auxiliar_utf8_bytes":len(native.encode()),"evidencia_normalizacoes_visuais":pre["evidencia_normalizacoes_visuais"]}
    mode="notacao_visual_conferida" if pos in (4,7,8,9,10,13,17) else "texto_nativo_cotejado_visual"
    scope="tabela_textual" if pos in (7,13) else "diagrama_descrita" if pos in (6,8,9,10,12,16) else "sem_figura"
    a.execute("UPDATE representacao SET id_ocorrencia=?,origem_id=?,chave_documental=?,qa_sha256=?,autor_sha256=?,modo=?,escopo_figura=? WHERE id_ocorrencia=?",
         (id,id,key,m.PV26_QA,m.PV26_AUTOR,mode,scope,fx.PV))
    a.execute("INSERT INTO lote VALUES(?,?,?,?)",(m.PV26_QA,15,fx.js([m.PV26_AUTOR]),"go_escopo_privado_candidato"))
    a.execute("UPDATE evidencia_recorte SET id_ocorrencia=?,texto_nativo_sha256=? WHERE id_ocorrencia=?",(id,pre["texto_auxiliar_sha256"],fx.PV))
    a.execute("UPDATE parecer_transcricao SET id_ocorrencia=?,parecer_sha256=?,escopo=? WHERE id_ocorrencia=?",(id,m.PV26_QA,mode+"|"+scope,fx.PV))
    fx2.update_rep(a,id,p,pre)
    return id,p,pre
def en5_fixture(b,a):
    id="enem-2020-regular-nacional-d2-c7-azul-q138-comum";year,app,pos,cid=m.EN5_IDS[id]
    b.execute("ALTER TABLE ocorrencia ADD COLUMN ano_aplicacao");b.execute("ALTER TABLE ocorrencia ADD COLUMN variante")
    key=fx.js(["enem",year,cid,pos,"comum"])
    b.execute("""UPDATE ocorrencia SET id=?,origem_id=?,chave_documental=?,edicao=?,ano_aplicacao=?,caderno_id=?,posicao=?,aplicacao='regular',
          aplicacao_fonte='regular',dia=2,idioma='comum',serie=NULL,variante='C7-Azul' WHERE id=?""",(id,id,key,year,app,cid,pos,fx.EN))
    b.execute("UPDATE raw_enem__questao SET nominal_id=? WHERE nominal_id=?",(id,fx.EN))
    b.execute("UPDATE raw_enem__imagem SET nominal_id=? WHERE nominal_id=?",(id,fx.EN))
    b.execute("UPDATE raw_enem__fonte SET caderno_id=?",(cid,))
    b.execute("UPDATE raw_enem__nominal SET id=?,caderno_id=?,posicao=? WHERE id=?",(id,cid,pos,fx.EN))
    a.execute("UPDATE representacao SET id_ocorrencia=?,origem_id=?,chave_documental=?,qa_sha256=?,autor_sha256=? WHERE id_ocorrencia=?",
              (id,id,key,m.EN5_QA,m.EN5_AUTOR,fx.EN))
    a.execute("INSERT INTO lote VALUES(?,?,?,?)",(m.EN5_QA,15,fx.js([m.EN5_AUTOR]),"go_escopo_privado_candidato"))
    a.execute("UPDATE evidencia_recorte SET id_ocorrencia=? WHERE id_ocorrencia=?",(id,fx.EN))
    a.execute("UPDATE parecer_transcricao SET id_ocorrencia=?,parecer_sha256=? WHERE id_ocorrencia=?",(id,m.EN5_QA,fx.EN))
    return id
def math_fixture(b,a,e):
    id,_,_=fx2.trans_c161(b,a,2);ah=next(iter(m.MATH));q,c,ser,ap,apf,ps=m.MATH[ah]
    b.execute("ALTER TABLE ocorrencia ADD COLUMN variante")
    b.execute("ALTER TABLE ocorrencia ADD COLUMN disciplina")
    b.execute("UPDATE ocorrencia SET variante='V1',disciplina='Matemática' WHERE id=?",(id,))
    b.execute("ALTER TABLE raw_provao__fonte ADD COLUMN dia")
    b.execute("UPDATE raw_provao__fonte SET dia='mat-hum'")
    new_err_tables(e);parent(e,ah)
    e.execute("UPDATE complemento_erro_comum SET id=?,caderno_id=?,posicao=2,autor_sha256=?,qa_sha256=? WHERE id=?",(id,c,ah,q,fx.PV))
    e.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(ah,q,c,len(ps),m.MATH_SCHEMA))
    vals=a.execute("""SELECT r.tipo,r.versao,r.payload_sha256,r.preimage_sha256,r.autor_sha256,r.qa_sha256,p.resultado,p.escopo,e.asset_sha256,e.asset_bytes,e.pagina_pdf
        FROM representacao r JOIN parecer_transcricao p USING(id_ocorrencia,tipo,versao) JOIN evidencia_recorte e USING(id_ocorrencia,tipo,versao) WHERE id_ocorrencia=?""",(id,)).fetchone()
    z=(id,m.ACESS_SHA_V3,3,*tuple(vals),1)
    e.execute("INSERT INTO vinculo_acessibilidade VALUES("+",".join("?" for _ in z)+")",z)
    return id
def fis_fixture(b,e,cid="provao-sp-2024-seed2405-serie3-principal-v1-d1-c301",pos=28):
    year,serie,ap,apf,ps=m.FIS[cid];id=f"{cid}-q{pos:02d}"
    fx2.retarget_base(b,id,cid,pos,serie)
    b.execute("ALTER TABLE ocorrencia ADD COLUMN variante")
    b.execute("ALTER TABLE ocorrencia ADD COLUMN disciplina")
    b.execute("UPDATE ocorrencia SET variante='V1' WHERE id=?",(id,))
    b.execute("UPDATE ocorrencia SET edicao=?,dia=1,disciplina='Física',aplicacao=?,aplicacao_fonte=?,chave_documental=? WHERE id=?",
       (year,ap,apf,fx.js(["provao",year,cid,pos,None]),id))
    b.execute("ALTER TABLE raw_provao__fonte ADD COLUMN dia")
    b.execute("UPDATE raw_provao__fonte SET edicao=?,serie=?,aplicacao=?,dia='ling-nat'",(year,serie,apf))
    new_err_tables(e);parent(e,m.FIS_AUTOR)
    e.execute("UPDATE complemento_erro_comum SET id=?,caderno_id=?,posicao=?,autor_sha256=?,qa_sha256=? WHERE id=?",(id,cid,pos,m.FIS_AUTOR,m.FIS_QA,fx.PV))
    e.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(m.FIS_AUTOR,m.FIS_QA,cid,4,m.FIS_SCHEMA))
    e.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id==m.PARTIAL else "integral_recorte",int(id in m.RESSALVAS)))
    return id

class TestDeltaV4(unittest.TestCase):
    def setUp(self):self.b,self.a,self.e=fx.fixture()
    def tearDown(self):
        for c in (self.b,self.a,self.e):c.close()
    def rep(self,id):
        r=self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
        return m._representacao_v4(self.b,self.a,r)
    def err(self,id):
        r=self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone()
        return m._erro_v4(self.b,self.a,self.e,r)
    def test_delegation_old_modes_and_mixed(self):
        for mode,a,e in ((m.MODO_V1,m.ACESS_SHA_V1,m.ERRO_SHA_V1),(m.MODO_V2,m.ACESS_SHA_V2,m.ERRO_SHA_V2),(m.MODO_V3,m.ACESS_SHA_V3,m.ERRO_SHA_V3)):
            with patch.object(v3,"abrir_complementos_privados",return_value="old") as p:
                out=m.abrir_complementos_privados("b","a","e",modo=mode,base_sha256=m.BASE_SHA,acessibilidade_sha256=a,erros_comuns_sha256=e)
                self.assertEqual(out,"old");p.assert_called_once()
        for mode,a,e in ((m.MODO_V4,m.ACESS_SHA_V3,m.ERRO_SHA_V4),(m.MODO_V4,m.ACESS_SHA_V4,m.ERRO_SHA_V3),
           (m.MODO_V3,m.ACESS_SHA_V4,m.ERRO_SHA_V4),(m.MODO_V1,m.ACESS_SHA_V4,m.ERRO_SHA_V4)):
            with patch.object(v1,"_open",side_effect=AssertionError("must not open")) as p:
                with self.assertRaises(ValueError):m.abrir_complementos_privados("b","a","e",modo=mode,base_sha256=m.BASE_SHA,acessibilidade_sha256=a,erros_comuns_sha256=e)
                p.assert_not_called()
    def test_old_dispatch(self):
        for id in (fx.PV,fx.EN,fx.FU):
            r=self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
            self.assertEqual(m._representacao_v4(self.b,self.a,r),v3._representacao_v3(self.b,self.a,r))
        new_err_tables(self.e);r=self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(fx.PV,)).fetchone()
        parent(self.e,r["autor_sha256"]);self.assertEqual(self.err(fx.PV),v3._erro_v3(self.b,self.e,r))
    def test_pv26_two_table_shapes(self):
        id,p,pre=pv26_fixture(self.b,self.a,7);o=self.rep(id)
        self.assertEqual(o["payload"],p);self.assertEqual(o["escopo_visual"],"tabela_textual")
        self.assertEqual(o["normalizacoes_visuais_conferidas"],1);self.assertIs(o["acessibilidade_integral_atestada"],False)
        b,a,e=fx.fixture()
        try:
            id,p,pre=pv26_fixture(b,a,13);r=a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
            self.assertEqual(m._representacao_v4(b,a,r)["normalizacoes_visuais_conferidas"],9)
        finally:
            for x in (b,a,e):x.close()
    def test_pv26_wrong_table_and_span(self):
        id,p,pre=pv26_fixture(self.b,self.a,7)
        q=json.loads(json.dumps(p));q["blocos_enunciado"][1]["linhas"].append(["extra","row"])
        fx2.update_rep(self.a,id,q,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
        q={**pre,"evidencia_normalizacoes_visuais":[{"campo":"alternativa_A","nativo":"wrong","visual":"m²"}]}
        fx2.update_rep(self.a,id,p,q)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_pv26_missing_native_span(self):
        id,p,pre=pv26_fixture(self.b,self.a,7)
        bad={**pre,"evidencia_normalizacoes_visuais":[{"campo":"enunciado","nativo":"nao consta da base","visual":"m²"}]}
        fx2.update_rep(self.a,id,p,bad)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_pv26_q13_blank_corner(self):
        p,pre=pp26(13)
        p["blocos_enunciado"][1]["cabecalhos"][0]="inventado"
        with self.assertRaises(v1._Negada):m._payload_pv26(p,pre,13,"notacao_visual_conferida","tabela_textual",v1._shat(fx.js(p)))
    def test_pv_cas_postonly_and_exact_position(self):
        for pos in (8,10):
            p,pre=pp26(pos);h=v1._shat(fx.js(p));spec={**m.PV26_CAS[pos],"post_estrutura_sha256":h,"post_campo_sha256":v1._shat(p["figura"]["descricao"])}
            pre["correcao_qa_cas"]=spec
            with patch.dict(m.PV26_CAS,{pos:spec}):
                self.assertTrue(m._payload_pv26(p,pre,pos,"notacao_visual_conferida","diagrama_descrita",h)[2])
                with self.assertRaises(v1._Negada):m._payload_pv26(p,pre,pos,"notacao_visual_conferida","diagrama_descrita",spec["pre_estrutura_sha256"])
                pre["correcao_qa_cas"]={**spec,"campo":"estrutura.alternativas"}
                with self.assertRaises(v1._Negada):m._payload_pv26(p,pre,pos,"notacao_visual_conferida","diagrama_descrita",h)
        p,pre=pp26(7);pre["correcao_qa_cas"]=m.PV26_CAS[8]
        with self.assertRaises(v1._Negada):m._payload_pv26(p,pre,7,"notacao_visual_conferida","tabela_textual",v1._shat(fx.js(p)))
    def test_enem2020_app2021(self):
        id=en5_fixture(self.b,self.a)
        self.assertEqual(self.rep(id)["tipo"],"transcricao_enunciado_opcoes")
        self.b.execute("UPDATE ocorrencia SET ano_aplicacao=2020 WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.rep(id)
        self.b.execute("UPDATE ocorrencia SET ano_aplicacao=2021,variante='C1-Azul' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_enem_old_qa_no_fallback(self):
        id=en5_fixture(self.b,self.a)
        self.a.execute("UPDATE representacao SET qa_sha256=?,autor_sha256=? WHERE id_ocorrencia=?",(fx.QA,fx.AUT,id))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_overlap_separate_commands_and_scope(self):
        id=math_fixture(self.b,self.a,self.e);out=self.err(id)
        self.assertIs(out["vinculo_acessibilidade_verificado"],True);self.assertIs(out["aplicado_base"],False)
        l=m._LeitorV4([self.b,self.a,self.e],[lambda:None]*3,{})
        meta=l.estado(id);self.assertTrue(meta["erro_comum_complementar"]);self.assertIsNotNone(meta["representacao"]);self.assertNotIn("payload",meta);self.assertNotIn("texto",meta)
        self.assertEqual(l.ler_representacao(id,versao=1)["tipo"],"transcricao_enunciado_opcoes")
        self.assertEqual(l.ler_erro_comum(id)["etapa"],"erro_comum")
    def test_access_origin_and_current_digest(self):
        id=math_fixture(self.b,self.a,self.e)
        self.e.execute("UPDATE vinculo_acessibilidade SET acesso_origem_sha256=? WHERE id=?",(m.ACESS_SHA_V4,id))
        with self.assertRaises(v1._Negada):self.err(id)
        self.e.execute("UPDATE vinculo_acessibilidade SET acesso_origem_sha256=? WHERE id=?",(m.ACESS_SHA_V3,id))
        self.a.execute("UPDATE representacao SET payload_sha256=? WHERE id_ocorrencia=?",("f"*64,id))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_access_version_and_sibling_asset(self):
        id=math_fixture(self.b,self.a,self.e)
        self.e.execute("UPDATE vinculo_acessibilidade SET versao=2 WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
        self.e.execute("UPDATE vinculo_acessibilidade SET versao=1 WHERE id=?",(id,))
        self.a.execute("UPDATE evidencia_recorte SET asset_sha256=? WHERE id_ocorrencia=?",("e"*64,id))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_fis_partial_not_full(self):
        id=fis_fixture(self.b,self.e);out=self.err(id)
        self.assertEqual(out["escopo_fisica"],{"qa_escopo":"somente_redacao_erro_comum","inspecao_recorte":"parcial_suficiente_erro_comum","ressalva_questao":False,"elegibilidade_integral_atestada":False})
        self.e.execute("UPDATE escopo_fisica SET inspecao_recorte='integral_recorte' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_fis_multicaderno_parent_child_cross(self):
        id=fis_fixture(self.b,self.e)
        self.e.execute("UPDATE lote SET caderno_id=? WHERE autor_sha256=?",("provao-sp-2024-seed2405-serie2-extra-v1-d1-c211",m.FIS_AUTOR))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_fis_raw_day_and_ressalva(self):
        id=fis_fixture(self.b,self.e,cid="provao-sp-2024-seed2405-serie3-principal-v1-d1-c301",pos=31)
        out=self.err(id);self.assertIs(out["escopo_fisica"]["ressalva_questao"],True)
        self.b.execute("UPDATE raw_provao__fonte SET dia='mat-hum' WHERE papel='prova'")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_v4_postcheck(self):
        new_err_tables(self.e);r=self.e.execute("SELECT * FROM complemento_erro_comum").fetchone();parent(self.e,r["autor_sha256"])
        calls=[]
        def stale():
            calls.append(1)
            if len(calls)==2:raise v1._Negada("stale")
        l=m._LeitorV4([self.b,self.a,self.e],[stale],{})
        self.assertEqual(l.ler_representacao(fx.PV,versao=1),{"situacao":"indisponivel"})
        calls.clear();self.assertEqual(l.ler_erro_comum(fx.PV),{"situacao":"indisponivel"})

if __name__=="__main__":unittest.main()
