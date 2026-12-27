#!/usr/bin/env python3
"""Consolidate pinned private SQLite banks. No network, no student records, no release/scoring."""
import argparse, hashlib, json, pathlib, re, sqlite3, struct, os
if not __debug__: raise SystemExit("Run without -O; validation assertions must stay active")
ROOT=pathlib.Path(__file__).resolve().parent.parent
SOURCES=[
 ('provao','provao',None,'prepara-provas-privado-20261225/banco-questoes-provao-privado-v30.sqlite','90e1c41f775d8c6212327a05a0a81f033bf3ea1989befad7b14bcd468111c760'),
 ('enem','enem',None,'prepara-enem-alternativas-20261225/banco-questoes-enem-privado-v23.sqlite','3d5728ce387baa80ba75b9a803156b6d9188597e0289d5907bd4c1893d950594'),
 ('hold_enem','enem',None,'prepara-enem-hold-20261226/indice-hold.sqlite','49b81a72f0eb382dce179637cad2868063a33b2b8e50b4ae722d98f87dbbc2ad'),
 ('fuvest2018','fuvest',2018,'prepara-fuvest-alternativas-20261225/banco-questoes-fuvest-2018-privado-v2.sqlite','f876af633e5eba34a219d27b1e556dcb9ef137e95da9b09709071015e992c66d'),
 ('fuvest2019','fuvest',2019,'prepara-fuvest-alternativas-20261225/banco-questoes-fuvest-2019-privado-v2.sqlite','8aca1411347ec714763722ccfc82b11c18dffaead85837b2c9f412b55dc714ff'),
 ('fuvest2021','fuvest',2021,'prepara-fuvest-alternativas-20261225/banco-questoes-fuvest-2021-privado-v2.sqlite','301319201329bafa46b55d0712020424798b7bf5bd288a0935a5dbe4c485e3f7'),
 ('fuvest2022','fuvest',2022,'prepara-fuvest-alternativas-20261225/banco-questoes-fuvest-2022-privado-v2.sqlite','6cccc87b7177c71e1b0947de9e4a2b41be076e6fe2b83d412c9c5b594b1328a2'),
 ('fuvest2024','fuvest',2024,'prepara-fuvest-alternativas-20261225/banco-questoes-fuvest-privado-v3.sqlite','4c10624ccf0997b6806cdbe6a9defd699db4f793245efa75c85ddc801c7e7056'),
 ('fuvest2026','fuvest',2026,'prepara-fuvest-alternativas-20261225/banco-questoes-fuvest-2026-privado-v2.sqlite','fdc137092009cf5ac9eaace3f5100478c20efa44ace7f900c9ed6eab422e1a11'),
]
NAME=re.compile(r'^[a-zA-Z_][a-zA-Z0-9_]*$')
def ident(x):
    if not NAME.fullmatch(x): raise ValueError('unsupported SQL identifier')
    return '"'+x+'"'
def raw(slot,table): return 'raw_'+slot+'__'+table
def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def readonly(path): return path.resolve().as_uri()+'?mode=ro&immutable=1'
def row_digest(db,table,pk):
    # Canonical typed serialization, ordered by immutable primary key; never print values.
    h=hashlib.sha256(); n=0
    query='SELECT * FROM '+ident(table)+' ORDER BY '+','.join(ident(x) for x in pk)
    for row in db.execute(query):
        h.update(b'R'+len(row).to_bytes(4,'big'));n+=1
        for x in row:
            if x is None: tag, b=b'N', b''
            elif type(x) is int: tag,b=b'I',str(x).encode('ascii')
            elif type(x) is float: tag,b=b'F',struct.pack('>d',x)
            elif isinstance(x,str): tag,b=b'T',x.encode('utf-8')
            elif isinstance(x,bytes): tag,b=b'B',x
            else:raise TypeError(type(x))
            h.update(tag);h.update(len(b).to_bytes(8,'big'));h.update(b)
    return n,h.hexdigest()
def rewrite_table(ddl,table,slot,allowed):
    # The pinned sources use unquoted ASCII identifiers and plain tables.
    pattern=r'^CREATE\s+TABLE\s+'+re.escape(table)+r'\s*\('
    ddl,n=re.subn(pattern,'CREATE TABLE '+ident(raw(slot,table))+'(',ddl,count=1,flags=re.I)
    if n!=1: raise ValueError('unexpected table DDL '+table)
    def ref(m):
        target=m.group(1)
        if target not in allowed:raise ValueError('outside foreign key reference')
        return 'REFERENCES '+ident(raw(slot,target))
    return re.sub(r'\bREFERENCES\s+([A-Za-z_]\w*)',ref,ddl,flags=re.I)
def rewrite_index(ddl,name,table,slot):
    pat=r'^CREATE\s+(UNIQUE\s+)?INDEX\s+'+re.escape(name)+r'\s+ON\s+'+re.escape(table)+r'\s*\('
    ddl,n=re.subn(pat,lambda m:'CREATE '+(m.group(1) or '')+'INDEX '+ident(raw(slot,name))+' ON '+ident(raw(slot,table))+'(',ddl,count=1,flags=re.I)
    if n!=1: raise ValueError('unexpected index DDL '+name)
    return ddl
