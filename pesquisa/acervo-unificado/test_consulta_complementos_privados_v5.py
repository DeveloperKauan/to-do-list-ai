"""Synthetic V5 delta. No official material, no physical writes."""
import copy
import json
import unittest
from unittest.mock import patch
import consulta_complementos_privados as v1
import consulta_complementos_privados_v4 as v4
import consulta_complementos_privados_v5 as m
import test_consulta_complementos_privados as fx
import test_consulta_complementos_privados_v2 as fx2
import test_consulta_complementos_privados_v4 as fx4

def par(s="Texto de unidade sintética."):return {"tipo":"paragrafo","texto":s}
def diagram(idx):
    return {"tipo":"diagrama","descricao":f"Figura sintética {idx}.","inserir_apos_bloco":idx,"origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":[]}
def payload(pos):
    sizes={1:2,2:2,3:4,4:2,6:3,7:3,8:5,9:6,12:3,16:3,17:2,18:4}
    blocks=[par(f"Unidade sintética (m²) área {i} ref µ.") for i in range(sizes[pos])]
    g=None;native="Unidade sintética m2 area antiga ";scope="sem_figura";norm=[];ins=[]
    opts=[{"rotulo":l,"texto":f"opção sintética {l} símbolo"} for l in "ABCDE"]
    if pos==3:
        blocks[1]={"tipo":"tabela_textual_agrupada","cabecalhos":["","Medida","Unidade"],"grupos":[{"titulo":f"Grupo {i}","cabecalhos_impressos":i==0,"linhas":[["referência "+str(j),str(i),f"u{j}"] for j in range(2)]} for i in range(2)]}
        scope="tabela_textual_agrupada"
    elif pos==8:
        blocks[2]={"tipo":"tabela_textual","cabecalhos":["Medida","Unidade"],"linhas":[[str(i),f"u{i}"] for i in range(5)]};scope="tabela_textual"
    elif pos==9:
        for idx in (2,5):
            formula=f"f(x)=x+{idx}";blocks[idx-1]={"tipo":"formula_textual","texto":formula,"origem":"literal_visual_sem_texto_nativo"}
            ins.append({"campo":"enunciado","local":f"bloco_{idx}","visual":formula,"nativo_ausente":True})
        scope="formula_visual_qa_focal"
    elif pos==6:
        g={"tipo":"diagramas_em_sequencia","elementos":[diagram(1),diagram(2)]};scope="diagramas_em_sequencia"
    elif pos in (7,12,16,17,18):
        g=diagram(2 if pos in (16,18) else 1);scope="diagrama_descrita"
    if pos==17:
        scope="diagrama_e_opcoes_visuais_literais";native+="\n"+"\n".join(f"({l})" for l in "ABCDE")
        ins=[{"campo":f"alternativa_{l}","local":f"opcao_{l}","visual":x["texto"],"nativo_ausente":True} for l,x in zip("ABCDE",opts)]
    n={7:1,9:2,12:1,17:2}.get(pos,0)
    if n:norm.append({"campo":"enunciado","nativo":"m2","visual":"m²"})
    if n==2:norm.append({"campo":"enunciado","nativo":"area antiga","visual":"área"})
    mode="notacao_visual_conferida" if norm or ins else "texto_nativo_cotejado_visual"
    p={"blocos_enunciado":blocks,"alternativas":opts,"figura":g}
    pre={"evidencia_normalizacoes_visuais":norm,"evidencia_insercoes_visuais_literal":ins,
        "qa_escopo_visual":{"inspecao":"parcial_focal_formulas" if pos==9 else "recorte_integral","acessibilidade_integral_atestada":False}}
    return p,pre,native,mode,scope
