"""Synthetic tests only; no external data, keys, private IDs or network."""
import sqlite3 as S
import os
from pathlib import Path
from leitor_legado import GENERATIONS,PROVA_PAIRS,MIRROR_ROLES,digest,compact,SCHEMA
from schema_fixture import SCHEMAS

def make(path,gen):
    slot,profile,exams=GENERATIONS[gen]
    fd=os.open(path,os.O_WRONLY|os.O_EXCL|os.O_CREAT,0o600);os.close(fd)
    c=S.connect(path)
    c.execute('PRAGMA foreign_keys=ON')
    for sql in SCHEMAS[profile]:c.execute(sql)
    dummy=digest(b'synthetic')
    receipts={'fixture':[dummy,9]}
    if profile=='legado-v2':
        for kind in ('eg8','qz45'):
            receipts['delta_autor-'+kind]=[dummy,9];receipts['delta_qa-'+kind]=[dummy,9]
    c.executemany('INSERT INTO recibo_fonte VALUES(?,?,?,?)',[(k,*v,'synthetic only') for k,v in receipts.items()])
    for y,day,pair,date,n in exams:
        eid=f'UNICAMP:F1:{y}:D{day}:{pair}'
        auth='ESPELHOS_DOCUMENTAIS_CONCORDANTES_NAO_DEFINITIVOS' if y<=2020 else 'PRIMARIA_HISTORICA_ESPELHO_ATUAL_NAO_DEFINITIVA' if (y,day)==(2021,2) else 'PRIMARIA_DOCUMENTAL_PUBLICADA_NAO_DEFINITIVA'
        c.execute('INSERT INTO provas(id,edicao,fase,dia,data_aplicacao,grupo,variante_canonica,nominais,fonte_estrutura,portal,origem_folha,observacao) VALUES(?,?,1,?,?,?,?,?,?,?,?,?)',(eid,y,day,date,'Área sintética',pair,n,'https://example.invalid/fixture','https://example.invalid/portal',auth,'Fixture'))
        for v,(pg,ann) in PROVA_PAIRS.get((y,day),{'QX':(1,None)}).items():c.execute('INSERT INTO variantes_documentadas(prova,par,pagina_folha,anulada_primaria_na_folha) VALUES(?,?,?,?)',(eid,v,pg,ann))
        if y<=2020:
            f={2018:{17,18,20,23,24,25,26,27,28,29},2019:{59,61,64,66,68,69,70,71},2020:{32,33,34,35,36,37,38,39,43,44}}[y]
            cond={2018:{19},2019:{62},2020:set()}[y]
            vis={2018:{21,22},2019:{63,65,67},2020:{40,41,42}}[y]
            ann={2018:set(),2019:{60},2020:set()}[y]
        else:
            f={(2021,1):{27},(2021,2):{37,39,40,41,44,46,47},(2022,1):{13,14,16,20,21,22,23}}[(y,day)]
            if profile=='legado-v2':
                if (y,day)==(2021,1):f|={21,22,24,25,26,29,30,31}
                if (y,day)==(2021,2):f|={45}
            cond=set();vis={(2021,1):{28},(2021,2):{38,42},(2022,1):{15,19}}[(y,day)];ann={(2021,1):set(),(2021,2):{48},(2022,1):{42}}[(y,day)]
        for q in range(1,n+1):
            id=f'{eid}:{q:02d}'
            state='APOIO_FACTUAL_HOLD' if q in f else 'HOLD_CONDICIONAL' if q in cond else 'HOLD_VISUAL' if q in vis else ('HOLD_ANULADA_ESPELHO' if y<=2020 else 'EXCLUSAO_PRIMARIA_DOCUMENTAL') if q in ann else 'HOLD_DOCUMENTAL'
            oid=f'UNICAMP:F1:{y}:{pair}:{q:02d}' if y>=2021 else f'unicamp-ingresso-{y}/f1/{date}/regular/qx/q{q}' if state!='HOLD_DOCUMENTAL' else None
            c.execute('INSERT INTO posicoes(id,prova,numero,id_origem,estado,motivo) VALUES(?,?,?,?,?,?)',(id,eid,q,oid,state,'Motivo fictício'))
            roles={}
            if q in f:
                c.execute('INSERT INTO apoios VALUES(?,?,?,?,?,?,?,?,?,?,?)',(id,'Calcule duas grandezas fictícias.','matemática;aritmética;comparação','Comparação fictícia','Leia as grandezas','Dica gradual 1','Dica gradual 2','Resultado didático fictício, spoiler reservado.','Erro comum fictício','Nota editorial fictícia','QA_GO_HOLD'))
                c.executemany('INSERT INTO alternativas VALUES(?,?,?)',[(id,k,f'Opção fictícia {k}') for k in 'ABCD'])
                if y<=2020:roles={'ITEM_INDIVIDUAL_SECUNDARIO':2 if y==2020 else 1,**{r:1 for r in MIRROR_ROLES[y]}}
                elif (y,day,q)==(2021,2,45):
                    roles={'ITEM_INDIVIDUAL_SECUNDARIO':2,'FOLHA_ESPELHO_ATUAL':1};authv=('ESPELHO_ATUAL_SEM_PRIMARIA_NOMINAL',0,0,1)
                elif (y,day)==(2021,2):
                    roles={'ITEM_INDIVIDUAL_SECUNDARIO':2,'FOLHA_PRIMARIA_HISTORICA':1,'FOLHA_ESPELHO_ATUAL':1};authv=('PRIMARIA_NOMINAL_HISTORICA_ESPELHO_ATUAL',0,1,1)
                elif profile=='legado-v2' and (y,day)==(2021,1) and q!=27:
                    roles={'ITEM_INDIVIDUAL_SECUNDARIO':3,'FOLHA_PRIMARIA_PUBLICADA':1,'FOLHA_ESPELHO_ATUAL':1};authv=('PRIMARIA_NOMINAL_ATUAL',1,0,1)
                else:
                    roles={'ITEM_INDIVIDUAL_SECUNDARIO':2,'FOLHA_PRIMARIA_PUBLICADA':1};authv=('PRIMARIA_NOMINAL_ATUAL',1,0,int(y==2022))
                if profile=='legado-v2':
                    c.execute('INSERT INTO autoridade_apoio(posicao,estado,primaria_nominal_atual,primaria_nominal_historica,espelho_atual) VALUES(?,?,?,?,?)',(id,*authv))
                    if (y,day)==(2021,1) and q!=27 or (y,day,q)==(2021,2,45):
                        c.execute('INSERT INTO recibos_delta VALUES(?,?,?,?,?,?,?,?)',(id,*([dummy]*7)))
            elif q in cond:
                c.execute('INSERT INTO apoios_condicionais VALUES(?,?,?,?,?,?,?,?,?,?,0)',(id,'Hipótese fictícia','matemática;probabilidade','Começo fictício','Dica A','Dica B','Explicação condicional fictícia','Erro fictício','Não exercício','APOIO_CONDICIONAL_NAO_EXERCICIO'))
                roles={'ITEM_INDIVIDUAL_SECUNDARIO':1,**{r:1 for r in MIRROR_ROLES[y]}}
            elif q in ann:
                if y==2019:roles={'ANULACAO_ESPELHO_OBJETIVO':1,'ANULACAO_ESPELHO_QUANTA':1,'RELATO_ANULACAO':1}
                elif (y,day)==(2021,2):roles={'ANULACAO_FOLHA_PRIMARIA_HISTORICA':1,'ANULACAO_FOLHA_ESPELHO_ATUAL':1}
                else:roles={'ANULACAO_FOLHA_PRIMARIA':1}
            for r,count in roles.items():
                c.executemany('INSERT INTO evidencias VALUES(?,?,?,?)',[(id,r,f'https://example.invalid/{r}/{i}','Localizador fictício') for i in range(count)])
    if profile=='legado-v2':
        eid='UNICAMP:F1:2021:D1:EG';ctx=eid+':CTX24-25'
        c.execute('INSERT INTO contextos_fatuais VALUES(?,?,?,?,0,1,0)',(ctx,eid,'UNICAMP:F1:2021:EG:CTX24-25','Fatos inteiramente sintéticos'))
        c.executemany('INSERT INTO contexto_ocorrencias VALUES(?,?)',[(ctx,eid+f':{n}') for n in [24,25]])
    if profile=='legado-v2':
        for (id,) in c.execute('SELECT posicao FROM recibos_delta').fetchall():
            a=c.execute('SELECT representacao_factual,tags,habilidade,inicio,dica1,dica2,resolucao_autoral,erro_comum,observacao FROM apoios WHERE posicao=?',(id,)).fetchone()
            payload=[a[0],*a[1].split(';'),a[2],a[3],[a[4],a[5]],a[6],a[7],a[8]]
            if not id.endswith('QZ:45'):payload.append('UNICAMP:F1:2021:EG:CTX24-25' if id[-2:] in ['24','25'] else None)
            options=[x[0] for x in c.execute('SELECT representacao_factual FROM alternativas WHERE posicao=? ORDER BY rotulo',(id,))]
            sources=[{'url':x[0],'localizador':x[1]} for x in c.execute("SELECT url,localizador FROM evidencias WHERE posicao=? AND papel='ITEM_INDIVIDUAL_SECUNDARIO' ORDER BY rowid",(id,))]
            c.execute('UPDATE recibos_delta SET hash_payload=?,hash_opcoes=?,hash_evidencias_individuais=? WHERE posicao=?',(compact(payload),compact(options),compact(sources),id))
    c.commit()
    tables={x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    counts={k:(c.execute('SELECT count(*) FROM '+t).fetchone()[0] if t in tables else 0) for k,t in {'provas':'provas','posicoes':'posicoes','apoios':'apoios','alternativas':'alternativas','evidencias':'evidencias','variantes_documentadas':'variantes_documentadas','condicionais':'apoios_condicionais','contextos':'contextos_fatuais','contexto_links':'contexto_ocorrencias','recibos_cas':'recibos_cas','recibos_delta':'recibos_delta'}.items()}
    states=dict(c.execute('SELECT estado,count(*) FROM posicoes GROUP BY estado'));c.close()
    return {'schema':'prepara.unicamp.legado.authority/1','scope':'PRIVATE_HOLD_ONLY','slot':slot,'geracao':gen,'profile':profile,'sha256':digest(Path(path).read_bytes()),'bytes':Path(path).stat().st_size,'counts':counts,'estados':states,'recibos':receipts,'qa_fisica':{'estado':'GO_SNAPSHOT_EXATO','sha256':dummy}}
