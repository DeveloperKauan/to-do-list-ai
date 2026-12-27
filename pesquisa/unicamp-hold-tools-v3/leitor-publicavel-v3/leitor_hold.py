"""Leitor editorial LOCAL de staging HOLD, somente consulta.
Não é API, autenticação, ou autorização para publicar. A flag explícita impede
uso acidental por chamadas comuns, mas só execute no ambiente privado autorizado.
Não há acesso a URLs, chave estruturada, treino, tentativa, nota ou ativação.
Leitura da solução é deliberada e contém resultado como parte da pedagogia.
O snapshot é pinado, lido em bytes uma vez, e deserializado apenas em memória.
"""
from __future__ import annotations
from pathlib import Path
import argparse
import hashlib
import json
import re
import sqlite3
import unicodedata

MAX_DB_BYTES=64*1024*1024
MAX_MANIFESTO_BYTES=64*1024
ESTADO_APOIO='HOLD_FATUAL_PRIVADO'
DOCUMENTAIS=frozenset({'HOLD_META','HOLD_VISUAL','HOLD_ANULACAO_ESPELHO','EXCLUSAO_ANULADA_PRIMARIA'})
ESTADOS=DOCUMENTAIS|{ESTADO_APOIO}
ESCOPO='Consulta editorial privada — não é transcrição oficial nem material liberado.'
ID_RE=re.compile(r'[A-Z][A-Z0-9_]{1,31}:F[12]:[0-9]{4}:[A-Z]{2}:[0-9]{2}')
LOCATOR_RE=re.compile(r'(?:https?://|ftp://|file://|www\.|sandbox:|skill://|/agent_notes/|/workspace/|/home/agent/|libfile_[A-Za-z0-9_]+|libdir_[A-Za-z0-9_]+|file_[A-Za-z0-9]{16,})',re.I)
LOT_RE=re.compile(r'[A-Z][A-Z0-9_]{1,31}:F[12]:[0-9]{4}:[A-Z]{2}')
PAR_RE=re.compile(r'[A-Z]{2}')
REQUIRED_SCHEMA={
 'lotes':{'id':'TEXT','edicao':'INTEGER','fase':'INTEGER','par_canonico':'TEXT','total_posicoes':'INTEGER','hash_prova_integral':'TEXT','bytes_prova_integral':'INTEGER','prova_integral_custodia':'INTEGER'},
 'posicoes':{'id':'TEXT','lote':'TEXT','numero':'INTEGER','estado':'TEXT','motivo':'TEXT','pagina_oficial':'INTEGER','publicacao':'INTEGER','treino':'INTEGER','score':'INTEGER','texto_oficial_integral':'INTEGER'},
 'materiais_privados':{'ocorrencia':'TEXT','tipo':'TEXT','enunciado_normalizado':'TEXT','tags':'TEXT','habilidade':'TEXT','inicio':'TEXT','dica1':'TEXT','dica2':'TEXT','resolucao_autoral':'TEXT','observacao':'TEXT','autorizacao_treino':'INTEGER','qa_independente':'INTEGER'},
 'alternativas_privadas':{'ocorrencia':'TEXT','letra':'TEXT','representacao':'TEXT'}
}
REQUIRED_PK={'lotes':('id',),'posicoes':('id',),'materiais_privados':('ocorrencia',),'alternativas_privadas':('ocorrencia','letra')}
REQUIRED_FK={'posicoes':('lotes','lote','id'),'materiais_privados':('posicoes','ocorrencia','id'),'alternativas_privadas':('materiais_privados','ocorrencia','ocorrencia')}


class ConsultaRecusada(ValueError):
    pass

def exigir(cond, msg):
    if not cond: raise ConsultaRecusada(msg)

def sem_chaves_duplicadas(items):
    result={}
    for k,v in items:
        exigir(k not in result,'Manifesto ambíguo; propriedade duplicada.')
        result[k]=v
    return result