DDL='''
CREATE TABLE banco(slot TEXT PRIMARY KEY,exame TEXT NOT NULL,edicao_ingresso INTEGER,arquivo_original TEXT NOT NULL,sha256 TEXT NOT NULL UNIQUE,tamanho_bytes INTEGER NOT NULL,funcao TEXT NOT NULL CHECK(funcao IN('conteudo_privado','hold_sobreposto')),CHECK(length(sha256)=64));
CREATE TABLE tabela_origem(slot TEXT NOT NULL REFERENCES banco(slot),nome TEXT NOT NULL,nome_local TEXT NOT NULL UNIQUE,ddl_original TEXT NOT NULL,ddl_sha256 TEXT NOT NULL,linhas INTEGER NOT NULL,digest_linhas TEXT NOT NULL,PRIMARY KEY(slot,nome));
CREATE TABLE indice_origem(slot TEXT NOT NULL REFERENCES banco(slot),nome TEXT NOT NULL,nome_local TEXT NOT NULL UNIQUE,tabela TEXT NOT NULL,ddl_original TEXT NOT NULL,ddl_sha256 TEXT NOT NULL,PRIMARY KEY(slot,nome));
CREATE TABLE metadado(chave TEXT PRIMARY KEY,valor TEXT NOT NULL);
'''
def copy_sources(db,root):
    manifests=[]
    for slot,exame,edicao,rel,expected in SOURCES:
        path=root/rel
        got=sha(path)
        if got!=expected: raise ValueError('source SHA mismatch '+slot)
        src=sqlite3.connect(readonly(path),uri=True)
        if src.execute('PRAGMA quick_check').fetchone()!=('ok',) or src.execute('PRAGMA foreign_key_check').fetchone():raise ValueError('source integrity '+slot)
        types=src.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY rowid").fetchall()
        if any(t not in ('table','index') for t,*rest in types):raise ValueError('unexpected source schema object '+slot)
        tables=[(n,ddl) for t,n,_,ddl in types if t=='table']; allowed={n for n,_ in tables}
        source_role='hold_sobreposto' if slot=='hold_enem' else 'conteudo_privado'
        db.execute('INSERT INTO banco VALUES (?,?,?,?,?,?,?)',(slot,exame,edicao,path.name,got,path.stat().st_size,source_role))
        db.execute('ATTACH DATABASE ? AS src',(readonly(path),))
        nrows=0
        for table,ddl in tables:
            local=raw(slot,table)
            info=src.execute('PRAGMA table_info('+ident(table)+')').fetchall()
            pk=[x[1] for x in sorted([x for x in info if x[5]],key=lambda x:x[5])]
            if not pk: raise ValueError('source without PK '+slot+'/'+table)
            db.execute(rewrite_table(ddl,table,slot,allowed))
            cols=','.join(ident(x[1]) for x in info)
            db.execute('INSERT INTO '+ident(local)+' ('+cols+') SELECT '+cols+' FROM src.'+ident(table))
            src_n,src_h=row_digest(src,table,pk); dst_n,dst_h=row_digest(db,local,pk)
            if (src_n,src_h)!=(dst_n,dst_h):raise ValueError('row digest mismatch '+slot+'/'+table)
            db.execute('INSERT INTO tabela_origem VALUES (?,?,?,?,?,?,?)',(slot,table,local,ddl,hashlib.sha256(ddl.encode()).hexdigest(),src_n,src_h));nrows+=src_n
        for kind,name,table,ddl in types:
            if kind=='index' and ddl is not None:
                if table not in allowed:raise ValueError('unexpected index table')
                db.execute(rewrite_index(ddl,name,table,slot))
                db.execute('INSERT INTO indice_origem VALUES (?,?,?,?,?,?)',(slot,name,raw(slot,name),table,ddl,hashlib.sha256(ddl.encode()).hexdigest()))
        db.commit();db.execute('DETACH DATABASE src');src.close()
        if sha(path)!=expected:raise ValueError('source mutated '+slot)
        manifests.append(dict(slot=slot,sha256=got,tables=len(tables),rows=nrows))
        print('copy',slot,'tables',len(tables),'rows',nrows,flush=True)
    return manifests

