"""V8 generation6 tests: synthetic only, RAM, no source material."""
import copy
import sqlite3
import unittest
from unittest.mock import patch
import materializar_erro_comum_v8 as m
import materializar_erro_comum_v6 as v6
import test_materializar_erro_comum_v6 as fx
import test_materializar_erro_comum_v7 as fx7
import test_consulta_complementos_privados as readerfx
import test_consulta_complementos_privados_v2 as readerfx2

def synthetic_gen():
    old,a121,old87,access,_=fx7.all_fixture()
    a121.close();old87.close()
    for id in sorted(m.r5.PV25_IDS)+[f"synthetic-gen5-{i}" for i in range(17)]:
        vals=(id,"transcricao_enunciado_opcoes",1,fx.dig("p"),fx.dig("p0"),fx.dig("a"),fx.dig("q"),"provao",id,0,0,0,0,0,0,0,0)
        access.execute("INSERT INTO representacao VALUES("+",".join("?" for _ in vals)+")",vals)
    oldids=frozenset(r[0] for r in old.execute("SELECT id FROM complemento_erro_comum"))
    A={r[0] for r in access.execute("SELECT id_ocorrencia FROM representacao")}
    # Legacy fixture uses synthetic IDs. Only tests patch the three
    # fingerprints; the production pins remain unchanged.
    fps={**m.FINGERPRINTS,"old":m._finger(oldids),"total":m._finger(oldids|m.NEW_IDS),"access":m._finger(A)}
    d=m._init();m._manifesto(d)
    with patch.object(m,"FINGERPRINTS",fps):ids=m._copy_old(d,old)
    for ah,x in m.SPEC.items():
        qh,label,profile,_,qs,_,_,_,books=x
        v6._receipt(d,ah,qh,qs,[(c,len(s[6])) for c,s in books.items()],profile)
        for c,s in books.items():
            for p in s[6]:
                id=f"{c}-q{p:02d}";d.execute(m.INSERT_COMP,fx.row(id,ah,qh,c,p))
                if label=="physics5":d.execute("INSERT INTO escopo_fisica VALUES(?,?,?,?,0)",(id,"somente_redacao_erro_comum","integral_recorte",0))
                else:d.execute("INSERT INTO escopo_didatico VALUES(?,?,?,?,?,?,?)",(id,*m._expected_scope(id,s[5])))
    return d,old,access,ids,fps

def spec(lab):return next((h,x) for h,x in m.SPEC.items() if x[1]==lab)
def item_qa(lab):
    ah,x=spec(lab);qh,_,_,_,qs,_,_,_,books=x
    cid,s=next(iter(books.items()));pos=s[6][0];id=f"{cid}-q{pos:02d}"
    ctrl=m.v7.FIS_CTRL;checks=m.v6.FIS_CHECKS;key="lexicalAndPhysicsCoherence";end="semValorFinal"
    if lab=="physics5":ctrl+=" absentPrior42 absentPriorRetained6 absentDidacticSidecar87";checks+=" disjuncao42Fisica"
    elif lab=="chem1":ctrl+=" absentDidacticSidecar87";key="lexicalAndChemistryCoherence"
    elif lab=="bio1":key="lexicalAndBiologyCoherence"
    elif lab.startswith("geo"):ctrl+=" absentDidacticSidecar121";key="lexicalAndGeographyCoherence";checks=checks.replace("ausenteSidecar87","ausenteSidecar121")
    else:ctrl+=" absentDidacticSidecar87 absentDidacticSidecar121 priorRasterStructuralCoverage";key="lexicalConceptualCoherence";end="semResultado";checks+=" ausenteSidecar121 disjuncaoLoteRetidas"
    h={"sourceTextSha256":fx.dig("texto"),"existingResolutionSha256":fx.dig("res"),"originPackSha256":fx.dig("pack")}
    i={"id":id,"posicao":pos,"cadernoId":cid,"bindings":h,"asset":{"sha256":fx.dig("asset"),"bytes":10},"cas":{"proposedSha256":fx.dig("new")},
        "controleFisico":dict.fromkeys(ctrl.split(),True),
        "qc":dict.fromkeys(("sourceRecorteHash priorOwnSheetCotejoEvidence semChave qaNovaRedacaoPendente "+key+" "+end).split(),True)}
    if lab=="bio1":i["controleApoio"]={"tematico":3,"conceitual":True,"semResultadoExposto":True}
    q={"id":id,"posicao":pos,"cadernoId":cid,"estado":"GO_CAS_PRIVADO","applied":False,"preimage":{"type":"sql_null","value":None,"unificadoTemErroComum":0},
      "postimageSha256":i["cas"]["proposedSha256"],"bindings":{**h,"assetSha256":i["asset"]["sha256"],"assetBytes":10},"checks":dict.fromkeys(checks.split(),True)}
    return i,q

