"""Fixtures inventadas em memória/dir temporário; nenhum dado real ou pino privado."""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from leitor_hold import LeitorHold,ConsultaRecusada,main

FIX_ID='FICTICIO:F1:2099:AB:01'
SECOND='FICTICIO:F1:2099:AB:02'
META='FICTICIO:F1:2099:AB:03'
VISUAL='FICTICIO:F1:2099:AB:04'
EXCLUIDA='FICTICIO:F1:2099:AB:05'
RETIDA='FICTICIO:F1:2098:CD:01'
COUNTS={'HOLD_FATUAL_PRIVADO':2,'HOLD_META':1,'HOLD_VISUAL':1,'EXCLUSAO_ANULADA_PRIMARIA':1,'HOLD_ANULACAO_ESPELHO':1}
SCHEMA="""
CREATE TABLE lotes(id TEXT PRIMARY KEY,edicao INTEGER,fase INTEGER,par_canonico TEXT,total_posicoes INTEGER,hash_prova_integral TEXT,bytes_prova_integral INTEGER,prova_integral_custodia INTEGER);
CREATE TABLE posicoes(id TEXT PRIMARY KEY,lote TEXT REFERENCES lotes(id),numero INTEGER,estado TEXT,motivo TEXT,pagina_oficial INTEGER,publicacao INTEGER,treino INTEGER,score INTEGER,texto_oficial_integral INTEGER);
CREATE TABLE materiais_privados(ocorrencia TEXT PRIMARY KEY REFERENCES posicoes(id),tipo TEXT,enunciado_normalizado TEXT,tags TEXT,habilidade TEXT,inicio TEXT,dica1 TEXT,dica2 TEXT,resolucao_autoral TEXT,observacao TEXT,autorizacao_treino INTEGER,qa_independente INTEGER);
CREATE TABLE alternativas_privadas(ocorrencia TEXT REFERENCES materiais_privados(ocorrencia),letra TEXT,representacao TEXT,PRIMARY KEY(ocorrencia,letra));
"""
def pin(db,manifest,counts=COUNTS,exame='FICTICIO'):
    raw=db.read_bytes()
    manifest.write_text(json.dumps({'sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw),'counts':counts,'exame':exame}))
    return manifest

def fixture(db,manifest,marker='instância alfa'):
    conn=sqlite3.connect(db)
    conn.execute('PRAGMA foreign_keys=ON')
    conn.executescript(SCHEMA)
    conn.executemany('INSERT INTO lotes VALUES(?,?,?,?,?,NULL,NULL,0)', [('FICTICIO:F1:2099:AB',2099,1,'AB',5),('FICTICIO:F1:2098:CD',2098,1,'CD',1)])
    for id_material,estado in [(FIX_ID,'HOLD_FATUAL_PRIVADO'),(SECOND,'HOLD_FATUAL_PRIVADO'),(META,'HOLD_META'),(VISUAL,'HOLD_VISUAL'),(EXCLUIDA,'EXCLUSAO_ANULADA_PRIMARIA'),(RETIDA,'HOLD_ANULACAO_ESPELHO')]:
        lot,num=id_material.rsplit(':',1)
        conn.execute('INSERT INTO posicoes VALUES(?,?,?,?,?,NULL,0,0,0,0)',(id_material,lot,int(num),estado,'motivo sintético '+marker))
    conn.execute('INSERT INTO materiais_privados VALUES(?,?,?,?,?,?,?,?,?,?,0,0)',(FIX_ID,'REPRESENTACAO_FATUAL_NORMALIZADA','A∩B em conjunto fictício.','probabilidade;conjuntos','Contagem de elementos','Defina os conjuntos','Compare dois conjuntos','Conte os elementos comuns','Exemplo inventado: conte três elementos comuns. O resultado é três.',marker))
    conn.execute('INSERT INTO materiais_privados VALUES(?,?,?,?,?,?,?,?,?,?,0,0)',(SECOND,'REPRESENTACAO_FATUAL_NORMALIZADA','Qual o triplo de 4?','aritmética','Multiplicação','Considere três parcelas','Some 4 duas vezes','Some a terceira parcela','Exemplo inventado: 4+4+4=12. O resultado é doze.',marker))
    for id_material,vals in [(FIX_ID,['1','2','3','4']),(SECOND,['3','4','8','12'])]:
        conn.executemany('INSERT INTO alternativas_privadas VALUES(?,?,?)',[(id_material,k,v) for k,v in zip('ABCD',vals)])
    conn.commit(); conn.close()
    return pin(db,manifest)

NO_FIELDS={'chave','gabarito','resposta','alternativa_correta','score','url','portal_url','folha_url'}
def all_keys(value):
    if isinstance(value,dict):
        for k,v in value.items():
            yield k
            yield from all_keys(v)
    elif isinstance(value,list):
        for v in value: yield from all_keys(v)

class TestReader(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.base=Path(self.tmp.name); self.db=self.base/'fixture.sqlite';self.manifest=self.base/'fixture.json'
        fixture(self.db,self.manifest)
    def tearDown(self): self.tmp.cleanup()
    def open(self,db=None,manifest=None):
        return LeitorHold(db or self.db,manifest or self.manifest,modo_privado=True)
    def check_output(self,value):
        self.assertFalse(set(all_keys(value)) & NO_FIELDS)
        self.assertNotIn('https://',json.dumps(value,ensure_ascii=False))
    def test_counts_filter_pagination(self):
        with self.open() as r:
            self.assertEqual(r.resumo()['total_posicoes'],6)
            self.assertEqual(r.resumo()['apoios_factuais'],2)
            self.assertEqual(r.resumo()['documentais'],4)
            self.assertEqual(r.listar_apoios(edicao=2099,fase=1,caderno='A/B')['total'],2)
            self.assertEqual(r.listar_apoios(caderno='CD')['total'],0)
            self.assertEqual(r.listar_apoios(fase=2)['total'],0)
            self.assertEqual(r.listar_apoios(tema='ARITMETICA')['total'],1)
            self.assertEqual(r.listar_apoios(busca='interseção conjunto')['registros'][0]['id'],FIX_ID)
            self.assertEqual(r.listar_apoios(busca="' OR 1=1 --")['total'],0)
            self.assertNotEqual(r.listar_apoios(limite=1)['registros'],r.listar_apoios(limite=1,offset=1)['registros'])
            with self.assertRaises(ConsultaRecusada): r.listar_apoios(caderno='A')
            self.check_output(r.resumo())
    def test_reserves_separate_and_reject_activation(self):
        with self.open() as r:
            for s in ('HOLD_META','HOLD_VISUAL','EXCLUSAO_ANULADA_PRIMARIA','HOLD_ANULACAO_ESPELHO'):
                x=r.listar_documental(status=s)
                self.assertEqual(x['total'],1);self.check_output(x)
            with self.assertRaises(ConsultaRecusada): r.listar_documental(tema='aritmética')
            with self.assertRaises(ConsultaRecusada): r.listar_documental(status='HOLD_FATUAL_PRIVADO')
            for id_material in (META,VISUAL,EXCLUIDA,RETIDA):
                with self.assertRaises(ConsultaRecusada): r.abrir_apoio(id_material)
            for action in ('ativar','responder','tentativa','score','exportar','publicar'):
                with self.assertRaises(ConsultaRecusada): r.executar(action)
    def test_pedagogic_gesture(self):
        with self.open() as r:
            x=r.abrir_apoio(FIX_ID)
            self.assertEqual([a['opcao'] for a in x['alternativas']],list('ABCD'))
            self.assertEqual(len(x['orientacao']['dicas']),2)
            self.assertNotIn('explicacao_autoral',x)
            with self.assertRaises(ConsultaRecusada): r.abrir_resolucao(FIX_ID)
            y=r.abrir_resolucao(FIX_ID,confirmar_spoiler=True)
            self.assertIn('resultado é três',y['explicacao_autoral'])
            self.check_output(x);self.check_output(y)
    def test_two_swapped_manifests_and_tampered_bytes(self):
        other=self.base/'other.sqlite'; other_manifest=self.base/'other.json'
        fixture(other,other_manifest,'instância beta')
        with self.assertRaisesRegex(ConsultaRecusada,'pino'): self.open(other,self.manifest)
        with self.assertRaisesRegex(ConsultaRecusada,'pino'): self.open(self.db,other_manifest)
        raw=bytearray(self.db.read_bytes()); raw[-1]^=1; self.db.write_bytes(raw)
        with self.assertRaisesRegex(ConsultaRecusada,'pino'): self.open()
        with self.open(other,other_manifest) as r: self.assertEqual(r.resumo()['total_posicoes'],6)
    def test_invalid_manifest_and_gates(self):
        m=json.loads(self.manifest.read_text());m['counts']['HOLD_META']=False
        self.manifest.write_text(json.dumps(m))
        with self.assertRaises(ConsultaRecusada): self.open()
        self.manifest.write_text('{"sha256":"x","sha256":"y"}')
        with self.assertRaisesRegex(ConsultaRecusada,'duplicada'): self.open()
        with sqlite3.connect(self.db) as c: c.execute('UPDATE posicoes SET treino=1 WHERE id=?',(FIX_ID,))
        pin(self.db,self.manifest)
        with self.assertRaises(ConsultaRecusada): self.open()
    def test_refuse_unsafe_content_and_mutations(self):
        with sqlite3.connect(self.db) as c:
            c.execute("UPDATE materiais_privados SET observacao='Ver https://example.invalid/test' WHERE ocorrencia=?",(FIX_ID,))
        pin(self.db,self.manifest)
        with self.assertRaises(ConsultaRecusada): self.open()
        with sqlite3.connect(self.db) as c: c.execute('UPDATE materiais_privados SET observacao=? WHERE ocorrencia=?',('observação fictícia',FIX_ID))
        pin(self.db,self.manifest)
        with self.open() as r:
            with self.assertRaises(sqlite3.DatabaseError): r._LeitorHold__con.execute('PRAGMA query_only=OFF')
            with self.assertRaises(sqlite3.DatabaseError): r._LeitorHold__con.execute('UPDATE posicoes SET score=1')

    def test_boundary_negative_matrix(self):
        # Each input is independently regenerated, then its new SHA is approved.
        # A valid digest alone must not turn malformed data into consultation.
        cases=[
          ("UPDATE posicoes SET score=CASE WHEN numero=1 THEN 1 ELSE -1 END WHERE lote='FICTICIO:F1:2099:AB' AND numero IN (1,2)",),
          ("UPDATE posicoes SET publicacao=NULL WHERE id=?",FIX_ID),
          ("UPDATE materiais_privados SET qa_independente=CASE WHEN ocorrencia=? THEN 1 ELSE -1 END",FIX_ID),
          ("UPDATE lotes SET prova_integral_custodia=NULL WHERE id='FICTICIO:F1:2099:AB'",),
          ("UPDATE materiais_privados SET dica2=NULL,resolucao_autoral=NULL WHERE ocorrencia=?",FIX_ID),
          ("UPDATE alternativas_privadas SET representacao=NULL WHERE ocorrencia=? AND letra='D'",FIX_ID),
          ("UPDATE lotes SET par_canonico='CD' WHERE id='FICTICIO:F1:2099:AB'",),
          ("UPDATE posicoes SET id='libfile_ficticio_interno' WHERE id=?",META),
          ("UPDATE materiais_privados SET observacao='/agent_notes/ficticio.json libfile_ficticio' WHERE ocorrencia=?",FIX_ID),
          ("UPDATE posicoes SET lote='FICTICIO:F1:2099:EF' WHERE id=?",META),
          ("UPDATE lotes SET total_posicoes=6 WHERE id='FICTICIO:F1:2099:AB'",),
          ("UPDATE materiais_privados SET inicio='   ' WHERE ocorrencia=?",FIX_ID),
          ("UPDATE materiais_privados SET tipo='TRANSCRICAO_OFICIAL' WHERE ocorrencia=?",FIX_ID),
          ("UPDATE posicoes SET treino=NULL WHERE id=?",SECOND),
          ("UPDATE alternativas_privadas SET letra='E' WHERE ocorrencia=? AND letra='D'",FIX_ID),
        ]
        for index,case in enumerate(cases):
            with self.subTest(index=index):
                db=self.base/f'bad{index}.sqlite';m=self.base/f'bad{index}.json'
                fixture(db,m)
                with sqlite3.connect(db) as c: c.execute(case[0],case[1:])
                pin(db,m)
                with self.assertRaises(ConsultaRecusada): self.open(db,m)

    def test_missing_structural_fk(self):
        db=self.base/'missingfk.sqlite';m=self.base/'missingfk.json'
        fixture(db,m)
        with sqlite3.connect(db) as c:
            c.execute('PRAGMA foreign_keys=OFF')
            c.execute('CREATE TABLE newpos(id TEXT PRIMARY KEY,lote TEXT,numero INTEGER,estado TEXT,motivo TEXT,pagina_oficial INTEGER,publicacao INTEGER,treino INTEGER,score INTEGER,texto_oficial_integral INTEGER)')
            c.execute('INSERT INTO newpos SELECT * FROM posicoes')
            c.execute('DROP TABLE posicoes')
            c.execute('ALTER TABLE newpos RENAME TO posicoes')
        pin(db,m)
        with self.assertRaisesRegex(ConsultaRecusada,'FK requerido'): self.open(db,m)


    def test_single_exam_and_duplicate_logical_lot(self):
        # Approved SHA with unknown/missing exam is insufficient.
        m=json.loads(self.manifest.read_text());m.pop('exame')
        self.manifest.write_text(json.dumps(m))
        with self.assertRaises(ConsultaRecusada): self.open()
        pin(self.db,self.manifest,exame='OUTROEXAME')
        with self.assertRaises(ConsultaRecusada): self.open()
        # A second exam whose own identities are internally consistent must
        # not be combined under the same edition/phase/pair.
        with sqlite3.connect(self.db) as c:
            c.execute("INSERT INTO lotes VALUES('OUTROEXAME:F1:2099:AB',2099,1,'AB',1,NULL,NULL,0)")
            c.execute("INSERT INTO posicoes VALUES('OUTROEXAME:F1:2099:AB:01','OUTROEXAME:F1:2099:AB',1,'HOLD_META','metadado sintético',NULL,0,0,0,0)")
        counts=dict(COUNTS);counts['HOLD_META']+=1
        pin(self.db,self.manifest,counts)
        with self.assertRaises(ConsultaRecusada): self.open()
        # Also reject a foreign prefix for a distinct, non-overlapping edition.
        db=self.base/'foreign.sqlite';m=self.base/'foreign.json';fixture(db,m)
        with sqlite3.connect(db) as c:
            c.execute("INSERT INTO lotes VALUES('OUTROEXAME:F1:2097:EF',2097,1,'EF',1,NULL,NULL,0)")
            c.execute("INSERT INTO posicoes VALUES('OUTROEXAME:F1:2097:EF:01','OUTROEXAME:F1:2097:EF',1,'HOLD_META','metadado sintético',NULL,0,0,0,0)")
        pin(db,m,counts)
        with self.assertRaises(ConsultaRecusada): self.open(db,m)

    def test_private_cli(self):
        with self.assertRaises(ConsultaRecusada): LeitorHold(self.db,self.manifest)
        flags=['--arquivo',str(self.db),'--manifesto',str(self.manifest)]
        with contextlib.redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit): main(flags+['resumo'])
            with self.assertRaises(SystemExit): main(flags+['--consulta-privada','ativar'])
        out=io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(main(flags+['--consulta-privada','apoios','--limite','1']),0)
        self.assertEqual(json.loads(out.getvalue())['total'],2)

if __name__=='__main__': unittest.main()
