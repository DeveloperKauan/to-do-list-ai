"""V6 delta tests, synthetic-only, no source content or real DB."""
import copy
import json
import unittest
from unittest.mock import patch
import consulta_complementos_privados as v1
import consulta_complementos_privados_v4 as v4
import consulta_complementos_privados_v5 as v5
import consulta_complementos_privados_v6 as m
import test_consulta_complementos_privados as fx
import test_consulta_complementos_privados_v2 as fx2
import test_consulta_complementos_privados_v4 as fx4
import test_consulta_complementos_privados_v5 as fx5

def par(text="Unidade sintética m²."):return {"tipo":"paragrafo","texto":text}
def payload(book,pos):
    first=book==m.C012
    sizes=({1:2,2:2,3:1,4:1,5:1,8:3,9:3,10:1,13:2,14:1,15:2,16:2,17:1,19:1} if first else {1:2,2:2,4:2,5:2,6:4,7:4,8:4,10:3,13:3,15:3,16:2,17:3,18:3})
    blocks=[par("Unidade sintética m² "+str(i)+".") for i in range(sizes[pos])]
    opts=[{"rotulo":l,"texto":f"alternativa fictícia {l}"} for l in "ABCDE"]
    g=None;scope="sem_figura";norm=[];ins=[];native="Texto auxiliar sintético "
    figs=(1,15) if first else (5,6,7,8,10,13,16,17)
    if pos in figs:
        labels=[f"rótulo {i}" for i in range(12 if first and pos==1 else 5 if first and pos==15 else 0)]
        g={"tipo":"diagrama","descricao":"Figura sintética. "+" ".join(labels),"inserir_apos_bloco":1,
           "origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":labels};scope="diagrama_descrita"
    if first and pos==1:
        blocks[1]={"tipo":"paragrafo","texto":"A figura possui √7 unidades."};native+=" A figura possui unidades. "
        ins=[{"campo":"enunciado","local":"bloco_2_inline","visual":"√7","nativo_ausente":True}];scope="diagrama_e_formula_inline_visual"
    elif first and pos==8:blocks[1]={"tipo":"lista_nao_ordenada","itens":["Lista 1","Lista 2","Lista 3"]}
    elif first and pos==9 or not first and pos in (6,13):
        vis=not first and pos==13;idx=2 if not first and pos==6 else 1
        h=["Cabeçalho A","Cabeçalho B"];rows=[[f"linha {i}",f"unidade {i}"] for i in range(2 if first else 7 if vis else 4)]
        blocks[idx]={"tipo":"tabela_textual","cabecalhos":h,"linhas":rows}
        if first:
            scope="tabela_e_opcoes_visuais_literais";native+="\n"+"\n".join(f"({l})" for l in "ABCDE")
            ins=[{"campo":f"alternativa_{l}","local":f"opcao_{l}","visual":x["texto"],"nativo_ausente":True} for l,x in zip("ABCDE",opts)]
        elif vis:
            scope="diagrama_e_tabela_visual_literal";blocks[idx]["origem"]="literal_visual_sem_texto_nativo"
            ins=[{"campo":"enunciado","local":"bloco_2_tabela","visual":"\n".join(" | ".join(r) for r in [h]+rows),"nativo_ausente":True}]
        else:scope="diagrama_e_tabela_textual"
    nn=({3:11,16:1,17:1} if first else {5:5,15:5,18:1}).get(pos,0)
    for i in range(nn):
        old=f"unidade-original-{i}";native+=" "+old
        norm.append({"campo":"enunciado","nativo":old,"visual":"m²"})
    mode="notacao_visual_conferida" if norm or ins else "texto_nativo_cotejado_visual"
    return {"blocos_enunciado":blocks,"alternativas":opts,"figura":g},{"evidencia_normalizacoes_visuais":norm,"evidencia_insercoes_visuais_literal":ins,"qa_escopo_visual":{"inspecao":"recorte_integral","acessibilidade_integral_atestada":False}},native,mode,scope
