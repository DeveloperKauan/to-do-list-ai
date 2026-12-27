"""Fixture sintética das duas extensões documentais; nenhum corpus ou rede."""
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from export_d1_sql_min import export_sqlite

BASE = Path(__file__).resolve().parent
TRI = ("tri_item_parametro_documental", "tri_item_exclusao_documental")
REDACAO = ("propostas_redacao", "criterios_redacao_consulta")

class TestExportMetadata(unittest.TestCase):
    def montar(self, path, *, tri=True, redacao=True):
        c = sqlite3.connect(path)
        c.executescript((BASE/"schema.sql").read_text())
        c.execute("INSERT INTO provas(id,exame,edicao,nominal_caderno) VALUES('p','ENEM',2099,2)")
        for q,n in (("q1",1),("q2",2)):
            c.execute("INSERT INTO questoes(id,prova_id,posicao,estado_origem,tipo_representacao,autoridade_json) VALUES(?,'p',?,'HOLD','META_HOLD','{}')",(q,n))
        if tri:
            c.executescript((BASE/"schema_tri_documental.sql").read_text())
            c.execute("INSERT INTO tri_item_parametro_documental VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                      ("q1",10001,30001,1,None,"H-FIX","1.234500","-0.2000","0.100000","a"*64,"b"*64,"c"*40))
            c.execute("INSERT INTO tri_item_exclusao_documental VALUES(?,?,?,?,?,?,?,?,?,?)",
                      ("q2",10002,30001,2,None,1,0,"a"*64,"b"*64,"c"*40))
        if redacao:
            c.executescript((BASE/"schema_redacao_documental.sql").read_text())
            c.execute("""INSERT INTO propostas_redacao
                (id,exame,edicao,ano_aplicacao,dia,aplicacao,tema_resumo,estado,fonte_json,catalogo_sha256)
                VALUES('r','ENEM',2099,2099,1,'fixture','Tema sintético',
                'TEMA_RESUMIDO_FONTE_OFICIAL_SEM_COLETANEA','{"fixture":true}',?)""",("d"*64,))
            c.execute("""INSERT INTO criterios_redacao_consulta
                (exame,edicao_referencia,fonte,formato,limite,catalogo_sha256)
                VALUES('ENEM',2099,'Fixture','Prática sintética','Sem correção',?)""",("d"*64,))
        c.commit()
        c.close()

    def test_exporta_extensoes_opcionais_preserva_texto_decimal_e_fk(self):
        for tri,redacao in ((True,True),(True,False),(False,True),(False,False)):
            with self.subTest(tri=tri,redacao=redacao), TemporaryDirectory() as tmp:
                src=Path(tmp)/"source.sqlite"
                dst=Path(tmp)/"export.sql"
                self.montar(src,tri=tri,redacao=redacao)
                antes=src.read_bytes()
                counts,media,historical=export_sqlite(src,dst)
                self.assertEqual(src.read_bytes(),antes)
                self.assertEqual((media,historical),(0,0))
                self.assertEqual(counts["questoes"],2)
                self.assertEqual(dst.stat().st_mode & 0o777,0o600)
                with sqlite3.connect(":memory:") as c:
                    c.execute("PRAGMA foreign_keys=ON")
                    c.executescript(dst.read_text())
                    self.assertEqual(c.execute("PRAGMA foreign_key_check").fetchall(),[])
                    self.assertEqual(c.execute("PRAGMA integrity_check").fetchone(),("ok",))
                    for nomes,presente in ((TRI,tri),(REDACAO,redacao)):
                        for nome in nomes:
                            self.assertEqual(nome in counts,presente)
                            if presente:
                                self.assertEqual(counts[nome],1)
                                self.assertEqual(c.execute("SELECT count(*) FROM "+nome).fetchone(),(1,))
                    if tri:
                        self.assertEqual(c.execute("""SELECT nu_param_a_original,nu_param_b_original,
                            nu_param_c_original,typeof(nu_param_a_original) FROM tri_item_parametro_documental""").fetchone(),
                            ("1.234500","-0.2000","0.100000","text"))
                        self.assertEqual(c.execute("SELECT in_item_aban FROM tri_item_exclusao_documental").fetchone(),(1,))
                    if redacao:
                        self.assertEqual(c.execute("""SELECT publicado,correcao_habilitada,pontuacao_habilitada,
                            treino_habilitado FROM propostas_redacao""").fetchone(),(0,0,0,0))
                        self.assertEqual(c.execute("""SELECT publicado,correcao_habilitada,pontuacao_habilitada
                            FROM criterios_redacao_consulta""").fetchone(),(0,0,0))

    def test_coluna_inesperada_gate_e_fk_recusam_sem_criar_export(self):
        alteracoes=(
            ("ALTER TABLE propostas_redacao ADD COLUMN identificador_pessoal TEXT", "Unexpected documentary metadata columns"),
            ("PRAGMA ignore_check_constraints=ON; UPDATE criterios_redacao_consulta SET publicado=1", "gates not zero"),
            ("PRAGMA foreign_keys=OFF; DELETE FROM questoes WHERE id='q1'", "FK integrity failed"),
        )
        for alteracao,erro in alteracoes:
            with self.subTest(erro=erro), TemporaryDirectory() as tmp:
                src=Path(tmp)/"source.sqlite"
                dst=Path(tmp)/"export.sql"
                self.montar(src)
                with sqlite3.connect(src) as c:
                    c.executescript(alteracao)
                with self.assertRaisesRegex(ValueError,erro):
                    export_sqlite(src,dst)
                self.assertFalse(dst.exists())

if __name__ == "__main__":
    unittest.main()
