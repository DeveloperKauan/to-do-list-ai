// Dados inventados para a bancada local. Nenhum recurso, banco ou serviço externo.
const lote = 'fixture-jornada-1';
const registros = [
  {ref:{id:'fixture-mudas',versao:'v1',ocorrencia:'azul-1'},titulo:'Horta · divisão em grupos',
    estado:'aprovada_fixture',perfilAlternativas:'A-E',
    enunciado:'Uma equipe distribuiu 45 mudas igualmente em 5 canteiros. Quantas mudas recebeu cada canteiro?',
    opcoes:['4','5','6','8','9'], dica_1:'Procure o número que, multiplicado por 5, dá 45.',
    resolucao:'Como 5 grupos de 9 formam 45, cada canteiro recebeu 9 mudas.'},
  {ref:{id:'fixture-fitas',versao:'v1',ocorrencia:'azul-1'},titulo:'Oficina · comprimentos',
    estado:'aprovada_fixture',perfilAlternativas:'A-D',
    enunciado:'Uma fita de 12 cm foi unida a outra de 7 cm, sem sobreposição. Qual é o comprimento total?',
    opcoes:['5 cm','12 cm','17 cm','19 cm'], dica_1:'Junte os dois comprimentos.',
    resolucao:'A soma de 12 cm e 7 cm resulta em 19 cm.'},
  {ref:{id:'fixture-mudas',versao:'v1',ocorrencia:'rosa-1'},titulo:'Horta · referência documental',
    estado:'HOLD'}
];
function localizar(ref) {
  return registros.find(r => ['id','versao','ocorrencia'].every(k=>r.ref[k] === ref[k]));
}
function aprovado(ref,versaoLote) {
  const r = localizar(ref);
  return r?.estado === 'aprovada_fixture' && versaoLote === lote ? r : null;
}

export const bancoConvidadoFixture = Object.freeze({
  modo:'somente-fixture-jornada-convidado',
  listar:()=>registros.map(({ref,titulo,estado})=>({ref:{...ref},titulo,estado})),
  autorizar(ref) {
    const r = aprovado(ref,lote);
    return r && {...r.ref,prova:'FIXTURE',versaoLote:lote,perfilAlternativas:r.perfilAlternativas,
      autorizada:true,completa:true,revisada:true};
  },
  lerQuestao(ref,versaoLote) {
    const r = aprovado(ref,versaoLote);
    return r && {ref:{...r.ref},versaoLote,tipo:'texto',enunciado:r.enunciado,
      opcoes:r.opcoes.map((texto,i)=>({id:'ABCDE'[i],texto}))};
  },
  lerApoio(ref,versaoLote,etapa) {
    const r = aprovado(ref,versaoLote);
    return r && ['dica_1','resolucao'].includes(etapa)
      ? {ref:{...r.ref},versaoLote,etapa,texto:r[etapa]} : null;
  }
});
