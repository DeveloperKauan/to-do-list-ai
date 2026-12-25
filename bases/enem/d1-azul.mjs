const id = ({numero,idioma}) => numero + (idioma ? '-' + idioma : '');
const ids = ['en','es'].flatMap(l => [1,2,3,4,5].map(n => n+'-'+l))
  .concat(Array.from({length:85}, (_,i)=>String(6+i)));
const idiomas = {en:'Inglês', es:'Espanhol'};

export function carregarD1Azul(manifesto, itens) {
  const {edicao,anoAplicacao = edicao} = manifesto;
  if (!Number.isInteger(edicao) || !Number.isInteger(anoAplicacao) ||
      anoAplicacao !== (edicao === 2020 ? 2021 : edicao) ||
      (edicao === 2020 && !Object.hasOwn(manifesto, 'anoAplicacao')) ||
      manifesto.lote !== 'enem-'+edicao+'-regular-d1-c1' ||
      manifesto.dia !== 1 || manifesto.caderno !== '1 Azul' || manifesto.aplicacao !== 'regular' ||
      itens.length !== manifesto.referencias || itens.length !== ids.length ||
      itens.some((r,i)=>ids[i]!==id(r) ||
        (i<10 ? idiomas[r.idioma]!==r.disciplina : !!r.idioma) ||
        !Number.isInteger(r.pagina) || r.pagina<2 || r.pagina>31 ||
        ![r.disciplina,r.assunto,r.habilidade].every(x=>typeof x==='string' && x.trim()) ||
        (r.textoBasePagina!==undefined && (!Number.isInteger(r.textoBasePagina) ||
          r.textoBasePagina<2 || r.textoBasePagina>=r.pagina)))) {
    throw new TypeError('Primeiro dia do Enem: cobertura, idioma ou metadados inválidos.');
  }
  return itens.map(({numero,pagina,disciplina,assunto,habilidade,idioma,textoBasePagina}) => {
    const local = id({numero,idioma});
    return {
      id: manifesto.lote+'-q'+local, ocorrencia: 'enem-'+edicao+'-regular-d1-azul1-'+local,
      versao:'v1', numero:String(numero), prova:'ENEM', tipo:'objetiva',
      edicao, anoAplicacao, aplicacao:'regular', dia:1, caderno:'1 Azul', origem:'INEP',
      url:manifesto.prova.url+'#page='+pagina,
      ...(idioma ? {idioma:idiomas[idioma]} : {}),
      ...(textoBasePagina ? {textoBasePagina} : {}),
      trilhas:[{disciplina,assunto,habilidade}], classificacao:'sugerida',
      correcao:'pendente', resolucao:'pendente', permissao:'metadados', publicado:true,
    };
  });
}
