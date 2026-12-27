"""Teste da migração privada de respostas. Dados sintéticos; sem gabarito real."""
import sqlite3,unittest
from pathlib import Path
BASE=Path(__file__).resolve().parent
OWN='RESPOSTA_MODELO_AUTORAL_GO'
PUB='GABARITO_PUBLICADO_FINALIDADE_NAO_CONFIRMADA'
class TestRespostas(unittest.TestCase):
    def test_sem_pontuacao_e_representacao(self):
        c=sqlite3.connect(':memory:')
        c.executescript((BASE/'schema.sql').read_text())
        c.executescript((BASE/'schema_respostas.sql').read_text())
        c.execute("INSERT INTO provas(id,exame,edicao,nominal_caderno) VALUES('p','FICTICIO',0,2)")
        c.execute("INSERT INTO questoes(id,prova_id,posicao,estado_origem,tipo_representacao,autoridade_json,prompt,solucao) VALUES('q1','p',1,'HOLD','FATUAL_HOLD','{}','Modelagem sintética','Resolução sintética')")
        c.execute("INSERT INTO questoes(id,prova_id,posicao,estado_origem,tipo_representacao,autoridade_json,solucao) VALUES('q2','p',2,'HOLD','PEDAGOGIA_HOLD_SEM_ENUNCIADO','{}','Apoio sintético')")
        c.execute("INSERT INTO alternativas VALUES('q1','A','Alternativa sintética')")
        def insert(q,t,r,op,letra='A',gate=0):
            c.execute("INSERT INTO respostas(questao_id,tipo,letra,representacao,fonte_sha256,opcoes_sha256,autoridade_json,pontuavel) VALUES(?,?,?,?,?,?,?,?)",(q,t,letra,r,'a'*64,op,'{}',gate))
        for args in [
            ('q1',PUB,'FATUAL_HOLD',None),
            ('q1',OWN,'FATUAL_HOLD',None),
            ('q1',OWN,'FATUAL_HOLD','b'*64,'B'),
            ('q1',OWN,'FATUAL_HOLD','b'*64,'A',1),
            ('q2',OWN,'FATUAL_HOLD','b'*64)]:
            with self.assertRaises(sqlite3.IntegrityError):insert(*args)
        insert('q1',OWN,'FATUAL_HOLD','b'*64)
        insert('q2',PUB,'PEDAGOGIA_HOLD_SEM_ENUNCIADO',None)
        c.execute("UPDATE questoes SET tipo_representacao='FATUAL_HOLD',prompt='Novo modelo' WHERE id='q2'")
        # Uma letra histórica não deve aparecer para a nova representação.
        self.assertEqual(c.execute("SELECT count(*) FROM respostas r JOIN questoes q ON q.id=r.questao_id WHERE r.representacao=q.tipo_representacao").fetchone()[0],1)
        self.assertEqual(c.execute("SELECT count(*) FROM respostas").fetchone()[0],2)
        self.assertEqual(c.execute("PRAGMA foreign_key_check").fetchall(),[])
        c.close()
if __name__=='__main__':unittest.main()
