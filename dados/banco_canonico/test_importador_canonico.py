"""Uma fixture sintética: validar esquema, filtros, promoção idempotente proibida, gates."""
import sqlite3
import unittest
from importador_canonico import DDL,materializar_rows,resumo

def row(n,kind,**changes):
    d={'id':f'EXEMPLO:1:{n}','exame':'EXEMPLO','edicao':2099,'ano_aplicacao':2099,'data_aplicacao':None,
       'fase':1,'dia':1,'caderno_id':'EXEMPLO:1','variante':'A','posicao':n,'nominal_caderno':5,
       'disciplina':'Exemplo','tema':'Fixture','habilidade':None,'estado_origem':'HOLD','tipo_representacao':kind,
       'autoridade':'fixture sem fonte real','prompt':None,'como_comecar':None,'dica1':None,'dica2':None,
       'solucao':None,'erro_comum':None,'opcoes':[],'alineas':[],'fontes':[]}
    d.update(changes);return d
def options():
    return [{'rotulo':k,'texto':f'Opção sintética {k}'} for k in 'ABCD']
class BancoTest(unittest.TestCase):
    def test_insert_filter_promotion_and_rejection(self):
        c=sqlite3.connect(':memory:')
        c.executescript(DDL)
        rows=[row(1,'FATUAL_HOLD',prompt='Modelo sintético.',solucao='Explicação sintética.',opcoes=options()),
              row(2,'META_HOLD'),row(3,'PEDAGOGIA_HOLD_SEM_ENUNCIADO',erro_comum='Observação sintética.'),
              row(4,'VISUAL_HOLD'),row(5,'ANULADA_HOLD')]
        materializar_rows(c,rows);c.commit()
        self.assertEqual(resumo(c)['posicoes'],5)
        self.assertEqual(c.execute("SELECT count(*) FROM v_questoes WHERE edicao=? AND tema=?",(2099,'Fixture')).fetchone()[0],5)
        materializar_rows(c,[row(2,'FATUAL_HOLD',prompt='Modelo adicional.',solucao='Explicação sintética.',opcoes=options()),
                            row(3,'TEXTO_PRIVADO_HOLD_DECLARADO',prompt='Texto sintético declarado.',erro_comum='Observação sintética.',opcoes=options())],append=True)
        c.commit()
        self.assertEqual(resumo(c)['posicoes'],5)
        self.assertEqual(resumo(c)['alternativas'],12)
        self.assertEqual(c.execute("SELECT estado_direitos,literalidade FROM questoes WHERE id='EXEMPLO:1:3'").fetchone(),('DECLARADO_TITULAR_NAO_VERIFICADO','TEXTO_LOCAL_DECLARADO_NAO_ATESTADO_INTEGRAL'))
        for n in (1,4,5):
            with self.assertRaises(ValueError):
                materializar_rows(c,[row(n,'FATUAL_HOLD',prompt='Não substituir.',solucao='Não substituir.')],append=True)
        self.assertEqual(c.execute("SELECT count(*) FROM questoes WHERE publicado OR treino OR pontuavel OR qa_liberacao").fetchone()[0],0)
        self.assertEqual(c.execute('PRAGMA integrity_check').fetchone(),('ok',))
        self.assertFalse(c.execute('PRAGMA foreign_key_check').fetchall())
        c.close()
if __name__=='__main__':unittest.main()
