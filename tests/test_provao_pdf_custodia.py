"""Testes de custódia de localizadores; PDFs inteiramente sintéticos em memória."""
from copy import deepcopy
import contextlib
import io
import json
import os
from pathlib import Path
import stat
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import pymupdf as fitz

from pesquisa import provao_pdf_custodia as c


CID = "provao-sp-2023-seed2303-serie1-segunda-v1-d1-c011"
GID = CID + "-ctx-02-03"


def dados_base():
    return {"schema": "prepara.provao.consulta.v1", "prova": "Provão Paulista Seriado",
            "edicao": 2023, "edital": "SEED2303", "cadernos": {
                CID: {"serie": 1, "dia": 1, "aplicacao": "reaplicacao", "versao": 1,
                      "codigo": "011", "paginas_pdf": 3, "posicoes_fisicas": 48,
                      "referencias_documentais": 47}},
            "referencias": [
                {"id": f"{CID}-q{q:02}", "caderno_id": CID, "posicao_publica": q,
                 "pagina_fisica": 1 if q in (1, 2, 4) else 3,
                 "grupos_contexto_ids": [GID] if q in (2, 3) else []}
                for q in range(1, 48)],
            "grupos_contexto": {
                GID: {"caderno_id": CID, "pagina_fisica_inicio": 1,
                      "referencias_ids": [CID + "-q02", CID + "-q03"]}},
            "posicoes_excluidas": [{"caderno_id": CID, "posicao_publica": 48,
                                    "motivo_documental": "cautela_editorial_analito_divergente_nao_anulacao"}]}


def pdfs():
    with fitz.open() as doc:
        p = doc.new_page(width=400, height=600)
        p.set_cropbox(fitz.Rect(10, 20, 390, 580))
        p.set_rotation(90)
        p.insert_text((20, 30), "QUESTÃO 01")
        p.insert_text((20, 80), "QUESTAO 02")
        p.insert_text((20, 130), "Exemplo: questao 04")
        p.insert_text((20, 180), "QUESTÃO 48")
        p = doc.new_page(width=400, height=600)
        p.insert_text((20, 30), "QUESTÃO 02")
        p.insert_text((20, 80), "QUESTÃO 03")
        p = doc.new_page(width=400, height=600)
        pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 8, 8), 0)
        pix.clear_with(200)
        p.insert_image(fitz.Rect(20, 20, 80, 80), pixmap=pix)
        prova = doc.tobytes()
    with fitz.open() as doc:
        p = doc.new_page()
        p.insert_text((20, 20), "SEGREDO-FOLHA-SINTETICA")
        folha = doc.tobytes()
    return prova, folha


def ret(pag=1, rect=None, papel="questao", gid=None):
    v = {"pagina": pag, "retangulo": rect or [10, 10, 100, 90], "papel": papel}
    if gid:
        v["grupo_id"] = gid
    return v


class CustodiaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.prova, cls.folha = pdfs()

    def setUp(self):
        self.base = dados_base()
        self.b = c.canonico(self.base)
        self.recibo = {"schema": c.RECIBO, "caderno_id": CID,
                       "base_sha256": c.sha(self.b), "prova_sha256": c.sha(self.prova),
                       "folha_sha256": c.sha(self.folha), "origem": "titular_fornecida",
                       "identidade_par": "conferida_documentalmente", "natureza_folha": "nao_confirmada",
                       "reservas_conhecidas": []}

    def inventario(self):
        return c.inventariar(self.b, self.prova, self.folha, self.recibo)

    def atualizar_base(self):
        self.b = c.canonico(self.base)
        self.recibo["base_sha256"] = c.sha(self.b)

    def localizador(self, q=1, locs=None, leitura="texto_conferido", visual="sem_figura_confirmada"):
        return {"id": f"{CID}-q{q:02}", "decisao": "localizadores_confirmados",
                "musica": "ausencia_confirmada", "seguranca": "sem_reserva_confirmada",
                "leitura": leitura, "visual": visual, "recortes_prova": locs or [ret()],
                "linha_folha": {"pagina": 1, "retangulo": [10, 10, 90, 25]}}

    def aplicar(self, inv, itens):
        return c.aplicar_revisao(inv, {"schema": c.REVISAO,
                                      "inventario_sha256": inv["inventario_sha256"], "itens": itens})

    def test_detector_nao_e_recorte(self):
        inv = self.inventario()
        self.assertEqual(inv["identidade"]["codigo"], "011")
        self.assertEqual(inv["identidade"]["aplicacao"], "reaplicacao")
        a, b, d, e = inv["referencias"][:4]
        self.assertEqual([x["detector"] for x in (a, b, d, e)],
                         ["candidato_na_pagina", "ambiguo", "pagina_divergente", "ausente"])
        self.assertEqual(a["cabecalhos_candidatos"][0]["pagina"], 1)
        self.assertTrue(all(r["localizadores"] is None for r in inv["referencias"]))
        self.assertEqual(len(inv["referencias"]), 47)
        self.assertEqual(inv["exclusoes"], [{"posicao": 48,
                         "motivo": "cautela_editorial_analito_divergente_nao_anulacao"}])
        self.assertTrue(all(v is False for v in inv["gates"].values()))
        s = c.canonico(inv)
        self.assertNotIn(b"SEGREDO-FOLHA-SINTETICA", s)
        self.assertNotIn(b"Exemplo:", s)
        self.assertNotIn(b"QUESTAO", s)

    def test_geometria_rotacao_crop_e_raster(self):
        p1, _, p3 = self.inventario()["paginas_prova"]
        self.assertEqual(p1["rotacao"], 90)
        self.assertEqual(p1["cropbox"], [10, 20, 390, 580])
        self.assertEqual(p1["frame"], [0, 0, 380, 560])
        self.assertEqual(p1["mediabox"], [0, 0, 400, 600])
        self.assertFalse(p3["texto_nativo_detectado"])
        self.assertTrue(p3["imagem_pdf_indicada"])
        self.assertEqual(self.inventario()["coordenadas"], c.COORD)

    def test_pareamento_exato_e_hash(self):
        errado = dict(self.recibo, prova_sha256=c.sha(self.folha))
        with self.assertRaises(c.CustodiaError):
            c.inventariar(self.b, self.prova, self.folha, errado)
        with self.assertRaises(c.CustodiaError):
            c.inventariar(self.b, self.folha, self.prova, self.recibo)
        errado = dict(self.recibo, folha_sha256=c.sha(self.prova))
        with self.assertRaises(c.CustodiaError):
            c.inventariar(self.b, self.prova, self.prova, errado)
        for alteracao in [{"identidade_par": "suposta"}, {"gabarito": "X"},
                          {"natureza_folha": "oficial_automatico"}, {"caderno_id": CID[:-3] + "009"}]:
            with self.subTest(alt=alteracao), self.assertRaises(c.CustodiaError):
                c.inventariar(self.b, self.prova, self.folha, dict(self.recibo, **alteracao))

    def test_paginas_e_cobertura(self):
        self.base["cadernos"][CID]["paginas_pdf"] = 4
        self.atualizar_base()
        with self.assertRaises(c.CustodiaError):
            self.inventario()
        self.base = dados_base()
        self.base["referencias"].append(deepcopy(self.base["referencias"][0]))
        self.atualizar_base()
        with self.assertRaises(c.CustodiaError):
            self.inventario()

    def test_revisao_copia_sem_gabarito_e_sem_ativar(self):
        inv = self.inventario()
        rv = self.aplicar(inv, [self.localizador()])
        self.assertEqual(inv["referencias"][0]["revisao"], "pendente")
        self.assertEqual(rv["referencias"][0]["revisao"], "localizadores_confirmados")
        loc = rv["referencias"][0]["localizadores"]
        self.assertEqual(loc["recortes_prova"], [ret()])
        self.assertEqual(loc["direitos"], "pendentes")
        self.assertEqual(set(loc["linha_folha"]), {"pagina", "retangulo"})
        self.assertEqual(rv["gates"], c.GATES)
        self.assertNotIn(b"SEGREDO-FOLHA-SINTETICA", c.canonico(rv))
        self.assertEqual(rv["recibo"]["natureza_folha"], "nao_confirmada")

    def test_contexto_e_duplicata_manual(self):
        inv = self.inventario()
        self.assertRaises(c.CustodiaError, self.aplicar, inv, [self.localizador(q=2)])
        self.assertRaises(c.CustodiaError, self.aplicar, inv,
                         [self.localizador(q=2, locs=[ret(), ret(pag=2, papel="contexto", gid=GID)])])
        self.assertRaises(c.CustodiaError, self.aplicar, inv,
                         [self.localizador(q=2, locs=[ret(), ret(papel="contexto", gid=GID + "x")])])
        rv = self.aplicar(inv, [self.localizador(q=2, locs=[ret(), ret(papel="contexto", gid=GID)])])
        self.assertEqual(rv["referencias"][1]["detector"], "ambiguo")
        self.assertEqual(rv["referencias"][1]["revisao"], "localizadores_confirmados")
        self.assertRaises(c.CustodiaError, self.aplicar, inv, [self.localizador()] * 2)
        self.assertRaises(c.CustodiaError, self.aplicar, inv,
                         [self.localizador(locs=[ret(), ret()])])

    def test_raster_e_figura_explicitamente_conferidos(self):
        inv = self.inventario()
        locs = [ret(pag=3), ret(papel="contexto", gid=GID), ret(pag=3, papel="figura")]
        self.assertRaises(c.CustodiaError, self.aplicar, inv,
                         [self.localizador(q=3, locs=locs, visual="figura_presente")])
        self.assertRaises(c.CustodiaError, self.aplicar, inv,
                         [self.localizador(q=3, locs=locs[:-1], leitura="raster_conferido",
                                          visual="figura_presente")])
        rv = self.aplicar(inv, [self.localizador(q=3, locs=locs, leitura="raster_conferido",
                                                visual="figura_presente")])
        self.assertEqual(rv["referencias"][2]["localizadores"]["direitos"], "pendentes")
        self.assertEqual(rv["gates"], c.GATES)

    def test_reservas_sem_recorte_e_exclusao_intocada(self):
        inv = self.inventario()
        for motivo in ("musica_ou_duvida", "anulada_documentada", "editorial_ou_seguranca",
                       "ilegivel_ou_raster_pendente", "direitos_ou_fonte_pendente"):
            rv = {"id": CID + "-q01", "decisao": "reserva", "motivo": motivo}
            out = self.aplicar(inv, [rv])
            self.assertIsNone(out["referencias"][0]["localizadores"])
            self.assertRaises(c.CustodiaError, self.aplicar, inv, [dict(rv, recortes_prova=[ret()])])
        self.assertRaises(c.CustodiaError, self.aplicar, inv, [self.localizador(48)])
        for flag in ("musica", "seguranca"):
            rv = self.localizador()
            rv[flag] = "desconhecida"
            self.assertRaises(c.CustodiaError, self.aplicar, inv, [rv])

    def test_reserva_preexistente_tambem_suprime_detector(self):
        self.recibo["reservas_conhecidas"] = [{"posicao": 1, "motivo": "musica_ou_duvida"}]
        inv = self.inventario()
        r = inv["referencias"][0]
        self.assertEqual(r["detector"], "nao_aplicado_reserva")
        self.assertEqual(r["cabecalhos_candidatos"], [])
        self.assertIsNone(r["localizadores"])
        self.assertRaises(c.CustodiaError, self.aplicar, inv, [self.localizador()])
        self.assertRaises(c.CustodiaError, self.aplicar, inv,
                         [{"id": CID + "-q01", "decisao": "reserva", "motivo": "anulada_documentada"}])
        self.recibo["reservas_conhecidas"] = [{"posicao": 48, "motivo": "anulada_documentada"}]
        self.assertRaises(c.CustodiaError, self.inventario)

    def test_locadores_fisicos_invalidos(self):
        inv = self.inventario()
        for loc in (ret(0), ret(True), ret(4), ret(2), ret(rect=[0, 0, 390, 100]),
                    ret(rect=[10, 10, 10, 50]), ret(rect=[0, 0, 1, float("nan")])):
            with self.subTest(loc=loc), self.assertRaises(c.CustodiaError):
                self.aplicar(inv, [self.localizador(locs=[loc])])
        rv = self.localizador()
        rv["linha_folha"]["pagina"] = 2
        self.assertRaises(c.CustodiaError, self.aplicar, inv, [rv])
        rv["linha_folha"] = {"pagina": 1, "retangulo": [1, 1, 2, 2], "alternativa": "X"}
        self.assertRaises(c.CustodiaError, self.aplicar, inv, [rv])

    def test_preimagem_e_revisao_nao_reaplicavel(self):
        inv = self.inventario()
        rv = {"schema": c.REVISAO, "inventario_sha256": "f" * 64, "itens": []}
        self.assertRaises(c.CustodiaError, c.aplicar_revisao, inv, rv)
        self.assertRaises(c.CustodiaError, self.aplicar, self.aplicar(inv, []), [])
        adulterado = deepcopy(inv)
        adulterado["gates"]["pontuavel"] = True
        self.assertRaises(c.CustodiaError, self.aplicar, adulterado, [])
        adulterado = deepcopy(inv)
        adulterado["referencias"][0]["pagina_documental"] = 2
        self.assertRaises(c.CustodiaError, self.aplicar, adulterado, [])

    def test_geometria_global_distinta_entre_ids(self):
        inv = self.inventario()
        a, b = self.localizador(), self.localizador(q=4)
        b["linha_folha"]["retangulo"] = [10, 35, 90, 50]
        # A mesma geometria, mesmo com floats, não serve duas questões.
        b["recortes_prova"][0]["retangulo"] = [10.0, 10.0, 100.0, 90.0]
        self.assertRaises(c.CustodiaError, self.aplicar, inv, [a, b])
        # Questões distintas, mas linha da folha repetida: continua inválido.
        b["recortes_prova"][0]["retangulo"] = [110, 10, 200, 90]
        b["linha_folha"]["retangulo"] = [10.0, 10.0, 90.0, 25.0]
        self.assertRaises(c.CustodiaError, self.aplicar, inv, [a, b])
        b["linha_folha"]["retangulo"] = [10, 35, 90, 50]
        out = self.aplicar(inv, [a, b])
        self.assertEqual(out["referencias"][3]["revisao"], "localizadores_confirmados")

    def test_geometria_contexto_figura_pode_ser_compartilhada(self):
        inv = self.inventario()
        contexto = ret(papel="contexto", gid=GID, rect=[20, 100, 200, 140])
        figura = ret(papel="figura", rect=[20, 140, 200, 200])
        a = self.localizador(2, locs=[ret(), contexto, figura], visual="figura_presente")
        b = self.localizador(3, locs=[ret(3), contexto, figura],
                             leitura="raster_conferido", visual="figura_presente")
        b["linha_folha"]["retangulo"] = [10, 35, 90, 50]
        out = self.aplicar(inv, [a, b])
        self.assertEqual(out["referencias"][1]["localizadores"]["recortes_prova"][1:],
                         out["referencias"][2]["localizadores"]["recortes_prova"][1:])
        self.assertEqual(out["gates"], c.GATES)

    def test_git_resposta_incerta_falha_fechado_ambiente_sanitizado(self):
        fake = SimpleNamespace(returncode=128, stdout=b"", stderr=b"fatal: dubious ownership")
        with patch.dict(os.environ, {"GIT_DIR": "/local-nao-usar"}), patch.object(
                c.subprocess, "run", return_value=fake) as run:
            self.assertRaises(c.CustodiaError, c._fora_checkout_real, Path("/tmp"))
            self.assertNotIn("GIT_DIR", run.call_args.kwargs["env"])
            self.assertEqual(run.call_args.kwargs["env"]["GIT_OPTIONAL_LOCKS"], "0")
        fake = SimpleNamespace(returncode=0, stdout=b".git\n", stderr=b"")
        with patch.object(c.subprocess, "run", return_value=fake):
            self.assertRaises(c.CustodiaError, c._fora_checkout_real, Path("/tmp"))
        fake = SimpleNamespace(returncode=128, stdout=b"", stderr=(
            b"fatal: not a git repository (or any of the parent directories): .git\n"))
        with patch.object(c.subprocess, "run", return_value=fake) as run:
            c._fora_checkout_real(Path("/tmp/teste"))
            self.assertEqual(run.call_count, 3)

    def test_json_estrito_pdf_falso(self):
        self.assertRaises(c.CustodiaError, c.json_exato, b'{"a":1,"a":2}')
        self.assertRaises(c.CustodiaError, c.json_exato, b'{"a":NaN}')
        errado = b"%PDF-falso"
        recibo = dict(self.recibo, prova_sha256=c.sha(errado))
        self.assertRaises(c.CustodiaError, c.inventariar, self.b, errado, self.folha, recibo)

    def test_definitividade_atestada_nao_abre_gates(self):
        self.recibo["natureza_folha"] = "definitiva_documentada"
        out = self.aplicar(self.inventario(), [self.localizador()])
        self.assertEqual(out["recibo"]["natureza_folha"], "definitiva_documentada")
        self.assertFalse(out["gates"]["pontuavel"])


