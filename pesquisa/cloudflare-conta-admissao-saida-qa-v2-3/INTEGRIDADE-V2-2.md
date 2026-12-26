# Prepara — continuidade com fronteira de integridade, QA V2.2

Sucessor separado de Prepara-Cloudflare-Conta-Continuidade-QA-v2-1.zip (SHA256 32e7d1414127e183c0bb1a5f03f55a0603793fcc44a761df16d9da5180a1c145). V2.1 continua intacto e não é aprovado: a revisão detectou duas contraprovas reais nas quais um pulo com evento não nulo, ou tentativa órfã, ainda permitia resume/start com 200. Esta versão trata a causa no adaptador, sem modificar writer canônico, schema, bootstrap, identidade, entrypoint, binding ou rota. Não incorpora o delta logout separado.

## Alteração do adaptador

A autoridade de QA suporta exatamente o percurso fixo de dois itens, sem resposta/correção/evento e sem rota de motivo do pulo. Antes E depois de cada chamada de leitura ou mutação do núcleo canônico, dentro da mesma transação síncrona já cercada pelo owner/grant, verificar a fotografia do ledger inteiro e exclusivo daquele titular.

- Ler até duas sessões; no máximo uma. Sem sessão não pode existir etapa nem tentativa. Presença de sessão exige o dono verificado, UUID, operação fixa, lote fixo, plano e ordem exatos da QA, cursor/estado/total válidos.
- Ler até três etapas e três tentativas, rejeitando contagem excedente. Cada registro de etapa corresponde à posição, treino, recibo, operação de abertura e tentativa exatos. Não ignorar outros owners/lotes, outra ocorrência, outra versão, outra operação, timestamps inconsistentes, duplicidade ou filho sem pai.
- Toda tentativa aberta ou pulada deve ter TODOS os quatro campos digest, resultado, evento e respondida nulos. Em posição passada, terminal pulo e operação terminal exata, horário do término válido; na atual, terminal/operação/horário nulos. Motivo obrigatoriamente nulo neste QA porque não há rota para registrá-lo (isto não é decisão sobre motivo de pulo no produto futuro). Não permitir resposta oficial nem estado com correção ou evento em nenhuma trajetória QA.
- Falha antes ou depois do core lança na mesma transação; resposta 503 fechada, sem suicidar dados, reparar ou reinicializar. Validar após a escrita também, para evitar confirmar uma transição que criou inconsistência. A proteção aplica-se a start, resume, open e skip. Revogação de segurança por grant não depende do writer pedagógico, portanto permanece permitida quando treino está inconsistente.
- Consultas e reiterar operação concluída conservam semântica V2.1. DTO 200 sem_treino só quando ausência legítima foi confirmada pela primária; ativo ou concluído do treino correto não cria nova sessão. 503 não equivale a sem_treino.

O guard foi escrito deliberadamente para esta QA monotarefa, de uma sessão fixa e dois itens sintéticos. Não é validador genérico de todos os treinos, respostas, múltiplos blocos ou motivos do produto. Se o contrato ampliar finalidade, gate e cardinalidade devem ser revisados explicitamente. Sem remoção de registros de produção.

## Evidência local executada

Testes anteriores permanecem byte a byte e passam como regressão, junto do novo tests/integrity.acceptance.mjs. Este ambiente usa Workerd/SQLite DO local com chaves efêmeras e origem/rede de fixture. Não houve acesso a armazenamento real, conta Cloudflare, egress, produção ou usuário real.

O cenário novo abre e conclui dois pulos no titular A, deixa titular B em atividade aberta, desliga o runtime e altera exclusivamente bancos sintéticos. Para cada uma das 20 adulterações no treino encerrado A, reinicia e verifica resume, start, open, skip devolvendo 503, B intacto, comparação linha a linha das seis tabelas igual antes/depois. Casos: os quatro campos de resposta indevidos em A pulado, owner/tentativa, versão, ocorrência, lote coerente entre tabelas porém incorreto para a QA, operação de abertura coerente porém indevida, operação terminal, relógio terminal, motivo indevido no escopo QA, plano, ordem, owner/sessão, operação inicial, tentativa órfã, sessão extra, tentativa ausente e sessão apagada com filhos. Recoloca artificialmente a fixture após cada teste (fora do Worker, sem via de reparo no aplicativo).

Quatro contraprovas adicionais numa atividade B aberta alteram digest, resultado, evento ou respondida isoladamente; todas recusam as quatro operações, A concluído preservado, sem mutação. Por fim, mesmo com treino A corrompido, revogação da concessão A1 funciona e A1 não consegue acessar mais, A2 vê 503 pelo ledger inconsistente, B permanece utilizável. A snapshot não expõe registros na resposta ou pacote. O pacote contém somente fonte, testes e documentação.

A matriz de 24 adulterações e os dois testes de regressão são provas locais, não prova de integridade hospedada, identidade oficial, UI ou produção. O Wrangler preflight é dry-run apenas. Revisão independente obrigatória antes de qualquer promoção. Manter outros gates fechados.

## Reproduzir

npm test executa os três testes no toolchain fixado pelo lock. npm run preflight gera bundle local. Não executar deploy; documentação herdada da continuidade e bootstrap consta em CONTINUIDADE-V2-1.md e BOOTSTRAP-V2.md. Nenhum registro, chave, credencial ou token real necessário.