class TestV8Schema(unittest.TestCase):
    def setUp(self):self.d,self.old,self.a,self.ids,self.fps=synthetic_gen()
    def tearDown(self):
        for x in (self.d,self.old,self.a):x.close()
    def check(self):
        with patch.object(m,"FINGERPRINTS",self.fps):return m._readback(self.d,self.old,self.a,self.ids)
    def reject(self):self.assertRaises(m.v5.Recusado,self.check)
    def test_complete(self):self.assertEqual(self.check(),(46,313))
    def test_preserve_old_schema_rows(self):
        id=next(iter(self.ids));s="Outro complemento sintético"
        self.d.execute("UPDATE complemento_erro_comum SET erro_comum=?,proposta_sha256=? WHERE id=?",(s,fx.dig(s),id));self.reject()
    def test_link_relabel_denied(self):
        id=next(iter(m.r4.MATH_IDS))
        self.d.execute("UPDATE vinculo_acessibilidade SET acesso_origem_sha256=?,acesso_origem_geracao=4 WHERE id=?",(m.ACCESS_ORIGIN,id));self.reject()
    def test_link_no_add_for_coexistence(self):
        self.d.execute("INSERT INTO vinculo_acessibilidade SELECT ?,acesso_origem_sha256,acesso_origem_geracao,tipo,versao,payload_sha256,preimage_sha256,autor_acesso_sha256,qa_acesso_sha256,resultado,escopo,asset_sha256,asset_bytes,pagina_pdf,qa_didatica_distinta FROM vinculo_acessibilidade LIMIT 1",(next(iter(m.r5.PV25_IDS)),));self.reject()
    def test_manifest_source_not_current(self):
        self.d.execute("UPDATE manifesto SET acesso_origem_sha256=?",(m.ACCESS_COMPARE,));self.reject()
    def test_scope_partial_promotion(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.d.execute("UPDATE escopo_didatico SET inspecao_recorte='integral_recorte' WHERE id=?",(m.PARTIAL,))
        self.d.execute("UPDATE escopo_didatico SET inspecao_recorte='integral_recorte',origem_inspecao='qa_item_integral_privado' WHERE id=?",(m.PARTIAL,));self.reject()
    def test_scope_ressalva(self):
        self.d.execute("UPDATE escopo_didatico SET ressalva_questao=0 WHERE id=?",(m.RESSALVA,));self.reject()
    def test_scope_no_eligibility(self):
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("UPDATE escopo_didatico SET elegibilidade_integral_atestada=1")
        with self.assertRaises(sqlite3.IntegrityError):self.d.execute("UPDATE escopo_fisica SET elegibilidade_integral_atestada=1")
    def test_scope_wrong_discipline_same_origin_type(self):
        id=self.d.execute("SELECT id FROM escopo_didatico WHERE disciplina='Filosofia' LIMIT 1").fetchone()[0]
        self.d.execute("UPDATE escopo_didatico SET disciplina='Sociologia' WHERE id=?",(id,));self.reject()
    def test_cross_receipt_same_caderno_equal_counts(self):
        c="provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011"
        ah,qh=self.d.execute("SELECT autor_sha256,qa_sha256 FROM complemento_erro_comum WHERE id=?",(c+"-q44",)).fetchone()
        bh,rh=self.d.execute("SELECT autor_sha256,qa_sha256 FROM complemento_erro_comum WHERE id=?",(c+"-q29",)).fetchone()
        self.d.execute("UPDATE complemento_erro_comum SET autor_sha256=?,qa_sha256=? WHERE id=?",(bh,rh,c+"-q44"))
        self.d.execute("UPDATE complemento_erro_comum SET autor_sha256=?,qa_sha256=? WHERE id=?",(ah,qh,c+"-q29"))
        self.reject()
    def test_wrong_profile(self):
        ah,_=spec("chem1");self.d.execute("UPDATE recebimento SET perfil='biologia_multi_caderno' WHERE autor_sha256=?",(ah,));self.reject()
    def test_nominal_fingerprint(self):
        with patch.object(m,"FINGERPRINTS",{**self.fps,"total":"f"*64}):
            with self.assertRaises(m.v5.Recusado):m._readback(self.d,self.old,self.a,self.ids)
    def test_new_overlap_reject_even_count_constant(self):
        id=next(iter(m.NEW_IDS))
        self.a.execute("UPDATE representacao SET id_ocorrencia=? WHERE id_ocorrencia=(SELECT id_ocorrencia FROM representacao WHERE id_ocorrencia LIKE 'synthetic-gen5-%' LIMIT 1)",(id,));self.reject()

class TestV8Profiles(unittest.TestCase):
    def test_pairs_and_plan_before_open(self):
        p=[("a",h,"q",q) for h,q in m.PAIRS.items()]
        for pairs,ph in ((p[:-1],m.PLAN_SHA),(p,m.PLAN_SHA[:-1]+"0"),(p+[p[0]],m.PLAN_SHA),(p[:-1]+[p[0]],m.PLAN_SHA)):
            with patch.object(m.r1,"_open",side_effect=AssertionError("must not open")) as op:
                with self.assertRaises(m.v5.Recusado):m.construir("b","a","e",pairs,plano_bytes=b"",plano_sha=ph)
                op.assert_not_called()
    def test_exact_qc_profiles(self):
        for lab in ("physics5","chem1","bio1","geo1","geo2","philosophy_sociology1"):
            i,r=item_qa(lab);m._item_qc(i,r,lab)
            bad=copy.deepcopy(i);bad["qc"]["lexicalAndMathCoherence"]=True
            with self.assertRaises(m.v5.Recusado):m._item_qc(bad,r,lab)
            bad=copy.deepcopy(r);bad["cadernoId"]="wrong-child"
            with self.assertRaises(m.v5.Recusado):m._item_qc(i,bad,lab)
    def test_new_scope_per_item(self):
        i,r=item_qa("chem1");i["id"]=r["id"]=m.PARTIAL;i["asset"]["visualEscopo"]="faixa do comando e alternativas, diagrama de sensor abstido";r["visualEscopo"]="parcial_comando_e_opcoes_diagrama_abstido"
        self.assertEqual(m._scope_nonfis(i,r,"chem1","Química")[3],"parcial_suficiente_erro_comum")
        r["visualEscopo"]="integral_privado"
        with self.assertRaises(m.v5.Recusado):m._scope_nonfis(i,r,"chem1","Química")
    def test_qa_lote_not_invent_item(self):
        i,r=item_qa("geo1");i["id"]=r["id"]=m.RESSALVA
        self.assertEqual(m._scope_nonfis(i,r,"geo1","Geografia")[4:6],("qa_lote_integral_recorte",1))
        r["visualEscopo"]="integral"
        with self.assertRaises(m.v5.Recusado):m._scope_nonfis(i,r,"geo1","Geografia")
    def test_grouped_source_metadata_exact(self):
        ah,x=spec("philosophy_sociology1");books=x[8];ls=[];ids=[];md=[]
        for c,(year,serie,day,ap,apf,disc,ps) in books.items():
            ident={"cadernoId":c,"edicao":year,"serie":serie,"dia":day,"aplicacao":ap,"aplicacaoFonte":apf,"variante":"V1","disciplina":disc}
            ids.append(ident);ls.append({"identidade":ident});md.append({"cadernoId":c,"provaFolhaCustodia":[{},{}]})
        a={"lotes":ls};q={"identidades":ids,"sourceMetadata":md}
        self.assertEqual(set(m._child_maps(a,q,books,"philosophy_sociology1")[1]),set(books))
        md[0]["cadernoId"]=md[1]["cadernoId"]
        with self.assertRaises(m.v5.Recusado):m._child_maps(a,q,books,"philosophy_sociology1")
    def test_raw_cas_base_only(self):
        ah,x=spec("chem1");qh=x[0];c=m.PARTIAL.rsplit("-q",1)[0];year,serie,day,ap,apf,disc,ps=x[8][c]
        ident={"cadernoId":c,"edicao":year,"serie":serie,"dia":day,"aplicacao":ap,"aplicacaoFonte":apf,"variante":"V1","disciplina":disc}
        b,a,e=readerfx.fixture()
        try:
            id=m.PARTIAL;readerfx2.retarget_base(b,id,c,35,serie)
            b.execute("ALTER TABLE ocorrencia ADD COLUMN variante");b.execute("ALTER TABLE ocorrencia ADD COLUMN disciplina")
            b.execute("UPDATE ocorrencia SET dia=1,variante='V1',disciplina='Química' WHERE id=?",(id,))
            src,res,pack=b.execute("SELECT sha_text(texto),sha_text(resolucao),sha_text(pacote_json) FROM raw_provao__questao WHERE id=?",(id,)).fetchone()
            item={"id":id,"canonicalId":id,"cadernoId":c,"posicao":35,"sourcePage":3,"proofSourceId":"P","sheetSourceId":"G",
              "bindings":{"sourceTextSha256":src,"existingResolutionSha256":res,"originPackSha256":pack,"originalState":"montada_privada","originalRestriction":None},
              "asset":{"id":"apv","sha256":readerfx.DIG,"bytes":len(readerfx.BLOB),"visualInspecionado":True},
              "cas":{"field":"questao.erro_comum","applied":False,"originPreimage":{"type":"sql_null","value":None,"predicate":"erro_comum IS NULL"},
                    "unifiedPreimage":{"field":"raw_provao__questao.erro_comum","type":"sql_null","value":None,"temErroComum":0},
                    "hashEncoding":"UTF-8 text exact, no newline","proposed":"Erro comum sintético","proposedSha256":fx.dig("Erro comum sintético")}}
            pf={"fonte_id":"P","sha256":readerfx.PROVA,"paginas":5};sf={"fonte_id":"G","sha256":readerfx.FOLHA,"paginas":5}
            self.assertEqual(m._base_item_new(b,item,ident,ps,pf,sf,ah,qh)[0],id)
            b.execute("UPDATE ocorrencia SET qa_independente=1 WHERE id=?",(id,))
            with self.assertRaises(m.v5.Recusado):m._base_item_new(b,item,ident,ps,pf,sf,ah,qh)
            b.execute("UPDATE ocorrencia SET qa_independente=0,disciplina='Biologia' WHERE id=?",(id,))
            with self.assertRaises(m.v5.Recusado):m._base_item_new(b,item,ident,ps,pf,sf,ah,qh)
        finally:
            for z in (b,a,e):z.close()

if __name__=="__main__":unittest.main()