def ler_manifesto(path):
    # A autoridade que escolhe o manifesto local é separada. Isto verifica
    # integridade em relação ao manifesto fornecido, não assinatura/autenticidade.
    try:
        with Path(path).open('rb') as f: data=f.read(MAX_MANIFESTO_BYTES+1)
    except OSError: raise ConsultaRecusada('Manifesto local indisponível') from None
    exigir(0<len(data)<=MAX_MANIFESTO_BYTES,'Manifesto local excede o limite.')
    try:
        m=json.loads(data,object_pairs_hook=sem_chaves_duplicadas)
    except (UnicodeDecodeError,json.JSONDecodeError): raise ConsultaRecusada('Manifesto JSON inválido') from None
    exigir(type(m) is dict,'Manifesto deve ser um objeto.')
    sha=m.get('sha256'); size=m.get('bytes'); expected=m.get('counts'); exame=m.get('exame')
    exigir(type(exame) is str and re.fullmatch(r'[A-Z][A-Z0-9_]{1,31}',exame) is not None,'Manifesto deve indicar um único exame explícito e canônico.')
    proteger_saida(exame)
    exigir(type(sha) is str and re.fullmatch(r'[a-f0-9]{64}',sha) is not None,'Digest inválido')
    exigir(type(size) is int and 0<size<=MAX_DB_BYTES,'Tamanho de snapshot inválido')
    exigir(type(expected) is dict and set(expected)<=ESTADOS and expected,'Estados de manifesto inválidos')
    exigir(all(type(n) is int and 0<=n<=1000000 for n in expected.values()),'Contagens inválidas')
    counts={s:expected.get(s,0) for s in sorted(ESTADOS)}
    exigir(sum(counts.values())>0,'Manifesto sem posições')
    return sha,size,counts,exame

def proteger_saida(value):
    # Conteúdo livre também precisa passar: não liberar localizadores de PDFs
    # por acidente se eles estiverem dentro de observações ou material.
    if isinstance(value,str):
        exigir(LOCATOR_RE.search(value) is None,'Resposta editorial recusada: contém um localizador externo ou interno reconhecido.')
    elif isinstance(value,list):
        for i in value: proteger_saida(i)
    elif isinstance(value,dict):
        for k,v in value.items():
            proteger_saida(k); proteger_saida(v)
    return value

def texto_valido(v):
    exigir(type(v) is str and bool(v.strip()) and len(v)<=100000 and '\x00' not in v,'Material editorial incompleto ou inválido.')
    # Known locator patterns only, not a generic content-redaction or DLP claim.
    proteger_saida(v)

def zero(v):
    return type(v) is int and v==0

