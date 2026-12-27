"""Transformação local de snapshots editoriais normalizados para staging HOLD.
Manifesto local previamente aprovado (não autenticado por este programa).
Nenhum dado real/pino de input é embutido; nenhum conector ou operação pública.
Não lê coluna de chave estruturada, não cria tentativa, não libera nota/treino.
"""
from __future__ import annotations
import argparse,hashlib,json,os,re,sqlite3,stat,tempfile
from urllib.parse import urlsplit,unquote
from pathlib import Path
MAX_DB=64*1024*1024
MAX_MANIFEST=64*1024
STATUS={
 'apoio_textual_normalizado_hold_primario':'HOLD_FATUAL_PRIVADO',
 'apoio_normalizado_hold_primario':'HOLD_FATUAL_PRIVADO',
 'hold_meta':'HOLD_META',
 'hold_visual':'HOLD_VISUAL',
 'anulada_confirmada':'EXCLUSAO_ANULADA_PRIMARIA',
 'anulacao_espelho_hold_primario':'HOLD_ANULACAO_ESPELHO'
}
STATES=sorted(set(STATUS.values()))
LOT_RE=re.compile(r'[A-Z][A-Z0-9_]{1,31}:F1:[0-9]{4}:[A-Z]{2}')
PAR_RE=re.compile(r'[A-Z]{2}')
INTERNAL_RE=re.compile(r'(?:sandbox:|skill://|/agent_notes/|/workspace/|/home/agent/|libfile_[A-Za-z0-9_]+|libdir_[A-Za-z0-9_]+|file_[A-Za-z0-9]{16,})',re.I)
LOCATOR_RE=re.compile(r'(?:https?://|ftp://|file://|www\.)',re.I)
SOURCE_FK={'variantes':('lote','lote','id'),'ocorrencias':('lote','lote','id'),'alternativas':('ocorrencias','ocorrencia','id'),'evidencias':('ocorrencias','ocorrencia','id'),'contextos':('lote','lote','id')}
SOURCE_PK={'lote':('id',),'variantes':('lote','par'),'ocorrencias':('id',),'alternativas':('ocorrencia','letra'),'evidencias':('ocorrencia','tipo','url'),'contextos':('id',),'contexto_vinculos':('contexto','ocorrencia')}
EVID={
 'item_individual_secundario':'ITEM_INDIVIDUAL_SECUNDARIO',
 'anulacao_primaria':'ANULACAO_PRIMARIA_DOCUMENTAL',
 'chave_primaria':'FOLHA_RESPOSTAS_PRIMARIA_DOCUMENTAL',
 'chave_primaria_inicial':'FOLHA_RESPOSTAS_INICIAL_DOCUMENTAL',
 'chave_espelho':'FOLHA_RESPOSTAS_ESPELHO_DOCUMENTAL',
 'espelho_anulacao':'ANULACAO_ESPELHO_DOCUMENTAL'
}
SCHEMA="""
CREATE TABLE snapshots(id TEXT PRIMARY KEY,arquivo TEXT NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL UNIQUE);
CREATE TABLE lotes(id TEXT PRIMARY KEY,snapshot TEXT NOT NULL REFERENCES snapshots(id),edicao INTEGER NOT NULL,fase INTEGER NOT NULL CHECK(fase=1),par_canonico TEXT NOT NULL,portal_url TEXT NOT NULL,total_posicoes INTEGER NOT NULL CHECK(total_posicoes=72),aplicacao TEXT,hash_prova_integral TEXT CHECK(hash_prova_integral IS NULL),bytes_prova_integral INTEGER CHECK(bytes_prova_integral IS NULL),prova_integral_custodia INTEGER NOT NULL DEFAULT 0 CHECK(prova_integral_custodia=0),observacao TEXT NOT NULL,UNIQUE(edicao,fase,par_canonico));
CREATE TABLE pares_documentais(lote TEXT NOT NULL REFERENCES lotes(id),par TEXT NOT NULL,folha_url TEXT NOT NULL,pagina_folha INTEGER NOT NULL,classe_folha TEXT NOT NULL,anulacao_localizada INTEGER,hash_folha TEXT CHECK(hash_folha IS NULL),bytes_folha INTEGER CHECK(bytes_folha IS NULL),equivalencia_cruzada INTEGER NOT NULL DEFAULT 0 CHECK(equivalencia_cruzada=0),PRIMARY KEY(lote,par));
CREATE TABLE posicoes(id TEXT PRIMARY KEY,lote TEXT NOT NULL REFERENCES lotes(id),numero INTEGER NOT NULL CHECK(numero BETWEEN 1 AND 72),estado TEXT NOT NULL CHECK(estado IN ('HOLD_META','HOLD_VISUAL','HOLD_FATUAL_PRIVADO','HOLD_ANULACAO_ESPELHO','EXCLUSAO_ANULADA_PRIMARIA')),motivo TEXT NOT NULL,pagina_oficial INTEGER CHECK(pagina_oficial IS NULL),publicacao INTEGER NOT NULL DEFAULT 0 CHECK(publicacao=0),treino INTEGER NOT NULL DEFAULT 0 CHECK(treino=0),score INTEGER NOT NULL DEFAULT 0 CHECK(score=0),texto_oficial_integral INTEGER NOT NULL DEFAULT 0 CHECK(texto_oficial_integral=0),UNIQUE(lote,numero));
CREATE TABLE materiais_privados(ocorrencia TEXT PRIMARY KEY REFERENCES posicoes(id),tipo TEXT NOT NULL CHECK(tipo='REPRESENTACAO_FATUAL_NORMALIZADA'),enunciado_normalizado TEXT NOT NULL,tags TEXT NOT NULL,habilidade TEXT NOT NULL,inicio TEXT NOT NULL,dica1 TEXT NOT NULL,dica2 TEXT NOT NULL,resolucao_autoral TEXT NOT NULL,observacao TEXT NOT NULL,autorizacao_treino INTEGER NOT NULL DEFAULT 0 CHECK(autorizacao_treino=0),qa_independente INTEGER NOT NULL DEFAULT 0 CHECK(qa_independente=0));
CREATE TABLE alternativas_privadas(ocorrencia TEXT NOT NULL REFERENCES materiais_privados(ocorrencia),letra TEXT NOT NULL CHECK(letra IN ('A','B','C','D')),representacao TEXT NOT NULL,PRIMARY KEY(ocorrencia,letra));
CREATE TABLE fontes_documentais(ocorrencia TEXT NOT NULL REFERENCES posicoes(id),tipo TEXT NOT NULL,url TEXT NOT NULL,localizador TEXT NOT NULL,PRIMARY KEY(ocorrencia,tipo,url));
CREATE TABLE contextos_privados(id TEXT PRIMARY KEY,lote TEXT NOT NULL REFERENCES lotes(id),fatos TEXT NOT NULL,integral INTEGER NOT NULL CHECK(integral=0));
CREATE TABLE vinculos_contexto(contexto TEXT NOT NULL REFERENCES contextos_privados(id),ocorrencia TEXT NOT NULL REFERENCES materiais_privados(ocorrencia),PRIMARY KEY(contexto,ocorrencia));
CREATE TRIGGER so_material_hold BEFORE INSERT ON materiais_privados WHEN (SELECT estado FROM posicoes WHERE id=NEW.ocorrencia)!='HOLD_FATUAL_PRIVADO' BEGIN SELECT RAISE(ABORT,'material exige HOLD factual'); END;
CREATE TRIGGER preservar_material_hold BEFORE UPDATE OF estado ON posicoes WHEN NEW.estado!='HOLD_FATUAL_PRIVADO' AND EXISTS(SELECT 1 FROM materiais_privados WHERE ocorrencia=OLD.id) BEGIN SELECT RAISE(ABORT,'material exige HOLD factual'); END;
"""
class ImportacaoRecusada(ValueError): pass
def check(condition,msg):
 if not condition: raise ImportacaoRecusada(msg)
