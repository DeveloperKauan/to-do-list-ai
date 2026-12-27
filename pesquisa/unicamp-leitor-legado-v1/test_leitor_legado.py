"""Offline synthetic contract tests, no real questions or answers."""
import copy,json,os,sqlite3 as S,tempfile,unittest
from pathlib import Path
from fixture_legado import make
from leitor_legado import LeitorLegado,Recusado,GENERATIONS,digest
def openr(p,a,**kw):
    return LeitorLegado(p,a,slot_esperado=kw.pop('slot_esperado',a['slot']),geracao_esperada=kw.pop('geracao_esperada',a['geracao']),modo_privado=kw.pop('modo_privado',True),**kw)
class Test(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory();self.base=Path(self.t.name)
    def tearDown(self):self.t.cleanup()
    def fixture(self,gen='2021-2022-dias-v2-eg8-qz45'):
        p=self.base/(gen+'.sqlite3');return p,make(p,gen)
    def mutate(self,p,a,sql):
        c=S.connect(p);c.executescript(sql);c.commit();c.close()
        b=copy.deepcopy(a);b['sha256']=digest(p.read_bytes());b['bytes']=p.stat().st_size
        return b
    def test_all_generations_private_read_only(self):
        for gen in GENERATIONS:
            p,a=self.fixture(gen);raw=p.read_bytes()
            with openr(p,a) as r:
                self.assertEqual(r.resumo()['counts'],a['counts'])
                self.assertEqual(r.listar_apoios()['total'],a['counts']['apoios'])
                self.assertEqual(r.listar_condicionais()['total'],a['counts']['condicionais'])
                self.assertEqual(r.listar_documental()['total'],a['counts']['posicoes']-a['counts']['apoios']-a['counts']['condicionais'])
                for fn in [r.tentar,r.pontuar,r.corrigir,r.ativar,r.publicar]:
                    with self.assertRaises(Recusado):fn('fixture')
            self.assertEqual(p.read_bytes(),raw)
            with self.assertRaises(Recusado):r.resumo()
    def test_scope_day_and_variante(self):
        p,a=self.fixture()
        with openr(p,a) as r:
            self.assertEqual(r.listar_apoios(edicao=2021,dia=1,caderno='EG')['total'],9)
            self.assertEqual(r.listar_apoios(edicao=2021,dia=2,caderno='QZ')['total'],8)
            self.assertEqual(r.listar_apoios(edicao=2022,dia=1,caderno='QX')['total'],7)
            self.assertEqual(r.listar_apoios(edicao=2021,dia=2,caderno='EG')['total'],0)
            self.assertEqual(r.listar_apoios(caderno='RY')['total'],0) # no variant alias
            self.assertEqual(r.listar_apoios(tema='ARITMETICA')['total'],24)
            self.assertEqual(r.listar_apoios(busca='spoiler reservado')['total'],0)
            self.assertEqual(r.listar_apoios(limite=2,offset=3)['total'],24)
            self.assertEqual(len(r.listar_apoios(limite=2,offset=3)['items']),2)
            for bad in [{'edicao':True},{'limite':0},{'offset':-1},{'caderno':'Q'},{'estado':'HOLD_VISUAL'},{'busca':'https://example.invalid'}]:
                with self.assertRaises(Recusado):r.listar_apoios(**bad)
    def test_explicit_spoiler_conditional_and_no_raw(self):
        p,a=self.fixture('2019-qx-v1')
        with openr(p,a) as r:
            id=r.listar_apoios()['items'][0]['id'];x=r.abrir_apoio(id)
            self.assertEqual(len(x['alternativas']),4);self.assertNotIn('resolucao_autoral',x)
            self.assertNotIn('nota_editorial',x)
            self.assertEqual(len(x['dicas']),2)
            with self.assertRaises(Recusado):r.abrir_resolucao(id)
            with self.assertRaises(Recusado):r.abrir_resolucao(id,confirmar_spoiler=1)
            self.assertIn('resolucao_autoral',r.abrir_resolucao(id,confirmar_spoiler=True))
            ci=r.listar_condicionais()['items'][0]['id'];c=r.abrir_condicional(ci)
            self.assertNotIn('alternativas',c);self.assertNotIn('resolucao_condicional',c)
            self.assertIn('resolucao_condicional',r.abrir_condicional(ci,confirmar_spoiler=True))
            self.assertNotIn('alternativas',r.abrir_condicional(ci,confirmar_spoiler=True))
            with self.assertRaises(Recusado):r.abrir_apoio(ci)
            with self.assertRaises(Recusado):r.abrir_resolucao(ci,confirmar_spoiler=True)
            with self.assertRaises(Recusado):r.abrir_apoio('UNICAMP:F1:2019:D1:QX:60')
            self.assertEqual(r.listar_documental(estado='HOLD_ANULADA_ESPELHO')['items'][0]['autoridade'],'ANULACAO_INDICADA_ESPELHO_HOLD_SEM_PRIMARIA')
            msg=json.dumps([r.resumo(),r.listar_documental(),r.listar_apoios(),x,r.abrir_resolucao(id,confirmar_spoiler=True),r.abrir_condicional(ci,confirmar_spoiler=True)])
            for sentinel in ['https://','example.invalid','libfile_','"recibos":','sha256','resposta_correta','chave_documental','gabarito":"']:
                self.assertNotIn(sentinel,msg)
    def test_qz45_authority_context(self):
        p,a=self.fixture()
        with openr(p,a) as r:
            q=r.abrir_apoio('UNICAMP:F1:2021:D2:QZ:45')
            self.assertEqual(q['autoridade'],'ESPELHO_ATUAL_SEM_PRIMARIA_NOMINAL')
            self.assertNotIn('contexto_factual',q)
            d=r.abrir_apoio('UNICAMP:F1:2021:D2:QZ:37')
            self.assertEqual(d['autoridade'],'PRIMARIA_NOMINAL_HISTORICA_ESPELHO_ATUAL')
            e=r.abrir_apoio('UNICAMP:F1:2021:D1:EG:24')
            self.assertEqual(e['autoridade'],'PRIMARIA_NOMINAL_ATUAL')
            self.assertEqual(e['contexto_factual']['id'],r.abrir_apoio('UNICAMP:F1:2021:D1:EG:25')['contexto_factual']['id'])
            self.assertNotIn('contexto_factual',r.abrir_apoio('UNICAMP:F1:2021:D1:EG:27'))
    def test_authority_and_generation_swap(self):
        p,a=self.fixture();q,b=self.fixture('2021-2022-dias-v1')
        for path,m,kw in [(p,a,{'modo_privado':False}),(p,a,{'slot_esperado':'wrong'}),(p,a,{'geracao_esperada':b['geracao']}),(p,b,{}),(q,a,{})]:
            with self.assertRaises(Recusado):openr(path,m,**kw)
        n=copy.deepcopy(a);n['qa_fisica']['estado']='HOLD'
        with self.assertRaises(Recusado):openr(p,n)
        n=copy.deepcopy(a);n['sha256']='0'*64
        with self.assertRaises(Recusado):openr(p,n)
    def test_file_mode_symlink_hardlink(self):
        p,a=self.fixture('2018-qx-v1')
        p.chmod(0o644)
        with self.assertRaises(Recusado):openr(p,a)
        p.chmod(0o600);s=self.base/'sym';s.symlink_to(p)
        with self.assertRaises(Recusado):openr(s,a)
        h=self.base/'hard';os.link(p,h)
        with self.assertRaises(Recusado):openr(p,a)
        h.unlink();s.unlink()
        with openr(p,a) as r:self.assertEqual(r.listar_apoios()['total'],10)
    def test_repin_wrong_receipt_and_schema(self):
        for gen,sql in [('2018-qx-v1',"UPDATE recibo_fonte SET sha256='"+'f'*64+"'"),('2020-qx-v1',"ALTER TABLE apoios ADD COLUMN chave_documental_observada TEXT")]:
            with self.subTest(gen=gen):
                p,a=self.fixture(gen);z=self.mutate(p,a,sql)
                with self.assertRaises(Recusado):openr(p,z)
    def test_repin_roles_origin_conditional_and_gates(self):
        cases=[
          ("UPDATE evidencias SET papel='FOLHA_PRIMARIA_PUBLICADA' WHERE posicao='UNICAMP:F1:2019:D1:QX:59' AND papel='FOLHA_ESPELHO_OBJETIVO'",'role'),
          ("UPDATE posicoes SET id_origem='wrong' WHERE id='UNICAMP:F1:2019:D1:QX:59'",'origin'),
          ("UPDATE apoios_condicionais SET dica1=' '",'cond'),
          ("UPDATE variantes_documentadas SET anulada_primaria_na_folha=60",'mirror ann'),
          ("PRAGMA ignore_check_constraints=ON;UPDATE posicoes SET publicado=1 WHERE id='UNICAMP:F1:2019:D1:QX:59'",'gate'),
          ("UPDATE apoios SET inicio='private /agent_notes/secret' WHERE posicao='UNICAMP:F1:2019:D1:QX:59'",'path'),
          ("UPDATE apoios SET dica1='read libfile_private' WHERE posicao='UNICAMP:F1:2019:D1:QX:59'",'library'),
          ("UPDATE apoios_condicionais SET resolucao_condicional='https://example.invalid/secret'",'url'),
          ("UPDATE alternativas SET representacao_factual=' ' WHERE posicao='UNICAMP:F1:2019:D1:QX:59' AND rotulo='A'",'option')]
        for i,(sql,label) in enumerate(cases):
            p=self.base/f'{i}.sqlite3';a=make(p,'2019-qx-v1');z=self.mutate(p,a,sql)
            with self.subTest(label=label),self.assertRaises(Recusado):openr(p,z)
    def test_repin_v2_delta_context_roles(self):
        cases=[
          ("UPDATE autoridade_apoio SET estado='PRIMARIA_NOMINAL_ATUAL',primaria_nominal_atual=1 WHERE posicao='UNICAMP:F1:2021:D2:QZ:45'",'Q45 auth'),
          ("UPDATE evidencias SET papel='FOLHA_PRIMARIA_PUBLICADA' WHERE posicao='UNICAMP:F1:2021:D2:QZ:45' AND papel='FOLHA_ESPELHO_ATUAL'",'Q45 role'),
          ("UPDATE contexto_ocorrencias SET posicao='UNICAMP:F1:2021:D2:QZ:45' WHERE posicao='UNICAMP:F1:2021:D1:EG:25'",'context'),
          ("UPDATE apoios SET dica1='mudança silenciosa' WHERE posicao='UNICAMP:F1:2021:D1:EG:24'",'hash payload'),
          ("UPDATE evidencias SET localizador='outro' WHERE posicao='UNICAMP:F1:2021:D1:EG:24' AND papel='ITEM_INDIVIDUAL_SECUNDARIO'",'hash evid')]
        for i,(sql,label) in enumerate(cases):
            p=self.base/f'v2_{i}.sqlite3';a=make(p,'2021-2022-dias-v2-eg8-qz45');z=self.mutate(p,a,sql)
            with self.subTest(label=label),self.assertRaises(Recusado):openr(p,z)
if __name__=='__main__':unittest.main(verbosity=2)
