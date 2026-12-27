"""Local private consultation reader for historical Unicamp HOLD snapshots.

No HTTP endpoint or identity provider. The private-mode flag is only a parallel
safety boundary, not authentication. Caller must supply a pre-approved local
authority, fixed slot and generation; never generate authority from untrusted
bytes. Snapshot bytes are checked before SQLite parses them. No key, raw URL,
source receipt, score, attempt, publication or mutation is exported.
"""
import hashlib
import json
import os
import re
import sqlite3
import stat
import unicodedata
from pathlib import Path
from collections import Counter
from urllib.parse import urlsplit

class Recusado(ValueError):pass
def ck(x,msg):
    if not x:raise Recusado(msg)
def digest(x):return hashlib.sha256(x).hexdigest()
def compact(x):return digest(json.dumps(x,ensure_ascii=False,separators=(',',':')).encode())
def ishex(s):return type(s) is str and re.fullmatch('[0-9a-f]{64}',s) is not None
def iz(x):return type(x) is int and x==0
def i1(x):return type(x) is int and x==1
def normalize(x):return ''.join(c for c in unicodedata.normalize('NFD',x.casefold()) if unicodedata.category(c)!='Mn')
PRIVATE_LOCATOR=re.compile(r'(?i)(?:[a-z][a-z0-9+.-]*://|data:|mailto:|www\.)|(?:^|[^\w])(?:libfile_|libdir_|file_[0-9a-f]{12,})|/agent_notes(?:/|\b)|/workspace(?:/|\b)|/home/agent(?:/|\b)|[a-z]:\\\\(?:users|windows|temp)\\\\')
KEY_FIELDS={'chave_documental_observada','gabarito','resposta_correta','score','alternativa_correta','chave'}
SCHEMA={
'legado-v1':'c83b54cffb675fd7973048b63ae037654b25beda192b45ab0d8827711a265a0f',
'espelhos-v1':'22f3f008dc6228dad54c3828150d4071dbad0cee4a85cb2a05c65c266b90b30b',
'legado-v2':'5f70029eb2e3b6ff7dbbddb14f089c1f4218c2af7a709c5cdb581527051b9c33'}
GENERATIONS={
'2018-qx-v1':('2018-qx','espelhos-v1',[(2018,1,'QX','2017-11-19',90)]),
'2019-qx-v1':('2019-qx','espelhos-v1',[(2019,1,'QX','2018-11-18',90)]),
'2020-qx-v1':('2020-qx','legado-v1',[(2020,1,'QX','2019-11-17',90)]),
'2021-2022-dias-v1':('2021-2022-dias','legado-v1',[(2021,1,'EG','2021-01-06',72),(2021,2,'QZ','2021-01-07',72),(2022,1,'QX','2021-11-07',72)]),
'2021-2022-dias-v2-eg8-qz45':('2021-2022-dias','legado-v2',[(2021,1,'EG','2021-01-06',72),(2021,2,'QZ','2021-01-07',72),(2022,1,'QX','2021-11-07',72)])}
COUNT_KEYS={'provas','posicoes','apoios','alternativas','evidencias','variantes_documentadas','condicionais','contextos','contexto_links','recibos_cas','recibos_delta'}
DOC_STATUS={'HOLD_DOCUMENTAL','HOLD_VISUAL','EXCLUSAO_PRIMARIA_DOCUMENTAL','HOLD_ANULADA_ESPELHO'}
ALL_STATUS=DOC_STATUS|{'APOIO_FACTUAL_HOLD','HOLD_CONDICIONAL'}
MIRROR='ESPELHOS_DOCUMENTAIS_CONCORDANTES_NAO_DEFINITIVOS'
PRIM='PRIMARIA_DOCUMENTAL_PUBLICADA_NAO_DEFINITIVA'
HIST='PRIMARIA_HISTORICA_ESPELHO_ATUAL_NAO_DEFINITIVA'
PROVA_PAIRS={
(2021,1):{'EG':(1,None),'FH':(2,None),'JL':(3,None),'KM':(4,None)},
(2021,2):{'QZ':(1,48),'RY':(2,28),'SX':(3,44),'TW':(4,64)},
(2022,1):{'QX':(1,42),'RW':(2,2),'SZ':(3,58),'TY':(4,26)}}
MIRROR_ROLES={2018:('FOLHA_ESPELHO_QUANTA','FOLHA_ESPELHO_ABRIL'),2019:('FOLHA_ESPELHO_OBJETIVO','FOLHA_ESPELHO_QUANTA'),2020:('FOLHA_ESPELHO_ETAPA','FOLHA_ESPELHO_OBJETIVO')}
AUTH_KEYS={'schema','scope','slot','geracao','profile','sha256','bytes','counts','estados','recibos','qa_fisica'}
MUTATION_ERROR='Somente consulta privada HOLD; tentativa, pontuação e publicação desabilitadas.'

