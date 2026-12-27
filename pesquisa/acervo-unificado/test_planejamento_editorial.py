"""Synthetic metadata-only tests; no bank, raw question, key or real identity."""
import copy
import json
import unittest
import planejamento_editorial as pe

def row(qid,**kw):
    r=dict.fromkeys(pe._META_FIELDS)
    r.update(id=qid,exame="provao",edicao=2024,caderno_id="fixture-caderno",
        posicao=1,pagina_pdf=3,aplicacao="principal",serie=1,dia=1,variante="V1",
        area="Matemática",disciplina="Álgebra",assunto="Equações",
        estado="montada_privada",tipo_conteudo="texto_conferido",
        tem_texto=1,tem_opcoes_texto=1,tem_inicio=1,tem_dicas=1,tem_resolucao=1,tem_erro_comum=1,
        n_assets=0,n_contextos_materiais=0,n_recortes_contexto=0,n_contextos_documentais=0,
        qa_independente=1,qa_humana=0,folha_definitiva=0,treino_ativo=0,pontuavel=0,publicado=0,
        acessibilidade_pendente=0,visual_checked=1,restricao_presente=0)
    r.update(kw)
    if r["estado"] not in pe._MONTADAS:
        for k in pe._PRESENCA+("n_assets","n_contextos_materiais","n_recortes_contexto"):
            r[k]=0
        r["tipo_conteudo"]=None
        r["acessibilidade_pendente"]=None
        r["qa_independente"]=None
    return r

def base():
    crop=dict(area=None,disciplina="Linguagens",assunto=None,assunto_autoral="Equações quadráticas (sugestão)",
              tipo_conteudo="recorte_integral_texto_auxiliar",tem_texto=0,tem_opcoes_texto=0,tem_erro_comum=0,
              acessibilidade_pendente=None,qa_independente=0,n_assets=1)
    return [
        row("fixture-a"),
        row("fixture-b",**crop),
        row("fixture-c",estado="montada_privada_hold",restricao_presente=1,**crop),
        row("fixture-d",restricao_presente=1,**crop),
        row("fixture-e",estado="reserva",area=None,disciplina="Literatura",assunto="Reserva documental"),
        row("fixture-f",estado="anulada"),
        row("fixture-g",estado="hold_candidata",exame="enem"),
        row("fixture-h",estado="hold_reserva",exame="enem"),
        row("fixture-i",estado="pendente_fonte",exame="enem",area=None),
        row("fixture-j",tipo_conteudo="objetiva_5_alternativas_graficas",exame="fuvest",
            tem_opcoes_texto=0,acessibilidade_pendente=1,n_assets=1,assunto="Geometria"),
        row("fixture-k",tipo_conteudo="texto_com_recorte_contexto",n_assets=1,n_recortes_contexto=1,
            acessibilidade_pendente=None,disciplina="Geometria",assunto="Polígonos"),
    ]

class LeitorFicticio:
    def __init__(self,rows):
        self.rows=list(rows);self.calls=0
    def listar(self,*,filtros,limite,cursor):
        self.calls+=1
        rows=sorted(self.rows,key=lambda r:r["id"])
        if filtros:
            def ok(r):
                for k,v in filtros.items():
                    if r[k] not in (v if type(v) in(list,tuple) else [v]):
                        return False
                return True
            rows=[r for r in rows if ok(r)]
        if cursor is not None:
            rows=[r for r in rows if r["id"]>cursor]
        return {"itens":copy.deepcopy(rows[:limite]),
                "proximo":rows[limite-1]["id"] if len(rows)>limite else None,
                "escopo":pe._ESC}
    def resolver(self,*a,**k): raise AssertionError("payload proibido")
    def ler_apoio(self,*a,**k): raise AssertionError("payload proibido")
    def ler_midia(self,*a,**k): raise AssertionError("payload proibido")
    def ler_contexto(self,*a,**k): raise AssertionError("payload proibido")