def zero(v): return type(v) is int and v==0
def text_safe(v):
 check(type(v) is str and v.strip() and len(v)<=100000 and '\x00' not in v and LOCATOR_RE.search(v) is None and INTERNAL_RE.search(v) is None,'campo editorial vazio/inválido/locador reconhecido')
def document_url(v):
 check(type(v) is str and 0<len(v)<=4096 and not any(ch.isspace() or ord(ch)<32 for ch in v),'URL documental inválida')
 try:
  u=urlsplit(v); host=u.hostname; port=u.port
 except ValueError: raise ImportacaoRecusada('URL documental inválida') from None
 check(u.scheme in ('http','https') and bool(host) and u.username is None and u.password is None and port in (None,80,443),'URL documental não web')
 check(re.fullmatch(r'(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}',host) is not None and not host.lower().endswith(('.local','.localhost')),'host documental incompatível')
 check(not INTERNAL_RE.search(unquote(unquote(v))),'locador interno conhecido na URL documental')
def check_identity(lote,year,phase,par,exame):
 check(type(lote) is str and LOT_RE.fullmatch(lote) and type(year) is int and 1900<=year<=2100 and type(phase) is int and phase==1 and type(par) is str and PAR_RE.fullmatch(par) and par[0]!=par[1],'identidade lote inválida')
 prefix=lote.split(':',1)[0]
 check(prefix==exame and lote==f'{exame}:F{phase}:{year:04d}:{par}','lote, exame, edição, fase e par divergentes')
