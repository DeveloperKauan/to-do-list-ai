// Candidato documental isolado; não importado no app. 13 vínculos selecionados
// por auditoria independente, de duas fontes públicas de etiquetas de 2025.
// Não preenche assunto/habilidade no DTO, não altera contagem nem pontuação.
// Os quatro vínculos C351 Q01/Q04/Q07/Q08 ficaram retidos: nunca procurar
// semelhança por assunto, número ou caderno para preencher a lacuna.
const qualidadeEditorial = 'sugerida_com_apoio_IA_sem_validacao_docente';
const estado = 'consulta_documental_sugestao_nao_aplicada';
const fontes = {
  2: {"origemArquivo":"bases/provao-paulista/2025-v1-matematica-serie2-tags-sugeridas.json","origemBlob":"ade9362a33353becdc20c04d50a7386569d341f1","baseConsultaRevisao":"5cf0e83d9e5b4b9ba03ffce65c3238201e8d1037"},
  3: {"origemArquivo":"bases/provao-paulista/2025-v1-matematica-serie3-tags-sugeridas.json","origemBlob":"e485c6b8d2d16c91efdec5c989a49551797a3983","baseConsultaRevisao":"5cf0e83d9e5b4b9ba03ffce65c3238201e8d1037"},
};
const rotulos = {
  "mat.sequencias.pa.somar-termos-finitos.v1": "Somar termos de uma progressão aritmética",
  "mat.razoes.percentuais.partes-aninhadas.v1": "Compor partes percentuais aninhadas",
  "mat.combinatoria.produto-duas-escolhas-independentes.v1": "Contar pares de escolhas independentes",
  "mat.geometria.semelhanca.transferir-razao-lados-paralelos.v1": "Transferir razão de lados entre triângulos semelhantes por paralelas",
  "mat.funcoes.afim.extrapolar-dois-pontos-temporais.v1": "Projetar uma tendência linear usando duas observações",
  "mat.razoes.fator-comparacao.v1": "Comparar duas grandezas pelo fator multiplicativo",
  "mat.funcoes.quadratica.extremo.v1": "Encontrar e interpretar extremo de função quadrática",
  "mat.trigonometria.lei-dos-cossenos.v1": "Relacionar três lados e cosseno de um ângulo",
  "mat.estatistica.graficos.associar-legenda-setores.v1": "Associar categorias aos setores de um gráfico",
  "mat.razoes.percentuais.variacao-relativa.v1": "Calcular uma variação relativa",
};
// [habilidade documental, série, aplicação, código V1, posição].
const porId = new Map([
  ["provao-sp-2025-seed2503-serie2-principal-v1-d2-c251-q02",["mat.sequencias.pa.somar-termos-finitos.v1",2,"principal","251",2]],
  ["provao-sp-2025-seed2503-serie2-principal-v1-d2-c251-q06",["mat.razoes.percentuais.partes-aninhadas.v1",2,"principal","251",6]],
  ["provao-sp-2025-seed2503-serie2-principal-v1-d2-c251-q13",["mat.combinatoria.produto-duas-escolhas-independentes.v1",2,"principal","251",13]],
  ["provao-sp-2025-seed2503-serie2-principal-v1-d2-c251-q17",["mat.geometria.semelhanca.transferir-razao-lados-paralelos.v1",2,"principal","251",17]],
  ["provao-sp-2025-seed2503-serie2-extra-v1-d2-c261-q02",["mat.sequencias.pa.somar-termos-finitos.v1",2,"extra","261",2]],
  ["provao-sp-2025-seed2503-serie2-extra-v1-d2-c261-q07",["mat.funcoes.afim.extrapolar-dois-pontos-temporais.v1",2,"extra","261",7]],
  ["provao-sp-2025-seed2503-serie2-extra-v1-d2-c261-q13",["mat.combinatoria.produto-duas-escolhas-independentes.v1",2,"extra","261",13]],
  ["provao-sp-2025-seed2503-serie2-extra-v1-d2-c261-q17",["mat.geometria.semelhanca.transferir-razao-lados-paralelos.v1",2,"extra","261",17]],
  ["provao-sp-2025-seed2503-serie3-principal-v1-d2-c351-q13",["mat.razoes.fator-comparacao.v1",3,"principal","351",13]],
  ["provao-sp-2025-seed2503-serie3-extra-v1-d2-c361-q02",["mat.funcoes.quadratica.extremo.v1",3,"extra","361",2]],
  ["provao-sp-2025-seed2503-serie3-extra-v1-d2-c361-q04",["mat.trigonometria.lei-dos-cossenos.v1",3,"extra","361",4]],
  ["provao-sp-2025-seed2503-serie3-extra-v1-d2-c361-q07",["mat.estatistica.graficos.associar-legenda-setores.v1",3,"extra","361",7]],
  ["provao-sp-2025-seed2503-serie3-extra-v1-d2-c361-q13",["mat.razoes.percentuais.variacao-relativa.v1",3,"extra","361",13]],
]);

// Lookup textual opcional, para referências documentais reais do parser atual.
// Ausência = null. Não chama API/fetch, não escreve, não guarda histórico,
// não corrige, não promove o vínculo a classificação validada pela banca.
export function sugestaoHabilidadeProvao2025(referencia) {
  if (!referencia || typeof referencia !== 'object' ||
      referencia.prova !== 'Provão Paulista' || referencia.edicao !== 2025 ||
      referencia.dia !== 2 || referencia.versao !== 1 ||
      referencia.disciplina !== 'Matemática' || referencia.estado !== 'consulta_documental' ||
      referencia.classificacao !== 'sugerida' ||
      Object.hasOwn(referencia,'assunto') || Object.hasOwn(referencia,'habilidade')) return null;
  const entrada = porId.get(referencia.id);
  if (!entrada) return null;
  const [habilidadeSugeridaId,serie,aplicacao,codigo,numero] = entrada;
  const cadernoId = referencia.id.slice(0,-4);
  if (referencia.serie !== serie || referencia.aplicacao !== aplicacao ||
      referencia.codigo !== codigo || referencia.numero !== numero ||
      referencia.cadernoId !== cadernoId) return null;
  return Object.freeze({
    referenciaId: referencia.id,
    habilidadeSugeridaId,
    rotulo: rotulos[habilidadeSugeridaId],
    qualidadeEditorial,
    estado,
    ...fontes[serie],
  });
}