def pv_fixture(b,a,book,pos):
    first=book==m.C012;id=f"{book}-q{pos:02d}";year=2023 if first else 2025;ap="reaplicacao" if first else "principal"
    qa,au,n=(m.C012_QA,m.C012_AUTOR,14) if first else (m.C151_QA,m.C151_AUTOR,13)
    fx2.retarget_base(b,id,book,pos,1);fx5.identity(b,id,year,1,ap,ap,2,"Matemática")
    oldpre=json.loads(a.execute("SELECT preimage_json FROM representacao WHERE id_ocorrencia=?",(fx.PV,)).fetchone()[0])
    p,pre,native,mode,scope=payload(book,pos);pre={**oldpre,**pre,"texto_auxiliar_sha256":v1._shat(native),"texto_auxiliar_utf8_bytes":len(native.encode())}
    b.execute("UPDATE raw_provao__questao SET texto=? WHERE id=?",(native,id))
    key=fx.js(["provao",year,book,pos,None])
    a.execute("UPDATE representacao SET id_ocorrencia=?,origem_id=?,chave_documental=?,qa_sha256=?,autor_sha256=?,modo=?,escopo_figura=? WHERE id_ocorrencia=?",
       (id,id,key,qa,au,mode,scope,fx.PV))
    a.execute("INSERT INTO lote VALUES(?,?,?,?)",(qa,n,fx.js([au]),"go_escopo_privado_candidato"))
    a.execute("UPDATE evidencia_recorte SET id_ocorrencia=?,texto_nativo_sha256=? WHERE id_ocorrencia=?",(id,pre["texto_auxiliar_sha256"],fx.PV))
    a.execute("UPDATE parecer_transcricao SET id_ocorrencia=?,parecer_sha256=?,escopo=? WHERE id_ocorrencia=?",(id,qa,mode+"|"+scope,fx.PV))
    fx2.update_rep(a,id,p,pre);return id,p,pre

def err_tables(e):
    fx4.new_err_tables(e)
    e.execute("CREATE TABLE escopo_didatico(id,disciplina,qa_escopo,inspecao_recorte,origem_inspecao,ressalva_questao,elegibilidade_integral_atestada)")
def attach_old_error(b,e,id,ah):
    err_tables(e);qh,qs,nl,ni,perfil=m.PARENTS[ah];cid=id.rsplit("-q",1)[0];p=int(id.rsplit("-q",1)[1])
    e.execute("INSERT INTO recebimento VALUES(?,?,?,?,?,?)",(ah,*m.PARENTS[ah]))
    e.execute("DELETE FROM lote")
    e.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(ah,qh,cid,m.CHILD[ah,qh,cid][1],qs))
    h=b.execute("SELECT sha_text(texto) FROM raw_provao__questao WHERE id=?",(id,)).fetchone()[0]
    e.execute("UPDATE complemento_erro_comum SET id=?,caderno_id=?,posicao=?,autor_sha256=?,qa_sha256=?,source_text_sha256=? WHERE id=?",(id,cid,p,ah,qh,h,fx.PV))
def new_err_fixture(b,e,id):
    cid=id.rsplit("-q",1)[0];pos=int(id.rsplit("-q",1)[1])
    ah,s=next((h,x) for h,x in m.NEW_ER.items() if cid in x[3] and pos in x[3][cid][6])
    year,serie,day,ap,apf,disc,ps=s[3][cid]
    fx2.retarget_base(b,id,cid,pos,serie);fx5.identity(b,id,year,serie,ap,apf,day,disc);attach_old_error(b,e,id,ah)
    if disc=="Física":e.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum","integral_recorte",0))
    else:
        origin={"Química":"qa_item_integral_privado","Biologia":"qa_item_integral_conceitual","Geografia":"qa_lote_integral_recorte","Filosofia":"qa_lote_integral_recorte","Sociologia":"qa_lote_integral_recorte"}[disc]
        e.execute("INSERT INTO escopo_didatico VALUES(?,?,?,?,?,?,0)",(id,disc,"somente_redacao_erro_comum","parcial_suficiente_erro_comum" if id==m.PARTIAL else "integral_recorte",
           "qa_item_parcial_comando_opcoes_diagrama_abstido" if id==m.PARTIAL else origin,int(id==m.RESSALVA)))
    return ah
