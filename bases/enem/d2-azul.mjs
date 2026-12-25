// Servidor. Recebe a chave em memória; nunca envie ocorrências privadas ao cliente.
import {createHash} from 'node:crypto';

function validarChave(chave, lote, excluidas) {
  if (!Array.isArray(chave) || chave.length !== 90 ||
      Array.from(chave).some((x,i) => typeof x !== 'string' ||
        !(excluidas.has(i + 91) ? x === 'Anulado' : /^[A-E]$/.test(x))) ||
      createHash('sha256').update(chave.join('')).digest('hex') !== lote.sha256Sequencia) {
    throw new TypeError('Chave incompatível com '+lote.lote+'.');
  }
}

export function carregarD2Azul(lote, itens, anuladas, chave) {
  const excluidas = new Set(anuladas);
  const esperado = Array.from({length:90}, (_,i)=>91+i).filter(n=>!excluidas.has(n));
  if (!Number.isInteger(lote.edicao) || !Number.isInteger(lote.anoAplicacao) ||
      !Object.hasOwn(lote, 'anoAplicacao') ||
      lote.anoAplicacao !== (lote.edicao === 2020 ? 2021 : lote.edicao) ||
      lote.dia !== 2 || lote.caderno !== '7 Azul' || lote.aplicacao !== 'regular' ||
      lote.lote !== 'enem-'+lote.edicao+'-regular-d2-c7' ||
      lote.posicoes !== 90 || lote.excluidas !== excluidas.size || lote.validas !== esperado.length ||
      itens.length !== esperado.length || itens.some((t,i) =>
        t.numero !== esperado[i] || !Number.isInteger(t.pagina) || t.pagina < 2 || t.pagina > 31 ||
        ![t.disciplina,t.assunto,t.habilidade].every(v=>typeof v==='string' && v.trim()) ||
        (t.numero >= 136) !== (t.disciplina === 'Matemática'))) {
    throw new TypeError('Cobertura ou classificação incompatível com '+lote.lote+'.');
  }
  if (chave !== undefined) validarChave(chave, lote, excluidas);
  return itens.map(({numero,pagina,disciplina,assunto,habilidade}) => ({
    id: lote.lote+'-q'+numero,
    ocorrencia: 'enem-'+lote.edicao+'-regular-d2-azul7-'+numero,
    versao: 'v1', numero: String(numero), prova: 'ENEM', tipo: 'objetiva',
    edicao: lote.edicao, anoAplicacao: lote.anoAplicacao, aplicacao: lote.aplicacao,
    dia: lote.dia, caderno: lote.caderno, origem: 'INEP',
    url: lote.prova.url+'#page='+pagina,
    trilhas: [{disciplina,assunto,habilidade}],
    classificacao: 'sugerida',
    correcao: chave ? 'oficial' : 'pendente',
    ...(chave ? {gabarito: chave[numero-91], fonteCorrecao: lote.gabarito.url+'#page=1'} : {}),
    resolucao: 'pendente', permissao: 'metadados', publicado: true
  }));
}