CAT_PINS={2023:'6224e5f9dded1d23054360ec17c765c88970c5ce457d727f3562d64e8731039e',2024:'9a74c9fe5dbb8c9f18ec370941bfd2b98d2ae096fc599b0bebdd649457ca3798',2025:'953629444d108fb4016c19fa36530984bcc09075f93a9fda1fae355ea508d235',2026:'468121e007df21b1212e30d4006913490c6e93c202f28ab0685c451a8581d5e0'}
CAT_COMMIT='000731dc7e9d56df0091fa0d4c8b01614d04aa42'
FIELDS='id slot origem_id chave_documental exame edicao ano_aplicacao caderno_id aplicacao aplicacao_fonte fase dia serie variante idioma posicao pagina_pdf area disciplina assunto assunto_autoral habilidade estado estado_origem restricao tipo_conteudo tem_texto tem_opcoes_texto tem_inicio tem_dicas tem_resolucao tem_erro_comum n_assets n_contextos_materiais n_recortes_contexto n_contextos_documentais qa_independente qa_humana folha_definitiva treino_ativo pontuavel publicado acessibilidade_pendente visual_checked prova_fonte folha_fonte autoridade_folha_aplicavel'.split()
BOOL_FIELDS='tem_texto tem_opcoes_texto tem_inicio tem_dicas tem_resolucao tem_erro_comum'.split()
OCC_DDL='''
CREATE TABLE catalogo_documental(edicao INTEGER PRIMARY KEY,arquivo TEXT NOT NULL,sha256 TEXT NOT NULL,commit_origem TEXT NOT NULL,conteudo_json TEXT NOT NULL CHECK(json_valid(conteudo_json)));
CREATE TABLE ocorrencia(
 id TEXT PRIMARY KEY,slot TEXT NOT NULL REFERENCES banco(slot),origem_id TEXT NOT NULL,chave_documental TEXT NOT NULL UNIQUE,
 exame TEXT NOT NULL CHECK(exame IN('provao','enem','fuvest')),edicao INTEGER NOT NULL,ano_aplicacao INTEGER,caderno_id TEXT NOT NULL,
 aplicacao TEXT,aplicacao_fonte TEXT,fase INTEGER,dia INTEGER,serie INTEGER,variante TEXT,idioma TEXT,posicao INTEGER NOT NULL CHECK(posicao>0),pagina_pdf INTEGER,
 area TEXT,disciplina TEXT,assunto TEXT,assunto_autoral TEXT,habilidade TEXT,
 estado TEXT NOT NULL CHECK(estado IN('montada_privada','montada_privada_hold','reserva','hold_candidata','hold_reserva','exclusao_documental','anulada','pendente_fonte')),
 estado_origem TEXT NOT NULL,restricao TEXT,tipo_conteudo TEXT,
 tem_texto INTEGER NOT NULL CHECK(tem_texto IN(0,1)),tem_opcoes_texto INTEGER NOT NULL CHECK(tem_opcoes_texto IN(0,1)),tem_inicio INTEGER NOT NULL CHECK(tem_inicio IN(0,1)),tem_dicas INTEGER NOT NULL CHECK(tem_dicas IN(0,1)),tem_resolucao INTEGER NOT NULL CHECK(tem_resolucao IN(0,1)),tem_erro_comum INTEGER NOT NULL CHECK(tem_erro_comum IN(0,1)),
 n_assets INTEGER NOT NULL CHECK(n_assets>=0),n_contextos_materiais INTEGER NOT NULL CHECK(n_contextos_materiais>=0),n_recortes_contexto INTEGER NOT NULL CHECK(n_recortes_contexto>=0),n_contextos_documentais INTEGER NOT NULL CHECK(n_contextos_documentais>=0),
 qa_independente INTEGER CHECK(qa_independente IN(0,1)),qa_humana INTEGER NOT NULL CHECK(qa_humana=0),folha_definitiva INTEGER NOT NULL CHECK(folha_definitiva=0),treino_ativo INTEGER NOT NULL CHECK(treino_ativo=0),pontuavel INTEGER NOT NULL CHECK(pontuavel=0),publicado INTEGER NOT NULL CHECK(publicado=0),
 acessibilidade_pendente INTEGER CHECK(acessibilidade_pendente IN(0,1)),visual_checked INTEGER CHECK(visual_checked IN(0,1)),prova_fonte TEXT,folha_fonte TEXT,autoridade_folha_aplicavel INTEGER CHECK(autoridade_folha_aplicavel=0),
 UNIQUE(slot,origem_id),CHECK(slot<>'hold_enem'),CHECK(estado IN('montada_privada','montada_privada_hold') OR (tem_texto=0 AND tem_opcoes_texto=0 AND tem_inicio=0 AND tem_dicas=0 AND tem_resolucao=0 AND tem_erro_comum=0 AND n_assets=0 AND n_contextos_materiais=0 AND n_recortes_contexto=0))
);
CREATE INDEX ocorrencia_filtro_exame ON ocorrencia(exame,edicao,estado,serie,fase,dia,caderno_id,posicao);
CREATE INDEX ocorrencia_filtro_tema ON ocorrencia(exame,disciplina,assunto,habilidade,estado);
CREATE INDEX ocorrencia_filtro_conteudo ON ocorrencia(estado,tipo_conteudo,tem_texto,tem_opcoes_texto,tem_resolucao);
CREATE TABLE hold_anotacao(nominal_id TEXT PRIMARY KEY REFERENCES ocorrencia(id),slot TEXT NOT NULL REFERENCES banco(slot) CHECK(slot='hold_enem'),estado_hold TEXT NOT NULL,motivo_codigo TEXT NOT NULL,ledger_sha256 TEXT NOT NULL);
CREATE VIEW cobertura_por_edicao AS SELECT exame,edicao,count(*) AS nominal,sum(estado IN('montada_privada','montada_privada_hold')) AS montadas,sum(estado='montada_privada_hold') AS montadas_retidas,sum(estado='reserva') AS reservas,sum(estado IN('hold_candidata','hold_reserva','pendente_fonte')) AS hold_ou_falta,sum(estado IN('exclusao_documental','anulada')) AS excluidas,sum(treino_ativo) AS treino_ativo,sum(pontuavel) AS pontuavel FROM ocorrencia GROUP BY exame,edicao;
CREATE VIEW consulta_privada_metadados AS SELECT id,exame,edicao,ano_aplicacao,caderno_id,aplicacao,fase,dia,serie,variante,idioma,posicao,pagina_pdf,area,disciplina,assunto,assunto_autoral,habilidade,estado,tipo_conteudo,tem_texto,tem_opcoes_texto,tem_inicio,tem_dicas,tem_resolucao,tem_erro_comum,n_assets,n_contextos_materiais,n_recortes_contexto,n_contextos_documentais,qa_independente,qa_humana,folha_definitiva,treino_ativo,pontuavel,publicado,acessibilidade_pendente,visual_checked FROM ocorrencia;
'''
def add_occ(db,**kw):
    defaults=dict.fromkeys(FIELDS);defaults.update({k:0 for k in BOOL_FIELDS+['n_assets','n_contextos_materiais','n_recortes_contexto','n_contextos_documentais','qa_humana','folha_definitiva','treino_ativo','pontuavel','publicado']});
    if set(kw)-set(defaults):raise ValueError('unexpected occurrence attributes')
    defaults.update(kw)
    defaults['chave_documental']=json.dumps([defaults[k] for k in ['exame','edicao','caderno_id','posicao','idioma']],ensure_ascii=False,separators=(',',':'))
    db.execute('INSERT INTO ocorrencia('+','.join(FIELDS)+') VALUES ('+','.join('?' for _ in FIELDS)+')',tuple(defaults[k] for k in FIELDS))
