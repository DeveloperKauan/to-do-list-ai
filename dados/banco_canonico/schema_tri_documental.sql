
CREATE TABLE tri_item_parametro_documental(
 questao_id TEXT PRIMARY KEY REFERENCES questoes(id),
 co_item INTEGER NOT NULL UNIQUE, co_prova INTEGER NOT NULL, co_posicao_inep INTEGER NOT NULL,
 tp_lingua_inep INTEGER CHECK(tp_lingua_inep IN(0,1) OR tp_lingua_inep IS NULL),
 codigo_habilidade TEXT NOT NULL,
 nu_param_a_original TEXT NOT NULL, nu_param_b_original TEXT NOT NULL, nu_param_c_original TEXT NOT NULL,
 fonte_item_sha256 TEXT NOT NULL, fonte_dic_sha256 TEXT NOT NULL, fonte_commit TEXT NOT NULL
) STRICT;
CREATE TABLE tri_item_exclusao_documental(
 questao_id TEXT PRIMARY KEY REFERENCES questoes(id),
 co_item INTEGER NOT NULL UNIQUE, co_prova INTEGER NOT NULL, co_posicao_inep INTEGER NOT NULL,
 tp_lingua_inep INTEGER CHECK(tp_lingua_inep IN(0,1) OR tp_lingua_inep IS NULL),
 in_item_aban INTEGER NOT NULL CHECK(in_item_aban=1),
 anulada_publica_catalogo_na_observacao INTEGER NOT NULL CHECK(anulada_publica_catalogo_na_observacao IN(0,1)),
 fonte_item_sha256 TEXT NOT NULL, fonte_dic_sha256 TEXT NOT NULL, fonte_commit TEXT NOT NULL
) STRICT;
