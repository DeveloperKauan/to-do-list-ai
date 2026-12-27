# Proposta de início de treino — bloco fixo

`motor/plano-inicio-treino.mjs` é uma costura pura/offline do servidor.
Não está importada por UI, API, catálogo público ou fixture green atual.
Não substitui a política de conteúdo, o writer SQLite ou o motor adaptativo.

## O que entra

- Preferência semanal canônica de `validarPlanoSemanal`, não rascunho nem
  leitura inconclusiva. Dia explicitamente escolhido, duração inteira de
  1 a 60 minutos, prova/edição e trilha exatas. O objetivo específico deve
  coincidir com a prova; “Vestibulares” exige selecionar uma prova do enum
  atual. Não inferir ano/edital, idioma, aplicação ou modalidade.
- Lote estável do servidor, `itensDaSessao()` do catálogo liberado inteiro,
  incluindo grupos/variantes antes de filtros; IDs canônicos vistos segundo
  a autoridade. O custo estimado positivo do grupo é o já calculado pelo
  integrador. O índice documental, rascunhos e conteúdo bruto não são entrada.
- `autorizarUso` síncrona e confiável por
  `{lote,id,versao,ocorrencia,uso:'treino'|'resultado'}`. Deve conferir a
  decisão corrente de autoridade, direitos, veredito humano, folha, variante,
  idioma escolhido quando aplicável, público e classificação. O código não
  presume nenhuma autorização real por flag do catálogo. Se o contexto
  específico (inclusive idioma/aplicação) não puder ser comprovado, negar.
  Não aceitar preferências ou decisão de uso como afirmação do cliente.

`proporBlocoTreino({preferencia,escolha,lote,itens,vistosAntes,autorizarUso})`
devolve uma proposta privada ou abstenção tipada. Zero planejado, ausência,
preferência inválida/insuficiente, edição/trilha sem questão liberada, custo
que não cabe, recorte malformado ou decisão inconclusiva não iniciam sessão.
Não reduzir duração sem escolha, impor estudo, substituir exame ou repetir
um ID visto. O aluno pode editar a preferência ou pedir outra atividade
voluntariamente; este contrato não é uma restrição ao visitante.

Seleciona objetivas oficiais com classificação/resolução revisadas e uma
única trilha exatamente escolhida; veta ID se houver anulação no grupo,
deduplica ID canônico, escolhe ocorrência positiva de maneira determinística
pela ordem do catálogo e limita bloco a vinte itens / orçamento de 3.600
segundos do writer. Pode ser menor que vinte; não prometer quantidade
nem gastar/pontuar na proposta. A saída contém somente plano e referências
privadas writer-compatíveis, selo da preferência e estimativa; não expor
correção, chave, corpo, nota, imagem, dado individual ou selo em URL pública.

## Commit e continuidade

1. O usuário confirma explicitamente um bloco mostrado em estado válido.
   O servidor mantém a proposta privada, não usa o objeto do navegador
   como grant. `revalidarPropostaTreino({proposta,preferencia,lote,itens,
   vistosAntes,autorizarUso})` recalcula e compara a fotografia completa.
   Divergência de preferência/lote/ordem/decisão devolve `reconfirmar`,
   nunca uma proposta substituta. `compativel_para_commit` é só a
   compatibilidade, não commit ou autorização final.
2. No servidor, a autoridade revalida o lote/decisões vigentes no mesmo
   contexto de operação e chama o writer canônico com dono autorizado,
   operação explícita/idempotente, lote, plano e ordem. Respeitar
   `treino_existente` e retomar a sessão real, sem criar outra. Esta função
   não conecta o writer nem promete atomicidade entre serviços/armazenamentos.
3. Antes de abrir cada posição e de disponibilizar conteúdo/resultado,
   `verificarAberturaBloco({loteCongelado,loteAtual,plano,referencia,itens,
   autorizarUso})` exige a referência exata, plano e lote congelados do
   writer, sem recibo bruto e sem reler a preferência. Revalida grupo/custo/
   edição/trilha/decisão vigente. Incompatível ou revogada: indisponível,
   sem nova posição, fallback ou nota. O chamador deve validar também
   recibo, identidade, posição e política no instante de exposição, sem
   prometer atomicidade por esta checagem pura.
4. Alterar o Planner durante A não troca A. Depois de concluir, uma nova
   escolha pode propor B. O motor `proximoPasso` tem outra finalidade:
   decide próximo passo adaptativo com histórico íntegro. Não reordenar
   bloco congelado ou reiniciar orçamento a cada pergunta. A adaptação
   de bloco seguinte e orçamento remanescente exige contrato explícito
   do servidor; não chamar esta proposta de personalização adaptativa.

## Teste e limites

`node --test tests/plano-inicio-treino.test.mjs` usa o integrador real
com fonte exclusivamente fictícia, vários vestibulares/edições, veto,
custo, história, revogação/reconfirmação e o writer SQLite efêmero real
com sessão A congelada enquanto a preferência Y muda; pulo sem erro,
B apenas após A concluída. Não abre conta, endpoint, dados reais, banco
bruto, prova oficial ou pontuação.