def source_roles(c,adapter):
 names=['lote','variantes','ocorrencias','alternativas','evidencias']
 if adapter=='MIRROR_V1': names+=['contextos','contexto_vinculos']
 for name in names:
  check(c.execute('SELECT type FROM sqlite_master WHERE name=?',(name,)).fetchone()==('table',),'papel de tabela inválido')
  info=c.execute('PRAGMA table_xinfo('+name+')').fetchall()
  pk=tuple(r[1] for r in sorted((r for r in info if r[5]>0),key=lambda r:r[5]))
  check(pk==SOURCE_PK[name],'PK de fonte inválida')
  refs=[SOURCE_FK[name]] if name in SOURCE_FK else []
  if name=='contexto_vinculos': refs=[('contextos','contexto','id'),('ocorrencias','ocorrencia','id')]
  fks={}
  for r in c.execute('PRAGMA foreign_key_list('+name+')'): fks.setdefault(r[0],[]).append(r)
  check(all(any(len(g)==1 and (g[0][2],g[0][3],g[0][4])==ref for g in fks.values()) for ref in refs),'FK de fonte não declarada')
def sem_duplicatas(items):
 out={}
 for k,v in items:
  check(k not in out,'manifesto tem propriedade duplicada')
  out[k]=v
 return out
def counters(value):
 check(type(value) is dict and value and set(value)<=set(STATES),'estados inválidos')
 check(all(type(n) is int and 0<=n<=1000000 for n in value.values()),'contagens inválidas')
 return {s:value.get(s,0) for s in STATES}
def parse_manifest(path):
 try:
  with Path(path).open('rb') as f: raw=f.read(MAX_MANIFEST+1)
 except OSError: raise ImportacaoRecusada('manifesto indisponível') from None
 check(0<len(raw)<=MAX_MANIFEST,'manifesto excede limite')
 try: m=json.loads(raw,object_pairs_hook=sem_duplicatas)
 except (json.JSONDecodeError,UnicodeDecodeError): raise ImportacaoRecusada('manifesto inválido') from None
 check(type(m) is dict,'manifesto deve ser objeto')
 sources=m.get('sources'); expected=counters(m.get('counts')); exame=m.get('exame')
 check(type(exame) is str and re.fullmatch(r'[A-Z][A-Z0-9_]{1,31}',exame) is not None and not INTERNAL_RE.search(exame),'manifesto deve indicar exame único explícito')
 check(type(sources) is list and 0<len(sources)<=32,'quantidade de snapshots inválida')
 seen_file=set();seen_sha=set(); aggregated={s:0 for s in STATES}; descriptors=[]
 for item in sources:
  check(type(item) is dict,'snapshot inválido')
  filename=item.get('file'); digest=item.get('sha256'); size=item.get('bytes'); adapter=item.get('adapter')
  check(type(filename) is str and re.fullmatch(r'[A-Za-z0-9_.-]{1,128}',filename) is not None and filename not in ('.','..') and filename not in seen_file,'arquivo inválido ou repetido; use basename')
  check(type(digest) is str and re.fullmatch(r'[a-f0-9]{64}',digest) is not None and digest not in seen_sha,'digest inválido ou repetido')
  check(type(size) is int and 0<size<=MAX_DB,'bytes de snapshot inválidos')
  check(adapter in ('PRIMARY_V1','MIRROR_V1'),'adaptador desconhecido')
  item_counts=counters(item.get('counts'))
  for s,n in item_counts.items(): aggregated[s]+=n
  seen_file.add(filename);seen_sha.add(digest)
  descriptors.append((filename,digest,size,adapter,item_counts))
 check(aggregated==expected,'contagens de fontes divergem do agregado')
 return descriptors,expected,exame
