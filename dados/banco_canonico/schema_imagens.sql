-- Mídia privada opcional do banco canônico. Não ativa treino, publicação nem score.
CREATE TABLE imagens(
 id TEXT PRIMARY KEY,
 questao_id TEXT NOT NULL REFERENCES questoes(id),
 alinea_id TEXT REFERENCES alineas(id),
 tipo TEXT NOT NULL CHECK(tipo IN ('ENUNCIADO_RASTER_PRIVADO','FIGURA_PARCIAL_PRIVADA','SVG_AUTORAL_RESOLUCAO')),
 mime TEXT NOT NULL CHECK(mime IN ('image/png','image/svg+xml')),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
 tamanho_bytes INTEGER NOT NULL CHECK(tamanho_bytes>0),
 dados BLOB NOT NULL CHECK(length(dados)=tamanho_bytes),
 alt TEXT,
 origem_json TEXT NOT NULL,
 publicado INTEGER NOT NULL DEFAULT 0 CHECK(publicado=0),
 treino INTEGER NOT NULL DEFAULT 0 CHECK(treino=0),
 pontuavel INTEGER NOT NULL DEFAULT 0 CHECK(pontuavel=0),
 CHECK((tipo='SVG_AUTORAL_RESOLUCAO' AND mime='image/svg+xml' AND alinea_id IS NOT NULL) OR
       (tipo IN ('ENUNCIADO_RASTER_PRIVADO','FIGURA_PARCIAL_PRIVADA') AND mime='image/png' AND alinea_id IS NULL)),
 UNIQUE(questao_id,sha256)
) STRICT;
CREATE INDEX idx_imagens_questao ON imagens(questao_id,tipo,alinea_id);
CREATE TRIGGER imagens_vinculo_insert BEFORE INSERT ON imagens
WHEN NEW.alinea_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM alineas a WHERE a.id=NEW.alinea_id AND a.questao_id=NEW.questao_id)
BEGIN SELECT RAISE(ABORT,'alínea de outra questão'); END;
CREATE TRIGGER imagens_vinculo_update BEFORE UPDATE OF questao_id,alinea_id ON imagens
WHEN NEW.alinea_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM alineas a WHERE a.id=NEW.alinea_id AND a.questao_id=NEW.questao_id)
BEGIN SELECT RAISE(ABORT,'alínea de outra questão'); END;
