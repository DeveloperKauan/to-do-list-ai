#!/usr/bin/env python3
"""Testes sintéticos offline de guarda. Nenhum PDF, pino, questão real ou dado privado.
Uso: python -B test_sidecar_guards_v9.py
Override explícito: PREPARA_SIDECAR_SCRIPT=/path/materializador_v9.py python -B test_sidecar_guards_v9.py
"""
import importlib.util
import os
import pathlib
import sqlite3
import subprocess
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

sys.dont_write_bytecode=True
def sidecar_script():
    path=pathlib.Path(os.environ.get("PREPARA_SIDECAR_SCRIPT",
        str(pathlib.Path(__file__).with_name("materializar_acessibilidade_v9.py"))))
    # Never discover or fall back to another generation.
    if not path.is_file():
        raise FileNotFoundError("materializador V9 ausente")
    return path

def load_module():
    spec=importlib.util.spec_from_file_location("sidecar",sidecar_script())
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module
M=load_module()

class GuardTests(unittest.TestCase):
    def test_script_default_is_v9(self):
        with patch.dict(os.environ,{},clear=True):
            expected=pathlib.Path(__file__).with_name("materializar_acessibilidade_v9.py")
            self.assertEqual(sidecar_script(),expected)
            selected=load_module()
            self.assertEqual(pathlib.Path(selected.__file__).resolve(),expected.resolve())
            self.assertIn(selected.LOTE12,selected.LOTES_158)

    def test_script_explicit_path_is_preserved(self):
        with tempfile.TemporaryDirectory() as tmp:
            explicit=pathlib.Path(tmp)/"candidate.py"
            source=pathlib.Path(__file__).with_name("materializar_acessibilidade_v9.py")
            explicit.write_bytes(source.read_bytes())
            with patch.dict(os.environ,{"PREPARA_SIDECAR_SCRIPT":str(explicit)},clear=True):
                self.assertEqual(sidecar_script(),explicit)
                selected=load_module()
                self.assertEqual(pathlib.Path(selected.__file__).resolve(),explicit.resolve())
                self.assertIn(selected.LOTE12,selected.LOTES_158)

    def test_script_missing_never_falls_back(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=pathlib.Path(tmp)
            legacy=root/"materializar_acessibilidade.py"
            legacy.write_text("raise AssertionError('legacy fallback')\n")
            # An installed older generation cannot satisfy the V9 default.
            with patch.dict(globals(),{"__file__":str(root/"test_sidecar_guards_v9.py")}), \
                    patch.dict(os.environ,{},clear=True):
                with self.assertRaises(FileNotFoundError):load_module()
            # An explicit missing/empty override cannot fall back even if the
            # true V9 default is present.
            for bad in (str(root/"absent.py"),""):
                with patch.dict(os.environ,{"PREPARA_SIDECAR_SCRIPT":bad},clear=True):
                    with self.assertRaises(FileNotFoundError):load_module()

    def test_sealed_and_bounded_pin(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=pathlib.Path(tmp).resolve()/"sealed.sqlite";p.write_bytes(b"synthetic sealed bytes");p.chmod(0o600)
            h=M.hashfile(p)
            self.assertEqual(M.sealed_db(p,h)[0],p)
            self.assertEqual(M.read_pin(p),b"synthetic sealed bytes")
            p.chmod(0o644)
            with self.assertRaisesRegex(M.Refusa,"entrada_nao_privada"):M.hashfile(p)
            with self.assertRaisesRegex(M.Refusa,"entrada_nao_privada"):M.read_pin(p)
            p.chmod(0o600)
            alias=p.parent/"hardlink";os.link(p,alias)
            with self.assertRaisesRegex(M.Refusa,"entrada_nao_privada"):M.hashfile(p)
            alias.unlink()
            with patch.object(M.os,"getuid",return_value=os.getuid()+1):
                with self.assertRaisesRegex(M.Refusa,"entrada_nao_privada"):M.read_pin(p)
            # Simulate an accidental FD/path mismatch: the replacement must
            # not be hashed, even when both files are private regular files.
            other=p.parent/"other.json";other.write_bytes(b"unrelated synthetic");other.chmod(0o600)
            real_open=os.open
            with patch.object(M.os,"open",side_effect=lambda *_a,**_k:real_open(other,os.O_RDONLY)):
                with self.assertRaisesRegex(M.Refusa,"entrada_mudou"):M.hashfile(p)
            for suffix in ("-wal","-shm","-journal"):
                side=pathlib.Path(str(p)+suffix);side.touch()
                with self.assertRaisesRegex(M.Refusa,"sqlite_nao_selado"):M.sealed_db(p,h)
                side.unlink()
            dangling=pathlib.Path(str(p)+"-wal");dangling.symlink_to(p.parent/"absent")
            with self.assertRaisesRegex(M.Refusa,"sqlite_nao_selado"):M.sealed_db(p,h)
            dangling.unlink()
            link=p.parent/"link.json";link.symlink_to(p)
            with self.assertRaisesRegex(M.Refusa,"entrada_nao_regular"):M.read_pin(link)
            big=p.parent/"big.json"
            with big.open("wb") as f:f.truncate(M.MAX_PIN_BYTES+1)
            big.chmod(0o600)
            with self.assertRaisesRegex(M.Refusa,"pino_tamanho"):M.read_pin(big)

    def test_output_never_inside_checkout_or_bare(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=pathlib.Path(tmp).resolve()
            private=root/"private";private.mkdir(mode=0o700)
            out=private/"sidecar.sqlite";M.validar_destino(out)
            self.assertFalse(out.exists())
            # Empty .git marker by itself is not a checkout (some environments
            # have one); actual Git metadata in any ancestor is refused.
            marker=root/".git";marker.mkdir()
            M.validar_destino(out)
            (marker/"HEAD").write_text("ref: refs/heads/test\n")
            with self.assertRaisesRegex(M.Refusa,"destino_git"):M.validar_destino(out)
            (marker/"HEAD").unlink();marker.rmdir()
            marker.write_text("gitdir: /synthetic/unused")
            with self.assertRaisesRegex(M.Refusa,"destino_git"):M.validar_destino(out)
            marker.unlink()
            (root/"HEAD").write_text("ref: refs/heads/test\n");(root/"objects").mkdir()
            with self.assertRaisesRegex(M.Refusa,"destino_git"):M.validar_destino(out)
            (root/"HEAD").unlink();(root/"objects").rmdir()
            out.symlink_to(root/"absent.sqlite")
            with self.assertRaisesRegex(M.Refusa,"destino_invalido"):M.validar_destino(out)
            out.unlink()
            # Serialized RAM image, same exclusive FD readback; no SQLite
            # connection to destination filename is needed during writing.
            d=M.init()
            try:
                original=sqlite3.connect
                def only_memory(database,*args,**kwargs):
                    if database!=":memory:":raise AssertionError("unexpected output-path SQLite reopen")
                    return original(database,*args,**kwargs)
                with patch.object(M.sqlite3,"connect",side_effect=only_memory):
                    report=M.write_private(d,out)
                self.assertEqual(report["sha256"],M.hashfile(out))
                self.assertEqual(out.stat().st_mode&0o777,0o600)
                self.assertEqual(out.stat().st_nlink,1)
                physical=sqlite3.connect(out.as_uri()+"?mode=ro&immutable=1",uri=True)
                try:self.assertEqual(M.verify_sidecar(physical)["integridade"],"ok")
                finally:physical.close()
                with self.assertRaisesRegex(M.Refusa,"destino_invalido"):M.write_private(d,out)
            finally:d.close()
            out.unlink();private.chmod(0o755)
            with self.assertRaisesRegex(M.Refusa,"diretorio_nao_privado"):M.validar_destino(out)

    def test_preflight_rejects_args_before_any_pin_read(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=pathlib.Path(tmp).resolve();root.chmod(0o700)
            base=root/"base.sqlite";base.write_bytes(b"synthetic base");base.chmod(0o600)
            q=root/"qa.json";q.write_bytes(b"synthetic qa");q.chmod(0o600)
            a=root/"author.json";a.write_bytes(b"synthetic author");a.chmod(0o600)
            alias=root/"alias.json"
            out=root/"new.sqlite"
            def ns(groups,output=None):
                return types.SimpleNamespace(base=base,batch=groups,previous=None,previous_sha256=None,output=output)
            with patch.object(M,"BASE_BYTES",base.stat().st_size),patch.object(M,"BASE_SHA",M.hashfile(base)), \
                 patch.object(M,"read_pin",side_effect=AssertionError("never read payload in preflight")):
                valid=M.preflight_cli(ns([[q,a]],out))
                self.assertEqual(valid.batch,[[q,a]])
                os.link(a,alias)
                with self.assertRaisesRegex(M.Refusa,"entrada_nao_privada"):M.preflight_cli(ns([[q,a,alias]]))
                alias.unlink()
                with self.assertRaisesRegex(M.Refusa,"entrada_duplicada"):M.preflight_cli(ns([[q,a,q]]))
                with self.assertRaisesRegex(M.Refusa,"entrada_duplicada"):M.preflight_cli(ns([[q,base]]))
                big=root/"large.json"
                with big.open("wb") as f:f.truncate(M.MAX_PIN_BYTES+1)
                big.chmod(0o600)
                with self.assertRaisesRegex(M.Refusa,"pino_tamanho"):M.preflight_cli(ns([[q,big]]))
                with patch.object(M,"hashfile",side_effect=AssertionError("invalid args precede even base hash")):
                    with self.assertRaisesRegex(M.Refusa,"lotes_args"):M.preflight_cli(ns([[q]]))
                    with self.assertRaisesRegex(M.Refusa,"lotes_args"):M.preflight_cli(ns([[q,a]]*11))
                    git=root/".git";git.mkdir();(git/"HEAD").write_text("synthetic")
                    with self.assertRaisesRegex(M.Refusa,"destino_git"):M.preflight_cli(ns([[q,a]],out))
                self.assertFalse(out.exists())
            # Unknown argument must not echo operator paths or a traceback.
            script=sidecar_script()
            result=subprocess.run([sys.executable,"-B",str(script),"--invalid","/synthetic/private/path"],capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
            self.assertEqual(result.stderr.strip(),"materializacao_recusada")
            self.assertEqual(result.stdout,"")

    def test_verify_sidecar_cardinality(self):
        d=M.init()
        try:
            def row(i,qa):
                o={"id":"synthetic-"+i,"slot":"fictional","origem_id":"synthetic-"+i,"chave_documental":"[]",
                   "tipo_conteudo":"synthetic","pagina_pdf":1}
                ev={"asset_id":"asset-"+i,"papel":"synthetic","pagina_pdf":1,"rect":[0,0,1,1],
                    "prova_sha256":"a"*64,"folha_sha256":None,"asset_sha256":"b"*64,"asset_bytes":1,"texto_nativo_sha256":None}
                return (o,"transcricao_enunciado_opcoes","test_mode","sem_figura",{"teste":"synthetic"},{"pre":"synthetic"},ev,"c"*64,qa)
            qa1="d"*64;qa2="e"*64
            M.insert_batch(d,qa1,["c"*64],[row("A",qa1)])
            M.insert_batch(d,qa2,["c"*64],[row("B",qa2)])
            self.assertEqual(M.verify_sidecar(d)["representacoes"],2)
            def invalid(code,mutate):
                d.execute("SAVEPOINT invalid_fixture")
                try:
                    mutate()
                    self.assertEqual(d.execute("PRAGMA foreign_key_check").fetchall(),[])
                    with self.assertRaisesRegex(M.Refusa,code):M.verify_sidecar(d)
                finally:
                    d.execute("ROLLBACK TO invalid_fixture");d.execute("RELEASE invalid_fixture")
            def evidence_wrong():
                d.execute("DELETE FROM evidencia_recorte WHERE id_ocorrencia='synthetic-B'")
                d.execute("""INSERT INTO evidencia_recorte SELECT id_ocorrencia,tipo,versao,slot,'synthetic-alternate',papel,pagina_pdf,rect_json,
                        prova_sha256,folha_sha256,asset_sha256,asset_bytes,texto_nativo_sha256 FROM evidencia_recorte WHERE id_ocorrencia='synthetic-A'""")
                self.assertEqual(d.execute("SELECT count(*) FROM evidencia_recorte").fetchone()[0],2)
            def parecer_wrong():
                d.execute("DELETE FROM parecer_transcricao WHERE id_ocorrencia='synthetic-B'")
                d.execute("""INSERT INTO parecer_transcricao SELECT id_ocorrencia,tipo,versao,?,payload_sha256,escopo,resultado
                    FROM parecer_transcricao WHERE id_ocorrencia='synthetic-A'""",(qa2,))
                self.assertEqual(d.execute("SELECT count(*) FROM parecer_transcricao").fetchone()[0],2)
            invalid("cardinalidade_evidencia",evidence_wrong)
            invalid("cardinalidade_parecer",parecer_wrong)
            invalid("slot_evidencia",lambda:d.execute("UPDATE evidencia_recorte SET slot='other' WHERE id_ocorrencia='synthetic-A'"))
            invalid("total_lote",lambda:d.execute("UPDATE lote SET total=99 WHERE qa_sha256=?",(qa1,)))
            self.assertEqual(M.verify_sidecar(d)["representacoes"],2)
        finally:d.close()

    def test_generation_c161_table_and_normalization_synthetic(self):
        # Synthetic arbitrary table/visual glyphs, no literal exam content.
        table={"tipo":"tabela_textual","cabecalhos":["Synthetic left","Synthetic right"],
               "linhas":[["row "+str(i),"value "+str(i)] for i in range(5)]}
        payload={"blocos_enunciado":[{"tipo":"paragrafo","texto":"synthetic z²"},table],
                 "alternativas":[{"rotulo":c,"texto":"synthetic "+c} for c in "ABCDE"],"figura":None}
        x={"caderno_id":M.C161_CADERNO,"posicao":2,"modo":"texto_nativo_cotejado_visual",
           "normalizacoes_visuais":[{"campo":"enunciado","nativo":"z2","visual":"z²"}]}
        count,scope=M.check_pv_payload(payload,allow_table=True)
        self.assertEqual((count,scope),(0,"tabela_textual"))
        self.assertEqual(M.check_c161_normalizacoes(x,payload,scope),x["normalizacoes_visuais"])
        with self.assertRaisesRegex(M.Refusa,"tipo_bloco"):M.check_pv_payload(payload)
        malformed=__import__("copy").deepcopy(payload);malformed["blocos_enunciado"][1]["linhas"][0].pop()
        with self.assertRaisesRegex(M.Refusa,"tabela_linha"):M.check_pv_payload(malformed,allow_table=True)
        wrong=__import__("copy").deepcopy(x);wrong["normalizacoes_visuais"][0]["visual"]="absent"
        with self.assertRaisesRegex(M.Refusa,"c161_normalizacao_span"):M.check_c161_normalizacoes(wrong,payload,scope)
        fake_qas=[b"synthetic prior1",b"synthetic prior2",b"synthetic prior3",b"synthetic additional4"]
        fake_sha=[M.sha(b) for b in fake_qas];prior="f"*64;batches=[(qa,[]) for qa in fake_qas]
        with patch.multiple(M,LOTE1=fake_sha[0],LOTE2=fake_sha[1],LOTE3=fake_sha[2],LOTE4=fake_sha[3],ACESSIBILIDADE_47_SHA=prior):
            M.validar_geracao_cli(batches,prior)
            with self.assertRaisesRegex(M.Refusa,"c161_requer_anterior47"):M.validar_geracao_cli(batches,None)
            with self.assertRaisesRegex(M.Refusa,"c161_requer_anterior47"):M.validar_geracao_cli(batches,"0"*64)
            with self.assertRaisesRegex(M.Refusa,"c161_requer_anterior47"):M.validar_geracao_cli(batches[-1:],prior)

    def test_enem_lote4_disjunction_and_generation_synthetic(self):
        # Only synthetic IDs and counts, no body or private corpus.
        sizes=((5,5),(11,23),(12,29),(15,15))
        def fixture(which):
            aa=[]
            for i,(g,r) in enumerate(sizes):
                aa.append({"schema":"prepara-enem-v23-acessibilidade-textual-candidatas-mt/1",
                    "ocorrencias":[{"id":f"enem-synthetic-{i}-go-{j}"} for j in range(g)],
                    "retidas_na_triagem_nova":[{"id":f"enem-synthetic-{i}-ret-{j}"} for j in range(r)]})
            if which=="new_old":aa[3]["ocorrencias"][0]["id"]=aa[0]["retidas_na_triagem_nova"][0]["id"]
            if which=="old_overlap":aa[1]["retidas_na_triagem_nova"][0]["id"]=aa[0]["retidas_na_triagem_nova"][0]["id"]
            if which=="internal":aa[3]["retidas_na_triagem_nova"][0]["id"]=aa[3]["ocorrencias"][0]["id"]
            aa[3]["controles"]={"triadas":30,"candidatas_literais":15,"retidas_nesta_triagem":15,
                "anterior_exclusao_28_go_57_retidas":85,"intersecao_com_anteriores":0,"reservas":0,"contextos_adicionais":0}
            ab=[M.serial(o).encode() for o in aa];hs=[M.sha(b) for b in ab]
            old=tuple((hs[i],*sizes[i]) for i in range(3))
            dq={"anterior":[{"sha256":h,"go":g,"retidas":r} for h,g,r in old],"ids_anteriores_unicos":85,
                "go_anteriores":28,"retidas_anteriores":57,"ids_novos_unicos":30,"candidatas_novas":15,"retidas_novas":15,
                "intersecao":1 if which=="ledger" else 0}
            qb=M.serial({"disjuncao":dq,"rows":[{"id":x["id"]} for x in aa[3]["ocorrencias"]]}).encode()
            batches=[(b"synthetic old"+str(i).encode(),[ab[i]]) for i in range(3)]+[(qb,[ab[3]])]
            return batches,{"LOTE5":M.sha(qb),"AUTOR5":hs[3],"ENEM_ANTERIORES_LOTE4":old}
        for name,code in (("good",None),("new_old","qa5_disjuncao"),("old_overlap","qa5_anteriores_sobrepostos"),
                          ("internal","qa5_triagem_particao"),("ledger","qa5_ledger_disjuncao")):
            b,constants=fixture(name)
            with patch.multiple(M,**constants):
                if code is None:
                    M.verificar_disjuncao_lote5(b)
                    with self.assertRaisesRegex(M.Refusa,"qa5_autores_anteriores"):M.verificar_disjuncao_lote5(b[1:])
                else:
                    with self.assertRaisesRegex(M.Refusa,code):M.verificar_disjuncao_lote5(b)
        qas=[b"synthetic qa"+str(i).encode() for i in range(5)];hs=[M.sha(b) for b in qas];prior="d"*64
        batches=[(b,[]) for b in qas]
        with patch.multiple(M,LOTE1=hs[0],LOTE2=hs[1],LOTE3=hs[2],LOTE4=hs[3],LOTE5=hs[4],ACESSIBILIDADE_57_SHA=prior):
            M.validar_geracao_cli(batches,prior)
            with self.assertRaisesRegex(M.Refusa,"enem_lote4_requer_anterior57"):M.validar_geracao_cli(batches,None)
            with self.assertRaisesRegex(M.Refusa,"enem_lote4_requer_anterior57"):M.validar_geracao_cli(batches,"0"*64)
            with self.assertRaisesRegex(M.Refusa,"enem_lote4_requer_anterior57"):M.validar_geracao_cli(batches[1:],prior)


    def test_c161_26_tables_native_span_and_caption_synthetic(self):
        import copy
        def payload(heads,lines):
            return {"blocos_enunciado":[{"tipo":"paragrafo","texto":"synthetic z²"},
                {"tipo":"tabela_textual","cabecalhos":heads,"linhas":lines},{"tipo":"paragrafo","texto":"synthetic prompt"}],
                "alternativas":[{"rotulo":a,"texto":"synthetic "+a} for a in "ABCDE"],"figura":None}
        p7=payload(["alpha","beta"],[[str(i),"cell "+str(i)] for i in range(4)])
        p13=payload(["","a","b","c","d"],[["row label","1","2","3","4"]])
        self.assertEqual(M.check_pv_payload(p7,c161_26_pos=7),(0,"tabela_textual"))
        self.assertEqual(M.check_pv_payload(p13,c161_26_pos=13),(0,"tabela_textual"))
        with self.assertRaisesRegex(M.Refusa,"tipo_bloco"):M.check_pv_payload(p7)
        with self.assertRaisesRegex(M.Refusa,"tabela_shape"):M.check_pv_payload(p7,allow_table=True)
        with self.assertRaisesRegex(M.Refusa,"c161_26_tabela_shape"):M.check_pv_payload(p7,c161_26_pos=4)
        with self.assertRaisesRegex(M.Refusa,"c161_26_tabela_shape"):M.check_pv_payload(p13,c161_26_pos=7)
        invented=copy.deepcopy(p13);invented["blocos_enunciado"][1]["cabecalhos"][0]="invented"
        with self.assertRaisesRegex(M.Refusa,"c161_26_canto_ausente"):M.check_pv_payload(invented,c161_26_pos=13)
        bad=copy.deepcopy(p13);bad["blocos_enunciado"][1]["linhas"][0].pop()
        with self.assertRaisesRegex(M.Refusa,"c161_26_tabela_linha"):M.check_pv_payload(bad,c161_26_pos=13)
        x={"id":"synthetic-p7","caderno_id":M.C161_26_CADERNO,"posicao":7,"modo":"notacao_visual_conferida",
           "normalizacoes_visuais":[{"campo":"enunciado","nativo":"z2","visual":"z²"}]}
        db=sqlite3.connect(":memory:")
        try:
            db.execute("CREATE TABLE raw_provao__questao(id TEXT PRIMARY KEY, texto TEXT)")
            db.execute("INSERT INTO raw_provao__questao VALUES('synthetic-p7','synthetic z2')")
            self.assertEqual(M.check_c161_26_normalizacoes(db,x,p7,"tabela_textual"),x["normalizacoes_visuais"])
            wrong=copy.deepcopy(x);wrong["normalizacoes_visuais"][0]["nativo"]="absent"
            with self.assertRaisesRegex(M.Refusa,"c161_26_normalizacao_nativo"):M.check_c161_26_normalizacoes(db,wrong,p7,"tabela_textual")
            wrong=copy.deepcopy(x);wrong["normalizacoes_visuais"][0]["visual"]="absent"
            with self.assertRaisesRegex(M.Refusa,"c161_26_normalizacao_span"):M.check_c161_26_normalizacoes(db,wrong,p7,"tabela_textual")
        finally:db.close()
        fig=copy.deepcopy(p7);fig["blocos_enunciado"].pop(1)
        fig["figura"]={"tipo":"diagrama","descricao":"Figura fora de escala.","inserir_apos_bloco":1,
                       "origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":["(Figura fora de escala)"]}
        self.assertEqual(M.check_pv_payload(fig,c161_26_pos=8),(0,"diagrama_descrita"))
        for pos in (None,10):
            with self.assertRaisesRegex(M.Refusa,"rotulo_visual_ausente"):M.check_pv_payload(fig,c161_26_pos=pos)
        fig["figura"]["descricao"]="Other synthetic caption"
        with self.assertRaisesRegex(M.Refusa,"rotulo_visual_ausente"):M.check_pv_payload(fig,c161_26_pos=8)

    def test_c161_26_exact_two_cas_synthetic(self):
        import copy
        for pos in (8,10):
            p={"blocos_enunciado":[{"tipo":"paragrafo","texto":"synthetic"}],
               "alternativas":[{"rotulo":a,"texto":"synthetic "+a} for a in "ABCDE"],
               "figura":{"tipo":"diagrama","descricao":"synthetic before","inserir_apos_bloco":1,
                         "origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":[]}}
            after=copy.deepcopy(p);after["figura"]["descricao"]="synthetic after"
            old,new=M.serial(p),M.serial(after);f,t=M.shat("synthetic before"),M.shat("synthetic after")
            c={"field":"estrutura.figura.descricao","from":"synthetic before","to":"synthetic after","from_sha256":f,
               "to_sha256":t,"pre_structure_sha256":M.shat(old),"corrected_structure_sha256":M.shat(new),
               "corrected_structure_utf8_bytes":len(new.encode()),"all_other_fields_unchanged":True,
               "parecer":"GO_SIDECAR_PRIVADO somente após CAS exata, sem aplicação realizada"}
            x={"posicao":pos,"id":M.C161_26_CADERNO+"-q%02d"%pos,"estrutura":p}
            rr={"parecer":"HOLD_ORIGINAL_GO_CORRECAO_CAS_EXATA","correction":c}
            with patch.object(M,"C161_26_CAS",{pos:(M.shat(old),M.shat(new),len(new.encode()),f,t)}):
                payload,ev=M.cas_c161_26(x,rr,old,"diagrama_descrita")
                self.assertEqual(payload,after);self.assertEqual(M.serial(p),old)
                self.assertEqual(ev["post_estrutura_sha256"],M.shat(new))
                for key,value,code in (("field","alternate","c161_26_cas_pre"),("from","other","c161_26_cas_campo"),
                    ("to","different","c161_26_cas_campo"),("corrected_structure_utf8_bytes",1,"c161_26_cas_post"),
                    ("corrected_structure_sha256","a"*64,"c161_26_cas_post"),
                    ("pre_structure_sha256","a"*64,"c161_26_cas_pre")):
                    bad=copy.deepcopy(rr);bad["correction"][key]=value
                    with self.assertRaisesRegex(M.Refusa,code):M.cas_c161_26(x,bad,old,"diagrama_descrita")
                for bad in ({"parecer":"GO_SIDECAR_PRIVADO"},{"parecer":rr["parecer"]}):
                    with self.assertRaisesRegex(M.Refusa,"c161_26_qa_cas"):M.cas_c161_26(x,bad,old,"diagrama_descrita")
                foreign={**x,"posicao":9}
                with self.assertRaisesRegex(M.Refusa,"c161_26_qa_sem_cas"):M.cas_c161_26(foreign,rr,old,"diagrama_descrita")
    
    def test_enem_lote5_disjunction_and_atomic_generation_synthetic(self):
        sizes=((5,5),(11,23),(12,29),(15,15),(15,18))
        def fixture(which):
            aa=[]
            for i,(g,r) in enumerate(sizes):
                aa.append({"schema":"prepara-enem-v23-acessibilidade-textual-candidatas-mt/1",
                    "ocorrencias":[{"id":f"enem-synthetic-{i}-go-{j}"} for j in range(g)],
                    "retidas_na_triagem_nova":[{"id":f"enem-synthetic-{i}-ret-{j}"} for j in range(r)]})
            if which=="new_old":aa[4]["ocorrencias"][0]["id"]=aa[0]["retidas_na_triagem_nova"][0]["id"]
            if which=="old_overlap":aa[1]["retidas_na_triagem_nova"][0]["id"]=aa[0]["retidas_na_triagem_nova"][0]["id"]
            if which=="internal":aa[4]["retidas_na_triagem_nova"][0]["id"]=aa[4]["ocorrencias"][0]["id"]
            ab=[M.serial(o).encode() for o in aa[:4]];hs=[M.sha(b) for b in ab]
            old=tuple((hs[i],*sizes[i]) for i in range(4))
            aa[4]["lote"]=5;aa[4]["base"]={"lote%d_sha256"%(i+1):h for i,h in enumerate(hs)}
            aa[4]["controles"]={"triadas":33,"candidatas_literais":15,"retidas_nesta_triagem":18,
                "anterior_exclusao_43_go_72_retidas":115,"intersecao_com_anteriores":0,"reservas":0,"contextos_adicionais":0}
            if which=="base":aa[4]["base"]["lote1_sha256"]="0"*64
            ab.append(M.serial(aa[4]).encode());hs.append(M.sha(ab[4]))
            dq={"anterior":[{"sha256":h,"go":g,"retidas":r} for h,g,r in old],"ids_anteriores_unicos":115,
                "go_anteriores":43,"retidas_anteriores":72,"ids_novos_unicos":33,"candidatas_novas":15,
                "retidas_novas":18,"intersecao":1 if which=="ledger" else 0}
            qb=M.serial({"disjuncao":dq,"rows":[{"id":x["id"]} for x in aa[4]["ocorrencias"]]}).encode()
            batches=[(b"synthetic earlier"+str(i).encode(),[ab[i]]) for i in range(4)]+[(qb,[ab[4]])]
            return batches,{"LOTE7":M.sha(qb),"AUTOR7":hs[4],"ENEM_ANTERIORES_LOTE5":old}
        for name,code in (("good",None),("new_old","qa7_disjuncao"),("old_overlap","qa7_anteriores_sobrepostos"),
                          ("internal","qa7_triagem_particao"),("ledger","qa7_ledger_disjuncao"),("base","qa7_autor_disjuncao")):
            b,constants=fixture(name)
            with patch.multiple(M,**constants):
                if code is None:
                    M.verificar_disjuncao_lote7(b)
                    with self.assertRaisesRegex(M.Refusa,"qa7_autores_anteriores"):M.verificar_disjuncao_lote7(b[1:])
                else:
                    with self.assertRaisesRegex(M.Refusa,code):M.verificar_disjuncao_lote7(b)
        qas=[b"synthetic qa"+str(i).encode() for i in range(7)];hs=[M.sha(b) for b in qas];prior="d"*64
        batches=[(b,[]) for b in qas]
        constants={"LOTE"+str(i+1):h for i,h in enumerate(hs)}
        constants.update({"LOTES_102":set(hs),"ACESSIBILIDADE_72_SHA":prior})
        with patch.multiple(M,**constants),patch.object(M,"abrir_base",side_effect=AssertionError("no read")):
            M.validar_geracao_cli(batches,prior)
            for missing in (None,"0"*64):
                with self.assertRaisesRegex(M.Refusa,"geracao102_requer_anterior72"):M.validar_geracao_cli(batches,missing)
            for partial in (batches[:-1],batches[:5]+batches[6:],batches[1:],batches+[batches[-1]]):
                with self.assertRaisesRegex(M.Refusa,"geracao102_requer_anterior72"):M.validar_geracao_cli(partial,prior)
                with self.assertRaisesRegex(M.Refusa,"geracao102_requer_7_lotes"):M.build_ram(None,partial)


    def test_c251_25_new_shapes_and_visual_absence_synthetic(self):
        import copy
        def para(t="synthetic paragraph"):return {"tipo":"paragrafo","texto":t}
        def form(t):return {"tipo":"formula_textual","texto":t,"origem":"literal_visual_sem_texto_nativo"}
        def fig(pos,label):return {"tipo":"diagrama","descricao":"synthetic "+label,
            "inserir_apos_bloco":pos,"origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":[label]}
        def item(pos,blocks,g=None,alts=None,norm=None,ins=None):
            norm=norm or [];ins=ins or []
            return {"id":M.C251_25_CADERNO+"-q%02d"%pos,"caderno_id":M.C251_25_CADERNO,"posicao":pos,
                "modo":"notacao_visual_conferida" if norm or ins else "texto_nativo_cotejado_visual",
                "normalizacoes_visuais":norm,"insercoes_visuais_literal":ins,
                "estrutura":{"blocos_enunciado":blocks,"alternativas":alts or [
                    {"rotulo":a,"texto":"synthetic "+a} for a in "ABCDE"],"figura":g}}
        table={"tipo":"tabela_textual_agrupada","cabecalhos":["","alpha","beta"],
               "grupos":[{"titulo":"group 1","cabecalhos_impressos":True,"linhas":[["row 1","a","b"],["row 2","c","d"]]},
                         {"titulo":"group 2","cabecalhos_impressos":False,"linhas":[["row 1","e","f"],["row 2","g","h"]]}]}
        x=item(3,[para(),table,para(),para()])
        self.assertEqual(M.check_c251_25_payload(x)[0],"tabela_textual_agrupada")
        bad=copy.deepcopy(x);bad["estrutura"]["blocos_enunciado"][1]["cabecalhos"][0]="inferred"
        with self.assertRaisesRegex(M.Refusa,"c251_25_canto_ausente"):M.check_c251_25_payload(bad)
        bad=copy.deepcopy(x);bad["estrutura"]["blocos_enunciado"][1]["grupos"][1]["cabecalhos_impressos"]=True
        with self.assertRaisesRegex(M.Refusa,"c251_25_header_grupo"):M.check_c251_25_payload(bad)
        seq={"tipo":"diagramas_em_sequencia","elementos":[fig(1,"first"),fig(2,"second")]}
        x=item(6,[para(),para(),para()],seq)
        self.assertEqual(M.check_c251_25_payload(x)[0],"diagramas_em_sequencia")
        bad=copy.deepcopy(x);bad["estrutura"]["figura"]["elementos"].reverse()
        with self.assertRaisesRegex(M.Refusa,"c251_25_figura_pos"):M.check_c251_25_payload(bad)
        bad=copy.deepcopy(x);bad["estrutura"]["figura"]["elementos"].pop()
        with self.assertRaisesRegex(M.Refusa,"c251_25_figuras_sequencia"):M.check_c251_25_payload(bad)
        norm=[{"campo":"enunciado","nativo":"z2","visual":"z²"},{"campo":"enunciado","nativo":"w0","visual":"w₀"}]
        ins=[{"campo":"enunciado","local":"bloco_2","visual":"synthetic F(z)","nativo_ausente":True},
             {"campo":"enunciado","local":"bloco_5","visual":"synthetic G(w)","nativo_ausente":True}]
        db=sqlite3.connect(":memory:")
        try:
            db.execute("CREATE TABLE raw_provao__questao(id TEXT PRIMARY KEY,texto TEXT)")
            x=item(9,[para("synthetic z²"),form("synthetic F(z)"),para("synthetic w₀"),para(),form("synthetic G(w)"),para()],norm=norm,ins=ins)
            db.execute("INSERT INTO raw_provao__questao VALUES(?,?)",(x["id"],"synthetic z2 w0"))
            scope,fields,formula=M.check_c251_25_payload(x)
            self.assertEqual(scope,"formula_visual_qa_focal")
            self.assertEqual(M.check_c251_25_evidencia(db,x,fields,formula),(norm,ins))
            bad=copy.deepcopy(x);bad["insercoes_visuais_literal"][0]["nativo_ausente"]=False
            with self.assertRaisesRegex(M.Refusa,"c251_25_insercao_vinculo"):M.check_c251_25_evidencia(db,bad,fields,formula)
            db.execute("UPDATE raw_provao__questao SET texto=texto||' synthetic F(z)' WHERE id=?",(x["id"],))
            with self.assertRaisesRegex(M.Refusa,"c251_25_insercao_presente_nativo"):M.check_c251_25_evidencia(db,x,fields,formula)
            alts=[{"rotulo":l,"texto":"synthetic value "+l} for l in "ABCDE"]
            ins2=[{"campo":"alternativa_"+a["rotulo"],"local":"opcao_"+a["rotulo"],
                   "visual":a["texto"],"nativo_ausente":True} for a in alts]
            x=item(17,[para("synthetic z² w₀"),para()],fig(1,"synthetic label"),alts,norm,ins2)
            blank="synthetic z2 w0\n"+"".join("("+l+")\t\n" for l in "ABCDE")
            self.assertEqual(M.native_options_empty(blank),1)
            db.execute("INSERT INTO raw_provao__questao VALUES(?,?)",(x["id"],blank))
            scope,fields,formula=M.check_c251_25_payload(x)
            self.assertEqual(scope,"diagrama_e_opcoes_visuais_literais")
            self.assertEqual(M.check_c251_25_evidencia(db,x,fields,formula),(norm,ins2))
            bad=copy.deepcopy(x);bad["insercoes_visuais_literal"][4]["visual"]="other"
            with self.assertRaisesRegex(M.Refusa,"c251_25_insercao_vinculo"):M.check_c251_25_evidencia(db,bad,fields,formula)
            db.execute("UPDATE raw_provao__questao SET texto=texto||'native option' WHERE id=?",(x["id"],))
            with self.assertRaisesRegex(M.Refusa,"c251_25_opcoes_nativas_presentes"):M.check_c251_25_evidencia(db,x,fields,formula)
        finally:db.close()

    def test_enem_final_disjunction_and_meta_only_synthetic(self):
        sizes=((5,5),(11,23),(12,29),(15,15),(15,18),(15,30),(2,94))
        def fixture(which):
            aa=[]
            for i,(g,r) in enumerate(sizes):
                aa.append({"schema":"prepara-enem-v23-acessibilidade-textual-candidatas-mt/1",
                    "ocorrencias":[{"id":f"enem-synthetic-{i}-go-{j}"} for j in range(g)],
                    "retidas_na_triagem_nova":[{"id":f"enem-synthetic-{i}-ret-{j}"} for j in range(r)]})
            if which=="new_old":aa[6]["ocorrencias"][0]["id"]=aa[0]["retidas_na_triagem_nova"][0]["id"]
            if which=="old_overlap":aa[1]["retidas_na_triagem_nova"][0]["id"]=aa[0]["retidas_na_triagem_nova"][0]["id"]
            if which=="internal":aa[6]["retidas_na_triagem_nova"][0]["id"]=aa[6]["ocorrencias"][0]["id"]
            for j,v in enumerate(aa[6]["retidas_na_triagem_nova"]):
                v.update(triagem="somente_metadados_sem_abrir_recorte" if j<71 else "recorte_privado_visual_sem_transcricao",
                         estado="retida_triagem_nova_sem_transcricao",transcrita=False)
            if which=="metadata_promoted":aa[6]["retidas_na_triagem_nova"][0]["triagem"]="recorte_privado_visual_sem_transcricao"
            if which=="retida_transcrita":aa[6]["retidas_na_triagem_nova"][0]["transcrita"]=True
            ab=[M.serial(o).encode() for o in aa[:6]];hs=[M.sha(b) for b in ab]
            old=tuple((hs[i],*sizes[i]) for i in range(6));aa[6]["lote"]=7
            aa[6]["base"]={"lote%d_sha256"%(i+1):h for i,h in enumerate(hs)}
            aa[6]["controles"]={"triadas":96,"candidatas_literais":2,"retidas_nesta_triagem":94,
                "anterior_exclusao_73_candidatas_120_retidas":193,"intersecao_com_anteriores":0,
                "reservas":0,"contextos_adicionais":0,"triadas_visual":25,"triadas_somente_metadados":71,
                "retidas_visual":23,"retidas_somente_metadados":71,"restantes_metadata_nao_triadas":0}
            if which=="base":aa[6]["base"]["lote1_sha256"]="0"*64
            ab.append(M.serial(aa[6]).encode());hs.append(M.sha(ab[-1]))
            dq={"anterior":[{"sha256":h,"go":g,"retidas":r} for h,g,r in old],"ids_anteriores_unicos":193,
                "go_anteriores":73,"retidas_anteriores":120,"ids_novos_unicos":96,"candidatas_novas":2,
                "retidas_novas":94,"intersecao":1 if which=="ledger" else 0,
                "retidas_visual_declarado_autor":23,"retidas_somente_metadados_declarado_autor":71}
            qb=M.serial({"disjuncao":dq,"rows":[{"id":x["id"]} for x in aa[6]["ocorrencias"]]}).encode()
            batches=[(b"synthetic early"+str(i).encode(),[ab[i]]) for i in range(6)]+[(qb,[ab[-1]])]
            return batches,dict(lote=M.sha(qb),autor=hs[-1],anteriores=old,novo_c=2,novo_r=94,numero=7,prefix="qa10")
        for name,code in (("good",None),("new_old","qa10_disjuncao"),("old_overlap","qa10_anteriores_sobrepostos"),
                          ("internal","qa10_triagem_particao"),("ledger","qa10_ledger_disjuncao"),
                          ("base","qa10_autor_disjuncao"),("metadata_promoted","qa10_triagem_visual_meta"),
                          ("retida_transcrita","qa10_triagem_visual_meta")):
            b,kw=fixture(name)
            if code is None:
                M.verificar_disjuncao_enem_final(b,**kw)
                with self.assertRaisesRegex(M.Refusa,"qa10_autores_anteriores"):M.verificar_disjuncao_enem_final(b[1:],**kw)
            else:
                with self.assertRaisesRegex(M.Refusa,code):M.verificar_disjuncao_enem_final(b,**kw)

    def test_generation131_all_three_batches_and_exact_previous_synthetic(self):
        qas=[b"synthetic qa"+str(i).encode() for i in range(10)];hs=[M.sha(b) for b in qas];prior="d"*64
        batches=[(b,[]) for b in qas]
        const={"LOTE"+str(i+1):h for i,h in enumerate(hs)}
        const.update({"LOTES_131":set(hs),"LOTES_102":set(hs[:7]),"ACESSIBILIDADE_102_SHA":prior})
        with patch.multiple(M,**const),patch.object(M,"abrir_base",side_effect=AssertionError("no base read")):
            M.validar_geracao_cli(batches,prior)
            for bad in (None,"0"*64):
                with self.assertRaisesRegex(M.Refusa,"geracao131_requer_anterior102"):M.validar_geracao_cli(batches,bad)
            for partial in (batches[:7]+batches[8:],batches[:8]+batches[9:],batches[:-1],batches[1:],batches+[batches[-1]]):
                with self.assertRaisesRegex(M.Refusa,"geracao131_requer_anterior102"):M.validar_geracao_cli(partial,prior)
                with self.assertRaisesRegex(M.Refusa,"geracao131_requer_10_lotes"):M.build_ram(None,partial)


    def test_pv158_exact_inline_and_visual_options_synthetic(self):
        import copy
        book=M.C012_23_CADERNO
        def paragraph(t):return {"tipo":"paragrafo","texto":t}
        def item(n,blocks,fig=None,alts=None,ins=None):
            return {"id":book+"-q%02d"%n,"caderno_id":book,"posicao":n,
                "estrutura":{"blocos_enunciado":blocks,"alternativas":alts or [{"rotulo":a,"texto":"synthetic "+a} for a in "ABCDE"],"figura":fig},
                "normalizacoes_visuais":[],"insercoes_visuais_literal":ins or [],
                "modo":"notacao_visual_conferida" if ins else "texto_nativo_cotejado_visual"}
        labels=["label "+str(i) for i in range(12)]
        fig={"tipo":"diagrama","descricao":"; ".join(labels),"inserir_apos_bloco":1,
             "origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":labels}
        ins=[{"campo":"enunciado","local":"bloco_2_inline","visual":"√7","nativo_ausente":True}]
        x=item(1,[paragraph("synthetic first"),paragraph("synthetic fragment √7 suffix")],fig,ins=ins)
        db=sqlite3.connect(":memory:")
        try:
            db.execute("CREATE TABLE raw_provao__questao(id TEXT PRIMARY KEY,texto TEXT)")
            db.execute("INSERT INTO raw_provao__questao VALUES(?,?)",(x["id"],"synthetic fragment \n suffix"))
            scope,fields,table=M.check_pv_158_payload(x,book);self.assertEqual(scope,"diagrama_e_formula_inline_visual")
            self.assertEqual(M.check_pv_158_evidencia(db,x,book,fields,table),([],ins))
            bad=copy.deepcopy(x);bad["estrutura"]["blocos_enunciado"][1]["texto"]="unrelated √7 fragment"
            _,fields2,table=M.check_pv_158_payload(bad,book)
            with self.assertRaisesRegex(M.Refusa,"pv158_inline_contexto"):M.check_pv_158_evidencia(db,bad,book,fields2,table)
            db.execute("UPDATE raw_provao__questao SET texto=texto||' √7' WHERE id=?",(x["id"],))
            with self.assertRaisesRegex(M.Refusa,"pv158_insercao_presente_nativo"):M.check_pv_158_evidencia(db,x,book,fields,table)
            alts=[{"rotulo":a,"texto":"synthetic visual "+a} for a in "ABCDE"]
            ins=[{"campo":"alternativa_"+a["rotulo"],"local":"opcao_"+a["rotulo"],"visual":a["texto"],"nativo_ausente":True} for a in alts]
            t={"tipo":"tabela_textual","cabecalhos":["h1","h2"],"linhas":[["a","b"],["c","d"]]}
            x=item(9,[paragraph("synthetic"),t,paragraph("synthetic prompt")],alts=alts,ins=ins)
            db.execute("INSERT INTO raw_provao__questao VALUES(?,?)",(x["id"],"synthetic\n"+"".join("("+a+")\t\n" for a in "ABCDE")))
            scope,fields,table=M.check_pv_158_payload(x,book);self.assertEqual(scope,"tabela_e_opcoes_visuais_literais")
            self.assertEqual(M.check_pv_158_evidencia(db,x,book,fields,table),([],ins))
            db.execute("UPDATE raw_provao__questao SET texto=texto||'native option text' WHERE id=?",(x["id"],))
            with self.assertRaisesRegex(M.Refusa,"pv158_opcoes_nativas_presentes"):M.check_pv_158_evidencia(db,x,book,fields,table)
        finally:db.close()

    def test_pv158_diagram_and_two_table_origins_synthetic(self):
        import copy
        book=M.C151_25_CADERNO
        def para(t="synthetic"):return {"tipo":"paragrafo","texto":t}
        def fig():return {"tipo":"diagrama","descricao":"synthetic graphic","inserir_apos_bloco":1,
            "origem":"recorte_visual_original_conferido","rotulos_nativos_incorporados":[]}
        def item(n,blocks,ins=None):
            return {"id":book+"-q%02d"%n,"caderno_id":book,"posicao":n,
                "estrutura":{"blocos_enunciado":blocks,"alternativas":[{"rotulo":a,"texto":"synthetic "+a} for a in "ABCDE"],"figura":fig()},
                "normalizacoes_visuais":[],"insercoes_visuais_literal":ins or [],
                "modo":"notacao_visual_conferida" if ins else "texto_nativo_cotejado_visual"}
        table={"tipo":"tabela_textual","cabecalhos":["alpha","beta"],"linhas":[["row "+str(i),"value "+str(i)] for i in range(4)]}
        x=item(6,[para(),para(),table,para()])
        self.assertEqual(M.check_pv_158_payload(x,book)[0],"diagrama_e_tabela_textual")
        bad=copy.deepcopy(x);bad["estrutura"]["figura"]["inserir_apos_bloco"]=2
        with self.assertRaisesRegex(M.Refusa,"pv158_figura_pos"):M.check_pv_158_payload(bad,book)
        table={"tipo":"tabela_textual","cabecalhos":["literal heading A","literal heading B"],
               "linhas":[["row "+str(i),"value "+str(i)] for i in range(7)],"origem":"literal_visual_sem_texto_nativo"}
        literal="\n".join(" | ".join(r) for r in [table["cabecalhos"]]+table["linhas"])
        ins=[{"campo":"enunciado","local":"bloco_2_tabela","visual":literal,"nativo_ausente":True}]
        x=item(13,[para(),table,para()],ins)
        db=sqlite3.connect(":memory:")
        try:
            db.execute("CREATE TABLE raw_provao__questao(id TEXT PRIMARY KEY,texto TEXT)")
            db.execute("INSERT INTO raw_provao__questao VALUES(?,?)",(x["id"],"synthetic native"))
            scope,fields,visual=M.check_pv_158_payload(x,book);self.assertEqual(scope,"diagrama_e_tabela_visual_literal")
            self.assertEqual(M.check_pv_158_evidencia(db,x,book,fields,visual),([],ins))
            bad=copy.deepcopy(x);bad["estrutura"]["blocos_enunciado"][1]["origem"]="native"
            with self.assertRaisesRegex(M.Refusa,"pv158_tabela_origem"):M.check_pv_158_payload(bad,book)
            bad=copy.deepcopy(x);bad["insercoes_visuais_literal"][0]["visual"]="invented"
            with self.assertRaisesRegex(M.Refusa,"pv158_insercao_vinculo"):M.check_pv_158_evidencia(db,bad,book,fields,visual)
            db.execute("UPDATE raw_provao__questao SET texto=texto||' literal heading A' WHERE id=?",(x["id"],))
            with self.assertRaisesRegex(M.Refusa,"pv158_tabela_header_nativo"):M.check_pv_158_evidencia(db,x,book,fields,visual)
        finally:db.close()

    def test_generation158_two_batches_and_exact_predecessor_synthetic(self):
        qas=[b"synthetic qa"+str(i).encode() for i in range(12)];hs=[M.sha(b) for b in qas];prior="d"*64
        batches=[(b,[]) for b in qas];const={"LOTE"+str(i+1):h for i,h in enumerate(hs)}
        const.update({"LOTES_158":set(hs),"LOTES_131":set(hs[:10]),"ACESSIBILIDADE_131_SHA":prior})
        with patch.multiple(M,**const),patch.object(M,"abrir_base",side_effect=AssertionError("no base read")):
            M.validar_geracao_cli(batches,prior)
            for bad in (None,"0"*64):
                with self.assertRaisesRegex(M.Refusa,"geracao158_requer_anterior131"):M.validar_geracao_cli(batches,bad)
            for part in (batches[:10]+batches[11:],batches[:-1],batches[1:],batches+[batches[-1]]):
                with self.assertRaisesRegex(M.Refusa,"geracao158_requer_anterior131"):M.validar_geracao_cli(part,prior)
                with self.assertRaisesRegex(M.Refusa,"geracao158_requer_12_lotes"):M.build_ram(None,part)

if __name__=="__main__":unittest.main()
