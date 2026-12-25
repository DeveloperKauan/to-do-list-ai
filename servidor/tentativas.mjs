import {constants, openSync, fstatSync, closeSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {criarOperacoesTentativas} from './tentativas-operacoes.mjs';

const regraMotivoPulo = "CHECK (motivo_pulo IS NULL OR (motivo_pulo = 'nao-estudei-conteudo' AND terminal IS NOT NULL AND terminal = 'pulo' AND terminou IS NOT NULL AND operacao_terminal IS NOT NULL))";
// Uma única DDL canônica, sem aceitar trechos em comentário, string, nome
// de constraint ou outra tabela artesanal. SQLite guarda CREATE TABLE sem
// IF NOT EXISTS e sem ponto e vírgula. Divergência desabilita a capacidade.
const ddlTreinoEtapasComMotivo = `CREATE TABLE treino_etapas (
        treino TEXT NOT NULL, posicao INTEGER NOT NULL, recibo TEXT NOT NULL UNIQUE,
        operacao_abertura TEXT NOT NULL, terminal TEXT, operacao_terminal TEXT,
        terminou INTEGER,
        motivo_pulo TEXT ${regraMotivoPulo},
        PRIMARY KEY (treino, posicao), UNIQUE (treino, operacao_terminal),
        CHECK (posicao >= 0),
        CHECK ((terminal IS NULL AND operacao_terminal IS NULL AND terminou IS NULL)
            OR (terminal IN ('resposta','pulo') AND operacao_terminal IS NOT NULL
                AND terminou IS NOT NULL))
      ) STRICT`;

// Somente um arquivo local, em diretório privado do processo. Sem replicação.
export function abrirTentativas(caminho) {
  return abrir(caminho,false,false);
}

// A fábrica de homologação não escreve no disco.
export function abrirTentativasEfemeras() {
  return abrir(':memory:',true,false);
}

// Opt-in interno; não ligar aos endpoints existentes antes da integração.
export function abrirTentativasComTreino(caminho) {
  return abrir(caminho,false,true);
}
export function abrirTentativasComTreinoEfemeras() {
  return abrir(':memory:',true,true);
}

function verificarArquivo(caminho) {
  if (typeof caminho !== 'string' || !caminho.startsWith('/'))
    throw new TypeError('Use caminho absoluto de armazenamento privado');
  const fd = openSync(caminho, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600);
  try {
    const s = fstatSync(fd);
    if (!s.isFile() || (s.mode & 0o077) !== 0)
      throw new TypeError('Arquivo local precisa ser privado (0600)');
  } finally {
    closeSync(fd);
  }
}

function abrir(caminho, efemero, treino) {
  if (!efemero) verificarArquivo(caminho);
  const db = new DatabaseSync(caminho);
  let motivoPuloDisponivel = false;

  try {
    db.exec(`
      PRAGMA busy_timeout=2000;
      PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS tentativas (
        recibo TEXT PRIMARY KEY, dono TEXT NOT NULL, operacao TEXT NOT NULL,
        lote TEXT NOT NULL, item TEXT NOT NULL, versao TEXT NOT NULL, ocorrencia TEXT NOT NULL,
        aberta INTEGER NOT NULL, digest TEXT, resultado TEXT, evento TEXT, respondida INTEGER,
        UNIQUE (dono, operacao)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS tentativa_por_dono_e_data ON tentativas (dono, aberta);
    `);
    if (!treino && db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name IN ('treino_sessoes','treino_etapas') LIMIT 1").get())
      throw new TypeError('Arquivo com sessão de treino exige a fábrica opt-in');
    if (treino) db.exec(`
      BEGIN IMMEDIATE;
      -- Sessão de treino opt-in, na mesma autoridade das tentativas.
      CREATE TABLE IF NOT EXISTS treino_sessoes (
        treino TEXT PRIMARY KEY, dono TEXT NOT NULL, operacao TEXT NOT NULL,
        lote TEXT NOT NULL, plano TEXT NOT NULL, ordem TEXT NOT NULL,
        cursor INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL,
        estado TEXT NOT NULL DEFAULT 'ativo', criada INTEGER NOT NULL,
        UNIQUE (dono, operacao),
        CHECK (total > 0 AND cursor >= 0 AND cursor <= total),
        CHECK ((estado = 'ativo' AND cursor < total) OR
               (estado = 'concluido' AND cursor = total))
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS treino_ativo_por_dono
        ON treino_sessoes (dono) WHERE estado = 'ativo';
      ${ddlTreinoEtapasComMotivo.replace('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS ')};
      COMMIT;
    `);
    // Não migrar automaticamente arquivos de treino preexistentes. A coluna
    // só nasce na criação da tabela; sem o formato esperado, os métodos de
    // motivo ficam ausentes e todos os leitores/transições anteriores seguem.
    if (treino) {
      const col=db.prepare("PRAGMA table_info('treino_etapas')").all().find(c=>c.name==='motivo_pulo');
      const ddl=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='treino_etapas'").get()?.sql;
      motivoPuloDisponivel=!!(col && col.type==='TEXT' && col.notnull===0 &&
        col.dflt_value===null && col.pk===0 && typeof ddl==='string' &&
        ddl===ddlTreinoEtapasComMotivo);
    }
  } catch (e) {
    db.close();
    throw e;
  }
  function transacao(inicio,acao) {
    db.exec(inicio);
    try {
      const r = acao();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  const atomico=acao=>transacao('BEGIN IMMEDIATE',acao);
  const leitura=acao=>transacao('BEGIN',acao);
  return criarOperacoesTentativas({
    preparar: sql => db.prepare(sql), atomico, leitura, novoId: randomUUID,
    treino, motivoPuloDisponivel, fechar: () => db.close()
  });
}