def safe(value,none=False):
    if value is None and none:return None
    ck(type(value) is str and bool(value.strip()) and len(value)<=30000,'Campo textual ausente/inválido.')
    ck(not PRIVATE_LOCATOR.search(value) and '\x00' not in value,'Localizador privado/URL em campo de consulta.')
    return value

def read_exact(path,expected,size):
    p=Path(path)
    ck(type(size) is int and 4096<=size<=32*1024*1024 and ishex(expected),'Autoridade de arquivo inválida.')
    try:
        before=p.lstat()
        ck(stat.S_ISREG(before.st_mode) and stat.S_IMODE(before.st_mode)==0o600 and before.st_nlink==1,'Arquivo deve ser privado, regular e sem alias físico.')
        ck(before.st_size==size,'Tamanho do snapshot divergente.')
        flags=os.O_RDONLY|getattr(os,'O_NOFOLLOW',0)|getattr(os,'O_CLOEXEC',0)
        fd=os.open(p,flags)
        with os.fdopen(fd,'rb') as f:
            st=os.fstat(f.fileno())
            ck((st.st_dev,st.st_ino)==(before.st_dev,before.st_ino) and stat.S_IMODE(st.st_mode)==0o600 and st.st_nlink==1 and st.st_size==size,'Custódia do arquivo mudou.')
            raw=f.read(size+1);end=os.fstat(f.fileno())
            ck((st.st_dev,st.st_ino,st.st_size,st.st_mtime_ns,st.st_ctime_ns)==(end.st_dev,end.st_ino,end.st_size,end.st_mtime_ns,end.st_ctime_ns) and stat.S_IMODE(end.st_mode)==0o600 and end.st_nlink==1,'Arquivo mudou durante leitura.')
        ck(len(raw)==size and digest(raw)==expected,'Digest de geração divergente.')
        ck(raw.startswith(b'SQLite format 3\x00'),'Snapshot não SQLite.')
        return raw
    except OSError as exc:raise Recusado('Snapshot privado inacessível.') from exc

def authority(m,slot,gen):
    ck(type(m) is dict and set(m)==AUTH_KEYS,'Contrato de autoridade inválido.')
    ck(type(slot) is str and type(gen) is str and gen in GENERATIONS,'Geração não reconhecida.')
    expected_slot,profile,exams=GENERATIONS[gen]
    ck(m['schema']=='prepara.unicamp.legado.authority/1' and m['scope']=='PRIVATE_HOLD_ONLY' and slot==expected_slot and m['slot']==slot and m['geracao']==gen and m['profile']==profile,'Slot/geração divergente.')
    qa=m['qa_fisica']
    ck(type(qa) is dict and set(qa)=={'estado','sha256'} and qa['estado']=='GO_SNAPSHOT_EXATO' and ishex(qa['sha256']),'QA física não autorizada.')
    counts=m['counts']
    ck(type(counts) is dict and set(counts)==COUNT_KEYS and all(type(v) is int and v>=0 for v in counts.values()),'Cardinalidades de autoridade inválidas.')
    ck(counts['provas']==len(exams) and counts['posicoes']==sum(x[4] for x in exams) and counts['alternativas']==4*counts['apoios'],'Escopo nominal não confere.')
    ck(type(m['estados']) is dict and set(m['estados'])<=ALL_STATUS and all(type(v) is int and v>0 for v in m['estados'].values()) and sum(m['estados'].values())==counts['posicoes'],'Partição inválida.')
    receipts=m['recibos']
    ck(type(receipts) is dict and receipts and all(type(k) is str and type(v) is list and len(v)==2 and ishex(v[0]) and type(v[1]) is int and v[1]>0 for k,v in receipts.items()),'Pinos de entrada inválidos.')
    return profile,exams

