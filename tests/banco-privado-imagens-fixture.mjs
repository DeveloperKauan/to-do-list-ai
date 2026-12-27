import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
// Apenas um pixel sintético e um SVG geométrico próprio, nenhum recorte real.
export const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
export const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>Diagrama inventado</title><rect x="1" y="1" width="8" height="8" fill="none" stroke="black"/></svg>');
const sha=b=>createHash('sha256').update(b).digest('hex');
export const R='ENUNCIADO_RASTER_PRIVADO', F='FIGURA_PARCIAL_PRIVADA', S='SVG_AUTORAL_RESOLUCAO';
export function fixture({comImagens=true,caminho=':memory:'}={}){
 const d=new DatabaseSync(caminho);
 d.exec("CREATE TABLE provas(id TEXT PRIMARY KEY,exame TEXT,edicao INTEGER,ano_aplicacao INTEGER,data_aplicacao TEXT,fase INTEGER,dia INTEGER,variante TEXT,area TEXT,grupo TEXT,nominal_caderno INTEGER);"+
  "CREATE TABLE questoes(id TEXT PRIMARY KEY,prova_id TEXT,posicao INTEGER,idioma TEXT,disciplina TEXT,tema TEXT,habilidade TEXT,estado_origem TEXT,tipo_representacao TEXT,prompt TEXT,como_comecar TEXT,dica1 TEXT,dica2 TEXT,solucao TEXT,erro_comum TEXT,publicado INTEGER,treino INTEGER,pontuavel INTEGER,qa_liberacao INTEGER);"+
  "CREATE TABLE alternativas(questao_id TEXT,rotulo TEXT,texto TEXT); CREATE TABLE alineas(id TEXT PRIMARY KEY,questao_id TEXT,rotulo TEXT,prompt TEXT,como_comecar TEXT,dica1 TEXT,dica2 TEXT,solucao TEXT,erro_comum TEXT);"+
  "CREATE VIEW v_questoes AS SELECT q.*,p.exame,p.edicao,p.ano_aplicacao,p.data_aplicacao,p.fase,p.dia,p.variante,p.area,p.grupo,p.nominal_caderno FROM questoes q JOIN provas p ON p.id=q.prova_id;"+
  "INSERT INTO provas VALUES('p','AUTORAL',2026,NULL,NULL,NULL,NULL,NULL,NULL,NULL,4);");
 const put=d.prepare("INSERT INTO questoes VALUES(?,'p',?,NULL,'Matemática','Teste',NULL,'HOLD',?,'PROMPT SINTÉTICO',NULL,NULL,NULL,?,NULL,0,0,0,0)");
 put.run('q1',1,'FATUAL_HOLD','Solução fictícia');put.run('q2',2,'PEDAGOGIA_HOLD_SEM_ENUNCIADO',null);
 put.run('q3',3,'META_HOLD',null);put.run('q4',4,'VISUAL_HOLD',null);
 d.exec("INSERT INTO alineas VALUES('q1-a','q1','a','Subitem sintético',NULL,NULL,NULL,NULL,NULL),('q1-b','q1','b','Subitem b',NULL,NULL,NULL,'Solução b',NULL),('q2-a','q2','a','Outro pai',NULL,NULL,NULL,NULL,NULL);");
 if(comImagens){
  d.exec("CREATE TABLE imagens(id TEXT PRIMARY KEY,questao_id TEXT NOT NULL REFERENCES questoes(id),alinea_id TEXT REFERENCES alineas(id),tipo TEXT,mime TEXT,sha256 TEXT,tamanho_bytes INTEGER,dados BLOB,alt TEXT,origem_json TEXT,publicado INTEGER,treino INTEGER,pontuavel INTEGER) STRICT;");
  function add(id,pai,alinea,tipo,dados,{mime=tipo===S?'image/svg+xml':'image/png',digest=sha(dados),tamanho=dados.length,alt=null,pub=0,treino=0,ponto=0}={}){
   d.prepare("INSERT INTO imagens VALUES(?,?,?,?,?,?,?,?,?,'SENTINELA_ORIGEM_PRIVADA',?,?,?)").run(id,pai,alinea,tipo,mime,digest,tamanho,dados,alt,pub,treino,ponto);
  }
  add('i-enun','q1',null,R,png,{alt:'Figura sintética de teste'});
  add('i-fig-a','q1','q1-a',F,png,{alt:'https://fonte.invalid/x'});
  add('i-sol-pai','q1',null,S,svg);
  add('i-sol-a','q1','q1-a',S,svg);
  add('i-sol-outro','q2',null,S,svg);
  add('i-reserva','q3',null,R,png);
  add('i-visual-hold','q4',null,F,png);
  add('i-alinea-fora','q1','q2-a',R,png);
  add('i-pub','q1',null,R,png,{pub:1});
  add('/workspace/segredo.png','q1',null,R,png);
  add('i-tr','q1',null,R,png,{treino:1});
  add('i-pto','q1',null,R,png,{ponto:1});
  add('i-html','q1',null,R,Buffer.from('<html>inseguro</html>'),{mime:'text/html'});
  add('i-jpeg','q1',null,R,png,{mime:'image/jpeg'});
  add('i-bad-hash','q2',null,R,png,{digest:'0'.repeat(64)});
  add('i-bad-length','q2',null,R,png,{tamanho:png.length+1});
  add('i-too-big','q2',null,R,png,{tamanho:8388609});
  add('i-bad-png','q2',null,R,Buffer.from('não é PNG'));
  add('i-script','q2',null,S,Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'));
  add('i-href','q2',null,S,Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><g href="https://example.invalid/x"/></svg>'));
  add('i-doctype','q2',null,S,Buffer.from('<!DOCTYPE svg [<!ENTITY e SYSTEM "file:///tmp/secret">]><svg xmlns="http://www.w3.org/2000/svg"><text>&e;</text></svg>'));
 }
 return d;
}