def source(root,filename,digest,size,adapter):
 path=root/filename
 # Read exact bytes through a no-follow regular-file descriptor.
 check(not root.is_symlink() and root.is_dir() and path.parent.resolve()==root.resolve() and not path.is_symlink(),'snapshot fora do diretório aprovado')
 check(hasattr(os,'O_NOFOLLOW'),'plataforma sem guarda de folha symlink')
 try:
  fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW)
  with os.fdopen(fd,'rb') as f:
   st=os.fstat(f.fileno());check(stat.S_ISREG(st.st_mode) and st.st_size==size,'snapshot não é arquivo regular do tamanho esperado')
   raw=f.read(size+1)
 except OSError: raise ImportacaoRecusada('snapshot indisponível') from None
 check(len(raw)==size and hashlib.sha256(raw).hexdigest()==digest,'snapshot não corresponde ao manifesto')
 c=sqlite3.connect(':memory:')
 try:
  check(hasattr(c,'deserialize'),'SQLite sem desserialização')
  c.deserialize(raw);c.execute('PRAGMA trusted_schema=OFF');c.execute('PRAGMA query_only=ON')
  check(c.execute('PRAGMA integrity_check').fetchone()==('ok',),'integrity fonte')
  check(not c.execute('PRAGMA foreign_key_check').fetchall(),'FK fonte')
  source_roles(c,adapter)
  gates=c.execute('SELECT publicado,treino,correcao,texto_oficial_integral FROM ocorrencias').fetchall()
  check(bool(gates) and all(all(zero(v) for v in row) for row in gates),'gate fonte por linha diferente de zero exato')
 except BaseException:
  c.close();raise
 return c
