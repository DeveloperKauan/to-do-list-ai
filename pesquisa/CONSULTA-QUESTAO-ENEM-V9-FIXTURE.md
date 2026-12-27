# Contrato de consulta de questão ENEM v9 — somente fixture

O banco privado ENEM v9 foi auditado somente por schema e agregações,
sem abrir enunciados, alternativas, chaves ou blobs. Neste recorte:
1.850 posições nominais (1.839 consultáveis e 11 excluídas), 253
montagens privadas, 243 com QA independente, 69 reservas sem
sobreposição à tabela de montagem. Entre as 253, **242 são recortes
integrais** com enunciado e alternativas estruturadas nulos; cinco são
texto completo e seis texto + figura. Somente estas 11 têm cinco
alternativas estruturadas no JSON. Há 283 ativos de imagem, dois
contextos e seis vínculos, sem divergência de caderno/papel nos joins
verificados. 50 pares nominais EN/ES são variantes, não alias. Todos os
gates de QA humana, folha definitiva, treino, pontuação e publicação
continuam zerados. A contagem de montagens não é contagem de questões
liberadas, acessíveis ou corrigíveis.

`motor/enem-consulta-questao-fixture.mjs` é uma bancada Node somente
leitura, **não** um adaptador de publicação do banco real. A fábrica
`criarConsultaEnemV9Fixture({modo:'somente-fixture-consulta-enem-v9',
preparar, autorizacaoAtual, ativos})` recebe um executor SELECT de
SQLite sintético em memória, sem caminho, credencial, URL ou SQL do
usuário. Exige marcador exclusivo de fixture na tabela metadado e
checagem agregada de IDs dos registros sintéticos. O banco real não
deve ser passado, mesmo como read-only. Nenhum import da UI, rota,
servidor, deploy ou conexão com fonte real.

## Projeção e escopos

- `buscar({filtros,cursor,limite})`: metadados nominais, estados
  distintos (referência, reserva, exclusão, montagem visual ou
  estrutura privada). Filtros exatos por edição/dia/caderno/idioma,
  disciplina, assunto/habilidade catalogados, assunto sugerido e estado.
  OR na mesma faceta, AND entre facetas, sem duplicar ID. Idioma ausente
  não escolhe EN ou ES: mostra ambos como ocorrências distintas. O recorte v9 é regular Azul,
  C1/D1 (Q1–90, EN/ES somente Q1–5 e comum Q6–90) e C7/D2
  (Q91–180, comum), edições 2017–26, com a edição 2020 aplicada
  em 2021. Não inferir equivalência fora dessas identidades. Nenhum
  filtro por questão, resposta, texto privado, gabarito ou mídia.
  A classificação é sugerida, os gates reais permanecem falsos.
- A autorização sintética é fornecida por callback **privado**, nunca
  pelo objeto de consulta do usuário. Exige nominal exato, direitos,
  revisão, acessibilidade no modo estruturado (ou permissão visual
  específica no modo recorte) e QA independente. Contextos e mídias
  exigem a lista **exata** dos componentes necessários naquele nominal;
  uma autorização de outro membro do contexto compartilhado, outro
  caderno, outro idioma ou outro ID de ativo repetido não se transfere.
  A autoridade sintética é consultada a cada leitura explícita e
  o join/gate da mesma identidade é novamente conferido antes do corpo.
  Um recorte/exclusão/QA pendente não vence os critérios por mera
  existência de arquivo. Permissão da fixture não demonstra direito
  real, autorização de titular, folha definitiva ou QA humana.
- `lerQuestao(nominalId)`: no modo estruturado, enunciado e cinco
  opções A–E distintas/ordenadas, texto opaco para apresentação,
  identificadores de contexto e descritores de figura. Se qualquer
  estrutura necessária estiver inválida (inclusive alternativas),
  nega corpo e apoio. Não retorna chave, resposta, justificativa,
  dica, correção nem arquivo. No modo **recorte visual**, autorizado
  separadamente, retorna apenas os descritores de recortes e contexto:
  enunciado e alternativas nulos, alternativas estruturadas falsas,
  sem OCR, opção assumida, seleção ou afirmação de acessibilidade
  integral. O recorte não se converte em estrutura.
- `lerContexto(nominalId,contextoId)`: pede vínculo daquela ocorrência
  e autorização de seus componentes, confere fonte da prova do caderno
  próprio. Retorna apenas texto/credito **inventados para fixture**.
  Não duplica ou lista vínculos de outros itens. A tabela real de
  contexto possui BLOB: não se presume texto acessível nele.
- `lerImagem(nominalId,assetId)`: verifica o vínculo composto e a
  autorização; devolve alt quando documentado na fixture e representação
  gráfica sintética separada (barras ou placa de recorte). Não retorna
  bytes originais, crops reais, SHA, bbox, path, URI, base64 ou fonte
  privada. A representação de recorte é inventada, não OCR. Um futuro
  renderer privado autorizado terá de servir derivado de mídia
  verificado, não o BLOB do SQLite.
- `lerApoio(nominalId,etapa)`: comando explícito para
  `como_comecar`, `dica_1`, `dica_2` ou `resolucao`, com grant
  próprio de apoio e estrutura/visual autorizada. Só lê/projeta a
  etapa pedida; a resolução inclui erro comum, sem consulta à chave.
  A semântica pedagógica continua sujeita à revisão humana. Nenhuma
  resposta do aluno, tentativa, TRI, nota ou acumulação de progresso
  é feita nesta bancada.

Uma leitura indisponível retorna o mesmo envelope sem dados, tanto
para ID ausente como para gate bloqueado. As saídas positivas continuam
explicitamente `situacao:'fixture'`/escopo sintético, e com todos os
gates reais falsos. Nunca interpretar essa projeção como liberação,
consumo, prova de acessibilidade, direito ou validação de edição.

A montagem de teste usa SQLite em memória bloqueado para escrita depois
da criação e SQL com lista fechada de colunas; o executor é confiável.
Uma eventual API real precisa conceder autorização revogável ao escopo
de cada ocorrência/componente, verificar licença e qualidade, manter
snapshot transacional, tratar variantes/recursos, oferecer derivado
autorizado e acessível, revalidar antes de servir e manter toda chave
na autoridade de correção separada. Não enviar banco bruto à web.

## Evidência executável

`node --test tests/enem-consulta-questao-fixture.test.mjs`

Onze testes com DDL compatível do recorte v9 e dados totalmente inventados:
filtros/idiomas, estrutura completa, autorização/vínculo de contexto
compartilhado e fonte divergente, figura com ID repetido entre nominais,
modo recorte visual sem alternativas, etapas do apoio, recusas de
reserva/exclusão/QA/fonte/alternativas incompletas, marca e IDs da
fixture, alterações de autorização e Proxy, incluindo códigos/dias/idiomas/ano
incoerentes admitidos pelo schema SQL mas recusados no contrato. O executor de teste
monitora cada SQL e recusa qualquer referência a BLOB, gabarito,
hash, caminho, URL ou coordenadas privadas. Não usou o banco real
como input de teste ou leitura de conteúdo.
