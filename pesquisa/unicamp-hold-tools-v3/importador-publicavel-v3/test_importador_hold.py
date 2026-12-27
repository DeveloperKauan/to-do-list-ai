"""Dados sintéticos, sem arquivos de exame ou hashes privados."""
import hashlib,json,sqlite3,tempfile,unittest
from pathlib import Path
from importador_hold import build,ImportacaoRecusada

BASE="""CREATE TABLE lote(id TEXT PRIMARY KEY,ingresso INTEGER,fase INTEGER,par TEXT,dia_aplicacao TEXT,quantidade INTEGER,portal TEXT,observacao TEXT,caderno_baixado INTEGER,chave_espelho TEXT,fonte_chave TEXT,chave_primaria_inicial TEXT);
CREATE TABLE variantes(lote TEXT REFERENCES lote(id),par TEXT,fonte_chave TEXT,anulada INTEGER,mapeamento_transversal INTEGER,pagina_espelho INTEGER,anulada_espelho INTEGER,equivalencia_confirmada INTEGER,PRIMARY KEY(lote,par));
CREATE TABLE ocorrencias(id TEXT PRIMARY KEY,lote TEXT REFERENCES lote(id),numero INTEGER,pagina_oficial INTEGER,status TEXT,motivo TEXT,enunciado_normalizado TEXT,tags TEXT,habilidade TEXT,inicio TEXT,dica1 TEXT,dica2 TEXT,resolucao TEXT,observacao TEXT,chave_observada TEXT,publicado INTEGER,treino INTEGER,correcao INTEGER,texto_oficial_integral INTEGER,chave_oficial_confirmada INTEGER DEFAULT 0,chave_primaria_inicial_confirmada INTEGER DEFAULT 0);
CREATE TABLE alternativas(ocorrencia TEXT REFERENCES ocorrencias(id),letra TEXT,representacao_factual TEXT,PRIMARY KEY(ocorrencia,letra));
CREATE TABLE evidencias(ocorrencia TEXT REFERENCES ocorrencias(id),tipo TEXT,url TEXT,localizador TEXT,PRIMARY KEY(ocorrencia,tipo,url));
CREATE TABLE contextos(id TEXT PRIMARY KEY,lote TEXT REFERENCES lote(id),descricao_factual TEXT,integral INTEGER);
CREATE TABLE contexto_vinculos(contexto TEXT REFERENCES contextos(id),ocorrencia TEXT REFERENCES ocorrencias(id),PRIMARY KEY(contexto,ocorrencia));
"""
def make_source(path,year,adapter):
 p='AB' if adapter=='PRIMARY_V1' else 'CD';lot=f'FICTICIO:F1:{year}:{p}'
 with sqlite3.connect(path) as c:
  c.executescript(BASE)
  c.execute('INSERT INTO lote VALUES(?,?,?,?,?,72,?,?,0,?,?,?)',(lot,year,1,p,'2099-01-01','https://example.invalid/portal','descrição sintética','https://example.invalid/folha','https://example.invalid/folha','https://example.invalid/inicial' if adapter=='MIRROR_V1' else None))
  for i,v in enumerate([p,'EF','GH','IJ'],1):
   c.execute('INSERT INTO variantes VALUES(?,?,?,?,0,?,?,0)',(lot,v,'https://example.invalid/folha',72,i,72))
  for n in range(1,73):
   id=f'{lot}:{n:02d}'
   if n==1:
    fields=('Teste matemático fictício: 1+2','aritmética','adição','Comece pelos termos','Conte','Some','Resultado educacional: três.','criação sintética','NUNCA_EXPORTAR_SENTINELA')
    st='apoio_textual_normalizado_hold_primario' if adapter=='PRIMARY_V1' else 'apoio_normalizado_hold_primario'
   else:
    fields=(None,)*9
    st='hold_meta' if n<71 else 'hold_visual' if n==71 else 'anulada_confirmada' if adapter=='PRIMARY_V1' else 'anulacao_espelho_hold_primario'
   c.execute('INSERT INTO ocorrencias(id,lote,numero,pagina_oficial,status,motivo,enunciado_normalizado,tags,habilidade,inicio,dica1,dica2,resolucao,observacao,chave_observada,publicado,treino,correcao,texto_oficial_integral) VALUES(?,?,?,NULL,?,?,?, ?, ?, ?, ?, ?, ?, ?, ?,0,0,0,0)',(id,lot,n,st,'motivo sintético',*fields))
   if n==1:
    c.execute('UPDATE ocorrencias SET chave_oficial_confirmada=?,chave_primaria_inicial_confirmada=? WHERE id=?',(int(adapter=='PRIMARY_V1'),int(adapter=='MIRROR_V1'),id))
    c.executemany('INSERT INTO alternativas VALUES(?,?,?)',[(id,letter,value) for letter,value in zip('ABCD',('1','2','3','4'))])
    c.executemany('INSERT INTO evidencias VALUES(?,?,?,?)',[(id,'item_individual_secundario',f'https://example.invalid/item{i}','localizador sintético') for i in (1,2)])
    c.execute('INSERT INTO evidencias VALUES(?,?,?,?)',(id,'chave_primaria' if adapter=='PRIMARY_V1' else 'chave_espelho','https://example.invalid/folha','folha sintética'))
    if adapter=='MIRROR_V1': c.execute('INSERT INTO evidencias VALUES(?,?,?,?)',(id,'chave_primaria_inicial','https://example.invalid/inicial','inicial sintética'))
   elif n==72:
    if adapter=='PRIMARY_V1':
     c.execute('UPDATE ocorrencias SET chave_oficial_confirmada=1 WHERE id=?',(id,))
     c.executemany('INSERT INTO evidencias VALUES(?,?,?,?)',[(id,'anulacao_primaria','https://example.invalid/ato','ato sintético'),(id,'chave_primaria','https://example.invalid/folha','folha sintética')])
    else: c.execute('INSERT INTO evidencias VALUES(?,?,?,?)',(id,'espelho_anulacao','https://example.invalid/folha','ato em espelho sintético'))
  if adapter=='MIRROR_V1':
   c.execute('INSERT INTO contextos VALUES(?,?,?,0)',(lot+':C',lot,'contexto sintético'))
   c.execute('INSERT INTO contexto_vinculos VALUES(?,?)',(lot+':C',lot+':01'))
 counts={'HOLD_FATUAL_PRIVADO':1,'HOLD_META':69,'HOLD_VISUAL':1,'EXCLUSAO_ANULADA_PRIMARIA' if adapter=='PRIMARY_V1' else 'HOLD_ANULACAO_ESPELHO':1}
 return {'file':path.name,'adapter':adapter,'counts':counts}