def prevalidate_snapshot(src,adapter,expected,exame):
 # Validate ownership, cardinalities and acts locally BEFORE any row enters
 # the destination. Global FK and counts are not a substitute for this.
 is_primary=adapter=='PRIMARY_V1'
 lots={}; logical=set()
 lot_sql='SELECT id,ingresso,fase,par,quantidade,portal,caderno_baixado,fonte_chave,NULL FROM lote' if is_primary else 'SELECT id,ingresso,fase,par,quantidade,portal,caderno_baixado,chave_espelho,chave_primaria_inicial FROM lote'
 for i,y,phase,par,total,portal,fetched,leaf,initial in src.execute(lot_sql):
  check(type(par) is str and re.fullmatch(r'[A-Z]{2}|[A-Z]/[A-Z]',par),'par fonte inválido')
  canon=par.replace('/','');check_identity(i,y,phase,canon,exame)
  check(type(total) is int and total==72 and zero(fetched),'total/custódia fonte incompatível')
  document_url(portal);document_url(leaf)
  if initial is not None:document_url(initial)
  trio=(y,phase,canon);check(i not in lots and trio not in logical,'duplicata lógica local')
  logical.add(trio);lots[i]={'canon':canon,'leaf':leaf,'initial':initial,'pairs':{},'numbers':set(),'ann':[]}
 check(bool(lots),'fonte sem lote')
 pair_sql='SELECT lote,par,fonte_chave,1,anulada,mapeamento_transversal FROM variantes' if is_primary else 'SELECT v.lote,v.par,l.chave_espelho,v.pagina_espelho,v.anulada_espelho,v.equivalencia_confirmada FROM variantes v LEFT JOIN lote l ON l.id=v.lote'
 for i,par,leaf,page,ann,equiv in src.execute(pair_sql):
  check(i in lots and type(par) is str and PAR_RE.fullmatch(par) and par[0]!=par[1] and par not in lots[i]['pairs'],'par inválido/duplicado ou lote externo')
  check(type(page) is int and (page==1 if is_primary else 1<=page<=4) and zero(equiv),'página/ equivalência imprópria')
  check(ann is None or (type(ann) is int and 1<=ann<=72),'anulação fora da faixa nominal')
  document_url(leaf)
  lots[i]['pairs'][par]=(leaf,page,ann)
 for lot in lots.values():
  pairs=lot['pairs'];letters=''.join(pairs)
  check(len(pairs)==4 and len(set(letters))==8 and lot['canon'] in pairs,'quatro pares disjuntos e canônico requeridos')
  check(pairs[lot['canon']][0]==lot['leaf'],'folha do canônico não coincide com o registro fonte')
  if not is_primary:check({v[1] for v in pairs.values()}=={1,2,3,4},'páginas espelho não formam conjunto próprio')
 allowed=({'apoio_textual_normalizado_hold_primario','hold_meta','hold_visual','anulada_confirmada'} if is_primary else {'apoio_normalizado_hold_primario','hold_meta','hold_visual','anulacao_espelho_hold_primario'})
 supported=set();pos={};observed={s:0 for s in STATES}
 flag='chave_oficial_confirmada' if is_primary else 'chave_primaria_inicial_confirmada'
 fields='id,lote,numero,pagina_oficial,status,motivo,enunciado_normalizado,tags,habilidade,inicio,dica1,dica2,resolucao,observacao,'+flag
 for row in src.execute('SELECT '+fields+' FROM ocorrencias'):
  i,lot,n,page,status,reason,stem,tags,skill,start,h1,h2,solution,obs,flagval=row
  check(type(i) is str and type(lot) is str and lot in lots and type(n) is int and 1<=n<=72 and i==f'{lot}:{n:02d}' and i not in pos and n not in lots[lot]['numbers'],'posição sem posse/identidade local')
  check(page is None and status in allowed,'página ou ato incompatível com adaptador')
  check(type(flagval) is int and flagval in (0,1),'flag documental não booleana')
  text_safe(reason)
  state=STATUS[status];observed[state]+=1;pos[i]=(lot,state,flagval);lots[lot]['numbers'].add(n)
  if state=='HOLD_FATUAL_PRIVADO':
   for v in (stem,tags,skill,start,h1,h2,solution,obs):text_safe(v)
   check(flagval==(1 if is_primary or lots[lot]['initial'] is not None else 0),'evidência documental/flag inconsistente')
   supported.add(i)
  else:
   check(all(v is None for v in (stem,tags,skill,start,h1,h2,solution)),'reserva com material')
   check(flagval==(1 if is_primary and state=='EXCLUSAO_ANULADA_PRIMARIA' else 0),'flag indevida em reserva')
  if state in ('EXCLUSAO_ANULADA_PRIMARIA','HOLD_ANULACAO_ESPELHO'):lots[lot]['ann'].append(n)
 for lot in lots.values():
  check(lot['numbers']==set(range(1,73)),'posições nominais do próprio snapshot incompletas')
  expected_ann=lot['pairs'][lot['canon']][2]
  check(lot['ann']==([] if expected_ann is None else [expected_ann]),'ato de anulação não confere com posição canônica')
 check(observed==expected,'contagens deste snapshot divergentes')
 options={i:set() for i in supported}
 for i,letter,body in src.execute('SELECT ocorrencia,letra,representacao_factual FROM alternativas'):
  check(i in supported and type(letter) is str and letter in ('A','B','C','D') and letter not in options[i],'alternativa de outro snapshot, fora de apoio ou duplicada')
  text_safe(body);options[i].add(letter)
 check(all(v==set('ABCD') for v in options.values()),'alternativas incompletas neste snapshot')
 evid={i:{} for i in pos}
 for i,kind,url,loc in src.execute('SELECT ocorrencia,tipo,url,localizador FROM evidencias'):
  check(i in pos and type(kind) is str and kind in EVID,'evidência de outro snapshot ou tipo desconhecido')
  lot,state,flagval=pos[i];record=lots[lot]
  if state=='HOLD_FATUAL_PRIVADO':
   allowed_kind={'item_individual_secundario','chave_primaria'} if is_primary else {'item_individual_secundario','chave_espelho'}|({'chave_primaria_inicial'} if flagval==1 else set())
  elif state=='EXCLUSAO_ANULADA_PRIMARIA' and is_primary: allowed_kind={'anulacao_primaria','chave_primaria'}
  elif state=='HOLD_ANULACAO_ESPELHO' and not is_primary:allowed_kind={'espelho_anulacao'}
  else:allowed_kind=set()
  check(kind in allowed_kind,'ato documental incompatível com adaptador e estado')
  document_url(url);text_safe(loc)
  if kind in ('chave_primaria','chave_espelho','espelho_anulacao'):check(url==record['leaf'],'folha de outro par/lote')
  if kind=='chave_primaria_inicial':check(record['initial'] is not None and url==record['initial'],'primária inicial sem vínculo documental')
  urls=evid[i].setdefault(kind,set());check(url not in urls,'evidência duplicada');urls.add(url)
 for i,(lot,state,flagval) in pos.items():
  e=evid[i]
  if state=='HOLD_FATUAL_PRIVADO':
   check(len(e.get('item_individual_secundario',set()))>=2,'apoio sem duas evidências locais')
   required='chave_primaria' if is_primary else 'chave_espelho'
   check(len(e.get(required,set()))==1,'apoio sem folha do par')
   if not is_primary and flagval:check(len(e.get('chave_primaria_inicial',set()))==1,'apoio sem primária inicial vinculada')
  elif state=='EXCLUSAO_ANULADA_PRIMARIA':
   check(len(e.get('anulacao_primaria',set()))>=1 and len(e.get('chave_primaria',set()))==1,'anulação primária sem ato/folha local')
  elif state=='HOLD_ANULACAO_ESPELHO':check(len(e.get('espelho_anulacao',set()))==1,'anulação espelho sem ato local')
 if not is_primary:
  contexts={};links={}
  for i,lot,body,integral in src.execute('SELECT id,lote,descricao_factual,integral FROM contextos'):
   check(type(i) is str and type(lot) is str and lot in lots and i.startswith(lot+':') and i not in contexts and zero(integral),'contexto sem posse local ou integral')
   text_safe(i);text_safe(body);contexts[i]=lot;links[i]=set()
  for ctx,i in src.execute('SELECT contexto,ocorrencia FROM contexto_vinculos'):
   check(ctx in contexts and i in supported and contexts[ctx]==pos[i][0] and i not in links[ctx],'vínculo de contexto não pertence a este snapshot/lote')
   links[ctx].add(i)
  check(all(v for v in links.values()),'contexto sem vínculo local')
 return observed