def boolean(v):
    if v not in (0,1,False,True,None):raise ValueError('nonboolean native flag')
    return None if v is None else int(v)
def labels(d):return {k:d.get(k) for k in ('disciplina','assunto','habilidade')}
def load_provao_catalogs(db,catdir):
    out={}
    for year,expected in CAT_PINS.items():
        p=catdir/f'{year}-v1-consulta.json';raw_bytes=p.read_bytes()
        if hashlib.sha256(raw_bytes).hexdigest()!=expected:raise ValueError('catalog SHA mismatch '+str(year))
        text=raw_bytes.decode('utf-8');a=json.loads(text);assert a['edicao']==year
        db.execute('INSERT INTO catalogo_documental VALUES(?,?,?,?,?)',(year,p.name,expected,CAT_COMMIT,text))
        for x in a['referencias']:
            key=(x['caderno_id'],x['posicao_publica']);assert key not in out
            out[key]=(year,a['cadernos'][key[0]],x,False)
        for x in a.get('posicoes_excluidas',[]):
            key=(x['caderno_id'],x['posicao_publica']);assert key not in out
            out[key]=(year,a['cadernos'][key[0]],x,True)
    if len(out)!=2112:raise ValueError('wrong Provão catalog count')
    return out

def catalog_enem(db):
    sql='''WITH im AS (SELECT nominal_id,count(*) n FROM raw_enem__imagem GROUP BY nominal_id),ctx AS (SELECT nominal_id,count(*) n FROM raw_enem__contexto_questao GROUP BY nominal_id)
    SELECT n.id,n.caderno_id,c.edicao,c.ano_aplicacao,c.aplicacao,c.dia,c.caderno,c.cor,n.idioma,n.posicao,n.pagina_pdf,n.disciplina,n.assunto,n.habilidade_catalogo,n.estado,
    q.nominal_id AS qid,r.nominal_id AS rid,r.motivo AS reserva_motivo,h.estado_hold,h.motivo_codigo,p.sha256 AS hold_pino,q.tipo,q.assunto_sugerido,
    CASE WHEN q.enunciado IS NOT NULL AND length(trim(q.enunciado))>0 THEN 1 ELSE 0 END AS tem_texto,
    CASE WHEN json_valid(q.alternativas_json) AND json_array_length(q.alternativas_json)=5 THEN 1 ELSE 0 END AS tem_opcoes,
    CASE WHEN length(trim(q.como_comecar))>0 THEN 1 ELSE 0 END AS tem_inicio,CASE WHEN json_valid(q.dicas_json) AND json_array_length(q.dicas_json)>=2 THEN 1 ELSE 0 END AS tem_dicas,
    CASE WHEN length(trim(q.resolucao))>0 THEN 1 ELSE 0 END AS tem_resolucao,CASE WHEN length(trim(q.erro_comum))>0 THEN 1 ELSE 0 END AS tem_erro_comum,
    coalesce(im.n,0) n_assets,coalesce(ctx.n,0) n_contextos,q.qa_independente,coalesce(q.qa_humana,0) qa_humana,coalesce(q.folha_definitiva,0) folha_definitiva,coalesce(q.treino_ativo,0) treino_ativo,coalesce(q.pontuavel,0) pontuavel,coalesce(q.publicado,0) publicado,
    fp.id AS prova_fonte,fg.id AS folha_fonte,h.nominal_id AS hid,h.caderno_id AS h_caderno,h.posicao AS h_pos,h.idioma AS h_idioma,h.pagina_catalogo AS h_page
    FROM raw_enem__nominal n JOIN raw_enem__caderno c ON c.id=n.caderno_id
    LEFT JOIN raw_enem__questao q ON q.nominal_id=n.id LEFT JOIN raw_enem__reserva r ON r.nominal_id=n.id
    LEFT JOIN raw_enem__fonte fp ON fp.caderno_id=c.id AND fp.papel='prova' LEFT JOIN raw_enem__fonte fg ON fg.caderno_id=c.id AND fg.papel='gabarito'
    LEFT JOIN raw_hold_enem__hold_ocorrencia h ON h.nominal_id=n.id LEFT JOIN raw_hold_enem__hold_pino p ON p.caderno_id=h.caderno_id AND p.lote_index=h.lote_index
    LEFT JOIN im ON im.nominal_id=n.id LEFT JOIN ctx ON ctx.nominal_id=n.id'''
    for x in db.execute(sql):
        if x['hid']:
            assert (x['caderno_id'],x['posicao'],x['idioma'],x['pagina_pdf'])==(x['h_caderno'],x['h_pos'],x['h_idioma'],x['h_page']) and x['hold_pino']
            assert not x['qid'] and not x['rid']
        if x['estado']=='exclusao_catalogo': st='exclusao_documental';assert not x['qid'] and not x['rid']
        elif x['qid']:st='montada_privada';assert not x['rid']
        elif x['rid']:st='reserva'
        elif x['estado_hold']=='hold_candidata':st='hold_candidata'
        elif x['estado_hold']=='reserva':st='hold_reserva'
        else:st='pendente_fonte'
        add_occ(db,id=x['id'],slot='enem',origem_id=x['id'],exame='enem',edicao=x['edicao'],ano_aplicacao=x['ano_aplicacao'],caderno_id=x['caderno_id'],aplicacao=x['aplicacao'],aplicacao_fonte=x['aplicacao'],dia=x['dia'],variante=f"C{x['caderno']}-{x['cor']}",idioma=x['idioma'],posicao=x['posicao'],pagina_pdf=x['pagina_pdf'],disciplina=x['disciplina'],assunto=x['assunto'],assunto_autoral=x['assunto_sugerido'],habilidade=x['habilidade_catalogo'],estado=st,estado_origem=x['estado'],restricao=x['motivo_codigo'] or x['reserva_motivo'],tipo_conteudo=x['tipo'],tem_texto=x['tem_texto'],tem_opcoes_texto=x['tem_opcoes'],tem_inicio=x['tem_inicio'],tem_dicas=x['tem_dicas'],tem_resolucao=x['tem_resolucao'],tem_erro_comum=x['tem_erro_comum'],n_assets=x['n_assets'],n_contextos_materiais=x['n_contextos'],qa_independente=x['qa_independente'],qa_humana=x['qa_humana'],folha_definitiva=x['folha_definitiva'],treino_ativo=x['treino_ativo'],pontuavel=x['pontuavel'],publicado=x['publicado'],prova_fonte=x['prova_fonte'],folha_fonte=x['folha_fonte'])
        if x['hid']:db.execute('INSERT INTO hold_anotacao VALUES(?,?,?,?,?)',(x['id'],'hold_enem',x['estado_hold'],x['motivo_codigo'],x['hold_pino']))

