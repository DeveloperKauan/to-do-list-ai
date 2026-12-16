import {constants, openSync, fstatSync, closeSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

// Somente um arquivo local, em diretório privado do processo. Sem replicação.
export function abrirTentativas(caminho) {
  return abrir(caminho,false);
}

// A única fábrica de homologação não escreve no disco.
export function abrirTentativasEfemeras() {
  return abrir(':memory:',true);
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

function abrir(caminho, efemero) {
  if (!efemero) verificarArquivo(caminho);
  const db = new DatabaseSync(caminho);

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
  } catch (e) {
    db.close();
    throw e;
  }
  const pelaOperacao = db.prepare('SELECT * FROM tentativas WHERE dono = ? AND operacao = ?');
  const peloRecibo = db.prepare('SELECT * FROM tentativas WHERE dono = ? AND recibo = ?');
  const contar = db.prepare('SELECT count(*) AS n FROM tentativas WHERE dono = ? AND aberta >= ?');
  const inserir = db.prepare(`
    INSERT INTO tentativas (recibo, dono, operacao, lote, item, versao, ocorrencia, aberta)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const finalizar = db.prepare(`
    UPDATE tentativas SET digest = ?, resultado = ?, evento = ?, respondida = ?
    WHERE dono = ? AND recibo = ? AND digest IS NULL
  `);
  const limpar = db.prepare('DELETE FROM tentativas WHERE aberta < ?');
  function atomico(acao) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = acao();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return {
    emitir(dono, operacao, lote, {id,versao,ocorrencia}, agora) {
      return atomico(() => {
        const anterior = pelaOperacao.get(dono, operacao);
        if (anterior) return anterior;
        if (contar.get(dono, agora - 86400000).n >= 100) return null;
        const recibo = randomUUID();
        inserir.run(recibo, dono, operacao, lote, id, versao, ocorrencia, agora);
        return peloRecibo.get(dono, recibo);
      });
    },
    olhar: (dono, recibo) => peloRecibo.get(dono, recibo),
    responder(dono, recibo, avaliar) {
      return atomico(() => {
        const anterior = peloRecibo.get(dono, recibo);
        // Colaborador síncrono confiável, chamado sob a transação.
        const nova = avaliar(anterior);
        if (nova) {
          const {digest, correcao, evento, agora} = nova;
          const total = finalizar.run(digest, JSON.stringify(correcao), JSON.stringify(evento),
            agora, dono, recibo).changes;
          if (total !== 1) throw new Error('Não foi possível registrar a primeira resposta');
        }
        return peloRecibo.get(dono, recibo);
      });
    },
    // Chamar por operação local autorizada, nunca por rota pública.
    limparAntes: corte => limpar.run(corte).changes,
    fechar: () => db.close()
  };
}