class TestV6Delta(unittest.TestCase):
    def setUp(self):self.b,self.a,self.e=fx.fixture()
    def tearDown(self):
        for c in (self.b,self.a,self.e):c.close()
    def rep(self,id):return m._representacao_v6(self.b,self.a,self.a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone())
    def err(self,id):return m._erro_v6(self.b,self.a,self.e,self.e.execute("SELECT * FROM complemento_erro_comum WHERE id=?",(id,)).fetchone())
    def reader(self):return m._LeitorV6([self.b,self.a,self.e],[lambda:None]*3,{})
    def test_modes_before_open(self):
        for i in range(1,6):
            with patch.object(v5,"abrir_complementos_privados",return_value="old") as p:
                self.assertEqual(m.abrir_complementos_privados("b","a","e",modo=getattr(m,f"MODO_V{i}"),base_sha256=m.BASE_SHA,acessibilidade_sha256="a"*64,erros_comuns_sha256="b"*64),"old");p.assert_called_once()
        for ah,eh in ((v5.ACESS_SHA_V5,m.ERRO_SHA_V6),(m.ACESS_SHA_V6,v5.ERRO_SHA_V5),("a"*64,m.ERRO_SHA_V6)):
            with patch.object(v1,"_open",side_effect=AssertionError("must not open")) as p:
                with self.assertRaises(ValueError):m.abrir_complementos_privados("b","a","e",modo=m.MODO_V6,base_sha256=m.BASE_SHA,acessibilidade_sha256=ah,erros_comuns_sha256=eh)
                p.assert_not_called()
    def test_all_27_shapes(self):
        for book,ps in ((m.C012,m.C012_POS),(m.C151,m.C151_POS)):
            for p in ps:
                b,a,e=fx.fixture()
                try:
                    id,z,_=pv_fixture(b,a,book,p);r=a.execute("SELECT * FROM representacao WHERE id_ocorrencia=?",(id,)).fetchone()
                    out=m._representacao_v6(b,a,r);self.assertEqual(out["payload"],z);self.assertFalse(out["acessibilidade_integral_atestada"])
                    self.assertEqual(out["qa_escopo_visual"],"recorte_integral")
                finally:
                    for c in (b,a,e):c.close()
    def test_inline_context_and_label_count(self):
        id,p,pre=pv_fixture(self.b,self.a,m.C012,1);self.assertEqual(self.rep(id)["insercoes_visuais_literais_conferidas"],1)
        bad=copy.deepcopy(p);bad["blocos_enunciado"][1]["texto"]="Outro trecho √7.";fx2.update_rep(self.a,id,bad,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
        bad=copy.deepcopy(p);bad["figura"]["rotulos_nativos_incorporados"].pop();fx2.update_rep(self.a,id,bad,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_inline_not_arbitrary_glyph(self):
        id,p,pre=pv_fixture(self.b,self.a,m.C012,1);p["blocos_enunciado"][1]["texto"]=p["blocos_enunciado"][1]["texto"].replace("√7","√8")
        pre["evidencia_insercoes_visuais_literal"][0]["visual"]="√8";fx2.update_rep(self.a,id,p,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_list_shape(self):
        id,p,pre=pv_fixture(self.b,self.a,m.C012,8);p["blocos_enunciado"][1]["itens"].append("Quarto");fx2.update_rep(self.a,id,p,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_visual_options_native_absent(self):
        id,p,pre=pv_fixture(self.b,self.a,m.C012,9);self.assertEqual(self.rep(id)["insercoes_visuais_literais_conferidas"],5)
        pre["evidencia_insercoes_visuais_literal"][0]["nativo_ausente"]=False;fx2.update_rep(self.a,id,p,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_table_literal_not_invented(self):
        id,p,pre=pv_fixture(self.b,self.a,m.C151,13);self.assertEqual(self.rep(id)["insercoes_visuais_literais_conferidas"],1)
        bad=copy.deepcopy(p);bad["blocos_enunciado"][1]["linhas"][0][0]="Invenção";fx2.update_rep(self.a,id,bad,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
        bad=copy.deepcopy(p);del bad["blocos_enunciado"][1]["origem"];fx2.update_rep(self.a,id,bad,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_native_table_dims(self):
        id,p,pre=pv_fixture(self.b,self.a,m.C151,6);p["blocos_enunciado"][2]["linhas"].pop();fx2.update_rep(self.a,id,p,pre)
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_wrong_qa_no_fallback(self):
        id,p,pre=pv_fixture(self.b,self.a,m.C151,6);self.a.execute("UPDATE representacao SET qa_sha256=?,autor_sha256=? WHERE id_ocorrencia=?",(fx.QA,fx.AUT,id))
        with self.assertRaises(v1._Negada):self.rep(id)
    def test_coexist_old_not_link(self):
        id,p,pre=pv_fixture(self.b,self.a,m.C012,1);attach_old_error(self.b,self.e,id,m.LEGACY_ERR_C012)
        z=self.err(id);self.assertTrue(z["coexistencia_representacao_sem_vinculo_formal"]);self.assertFalse(z["vinculo_acessibilidade_verificado"])
        st=self.reader().estado(id);self.assertTrue(st["coexistencia_sem_vinculo_formal"]);self.assertFalse(st["vinculo_formal_acessibilidade_verificado"])
        self.assertNotIn("payload",st);self.assertNotIn("texto",st)
        fx5.new_link(self.a,self.e,id)
        with self.assertRaises(v1._Negada):self.err(id)
    def test_nonfis_partial_scope(self):
        id=m.PARTIAL;new_err_fixture(self.b,self.e,id);out=self.err(id)
        self.assertEqual(out["escopo_didatico"]["origem_inspecao"],"qa_item_parcial_comando_opcoes_diagrama_abstido")
        self.assertFalse(out["escopo_didatico"]["elegibilidade_integral_atestada"])
        st=self.reader().estado(id);self.assertEqual(st["escopo_redacao_erro_comum"]["tipo"],"didatico")
        self.e.execute("UPDATE escopo_didatico SET inspecao_recorte='integral_recorte',origem_inspecao='qa_item_integral_privado'")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_geo_ressalva(self):
        id=m.RESSALVA;new_err_fixture(self.b,self.e,id);z=self.err(id)
        self.assertTrue(z["escopo_didatico"]["ressalva_questao"]);self.assertEqual(z["escopo_didatico"]["origem_inspecao"],"qa_lote_integral_recorte")
        self.e.execute("UPDATE escopo_didatico SET ressalva_questao=0")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_filo_socio_actual_discipline(self):
        id=next(x for x,d in m.NEW_DISC.items() if d=="Filosofia");new_err_fixture(self.b,self.e,id);self.assertEqual(self.err(id)["escopo_didatico"]["disciplina"],"Filosofia")
        self.b.execute("UPDATE ocorrencia SET disciplina='Sociologia' WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
    def test_new_fis_only_scope(self):
        id=next(iter(m.FIS_NEW_IDS));new_err_fixture(self.b,self.e,id);z=self.err(id)
        self.assertFalse(z["escopo_fisica"]["elegibilidade_integral_atestada"]);self.assertNotIn("escopo_didatico",z)
        self.e.execute("UPDATE escopo_fisica SET elegibilidade_integral_atestada=1")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_base_qa_not_promoted_or_child_swapped(self):
        id=m.PARTIAL;new_err_fixture(self.b,self.e,id)
        self.b.execute("UPDATE ocorrencia SET qa_independente=1 WHERE id=?",(id,))
        with self.assertRaises(v1._Negada):self.err(id)
        self.b.execute("UPDATE ocorrencia SET qa_independente=0 WHERE id=?",(id,))
        self.e.execute("UPDATE lote SET caderno_id='outro'")
        with self.assertRaises(v1._Negada):self.err(id)
    def test_old_scope_preserved(self):
        id=fx5.c161_fixture(self.b,self.a,self.e);self.assertTrue(self.err(id)["vinculo_acessibilidade_verificado"])
    def test_postcheck(self):
        id=m.PARTIAL;new_err_fixture(self.b,self.e,id);calls=[]
        def stale():
            calls.append(1)
            if len(calls)==2:raise v1._Negada("stale")
        l=m._LeitorV6([self.b,self.a,self.e],[stale],{})
        for fn in (lambda:l.estado(id),lambda:l.ler_erro_comum(id)):
            calls.clear();self.assertEqual(fn(),{"situacao":"indisponivel"})
    def test_exact_partition(self):
        self.assertEqual((len(m.NEW_AC_IDS),len(m.NEW_ER_IDS),len(m.PARENTS),len(m.CHILD),len(m.FIS_IDS),len(m.NONFIS_IDS),len(m.COEXIST_IDS)),(27,52,21,67,45,49,39))
        self.assertFalse(m.NEW_AC_IDS&m.NEW_ER_IDS);self.assertFalse(m.COEXIST_IDS&m.OLD_LINK_IDS)
if __name__=="__main__":unittest.main()