def catalog_provao(db,catdir):
    cat=load_provao_catalogs(db,catdir)
    sql='''WITH im AS (SELECT questao_id,count(*) n,sum(tipo='recorte_contexto') nc FROM raw_provao__imagem GROUP BY questao_id),qa AS (SELECT id,max(resultado='HOLD_EDITORIAL') editorial_hold,max(criterio='rotulos_alternativas' AND resultado='pendente_triagem') rotulo_hold FROM raw_provao__qa_evidencia_privada GROUP BY id)
    SELECT q.id,q.caderno_id,q.posicao,q.pagina_pdf,q.prova_fonte,q.folha_fonte,f.aplicacao AS aplicacao_fonte,q.tipo_conteudo,q.assunto_sugerido,q.revisao_status,
    CASE WHEN q.tipo_conteudo IN('texto_conferido','texto_com_recorte_contexto') AND length(trim(q.texto))>0 THEN 1 ELSE 0 END tem_texto,
    CASE WHEN json_valid(q.alternativas_json) AND json_array_length(q.alternativas_json)=5 THEN 1 ELSE 0 END tem_opcoes,
    CASE WHEN length(trim(q.como_comecar))>0 THEN 1 ELSE 0 END tem_inicio,CASE WHEN json_valid(q.dicas_json) AND json_array_length(q.dicas_json)>=2 THEN 1 ELSE 0 END tem_dicas,
    CASE WHEN length(trim(q.resolucao))>0 THEN 1 ELSE 0 END tem_resolucao,CASE WHEN length(trim(q.erro_comum))>0 THEN 1 ELSE 0 END tem_erro_comum,
    coalesce(im.n,0) n_assets,coalesce(im.nc,0) n_contextos,coalesce(qa.editorial_hold,0) editorial_hold,coalesce(qa.rotulo_hold,0) rotulo_hold,
    coalesce(json_extract(q.pacote_json,'$.qaIndependente'),json_extract(q.pacote_json,'$.qa_independente_outro_revisor')) qa_independente,
    coalesce(json_extract(q.pacote_json,'$.qaHumana'),json_extract(q.pacote_json,'$.qa_humana'),0) qa_humana,
    q.folha_definitiva,q.treino_ativo,q.pontuavel,q.publicado
    FROM raw_provao__questao q JOIN raw_provao__fonte f ON f.fonte_id=q.prova_fonte LEFT JOIN im ON im.questao_id=q.id LEFT JOIN qa ON qa.id=q.id'''
    seen=set()
    for x in db.execute(sql):
        key=(x['caderno_id'],x['posicao']);assert key not in seen;seen.add(key)
        yr,c,ref,excluded=cat[key];assert not excluded and ref['id']==x['id'] and ref['pagina_fisica']==x['pagina_pdf']
        add_occ(db,id=x['id'],slot='provao',origem_id=x['id'],exame='provao',edicao=yr,caderno_id=key[0],aplicacao=c['aplicacao'],aplicacao_fonte=x['aplicacao_fonte'],dia=c['dia'],serie=c['serie'],variante='V'+str(c['versao']),idioma=ref.get('idioma_documentado'),posicao=key[1],pagina_pdf=x['pagina_pdf'],area=c.get('area'),**labels(ref.get('rotulos_sugeridos') or {}),assunto_autoral=x['assunto_sugerido'],estado='montada_privada_hold' if x['editorial_hold'] else 'montada_privada',estado_origem=x['revisao_status'],restricao='HOLD_EDITORIAL' if x['editorial_hold'] else ('rotulos_alternativas_pendentes' if x['rotulo_hold'] else None),tipo_conteudo=x['tipo_conteudo'],tem_texto=x['tem_texto'],tem_opcoes_texto=x['tem_opcoes'],tem_inicio=x['tem_inicio'],tem_dicas=x['tem_dicas'],tem_resolucao=x['tem_resolucao'],tem_erro_comum=x['tem_erro_comum'],n_assets=x['n_assets'],n_recortes_contexto=x['n_contextos'],n_contextos_documentais=len(ref.get('grupos_contexto_ids') or []),qa_independente=boolean(x['qa_independente']),qa_humana=boolean(x['qa_humana']),folha_definitiva=x['folha_definitiva'],treino_ativo=x['treino_ativo'],pontuavel=x['pontuavel'],publicado=x['publicado'],prova_fonte=x['prova_fonte'],folha_fonte=x['folha_fonte'])
    for x in db.execute('SELECT caderno_id,posicao,pagina_pdf,motivo FROM raw_provao__reserva'):
        key=(x['caderno_id'],x['posicao']);assert key not in seen;seen.add(key)
        yr,c,ref,excluded=cat[key];rid=ref.get('id') or f'{key[0]}-q{key[1]:02d}'
        assert excluded or ref['pagina_fisica']==x['pagina_pdf']
        add_occ(db,id=rid,slot='provao',origem_id=rid,exame='provao',edicao=yr,caderno_id=key[0],aplicacao=c['aplicacao'],dia=c['dia'],serie=c['serie'],variante='V'+str(c['versao']),idioma=ref.get('idioma_documentado'),posicao=key[1],pagina_pdf=x['pagina_pdf'],area=c.get('area'),**labels(ref.get('rotulos_sugeridos') or {}),estado='exclusao_documental' if excluded else 'reserva',estado_origem=x['motivo'],restricao=ref.get('motivo_documental') if excluded else x['motivo'],n_contextos_documentais=len(ref.get('grupos_contexto_ids') or []))
    assert seen==set(cat)