def identity(b,id,year,series,ap,apf,day,disc):
    b.execute("ALTER TABLE ocorrencia ADD COLUMN variante");b.execute("ALTER TABLE ocorrencia ADD COLUMN disciplina")
    c=id.rsplit("-q",1)[0];pos=int(id.rsplit("-q",1)[1])
    b.execute("""UPDATE ocorrencia SET edicao=?,serie=?,aplicacao=?,aplicacao_fonte=?,dia=?,variante='V1',disciplina=?,chave_documental=? WHERE id=?""",
        (year,series,ap,apf,day,disc,fx.js(["provao",year,c,pos,None]),id))
    b.execute("ALTER TABLE raw_provao__fonte ADD COLUMN dia")
    b.execute("UPDATE raw_provao__fonte SET edicao=?,serie=?,aplicacao=?,dia=?",(year,series,apf,"mat-hum" if day==2 else "ling-nat"))
def pv25_fixture(b,a,pos):
    id=f"{m.PV25_CID}-q{pos:02d}";fx2.retarget_base(b,id,m.PV25_CID,pos,2);identity(b,id,2025,2,"principal","principal",2,"Matemática")
    oldpre=json.loads(a.execute("SELECT preimage_json FROM representacao WHERE id_ocorrencia=?",(fx.PV,)).fetchone()[0])
    p,pre,native,mode,scope=payload(pos);pre={**oldpre,**pre,"texto_auxiliar_sha256":v1._shat(native),"texto_auxiliar_utf8_bytes":len(native.encode())}
    b.execute("UPDATE raw_provao__questao SET texto=? WHERE id=?",(native,id))
    key=fx.js(["provao",2025,m.PV25_CID,pos,None])
    a.execute("UPDATE representacao SET id_ocorrencia=?,origem_id=?,chave_documental=?,qa_sha256=?,autor_sha256=?,modo=?,escopo_figura=? WHERE id_ocorrencia=?",
         (id,id,key,m.PV25_QA,m.PV25_AUTOR,mode,scope,fx.PV))
    a.execute("INSERT INTO lote VALUES(?,?,?,?)",(m.PV25_QA,12,fx.js([m.PV25_AUTOR]),"go_escopo_privado_candidato"))
    a.execute("UPDATE evidencia_recorte SET id_ocorrencia=?,texto_nativo_sha256=? WHERE id_ocorrencia=?",(id,pre["texto_auxiliar_sha256"],fx.PV))
    a.execute("UPDATE parecer_transcricao SET id_ocorrencia=?,parecer_sha256=?,escopo=? WHERE id_ocorrencia=?",(id,m.PV25_QA,mode+"|"+scope,fx.PV))
    fx2.update_rep(a,id,p,pre);return id,p,pre
def err_attach(b,e,id,ah):
    qh,qs,nl,ni,profile=m.PARENTS[ah];cid=id.rsplit("-q",1)[0];pos=int(id.rsplit("-q",1)[1])
    fx4.new_err_tables(e)
    e.execute("INSERT INTO recebimento VALUES(?,?,?,?,?,?)",(ah,*m.PARENTS[ah]))
    e.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(ah,qh,cid,m.CHILD[ah,qh,cid][1],qs))
    h=b.execute("SELECT sha_text(texto) FROM raw_provao__questao WHERE id=?",(id,)).fetchone()[0]
    e.execute("UPDATE complemento_erro_comum SET id=?,caderno_id=?,posicao=?,autor_sha256=?,qa_sha256=?,source_text_sha256=? WHERE id=?",(id,cid,pos,ah,qh,h,fx.PV))
def new_link(a,e,id):
    vals=a.execute("""SELECT r.tipo,r.versao,r.payload_sha256,r.preimage_sha256,r.autor_sha256,r.qa_sha256,p.resultado,p.escopo,
       e.asset_sha256,e.asset_bytes,e.pagina_pdf FROM representacao r JOIN parecer_transcricao p USING(id_ocorrencia,tipo,versao)
       JOIN evidencia_recorte e USING(id_ocorrencia,tipo,versao) WHERE id_ocorrencia=?""",(id,)).fetchone()
    z=(id,v4.ACESS_SHA_V4,4,*tuple(vals),1)
    e.execute("INSERT INTO vinculo_acessibilidade VALUES("+",".join("?" for _ in z)+")",z)
def c161_fixture(b,a,e):
    id,_,_=fx4.pv26_fixture(b,a,1);identity(b,id,2026,1,"extra","reaplicacao",2,"Matemática");err_attach(b,e,id,m.C161_AUTOR);new_link(a,e,id);return id