def validate(con,expected):
 check(con.execute('PRAGMA integrity_check').fetchone()==('ok',),'integrity destino')
 check(not con.execute('PRAGMA foreign_key_check').fetchall(),'FK destino')
 observed=dict(con.execute('SELECT estado,count(*) FROM posicoes GROUP BY estado'))
 check(set(observed)<=set(STATES) and all(observed.get(s,0)==n for s,n in expected.items()),'reconciliação nominal')
 n=expected['HOLD_FATUAL_PRIVADO']
 count=lambda table:con.execute(f'SELECT count(*) FROM {table}').fetchone()[0]
 check(count('materiais_privados')==n and count('alternativas_privadas')==4*n,'cardinalidades')
 check(all(all(zero(v) for v in row) for row in con.execute('SELECT publicacao,treino,score,texto_oficial_integral FROM posicoes')),'gates destino por linha')
 check(all(all(zero(v) for v in row) for row in con.execute('SELECT autorizacao_treino,qa_independente FROM materiais_privados')),'QA/treino por linha')
 check(not con.execute('SELECT l.id FROM lotes l WHERE (SELECT count(*) FROM posicoes p WHERE p.lote=l.id)!=l.total_posicoes OR (SELECT count(*) FROM pares_documentais v WHERE v.lote=l.id)!=4 OR NOT EXISTS(SELECT 1 FROM pares_documentais v WHERE v.lote=l.id AND v.par=l.par_canonico)').fetchall(),'lotes/pares incompletos')
 check(not con.execute("SELECT p.id FROM posicoes p WHERE estado='HOLD_FATUAL_PRIVADO' AND ((SELECT count(*) FROM materiais_privados m WHERE m.ocorrencia=p.id)!=1 OR (SELECT count(*) FROM alternativas_privadas a WHERE a.ocorrencia=p.id)!=4 OR (SELECT count(*) FROM fontes_documentais f WHERE f.ocorrencia=p.id AND tipo='ITEM_INDIVIDUAL_SECUNDARIO')<2)").fetchall(),'material/alternativas/fontes incompletos')
 check(not con.execute("SELECT p.id FROM posicoes p JOIN materiais_privados m ON p.id=m.ocorrencia WHERE p.estado!='HOLD_FATUAL_PRIVADO'").fetchall(),'material em reserva')
 check(not con.execute('SELECT id FROM lotes WHERE hash_prova_integral IS NOT NULL OR bytes_prova_integral IS NOT NULL OR prova_integral_custodia!=0').fetchall(),'prova inventada')
 check(not con.execute('SELECT lote,par FROM pares_documentais WHERE hash_folha IS NOT NULL OR bytes_folha IS NOT NULL OR equivalencia_cruzada!=0').fetchall(),'folha inventada')
 check(not con.execute('SELECT id FROM posicoes WHERE pagina_oficial IS NOT NULL').fetchall(),'página inventada')
 check(not con.execute('SELECT v.contexto,v.ocorrencia FROM vinculos_contexto v JOIN contextos_privados c ON c.id=v.contexto JOIN posicoes p ON p.id=v.ocorrencia WHERE c.lote!=p.lote').fetchall(),'contexto de lote errado')
 tables=[r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")]
 check(all(not any('chave' in col[1].lower() or 'gabarito' in col[1].lower() for col in con.execute('PRAGMA table_info('+t+')')) for t in tables),'chave estruturada exportada')
 return {'counts':expected,'snapshots':count('snapshots'),'lotes':count('lotes'),'pares':count('pares_documentais'),'materiais':n,'alternativas':4*n,'contextos':count('contextos_privados'),'fontes':count('fontes_documentais'),'gates':{'publicacao':0,'treino':0,'score':0,'integral':0,'qa_independente':0}}
def build(root,manifest,output,*,modo_privado=False):
 check(modo_privado is True,'modo editorial privado explícito necessário; não é autenticação')
 root=Path(root);output=Path(output)
 check(not output.exists() and not output.is_symlink(),'destino existente; não substituir')
 descriptors,expected,exame=parse_manifest(manifest)
 dst=sqlite3.connect(':memory:')
 dst.execute('PRAGMA foreign_keys=ON');dst.executescript(SCHEMA)
 try:
  for i,(filename,digest,size,adapter,source_expected) in enumerate(descriptors,1):
   sid=f'snapshot-{i}'
   src=source(root,filename,digest,size,adapter)
   try:
    prevalidate_snapshot(src,adapter,source_expected,exame)
    dst.execute('INSERT INTO snapshots VALUES(?,?,?,?)',(sid,filename,size,digest))
    if adapter=='PRIMARY_V1':
     for lote,year,phase,par,dt,total,portal,desc,fetched in src.execute('SELECT id,ingresso,fase,par,dia_aplicacao,quantidade,portal,observacao,caderno_baixado FROM lote'):
      check(zero(fetched),'fonte já detém caderno; adaptador HOLD inadequado')
      check(type(par) is str and re.fullmatch(r'[A-Z]{2}|[A-Z]/[A-Z]',par),'par de origem inválido')
      canon=par.replace('/','');check_identity(lote,year,phase,canon,exame)
      dst.execute('INSERT INTO lotes(id,snapshot,edicao,fase,par_canonico,portal_url,total_posicoes,aplicacao,observacao) VALUES(?,?,?,?,?,?,?,?,?)',(lote,sid,year,phase,canon,portal,total,dt,desc))
     for lote,par,url,ann,mapped in src.execute('SELECT lote,par,fonte_chave,anulada,mapeamento_transversal FROM variantes'):
      check(zero(mapped),'equivalência transversal não suportada')
      check(type(par) is str and PAR_RE.fullmatch(par) and par[0]!=par[1] and (ann is None or (type(ann) is int and 1<=ann<=72)),'par/posição de anulação inválido')
      dst.execute('INSERT INTO pares_documentais(lote,par,folha_url,pagina_folha,classe_folha,anulacao_localizada) VALUES(?,?,?,?,?,?)',(lote,par,url,1,'PRIMARIA_DOCUMENTAL',ann))
    else:
     for lote,year,phase,par,total,portal,desc,fetched in src.execute('SELECT id,ingresso,fase,par,quantidade,portal,observacao,caderno_baixado FROM lote'):
      check(zero(fetched),'fonte já detém caderno; adaptador HOLD inadequado');check_identity(lote,year,phase,par,exame)
      dst.execute('INSERT INTO lotes(id,snapshot,edicao,fase,par_canonico,portal_url,total_posicoes,observacao) VALUES(?,?,?,?,?,?,?,?)',(lote,sid,year,phase,par,portal,total,desc))
     for lote,par,page,ann,mirror,equiv in src.execute('SELECT v.lote,v.par,v.pagina_espelho,v.anulada_espelho,l.chave_espelho,v.equivalencia_confirmada FROM variantes v JOIN lote l ON l.id=v.lote'):
      check(zero(equiv),'equivalência transversal não suportada')
      check(type(par) is str and PAR_RE.fullmatch(par) and par[0]!=par[1] and type(page) is int and 1<=page<=4 and (ann is None or (type(ann) is int and 1<=ann<=72)),'par/página/posição de anulação inválido')
      dst.execute('INSERT INTO pares_documentais(lote,par,folha_url,pagina_folha,classe_folha,anulacao_localizada) VALUES(?,?,?,?,?,?)',(lote,par,mirror,page,'ESPELHO_DOCUMENTAL_SEM_DEFINITIVA_PRIMARIA',ann))
    observed={s:0 for s in STATES}
    # Deliberately select no key/answer column. Resolution itself remains
    # private pedagogical material, distinct from a structured official key.
    sql='SELECT id,lote,numero,pagina_oficial,status,motivo,enunciado_normalizado,tags,habilidade,inicio,dica1,dica2,resolucao,observacao FROM ocorrencias ORDER BY lote,numero'
    for row in src.execute(sql):
     id,lote,num,page,status,reason,stem,tags,skill,start,h1,h2,sol,obs=row
     check(page is None,'página física não demonstrada')
     check(type(id) is str and type(lote) is str and type(num) is int and 1<=num<=72 and id==f'{lote}:{num:02d}','posição sem identidade canônica')
     text_safe(reason)
     check(status in STATUS,'status da fonte não reconhecido')
     state=STATUS[status];observed[state]+=1
     dst.execute('INSERT INTO posicoes(id,lote,numero,estado,motivo) VALUES(?,?,?,?,?)',(id,lote,num,state,reason))
     if state=='HOLD_FATUAL_PRIVADO':
      fields=(stem,tags,skill,start,h1,h2,sol,obs)
      for field in fields: text_safe(field)
      dst.execute('INSERT INTO materiais_privados(ocorrencia,tipo,enunciado_normalizado,tags,habilidade,inicio,dica1,dica2,resolucao_autoral,observacao) VALUES(?,?,?,?,?,?,?,?,?,?)',(id,'REPRESENTACAO_FATUAL_NORMALIZADA',*fields))
     else: check(all(x is None for x in (stem,tags,skill,start,h1,h2,sol)),'reserva contém material')
    check(observed==source_expected,'contagens deste snapshot divergentes')
    for i_alt,letter,body in src.execute('SELECT ocorrencia,letra,representacao_factual FROM alternativas ORDER BY ocorrencia,letra'):
     text_safe(body);check(type(letter) is str and letter in ('A','B','C','D'),'letra inválida')
     dst.execute('INSERT INTO alternativas_privadas VALUES(?,?,?)',(i_alt,letter,body))
    for id,kind,url,loc in src.execute('SELECT ocorrencia,tipo,url,localizador FROM evidencias ORDER BY ocorrencia,tipo,url'):
     check(kind in EVID,'tipo de evidência não reconhecido')
     dst.execute('INSERT INTO fontes_documentais VALUES(?,?,?,?)',(id,EVID[kind],url,loc))
    if adapter=='MIRROR_V1':
     dst.executemany('INSERT INTO contextos_privados VALUES(?,?,?,?)',src.execute('SELECT id,lote,descricao_factual,integral FROM contextos'))
     dst.executemany('INSERT INTO vinculos_contexto VALUES(?,?)',src.execute('SELECT contexto,ocorrencia FROM contexto_vinculos'))
   finally: src.close()
  dst.commit()
  stats=validate(dst,expected)
  # New DB becomes visible only after successful validation. Hard link is a
  # no-overwrite, same-filesystem commit; failure has no permissive fallback.
  with tempfile.NamedTemporaryFile(dir=output.parent,prefix='.hold-',delete=False) as tmp: temp=Path(tmp.name)
  try:
   c=sqlite3.connect(temp)
   try: dst.backup(c)
   finally: c.close()
   reopened=sqlite3.connect(temp.resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
   try: check(validate(reopened,expected)==stats,'reabertura divergente')
   finally: reopened.close()
   raw=temp.read_bytes()
   os.link(temp,output)
   return {'exame':exame,'sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw),**stats}
  finally: temp.unlink(missing_ok=True)
 finally: dst.close()
def main(argv=None):
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--fontes',type=Path,required=True)
 p.add_argument('--manifesto',type=Path,required=True)
 p.add_argument('--saida',type=Path,required=True)
 p.add_argument('--consulta-privada',action='store_true')
 args=p.parse_args(argv)
 try: result=build(args.fontes,args.manifesto,args.saida,modo_privado=args.consulta_privada)
 except (ImportacaoRecusada,sqlite3.DatabaseError,OSError):
  p.error('Importação HOLD recusada. Verifique manifesto, fontes, integridade e gates em ambiente editorial privado.')
 print(json.dumps(result,ensure_ascii=False,indent=2))
 return 0
if __name__=='__main__': raise SystemExit(main())