@unittest.skipUnless(os.name == "posix", "Testes locais POSIX")
class FronteiraFilesystemTests(unittest.TestCase):
    """Somente diretórios temporários isolados de fixture; sem alterar workspace."""
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="provao-custodia-fixture-")
        self.addCleanup(self.tmp.cleanup)
        self.pai = Path(self.tmp.name).resolve()
        self.pai.chmod(0o700)

    def test_entrada_regular_limite_symlink_fifo_diretorio(self):
        r = self.pai / "regular"
        r.write_bytes(b"abc")
        self.assertEqual(c._ler(r, 3), b"abc")
        with self.assertRaises(c.CustodiaError):
            c._ler(r, 2)
        s = self.pai / "link"
        s.symlink_to(r)
        fifo = self.pai / "fila"
        os.mkfifo(fifo)
        for entrada in (s, fifo, self.pai):
            with self.subTest(entrada=entrada.name), self.assertRaises((OSError, c.CustodiaError)):
                c._ler(entrada, 50)
        sub = self.pai / "sub"
        sub.mkdir()
        (sub / "a").write_bytes(b"abc")
        ls = self.pai / "link-dir"
        ls.symlink_to(sub, target_is_directory=True)
        self.assertRaises(OSError, c._ler, ls / "a", 50)

    def test_saida_exclusiva_propria_sem_git_e_sem_links(self):
        alvo = self.pai / "inventario.json"
        c._guardar_privado(alvo, {"fixture": True})
        self.assertEqual(stat.S_IMODE(alvo.stat().st_mode), 0o600)
        self.assertEqual(alvo.read_bytes(), b'{"fixture":true}\n')
        self.assertRaises(FileExistsError, c._guardar_privado, alvo, {"fixture": False})
        self.assertEqual(alvo.read_bytes(), b'{"fixture":true}\n')
        self.assertRaises(c.CustodiaError, c._guardar_privado, "relativo.json", {})
        sub = self.pai / "publico"
        sub.mkdir(mode=0o755)
        sub.chmod(0o755)
        self.assertRaises(c.CustodiaError, c._guardar_privado, sub / "nao.json", {})
        self.assertFalse((sub / "nao.json").exists())
        l = self.pai / "link"
        l.symlink_to(alvo)
        self.assertRaises(OSError, c._guardar_privado, l, {})
        ls = self.pai / "link-dir"
        ls.symlink_to(sub, target_is_directory=True)
        self.assertRaises(OSError, c._guardar_privado, ls / "nao.json", {})

    def test_marcador_fixture_inerte_nao_mascara_checkout_ancestral(self):
        # Marcadores sintéticos apenas no diretório temporário deste teste.
        inerte = self.pai / "inerte"
        inerte.mkdir(mode=0o700)
        (inerte / ".git").mkdir()
        c._guardar_privado(inerte / "ok.json", {})
        repo = self.pai / "repo"
        env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull)
        subprocess.run(["git", "init", "--quiet", "--template=", str(repo)],
                       env=env, check=True, timeout=5, capture_output=True)
        interno = repo / "privado"
        interno.mkdir(mode=0o700)
        (interno / ".git").mkdir()
        self.assertRaises(c.CustodiaError, c._guardar_privado, interno / "nao.json", {})
        self.assertFalse((interno / "nao.json").exists())

    def test_cli_sintetico_com_saida_real_privada(self):
        prova, folha = pdfs()
        b = c.canonico(dados_base())
        recibo = dict(schema=c.RECIBO, caderno_id=CID, base_sha256=c.sha(b),
                      prova_sha256=c.sha(prova), folha_sha256=c.sha(folha),
                      origem="titular_fornecida", identidade_par="conferida_documentalmente",
                      natureza_folha="nao_confirmada", reservas_conhecidas=[])
        args = []
        for campo, bytes_ in (("base", b), ("prova", prova), ("folha", folha),
                              ("recibo", c.canonico(recibo))):
            caminho = self.pai / campo
            caminho.write_bytes(bytes_)
            args.extend(["--" + campo, str(caminho)])
        out = self.pai / "inv.json"
        args.extend(["--saida", str(out)])
        self.assertEqual(c.main(args), 0)
        inv = json.loads(out.read_bytes())
        self.assertEqual(len(inv["referencias"]), 47)
        self.assertEqual(inv["gates"], c.GATES)
        self.assertNotIn(b"SEGREDO-FOLHA-SINTETICA", out.read_bytes())
        self.assertEqual(stat.S_IMODE(out.stat().st_mode), 0o600)
        before = out.read_bytes()
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(c.main(args), 2)
        self.assertEqual(out.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