def physics_fixture(b,e,id,ah):
    cid=id.rsplit("-q",1)[0];pos=int(id.rsplit("-q",1)[1]);year,series,ap,apf,_=m.FIS_NEW[ah][1][cid]
    fx2.retarget_base(b,id,cid,pos,series);identity(b,id,year,series,ap,apf,1,"Física");err_attach(b,e,id,ah)
    e.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id in m.NEW_PARTIAL else "integral_recorte",int(id in m.NEW_RESSALVAS)))
def en6_fixture(b,a,which=6):
    if which==6:id="enem-2020-regular-nacional-d2-c7-azul-q149-comum";qa,au=m.EN6_QA,m.EN6_AUTOR
    else:id="enem-2019-regular-nacional-d2-c7-azul-q142-comum";qa,au=m.EN7_QA,m.EN7_AUTOR
    y,app,pos,cid=m.EN_NEW_IDS[id];old=fx4.en5_fixture(b,a)
    key=fx.js(["enem",y,cid,pos,"comum"])
    b.execute("UPDATE ocorrencia SET id=?,origem_id=?,chave_documental=?,edicao=?,ano_aplicacao=?,caderno_id=?,posicao=? WHERE id=?",(id,id,key,y,app,cid,pos,old))
    b.execute("UPDATE raw_enem__questao SET nominal_id=? WHERE nominal_id=?",(id,old));b.execute("UPDATE raw_enem__imagem SET nominal_id=? WHERE nominal_id=?",(id,old))
    b.execute("UPDATE raw_enem__fonte SET caderno_id=?",(cid,));b.execute("UPDATE raw_enem__nominal SET id=?,caderno_id=?,posicao=? WHERE id=?",(id,cid,pos,old))
    a.execute("UPDATE representacao SET id_ocorrencia=?,origem_id=?,chave_documental=?,qa_sha256=?,autor_sha256=? WHERE id_ocorrencia=?",(id,id,key,qa,au,old))
    a.execute("INSERT INTO lote VALUES(?,?,?,?)",(qa,15 if which==6 else 2,fx.js([au]),"go_escopo_privado_candidato"))
    a.execute("UPDATE evidencia_recorte SET id_ocorrencia=? WHERE id_ocorrencia=?",(id,old));a.execute("UPDATE parecer_transcricao SET id_ocorrencia=?,parecer_sha256=? WHERE id_ocorrencia=?",(id,qa,old));return id

