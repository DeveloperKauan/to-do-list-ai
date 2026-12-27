"""Teste sintético da migração de mídia privada. Nenhum material de prova."""
import sqlite3,hashlib,unittest
from pathlib import Path
BASE=Path(__file__).resolve().parent
class TestImagens(unittest.TestCase):
    def test_midia_privada(self):
        c=sqlite3.connect(':memory:')
        c.executescript((BASE/'schema.sql').read_text())
        c.executescript((BASE/'schema_imagens.sql').read_text())
        c.execute("INSERT INTO provas(id,exame,edicao,nominal_caderno) VALUES('p','FICTICIO',0,2)")
        c.executemany("INSERT INTO questoes(id,prova_id,posicao,estado_origem,tipo_representacao,autoridade_json) VALUES(?,'p',?,'META','META_HOLD','{}')",[('q1',1),('q2',2)])
        c.execute("INSERT INTO alineas(id,questao_id,rotulo,solucao,autoridade_json) VALUES('a','q1','a','Solução sintética','{}')")
        b=b'synthetic fixture bytes'; h=hashlib.sha256(b).hexdigest()
        def insert(i,q,t,m,a=None,n=None,pub=0):
            c.execute("INSERT INTO imagens(id,questao_id,alinea_id,tipo,mime,sha256,tamanho_bytes,dados,origem_json,publicado) VALUES(?,?,?,?,?,?,?,?,?,?)",
                      (i,q,a,t,m,h,n or len(b),b,'{}',pub))
        insert('i1','q1','SVG_AUTORAL_RESOLUCAO','image/svg+xml','a')
        for args in [
            ('bad','q2','SVG_AUTORAL_RESOLUCAO','image/svg+xml','a'),
            ('bad','q2','FIGURA_PARCIAL_PRIVADA','image/png','a'),
            ('bad','q2','FIGURA_PARCIAL_PRIVADA','image/jpeg'),
            ('bad','q2','ENUNCIADO_RASTER_PRIVADO','image/png',None,len(b)+1),
            ('bad','q2','ENUNCIADO_RASTER_PRIVADO','image/png',None,len(b),1),
            ('bad','q2','SVG_AUTORAL_RESOLUCAO','image/png','a')]:
            with self.assertRaises(sqlite3.IntegrityError):insert(*args)
        insert('i2','q2','ENUNCIADO_RASTER_PRIVADO','image/png')
        self.assertEqual(c.execute('SELECT count(*) FROM imagens').fetchone()[0],2)
        self.assertEqual(c.execute('PRAGMA foreign_key_check').fetchall(),[])
        c.close()
if __name__=='__main__':unittest.main()
