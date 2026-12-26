"""Synthetic in-memory contract tests; never open official questions or real notes."""
import hashlib
import json
import sqlite3
import struct
import unittest
import zlib
import consulta_privada as cp

def png():
    def chunk(t,b):
        return struct.pack(">I",len(b))+t+b+struct.pack(">I",zlib.crc32(t+b)&0xffffffff)
    return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",1,1,8,2,0,0,0))+
            chunk(b"IDAT",zlib.compress(b"\x00\x00\x00\x00"))+chunk(b"IEND",b""))
PNG=png()
SHA=hashlib.sha256(PNG).hexdigest()
DENY={"situacao":"indisponivel"}
CHOICES=json.dumps(["opcao original a","opcao original b","opcao original c","opcao original d","opcao original e"])
HINTS=json.dumps(["Pista inicial original.","Pista seguinte original."])
C1="fixture-provao-c1"
EC="fixture-enem-c1"
FC="fixture-fuvest-v"
SECRET="SENTINELA_CHAVE_PRIVADA_NAO_LER"

def add_occ(c, qid, **kw):
    d=dict.fromkeys(cp._REF)
    d.update(id=qid,origem_id=qid,slot="provao",exame="provao",edicao=2024,caderno_id=C1,
        aplicacao="principal",aplicacao_fonte="principal",serie=1,dia=1,variante="V1",
        posicao=1,pagina_pdf=3,disciplina="Matemática",assunto="Álgebra",
        estado="montada_privada",estado_origem="privada_pendente",tipo_conteudo="texto_conferido",
        tem_texto=1,tem_opcoes_texto=1,tem_inicio=1,tem_dicas=1,tem_resolucao=1,tem_erro_comum=1,
        n_assets=1,n_contextos_materiais=0,n_recortes_contexto=0,n_contextos_documentais=0,
        qa_humana=0,folha_definitiva=0,treino_ativo=0,pontuavel=0,publicado=0,
        prova_fonte="p-proof",folha_fonte="p-sheet")
    d.update(kw)
    c.execute("INSERT INTO ocorrencia ("+",".join(cp._REF)+") VALUES ("+",".join("?" for _ in cp._REF)+")",tuple(d[k] for k in cp._REF))

