// Executar somente no servidor, após verificar a titularidade da tentativa persistida.
// Não disponibilizar esta função como endpoint de consulta.
export function avaliar(registro, tentativa) {
  if (!registro.publicado || registro.permissao !== 'metadados' ||
      !['id','versao','ocorrencia'].every(k=>registro[k] === tentativa[k])) {
    throw new TypeError('Ocorrência ou versão incompatível');
  }
  const {correcao,tipo,gabarito,resolucao,solucao,revisor} = registro;
  if (correcao !== 'oficial') return {estado:correcao,acertou:null};
  if (tipo !== 'objetiva') return {estado:'revisão necessária',acertou:null};
  const alternativa = v=>typeof v === 'string' && /^[A-E]$/.test(v);
  if (!alternativa(tentativa.resposta) || !alternativa(gabarito)) throw new TypeError('Alternativa inválida');
  return {estado:correcao,acertou:tentativa.resposta===gabarito,
    explicacao:resolucao === 'revisada' && revisor?.trim() ? solucao : null};
}