def catalog_fuvest(db):
    for slot,exame,yr,*_ in SOURCES:
        if exame!='fuvest': continue
        pre=raw(slot,''); tab=lambda n:ident(pre+n)
        has_annulment=db.execute('SELECT 1 FROM sqlite_master WHERE type=\'table\' AND name=?',(pre+'annulment',)).fetchone() is not None
        has_sheet_id=any(x[1]=='sheet_id' for x in db.execute('PRAGMA table_info('+tab('answer_authority')+')'))
        ann_join=f' LEFT JOIN {tab("annulment")} a ON a.id=o.id' if has_annulment else ''
        ann_id='a.id' if has_annulment else 'NULL'
        sheet_id='aa.sheet_id' if has_sheet_id else 'CASE WHEN aa.id IS NOT NULL AND o.source_id=1 THEN 1 ELSE NULL END'
        sql=f'''WITH media AS (SELECT question_id,count(*) n FROM {tab('question_asset')} GROUP BY question_id),opts AS (SELECT question_id,count(*) n FROM {tab('option')} GROUP BY question_id)
        SELECT o.id,o.source_id,o.position,o.page,o.status,o.active,o.scoring,o.rights_independent,o.qa_independent,o.qa_human,o.published,q.id AS qid,q.area,q.disciplina,q.topico,q.formato,q.visual_checked,q.accessible_context_pending,r.id AS rid,r.reason,{ann_id} aid,aa.applicable,{sheet_id} sheet_id,
        CASE WHEN length(trim(q.enunciado))>0 THEN 1 ELSE 0 END tem_texto,CASE WHEN q.formato='objetiva_5_alternativas' AND opts.n=5 THEN 1 ELSE 0 END tem_opcoes,
        CASE WHEN length(trim(s.inicio))>0 THEN 1 ELSE 0 END tem_inicio,CASE WHEN length(trim(s.dica1))>0 AND length(trim(s.dica2))>0 THEN 1 ELSE 0 END tem_dicas,CASE WHEN length(trim(s.resolucao))>0 THEN 1 ELSE 0 END tem_resolucao,CASE WHEN length(trim(s.erro_comum))>0 THEN 1 ELSE 0 END tem_erro_comum,coalesce(media.n,0) n_assets
        FROM {tab('occurrence')} o LEFT JOIN {tab('question')} q ON q.id=o.id LEFT JOIN {tab('support')} s ON s.id=q.id LEFT JOIN {tab('reserve')} r ON r.id=o.id LEFT JOIN {tab('answer_authority')} aa ON aa.id=q.id{ann_join} LEFT JOIN media ON media.question_id=q.id LEFT JOIN opts ON opts.question_id=q.id'''
        for x in db.execute(sql):
            m=re.fullmatch(r'fuvest-(\d{4})-f1-(v1?)-q(\d{3})',x['id']);assert m and int(m[1])==yr and int(m[3])==x['position']
            caderno=x['id'].rsplit('-q',1)[0]; var=m[2].upper()
            if x['qid']:st='montada_privada';assert not x['rid'] and not x['aid']
            elif x['aid']:st='anulada';assert not x['rid']
            elif x['rid']:st='reserva'
            else:raise ValueError('unclassified Fuvest '+x['id'])
            assert x['rights_independent']==0 and not x['applicable']
            add_occ(db,id=x['id'],slot=slot,origem_id=x['id'],exame='fuvest',edicao=yr,caderno_id=caderno,aplicacao='regular',fase=1,variante=var,posicao=x['position'],pagina_pdf=x['page'],area=x['area'],disciplina=x['disciplina'],assunto=x['topico'],estado=st,estado_origem=x['status'],restricao=x['reason'] if st=='reserva' else None,tipo_conteudo=x['formato'],tem_texto=x['tem_texto'],tem_opcoes_texto=x['tem_opcoes'],tem_inicio=x['tem_inicio'],tem_dicas=x['tem_dicas'],tem_resolucao=x['tem_resolucao'],tem_erro_comum=x['tem_erro_comum'],n_assets=x['n_assets'],qa_independente=x['qa_independent'],qa_humana=x['qa_human'],treino_ativo=x['active'],pontuavel=x['scoring'],publicado=x['published'],acessibilidade_pendente=x['accessible_context_pending'],visual_checked=x['visual_checked'],prova_fonte=str(x['source_id']),folha_fonte=None if x['sheet_id'] is None else str(x['sheet_id']),autoridade_folha_aplicavel=x['applicable'])