class TestDeltaV5(unittest.TestCase):
    def setUp(self):self.b,self.a,self.e=fx.fixture()
    def tearDown(self):
        for c in (self.b,self.a,self.e):c.close()
    def rep(self,id):
        return m._representacao_v5(self.b,self.a,self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone())
    def err(self,id):
        return m._erro_v5(self.b,self.a,self.e,self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone())
    def reader(self):return m._LeitorV5([self.b,self.a,self.e],[lambda:None]*3,{})
    def test_pins_before_open_and_delegation(self):
        for i in range(1,5):
            with patch.object(v4,"abrir_complementos_privados",return_value="old") as p:
                self.assertEqual(m.abrir_complementos_privados("b","a","e",modo=getattr(m,f"MODO_V{i}"),base_sha256=m.BASE_SHA,acessibilidade_sha256=getattr(v4,f"ACESS_SHA_V{i}"),erros_comuns_sha256=getattr(v4,f"ERRO_SHA_V{i}")),"old");p.assert_called_once()
        for ah,eh in ((v4.ACESS_SHA_V4,m.ERRO_SHA_V5),(m.ACESS_SHA_V5,v4.ERRO_SHA_V4),("a"*64,m.ERRO_SHA_V5)):
            with patch.object(v1,"_open",side_effect=AssertionError("must not open")) as p:
                with self.assertRaises(ValueError):m.abrir_complementos_privados("b","a","e",modo=m.MODO_V5,base_sha256=m.BASE_SHA,acessibilidade_sha256=ah,erros_comuns_sha256=eh)
                p.assert_not_called()
    def test_all_new_shapes(self):
        for pos in m.PV25_POS:
            with self.subTest(pos=pos):
                b,a,e=fx.fixture()
                try:
                    id,p,_=pv25_fixture(b,a,pos);row=a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
                    z=m._representacao_v5(b,a,row);self.assertEqual(z["payload"],p);self.assertFalse(z["acessibilidade_integral_atestada"])
                    self.assertFalse(z["opcoes_base_estruturadas"])
                finally:
                    for c in (b,a,e):c.close()
    def test_group_table_corner_header_order(self):
        id,p,pre=pv25_fixture(self.b,self.a,3)
        for field in ("corner","duplicate","wrongRows"):
            x=copy.deepcopy(p);tbl=x["blocos_enunciado"][1]
            if field=="corner":tbl["cabecalhos"][0]="inventado"
            elif field=="duplicate":tbl["grupos"][1]["cabecalhos_impressos"]=True
            else:tbl["grupos"][1]["linhas"][0].pop()
            fx2.update_rep(self.a,id,x,pre)
            with self.assertRaises(v1._Negada):self.rep(id)
    def test_diagram_sequence(self):
        id,p,pre=pv25_fixture(self.b,self.a,6)
        p["figura"]["elementos"].reverse();fx2.update_rep(self.a,id,p,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_focal_not_full(self):
        id,p,pre=pv25_fixture(self.b,self.a,9);self.assertEqual(self.rep(id)["qa_escopo_visual"],"parcial_focal_formulas")
        pre["qa_escopo_visual"]["inspecao"]="recorte_integral";fx2.update_rep(self.a,id,p,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_formula_literal_no_inference(self):
        id,p,pre=pv25_fixture(self.b,self.a,9)
        x=copy.deepcopy(pre);x["evidencia_insercoes_visuais_literal"][0]["local"]="bloco_5";fx2.update_rep(self.a,id,p,x)
        with self.assertRaises(v1._Negada):self.rep(id)
        fx2.update_rep(self.a,id,p,pre);self.b.execute("UPDATE raw_provao__questao SET texto=texto||? WHERE id=?",(" "+p["blocos_enunciado"][1]["texto"],id))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_visual_options_native_absence(self):
        id,p,pre=pv25_fixture(self.b,self.a,17);self.assertEqual(self.rep(id)["insercoes_visuais_literais_conferidas"],5)
        bad=copy.deepcopy(pre);bad["evidencia_insercoes_visuais_literal"][0]["nativo_ausente"]=False;fx2.update_rep(self.a,id,p,bad)
        with self.assertRaises(v1._Negada):self.rep(id)
        fx2.update_rep(self.a,id,p,pre);self.b.execute("UPDATE raw_provao__questao SET texto=texto||' não vazio' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_Q11_no_text_and_wrong_qa_refused(self):
        id,p,pre=pv25_fixture(self.b,self.a,1);self.a.execute("UPDATE representacao SET qa_sha256=? WHERE id_ocorrencia=?",(fx.QA,id))
        with self.assertRaises(v1._Negada):self.rep(id)
        self.assertNotIn(m.PV25_CID+"-q11",m.PV25_IDS)
    def test_en6_en7_own_ids_and_app(self):
        for w in (6,7):
            b,a,e=fx.fixture()
            try:
                id=en6_fixture(b,a,w);r=a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
                self.assertEqual(m._representacao_v5(b,a,r)["tipo"],"transcricao_enunciado_opcoes")
                b.execute("UPDATE ocorrencia SET ano_aplicacao=2099 WHERE id=?",(id,))
                with self.assertRaises(v1._Negada):m._representacao_v5(b,a,r)
            finally:
                for c in (b,a,e):c.close()
    def test_coexistence_no_provenance(self):
        id,_,_=pv25_fixture(self.b,self.a,1);err_attach(self.b,self.e,id,m.C251_AUTOR);z=self.err(id)
        self.assertFalse(z["vinculo_acessibilidade_verificado"]);self.assertTrue(z["coexistencia_representacao_sem_vinculo_formal"])
        l=self.reader();st=l.estado(id);self.assertTrue(st["coexistencia_sem_vinculo_formal"]);self.assertFalse(st["vinculo_formal_acessibilidade_verificado"]);self.assertNotIn("texto",st);self.assertNotIn("payload",st)
        new_link(self.a,self.e,id)
        with self.assertRaises(v1._Negada):self.err(id)
    def test_Q11_error_only(self):
        id=m.PV25_CID+"-q11";fx2.retarget_base(self.b,id,m.PV25_CID,11,2);identity(self.b,id,2025,2,"principal","principal",2,"Matemática");err_attach(self.b,self.e,id,m.C251_AUTOR)
        z=self.err(id);self.assertFalse(z["coexistencia_representacao_sem_vinculo_formal"]);st=self.reader().estado(id)
        self.assertIsNone(st["representacao"]);self.assertTrue(st["erro_comum_complementar"])
        self.assertEqual(self.reader().ler_representacao(id,versao=1),{"situacao":"indisponivel"})
    def test_new_link_gen4_and_not_relabel(self):
        id=c161_fixture(self.b,self.a,self.e);self.assertEqual(self.err(id)["origem_vinculo_acessibilidade_geracao"],4)
        self.assertTrue(self.reader().estado(id)["vinculo_formal_acessibilidade_verificado"])
        self.e.execute("UPDATE vinculo_acessibilidade SET acesso_origem_sha256=?,acesso_origem_geracao=5 WHERE id=?",(m.ACESS_SHA_V5,id))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_new_link_digest_and_receipt(self):
        id=c161_fixture(self.b,self.a,self.e);self.a.execute("UPDATE representacao SET preimage_sha256=? WHERE id_ocorrencia=?",("a"*64,id))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_old_link_unchanged(self):
        id=fx4.math_fixture(self.b,self.a,self.e);self.assertTrue(self.err(id)["vinculo_acessibilidade_verificado"])
        self.e.execute("UPDATE vinculo_acessibilidade SET acesso_origem_sha256=?,acesso_origem_geracao=4 WHERE id=?",(v4.ACESS_SHA_V4,id))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_physics_scope_and_cross_parent(self):
        id=next(iter(m.NEW_PARTIAL));cid=id.rsplit("-q",1)[0];pos=int(id.rsplit("-q",1)[1])
        ah=next(h for h,(q,books) in m.FIS_NEW.items() if cid in books and pos in books[cid][4]);physics_fixture(self.b,self.e,id,ah)
        self.assertEqual(self.err(id)["escopo_fisica"]["inspecao_recorte"],"parcial_suficiente_erro_comum")
        self.e.execute("UPDATE escopo_fisica SET inspecao_recorte='integral_recorte'")
        with self.assertRaises(v1._Negada):self.err(id)
        self.e.execute("UPDATE escopo_fisica SET inspecao_recorte='parcial_suficiente_erro_comum'")
        self.e.execute("UPDATE lote SET caderno_id='outro'")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_state_postcheck(self):
        id,_,_=pv25_fixture(self.b,self.a,1);err_attach(self.b,self.e,id,m.C251_AUTOR);calls=[]
        def stale():
            calls.append(1)
            if len(calls)==2:raise v1._Negada("stale")
        l=m._LeitorV5([self.b,self.a,self.e],[stale],{})
        for fn in (lambda:l.estado(id),lambda:l.ler_representacao(id,versao=1),lambda:l.ler_erro_comum(id)):
            calls.clear();self.assertEqual(fn(),{"situacao":"indisponivel"})
    def test_partition(self):
        self.assertEqual((len(m.NEW_AC_IDS),len(m.NEW_ER_IDS),len(m.PARENTS),len(m.CHILD),len(m.FIS_IDS),len(m.LINK_IDS)),(29,55,15,31,42,34))
        self.assertEqual(m.NEW_AC_IDS&m.NEW_ER_IDS,m.PV25_IDS);self.assertFalse(m.PV25_IDS&m.LINK_IDS)

if __name__=="__main__":unittest.main()
