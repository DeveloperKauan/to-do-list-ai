#!/usr/bin/env python3
"""Testes sintéticos offline de guarda. Nenhum PDF, pino, questão real ou dado privado.
Uso: PREPARA_SIDECAR_SCRIPT=/path/materializador.py python -B test_sidecar_guards.py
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
def load_module():
    path=pathlib.Path(os.environ.get("PREPARA_SIDECAR_SCRIPT",
        str(pathlib.Path(__file__).with_name("materializar_acessibilidade.py"))))
    spec=importlib.util.spec_from_file_location("sidecar",path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module
M=load_module()

class GuardTests(unittest.TestCase):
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
                    with self.assertRaisesRegex(M.Refusa,"lotes_args"):M.preflight_cli(ns([[q,a],[q,a],[q,a],[q,a]]))
                    git=root/".git";git.mkdir();(git/"HEAD").write_text("synthetic")
                    with self.assertRaisesRegex(M.Refusa,"destino_git"):M.preflight_cli(ns([[q,a]],out))
                self.assertFalse(out.exists())
            # Unknown argument must not echo operator paths or a traceback.
            script=pathlib.Path(os.environ.get("PREPARA_SIDECAR_SCRIPT",
                str(pathlib.Path(__file__).with_name("materializar_acessibilidade.py"))))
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

if __name__=="__main__":unittest.main()
