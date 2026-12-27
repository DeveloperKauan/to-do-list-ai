-- Associações de resposta privadas e segregadas por autoridade.
CREATE TABLE respostas(
 questao_id TEXT NOT NULL REFERENCES questoes(id),
 tipo TEXT NOT NULL CHECK(tipo IN ('GABARITO_PUBLICADO_FINALIDADE_NAO_CONFIRMADA','RESPOSTA_MODELO_AUTORAL_GO')),
 letra TEXT NOT NULL CHECK(letra IN ('A','B','C','D','E')),
 representacao TEXT NOT NULL CHECK(representacao IN ('FATUAL_HOLD','TEXTO_PRIVADO_HOLD_DECLARADO','PEDAGOGIA_HOLD_SEM_ENUNCIADO')),
 fonte_sha256 TEXT NOT NULL CHECK(length(fonte_sha256)=64 AND fonte_sha256 NOT GLOB '*[^0-9a-f]*'),
 opcoes_sha256 TEXT CHECK(opcoes_sha256 IS NULL OR (length(opcoes_sha256)=64 AND opcoes_sha256 NOT GLOB '*[^0-9a-f]*')),
 autoridade_json TEXT NOT NULL,
 publicado INTEGER NOT NULL DEFAULT 0 CHECK(publicado=0),
 treino INTEGER NOT NULL DEFAULT 0 CHECK(treino=0),
 pontuavel INTEGER NOT NULL DEFAULT 0 CHECK(pontuavel=0),
 PRIMARY KEY(questao_id,tipo),
 CHECK((tipo='RESPOSTA_MODELO_AUTORAL_GO' AND representacao='FATUAL_HOLD' AND opcoes_sha256 IS NOT NULL) OR
       (tipo='GABARITO_PUBLICADO_FINALIDADE_NAO_CONFIRMADA' AND representacao IN ('TEXTO_PRIVADO_HOLD_DECLARADO','PEDAGOGIA_HOLD_SEM_ENUNCIADO')))
) STRICT;
-- Laço somente para ingresso. Caso a representação mude posteriormente, a
-- leitura deve exigir igualdade com questoes.tipo_representacao e o digest das
-- alternativas autorais atuais; nunca usar a letra histórica para pontuação.
CREATE TRIGGER respostas_vinculo_insert BEFORE INSERT ON respostas
WHEN NOT EXISTS (SELECT 1 FROM questoes q WHERE q.id=NEW.questao_id AND q.tipo_representacao=NEW.representacao)
  OR (NEW.tipo='RESPOSTA_MODELO_AUTORAL_GO' AND NOT EXISTS (SELECT 1 FROM alternativas a WHERE a.questao_id=NEW.questao_id AND a.rotulo=NEW.letra))
BEGIN SELECT RAISE(ABORT,'representação de resposta incompatível'); END;
CREATE TRIGGER respostas_vinculo_update BEFORE UPDATE ON respostas
WHEN NOT EXISTS (SELECT 1 FROM questoes q WHERE q.id=NEW.questao_id AND q.tipo_representacao=NEW.representacao)
  OR (NEW.tipo='RESPOSTA_MODELO_AUTORAL_GO' AND NOT EXISTS (SELECT 1 FROM alternativas a WHERE a.questao_id=NEW.questao_id AND a.rotulo=NEW.letra))
BEGIN SELECT RAISE(ABORT,'representação de resposta incompatível'); END;
