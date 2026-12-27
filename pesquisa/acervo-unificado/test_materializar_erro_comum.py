"""Testes privados, fixtures 100% sintéticas. Nunca arquivo real ou conteúdo oficial."""
import hashlib
import json
import sqlite3
import unittest
from unittest.mock import patch
from pathlib import Path
import io
import contextlib
import materializar_erro_comum as m

CID="provao-sp-2099-seed9901-serie1-principal-v1-d2-c999"
IDENT={"cadernoId":CID,"edicao":2099,"serie":1,"aplicacao":"principal","dia":2,"variante":"V1","disciplina":"Matemática"}
def compact(o): return json.dumps(o,ensure_ascii=False,separators=(",",":")).encode()
def dig(s): return m.sha_text(s)
def setbool(keys,value): return dict.fromkeys(keys.split(),value)

def fixture(n=1):
    c=sqlite3.connect(":memory:")
    c.create_function("sha_text",1,m.sha_text); c.create_function("sha_blob",1,m.sha)
    c.executescript("""
    CREATE TABLE raw_provao__fonte(fonte_id,edicao,aplicacao,serie,dia,papel,sha256,tamanho_bytes,paginas,custodia_verificada);
    CREATE TABLE ocorrencia(slot,origem_id,exame,edicao,caderno_id,aplicacao,aplicacao_fonte,serie,dia,variante,disciplina,posicao,pagina_pdf,estado,restricao,tem_erro_comum,tem_resolucao,n_assets,tipo_conteudo,qa_humana,folha_definitiva,treino_ativo,pontuavel,publicado,id,prova_fonte,folha_fonte);
    CREATE TABLE raw_provao__questao(id,caderno_id,posicao,pagina_pdf,erro_comum,revisao_status,tipo_conteudo,folha_definitiva,treino_ativo,pontuavel,publicado,texto,resolucao,pacote_json,prova_fonte,folha_fonte);
    CREATE TABLE raw_provao__imagem(questao_id,asset_id,tipo,sha256,bytes);
    CREATE TABLE raw_provao__reserva(caderno_id,posicao);
    """)
    bases={"origem":{"sha256":m.ORIGIN_SHA},"unificadoV1":{"sha256":m.BASE_SHA}}
    fa=[]
    for sid,papel in [("P","prova"),("G","gabarito")]:
        f={"fonte_id":sid,"edicao":2099,"aplicacao":"principal","serie":1,"dia":"mat-hum",
           "papel":papel,"sha256":dig("fonte"+sid),"tamanho_bytes":99,"paginas":4,"custodia_verificada":True,"definitiva":False}
        fa.append(f)
        c.execute("INSERT INTO raw_provao__fonte VALUES(?,?,?,?,?,?,?,?,?,?)",
                  (sid,2099,"principal",1,"mat-hum",papel,f["sha256"],99,4,1))
    ac=dict.fromkeys("propostas recortesSHAConfirmados recortesInspecionados idsUnicos preimageSQLNullOrigem preimageSQLNullUnificado temErroComumOriginalZero semHoldRestricao solucoesExistentes".split(),n)
    ac.update(aplicadas=0,gatesAlterados=0,semChaveOuResultadoNaProposta=True)
    ag=setbool("qaRedacaoErroComumIndependente qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado",False)
    ag["deltaHistorico"]=0
    a={"schema":"prepara.provao.erro-comum-autoral-cas/1","bases":bases,"identidade":dict(IDENT),"controles":ac,
       "escopo":"fixture sintética","gates":ag,"items":[],"provaFolhaCustodia":fa,
       "exclusoes":{"selecionadas":n,"nominaisMatematicaSemErroComum":n,"naoSelecionadas":[]}}
    qr=[]
    for pos in range(1,n+1):
        id=f"{CID}-q{pos:02d}"; b=b"fixture asset bytes"; t="texto sintético"; r="raciocínio sintético"; pack="{}"
        s="Trocar unidades ao comparar medidas."; ah=m.sha(b); h=(dig(t),dig(r),dig(pack)); post=dig(s)
        i={"id":id,"canonicalId":id,"cadernoId":CID,"posicao":pos,"sourcePage":3,"proofSourceId":"P","sheetSourceId":"G",
           "bindings":{"sourceTextSha256":h[0],"existingResolutionSha256":h[1],"originPackSha256":h[2],
                       "originalState":"montada_privada","originalRestriction":None},
           "asset":{"id":"a","sha256":ah,"bytes":len(b),"visualInspecionado":True},
           "cas":{"field":"questao.erro_comum","applied":False,"originPreimage":{"type":"sql_null","value":None,"predicate":"erro_comum IS NULL"},
                  "unifiedPreimage":{"field":"raw_provao__questao.erro_comum","type":"sql_null","value":None,"temErroComum":0},
                  "hashEncoding":"UTF-8 text exact, no newline","proposed":s,"proposedSha256":post},
           "qc":setbool("sourceRecorteHash lexicalAndMathCoherence priorOwnSheetCotejoEvidence semChave semValorFinal qaNovaRedacaoPendente",True)}
        a["items"].append(i)
        qr.append({"id":id,"asset_sha256":ah,"preimage":"SQL_NULL","preimage_text_sha256":h[0],
                   "preimage_resolution_sha256":h[1],"preimage_pack_sha256":h[2],"proposal_sha256":post,
                   "checks":setbool("identity sourceMetadata preimageNull preimageText preimageResolution preimagePack asset unified noReserve qaAncestral postimage gate noDigitsOrOptionLabel",True),
                   "parecer":"GO_CAS_PRIVADO_ERRO_COMUM"})
        vals=("provao",id,"provao",2099,CID,"principal","principal",1,2,"V1","Matemática",pos,3,"montada_privada",None,0,1,1,
              "recorte_integral_texto_auxiliar",0,0,0,0,0,id,"P","G")
        c.execute("INSERT INTO ocorrencia VALUES("+",".join("?" for _ in vals)+")",vals)
        vals=(id,CID,pos,3,None,"privada_pendente","recorte_integral_texto_auxiliar",0,0,0,0,t,r,pack,"P","G")
        c.execute("INSERT INTO raw_provao__questao VALUES("+",".join("?" for _ in vals)+")",vals)
        c.execute("INSERT INTO raw_provao__imagem VALUES(?,?,?,?,?)",(id,"a","recorte_integral",ah,b))
    q={"schema":m.QA2,"input":{},"identity":dict(IDENT),"bases":[{"sha256":m.BASE_SHA},{"sha256":m.ORIGIN_SHA}],
       "results":{"total":n,"go":n,"controls":13*n,"hold":0,"failures":0,"applied":0,"released":0,"priorReservesReopened":0},
       "gates":dict(setbool("aplicado qa_humana direitos folha_definitiva ativo pontuavel publicado",False),delta_historico=0),"rows":qr}
    return c,a,q