def fixture():
    c=sqlite3.connect(":memory:",cached_statements=0)
    ints=set(cp._FLAGS+cp._PRESENCA+cp._MEDIA_COUNTS+("edicao","ano_aplicacao","fase","dia","serie","posicao","pagina_pdf","qa_independente","acessibilidade_pendente","visual_checked","autoridade_folha_aplicavel","n_contextos_documentais"))
    c.execute("CREATE TABLE ocorrencia ("+",".join(k+(" INTEGER" if k in ints else " TEXT")+(" PRIMARY KEY" if k=="id" else "") for k in cp._REF)+")")
    c.executescript("""
    CREATE TABLE raw_provao__fonte(fonte_id TEXT PRIMARY KEY,edicao INT,aplicacao TEXT,serie INT,dia TEXT,papel TEXT,paginas INT,custodia_verificada INT);
    INSERT INTO raw_provao__fonte VALUES('p-proof',2024,'principal',1,'ling-nat','prova',10,1),('p-sheet',2024,'principal',1,'ling-nat','gabarito',1,1),('p-bad',2025,'principal',1,'ling-nat','gabarito',1,1);
    CREATE TABLE raw_provao__questao(id TEXT PRIMARY KEY,caderno_id TEXT,posicao INT,pagina_pdf INT,prova_fonte TEXT,folha_fonte TEXT,tipo_conteudo TEXT,revisao_status TEXT,folha_definitiva INT,treino_ativo INT,pontuavel INT,publicado INT,texto TEXT,alternativas_json TEXT,como_comecar TEXT,dicas_json TEXT,resolucao TEXT,erro_comum TEXT,resposta_provisoria TEXT,pacote_json TEXT);
    CREATE TABLE raw_provao__imagem(questao_id TEXT,asset_id TEXT,tipo TEXT,sha256 TEXT,bytes BLOB,alt TEXT,PRIMARY KEY(questao_id,asset_id));
    CREATE TABLE raw_provao__reserva(caderno_id TEXT,posicao INT);
    CREATE TABLE raw_provao__qa_evidencia_privada(id TEXT,criterio TEXT,resultado TEXT);
    CREATE TABLE raw_enem__nominal(id TEXT PRIMARY KEY,caderno_id TEXT,posicao INT,pagina_pdf INT,idioma TEXT,estado TEXT);
    CREATE TABLE raw_enem__caderno(id TEXT PRIMARY KEY,edicao INT,ano_aplicacao INT,dia INT,aplicacao TEXT);
    CREATE TABLE raw_enem__fonte(id TEXT PRIMARY KEY,caderno_id TEXT,papel TEXT,paginas INT,sha256 TEXT);
    CREATE TABLE raw_enem__questao(nominal_id TEXT PRIMARY KEY,prova_fonte TEXT,folha_fonte TEXT,tipo TEXT,qa_humana INT,folha_definitiva INT,treino_ativo INT,pontuavel INT,publicado INT,enunciado TEXT,alternativas_json TEXT,como_comecar TEXT,dicas_json TEXT,resolucao TEXT,erro_comum TEXT,gabarito_concordante TEXT);
    CREATE TABLE raw_enem__reserva(nominal_id TEXT PRIMARY KEY);
    CREATE TABLE raw_enem__imagem(nominal_id TEXT,asset_id TEXT,tipo TEXT,sha256 TEXT,conteudo BLOB,pagina_pdf INT,alt TEXT);
    CREATE TABLE raw_enem__contexto(id TEXT PRIMARY KEY,sha256 TEXT,conteudo BLOB,pagina_pdf INT,fonte_id TEXT,credito TEXT);
    CREATE TABLE raw_enem__contexto_questao(nominal_id TEXT,contexto_id TEXT);
    CREATE TABLE hold_anotacao(nominal_id TEXT PRIMARY KEY);
    CREATE TABLE raw_fuvest2024__occurrence(id TEXT PRIMARY KEY,source_id INT,position INT,page INT,status TEXT,active INT,scoring INT,rights_independent INT,qa_human INT,published INT);
    CREATE TABLE raw_fuvest2024__question(id TEXT PRIMARY KEY,formato TEXT,enunciado TEXT);
    CREATE TABLE raw_fuvest2024__source(id INT PRIMARY KEY,sha256 TEXT,metadata_json TEXT);
    CREATE TABLE raw_fuvest2024__answer_authority(id TEXT PRIMARY KEY,applicable INT,private_index INT);
    CREATE TABLE raw_fuvest2024__option(question_id TEXT,ordinal INT,body TEXT);
    CREATE TABLE raw_fuvest2024__support(id TEXT PRIMARY KEY,inicio TEXT,dica1 TEXT,dica2 TEXT,resolucao TEXT,erro_comum TEXT);
    CREATE TABLE raw_fuvest2024__reserve(id TEXT PRIMARY KEY);
    CREATE TABLE raw_fuvest2024__asset(id TEXT PRIMARY KEY,type TEXT,sha256 TEXT,bytes INT,page INT,source_id INT,png BLOB,alt TEXT);
    CREATE TABLE raw_fuvest2024__question_asset(question_id TEXT,asset_id TEXT,ordinal INT);
    """)
    for n in range(1,13):
        qid=f"{C1}-q{n:02}"
        crop=n==2
        add_occ(c,qid,posicao=n,
            estado="montada_privada_hold" if n==3 else "montada_privada",
            restricao="rotulos_alternativas_pendentes" if n==4 else None,
            tipo_conteudo="recorte_integral_texto_auxiliar" if crop else "texto_conferido",
            tem_texto=0 if crop else 1,tem_opcoes_texto=0 if crop else 1,tem_erro_comum=0 if crop else 1,
            folha_fonte="p-bad" if n==7 else "p-sheet")
        if n==5: continue  # a nominal with absolutely no source row: deny
        c.execute("INSERT INTO raw_provao__questao VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (qid,C1,n,3,"p-proof","p-bad" if n==7 else "p-sheet","recorte_integral_texto_auxiliar" if crop else "texto_conferido","privada_pendente",0,0,1 if n==8 else 0,0,
             "AUXILIAR NAO E TEXTO" if crop else "Enunciado sintético independente",None if crop else (json.dumps(["x"]*4) if n==6 else json.dumps(["x","y","z","p","\u2003\n"]) if n==12 else CHOICES),
             "Início original",json.dumps(["dica só"]) if n==9 else HINTS,"RESOLUCAO SEPARADA",None if crop else "Erro original",SECRET,SECRET))
        c.execute("INSERT INTO raw_provao__imagem VALUES (?,?,?,?,?,?)",(qid,"asset-"+str(n),"recorte_integral" if crop else "figura",SHA if n!=10 else "0"*64,PNG,None))
    c.execute("INSERT INTO raw_provao__qa_evidencia_privada VALUES(?,?,?)",(C1+"-q11","apoio_textual","HOLD_EDITORIAL"))
    c.execute("INSERT INTO raw_enem__caderno VALUES(?,?,?,?,?)",(EC,2020,2021,1,"regular"))
    c.executemany("INSERT INTO raw_enem__fonte VALUES(?,?,?,?,?)",(("e-proof",EC,"prova",10,SHA),("e-sheet",EC,"gabarito",1,SHA)))
    for lang in ("en","es"):
        qid=EC+"-q01-"+lang
        add_occ(c,qid,slot="enem",exame="enem",edicao=2020,ano_aplicacao=2021,caderno_id=EC,
            aplicacao="regular",aplicacao_fonte="regular",serie=None,dia=1,idioma=lang,
            posicao=1,estado_origem="consultavel",tipo_conteudo="recorte_integral",
            tem_texto=0,tem_opcoes_texto=0,n_contextos_materiais=1,prova_fonte="e-proof",folha_fonte="e-sheet")
        c.execute("INSERT INTO raw_enem__nominal VALUES(?,?,?,?,?,?)",(qid,EC,1,3,lang,"consultavel"))
        c.execute("INSERT INTO raw_enem__questao VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",(qid,"e-proof","e-sheet","recorte_integral",0,0,0,0,0,None,None,"Início original",HINTS,"Resolução original","Erro original",SECRET))
        c.execute("INSERT INTO raw_enem__imagem VALUES(?,?,?,?,?,?,?)",(qid,"asset-"+lang,"recorte_integral",SHA,PNG,3,"alt"))
        c.execute("INSERT INTO raw_enem__contexto VALUES(?,?,?,?,?,?)",("ctx-"+lang,SHA,PNG,2,"e-proof","Crédito sintético"))
        c.execute("INSERT INTO raw_enem__contexto_questao VALUES(?,?)",(qid,"ctx-"+lang))
    fq=FC+"-q001"
    st="candidata_completa_em_bancada_extracao_literal_e_recortes"
    add_occ(c,fq,slot="fuvest2024",exame="fuvest",edicao=2024,caderno_id=FC,aplicacao="regular",aplicacao_fonte=None,serie=None,dia=None,fase=1,estado_origem=st,tipo_conteudo="objetiva_5_alternativas_graficas",tem_opcoes_texto=0,prova_fonte="1",folha_fonte="1",autoridade_folha_aplicavel=0)
    c.execute("INSERT INTO raw_fuvest2024__occurrence VALUES(?,?,?,?,?,?,?,?,?,?)",(fq,1,1,3,st,0,0,0,0,0))
    c.execute("INSERT INTO raw_fuvest2024__question VALUES(?,?,?)",(fq,"objetiva_5_alternativas_graficas","Enunciado sintético"))
    c.execute("INSERT INTO raw_fuvest2024__source VALUES(?,?,?)",(1,SHA,json.dumps({"tipo":"caderno_e_folha_retificada_em_pdf_combinado","folhaPaginaPdf":9})))
    c.execute("INSERT INTO raw_fuvest2024__answer_authority VALUES(?,?,?)",(fq,0,4))
    c.executemany("INSERT INTO raw_fuvest2024__option VALUES(?,?,?)",[(fq,i,SECRET)for i in range(5)])
    c.execute("INSERT INTO raw_fuvest2024__support VALUES(?,?,?,?,?,?)",(fq,"Início","Uma pista","Outra pista","Resolução","Erro"))
    c.execute("INSERT INTO raw_fuvest2024__asset VALUES(?,?,?,?,?,?,?,?)",("f-asset","conferencia_opcoes_graficas",SHA,len(PNG),3,1,PNG,"alt"))
    c.execute("INSERT INTO raw_fuvest2024__question_asset VALUES(?,?,?)",(fq,"f-asset",0))
    c.commit()
    c.execute("PRAGMA query_only=ON")
    return c

