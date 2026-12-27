# Prepara — continuidade de treino após finalizar (QA privada)

Este é um candidato separado, add-only em relação aos artefatos anteriores. Base: Prepara-Cloudflare-Conta-Bootstrap-QA-v2.zip, SHA256 941fc1775c69c716e35f5f760950565cc47d88aa674a54b48673bf790875fdd4. O pacote anterior permanece intacto. O writer, os módulos de identidade e bootstrap, schema, configuração Wrangler e entrypoint não foram reescritos. Só worker/ledger-qa.mjs mudou em produção-candidata, em duas regiões pequenas; acrescido teste de continuidade. Continua sem deploy, frontend, cobrança, questão oficial ou dados reais.

## Contrato

A operação fixa de início continua prepara-qa-v2-start, sem novas operações ou rotas. Em resume autorizado pela mesma identidade e concessão e na mesma fotografia da SQLite DO, consultar primeiro a retomada ativa canônica; na ausência, SELECT somente treino por dono + operação fixa e leitura canônica do ID encontrado. A sessão concluída não é confundida com inexistência. Se nenhuma sessão foi encontrada, conferir também que o ledger exclusivo está vazio; qualquer sessão, etapa ou tentativa órfã torna o resultado inconclusivo. Nunca criar uma sessão na consulta.

- 200 {"status":"sem_treino"} somente depois de ausência confirmada no ledger primário, sem ID, posição, progresso ou nota fictícia.
- 200 DTO existente {train, position, total, status:"ativo", currentReceipt, summary} para treino ativo.
- 200 mesmo DTO com status:"concluido", position=total=2, currentReceipt=null e resumo canônico.
- 403: autoridade/concessão inválida. 404: rota ou treino indicado indisponível. 503: configuração/armazenamento/inconsistência. Nenhum equivale a sem_treino.
- Start explícito e repetido mantém a operação e o treino originais, inclusive após conclusão. Não cria outro ciclo; sem efeito de descoberta.
- O DTO valida posição, total, recibo, coerência de status e somas do resumo. Pulo não é erro. Não há campos novos de correção, resposta ou nextAction persistida.

O cliente de QA futuro deve invalidar snapshots anteriores numa mutação/revogação/troca de conta, manter a geração corrente da leitura e rejeitar regressão de posição ou retomada indevida de treino encerrado. O backend não garante ordem de chegada de resposta de rede. O teste contém apenas uma projeção mínima de consumidor para exercitar essa regra; nenhum frontend real foi alterado.

## Prova local em 26/12/2026

- Teste antigo de bootstrap conservado integralmente e executado como regressão. Novo teste tests/continuity.acceptance.mjs com A1/A2 e B autorizados sintéticos. Runtime Workerd/SQLite DO real local, chaves efêmeras e JWKS interceptado; zero egress real.
- Grant válido, titular novo, várias consultas/reload/restart: 200 sem_treino e zero sessões, etapas ou tentativas. Snapshot de seis tabelas por titular idêntico antes/depois.
- Start explícito com resposta descartada encontra sessão ativa pela consulta, reenvio mantém a mesma. A1 abre/pula Q1; A2 retoma 1/2, abre Q2; A1 completa Q2 com resposta descartada; A2 consulta conclusão 2/2 sem ponteiro local. Um treino, dois pulos, dois recibos, nenhuma resposta/correção/evento, zero erros.
- Uma resposta 1/2 produzida antes do pulo final chega depois da 2/2; harness de consumidor descarta a geração anterior e recusa regressão mesmo na geração corrente, bem como DTO com resumo incoerente. Não é validação de UI ou rede hospedada.
- Restart físico do armazenamento local, consulta A1/A2, dois starts concorrentes após conclusão, repetição do mesmo pulo terminal e leitura final: permanece a mesma sessão, dois pulos, zero erros. Comparação linha a linha das seis tabelas antes/depois idêntica. Nenhuma mutação em resume, nem seleção de novo bloco.
- B permanece sem_treino, tentativa por ID de A retorna 404, cookie de outro titular 403. Revogação A1 bloqueia 403 sem alterar a retomada A2. Em cópia sintética parada, mudar a operação fixa do treino encerrado por uma desconhecida: resume A2 devolve 503, não sem_treino; B continua corretamente vazio. O arquivo corrompido não é autocorrigido; snapshot preservado.
- Suite 2/2 aprovada. Confirmação de reprodutibilidade via Wrangler dry-run, sem publicação.

## Escopo e aceite posterior

Modo, schema, classe DO e política de grants são os mesmos da v2. Não introduzir lifecycle, migração ou outro namespace para este delta. O pacote não é autorização de deploy. Antes da homologação privada real, são necessários Access oficial, configuração de dois titulares autorizados, frontend e provas de identidade+cookie+primária em dois navegadores reais, com host e previews fechados. Usar documentação dos limites anteriores em BOOTSTRAP-V2.md.

A próxima ação de usuário/UX é explícita: sem_treino → “Começar”; ativo → “Retomar atividade N de 2”; concluído → “Treino encerrado”, resumo e painel. Nunca mostrar 3/2, botão de refazer como se a operação fixa criasse nova sessão ou CTA iniciar sob 403/404/503. Novo bloco exige novo contrato de intenção, catálogo e planejamento; não foi implementado aqui.

Reproduzir localmente a regressão + continuidade com npm test e apenas dry-run com npm run preflight. Não configurar segredos reais nos testes.
