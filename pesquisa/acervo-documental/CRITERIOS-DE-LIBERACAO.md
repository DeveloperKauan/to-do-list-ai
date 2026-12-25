# Prepara — matriz de completude, direitos e liberação (issue #2)
25/12/2026 · Controle documental · Não é autorização de publicação de exercícios.

## Inventários distintos: não somar

| Entrega | Evidência atual | O que não significa |
|---|---|---|
| Acervo de consulta anterior | 1.839 referências Enem; 2.107 referências Provão Paulista (índice da issue #2). | Provas ou questões integrais, licenças ou questões prontas. |
| Inventário documental V6 | 2.195 posições nominais em 24 recortes Enem/Fuvest: 1.701 apoios, 482 reservas e 12 anulações; 1.391 apoios com observação raster histórica, 309 textuais e 1 indeterminado. | Trabalho histórico novo, custódia atual de mídia, enunciado completo ou direito de reutilizar. Zero ativo/pontuável. |
| Pacotes privados de soluções autorais | 100 IDs distintos, 200 dicas, 100 primeiros passos e resoluções; 84 com campos originais exatos, 16 com supressão literal de referência à alternativa/folha. 81 candidatos retidos fora do pacote. | Banco de questões ou questões próprias independentes: são apoios didáticos a itens referenciados, sem seus enunciados, opções, figuras ou chave oficial. Não somar ao V6. |
| Fichas autorais próprias de bancada | 15 fichas privadas, 15 localizadores e hashes de leitura distintos, 2 figuras SVG declaradas próprias; 10 QA iniciais e 5 posteriores reportadas pela coordenação. | 15 exercícios já selados/liberados no produto. O manifesto inicial foi conferido apenas como metadado; hash de leitura não é selo do exercício, nem autorização ou QA humana. |
| Banco oficial operacional | **Zero questões oficiais aptas, ativas ou pontuáveis** nos recortes acima. | Catálogo, rascunho, prova disponível em site oficial ou teste local não bastam para operar em produção. |

A sobreposição dos 44 registros históricos Enem 2017 D2, 736 históricos anteriores e outros acervos não está demonstrada. Não fazer soma ou inferência de ineditismo; delta histórico confirmado zero. Idiomas alternativos do Enem são identidades distintas no inventário, não 95 questões por aluno.

## Critérios de aceite por ocorrência oficial

| Camada | Evidência objetiva necessária antes da liberação |
|---|---|
| 1. Identidade e fonte | Exame, edição, ano de aplicação, fase/dia, caderno, variante/cor, idioma, posição e versão exatas; página e origem oficiais rastreáveis, com correspondência e hash dos bytes efetivamente custodiados. Versões e reaplicações não intercambiáveis. |
| 2. Direitos | Instrumento ou base de reutilização demonstrável para texto e cada ativo externo, com titular, modalidade de reprodução, distribuição em plataforma paga, adaptação/transcrição/acessibilidade, atribuição e condições aplicáveis. A declaração de autorização recebida é relevante, mas não substitui comprovação da abrangência por ativo. |
| 3. Completude e mídia | Enunciado e alternativas completos, ordem/idioma corretos e todas as figuras/tabelas necessárias recuperadas. Comparação com a fonte própria; sem reconstruir material ausente, sem OCR não conferido. Figura só quando a custódia, direitos, crédito e descrição acessível forem comprovados. |
| 4. Correção | Folha própria e versão definitiva/retificações conciliadas; anulação separada, nenhuma pontuação se inconclusiva. Devolutiva correta e explicação individual, sem prometer TRI ou nota com dados incompletos. |
| 5. QA pedagógica | Primeiro passo e dicas graduais que não entreguem a resposta; resolução independente, correta, didática e completa; QA humana documentada por versão e validação de acessibilidade. Proposta automática não aplicada não é aprovação. |
| 6. Operação | IDs/versões autorizadas, integração real, isolamento de alunos, fluxo treino/pulo/retomada e correção verificados de ponta a ponta, autorização/registro de liberação auditável e reversão. Sem ativar antes das evidências anteriores. |

Uma fonte acessível publicamente não concede automaticamente autorização para exploração comercial ou transformação. O aviso institucional do Inep oferece os materiais [para consulta](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-inep-libera-para-consulta-gabaritos-e-cadernos-de-questoes-do-exame/). Não interpretar publicação de caderno, chaves ou licença geral de um portal como prova de direitos sobre imagens/textos de terceiros. Não é parecer jurídico.

## Separação da autoria própria

Exercício próprio pode ser uma frente separada, desde que sua expressão, opções, resposta, explicação e figura sejam originais e não reconstruam item protegido. Referência pedagógica a exame não cria alias nem equivalência com a questão oficial.

Antes de tornar uma das 15 fichas um exercício: confirmar identidade e versão próprias, escopo curricular, origem/licença da criação, integridade do conteúdo e do SVG, resposta e devolutivas próprias, registros distintos de revisão e direitos vinculados ao selo do exercício e integração da ajuda/figura/retomada sem perda de campos. A QA humana e os oito gates continuam inativos. Não inserir exercício autoral no catálogo oficial nem usá-lo como gabarito, escore ou TRI oficial.

## Próxima entrega publicável sem mudar permissões

Publicar apenas este documento de critérios e novas fatias de **metadados factuais** com allowlist, contagens, fontes institucionais em nível de índice, hashes, verificador e zero liberação, como no inventário V6. Não incluir corpos dos pacotes privados, localizadores internos, texto de prova, alternativas, respostas, resoluções, imagens de banca, letra/música, chaves ou PII.

A primeira fatia de exercícios próprios publicável como conteúdo, se validada separadamente, deve usar material genuinamente original, IDs e selo próprios, autorização de distribuição e revisão humana específica; não promover os 15 rascunhos por omissão. Todos os gates atuais permanecem falsos. A issue #2 continua aberta.
