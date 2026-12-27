CREATE TABLE prepara_qa_progresso (
  owner TEXT PRIMARY KEY CHECK(length(owner)=68 AND substr(owner,1,4)='qa1-'),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  draft TEXT NOT NULL CHECK(length(draft)<=1024 AND json_valid(draft))
) STRICT;