def md(item,path):
 raw=path.read_bytes()
 return {**item,'sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw)}
class TestImporter(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory(); self.root=Path(self.tmp.name)
  self.a=self.root/'one.db';self.b=self.root/'two.db'
  self.da=make_source(self.a,2099,'PRIMARY_V1');self.db=make_source(self.b,2098,'MIRROR_V1')
  self.m=self.root/'input.json';self.dest=self.root/'stage.db'
  self.write_manifest()
 def tearDown(self): self.tmp.cleanup()
 def write_manifest(self):
  self.manifest={'exame':'FICTICIO','sources':[md(self.da,self.a),md(self.db,self.b)],'counts':{'HOLD_FATUAL_PRIVADO':2,'HOLD_META':138,'HOLD_VISUAL':2,'EXCLUSAO_ANULADA_PRIMARIA':1,'HOLD_ANULACAO_ESPELHO':1}}
  self.m.write_text(json.dumps(self.manifest))
 def run_import(self):
  return build(self.root,self.m,self.dest,modo_privado=True)
 def test_transform_and_no_key(self):
  before=(self.a.read_bytes(),self.b.read_bytes())
  out=self.run_import()
  self.assertEqual(out['materiais'],2);self.assertEqual(out['alternativas'],8);self.assertEqual(sum(out['counts'].values()),144)
  self.assertEqual(out['contextos'],1)
  self.assertEqual((self.a.read_bytes(),self.b.read_bytes()),before)
  self.assertNotIn(b'NUNCA_EXPORTAR_SENTINELA',self.dest.read_bytes())
  with sqlite3.connect(self.dest) as c:
   self.assertEqual(c.execute('PRAGMA integrity_check').fetchone(),('ok',))
   self.assertEqual(c.execute('PRAGMA foreign_key_check').fetchall(),[])
   self.assertEqual(c.execute('SELECT count(*) FROM pares_documentais').fetchone(),(8,))
   self.assertEqual(out['gates']['score'],0)
   for sql in ('UPDATE posicoes SET score=1','UPDATE posicoes SET pagina_oficial=5','UPDATE lotes SET hash_prova_integral=\'fabricado\''):
    with self.assertRaises(sqlite3.IntegrityError): c.execute(sql)
 def test_two_swapped_inputs(self):
  ar,br=self.a.read_bytes(),self.b.read_bytes()
  self.a.write_bytes(br);self.b.write_bytes(ar)
  with self.assertRaises(ImportacaoRecusada): self.run_import()
  self.assertFalse(self.dest.exists())
 def test_missing_snapshot(self):
  self.b.unlink()
  with self.assertRaises(ImportacaoRecusada): self.run_import()
  self.assertFalse(self.dest.exists())
 def test_gate_and_shape(self):
  with sqlite3.connect(self.a) as c:c.execute('UPDATE ocorrencias SET treino=1 WHERE numero=1')
  self.write_manifest()
  with self.assertRaises(ImportacaoRecusada): self.run_import()
  self.assertFalse(self.dest.exists())
 def test_counts_and_manifest_scope(self):
  self.manifest['counts']['HOLD_META']+=1
  self.m.write_text(json.dumps(self.manifest))
  with self.assertRaises(ImportacaoRecusada): self.run_import()
  self.assertFalse(self.dest.exists())
  self.write_manifest();self.manifest['sources'][0]['file']='../one.db';self.m.write_text(json.dumps(self.manifest))
  with self.assertRaises(ImportacaoRecusada): self.run_import()
 def test_refuse_existing_and_public(self):
  with self.assertRaises(ImportacaoRecusada): build(self.root,self.m,self.dest)
  self.dest.write_bytes(b'intact')
  with self.assertRaises(ImportacaoRecusada): self.run_import()
  self.assertEqual(self.dest.read_bytes(),b'intact')

 def test_per_row_and_canonical_counterexamples(self):
  cases=[
   "UPDATE ocorrencias SET publicado=CASE WHEN numero=1 THEN 1 ELSE -1 END WHERE numero IN (1,2)",
   "UPDATE ocorrencias SET treino=NULL WHERE numero=1",
   "UPDATE lote SET caderno_baixado=NULL",
   "UPDATE variantes SET mapeamento_transversal=NULL",
   "UPDATE ocorrencias SET dica2=NULL WHERE numero=1",
   "UPDATE alternativas SET representacao_factual=NULL WHERE letra='B'",
   "UPDATE lote SET par='CD'",
   "UPDATE ocorrencias SET id='libfile_ficticio_interno' WHERE numero=3",
   "UPDATE ocorrencias SET observacao='/agent_notes/ficticio' WHERE numero=1",
  ]
  for idx,sql in enumerate(cases):
   with self.subTest(index=idx):
    a=self.root/f'bad{idx}.db'
    descriptor=make_source(a,2099,'PRIMARY_V1')
    with sqlite3.connect(a) as c:c.execute(sql)
    m=self.root/f'bad{idx}.json'
    m.write_text(json.dumps({'exame':'FICTICIO','sources':[md(descriptor,a)],'counts':descriptor['counts']}))
    result=self.root/f'bad{idx}-out.db'
    with self.assertRaises((ImportacaoRecusada,sqlite3.IntegrityError)): build(self.root,m,result,modo_privado=True)
    self.assertFalse(result.exists())


 def test_adapters_acts_variants_and_urls(self):
  # All malformed cases deliberately repin the exact altered bytes.
  checks=[
   ('MIRROR_V1',"UPDATE ocorrencias SET status='anulada_confirmada' WHERE numero=72",'EXCLUSAO_ANULADA_PRIMARIA'),
   ('PRIMARY_V1',"UPDATE ocorrencias SET status='anulacao_espelho_hold_primario' WHERE numero=72",'HOLD_ANULACAO_ESPELHO'),
   ('PRIMARY_V1',"UPDATE variantes SET anulada=71 WHERE par='AB'",None),
   ('PRIMARY_V1',"UPDATE variantes SET par='ABCDEF' WHERE par='EF'",None),
   ('PRIMARY_V1',"UPDATE variantes SET par='AE' WHERE par='EF'",None),
   ('PRIMARY_V1',"UPDATE alternativas SET representacao_factual=' ' WHERE letra='A'",None),
   ('PRIMARY_V1',"UPDATE variantes SET fonte_chave='NUNCA_EXPORTAR_SENTINELA' WHERE par='AB'",None),
   ('PRIMARY_V1',"UPDATE evidencias SET url='file:///private/synthetic' WHERE tipo='item_individual_secundario' AND url LIKE '%item1'",None),
   ('MIRROR_V1',"INSERT INTO evidencias SELECT id,'anulacao_primaria','https://example.invalid/ato','ato indevido' FROM ocorrencias WHERE numero=72",None),
  ]
  for idx,(adapter,sql,replace_ann) in enumerate(checks):
   with self.subTest(index=idx):
    db=self.root/f'acts{idx}.db';descriptor=make_source(db,2099,adapter)
    with sqlite3.connect(db) as c:c.execute(sql)
    if replace_ann:
     descriptor['counts'].pop('HOLD_ANULACAO_ESPELHO' if adapter=='MIRROR_V1' else 'EXCLUSAO_ANULADA_PRIMARIA')
     descriptor['counts'][replace_ann]=1
    m=self.root/f'acts{idx}.json';m.write_text(json.dumps({'exame':'FICTICIO','sources':[md(descriptor,db)],'counts':descriptor['counts']}))
    out=self.root/f'acts{idx}-out.db'
    with self.assertRaises((ImportacaoRecusada,sqlite3.DatabaseError)):build(self.root,m,out,modo_privado=True)
    self.assertFalse(out.exists())
 def test_cross_snapshot_supplement_refused(self):
  for idx in range(4):
   with self.subTest(index=idx):
    a=self.root/f'crossA{idx}.db';b=self.root/f'crossB{idx}.db'
    da=make_source(a,2099,'PRIMARY_V1');db=make_source(b,2098,'MIRROR_V1')
    with sqlite3.connect(a) as ac,sqlite3.connect(b) as bc:
     aid='FICTICIO:F1:2099:AB:01'
     if idx==0:
      row=ac.execute("SELECT * FROM alternativas WHERE ocorrencia=? AND letra='D'",(aid,)).fetchone();ac.execute("DELETE FROM alternativas WHERE ocorrencia=? AND letra='D'",(aid,));bc.execute('INSERT INTO alternativas VALUES(?,?,?)',row)
     elif idx==1:
      row=ac.execute("SELECT * FROM evidencias WHERE ocorrencia=? AND tipo='item_individual_secundario' LIMIT 1",(aid,)).fetchone();ac.execute('DELETE FROM evidencias WHERE ocorrencia=? AND tipo=? AND url=?',row[:3]);bc.execute('INSERT INTO evidencias VALUES(?,?,?,?)',row)
     elif idx==2:
      row=ac.execute("SELECT * FROM ocorrencias WHERE numero=2").fetchone();ac.execute("DELETE FROM ocorrencias WHERE numero=2");bc.execute('INSERT INTO ocorrencias VALUES('+','.join('?'*len(row))+')',row)
      da['counts']['HOLD_META']-=1;db['counts']['HOLD_META']+=1
     else:
      ctx='FICTICIO:F1:2099:AB:FOREIGN';bc.execute('INSERT INTO contextos VALUES(?,?,?,0)',(ctx,'FICTICIO:F1:2099:AB','contexto indevido'));bc.execute('INSERT INTO contexto_vinculos VALUES(?,?)',(ctx,aid))
    expected=self.manifest['counts']
    m=self.root/f'cross{idx}.json';m.write_text(json.dumps({'exame':'FICTICIO','sources':[md(da,a),md(db,b)],'counts':expected}))
    out=self.root/f'cross{idx}-out.db'
    with self.assertRaises((ImportacaoRecusada,sqlite3.DatabaseError)):build(self.root,m,out,modo_privado=True)
    self.assertFalse(out.exists())

 def test_missing_alternative(self):
  with sqlite3.connect(self.a) as c:c.execute("DELETE FROM alternativas WHERE letra='D'")
  self.write_manifest()
  with self.assertRaises(ImportacaoRecusada): self.run_import()
  self.assertFalse(self.dest.exists())

if __name__=='__main__': unittest.main()
