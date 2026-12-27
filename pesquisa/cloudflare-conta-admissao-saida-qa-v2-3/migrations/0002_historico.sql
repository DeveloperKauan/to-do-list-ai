-- Existing drafts predate origin tracking. Never assign them to the resuming device.
ALTER TABLE prepara_qa_progresso ADD COLUMN origin TEXT NOT NULL DEFAULT 'legacy'
  CHECK(origin='legacy' OR length(origin)=64);

CREATE TABLE prepara_qa_historico (
  owner TEXT NOT NULL,
  origin TEXT NOT NULL CHECK(origin='legacy' OR length(origin)=64),
  attempt INTEGER NOT NULL CHECK(attempt BETWEEN 1 AND 9007199254740991),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 2 AND 9007199254740991),
  draft TEXT NOT NULL CHECK(length(draft)<=1024 AND json_valid(draft)
    AND json_extract(draft,'$.tentativa') IS attempt AND json_extract(draft,'$.escolha') IS NOT NULL),
  PRIMARY KEY(owner,origin,attempt),
  UNIQUE(owner,revision)
) STRICT;
