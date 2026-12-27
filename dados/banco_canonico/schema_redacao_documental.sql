-- Catálogo documental privado de propostas. Não é banco de treino/redação enviada.
CREATE TABLE propostas_redacao (
 id TEXT PRIMARY KEY,
 exame TEXT NOT NULL CHECK(exame IN ('ENEM','FUVEST','UNICAMP','PROVAO_PAULISTA')),
 edicao INTEGER NOT NULL,
 ano_aplicacao INTEGER NOT NULL,
 serie INTEGER,
 fase INTEGER,
 dia INTEGER NOT NULL,
 aplicacao TEXT NOT NULL,
 caderno_id TEXT,
 proposta INTEGER,
 data_aplicacao TEXT,
 data_prevista_no_edital TEXT,
 titulo_exato TEXT,
 tema_resumo TEXT,
 formato TEXT,
 estado TEXT NOT NULL CHECK(estado IN ('REFERENCIA_CADERNO_CUSTODIADA_SEM_TEMA_RECUPERADO','TEMA_OFICIAL_VERIFICADO_SEM_COLETANEA','TEMA_RESUMIDO_FONTE_OFICIAL_SEM_COLETANEA')),
 fonte_json TEXT NOT NULL,
 catalogo_sha256 TEXT NOT NULL CHECK(length(catalogo_sha256)=64),
 correcao_habilitada INTEGER NOT NULL DEFAULT 0 CHECK(correcao_habilitada=0),
 pontuacao_habilitada INTEGER NOT NULL DEFAULT 0 CHECK(pontuacao_habilitada=0),
 treino_habilitado INTEGER NOT NULL DEFAULT 0 CHECK(treino_habilitado=0),
 publicado INTEGER NOT NULL DEFAULT 0 CHECK(publicado=0),
 CHECK((estado='REFERENCIA_CADERNO_CUSTODIADA_SEM_TEMA_RECUPERADO' AND titulo_exato IS NULL AND tema_resumo IS NULL) OR
       (estado='TEMA_OFICIAL_VERIFICADO_SEM_COLETANEA' AND titulo_exato IS NOT NULL AND tema_resumo IS NULL) OR
       (estado='TEMA_RESUMIDO_FONTE_OFICIAL_SEM_COLETANEA' AND titulo_exato IS NULL AND tema_resumo IS NOT NULL))
) STRICT;
CREATE INDEX idx_propostas_redacao_filtro ON propostas_redacao(exame,edicao,estado);
CREATE TABLE criterios_redacao_consulta (
 exame TEXT NOT NULL,
 edicao_referencia INTEGER NOT NULL,
 fonte TEXT NOT NULL,
 formato TEXT NOT NULL,
 dimensoes_resumidas_json TEXT,
 limite TEXT NOT NULL,
 catalogo_sha256 TEXT NOT NULL CHECK(length(catalogo_sha256)=64),
 correcao_habilitada INTEGER NOT NULL DEFAULT 0 CHECK(correcao_habilitada=0),
 pontuacao_habilitada INTEGER NOT NULL DEFAULT 0 CHECK(pontuacao_habilitada=0),
 publicado INTEGER NOT NULL DEFAULT 0 CHECK(publicado=0),
 PRIMARY KEY(exame,edicao_referencia)
) STRICT;
