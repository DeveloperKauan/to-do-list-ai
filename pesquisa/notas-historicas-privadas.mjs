// Importador SQLite offline de observações históricas PRIVADAS do Prepara.
// O chamador fornece exclusivamente projeções autorizadas; não recebe planilha,
// endereço de Drive, nome de participante, documento, anexo, fórmula, conta ou
// credencial. A validação do titular é preservada, não reavaliada. Este contrato
// não prova anonimização, direitos, publicabilidade, escala ou uma nota oficial.
import { constants, openSync, closeSync, fstatSync, lstatSync, realpathSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { selarArtefatoEditorial } from '../motor/conteudo.mjs';

const schema = 'prepara.notas-historicas-privadas/1';
const applicationId = 0x50524e48; // PRNH, domínio próprio; não usar BD de tentativas.
const versaoSql = 1;
const comuns = ['grupo','categoria','universidade','curso','campus','turno','semestre','chamada','modalidade_vaga'];
const medidas = Object.freeze({
  observacao: ['pontuacao_final','acertos_1','acertos_2','acertos_3','redacao','classificacao'],
  oferta_referencia: ['classificacao','vagas','candidatos','candidatos_por_vaga'],
  agregado: ['valor_agregado','denominador'],
});
const tabelas = Object.freeze({
  observacao:'notas_observacoes', oferta_referencia:'ofertas_referencias', agregado:'notas_agregados',
});
const metricas = [
  'nota_corte_oficial','nota_ultimo_convocado_oficial','nota_ultimo_matriculado_oficial',
  'menor_nota_aprovado_relatada','media_aprovados_relatada','mediana_aprovados_relatada',
  'outro_agregado_documentado',
];
const fontesCampos = ['fonte_id','versao_fonte','origem','validacao','prova','ano_edicao','ano_aplicacao',
  'ano_ingresso','sha256_fonte','modificado_em'];
const normCampos = ['grupo','categoria','semestre','chamada','universidade_contexto'];
const chave = ['fonte_id','versao_fonte','aba_id','linha'];
const falha = () => { throw new TypeError('Pacote de notas históricas privadas inválido.'); };
const conflito = () => { throw new TypeError('Conflito de versão ou linha de origem; nenhuma alteração aplicada.'); };
const exigir = ok => { if(!ok)falha(); };
const code = x => typeof x==='string' && /^[a-zA-Z0-9][a-zA-Z0-9._:+-]{0,159}$/.test(x);
const sha = x => typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
const ano = x => Number.isSafeInteger(x) && x>=2000 && x<=2100;
const linha = x => Number.isSafeInteger(x) && x>=1 && x<=10000000;
const origens = ['titular_validada','oficial_publicada_declarada'];
// Apenas strings escalares curtas, não comentários, links de acesso ou campos
// livres. A allowlist estrutural não detecta PII arbitrariamente colocada numa
// célula: cabe ao chamador autorizado produzir o recorte seguro e reter campos.
const texto = (x,max=240) => typeof x==='string' && x.length<=max &&
  !/[@\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x) &&
  !/\b(?:https?|mailto|file):/iu.test(x);
const rotulo = (x,max=180) => texto(x,max) && x.trim().length>0;
const rotuloOuNull = x => x===null || rotulo(x);
function campos(x,ks){
  exigir(x && typeof x==='object' && Object.getPrototypeOf(x)===Object.prototype);
  exigir(Reflect.ownKeys(x).length===ks.length && ks.every(k=>{
    const d=Object.getOwnPropertyDescriptor(x,k);
    return d && d.enumerable && Object.hasOwn(d,'value');
  }));
}
function lista(x,min,max){
  exigir(Array.isArray(x) && Object.getPrototypeOf(x)===Array.prototype &&
    x.length>=min && x.length<=max && Reflect.ownKeys(x).length===x.length+1);
  for(let i=0;i<x.length;i++){
    const d=Object.getOwnPropertyDescriptor(x,String(i));
    exigir(d && d.enumerable && Object.hasOwn(d,'value'));
  }
}
function dataFonte(x){
  return x===null || (typeof x==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(x) &&
    Number.isFinite(Date.parse(x)));
}
function validarFonte(f){
  campos(f,fontesCampos);
  exigir(code(f.fonte_id) && code(f.versao_fonte) && origens.includes(f.origem) &&
    f.validacao==='fornecida_pelo_titular' && code(f.prova) && ano(f.ano_edicao) &&
    (f.ano_aplicacao===null || ano(f.ano_aplicacao)) && (f.ano_ingresso===null || ano(f.ano_ingresso)) &&
    (f.sha256_fonte===null || sha(f.sha256_fonte)) && dataFonte(f.modificado_em));
}
function validarCelula(c){
  if(c===null)return;
  campos(c,['formatted','effective']);
  exigir(c.formatted===null || texto(c.formatted));
  if(c.effective===null)return;
  const e=c.effective;
  exigir(e && typeof e==='object' && Object.getPrototypeOf(e)===Object.prototype &&
    Reflect.ownKeys(e).length===1);
  const k=Reflect.ownKeys(e)[0];
  exigir(['numberValue','stringValue','boolValue'].includes(k));
  campos(e,[k]);
  const v=e[k];
  exigir(k==='numberValue' ? typeof v==='number' && Number.isFinite(v) :
    k==='boolValue' ? typeof v==='boolean' : texto(v));
}
function bruto(c){
  if(c===null || c.effective===null)return null;
  return Object.values(c.effective)[0];
}
const presente = c => { const v=bruto(c); return v!==null && (typeof v!=='string' || v.trim().length>0); };
const rawJson = c => { const v=bruto(c); return v===null?null:JSON.stringify(v); };
// Número derivado não substitui o valor bruto. Só número efetivo ou texto
// inteiro inequivocamente representável. Não converter separador decimal,
// milhares, ordinal, rótulo, fórmula, booleano ou campo textual ambíguo.
function numero(c,inteiro=false){
  const v=bruto(c);
  if(typeof v==='number')return (!inteiro || Number.isSafeInteger(v))?v:null;
  if(typeof v==='string' && /^[-+]?\d{1,16}$/.test(v)){
    const n=Number(v);return Number.isSafeInteger(n)?n:null;
  }
  return null;
}
const medidaInteira = k => ['classificacao','vagas','candidatos','denominador'].includes(k);
function validarRegistro(r,f){
  exigir(r && typeof r==='object');
  // Não ler um getter de tipo antes de verificar que é propriedade de dados.
  const dt=Object.getOwnPropertyDescriptor(r,'tipo');
  exigir(dt && dt.enumerable && Object.hasOwn(dt,'value') && typeof dt.value==='string' && Object.hasOwn(medidas,dt.value));
  const tipo=dt.value, ms=medidas[tipo];
  campos(r,['tipo','aba_id','aba_nome','linha','normalizados','celulas','escalas','campos_retidos',
    ...(tipo==='agregado'?['metrica_agregada']:[])]);
  exigir(code(r.aba_id) && rotuloOuNull(r.aba_nome) && linha(r.linha));
  campos(r.normalizados,normCampos);
  const n=r.normalizados;
  exigir(rotuloOuNull(n.grupo) && rotuloOuNull(n.categoria) && rotuloOuNull(n.chamada) &&
    (n.semestre===null || n.semestre===1 || n.semestre===2) && rotuloOuNull(n.universidade_contexto));
  const cs=[...comuns,...ms];campos(r.celulas,cs);
  for(const c of cs)validarCelula(r.celulas[c]);
  // Não inferir normalização ou instituição de outro campo automaticamente.
  for(const k of ['grupo','categoria','semestre','chamada'])
    exigir(n[k]===null || presente(r.celulas[k]));
  exigir(n.universidade_contexto===null || r.celulas.universidade===null);
  campos(r.escalas,ms);
  for(const k of ms)exigir(rotulo(r.escalas[k],80));
  lista(r.campos_retidos,0,cs.length);
  exigir(new Set(r.campos_retidos).size===r.campos_retidos.length &&
    r.campos_retidos.every(k=>cs.includes(k) && r.celulas[k]===null));
  // Uma referência de oferta sem nota não vira observação nem oferta
  // distinta. Classificação ou capacidade, se informadas, ainda são privadas.
  if(tipo==='observacao')
    exigir(['pontuacao_final','acertos_1','acertos_2','acertos_3','redacao'].some(k=>presente(r.celulas[k])));
  if(tipo==='oferta_referencia')
    exigir(presente(r.celulas.curso) || presente(r.celulas.universidade) ||
      presente(r.celulas.campus) || n.universidade_contexto!==null);
  if(tipo==='agregado'){
    exigir(metricas.includes(r.metrica_agregada) && presente(r.celulas.valor_agregado));
    if(r.metrica_agregada.endsWith('_oficial'))exigir(f.origem==='oficial_publicada_declarada');
  }
}
function preparar(p){
  campos(p,['schema','fonte','registros']);exigir(p.schema===schema);
  validarFonte(p.fonte);lista(p.registros,1,5000);
  const ids=new Set();
  for(const r of p.registros){
    validarRegistro(r,p.fonte);
    const id=JSON.stringify([r.aba_id,r.linha]);exigir(!ids.has(id));ids.add(id);
  }
  return {
    fonte:p.fonte, fonteDigest:selarArtefatoEditorial({tipo:schema,fonte:p.fonte}),
    registros:p.registros.map(r=>({
      r,digest:selarArtefatoEditorial({tipo:schema,fonte:[p.fonte.fonte_id,p.fonte.versao_fonte],
        registro:{...r,campos_retidos:[...r.campos_retidos].sort()}}),
    })),
  };
}
const particao=()=>({observacao:0,oferta_referencia:0,agregado:0});
export function inspecionarPacoteNotasPrivadas(p){
  const {registros}=preparar(p),porTipo=particao();
  for(const {r} of registros)porTipo[r.tipo]++;
  return Object.freeze({estado:'declarado_validado_estrutura_privada',registros:registros.length,
    porTipo:Object.freeze(porTipo),notasReauditadas:0,publicados:0});
}

const idCols = 'fonte_id TEXT NOT NULL, versao_fonte TEXT NOT NULL, aba_id TEXT NOT NULL, linha INTEGER NOT NULL';
const pk = 'PRIMARY KEY (fonte_id, versao_fonte, aba_id, linha)';
const tipoCheck = "tipo TEXT NOT NULL CHECK (tipo IN ('observacao','oferta_referencia','agregado'))";
const sqlRaw = campos=>campos.map(k=>k+'_raw TEXT').join(', ');
const sqlMed = campos=>campos.map(k=>k+'_raw TEXT, '+k+'_num '+(medidaInteira(k)?'INTEGER':'REAL')+
  ', '+k+'_escala TEXT NOT NULL').join(', ');
const ddlFontes = `CREATE TABLE notas_fontes (
  fonte_id TEXT NOT NULL, versao_fonte TEXT NOT NULL,
  origem TEXT NOT NULL CHECK (origem IN ('titular_validada','oficial_publicada_declarada')),
  validacao TEXT NOT NULL CHECK (validacao='fornecida_pelo_titular'),
  prova TEXT NOT NULL, ano_edicao INTEGER NOT NULL, ano_aplicacao INTEGER, ano_ingresso INTEGER,
  sha256_fonte TEXT, modificado_em TEXT, fonte_digest TEXT NOT NULL,
  PRIMARY KEY (fonte_id, versao_fonte)
) STRICT`;
const ddlLinhas = `CREATE TABLE notas_linhas (
  ${idCols}, ${tipoCheck}, aba_nome TEXT,
  ${sqlRaw(comuns)},
  grupo TEXT, categoria TEXT, semestre INTEGER CHECK (semestre IS NULL OR semestre IN (1,2)),
  chamada TEXT, universidade_contexto TEXT,
  celulas_json TEXT NOT NULL CHECK (json_valid(celulas_json)),
  escalas_json TEXT NOT NULL CHECK (json_valid(escalas_json)),
  campos_retidos_json TEXT NOT NULL CHECK (json_valid(campos_retidos_json)),
  registro_digest TEXT NOT NULL,
  CHECK (linha>=1), ${pk}, UNIQUE (fonte_id, versao_fonte, aba_id, linha, tipo),
  FOREIGN KEY (fonte_id, versao_fonte) REFERENCES notas_fontes (fonte_id, versao_fonte)
) STRICT`;
const sqlDetalhe = tipo=>`CREATE TABLE ${tabelas[tipo]} (
  ${idCols}, tipo TEXT NOT NULL CHECK (tipo='${tipo}'),
  ${tipo==='agregado'?"metrica_agregada TEXT NOT NULL CHECK (metrica_agregada IN ("+metricas.map(x=>"'"+x+"'").join(',')+")),":''}
  ${sqlMed(medidas[tipo])}, ${pk},
  FOREIGN KEY (fonte_id, versao_fonte, aba_id, linha, tipo)
    REFERENCES notas_linhas (fonte_id, versao_fonte, aba_id, linha, tipo)
) STRICT`;
const ddl = Object.freeze({
  notas_fontes:ddlFontes, notas_linhas:ddlLinhas,
  notas_observacoes:sqlDetalhe('observacao'), ofertas_referencias:sqlDetalhe('oferta_referencia'),
  notas_agregados:sqlDetalhe('agregado'),
  notas_por_oferta_raw:'CREATE INDEX notas_por_oferta_raw ON notas_linhas (universidade_raw, universidade_contexto, curso_raw, campus_raw, turno_raw, tipo)',
});
function verificarEsquema(db){
  exigir(db.prepare('PRAGMA application_id').get().application_id===applicationId &&
    db.prepare('PRAGMA user_version').get().user_version===versaoSql);
  const objetos=db.prepare("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name").all();
  exigir(objetos.length===Object.keys(ddl).length &&
    objetos.every(o=>Object.hasOwn(ddl,o.name) && o.sql===ddl[o.name]));
  exigir(db.prepare('PRAGMA foreign_key_check').all().length===0);
  // O importador nunca aceita como repetida uma linha órfã de detalhe.
  for(const t of Object.keys(tabelas)){
    const d=tabelas[t];
    exigir(!db.prepare(`SELECT 1 FROM notas_linhas l WHERE l.tipo=? AND NOT EXISTS (
      SELECT 1 FROM ${d} v WHERE v.fonte_id=l.fonte_id AND v.versao_fonte=l.versao_fonte
      AND v.aba_id=l.aba_id AND v.linha=l.linha) LIMIT 1`).get(t));
  }
}
const privado = st => st.uid===process.getuid() && (st.mode & 0o077)===0;
function arquivoPrivado(caminho){
  exigir(process.platform==='linux' && typeof process.getuid==='function' &&
    typeof process.geteuid==='function' && process.getuid()===process.geteuid() &&
    Number.isInteger(constants.O_NOFOLLOW) && Number.isInteger(constants.O_NONBLOCK));
  exigir(typeof caminho==='string' && caminho.length<=1024 && !caminho.includes('\0') &&
    isAbsolute(caminho) && resolve(caminho)===caminho && extname(caminho)==='.sqlite');
  const raizProjeto=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
  const rel=relative(raizProjeto,caminho);
  exigir(rel==='..' || rel.startsWith('..'+sep) || isAbsolute(rel));
  const pai=dirname(caminho),p=lstatSync(pai);
  exigir(p.isDirectory() && privado(p) && realpathSync(pai)===pai);
  // Só uma pasta privada previamente escolhida, exclusiva do operador e
  // fora deste checkout. Não é contenção atômica contra outro processo do
  // mesmo UID; não usar arquivo de origem, rota ou armazenamento público.
  const flags=constants.O_RDWR|constants.O_NOFOLLOW|constants.O_NONBLOCK;
  let fd,novo=false;
  try{
    try{fd=openSync(caminho,flags|constants.O_CREAT|constants.O_EXCL,0o600);novo=true}
    catch(e){if(e?.code!=='EEXIST')throw e;fd=openSync(caminho,flags)}
    const s=fstatSync(fd),a=lstatSync(caminho),p2=lstatSync(pai);
    exigir(s.isFile() && a.isFile() && privado(s) && s.nlink===1 && a.nlink===1 &&
      s.dev===a.dev && s.ino===a.ino && realpathSync(caminho)===caminho &&
      p2.isDirectory() && p2.dev===p.dev && p2.ino===p.ino && privado(p2));
    return novo;
  }finally{if(fd!==undefined)closeSync(fd)}
}
const inserirSQL = (db,tabela,cols)=>db.prepare(`INSERT INTO ${tabela} (${cols.join(',')}) VALUES (${cols.map(()=>'?').join(',')})`);
const contarSQL = (db,tabela)=>db.prepare(`SELECT count(*) AS n FROM ${tabela}`);
const linhaCols = [...chave,'tipo','aba_nome',...comuns.map(k=>k+'_raw'),...normCampos,
  'celulas_json','escalas_json','campos_retidos_json','registro_digest'];
const detalheCols = t=>[...chave,'tipo',...(t==='agregado'?['metrica_agregada']:[]),
  ...medidas[t].flatMap(k=>[k+'_raw',k+'_num',k+'_escala'])];
const valoresMed = r=>medidas[r.tipo].flatMap(k=>[rawJson(r.celulas[k]),numero(r.celulas[k],medidaInteira(k)),r.escalas[k]]);
const idDe = (f,r)=>[f.fonte_id,f.versao_fonte,r.aba_id,r.linha];
function abrir(caminho,novo){
  const db=new DatabaseSync(caminho);
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000; PRAGMA temp_store=MEMORY;');
    if(novo) {
      db.exec('BEGIN IMMEDIATE;');
      for(const sql of Object.values(ddl))db.exec(sql);
      db.exec(`PRAGMA application_id=${applicationId}; PRAGMA user_version=${versaoSql}; COMMIT;`);
    }
    verificarEsquema(db);
    db.exec('PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON;');
    const fAnt=db.prepare('SELECT fonte_digest FROM notas_fontes WHERE fonte_id=? AND versao_fonte=?');
    const rAnt=db.prepare('SELECT tipo,registro_digest FROM notas_linhas WHERE fonte_id=? AND versao_fonte=? AND aba_id=? AND linha=?');
    const iFonte=inserirSQL(db,'notas_fontes',[...fontesCampos,'fonte_digest']);
    const iLinha=inserirSQL(db,'notas_linhas',linhaCols);
    const iDetalhes=Object.fromEntries(Object.keys(tabelas).map(t=>[t,inserirSQL(db,tabelas[t],detalheCols(t))]));
    const cont=Object.fromEntries(Object.keys(tabelas).map(t=>[t,contarSQL(db,tabelas[t])]));
    const contaFontes=contarSQL(db,'notas_fontes');
    const fontesDistintas=db.prepare('SELECT count(DISTINCT fonte_id) AS n FROM notas_fontes');
    let fechado=false;
    return Object.freeze({
      importar(pacote){
        exigir(!fechado);
        const {fonte:f,fonteDigest,registros}=preparar(pacote);
        const inseridos=particao(),repetidos=particao();
        let iniciou=false;
        try{
          db.exec('BEGIN IMMEDIATE;');iniciou=true;
          const fonteAntiga=fAnt.get(f.fonte_id,f.versao_fonte);
          if(fonteAntiga && fonteAntiga.fonte_digest!==fonteDigest)conflito();
          if(!fonteAntiga)iFonte.run(...fontesCampos.map(k=>f[k]),fonteDigest);
          for(const {r,digest} of registros){
            const id=idDe(f,r),old=rAnt.get(...id);
            if(old){
              if(old.tipo!==r.tipo || old.registro_digest!==digest)conflito();
              repetidos[r.tipo]++;continue;
            }
            iLinha.run(...id,r.tipo,r.aba_nome,...comuns.map(k=>rawJson(r.celulas[k])),
              ...normCampos.map(k=>r.normalizados[k]),JSON.stringify(r.celulas),JSON.stringify(r.escalas),
              JSON.stringify([...r.campos_retidos].sort()),digest);
            iDetalhes[r.tipo].run(...id,r.tipo,...(r.tipo==='agregado'?[r.metrica_agregada]:[]),...valoresMed(r));
            inseridos[r.tipo]++;
          }
          db.exec('COMMIT;');iniciou=false;
          return Object.freeze({estado:'importado_privado',inseridos:Object.freeze(inseridos),
            repetidos:Object.freeze(repetidos),notasReauditadas:0,publicados:0});
        }catch(e){
          if(iniciou)try{db.exec('ROLLBACK;')}catch{}
          if(e instanceof TypeError && e.message==='Conflito de versão ou linha de origem; nenhuma alteração aplicada.')throw e;
          throw new TypeError('Importação privada de notas recusada; verificar arquivo e pacote.');
        }
      },
      resumo(){
        exigir(!fechado);
        return Object.freeze({estado:'banco_privado',fontesVersoes:contaFontes.get().n,fontesDistintas:fontesDistintas.get().n,
          porTipo:Object.freeze(Object.fromEntries(Object.entries(cont).map(([t,c])=>[t,c.get().n]))),
          publicados:0});
      },
      fechar(){if(!fechado){fechado=true;db.close()}}
    });
  }catch{try{db.close()}catch{}throw new TypeError('Arquivo de notas históricas privadas inválido.')}
}
// Não inicializa sozinho nem oferece rota. SQLite efêmero exclusivamente de
// teste; ler/escrever material do titular exige caminho privado escolhido.
export function abrirNotasPrivadasEfemeras(){return abrir(':memory:',true)}
export function abrirNotasPrivadas(caminho){
  try{return abrir(caminho,arquivoPrivado(caminho))}
  catch{throw new TypeError('Arquivo de notas históricas privadas inválido.')}
}
