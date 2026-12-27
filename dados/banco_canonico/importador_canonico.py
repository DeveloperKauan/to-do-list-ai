"""Banco privado canônico: projeções explicitamente aprovadas -> SQLite simples.
Não busca fontes externas, não copia BLOB, prova PDF, transcrição literal,
chave/gabarito ou elementos visuais. Não há rota pública, tentativa ou nota.
O manifesto local fornece as fontes escolhidas e seus hashes.
"""
from __future__ import annotations
import argparse, hashlib, importlib.util, json, os, sqlite3, stat
from pathlib import Path

TYPES={'FATUAL_HOLD','TEXTO_PRIVADO_HOLD_DECLARADO','PEDAGOGIA_HOLD_SEM_ENUNCIADO','CONDICIONAL_HOLD','META_HOLD','VISUAL_HOLD','ANULADA_HOLD'}
BODY=('prompt','como_comecar','dica1','dica2','solucao','erro_comum')
DDL="""
PRAGMA foreign_keys=ON;
CREATE TABLE provas(
 id TEXT PRIMARY KEY, exame TEXT NOT NULL, edicao INTEGER NOT NULL,
 ano_aplicacao INTEGER, data_aplicacao TEXT, fase INTEGER, dia INTEGER,
 variante TEXT, area TEXT, grupo TEXT, nominal_caderno INTEGER NOT NULL CHECK(nominal_caderno>0)
) STRICT;
CREATE TABLE questoes(
 id TEXT PRIMARY KEY, prova_id TEXT NOT NULL REFERENCES provas(id),
 posicao INTEGER NOT NULL CHECK(posicao>0), idioma TEXT NOT NULL DEFAULT '',
 disciplina TEXT, tema TEXT, habilidade TEXT, estado_origem TEXT NOT NULL,
 tipo_representacao TEXT NOT NULL CHECK(tipo_representacao IN ('FATUAL_HOLD','TEXTO_PRIVADO_HOLD_DECLARADO','PEDAGOGIA_HOLD_SEM_ENUNCIADO','CONDICIONAL_HOLD','META_HOLD','VISUAL_HOLD','ANULADA_HOLD')),
 autoridade_json TEXT NOT NULL, prompt TEXT, como_comecar TEXT, dica1 TEXT, dica2 TEXT, solucao TEXT,
 erro_comum TEXT, observacao TEXT, contexto_json TEXT, complemento_json TEXT,
 estado_direitos TEXT NOT NULL DEFAULT 'NAO_CONFIRMADO' CHECK(estado_direitos IN ('NAO_CONFIRMADO','DECLARADO_TITULAR_NAO_VERIFICADO')),
 literalidade TEXT NOT NULL DEFAULT 'NAO_ATESTADA_OU_TRANSFERIDA' CHECK(literalidade IN ('NAO_ATESTADA_OU_TRANSFERIDA','TEXTO_LOCAL_DECLARADO_NAO_ATESTADO_INTEGRAL')),
 publicado INTEGER NOT NULL DEFAULT 0 CHECK(publicado=0), treino INTEGER NOT NULL DEFAULT 0 CHECK(treino=0),
 pontuavel INTEGER NOT NULL DEFAULT 0 CHECK(pontuavel=0), qa_liberacao INTEGER NOT NULL DEFAULT 0 CHECK(qa_liberacao=0),
 UNIQUE(prova_id,posicao,idioma),
 CHECK(tipo_representacao NOT IN ('FATUAL_HOLD','TEXTO_PRIVADO_HOLD_DECLARADO') OR prompt IS NOT NULL),
 CHECK((tipo_representacao='TEXTO_PRIVADO_HOLD_DECLARADO' AND estado_direitos='DECLARADO_TITULAR_NAO_VERIFICADO' AND literalidade='TEXTO_LOCAL_DECLARADO_NAO_ATESTADO_INTEGRAL') OR
       (tipo_representacao!='TEXTO_PRIVADO_HOLD_DECLARADO' AND estado_direitos='NAO_CONFIRMADO' AND literalidade='NAO_ATESTADA_OU_TRANSFERIDA')),
 CHECK(tipo_representacao!='PEDAGOGIA_HOLD_SEM_ENUNCIADO' OR prompt IS NULL),
 CHECK(tipo_representacao NOT IN ('META_HOLD','VISUAL_HOLD','ANULADA_HOLD') OR
 (prompt IS NULL AND como_comecar IS NULL AND dica1 IS NULL AND dica2 IS NULL AND solucao IS NULL AND erro_comum IS NULL))
) STRICT;
CREATE TABLE alternativas(questao_id TEXT NOT NULL REFERENCES questoes(id),rotulo TEXT NOT NULL,texto TEXT NOT NULL,
 PRIMARY KEY(questao_id,rotulo)) STRICT;
CREATE TABLE alineas(id TEXT PRIMARY KEY,questao_id TEXT NOT NULL REFERENCES questoes(id),rotulo TEXT NOT NULL,
 prompt TEXT,como_comecar TEXT,dica1 TEXT,dica2 TEXT,solucao TEXT,erro_comum TEXT,
 criterios_json TEXT,autoridade_json TEXT NOT NULL,complemento_json TEXT,observacao TEXT,
 UNIQUE(questao_id,rotulo)) STRICT;
CREATE TABLE fontes(questao_id TEXT NOT NULL REFERENCES questoes(id),snapshot_sha256 TEXT NOT NULL,
 slot TEXT NOT NULL,registro_id TEXT NOT NULL,papel TEXT NOT NULL,autoridade_json TEXT NOT NULL,referencia_json TEXT NOT NULL,
 UNIQUE(questao_id,snapshot_sha256,slot,registro_id,papel,referencia_json)) STRICT;
CREATE INDEX idx_provas_filtro ON provas(exame,edicao,fase,dia,variante);
CREATE INDEX idx_questoes_filtro ON questoes(prova_id,tipo_representacao,disciplina,tema);
CREATE VIEW v_questoes AS SELECT q.*,p.exame,p.edicao,p.ano_aplicacao,p.data_aplicacao,p.fase,p.dia,p.variante,p.area,p.grupo,p.nominal_caderno FROM questoes q JOIN provas p ON p.id=q.prova_id;
"""