class TestPlanejamento(unittest.TestCase):
    def setUp(self):
        self.reader=LeitorFicticio(base())

    def test_particao_flags_sem_promover_acessibilidade(self):
        r=pe.resumir(self.reader,agrupar_por=("exame",))
        c=r["total"]
        self.assertEqual(c["nominais"],11)
        self.assertEqual(c["montagens_fisicas"],6)
        self.assertEqual(c["candidatas_editoriais_metadado"],4)
        self.assertEqual(c["montadas_retidas"],1)
        self.assertEqual(c["montadas_com_restricao"],1)
        self.assertEqual(c["montagens_texto_e_opcoes_estruturados"],2)
        self.assertEqual(c["montagens_recorte_integral"],3)
        self.assertEqual(c["montagens_opcoes_graficas"],1)
        self.assertEqual(c["montagens_com_contexto_material_registrado"],1)
        self.assertEqual(c["acessibilidade_pendente_declarada"],1)
        self.assertEqual(c["acessibilidade_sem_flag"],4)
        self.assertEqual(c["acessibilidade_nao_pendente_declarada"],1)
        self.assertFalse(r["acessibilidade_integral_atestada_pelo_indice"])
        self.assertFalse(r["fonte_definitiva_atestada_pelo_indice"])
        self.assertEqual(c["erro_comum_ausente"],3)
        self.assertEqual(c["treino_ativo"],0)

    def test_area_literal_ausente_e_termo_acento_case(self):
        self.assertEqual(pe.resumir(self.reader,areas="Matemática")["total"]["nominais"],6)
        self.assertEqual(pe.resumir(self.reader,areas="MATEMATICA")["total"]["nominais"],0)
        self.assertEqual(pe.resumir(self.reader,termo="matematica")["total"]["nominais"],6)
        self.assertEqual(pe.resumir(self.reader,sem_area_documentada=True)["total"]["nominais"],5)
        self.assertEqual(pe.resumir(self.reader,areas=["Matemática"],sem_area_documentada=True)["total"]["nominais"],11)

    def test_sugestao_opt_in_nunca_substitui_assunto_documental(self):
        x=pe.resumir(self.reader,termo="quadraticas",agrupar_por=("assunto",))
        self.assertEqual(x["total"]["nominais"],0)
        y=pe.resumir(self.reader,termo="quadráticas",incluir_sugestoes_autorais=True,agrupar_por=("assunto",))
        self.assertEqual(y["total"]["nominais"],3)
        self.assertEqual(y["total"]["matches_somente_sugestao_autoral"],3)
        self.assertIsNone(y["grupos"][0]["chaves"]["assunto"])
        with self.assertRaises(pe.ErroPlanejamento):
            pe.resumir(self.reader,agrupar_por=("assunto_autoral",))

    def test_fila_exclui_retidas_e_reservas(self):
        q=pe.fila_editorial(self.reader,pendencia="erro_comum_ausente")
        self.assertEqual(q["total"],1)
        self.assertEqual(q["itens"][0]["id"],"fixture-b")
        self.assertNotIn("assunto_autoral",q["itens"][0])
        self.assertNotIn("restricao",q["itens"][0])
        allq=pe.fila_editorial(self.reader,pendencia="todas")
        ids={x["id"]for x in allq["itens"]}
        self.assertFalse(ids & {"fixture-c","fixture-d","fixture-e","fixture-f","fixture-g","fixture-h"})
        source=pe.fila_editorial(self.reader,pendencia="fonte_documental_pendente")
        self.assertEqual([x["id"] for x in source["itens"]],["fixture-i"])

    def test_fila_graficos_recortes_e_qa_metadado(self):
        self.assertEqual([x["id"]for x in pe.fila_editorial(self.reader,pendencia="avaliar_recorte_integral")["itens"]],["fixture-b"])
        self.assertEqual([x["id"]for x in pe.fila_editorial(self.reader,pendencia="avaliar_opcoes_graficas")["itens"]],["fixture-j"])
        self.assertEqual([x["id"]for x in pe.fila_editorial(self.reader,pendencia="avaliar_contexto_material")["itens"]],["fixture-k"])
        self.assertEqual([x["id"]for x in pe.fila_editorial(self.reader,pendencia="verificar_pino_qa_independente")["itens"]],["fixture-b"])

    def test_export_privado_paginacao_e_completo(self):
        r=LeitorFicticio([row(f"fixture-{i:04}",tem_erro_comum=0)for i in range(205)])
        a=pe.fila_editorial(r,pendencia="erro_comum_ausente",limite=50)
        b=pe.fila_editorial(r,pendencia="erro_comum_ausente",limite=50,cursor=a["proximo"])
        self.assertEqual(a["total"],205);self.assertEqual(b["total"],205)
        self.assertEqual(len(a["itens"]),50);self.assertEqual(len(b["itens"]),50)
        self.assertFalse({x["id"]for x in a["itens"]} & {x["id"]for x in b["itens"]})
        full=json.loads(pe.exportar_fila_completa_json(r,pendencia="erro_comum_ausente"))
        self.assertEqual(len(full["itens"]),205)
        self.assertEqual(len(set(x["id"]for x in full["itens"])),205)
        self.assertIsNone(full["proximo"])
        self.assertFalse(full["conteudo_bruto"])
        for it in full["itens"]:
            self.assertEqual(set(it),set(pe._QUEUE_FIELDS)|{"pendencias","correspondencia_somente_sugestao_autoral"})

    def test_grupos_limitados_totais_completos(self):
        x=pe.resumir(self.reader,agrupar_por=("exame","disciplina"),limite_grupos=1)
        self.assertEqual(x["total"]["nominais"],11)
        self.assertEqual(len(x["grupos"]),1)
        self.assertEqual(x["grupos_omitidos"],x["n_grupos"]-1)

    def test_falha_fechada_colaborador_invalido(self):
        for changed in (dict(gabarito="SENTINELA"),dict(treino_ativo=1),dict(exame=[]),dict(assunto=object()),dict(tem_texto=None)):
            bad=row("fixture-err")
            bad.update(changed)
            with self.subTest(changed=list(changed)),self.assertRaises(pe.ErroPlanejamento):
                pe.resumir(LeitorFicticio([bad]))
        reserved=row("fixture-r",estado="reserva");reserved["tem_texto"]=1
        with self.assertRaises(pe.ErroPlanejamento):
            pe.resumir(LeitorFicticio([reserved]))
        with self.assertRaises(pe.ErroPlanejamento):
            pe.resumir(LeitorFicticio([row("fixture-a"),row("fixture-a")]))

    def test_filtros_invalidos_e_limites(self):
        for args in ({"areas":[]},{"areas":[None]},{"termo":" "},{"termo":"\u0301"},{"incluir_sugestoes_autorais":1},{"filtros":{"raw":"select"}},{"agrupar_por":["id"]},{"limite_grupos":501}):
            with self.subTest(args=list(args)),self.assertRaises(pe.ErroPlanejamento):
                pe.resumir(self.reader,**args)
        for args in ({"pendencia":"reserva"},{"pendencia":"todas","limite":201},{"pendencia":"todas","cursor":"a b"}):
            with self.subTest(args=list(args)),self.assertRaises(pe.ErroPlanejamento):
                pe.fila_editorial(self.reader,**args)

    def test_cursor_de_leitor_incoerente(self):
        class Broken(LeitorFicticio):
            def listar(self,**kw):
                x=super().listar(**kw)
                x["proximo"]="fixture-falso"
                return x
        with self.assertRaises(pe.ErroPlanejamento):
            pe.resumir(Broken(base()))

    def test_tipo_flags_exame_fail_closed(self):
        for bad in (
            row("fixture-bad",tipo_conteudo="futuro_desconhecido"),
            row("fixture-bad",tipo_conteudo="texto_conferido",tem_texto=0,tem_opcoes_texto=0),
            row("fixture-bad",tipo_conteudo="recorte_integral",tem_texto=0,tem_opcoes_texto=0,exame="provao"),
            row("fixture-bad",tipo_conteudo="objetiva_5_alternativas_graficas",exame="fuvest",tem_texto=0,tem_opcoes_texto=0),
            row("fixture-bad",tipo_conteudo="texto_completo",exame="enem",tem_texto=1,tem_opcoes_texto=0)):
            with self.subTest(kind=bad["tipo_conteudo"]),self.assertRaises(pe.ErroPlanejamento):
                pe.resumir(LeitorFicticio([bad]))
        r=row("fixture-bad",estado="reserva")
        r["tipo_conteudo"]="texto_conferido"
        with self.assertRaises(pe.ErroPlanejamento):
            pe.resumir(LeitorFicticio([r]))

    def test_pendente_fonte_restrito_so_contagem(self):
        r=LeitorFicticio([row("fixture-pendente",estado="pendente_fonte",restricao_presente=1)])
        self.assertEqual(pe.resumir(r)["total"]["pendentes_fonte"],1)
        self.assertEqual(pe.fila_editorial(r,pendencia="fonte_documental_pendente")["total"],0)

    def test_evidencia_acessibilidade_sem_promover(self):
        r=pe.fila_editorial(self.reader,pendencia="verificar_evidencia_acessibilidade")
        self.assertEqual({x["id"]for x in r["itens"]},{"fixture-a","fixture-b","fixture-k"})
        self.assertFalse(r["acessibilidade_integral_atestada_pelo_indice"])
        p=pe.fila_editorial(self.reader,pendencia="acessibilidade_pendente_declarada")
        self.assertEqual([x["id"]for x in p["itens"]],["fixture-j"])

    def test_cursor_rejeita_mudanca_de_filtro_mesmo_ids(self):
        r=LeitorFicticio([row(f"fixture-{i:04}",tem_erro_comum=0)for i in range(4)])
        a=pe.fila_editorial(r,pendencia="erro_comum_ausente",limite=2)
        self.assertIsNotNone(a["proximo"])
        with self.assertRaises(pe.ErroPlanejamento):
            pe.fila_editorial(r,pendencia="erro_comum_ausente",limite=2,filtros={"exame":"provao"},cursor=a["proximo"])
        with self.assertRaises(pe.ErroPlanejamento):
            pe.fila_editorial(r,pendencia="todas",limite=2,cursor=a["proximo"])
        b=pe.fila_editorial(r,pendencia="erro_comum_ausente",limite=2,cursor=a["proximo"])
        self.assertEqual(len(b["itens"]),2)

    def test_cursor_rejeita_membership_or_ultimo_invalido(self):
        rows=[row(f"fixture-{i:04}",tem_erro_comum=0)for i in range(4)]
        r=LeitorFicticio(rows)
        a=pe.fila_editorial(r,pendencia="erro_comum_ausente",limite=2)
        changed=LeitorFicticio(rows+[row("fixture-extra",tem_erro_comum=0)])
        with self.assertRaises(pe.ErroPlanejamento):
            pe.fila_editorial(changed,pendencia="erro_comum_ausente",limite=2,cursor=a["proximo"])
        fp,_,digest=pe._cursor_fila(a["proximo"])
        fake=pe._emitir_cursor(fp,"fixture-nao-existe",digest)
        with self.assertRaises(pe.ErroPlanejamento):
            pe.fila_editorial(r,pendencia="erro_comum_ausente",limite=2,cursor=fake)

if __name__=="__main__":
    unittest.main()
