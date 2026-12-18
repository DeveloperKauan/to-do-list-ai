"""Regressão apenas do verificador opcional, sem downloads ou dados privados."""
import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "pesquisa/tri/contraprova-2022.py"
SPEC = importlib.util.spec_from_file_location("tri_controle", SCRIPT)
TRI = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(TRI)


class Retrospectiva(unittest.TestCase):
    def test_duas_quadraturas_independentes_com_vetores_artificiais(self):
        p = [(1.3, -0.7, 0.2), (1.9, 0.5, 0.2)]
        grade = TRI.grade(40, 4)
        for v in ((1, 0), (0, 1), (0, 0), (1, 1)):
            self.assertAlmostEqual(TRI.eap(p, v, grade), TRI.eap(p, v, grade, em_log=True), places=12)
        self.assertNotAlmostEqual(TRI.eap(p, (1, 0), grade), TRI.eap(p, (0, 1), grade), places=3)

    def test_mascara_publica_e_exclusao_de_calculo_sao_distintas(self):
        chave = {i: "A" for i in range(136, 181)}
        chave[157] = "ANULADO"
        itens = [(i, "A", i in (141, 157)) for i in range(136, 181)]
        self.assertEqual(TRI.comparar_chave(chave, itens), 45)
        self.assertEqual(sum(i[2] for i in itens), 2)
        self.assertEqual(sum(v.startswith("ANULAD") for v in chave.values()), 1)

    def test_rejeita_fonte_nao_lacrada_sem_expor_caminho_ou_dados(self):
        with tempfile.TemporaryDirectory() as temp:
            p = Path(temp) / "sentinela-privada"
            p.write_bytes(b"sentinela-conteudo-ficticio")
            args = ["--regular", "--reaplicacao", "--itens", "--itens-inicial", "--dic-cad", "--constantes"]
            r = subprocess.run([sys.executable, str(SCRIPT), *(y for k in args for y in (k, str(p)))],
                               capture_output=True, text=True, check=False)
            self.assertNotEqual(r.returncode, 0)
            self.assertEqual(r.stdout, "")
            self.assertNotIn("sentinela", r.stderr)

    def test_filtro_caderno_exige_ordem_e_cobertura(self):
        cols = {
            "CO_POSICAO": range(180,135,-1), "TX_GABARITO": ["A"]*45, "IN_ITEM_ABAN": [0]*45,
            "NU_PARAM_A": [1.1]*45, "NU_PARAM_B": [0.1]*45, "NU_PARAM_C": [.2]*45, "CO_PROVA": [1]*45
        }
        self.assertEqual([r[0] for r in TRI.itens_caderno(cols,1)], list(range(136,181)))
        with self.assertRaises(ValueError):
            TRI.itens_caderno(cols,2)
        with self.assertRaises(ValueError):
            TRI.itens_caderno({**cols, "CO_POSICAO": [180]*45}, 1)