class LeitorLegado:
    def __init__(self,arquivo,autoridade,*,slot_esperado,geracao_esperada,modo_privado=False):
        ck(modo_privado is True,'Acesso exclusivamente privado.')
        # Avoid holding a mutable caller-owned dict as authorization.
        ck(type(autoridade) is dict,'Autoridade inválida.')
        try:self._authority=json.loads(json.dumps(autoridade,ensure_ascii=False,allow_nan=False))
        except (TypeError,ValueError) as exc:raise Recusado('Autoridade não serializável.') from exc
        self._profile,exams=authority(self._authority,slot_esperado,geracao_esperada)
        raw=read_exact(arquivo,self._authority['sha256'],self._authority['bytes'])
        c=sqlite3.connect(':memory:')
        try:
            c.deserialize(raw);c.row_factory=sqlite3.Row
            c.execute('PRAGMA trusted_schema=OFF');c.execute('PRAGMA query_only=ON')
            self._validate(c,exams)
            self._db=c
            self._closed=False
        except (sqlite3.Error,Recusado,ValueError,KeyError,TypeError) as exc:
            c.close()
            if isinstance(exc,Recusado):raise
            raise Recusado('Snapshot HOLD rejeitado na verificação estrutural.') from exc
    def close(self):
        if not self._closed:
            self._db.close();self._closed=True
    def _active(self):ck(not self._closed,"Consulta encerrada.")
    def __enter__(self):return self
    def __exit__(self,*args):self.close()
    def _validate(self,c,exams):
        rows=[tuple(r) for r in c.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name")]
        ck(compact(rows)==SCHEMA[self._profile],'Schema de geração divergente.')
        ck(c.execute('PRAGMA integrity_check').fetchone()[0]=='ok' and not c.execute('PRAGMA foreign_key_check').fetchall(),'Integridade SQLite inválida.')
        tables={r[1] for r in rows}
        counts={k:(c.execute('SELECT count(*) FROM '+t).fetchone()[0] if t in tables else 0) for k,t in {'provas':'provas','posicoes':'posicoes','apoios':'apoios','alternativas':'alternativas','evidencias':'evidencias','variantes_documentadas':'variantes_documentadas','condicionais':'apoios_condicionais','contextos':'contextos_fatuais','contexto_links':'contexto_ocorrencias','recibos_cas':'recibos_cas','recibos_delta':'recibos_delta'}.items()}
        ck(counts==self._authority['counts'],'Cardinalidade snapshot divergente.')
        ck(dict(c.execute('SELECT estado,count(*) FROM posicoes GROUP BY estado'))==self._authority['estados'],'Partição snapshot divergente.')
        ck({r['papel']:[r['sha256'],r['bytes']] for r in c.execute('SELECT papel,sha256,bytes FROM recibo_fonte')}==self._authority['recibos'],'Vínculo de pinos divergente.')
        self._exams={r['id']:r for r in c.execute('SELECT * FROM provas')}
        ck({(r['edicao'],r['dia'],r['variante_canonica'],r['data_aplicacao'],r['nominais']) for r in self._exams.values()}==set(exams),'Provas/dias não conferem.')
        for eid,r in self._exams.items():
            y,day,pair=r['edicao'],r['dia'],r['variante_canonica']
            ck(eid==f'UNICAMP:F1:{y}:D{day}:{pair}' and r['fase']==1 and all(iz(r[k]) for k in ['prova_integral','folha_definitiva']),'Identidade ou gate de prova.')
            ck(r['origem_folha']==(MIRROR if y<=2020 else HIST if (y,day)==(2021,2) else PRIM),'Autoridade de prova divergente.')
            safe(r['grupo'])
            variant={x['par']:(x['pagina_folha'],x['anulada_primaria_na_folha']) for x in c.execute('SELECT * FROM variantes_documentadas WHERE prova=?',(eid,))}
            ck(variant==PROVA_PAIRS.get((y,day),{'QX':(1,None)}),'Variante própria ou anulação divergente.')
            ck(all(iz(x[0]) for x in c.execute('SELECT mapeamento_transversal FROM variantes_documentadas WHERE prova=?',(eid,))),'Alias transversal indevido.')
            ck([x[0] for x in c.execute('SELECT numero FROM posicoes WHERE prova=? ORDER BY numero',(eid,))]==list(range(1,r['nominais']+1)),'Denominador por prova divergente.')
        self._positions={r['id']:r for r in c.execute('SELECT * FROM posicoes ORDER BY prova,numero')}
        self._supports={r['posicao']:r for r in c.execute('SELECT * FROM apoios')}
        self._conds={r['posicao']:r for r in c.execute('SELECT * FROM apoios_condicionais')} if 'apoios_condicionais' in tables else {}
        self._alts={}
        for x in c.execute('SELECT posicao,rotulo,representacao_factual FROM alternativas ORDER BY posicao,rotulo'):
            self._alts.setdefault(x['posicao'],[]).append({'rotulo':x['rotulo'],'representacao':safe(x['representacao_factual'])})
        self._roles={}
        for e in c.execute('SELECT posicao,papel,url,localizador FROM evidencias'):
            u=urlsplit(e['url'])
            ck(u.scheme=='https' and u.hostname and u.username is None and u.password is None and type(e['localizador']) is str and bool(e['localizador'].strip()),'Evidência documental inválida.')
            self._roles.setdefault(e['posicao'],Counter())[e['papel']]+=1
        self._authority_rows={r['posicao']:r for r in c.execute('SELECT * FROM autoridade_apoio')} if 'autoridade_apoio' in tables else {}
        ck(not self._authority_rows or set(self._authority_rows)==set(self._supports),'Autoridade por apoio incompleta.')
        self._delta={r['posicao']:r for r in c.execute('SELECT * FROM recibos_delta')} if 'recibos_delta' in tables else {}
        for id,p in self._positions.items():
            e=self._exams[p['prova']];y,day,pair=e['edicao'],e['dia'],e['variante_canonica'];n=p['numero'];state=p['estado']
            ck(id==f"{e['id']}:{n:02d}" and p['pagina_oficial'] is None and state in ALL_STATUS,'Posição não canônica.')
            ck(all(iz(p[k]) for k in ['literal','publicado','treino','correcao','pontuavel','qa_liberacao','direitos_confirmados']),'Gate por posição indevido.')
            expected_origin=f'UNICAMP:F1:{y}:{pair}:{n:02d}' if y>=2021 else f"unicamp-ingresso-{y}/f1/{e['data_aplicacao']}/regular/qx/q{n}"
            ck(p['id_origem']==expected_origin if y>=2021 or state!='HOLD_DOCUMENTAL' else p['id_origem'] is None,'ID de origem divergente.')
            support=self._supports.get(id);cond=self._conds.get(id);alts=self._alts.get(id,[]);roles=self._roles.get(id,Counter())
            ck((support is not None)==(state=='APOIO_FACTUAL_HOLD') and (cond is not None)==(state=='HOLD_CONDICIONAL'),'Payload/estado divergente.')
            if support:
                ck([r['rotulo'] for r in alts]==list('ABCD') and len({r['representacao'] for r in alts})==4,'Alternativas incompletas.')
                for field in ('representacao_factual','tags','habilidade','inicio','dica1','dica2','resolucao_autoral'):safe(support[field])
                safe(support['erro_comum'],none=True);safe(support['observacao'],none=True)
                ck(support['revisao_conceitual_privada']=='QA_GO_HOLD','QA conceitual não atestada.')
                self._check_support_roles(id,y,day,n,roles)
            elif cond:
                ck(y in [2018,2019] and n==({2018:19,2019:62}[y]) and not alts and cond['tipo']=='APOIO_CONDICIONAL_NAO_EXERCICIO' and iz(cond['alternativas_selecionaveis']),'Condicional virou exercício.')
                for name in ('representacao_factual','tags','inicio','dica1','dica2','resolucao_condicional','erro_comum','observacao_qa'):safe(cond[name])
                ck(roles==Counter({'ITEM_INDIVIDUAL_SECUNDARIO':1,**{f:1 for f in MIRROR_ROLES[y]}}),'Autoridade condicional divergente.')
            else:
                ck(not alts,'Reserva com alternativas.')
                if state=='EXCLUSAO_PRIMARIA_DOCUMENTAL':
                    ck((y,day,n) in [(2021,2,48),(2022,1,42)],'Exclusão fora do par/dia.')
                    exp={'ANULACAO_FOLHA_PRIMARIA_HISTORICA':1,'ANULACAO_FOLHA_ESPELHO_ATUAL':1} if (y,day)==(2021,2) else {'ANULACAO_FOLHA_PRIMARIA':1}
                    ck(roles==Counter(exp),'Exclusão não comprovada.')
                elif state=='HOLD_ANULADA_ESPELHO':ck((y,n)==(2019,60) and roles==Counter({'ANULACAO_ESPELHO_OBJETIVO':1,'ANULACAO_ESPELHO_QUANTA':1,'RELATO_ANULACAO':1}),'Espelho indevidamente promovido.')
                else:ck(not roles,'Reserva ganhou evidência/material não aprovado.')
        self._contexts={r['id']:r for r in c.execute('SELECT * FROM contextos_fatuais')} if 'contextos_fatuais' in tables else {}
        self._context_links={}
        if self._contexts:
            ck(self._profile=='legado-v2' and len(self._contexts)==1,'Contexto fora de geração.')
            for ctx in self._contexts.values():
                ck(ctx['id']=='UNICAMP:F1:2021:D1:EG:CTX24-25' and ctx['prova']=='UNICAMP:F1:2021:D1:EG' and ctx['id_origem']=='UNICAMP:F1:2021:EG:CTX24-25' and iz(ctx['integral']) and iz(ctx['publicado']) and i1(ctx['sem_resposta']),'Contexto fora de escopo.')
                safe(ctx['fatos'])
                ids={x[0] for x in c.execute('SELECT posicao FROM contexto_ocorrencias WHERE contexto=?',(ctx['id'],))}
                ck(ids=={'UNICAMP:F1:2021:D1:EG:24','UNICAMP:F1:2021:D1:EG:25'} and all(self._positions[x]['prova']==ctx['prova'] for x in ids),'Contexto vinculado incorretamente.')
                self._context_links.update({i:ctx['id'] for i in ids})
        if self._profile=='legado-v2':
            ck(set(self._delta)=={f'UNICAMP:F1:2021:D1:EG:{n}' for n in [21,22,24,25,26,29,30,31]}|{'UNICAMP:F1:2021:D2:QZ:45'} and len(self._context_links)==2,'Delta por geração divergente.')
            for id,r in self._delta.items():
                kind='qz45' if id.endswith('QZ:45') else 'eg8'
                rec=self._authority['recibos']
                ck(r['autor_sha256']==rec['delta_autor-'+kind][0] and r['qa_sha256']==rec['delta_qa-'+kind][0] and all(ishex(r[k]) for k in ['pre_source_sha256','pre_staging_sha256','hash_payload','hash_opcoes','hash_evidencias_individuais']),'Recibo delta divergente.')
                a=self._supports[id];tags=a['tags'].split(';')
                ck(len(tags)==3,'Tags de delta fora de forma.')
                payload=[a['representacao_factual'],*tags,a['habilidade'],a['inicio'],[a['dica1'],a['dica2']],a['resolucao_autoral'],a['erro_comum'],a['observacao']]
                if kind=='eg8':
                    ctx=self._contexts.get(self._context_links.get(id));payload.append(ctx['id_origem'] if ctx is not None else None)
                options=[x['representacao'] for x in self._alts[id]]
                sources=[dict(x) for x in c.execute("SELECT url,localizador FROM evidencias WHERE posicao=? AND papel='ITEM_INDIVIDUAL_SECUNDARIO' ORDER BY rowid",(id,))]
                ck(compact(payload)==r['hash_payload'] and compact(options)==r['hash_opcoes'] and compact(sources)==r['hash_evidencias_individuais'],'Hash de payload delta divergente.')
        for r in c.execute('SELECT * FROM recibos_cas'):
            id=r['posicao'];a=self._supports.get(id)
            ck(a is not None and ishex(r['pre_sha256']) and ishex(r['post_sha256']) and r['pre_sha256']!=r['post_sha256'] and type(r['obrigatorio']) is int and r['obrigatorio'] in (0,1),'Recibo CAS inválido.')
            f={'dicas[0]':'dica1','dicas[1]':'dica2','habilidade_sugerida':'habilidade','representacao_factual_enunciado':'representacao_factual'}.get(r['campo'])
            ck(f is not None and digest(a[f].encode('utf-8'))==r['post_sha256'],'Pós-imagem CAS divergente.')
        self._counts=counts
    def _check_support_roles(self,id,y,d,n,roles):
        items=roles['ITEM_INDIVIDUAL_SECUNDARIO']
        if y<=2020:
            ck(roles==Counter({'ITEM_INDIVIDUAL_SECUNDARIO':2 if y==2020 else 1,**{x:1 for x in MIRROR_ROLES[y]}}),'Apoio espelhado indevidamente promovido.')
            return
        if self._profile=='legado-v2':
            auth=self._authority_rows.get(id);ck(auth is not None and iz(auth['definitiva']),'Autoridade de apoio ausente.')
            if (y,d,n)==(2021,2,45):
                ck(auth['estado']=='ESPELHO_ATUAL_SEM_PRIMARIA_NOMINAL' and iz(auth['primaria_nominal_atual']) and iz(auth['primaria_nominal_historica']) and i1(auth['espelho_atual']) and roles==Counter({'ITEM_INDIVIDUAL_SECUNDARIO':2,'FOLHA_ESPELHO_ATUAL':1}),'Q45 falsa primária.')
                return
            if (y,d)==(2021,2):ck(auth['estado']=='PRIMARIA_NOMINAL_HISTORICA_ESPELHO_ATUAL' and iz(auth['primaria_nominal_atual']) and i1(auth['primaria_nominal_historica']) and i1(auth['espelho_atual']),'D2 primária histórica divergente.')
            else:ck(auth['estado']=='PRIMARIA_NOMINAL_ATUAL' and i1(auth['primaria_nominal_atual']) and iz(auth['primaria_nominal_historica']),'Autoridade primária divergente.')
        if (y,d)==(2021,2):ck(items in (2,3) and roles==Counter({'ITEM_INDIVIDUAL_SECUNDARIO':items,'FOLHA_PRIMARIA_HISTORICA':1,'FOLHA_ESPELHO_ATUAL':1}),'D2 histórica não comprovada.')
        elif id in self._delta:ck(items==3 and roles==Counter({'ITEM_INDIVIDUAL_SECUNDARIO':3,'FOLHA_PRIMARIA_PUBLICADA':1,'FOLHA_ESPELHO_ATUAL':1}) and i1(self._authority_rows[id]['espelho_atual']),'EG delta primária/espelho divergente.')
        else:
            ck(items in (2,3) and roles==Counter({'ITEM_INDIVIDUAL_SECUNDARIO':items,'FOLHA_PRIMARIA_PUBLICADA':1}),'Primária documental divergente.')
            if self._profile=='legado-v2':ck(self._authority_rows[id]['espelho_atual']==int(y==2022),'Flag espelho divergente.')
    def _authority_of(self,id):
        p=self._positions[id];e=self._exams[p['prova']];s=p['estado']
        if s=='HOLD_DOCUMENTAL':return 'POSICAO_NOMINAL_NAO_REVISADA'
        if s=='HOLD_VISUAL':return 'RESERVA_VISUAL_SEM_PAYLOAD'
        if s=='HOLD_ANULADA_ESPELHO':return 'ANULACAO_INDICADA_ESPELHO_HOLD_SEM_PRIMARIA'
        if s=='EXCLUSAO_PRIMARIA_DOCUMENTAL':return 'ANULACAO_PRIMARIA_HISTORICA_ESPELHO_ATUAL' if e['origem_folha']==HIST else 'ANULACAO_PRIMARIA_DOCUMENTAL_NAO_DEFINITIVA'
        if id in self._authority_rows:return self._authority_rows[id]['estado']
        if e['origem_folha']==MIRROR:return 'ESPELHO_DOCUMENTAL_NAO_DEFINITIVO'
        if e['origem_folha']==HIST:return 'PRIMARIA_NOMINAL_HISTORICA_ESPELHO_ATUAL'
        return 'PRIMARIA_NOMINAL_ATUAL'
    def _meta(self,id):
        p=self._positions[id];e=self._exams[p['prova']]
        out={'id':id,'edicao':e['edicao'],'fase':e['fase'],'dia':e['dia'],'grupo':e['grupo'],'data_aplicacao':e['data_aplicacao'],'caderno':e['variante_canonica'],'numero':p['numero'],'estado':p['estado'],'autoridade':self._authority_of(id),'escopo':'CONSULTA_PRIVADA_HOLD','pontuavel':False}
        if id in self._supports:out.update(tags=self._supports[id]['tags'],habilidade=self._supports[id]['habilidade'])
        if id in self._conds:out.update(tags=self._conds[id]['tags'],condicional_nao_exercicio=True)
        return out
    def resumo(self):
        self._active()
        return {'slot':self._authority['slot'],'geracao':self._authority['geracao'],'escopo':'CONSULTA_PRIVADA_HOLD','counts':dict(self._counts),'estados':dict(self._authority['estados']),'provas':[{'edicao':e['edicao'],'fase':e['fase'],'dia':e['dia'],'grupo':e['grupo'],'data_aplicacao':e['data_aplicacao'],'caderno':e['variante_canonica'],'nominais':e['nominais'],'autoridade_documental':e['origem_folha']} for e in self._exams.values()]}
    def _listar(self,allowed,*,edicao=None,fase=None,dia=None,caderno=None,tema=None,busca=None,estado=None,limite=50,offset=0):
        self._active()
        for name,val in [('edicao',edicao),('fase',fase),('dia',dia)]:
            ck(val is None or type(val) is int and val>0,'Filtro inválido.')
        ck(caderno is None or type(caderno) is str and re.fullmatch('[A-Z]{2}',caderno) is not None,'Filtro de caderno inválido.')
        ck(estado is None or type(estado) is str and estado in allowed,'Estado fora da consulta.')
        ck(type(limite) is int and 1<=limite<=100 and type(offset) is int and 0<=offset<=10000,'Paginação inválida.')
        for q in [tema,busca]:ck(q is None or type(q) is str and 1<=len(q.strip())<=200 and not PRIVATE_LOCATOR.search(q),'Busca inválida.')
        # Never search solutions, hints, source URLs, keys or receipt fields.
        result=[]
        for id in sorted(self._positions,key=lambda x:(self._positions[x]['prova'],self._positions[x]['numero'])):
            p=self._positions[id];e=self._exams[p['prova']]
            if p['estado'] not in allowed or estado is not None and estado!=p['estado']:continue
            if any(v is not None and e[k]!=v for k,v in [('edicao',edicao),('fase',fase),('dia',dia),('variante_canonica',caderno)]):continue
            r=self._supports.get(id) or self._conds.get(id)
            if tema is not None and (r is None or normalize(tema) not in normalize(r['tags'])):continue
            if busca is not None:
                target=self._meta(id)
                search=' '.join([str(target[k]) for k in ('id','grupo','estado','autoridade')]+([r['representacao_factual'],r['tags']] if r is not None else []))
                if normalize(busca) not in normalize(search):continue
            result.append(self._meta(id))
        return {'total':len(result),'items':result[offset:offset+limite],'limite':limite,'offset':offset}
    def listar_apoios(self,**filters):return self._listar({'APOIO_FACTUAL_HOLD'},**filters)
    def listar_documental(self,**filters):return self._listar(DOC_STATUS,**filters)
    def listar_condicionais(self,**filters):return self._listar({'HOLD_CONDICIONAL'},**filters)
    def abrir_apoio(self,id):
        self._active()
        ck(type(id) is str and id in self._supports,'Apoio factual não disponível.')
        r=self._supports[id];out=self._meta(id);out.update(representacao_factual=r['representacao_factual'],alternativas=[dict(x) for x in self._alts[id]],como_comecar=r['inicio'],dicas=[r['dica1'],r['dica2']],aviso='Representação factual não literal, consulta sem tentativa/correção.')
        ctx=self._contexts.get(self._context_links.get(id))
        if ctx is not None:out['contexto_factual']={'id':ctx['id'],'fatos':ctx['fatos'],'integral':False,'sem_resposta':True}
        return out
    def abrir_resolucao(self,id,*,confirmar_spoiler=False):
        self._active()
        ck(confirmar_spoiler is True,'Resolução contém spoiler; confirme para abrir.')
        ck(type(id) is str and id in self._supports,'Apoio factual não disponível.')
        r=self._supports[id];return {**self._meta(id),'resolucao_autoral':r['resolucao_autoral'],'erro_comum':r['erro_comum'],'spoiler':True,'aviso':'Solução autoral completa; não equivale a gabarito operacional.'}
    def abrir_condicional(self,id,*,confirmar_spoiler=False):
        self._active()
        ck(type(id) is str and id in self._conds,'Apoio condicional não disponível.')
        ck(type(confirmar_spoiler) is bool,'Confirmação inválida.')
        r=self._conds[id];out={**self._meta(id),'representacao_factual_condicional':r['representacao_factual'],'como_comecar':r['inicio'],'dicas':[r['dica1'],r['dica2']],'aviso':'Consulta explicativa. Não é exercício nem tem resposta única atestada.'}
        if confirmar_spoiler:out.update(resolucao_condicional=r['resolucao_condicional'],erro_comum=r['erro_comum'],observacao_qa=r['observacao_qa'],spoiler=True)
        return out
    def tentar(self,*args,**kwargs):raise Recusado(MUTATION_ERROR)
    def pontuar(self,*args,**kwargs):raise Recusado(MUTATION_ERROR)
    def corrigir(self,*args,**kwargs):raise Recusado(MUTATION_ERROR)
    def publicar(self,*args,**kwargs):raise Recusado(MUTATION_ERROR)
    def ativar(self,*args,**kwargs):raise Recusado(MUTATION_ERROR)