def require(ok,msg):
    if not ok:raise ValueError(msg)
def sj(x):
    # Avoid structured key/raw content accidentally carried by an auxiliary dict.
    def check(v):
        if isinstance(v,dict):
            for k,z in v.items():
                require(str(k).casefold() not in ('gabarito','chave_observada','resposta_correta','alternativa_correta','answer_key','payload_json','raw_blob','conteudo_bytes'),'Campo proibido em metadados')
                check(z)
        elif isinstance(v,(list,tuple)):
            for z in v:check(z)
    check(x)
    return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
def js_or_none(x):
    return None if x is None else sj(x)
def own_hash(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for block in iter(lambda:f.read(1<<20),b''):h.update(block)
    return h.hexdigest()
def pin(entry,key='path',sha='sha256'):
    p=Path(entry[key])
    require(p.is_file() and not p.is_symlink() and own_hash(p)==entry[sha],'Fonte não corresponde ao manifesto aprovado')
    return p
def source_conn(e):
    p=pin(e).resolve()
    c=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row
    return c
def json_text(s):
    return json.loads(s) if s is not None else None
def text(s):
    if s is None:return None
    if isinstance(s,list):return '; '.join(str(v) for v in s)
    require(type(s) is str,'Campo textual inválido')
    return s if s.strip() else None
def authority_source(e,record,role,authority=None,ref=None):
    return {'snapshot_sha256':e['sha256'],'slot':e['slot'],'registro_id':record,'papel':role,
            'autoridade':authority or 'proveniência documental HOLD','referencia':ref}
def f2_base(cid,edicao,ano,data,dia,area,grupo,nominal,position,pid,estado,kind,e,obs=None):
    return {'id':pid,'exame':'UNICAMP','edicao':edicao,'ano_aplicacao':ano,'data_aplicacao':data,
            'fase':2,'dia':dia,'caderno_id':cid,'variante':None,'area':area,'grupo':grupo,
            'posicao':position,'nominal_caderno':nominal,'idioma':'','disciplina':None,'tema':None,'habilidade':None,
            'estado_origem':estado,'tipo_representacao':kind,'autoridade':{'snapshot':e['sha256'],'escopo':'HOLD'},
            **dict.fromkeys(BODY),'observacao':obs,'contexto':None,'complemento':None,
            'opcoes':[],'alineas':[],'fontes':[authority_source(e,pid,'POSICAO_DOCUMENTAL')]}
def alinea_base(id,rotulo,prompt,ini,d1,d2,sol,erro,criteria,auth,obs=None,extra=None):
    return dict(id=id,rotulo=rotulo,prompt=prompt,como_comecar=ini,dica1=d1,dica2=d2,solucao=sol,erro_comum=erro,
                criterios=criteria,autoridade=auth,observacao=obs,complemento=extra)

def extrair_f2_documental(e):
    c=source_conn(e)
    try:
        rows=[]
        for p in c.execute('SELECT p.id,p.numero,p.status,p.motivo,c.id AS cid,c.edicao,c.ano_aplicacao,c.data_aplicacao,c.dia,c.caderno,c.area,c.nominais FROM posicao p JOIN coorte c ON c.id=p.coorte ORDER BY c.edicao,c.id,p.numero'):
            supported=p['status']=='FACTUAL_HOLD'
            r=f2_base(p['cid'],p['edicao'],p['ano_aplicacao'],p['data_aplicacao'],p['dia'],p['caderno'],p['area'],p['nominais'],p['numero'],p['id'],p['status'],'FATUAL_HOLD' if supported else 'META_HOLD',e,p['motivo'])
            if supported:
                a=c.execute('SELECT id,coorte,numero,enunciado_factual_autoral,math_tex_json,tema,tags_json,tabela_factual_json,origem,autor_sha256,qa_sha256,qa_conceitual FROM apoio_pai WHERE id=?',(p['id'],)).fetchone()
                require(a and a['coorte']==p['cid'] and a['numero']==p['numero'] and a['qa_conceitual']=='GO_FATUAL_HOLD','Apoio documental não aprovado')
                d=c.execute('SELECT disciplina FROM disciplina_ocorrencia WHERE pai=? AND coorte=?',(p['id'],p['cid'])).fetchone()
                auth={'autor':a['autor_sha256'],'qa':a['qa_sha256'],'escopo':a['qa_conceitual'],'fonte':'individual_documental','guia_oficial':False}
                r.update(disciplina=d[0] if d else None,tema=a['tema'],prompt=a['enunciado_factual_autoral'],autoridade=auth,
                         complemento={'tags':json_text(a['tags_json']),'math_tex':json_text(a['math_tex_json']),'tabela_factual':json_text(a['tabela_factual_json'])},observacao=a['origem'])
                for x in c.execute('SELECT id,letra,comando_factual_autoral,como_comecar,dica1,dica2,resolucao_autoral,erro_comum_autoral,criterios_pedagogicos_json,guia_status,qa_conceitual FROM alinea WHERE pai=? AND coorte=? ORDER BY letra',(p['id'],p['cid'])):
                    require(x['qa_conceitual'].startswith('GO_'),'Alínea sem QA conceitual')
                    r['alineas'].append(alinea_base(x['id'],x['letra'],x['comando_factual_autoral'],x['como_comecar'],x['dica1'],x['dica2'],x['resolucao_autoral'],x['erro_comum_autoral'],json_text(x['criterios_pedagogicos_json']),{'qa':auth['qa'],'escopo':x['qa_conceitual'],'guia_status':x['guia_status']}))
                require({x['rotulo'] for x in r['alineas']}=={'a','b'} and len(r['alineas'])==2,'Alíneas incompletas')
                for x in c.execute('SELECT source_id,papel,url,identidade_explicitada,escopo_verificado,uso FROM fonte_individual WHERE pai=? AND coorte=? ORDER BY ordem',(p['id'],p['cid'])):
                    r['fontes'].append(authority_source(e,x['source_id'],x['papel'],auth,{'url':x['url'],'identidade':x['identidade_explicitada'],'escopo':x['escopo_verificado'],'uso':x['uso']}))
            rows.append(r)
        return rows
    finally:c.close()

def extrair_f2_fisico(e):
    # Apenas resolução/pedagogia de autoria aprovada para GO. Os prompts
    # históricos foram transcritos da prova; não fazem parte deste banco factual.
    c=source_conn(e)
    try:
        out=[]
        for p in c.execute('SELECT o.id,o.posicao,o.estado,o.disciplina_sugerida,o.assunto_id,o.habilidade_id,c.id AS cid,c.edicao,c.data_aplicacao,c.dia,c.recorte,c.total_posicoes_parentais FROM ocorrencia o JOIN caderno c ON c.id=o.caderno_id WHERE c.fase=2 ORDER BY c.edicao,c.id,o.posicao'):
            ok=p['estado']=='candidata_privada'
            kind='PEDAGOGIA_HOLD_SEM_ENUNCIADO' if ok else ('VISUAL_HOLD' if p['estado']=='hold_documental' else 'META_HOLD')
            ano=int(p['data_aplicacao'][:4]) if p['data_aplicacao'] else None
            r=f2_base(p['cid'],p['edicao'],ano,p['data_aplicacao'],p['dia'],p['recorte'],None,p['total_posicoes_parentais'],p['posicao'],p['id'],p['estado'],kind,e)
            if ok:
                a=c.execute("SELECT r.id,r.pack_sha256,r.qa_sha256,r.escopo_qa,r.fonte_prova_sha,json_extract(p.json_canonico,'$.tema_sugerido') AS tema,json_extract(p.json_canonico,'$.tags_autorais') AS tags FROM representacao r JOIN payload_privado p ON p.representacao_id=r.id WHERE r.ocorrencia_id=? AND r.tipo='montagem_discursiva_privada' AND r.estado='qa_escopo_go'",(p['id'],)).fetchone()
                require(a and a['escopo_qa']=='pedagogica','Pai físico sem GO')
                auth={'autor_pack':a['pack_sha256'],'qa':a['qa_sha256'],'escopo':'QA_ESCOPO_PEDAGOGICO_HOLD','enunciado_literal_nao_transferido':True}
                r.update(disciplina=p['disciplina_sugerida'],tema=a['tema'] or p['assunto_id'],habilidade=p['habilidade_id'],autoridade=auth,
                         observacao='Pedagogia autoral privada. Enunciado normalizado do caderno não transferido; contexto e visuais originais não disponibilizados. Não é questão completa.',
                         complemento={'tags':json_text(a['tags'])})
                r['fontes'].append(authority_source(e,a['id'],'PAI_PEDAGOGIA_FISICA',auth,{'prova_sha256':a['fonte_prova_sha']}))
                # Não selecionar enunciado_normalizado_autor nem BLOB.
                for x in c.execute("""SELECT s.id AS sid,s.rotulo_impresso,r.id AS rid,r.pack_sha256,r.qa_sha256,r.escopo_qa,
                  json_extract(p.json_canonico,'$.como_comecar') AS inicio,json_extract(p.json_canonico,'$.dicas') AS dicas,
                  json_extract(p.json_canonico,'$.resolucao_autoral') AS solucao,json_extract(p.json_canonico,'$.erro_comum_autoral') AS erro,
                  json_extract(p.json_canonico,'$.criterios_pedagogicos_nao_rubrica') AS criterios,
                  json_extract(p.json_canonico,'$.guia_status') AS guia_status,
                  json_type(p.json_canonico,'$.solution_asset_id') AS asset_tipo
                  FROM subitem s JOIN representacao r ON r.subitem_id=s.id JOIN payload_privado p ON p.representacao_id=r.id
                  WHERE s.ocorrencia_id=? AND r.tipo='resolucao_autoral' AND r.estado='qa_escopo_go' ORDER BY s.ordem""",(p['id'],)):
                    ds=json_text(x['dicas']);require(isinstance(ds,list) and len(ds)==2,'Dicas físicas incompletas')
                    ca={'autor_pack':x['pack_sha256'],'qa':x['qa_sha256'],'escopo':x['escopo_qa'],'guia_status':x['guia_status']}
                    r['alineas'].append(alinea_base(x['sid'],x['rotulo_impresso'],None,x['inicio'],ds[0],ds[1],x['solucao'],x['erro'],json_text(x['criterios']),ca,extra={'asset_autoral_nao_transferido':x['asset_tipo']=='text'}))
                    r['fontes'].append(authority_source(e,x['rid'],'ALINEA_PEDAGOGIA_FISICA',ca))
                require(len(r['alineas'])==2 and {x['rotulo'] for x in r['alineas']}=={'a','b'},'Alíneas físicas incompletas')
            out.append(r)
        return out
    finally:c.close()

def extrair_f2_autoral(e):
    # Pacote autoral individual + QA conceitual GO, sem criar SQLite intermediária.
    a=json.loads(pin(e).read_bytes());q=json.loads(pin(e,'qa_path','qa_sha256').read_bytes())
    require(q['autor']['sha256']==e['sha256'],'QA de autoria diferente')
    approved=q.get('qa',q.get('resultados',[]))
    require(all('GO' in (x.get('estado') or x.get('parecer') or '') for x in approved),'QA diferente de GO')
    ident=a['identidade'];ledger=a['ledger_pais'];nominal=ledger['total_caderno_documental']
    require(ident['exame']=='UNICAMP' and ident['fase']==2 and ident['dia']==2 and ident['variante'] is None,'Coorte autoral inválida')
    by={x['posicao_referenciada']:x for x in a['questoes']};require(len(by)==len(a['questoes']) and set(by)==set(ledger['representacoes_candidatas']) and {x['id'] for x in approved}=={x['id'] for x in by.values()},'Subconjunto QA inválido')
    require(set(by)|set(ledger['reservas_preventivas'])==set(range(1,nominal+1)) and not set(by)&set(ledger['reservas_preventivas']),'Nominais incompletos')
    caderno=f"unicamp-{ident['edicao_ingresso']}-f2-d2-{ident['caderno'].lower()}"
    src={x['id']:x for x in a['fontes_educacionais']};out=[]
    for n in range(1,nominal+1):
        pid=f'{caderno}-q{n:02}';x=by.get(n)
        r=f2_base(caderno,ident['edicao_ingresso'],ident['ano_aplicacao'],ident['data_aplicacao'],2,ident['caderno'],ident['area_caderno'],nominal,n,pid,'FACTUAL_HOLD' if x else 'RESERVA_ESCOPO','FATUAL_HOLD' if x else 'META_HOLD',e,ledger['observacao'] if not x else None)
        if x:
            require(x['id']==pid and x['identidade']['caderno']==ident['caderno'] and x['nao_transcricao_literal'] is True and x['nao_item_oficial_liberado'] is True and all(v is False for v in x['gates'].values()),'Autoria fora de HOLD')
            auth={'autor':e['sha256'],'qa':e['qa_sha256'],'escopo':'GO_FATUAL_HOLD_DOCUMENTAL','guia_oficial':False}
            r.update(disciplina=x['identidade']['disciplina'],tema=x['tema_sugerido'],prompt=x['texto_enunciado_factual_autoral'],autoridade=auth,
                     observacao=x['origem'],complemento={'tags':x['tags_autorais'],'math_tex':x['math_tex'],'ressalva_factual':x.get('ressalva_factual')})
            for y in x['subitens']:
                require(y['parent_id']==pid and all(v is False for v in y['gates'].values()) and len(y['dicas'])==2,'Alínea autoral fora de HOLD')
                r['alineas'].append(alinea_base(y['id'],y['alinea'],y['enunciado_factual_autoral'],y['como_comecar'],*y['dicas'],y['resolucao_autoral'],y['erro_comum_autoral'],y['criterios_pedagogicos'],{'qa':e['qa_sha256'],'guia_status':y['guia_status']}))
            require(len(r['alineas'])==2 and {y['rotulo'] for y in r['alineas']}=={'a','b'},'Alíneas autorais incompletas')
            for k in x['source_ids']:
                z=src[k]
                r['fontes'].append(authority_source(e,k,z['tipo'],auth,{'url':z['url'],'identidade':z['identidade_explicitada'],'escopo':z['escopo_verificado'],'uso':z['uso']}))
            r['fontes'].append({'snapshot_sha256':e['qa_sha256'],'slot':e['slot'],'registro_id':pid,'papel':'QA_CONCEITUAL','autoridade':auth})
        out.append(r)
    return out

PEDAGOGIA_PREIMAGE=('id','prova_id','posicao','idioma','estado_origem','tipo_representacao','disciplina','tema','habilidade','autoridade_json','prompt','como_comecar','dica1','dica2','solucao','erro_comum','observacao','contexto_json','complemento_json','estado_direitos','literalidade')
def pedagogia_preimage(c,pid):
    row=c.execute('SELECT '+','.join(PEDAGOGIA_PREIMAGE)+' FROM questoes WHERE id=?',(pid,)).fetchone()
    require(row is not None,'Pedagogia anterior ausente')
    body=dict(zip(PEDAGOGIA_PREIMAGE,row))
    return body,hashlib.sha256(sj(body).encode('utf-8')).hexdigest()
def materializar_rows(c,rows,append=False):
    """One insert per canonical parent, children/options separate; source refs only."""
    coortes={}
    for r in rows:
        # Provenance varies per occurrence in the historical Provão helper;
        # the series/application prefix, not the individual source label, is the caderno identity.
        if r.get('exame')=='PROVAO_PAULISTA' and '; fonte ' in (r.get('grupo') or ''):
            r=dict(r);g,origem=r['grupo'].split('; fonte ',1);r['grupo']=g
            r['observacao']=(r.get('observacao') or '').strip()+'\nProveniência da ocorrência: fonte '+origem
        cid=r['caderno_id'];kind=r['tipo_representacao'];pid=r['id']
        require(kind in TYPES and type(pid) is str and pid.strip() and type(cid) is str and cid.strip(),'Identidade ou estado inválido')
        prova=(cid,r['exame'],r['edicao'],r.get('ano_aplicacao'),r.get('data_aplicacao'),r.get('fase'),r.get('dia'),r.get('variante'),r.get('area'),r.get('grupo'),r['nominal_caderno'])
        require(type(prova[-1]) is int and prova[-1]>0,'Nominal inválido')
        if cid not in coortes:
            prev=c.execute('SELECT * FROM provas WHERE id=?',(cid,)).fetchone()
            require(prev is None or tuple(prev)==prova,'Caderno conflitante')
            if prev is None:c.execute('INSERT INTO provas VALUES('+','.join('?' for _ in prova)+')',prova)
            coortes[cid]=prova
        else:require(coortes[cid]==prova,'Metadados de caderno divergentes')
        body=tuple(text(r.get(k)) for k in BODY);opts=r.get('opcoes') or [];als=r.get('alineas') or []
        if kind in ('META_HOLD','VISUAL_HOLD','ANULADA_HOLD'):require(not any(body) and not opts and not als,'Reserva não pode receber conteúdo')
        if kind=='PEDAGOGIA_HOLD_SEM_ENUNCIADO':require(body[0] is None and not opts and (any(body[1:]) or als),'Pedagogia sem enunciado não é questão completa')
        if kind=='CONDICIONAL_HOLD':require(not opts,'Condicional não oferece alternativa')
        if kind=='FATUAL_HOLD':require(body[0] and (body[4] or als),'Apoio factual incompleto')
        if kind=='TEXTO_PRIVADO_HOLD_DECLARADO':require(body[0] and (opts or als),'Texto local sem enunciado/opções ou alíneas')
        modelo=False
        if 'preimage_pedagogia_sha256' in r:
            anterior,sha=pedagogia_preimage(c,pid)
            require(append and kind=='FATUAL_HOLD' and anterior['tipo_representacao']=='PEDAGOGIA_HOLD_SEM_ENUNCIADO' and anterior['prompt'] is None and sha==r['preimage_pedagogia_sha256'],'Preimagem de modelo factual incompatível')
            r=dict(r);complemento=r.get('complemento')
            require(complemento is None or isinstance(complemento,dict),'Complemento do modelo inválido')
            complemento=dict(complemento or {})
            require('pedagogia_anterior' not in complemento,'Complemento histórico já declarado')
            complemento['pedagogia_anterior']={'sha256':sha,'campos':anterior}
            r['complemento']=complemento;modelo=True
        auth=sj(r.get('autoridade') or 'HOLD')
        rights='DECLARADO_TITULAR_NAO_VERIFICADO' if kind=='TEXTO_PRIVADO_HOLD_DECLARADO' else 'NAO_CONFIRMADO'
        literal='TEXTO_LOCAL_DECLARADO_NAO_ATESTADO_INTEGRAL' if kind=='TEXTO_PRIVADO_HOLD_DECLARADO' else 'NAO_ATESTADA_OU_TRANSFERIDA'
        cols=('id','prova_id','posicao','idioma','disciplina','tema','habilidade','estado_origem','tipo_representacao','autoridade_json',*BODY,'observacao','contexto_json','complemento_json','estado_direitos','literalidade')
        vals=(pid,cid,r['posicao'],r.get('idioma') or '',text(r.get('disciplina')),text(r.get('tema')),text(r.get('habilidade')),str(r['estado_origem']),kind,auth,*body,text(r.get('observacao')),js_or_none(r.get('contexto')),js_or_none(r.get('complemento')),rights,literal)
        prev=c.execute('SELECT prova_id,posicao,idioma,tipo_representacao,disciplina,tema,habilidade,estado_origem,prompt,como_comecar,dica1,dica2,solucao,erro_comum FROM questoes WHERE id=?',(pid,)).fetchone()
        if prev is None:
            c.execute('INSERT INTO questoes('+','.join(cols)+') VALUES('+','.join('?' for _ in vals)+')',vals)
        else:
            # Only approved, same-identity promotion: empty metadata -> private support,
            # or prior empty-prompt pedagogy -> local structured text while preserving its teaching.
            meta=prev[3]=='META_HOLD' and kind in ('FATUAL_HOLD','PEDAGOGIA_HOLD_SEM_ENUNCIADO','TEXTO_PRIVADO_HOLD_DECLARADO')
            texto_local=prev[3]=='PEDAGOGIA_HOLD_SEM_ENUNCIADO' and kind=='TEXTO_PRIVADO_HOLD_DECLARADO' and prev[8] is None and tuple(prev[4:8])==vals[4:8] and tuple(prev[9:14])==body[1:]
            require(append and tuple(prev[:3])==vals[1:4] and (meta or texto_local or modelo) and not c.execute('SELECT 1 FROM alternativas WHERE questao_id=?',(pid,)).fetchone() and not c.execute('SELECT 1 FROM alineas WHERE questao_id=?',(pid,)).fetchone(),'ID repetido ou promoção não autorizada')
            c.execute('UPDATE questoes SET '+','.join(k+'=?' for k in cols[4:])+' WHERE id=?',(*vals[4:],pid))
        for o in opts:
            require(text(o.get('rotulo')) and text(o.get('texto')),'Opção textual incompleta')
            c.execute('INSERT INTO alternativas VALUES(?,?,?)',(pid,o['rotulo'],o['texto']))
        for y in als:
            vals=(y['id'],pid,y['rotulo'],*(text(y.get(k)) for k in BODY),js_or_none(y.get('criterios')),sj(y.get('autoridade') or r.get('autoridade') or 'HOLD'),js_or_none(y.get('complemento')),text(y.get('observacao')))
            require(vals[7] and (kind!='PEDAGOGIA_HOLD_SEM_ENUNCIADO' or vals[3] is None),'Alínea sem resolução ou com enunciado literal')
            c.execute('INSERT INTO alineas VALUES('+','.join('?' for _ in vals)+')',vals)
        for s in r.get('fontes',[]):
            require(type(s['snapshot_sha256']) is str and len(s['snapshot_sha256'])==64,'Origem sem SHA')
            c.execute('INSERT OR IGNORE INTO fontes VALUES(?,?,?,?,?,?,?)',(pid,s['snapshot_sha256'],str(s['slot']),str(s['registro_id']),str(s['papel']),sj(s.get('autoridade') or 'HOLD'),sj(s.get('referencia'))))
    for cid,p in coortes.items():
        require(c.execute('SELECT count(*) FROM questoes WHERE prova_id=?',(cid,)).fetchone()[0]==p[-1],'Quantidade nominal divergente')
    return len(rows)

def resumo(c):
    return {'provas':c.execute('SELECT count(*) FROM provas').fetchone()[0],
            'posicoes':c.execute('SELECT count(*) FROM questoes').fetchone()[0],
            'por_tipo':dict(c.execute('SELECT tipo_representacao,count(*) FROM questoes GROUP BY 1')),
            'por_exame':[list(t) for t in c.execute('SELECT p.exame,q.tipo_representacao,count(*) FROM questoes q JOIN provas p ON p.id=q.prova_id GROUP BY 1,2 ORDER BY 1,2')],
            'alternativas':c.execute('SELECT count(*) FROM alternativas').fetchone()[0],
            'alineas':c.execute('SELECT count(*) FROM alineas').fetchone()[0],
            'fontes':c.execute('SELECT count(*) FROM fontes').fetchone()[0]}

def materializar(rows,output,append=False):
    path=Path(output)
    if append:
        st=path.lstat();require(stat.S_ISREG(st.st_mode) and not st.st_mode&0o077 and st.st_uid==os.getuid(),'Banco privado incompatível')
        c=sqlite3.connect(path,isolation_level=None);c.execute('PRAGMA foreign_keys=ON')
    else:
        require(not path.exists(),'Não sobrescrever banco existente; use uma nova saída ou append explícito')
        c=sqlite3.connect(':memory:',isolation_level=None);c.executescript(DDL)
    try:
        c.execute('BEGIN')
        try:
            materializar_rows(c,rows,append=append)
            require(c.execute('PRAGMA integrity_check').fetchone()==('ok',) and not c.execute('PRAGMA foreign_key_check').fetchall(),'Integridade/deduplicação')
            result=resumo(c);c.execute('COMMIT')
        except BaseException:c.execute('ROLLBACK');raise
        if not append:
            raw=c.serialize()
            fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
            with os.fdopen(fd,'wb') as f:f.write(raw)
        return result
    finally:c.close()

def extrair_linhas_aprovadas(e):
    rows=json.loads(pin(e).read_bytes())
    require(type(rows) is list and all(type(r) is dict for r in rows),'Projeção de linhas inválida')
    return rows

EXTRACTORS={'linhas_aprovadas':extrair_linhas_aprovadas,'f2_documental':extrair_f2_documental,'f2_fisico':extrair_f2_fisico,'f2_autoral':extrair_f2_autoral}
def main():
    p=argparse.ArgumentParser();p.add_argument('--manifesto',required=True,type=Path);p.add_argument('--saida',required=True,type=Path);p.add_argument('--append',action='store_true');args=p.parse_args()
    m=json.loads(args.manifesto.read_bytes());rows=[]
    for e in m['fontes']:
        out=EXTRACTORS[e['tipo']](e)
        if 'ids' in e:
            wanted=e['ids'];require(type(wanted) is list and len(wanted)==len(set(wanted)),'IDs de incremento inválidos')
            out=[r for r in out if r['id'] in set(wanted)]
            require({r['id'] for r in out}==set(wanted),'IDs esperados ausentes')
        rows.extend(out)
    # Helpers fornecidos separadamente pelo responsável pelo acervo. O contrato
    # é uma lista de linhas próprias, não SQL arbitrário e não publicação.
    for h in m.get('helpers',[]):
        require(h['funcao'] in ('extrair_f1','extrair_enem','extrair_provao','extrair_fuvest','extrair_textos_provao_adicionais'),'Helper não autorizado')
        module_path=pin(h,'module_path','module_sha256')
        spec=importlib.util.spec_from_file_location('extracao_'+h['funcao'],module_path)
        mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
        rows.extend(getattr(mod,h['funcao'])(h['fontes']))
    print(json.dumps(materializar(rows,args.saida,append=args.append),ensure_ascii=False))
if __name__=='__main__':main()
