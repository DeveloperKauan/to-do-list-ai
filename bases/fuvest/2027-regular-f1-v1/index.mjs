import manifesto from './manifesto.json' with {type:'json'};
import itens from './itens.json' with {type:'json'};

const campos = 'assunto,disciplina,habilidade,numero';
export function carregarFuvest2027F1V1(dados = itens) {
  const {lote, edicao, anoAplicacao, aplicacao, fase, caderno, origem, prova} = manifesto;
  const esperado = Array.from({length:80},(_,i)=>i+1).filter(n=>n!==23);
  if (!Array.isArray(dados) || dados.length !== esperado.length ||
      esperado.some((n,i) => {
        const t = dados[i];
        return !t || Object.keys(t).sort().join(',') !== campos || t.numero !== n ||
          ![t.disciplina,t.assunto,t.habilidade].every(s=>typeof s === 'string' && s.trim());
      })) throw new TypeError('Cobertura ou formato incompatível com '+lote+'.');
  return dados.map(({numero,disciplina,assunto,habilidade}) => {
    const id = lote+'-q'+numero;
    return {id, ocorrencia:id, versao:'v1', numero:String(numero),
      prova:'Fuvest', tipo:'objetiva', edicao, anoAplicacao, aplicacao, fase, caderno, origem,
      url:prova.url, trilhas:[{disciplina,assunto,habilidade}], classificacao:'sugerida',
      correcao:'pendente', resolucao:'pendente', permissao:'metadados', publicado:false};
  });
}
