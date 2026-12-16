// Somente servidor. Não enviar a sequência de respostas nem as ocorrências ao cliente.
import {createHash} from 'node:crypto';
import lote from './manifesto.json' with {type:'json'};
import itens from './itens.json' with {type:'json'};

function validaChave(chave) {
  if (!Array.isArray(chave) || chave.length !== 90 ||
      Array.from(chave).some((x,i) => typeof x !== 'string' ||
        !(i + 91 === 164 ? x === 'Anulado' : /^[A-E]$/.test(x))) ||
      createHash('sha256').update(chave.join('')).digest('hex') !== lote.sha256Sequencia) {
    throw new TypeError('A chave não confere com o caderno azul 7 do segundo dia do Enem 2023.');
  }
}

// Ausência da chave privada permite consulta sem correção. Chave divergente invalida o lote.
export function carregarEnem2023D2Azul(chave) {
  if (chave !== undefined) validaChave(chave);
  const numeros = new Set(itens.map(t => t.numero));
  if (numeros.size !== 89 || itens.length !== 89 || itens.some(t =>
    !Number.isInteger(t.numero) || t.numero < 91 || t.numero > 180 || t.numero === 164 ||
    !Number.isInteger(t.pagina) || t.pagina < 2 || t.pagina > 31)) {
    throw new TypeError('Cobertura incompatível com o caderno azul 7 do Enem 2023.');
  }
  return itens.map(({numero,pagina,disciplina,assunto,habilidade}) => ({
    id: lote.lote+'-q'+numero,
    ocorrencia: 'enem-2023-regular-d2-azul7-'+numero,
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