def validate_shape(con,expected,exame):
    # Fixed table roles, actual PK/FK declarations, and row joins. SQLite
    # integrity/FK checks alone do not catch absent declarations or NULL gates.
    for table,requirements in REQUIRED_SCHEMA.items():
        entry=con.execute("SELECT type FROM sqlite_master WHERE name=?",(table,)).fetchone()
        exigir(entry==('table',),'Tabela requerida ausente ou não é tabela física.')
        info=con.execute('PRAGMA table_xinfo('+table+')').fetchall()
        cols={r[1]:r for r in info}
        exigir(all(k in cols and cols[k][2].upper()==typ and cols[k][6]==0 for k,typ in requirements.items()),'Colunas físicas requeridas ausentes ou tipo inválido.')
        pk=tuple(r[1] for r in sorted((r for r in info if r[5]>0),key=lambda r:r[5]))
        exigir(pk==REQUIRED_PK[table],'Chave primária estrutural incompatível.')
        if table in REQUIRED_FK:
            ref=REQUIRED_FK[table]
            # each required reference is a single-column declared FK
            grouped={}
            for fk in con.execute('PRAGMA foreign_key_list('+table+')'):
                grouped.setdefault(fk[0],[]).append(fk)
            exigir(any(len(g)==1 and (g[0][2],g[0][3],g[0][4])==ref for g in grouped.values()),'Vínculo FK requerido não declarado.')
    lots={};trios=set()
    for i,y,phase,par,total,h,b,custody in con.execute('SELECT id,edicao,fase,par_canonico,total_posicoes,hash_prova_integral,bytes_prova_integral,prova_integral_custodia FROM lotes'):
        exigir(type(i) is str and LOT_RE.fullmatch(i) and type(y) is int and 1900<=y<=2100 and type(phase) is int and phase in (1,2) and type(par) is str and PAR_RE.fullmatch(par) and par[0]!=par[1],'Identidade canônica do lote inválida.')
        prefix,_,_,_=i.split(':')
        exigir(prefix==exame,'Lote de exame não autorizado pelo manifesto.')
        exigir(i==f'{exame}:F{phase}:{y:04d}:{par}','Lote, edição, fase e par não congruentes.')
        trio=(y,phase,par)
        exigir(trio not in trios,'Lote lógico repetido: edição, fase e par.')
        trios.add(trio)
        exigir(type(total) is int and 1<=total<=72,'Total nominal inválido.')
        exigir(h is None and b is None and zero(custody),'Afirmação de custódia incompatível com leitor HOLD.')
        exigir(i not in lots,'Lote repetido.')
        lots[i]=total
    positions={};per_lot={i:set() for i in lots};counts={s:0 for s in ESTADOS}
    for i,lot,num,state,reason,page,pub,train,score,literal in con.execute('SELECT id,lote,numero,estado,motivo,pagina_oficial,publicacao,treino,score,texto_oficial_integral FROM posicoes'):
        exigir(type(i) is str and ID_RE.fullmatch(i) and type(lot) is str and lot in lots and type(num) is int and 1<=num<=72 and i==f'{lot}:{num:02d}','Posição sem identidade/parent canônico.')
        exigir(i not in positions and num not in per_lot[lot],'Posição repetida.')
        exigir(type(state) is str and state in ESTADOS,'Estado de posição inválido.')
        exigir(page is None and all(zero(v) for v in (pub,train,score,literal)),'Gate HOLD por posição diferente de zero exato.')
        texto_valido(reason)
        positions[i]=state; per_lot[lot].add(num); counts[state]+=1
    exigir(counts==expected,'Distribuição HOLD divergente.')
    exigir(all(len(per_lot[lot])==total and per_lot[lot]==set(range(1,total+1)) for lot,total in lots.items()),'Posições nominais ausentes ou órfãs.')
    supported={i for i,s in positions.items() if s==ESTADO_APOIO}
    materials=set()
    for row in con.execute('SELECT ocorrencia,tipo,enunciado_normalizado,tags,habilidade,inicio,dica1,dica2,resolucao_autoral,observacao,autorizacao_treino,qa_independente FROM materiais_privados'):
        i,typ,*rest=row
        fields=rest[:-2]; train,qa=rest[-2:]
        exigir(type(i) is str and i in supported and i not in materials,'Material sem posição HOLD factual única.')
        exigir(typ=='REPRESENTACAO_FATUAL_NORMALIZADA','Tipo de material inválido.')
        exigir(zero(train) and zero(qa),'Gate editorial por material diferente de zero exato.')
        for value in fields: texto_valido(value)
        materials.add(i)
    exigir(materials==supported,'Material faltante ou não vinculado.')
    options={i:set() for i in supported}
    for i,letter,body in con.execute('SELECT ocorrencia,letra,representacao FROM alternativas_privadas'):
        exigir(type(i) is str and i in supported and type(letter) is str and letter in ('A','B','C','D') and letter not in options[i],'Alternativa inválida, órfã ou repetida.')
        texto_valido(body)
        options[i].add(letter)
    exigir(all(v==set('ABCD') for v in options.values()),'Opções inválidas ou incompletas.')

def normal(s):
    # Sem parser de linguagem de consulta ou SQL; apenas substring de tokens factuais.
    normalized=s.replace('∩',' intersecao ').replace('∪',' uniao ')
    return ' '.join(''.join(ch for ch in unicodedata.normalize('NFKD',normalized.casefold()) if not unicodedata.combining(ch)).split())