def verify(db):
    counts=dict(db.execute('SELECT exame,count(*) FROM ocorrencia GROUP BY exame').fetchall());assert counts=={'enem':1850,'fuvest':540,'provao':2112},counts
    states=dict(db.execute('SELECT estado,count(*) FROM ocorrencia GROUP BY estado').fetchall());assert states=={'montada_privada':3333,'montada_privada_hold':1,'reserva':877,'hold_candidata':145,'hold_reserva':128,'exclusao_documental':16,'anulada':2},states
    assert db.execute('SELECT count(*) FROM hold_anotacao').fetchone()[0]==275
    assert db.execute('SELECT count(*) FROM ocorrencia WHERE treino_ativo<>0 OR pontuavel<>0 OR publicado<>0 OR folha_definitiva<>0 OR qa_humana<>0').fetchone()[0]==0
    assert db.execute('SELECT count(*) FROM tabela_origem').fetchone()[0]==104
    assert db.execute('SELECT sum(linhas) FROM tabela_origem').fetchone()[0]==14913
    assert db.execute('PRAGMA foreign_key_check').fetchone() is None
    assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    return {'nominal':sum(counts.values()),'por_exame':counts,'estados':states,'montagens_fisicas':3334,'hold_overlay':275,'publicado':0,'treino_ativo':0,'pontuavel':0,'tabelas_originais':104,'linhas_originais':14913}

def build_catalog(db,catdir):
    db.row_factory=sqlite3.Row;db.execute('PRAGMA foreign_keys=ON');db.executescript(OCC_DDL)
    catalog_enem(db);catalog_provao(db,catdir);catalog_fuvest(db)
    result=verify(db)
    db.executemany('INSERT INTO metadado VALUES(?,?)', [('schema','prepara-banco-privado-unificado-v1'),('uso','Exclusivamente acervo privado editorial; não é licença, treino, pontuação, publicação ou correção definitiva.'),('proveniencia','Tabelas originais preservadas por namespace, DDL, SHA e digest de linhas. HOLD ENEM anotado sem duplicação.'),('gates','todos fechados'),('resumo_json',json.dumps(result,ensure_ascii=False,sort_keys=True))]);db.commit()
    return result

