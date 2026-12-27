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