def texto_filtro(value,nome):
    if value is None: return ''
    exigir(type(value) is str and len(value)<=160,f'{nome} inválido ou longo demais')
    return normal(value)

def caderno_par(value):
    if value is None: return None
    exigir(type(value) is str,'Informe o par de cadernos, por exemplo QZ ou Q/Y.')
    p=value.strip().upper()
    exigir(re.fullmatch(r'[A-Z]{2}|[A-Z]/[A-Z]',p) is not None,'Use o par explícito, por exemplo QZ ou Q/Y. Não inferimos uma variante pela letra isolada.')
    return p.replace('/','')

def filtros(edicao,fase,caderno,tema,busca,offset,limite):
    exigir(edicao is None or (type(edicao) is int and 1900<=edicao<=2100),'Edição inválida')
    exigir(fase is None or (type(fase) is int and fase in (1,2)),'Fase inválida')
    exigir(type(offset) is int and 0<=offset<=1000000,'Offset inválido')
    exigir(type(limite) is int and 1<=limite<=72,'Limite deve estar entre 1 e 72')
    return edicao,fase,caderno_par(caderno),texto_filtro(tema,'Tema'),texto_filtro(busca,'Busca')

def coincide(query,haystack):
    if not query: return True
    value=normal(' '.join(str(v) for v in haystack))
    return all(t in value for t in query.split())

def janela(rows,offset,limite):
    registros=rows[offset:offset+limite]
    return {'total':len(rows),'quantidade':len(registros),'offset':offset,'limite':limite,'registros':registros,'escopo':ESCOPO}

def permitir_somente_leitura(action,arg1,arg2,db_name,trigger):
    # É defesa em profundidade. Não existe interface para SQL arbitrário.
    if action in (sqlite3.SQLITE_SELECT,sqlite3.SQLITE_READ):
        return sqlite3.SQLITE_OK
    if action==sqlite3.SQLITE_FUNCTION and (arg2 or '').casefold() in ('count','sum'):
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY

class LeitorHold:
    def __init__(self,arquivo:Path,manifesto:Path,*,modo_privado:bool=False):
        exigir(modo_privado is True,'Uso exclusivamente editorial privado; confirmação explícita necessária.')
        digest,size,esperado,exame=ler_manifesto(manifesto)
        try:
            # Read exactly one sequence of bytes, then hash what we actually deserialize.
            with Path(arquivo).open('rb') as f: raw=f.read(size+1)
        except OSError:
            raise ConsultaRecusada('Snapshot HOLD indisponível') from None
        exigir(len(raw)==size and hashlib.sha256(raw).hexdigest()==digest,'Snapshot HOLD não corresponde ao pino aceito.')
        con=sqlite3.connect(':memory:')
        try:
            exigir(hasattr(con,'deserialize'),'SQLite sem desserialização; não há fallback permissivo.')
            con.deserialize(raw)
            con.execute('PRAGMA trusted_schema=OFF')
            con.execute('PRAGMA query_only=ON')
            exigir(con.execute('PRAGMA integrity_check').fetchone()==('ok',),'Integridade inválida')
            exigir(not con.execute('PRAGMA foreign_key_check').fetchall(),'Relacionamentos inválidos')
            validate_shape(con,esperado,exame)
            con.set_authorizer(permitir_somente_leitura)
            con.row_factory=sqlite3.Row
        except BaseException:
            con.close()
            raise
        self.__con=con
        self.__esperado=esperado
        self.__exame=exame

    def close(self):
        self.__con.close()
    def __enter__(self):
        return self
    def __exit__(self,exc_type,exc,tb):
        self.close()

    def resumo(self):
        estados=[dict(r) for r in self.__con.execute('SELECT l.edicao,l.fase,l.par_canonico AS caderno,p.estado,count(*) AS quantidade FROM posicoes p JOIN lotes l ON p.lote=l.id GROUP BY l.edicao,l.fase,l.par_canonico,p.estado ORDER BY l.edicao,p.estado')]
        n=self.__esperado[ESTADO_APOIO]; total=sum(self.__esperado.values())
        return proteger_saida({'exame':self.__exame,'total_posicoes':total,'apoios_factuais':n,'documentais':total-n,'por_estado':dict(self.__esperado),'por_edicao':estados,'escopo':ESCOPO})

    def listar_apoios(self,*,edicao=None,fase=None,caderno=None,tema=None,status=None,busca=None,offset=0,limite=24):
        exigir(status is None or status==ESTADO_APOIO,'Status não pertence ao conjunto de apoios. Consulte documental separadamente.')
        year,phase,par,term,q=filtros(edicao,fase,caderno,tema,busca,offset,limite)
        rows=[]
        sql="""SELECT p.id,l.edicao,l.fase,l.par_canonico AS caderno,p.numero,p.estado,m.tags,m.habilidade,m.enunciado_normalizado
        FROM materiais_privados m JOIN posicoes p ON p.id=m.ocorrencia JOIN lotes l ON l.id=p.lote
        WHERE p.estado='HOLD_FATUAL_PRIVADO' ORDER BY l.edicao,p.numero"""
        for r in self.__con.execute(sql):
            if year is not None and r['edicao']!=year: continue
            if phase is not None and r['fase']!=phase: continue
            if par is not None and r['caderno']!=par: continue
            if not coincide(term,(r['tags'],r['habilidade'])): continue
            if not coincide(q,(r['id'],r['edicao'],r['fase'],r['caderno'],r['numero'],r['tags'],r['habilidade'],r['enunciado_normalizado'])): continue
            rows.append({k:r[k] for k in ('id','edicao','fase','caderno','numero','estado','tags','habilidade')})
        return proteger_saida(janela(rows,offset,limite))

    def listar_documental(self,*,edicao=None,fase=None,caderno=None,status=None,busca=None,tema=None,offset=0,limite=24):
        exigir(status is None or (type(status) is str and status in DOCUMENTAIS),'Status não é documental. Consulte apoios separadamente.')
        year,phase,par,term,q=filtros(edicao,fase,caderno,tema,busca,offset,limite)
        exigir(not term,'Tema não está validado em posições documentais ou reservas.')
        rows=[]
        sql="""SELECT p.id,l.edicao,l.fase,l.par_canonico AS caderno,p.numero,p.estado,p.motivo
        FROM posicoes p JOIN lotes l ON l.id=p.lote
        WHERE p.estado!='HOLD_FATUAL_PRIVADO' ORDER BY l.edicao,p.numero"""
        for r in self.__con.execute(sql):
            if status is not None and r['estado']!=status: continue
            if year is not None and r['edicao']!=year: continue
            if phase is not None and r['fase']!=phase: continue
            if par is not None and r['caderno']!=par: continue
            if not coincide(q,(r['id'],r['edicao'],r['fase'],r['caderno'],r['numero'],r['estado'],r['motivo'])): continue
            rows.append(dict(r))
        return proteger_saida(janela(rows,offset,limite))

    def __id_apoiado(self,id_material):
        exigir(type(id_material) is str and ID_RE.fullmatch(id_material) is not None,'Identificador inválido')
        r=self.__con.execute("SELECT p.id FROM posicoes p JOIN materiais_privados m ON m.ocorrencia=p.id WHERE p.id=? AND p.estado='HOLD_FATUAL_PRIVADO'",(id_material,)).fetchone()
        exigir(r is not None,'Material factual HOLD não encontrado; posições documentais não têm conteúdo consultável.')
        return r['id']

    def abrir_apoio(self,id_material):
        id_material=self.__id_apoiado(id_material)
        r=self.__con.execute("""SELECT p.id,l.edicao,l.fase,l.par_canonico AS caderno,p.numero,p.estado,m.tipo,m.enunciado_normalizado,m.tags,m.habilidade,m.inicio,m.dica1,m.dica2,m.observacao
        FROM materiais_privados m JOIN posicoes p ON p.id=m.ocorrencia JOIN lotes l ON l.id=p.lote WHERE p.id=?""",(id_material,)).fetchone()
        opcoes=[{'opcao':row['letra'],'texto':row['representacao']}
                for row in self.__con.execute('SELECT letra,representacao FROM alternativas_privadas WHERE ocorrencia=? ORDER BY letra',(id_material,))]
        exigir([i['opcao'] for i in opcoes]==list('ABCD'),'Alternativas incompletas')
        return proteger_saida({
          **{k:r[k] for k in ('id','edicao','fase','caderno','numero','estado','tipo','enunciado_normalizado','tags','habilidade','observacao')},
          'alternativas':opcoes,
          'orientacao':{'como_comecar':r['inicio'],'dicas':[r['dica1'],r['dica2']]},
          'resolucao_disponivel_sob_gesto':True,
          'escopo':ESCOPO
        })

    def abrir_resolucao(self,id_material,*,confirmar_spoiler=False):
        exigir(confirmar_spoiler is True,'A resolução autoral inclui o resultado. Abra-a por escolha explícita, não por busca comum.')
        id_material=self.__id_apoiado(id_material)
        r=self.__con.execute("SELECT resolucao_autoral FROM materiais_privados WHERE ocorrencia=?",(id_material,)).fetchone()
        return proteger_saida({'id':id_material,'tipo':'EXPLICACAO_PEDAGOGICA_PRIVADA','aviso':'Contém o resultado e, quando presente na explicação, referência didática às opções. Não é uma chave oficial nem resposta pontuável.','explicacao_autoral':r['resolucao_autoral'],'escopo':ESCOPO})

    def executar(self,acao,**kwargs):
        # Allowlist; never getattr driven by user action.
        mapear={'resumo':self.resumo,'apoios':self.listar_apoios,'documental':self.listar_documental,'abrir_apoio':self.abrir_apoio,'abrir_resolucao':self.abrir_resolucao}
        exigir(type(acao) is str and acao in mapear,'Ação recusada: somente consulta editorial. Tentativa, resposta, ativação, exportação pública e pontuação não existem neste leitor.')
        return mapear[acao](**kwargs)

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--consulta-privada',action='store_true',help='Confirma que a execução ocorre em ambiente editorial privado autorizado; não é autenticação.')
    p.add_argument('--arquivo',type=Path,required=True,help='Snapshot local explicitamente fornecido.')
    p.add_argument('--manifesto',type=Path,required=True,help='Manifesto local de integridade, escolhido pela autoridade editorial.')
    sub=p.add_subparsers(dest='acao',required=True)
    sub.add_parser('resumo')
    for acao in ('apoios','documental'):
        x=sub.add_parser(acao)
        x.add_argument('--edicao',type=int)
        x.add_argument('--fase',type=int)
        x.add_argument('--caderno')
        x.add_argument('--tema')
        x.add_argument('--status')
        x.add_argument('--busca')
        x.add_argument('--offset',type=int,default=0)
        x.add_argument('--limite',type=int,default=24)
    x=sub.add_parser('abrir_apoio')
    x.add_argument('id_material')
    x=sub.add_parser('abrir_resolucao')
    x.add_argument('id_material')
    x.add_argument('--confirmar-spoiler',action='store_true')
    args=vars(p.parse_args(argv))
    flag=args.pop('consulta_privada'); arquivo=args.pop('arquivo'); manifesto=args.pop('manifesto'); acao=args.pop('acao')
    try:
        with LeitorHold(arquivo,manifesto,modo_privado=flag) as leitor:
            resultado=leitor.executar(acao,**args)
    except ConsultaRecusada as err:
        p.error(str(err))
    print(json.dumps(resultado,ensure_ascii=False,indent=2))
    return 0

if __name__=='__main__':
    raise SystemExit(main())