# Portability: native editorial witnesses have a small number of local note
# locators. Keep the evidence SHA but never deliver internal filesystem paths.
LOCATOR_RE=re.compile(r"(?<![\w:])(?:/[A-Za-z0-9._-]+){2,}")
def sanitized_portable(db):
    db.row_factory=sqlite3.Row
    db.execute('PRAGMA secure_delete=ON')
    db.execute('''CREATE TABLE entrega_privacidade(slot TEXT NOT NULL,nome TEXT NOT NULL,campos_substituidos INTEGER NOT NULL,digest_original TEXT NOT NULL,digest_portatil TEXT NOT NULL,motivo TEXT NOT NULL,PRIMARY KEY(slot,nome),FOREIGN KEY(slot,nome) REFERENCES tabela_origem(slot,nome))''')
    specs=[('enem','reserva_revisao','motivo_anterior','parecer_sha256',1,False),('hold_enem','hold_caderno','ledger_pino','ledger_sha256',3,True),('hold_enem','hold_pino','pino_privado','sha256',15,True)]
    removed=[]
    for slot,table,field,hash_field,expected,whole in specs:
        t=raw(slot,table);info=db.execute('PRAGMA table_info('+ident(t)+')').fetchall();pk=[x[1] for x in sorted([x for x in info if x[5]],key=lambda x:x[5])]
        cols=','.join(ident(x) for x in [*pk,field,hash_field]);changed=0
        for row in db.execute('SELECT '+cols+' FROM '+ident(t)).fetchall():
            val,digest=row[field],row[hash_field];matches=LOCATOR_RE.findall(val or '')
            if not matches:continue
            assert re.fullmatch('[0-9a-f]{64}',digest)
            if whole:assert len(matches)==1 and matches[0]==val
            removed.extend(x.encode('utf-8') for x in matches)
            replacement='referencia-sha256:'+digest
            normalized=replacement if whole else LOCATOR_RE.sub(replacement,val)
            where=' AND '.join(ident(x)+'=?' for x in pk)
            res=db.execute('UPDATE '+ident(t)+' SET '+ident(field)+'=? WHERE '+where,(normalized,*[row[x] for x in pk]));assert res.rowcount==1;changed+=1
        assert changed==expected,(slot,table,changed)
        old=db.execute('SELECT digest_linhas FROM tabela_origem WHERE slot=? AND nome=?',(slot,table)).fetchone()[0];_,new=row_digest(db,t,pk);assert old!=new
        db.execute('INSERT INTO entrega_privacidade VALUES(?,?,?,?,?,?)',(slot,table,changed,old,new,'Locadores de arquivo substituídos por SHA de evidência; conteúdo, questões, resposta, mídia e flags intactos.'))
    assert len(removed)==19
    db.execute('INSERT INTO metadado VALUES(?,?)',('privacidade_entrega','19 locadores de arquivo em três tabelas de evidência substituídos por SHA; ver entrega_privacidade. Digest original preservado, digest portável registrado.'))
    verify(db);db.commit();db.execute('VACUUM');db.close()
    return removed

def confirm_no_old_locators(path,removed):
    maxlen=max(map(len,removed));tail=b''
    with path.open('rb') as f:
        while chunk:=f.read(1024*1024):
            data=tail+chunk
            if any(x in data for x in removed):raise ValueError('an internal locator remains in portable bytes')
            tail=data[-maxlen:]

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root',required=True,type=pathlib.Path,help='Diretorio com as fontes privadas nos subdiretorios esperados')
    p.add_argument('--catalog-dir',required=True,type=pathlib.Path,help='Diretorio com os quatro JSON documentais pinados')
    p.add_argument('--output',required=True,type=pathlib.Path,help='Novo SQLite privado, fora de Git/site/servidor')
    a=p.parse_args()
    os.umask(0o077)
    output=a.output.resolve();partial=output.with_name(output.name+'.incompleto')
    if output.exists() or partial.exists():raise SystemExit('Output or partial already exists; refuse overwrite')
    output.parent.mkdir(parents=True,exist_ok=True)
    # Prevent accidental creation in a Git checkout; private data is never a repository artifact.
    if any((x/'.git').is_file() or (x/'.git'/'HEAD').is_file() for x in (output.parent,*output.parent.parents)):
        raise SystemExit('Choose a private output folder outside Git worktrees')
    fd=os.open(partial,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
    db=sqlite3.connect(partial,uri=True)
    try:
        db.execute('PRAGMA journal_mode=DELETE');db.execute('PRAGMA foreign_keys=OFF');db.executescript(DDL)
        copy_sources(db,a.root.resolve());result=build_catalog(db,a.catalog_dir.resolve());removed=sanitized_portable(db);confirm_no_old_locators(partial,removed)
        os.link(partial,output);partial.unlink()
        print(json.dumps(result,ensure_ascii=False,sort_keys=True));print('SHA256',sha(output))
    except BaseException:
        db.close();raise
if __name__=='__main__':main()
