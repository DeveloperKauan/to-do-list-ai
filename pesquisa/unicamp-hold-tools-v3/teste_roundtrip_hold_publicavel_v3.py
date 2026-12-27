"""Integração sintética importador → manifesto de saída → leitor; não usa dados reais."""
import sys
import tempfile
import json
from pathlib import Path
import unittest
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE/'importador-publicavel-v3'),str(HERE/'leitor-publicavel-v3')]
from importador_hold import build
from test_importador_hold import make_source,md
from leitor_hold import LeitorHold,ConsultaRecusada
class TestRoundtrip(unittest.TestCase):
 def test_pipeline(self):
  with tempfile.TemporaryDirectory() as folder:
   p=Path(folder)
   a=p/'one.db'; b=p/'two.db'
   first=make_source(a,2099,'PRIMARY_V1'); second=make_source(b,2098,'MIRROR_V1')
   m=p/'input.json';m.write_text(json.dumps({'exame':'FICTICIO','sources':[md(first,a),md(second,b)],'counts':{'HOLD_FATUAL_PRIVADO':2,'HOLD_META':138,'HOLD_VISUAL':2,'EXCLUSAO_ANULADA_PRIMARIA':1,'HOLD_ANULACAO_ESPELHO':1}}))
   dest=p/'stage.sqlite3'
   output=build(p,m,dest,modo_privado=True)
   out_manifest=p/'staging.json';out_manifest.write_text(json.dumps(output))
   with LeitorHold(dest,out_manifest,modo_privado=True) as reader:
    self.assertEqual(reader.resumo()['total_posicoes'],144)
    material=reader.listar_apoios(edicao=2099)['registros'][0]['id']
    private=reader.abrir_apoio(material)
    self.assertEqual(len(private['orientacao']['dicas']),2)
    self.assertEqual(len(private['alternativas']),4)
    self.assertNotIn('https://',json.dumps(private))
    self.assertNotIn('NUNCA_EXPORTAR_SENTINELA',json.dumps(private))
    self.assertEqual(reader.listar_documental(status='HOLD_ANULACAO_ESPELHO')['total'],1)
    with self.assertRaises(ConsultaRecusada): reader.executar('responder')
    with self.assertRaises(ConsultaRecusada): reader.abrir_resolucao(material)
    self.assertIn('resultado',reader.abrir_resolucao(material,confirmar_spoiler=True)['aviso'])
if __name__=='__main__': unittest.main()