class Contrato(unittest.TestCase):
    def setUp(self):
        self.db=fixture()
        self.lab=cp._Leitor(self.db,lambda:None)

    def tearDown(self):
        self.lab.fechar()

    def p(self,n): return f"{C1}-q{n:02}"

    def test_listagem_fechada(self):
        r=self.lab.listar(filtros={"exame":"provao","disciplina":"Matemática"},limite=3)
        self.assertEqual(len(r["itens"]),3)
        self.assertIsNotNone(r["proximo"])
        s=self.lab.listar(filtros={"exame":"provao","disciplina":"Matemática"},limite=100,cursor=r["proximo"])
        self.assertEqual(len(s["itens"]),9)
        self.assertFalse(set(x["id"]for x in r["itens"]) & set(x["id"]for x in s["itens"]))
        self.assertNotIn(SECRET,json.dumps(r))
        self.assertNotIn("prova_fonte",r["itens"][0])
        self.assertNotIn("restricao",r["itens"][0])

    def test_entrada_invalidos_filtros(self):
        for f in ({"edicao":"2024"},{"edicao":True},{"idioma":None},{"idioma":"pt"},{"sql":"SELECT *"},{"disciplina":[]},{"exame":["provao","provao"]}):
            with self.subTest(f=f),self.assertRaises(ValueError):self.lab.listar(filtros=f)
        for limit in (0,101,True,1.5):
            with self.subTest(limit=limit),self.assertRaises(ValueError):self.lab.listar(limite=limit)
        self.assertEqual(self.lab.listar(filtros={"assunto":"x' OR 1=1 --"})["itens"],[])

    def test_resolver_sem_resposta_ou_apoio_eager(self):
        r=self.lab.resolver(self.p(1))
        self.assertEqual(r["situacao"],"montada_privada")
        self.assertEqual(len(r["alternativas_textuais"]),5)
        self.assertNotIn(SECRET,json.dumps(r))
        self.assertNotIn("RESOLUCAO SEPARADA",json.dumps(r))
        self.assertIsNone(r["texto_auxiliar"])
        self.assertEqual(self.lab.ler_apoio(self.p(1),"resolucao")["erro_comum"],"Erro original")
        self.assertEqual(self.lab.ler_apoio(self.p(1),"dica_1")["texto"],"Pista inicial original.")

    def test_raster_auxiliar_e_sem_erro_comum(self):
        r=self.lab.resolver(self.p(2))
        self.assertEqual(r["situacao"],"montada_privada")
        self.assertTrue(r["recorte_integral"])
        self.assertIsNone(r["enunciado"])
        self.assertIsNone(r["alternativas_textuais"])
        self.assertEqual(r["texto_auxiliar"],"AUXILIAR NAO E TEXTO")
        self.assertIsNone(self.lab.ler_apoio(self.p(2),"resolucao")["erro_comum"])

    def test_hold_restricao_fonte_estrutural_gate_e_qa(self):
        for n in (3,4,5,6,7,8,11,12):
            with self.subTest(n=n):
                self.assertEqual(self.lab.resolver(self.p(n)),DENY)
                self.assertEqual(self.lab.ler_apoio(self.p(n),"dica_1"),DENY)
                self.assertEqual(self.lab.ler_midia(self.p(n),"asset-"+str(n)),DENY)
        self.assertEqual(self.lab.resolver("ausente"),DENY)
        self.assertEqual(self.lab.resolver(self.p(1).upper()),DENY)

    def test_dica_malformada_e_etapa_invalida(self):
        self.assertEqual(self.lab.ler_apoio(self.p(9),"dica_1"),DENY)
        self.assertEqual(self.lab.ler_apoio(self.p(1),"resposta"),DENY)

    def test_midia_composta_sha_e_alt_ausente(self):
        x=self.lab.ler_midia(self.p(1),"asset-1")
        self.assertEqual(x["situacao"],"midia_privada")
        self.assertEqual(x["bytes"],PNG)
        self.assertIsNone(x["alt"])
        self.assertEqual(self.lab.ler_midia(self.p(1),"asset-2"),DENY)
        self.assertEqual(self.lab.ler_midia(self.p(10),"asset-10"),DENY)

    def test_enem_idioma_e_contexto_separados(self):
        a,b=EC+"-q01-en",EC+"-q01-es"
        r=self.lab.listar(filtros={"exame":"enem","edicao":2020})["itens"]
        self.assertEqual({x["idioma"]for x in r},{"en","es"})
        self.assertEqual(self.lab.resolver(EC+"-q01"),DENY)
        x=self.lab.resolver(a)
        self.assertEqual(x["situacao"],"montada_privada")
        self.assertIsNone(x["enunciado"]);self.assertIsNone(x["alternativas_textuais"])
        self.assertEqual(self.lab.ler_contexto(a,"ctx-en")["bytes"],PNG)
        self.assertEqual(self.lab.ler_contexto(a,"ctx-es"),DENY)
        self.assertEqual(self.lab.ler_midia(b,"asset-en"),DENY)

    def test_fuvest_grafico_nao_materializa_placeholders(self):
        qid=FC+"-q001"
        x=self.lab.resolver(qid)
        self.assertEqual(x["situacao"],"montada_privada")
        self.assertTrue(x["opcoes_graficas"])
        self.assertIsNone(x["alternativas_textuais"])
        self.assertNotIn(SECRET,json.dumps(x))
        self.assertEqual(self.lab.ler_midia(qid,"f-asset")["bytes"],PNG)

    def test_authorizer_nega_consulta_nua_escrita_attach(self):
        for stmt in ("SELECT resposta_provisoria FROM raw_provao__questao","SELECT private_index FROM raw_fuvest2024__answer_authority","SELECT * FROM ocorrencia","PRAGMA query_only=OFF","ATTACH DATABASE ':memory:' AS outra","UPDATE ocorrencia SET publicado=1"):
            with self.subTest(stmt=stmt),self.assertRaises(sqlite3.Error):self.db.execute(stmt)

    def test_bootstrap_sem_marca_e_schema_exatos_recusa(self):
        another=sqlite3.connect(":memory:")
        try:
            another.execute("PRAGMA query_only=ON");another.execute("PRAGMA trusted_schema=OFF")
            with self.assertRaises(cp._Negada):cp._validar_db(another)
        finally:another.close()

if __name__=="__main__":
    unittest.main()