def pin(a,q,*,vincular=True):
    ab=compact(a); ah=m.sha(ab)
    if vincular: q["input"]={"sha":ah,"bytes":len(ab)}
    qb=compact(q); return ab,ah,qb,m.sha(qb)

class TestContrato(unittest.TestCase):
    def setUp(self): self.db,self.a,self.q=fixture()
    def tearDown(self):self.db.close()
    def validar(self):return m._validar_lote(self.db,*pin(self.a,self.q))
    def rejeita(self):self.assertRaises(m.Recusado,self.validar)
    def test_go_sintetico(self):
        n,qs,cid,rows=self.validar()
        self.assertEqual((n,qs,cid,len(rows)),(1,m.QA2,CID,1))
        self.assertEqual(rows[0][6],self.a["items"][0]["cas"]["proposed"])
    def test_blob_sha(self):
        self.db.execute("UPDATE raw_provao__imagem SET bytes=?",(b"outro",))
        self.rejeita()
    def test_opcao_null_e_gates(self):
        self.db.execute("UPDATE raw_provao__questao SET erro_comum='null'")
        self.rejeita()
        self.db.execute("UPDATE raw_provao__questao SET erro_comum=NULL,treino_ativo=1")
        self.rejeita()
    def test_restricao_estado(self):
        self.db.execute("UPDATE ocorrencia SET restricao='teste'")
        self.rejeita()
        self.db.execute("UPDATE ocorrencia SET estado='montada_privada_hold',restricao=NULL")
        self.rejeita()
    def test_reserva_sobreposta(self):
        self.db.execute("INSERT INTO raw_provao__reserva VALUES(?,1)",(CID,))
        self.rejeita()
    def test_pack_preimagem(self):
        self.db.execute("UPDATE raw_provao__questao SET pacote_json='{\"fixture\":true}'")
        self.rejeita()
    def test_source_pair(self):
        self.db.execute("UPDATE raw_provao__questao SET folha_fonte='P'")
        self.rejeita()
    def test_asset_duplicado(self):
        self.db.execute("INSERT INTO raw_provao__imagem SELECT * FROM raw_provao__imagem")
        self.rejeita()
    def test_proposta_postimage(self):
        self.a["items"][0]["cas"]["proposed"]="Outra proposta"
        self.rejeita()
    def test_qa_hold(self):
        self.q["rows"][0]["parecer"]="HOLD"
        self.rejeita()
    def test_qa_false_check(self):
        self.q["rows"][0]["checks"]["postimage"]=False
        self.rejeita()
    def test_qa_count(self):
        self.q["results"]["go"]=0
        self.rejeita()
    def test_qa_sha_autor(self):
        self.q["input"]={"sha":"f"*64,"bytes":1}
        with self.assertRaises(m.Recusado): m._validar_lote(self.db,*pin(self.a,self.q,vincular=False))
    def test_sha_pin(self):
        a,ah,q,qh=pin(self.a,self.q)
        with self.assertRaises(m.Recusado): m._validar_lote(self.db,a,"f"*64,q,qh)
    def test_duplicate_json(self):
        b=b'{"a":1,"a":2}'
        with self.assertRaises(m.Recusado): m.ler_json(b,m.sha(b))
    def test_qa_duplicada(self):
        self.q["rows"].append(self.q["rows"][0])
        self.rejeita()
    def test_id_inconsistente(self):
        self.a["items"][0]["canonicalId"]=CID+"-q02"
        self.rejeita()
    def test_qa_gates(self):
        self.q["gates"]["publicado"]=True
        self.rejeita()
    def test_localizador_proposta(self):
        s="Consultar https://example.invalid/"
        self.a["items"][0]["cas"]["proposed"]=s
        self.a["items"][0]["cas"]["proposedSha256"]=dig(s)
        self.q["rows"][0]["proposal_sha256"]=dig(s)
        self.rejeita()
    def test_rotulo_nao_generico(self):
        self.a["identidade"]["aplicacaoFonte"]="reaplicacao"
        self.q["identity"]=dict(self.a["identidade"])
        self.rejeita()
    def test_rotulo_base_distinto(self):
        self.db.execute("UPDATE ocorrencia SET aplicacao='extra'")
        self.rejeita()
    def test_qa1_15_sinteticos(self):
        db,a,q2=fixture(15)
        try:
            ab=compact(a); ah=m.sha(ab)
            q={"schema":m.QA1,"scope":a["escopo"],"source_pin":{"sha256":ah},"bases":a["bases"],
               "veredito":"GO_15_cas_privados_condicional_a_revalidacao",
               "controles":dict(dict.fromkeys("ids recortes_visuais cotejo_sha_asset_origem_unificado source_text_resolution_pack_bindings preimage_sql_null_origem preimage_sql_null_unificado tem_erro_comum_0 montada_sem_restricao postimage_sha_utf8 sem_valor_final_ou_chave propostas_go".split(),15),hold=0,aplicadas=0),
               "gates":dict(setbool("qa_humana direitos_independentes folha_definitiva treino_ativo pontuavel publicado",False),qa_independente_redacao_erro_comum=True,delta_historico=0),
               "rows":[],"exclusoes_intocadas":[]}
            for i,r in zip(a["items"],q2["rows"]):
                q["rows"].append({"id":i["id"],"q":i["posicao"],"pagina_pdf":i["sourcePage"],"asset_sha256":r["asset_sha256"],
                    "source_text_sha256":r["preimage_text_sha256"],"existing_resolution_sha256":r["preimage_resolution_sha256"],
                    "origin_pack_sha256":r["preimage_pack_sha256"],"postimage_sha256":r["proposal_sha256"],
                    "preimage":{"tipo":"sql_null","valor":None,"tem_erro_comum":0,"predicado":"erro_comum IS NULL"},
                    "qa_didatica":"GO","qa_anti_spoiler":"GO","proposta_confere_sha":True,
                    "aplicada":False,"score":False,"release":False})
            qb=compact(q)
            self.assertEqual(m._validar_lote(db,ab,ah,qb,m.sha(qb))[0],15)
            q["rows"][0]["qa_anti_spoiler"]="HOLD";qb=compact(q)
            with self.assertRaises(m.Recusado): m._validar_lote(db,ab,ah,qb,m.sha(qb))
        finally:db.close()
    def test_c361_labels_positive_negative(self):
        a,q=self.a,self.q; cid=m.C361; iid=cid+"-q01"
        a["identidade"].update(cadernoId=cid,edicao=2025,serie=3,aplicacao="extra",aplicacaoFonte="reaplicacao")
        q["identity"]=dict(a["identidade"]);q["results"]["controls"]=14
        q["rows"][0]["id"]=iid;q["rows"][0]["checks"]["applicationLabels"]=True
        a["items"][0].update(id=iid,canonicalId=iid,cadernoId=cid)
        for f in a["provaFolhaCustodia"]:f.update(edicao=2025,serie=3,aplicacao="reaplicacao")
        self.db.execute("UPDATE raw_provao__fonte SET edicao=2025,serie=3,aplicacao='reaplicacao'")
        self.db.execute("UPDATE ocorrencia SET id=?,origem_id=?,caderno_id=?,edicao=2025,serie=3,aplicacao='extra',aplicacao_fonte='reaplicacao'",(iid,iid,cid))
        self.db.execute("UPDATE raw_provao__questao SET id=?,caderno_id=?",(iid,cid))
        self.db.execute("UPDATE raw_provao__imagem SET questao_id=?",(iid,))
        self.assertEqual(self.validar()[0],1)
        q["rows"][0]["checks"]["applicationLabels"]=False;self.rejeita()
        q["rows"][0]["checks"]["applicationLabels"]=True
        self.db.execute("UPDATE ocorrencia SET aplicacao='reaplicacao'");self.rejeita()
    def test_allowlist_explicit(self):
        self.assertEqual(len(m.TRUSTED_LOTES),6)
        self.assertEqual(set(x[3] for x in m.TRUSTED_LOTES.values()),{m.QA1,m.QA2,m.QA3})
        self.assertTrue(all(m.sha_ok(a) and m.sha_ok(v[0]) for a,v in m.TRUSTED_LOTES.items()))
        self.assertEqual(sorted(v[2] for v in m.TRUSTED_LOTES.values()),[12,15,15,15,15,15])
        a,ah,q,qh=pin(self.a,self.q)
        self.assertNotIn(ah,m.TRUSTED_LOTES)
    def test_base_sidecars(self):
        p=Path("/fixture-private/base.sqlite")
        with patch.object(m.os.path,"lexists",return_value=False):m._sem_sidecars(p)
        for suf in ("-wal","-shm","-journal"):
            with patch.object(m.os.path,"lexists",side_effect=lambda x: x==str(p)+suf):
                with self.assertRaises(m.Recusado):m._sem_sidecars(p)
    def test_destino_checkout(self):
        p=Path("/fixture-private/repo/subdir")
        # .git sentinela sem HEAD não é checkout; um arquivo .git ou HEAD
        # existente em qualquer ancestral real recusa.
        for hit in ("/fixture-private/repo/.git","/fixture-private/repo/.git/HEAD"):
            with patch.object(Path,"is_symlink",return_value=False),patch.object(Path,"is_file",lambda x:str(x)==hit):
                with self.assertRaises(m.Recusado):m._fora_checkout(p)
        with patch.object(Path,"is_file",return_value=False),patch.object(Path,"is_symlink",return_value=False):
            m._fora_checkout(p)
    def test_cli_antes_leitura(self):
        ah,v=next(iter(m.TRUSTED_LOTES.items()));qh=v[0]
        good=["arq-a",ah,"arq-q",qh]
        base=["materializar","--base","arquivo-base","--somente-verificar"]
        bad=[
            ["--par","arq-a","f"*64,"arq-q","e"*64],
            ["--par","arq-a",ah,"arq-q","e"*64],
            ["--par",*good,"--par",*good],
            ["--par",*good]*4,
        ]
        for args in bad:
            with patch("sys.argv",base+args),patch.object(m,"_ler_pino",side_effect=AssertionError("nao ler")) as rd,contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(SystemExit) as e:m.main()
                self.assertEqual(e.exception.code,1)
                rd.assert_not_called()
        with patch.object(m,"_privado",side_effect=AssertionError("nao abrir")) as rd:
            with self.assertRaises(m.Recusado):m.construir("base",[("a","f"*64,"q","e"*64)])
            rd.assert_not_called()
    def test_c261_labels_positive_negative(self):
        a,q=self.a,self.q; cid=m.C261; iid=cid+"-q01"
        a["identidade"].update(cadernoId=cid,edicao=2024,serie=2,aplicacao="extra",aplicacaoFonte="reaplicacao")
        q["identity"]=dict(a["identidade"]);q["results"]["controls"]=14
        q["rows"][0]["id"]=iid;q["rows"][0]["checks"]["applicationLabels"]=True
        a["items"][0].update(id=iid,canonicalId=iid,cadernoId=cid)
        for f in a["provaFolhaCustodia"]:f.update(edicao=2024,serie=2,aplicacao="reaplicacao")
        self.db.execute("UPDATE raw_provao__fonte SET edicao=2024,serie=2,aplicacao='reaplicacao'")
        self.db.execute("UPDATE ocorrencia SET id=?,origem_id=?,caderno_id=?,edicao=2024,serie=2,aplicacao='extra',aplicacao_fonte='reaplicacao'",(iid,iid,cid))
        self.db.execute("UPDATE raw_provao__questao SET id=?,caderno_id=?",(iid,cid))
        self.db.execute("UPDATE raw_provao__imagem SET questao_id=?",(iid,))
        self.assertEqual(self.validar()[0],1)
        q["rows"][0]["checks"]["applicationLabels"]=False;self.rejeita()
        q["rows"][0]["checks"]["applicationLabels"]=True
        self.db.execute("UPDATE ocorrencia SET aplicacao_fonte='principal'");self.rejeita()
    def test_extension_requires_all_and_previous(self):
        pairs=[("foo",a,"bar",v[0]) for a,v in m.TRUSTED_LOTES.items() if a in m.LOTES57]
        c261=[x for x in pairs if x[1]==m.AUTOR_C261]
        with patch.object(m,"_privado",side_effect=AssertionError("nao abrir")) as p:
            for selected,previous in [(c261,None),(c261,"prev"),(pairs,None),(pairs[:-1],"prev")]:
                with self.assertRaises(m.Recusado):m.construir("base",selected,anterior=previous)
            p.assert_not_called()
        # CLI also refuses incomplete extension before reading either pin.
        args=["materializar","--base","foo","--somente-verificar","--anterior","prev","--par",*c261[0]]
        with patch("sys.argv",args),patch.object(m,"_ler_pino",side_effect=AssertionError("nao ler")) as rd,contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaises(SystemExit):m.main()
            rd.assert_not_called()
    def test_previous_hash_pin(self):
        from types import SimpleNamespace
        with patch.object(m,"_privado",return_value=(Path("/fixture/prev.sqlite"),SimpleNamespace(st_size=m.ANTERIOR_BYTES))),patch.object(m,"_sem_sidecars"),patch.object(m,"_hash_file",return_value="f"*64),patch.object(m.sqlite3,"connect",side_effect=AssertionError("nao abrir")) as rd:
            with self.assertRaises(m.Recusado):m._abrir_anterior("prev")
            rd.assert_not_called()
    def _sidecar(self,with_c261,*,lotes=None):
        c=sqlite3.connect(":memory:");c.execute("PRAGMA foreign_keys=ON");c.executescript(m.DDL)
        c.execute("INSERT INTO manifesto VALUES(1,?,?,?,'complemento_didatico_privado_offline',0,0,0,0,0,0)",(m.SCHEMA,m.BASE_SHA,m.ORIGIN_SHA))
        for ah,(qh,cid,n,qs) in m.TRUSTED_LOTES.items():
            if ah not in (lotes if lotes is not None else m.LOTES57 if with_c261 else m.LOTES45):continue
            c.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(ah,qh,qs,cid,n))
            for i in range(1,n+1):
                id=cid+f"-fixture-{i}"
                vals=(id,ah,qh,cid,i,1,"Erro sintético",dig("Erro sintético"),dig("texto"),dig("res"),dig("pack"),dig("asset"),1,dig("prova"),dig("folha"))
                c.execute("""INSERT INTO complemento_erro_comum(id,autor_sha256,qa_sha256,caderno_id,posicao,pagina_pdf,erro_comum,proposta_sha256,source_text_sha256,existing_resolution_sha256,origin_pack_sha256,asset_sha256,asset_bytes,prova_sha256,folha_sha256)
                  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",vals)
        return c
    def test_previous_full_preservation(self):
        old,new=self._sidecar(False),self._sidecar(True)
        try:
            self.assertEqual(m._comparar_conteudo(new,old),45)
            new.execute("UPDATE complemento_erro_comum SET erro_comum='modificado',proposta_sha256=? WHERE id=(SELECT id FROM complemento_erro_comum WHERE autor_sha256<>? LIMIT 1)",(dig("modificado"),m.AUTOR_C261))
            with self.assertRaises(m.Recusado):m._comparar_conteudo(new,old)
        finally:old.close();new.close()
    def test_previous_same_count_id_swap(self):
        old,new=self._sidecar(False),self._sidecar(True)
        try:
            new.execute("UPDATE complemento_erro_comum SET id=id||'-outro' WHERE id=(SELECT id FROM complemento_erro_comum WHERE autor_sha256<>? LIMIT 1)",(m.AUTOR_C261,))
            self.assertEqual(new.execute("SELECT count(*) FROM complemento_erro_comum").fetchone()[0],57)
            with self.assertRaises(m.Recusado):m._comparar_conteudo(new,old)
        finally:old.close();new.close()
    def test_previous_schema_drift(self):
        old,new=self._sidecar(False),self._sidecar(True)
        try:
            new.execute("ALTER TABLE complemento_erro_comum ADD COLUMN outra TEXT")
            with self.assertRaises(m.Recusado):m._comparar_conteudo(new,old)
        finally:old.close();new.close()
    def _qa3_fixture(self,cid):
        db,a,_=fixture(15)
        ano,serie=(2026,2) if cid==m.C261_2026 else (2024,3)
        a["identidade"].update(cadernoId=cid,edicao=ano,serie=serie,aplicacao="extra",aplicacaoFonte="reaplicacao")
        a["controles"].update(basesInalteradas=True,provaFolhaReabertas=0)
        for f in a["provaFolhaCustodia"]:f.update(edicao=ano,serie=serie,aplicacao="reaplicacao",shaFisicoReconferido=False)
        db.execute("UPDATE raw_provao__fonte SET edicao=?,serie=?,aplicacao='reaplicacao'",(ano,serie))
        ps=sorted(m.QA3_POS[cid])
        a["exclusoes"]={"selecionadas":15,"nominaisMatematicaSemErroComum":18,"naoSelecionadas":sorted(set(range(1,19))-set(ps))}
        rows=[]
        for item,pos in zip(a["items"],ps):
            old=item["id"];id=f"{cid}-q{pos:02d}"
            db.execute("UPDATE ocorrencia SET id=?,origem_id=?,caderno_id=?,edicao=?,serie=?,posicao=?,aplicacao='extra',aplicacao_fonte='reaplicacao' WHERE id=?",(id,id,cid,ano,serie,pos,old))
            db.execute("UPDATE raw_provao__questao SET id=?,caderno_id=?,posicao=? WHERE id=?",(id,cid,pos,old))
            db.execute("UPDATE raw_provao__imagem SET questao_id=? WHERE questao_id=?",(id,old))
            item.update(id=id,canonicalId=id,cadernoId=cid,posicao=pos)
            b=item["bindings"]
            rows.append({"id":id,"posicao":pos,"estado":"GO_CAS_PRIVADO",
               "checks":setbool("identidade fontes preimagem_sql preimagem_unificado texto_hash resolucao_hash pacote_hash asset join estado evidencia_anterior gates cas didatica",True),
               "preimage":{"type":"sql_null","value":None,"unificadoTemErroComum":0},
               "postimageSha256":item["cas"]["proposedSha256"],
               "bindings":{**{k:b[k] for k in ("sourceTextSha256","existingResolutionSha256","originPackSha256")},
                         "assetSha256":item["asset"]["sha256"],"assetBytes":item["asset"]["bytes"]},"applied":False})
        ab=compact(a);ah=m.sha(ab)
        q={"schema":m.QA3,"sourcePino":{"sha256":ah},"bases":a["bases"],"identidade":dict(a["identidade"]),
           "sourceMetadata":[dict(x) for x in a["provaFolhaCustodia"]],
           "resultado":{"candidatas":15,"goCasPrivado":15,"hold":0,"aplicadas":0,"controles":210,"controlesOk":210},
           "gates":dict(setbool("qaHumana direitosIndependentes folhaDefinitiva treinoAtivo pontuavel publicado",False),
                     qaIndependenteDasRedacoes=True,deltaHistorico=0),"items":rows}
        return db,a,q
    def _validar_qa3(self,db,a,q):
        ab=compact(a);ah=m.sha(ab);q["sourcePino"]={"sha256":ah}
        qb=compact(q);return m._validar_lote(db,ab,ah,qb,m.sha(qb))
    def test_qa3_two_exact_identities(self):
        for cid in (m.C261_2026,m.C361_2024):
            db,a,q=self._qa3_fixture(cid)
            try:
                n,schema,book,rows=self._validar_qa3(db,a,q)
                self.assertEqual((n,schema,book,len(rows)),(15,m.QA3,cid,15))
            finally:db.close()
    def test_qa3_negative_checks_and_cas(self):
        import copy
        db,a,q=self._qa3_fixture(m.C261_2026)
        try:
            mutants=[]
            for k,v in (("estado","HOLD"),("postimageSha256","0"*64),("applied",True)):
                z=copy.deepcopy(q);z["items"][0][k]=v;mutants.append(z)
            z=copy.deepcopy(q);z["items"][0]["checks"]["didatica"]=False;mutants.append(z)
            z=copy.deepcopy(q);z["items"][0]["bindings"]["assetBytes"]+=1;mutants.append(z)
            z=copy.deepcopy(q);z["items"][0]["preimage"]["unificadoTemErroComum"]="null";mutants.append(z)
            z=copy.deepcopy(q);z["resultado"]["controlesOk"]=209;mutants.append(z)
            z=copy.deepcopy(q);z["gates"]["qaHumana"]=True;mutants.append(z)
            z=copy.deepcopy(q);z["sourceMetadata"][0]["shaFisicoReconferido"]=True;mutants.append(z)
            z=copy.deepcopy(q);z["sourceMetadata"][0]["sha256"]="0"*64;mutants.append(z)
            for z in mutants:
                with self.assertRaises(m.Recusado):self._validar_qa3(db,a,z)
        finally:db.close()
    def test_qa3_wrong_position_labels(self):
        db,a,q=self._qa3_fixture(m.C361_2024)
        try:
            a["items"][0]["posicao"]=3
            with self.assertRaises(m.Recusado):self._validar_qa3(db,a,q)
        finally:db.close()
        db,a,q=self._qa3_fixture(m.C261_2026)
        try:
            db.execute("UPDATE ocorrencia SET aplicacao='reaplicacao'")
            with self.assertRaises(m.Recusado):self._validar_qa3(db,a,q)
        finally:db.close()
    def test_plan87_all_or_none(self):
        pairs=[("a",h,"q",v[0]) for h,v in m.TRUSTED_LOTES.items()]
        self.assertEqual(m._plano_extensao(set(m.TRUSTED_LOTES),"prev"),m.PLAN87)
        self.assertEqual(m._plano_extensao(m.LOTES57,"prev"),m.PLAN57)
        self.assertIsNone(m._plano_extensao(m.LOTES45,None))
        with patch.object(m,"_privado",side_effect=AssertionError("nao abrir")) as rd:
            for selected,prior in ((pairs,None),(pairs[:-1],"prev"),(pairs[-2:],"prev")):
                with self.assertRaises(m.Recusado):m.construir("base",selected,anterior=prior)
            rd.assert_not_called()
    def test_previous_57_preservation(self):
        old,new=self._sidecar(True,lotes=m.LOTES57),self._sidecar(True,lotes=set(m.TRUSTED_LOTES))
        try:
            self.assertEqual(m._comparar_conteudo(new,old,m.PLAN87),57)
            new.execute("UPDATE complemento_erro_comum SET id=id||'-other' WHERE id=(SELECT id FROM complemento_erro_comum WHERE autor_sha256 NOT IN (?,?) LIMIT 1)",(m.AUTOR_C261_2026,m.AUTOR_C361_2024))
            self.assertEqual(new.execute("SELECT count(*) FROM complemento_erro_comum").fetchone()[0],87)
            with self.assertRaises(m.Recusado):m._comparar_conteudo(new,old,m.PLAN87)
        finally:old.close();new.close()
    def test_previous_57_wrong_pin(self):
        from types import SimpleNamespace
        with patch.object(m,"_privado",return_value=(Path("/fixture/prev.sqlite"),SimpleNamespace(st_size=m.ANTERIOR57_BYTES))),patch.object(m,"_sem_sidecars"),patch.object(m,"_hash_file",return_value=m.ANTERIOR_SHA),patch.object(m.sqlite3,"connect",side_effect=AssertionError("nao abrir")) as rd:
            with self.assertRaises(m.Recusado):m._abrir_anterior("prev",m.PLAN87)
            rd.assert_not_called()
    def test_schema_fk_gate(self):
        db=sqlite3.connect(":memory:");db.execute("PRAGMA foreign_keys=ON");db.executescript(m.DDL)
        n,qs,cid,rows=self.validar(); row=rows[0]
        sql="INSERT INTO complemento_erro_comum(id,autor_sha256,qa_sha256,caderno_id,posicao,pagina_pdf,erro_comum,proposta_sha256,source_text_sha256,existing_resolution_sha256,origin_pack_sha256,asset_sha256,asset_bytes,prova_sha256,folha_sha256) VALUES("+",".join("?" for _ in row)+")"
        with self.assertRaises(sqlite3.IntegrityError):db.execute(sql,row)
        db.execute("INSERT INTO lote VALUES(?,?,?,?,?)",(row[1],row[2],qs,cid,n))
        db.execute(sql,row)
        with self.assertRaises(sqlite3.IntegrityError):db.execute(sql,row)
        with self.assertRaises(sqlite3.IntegrityError):db.execute("UPDATE complemento_erro_comum SET publicado=1")
        with self.assertRaises(sqlite3.IntegrityError):db.execute("UPDATE complemento_erro_comum SET qa_humana=NULL")
        self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(),[])
        db.close()

if __name__=="__main__":unittest.main()
