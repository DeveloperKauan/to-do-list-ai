# Adaptador offline SQLite da consulta privada do Provão

Pré-condição: o titular/chamador autorizado abre uma conexão dedicada **read-only** na DB privada V1, configura query_only e entrega apenas essa conexão nativa, o índice público confiável, o modo explícito e a versão declarada do recebimento (opcionalmente, manifesto de etiquetas V2 fechado). O adaptador não abre caminhos ou rede e não fornece autenticação, autorização, revogação, proteção de transporte ou publicação. O chamador deve garantir essas condições e descartar o snapshot após revogação externa. Não aceitar conexão, índice, modo, versão ou manifesto vindos de um aluno.

Exemplo para um processo editorial offline já autorizado:

~~~js
import { criarConsultaPrivadaProvaoSQLite } from './provao-consulta-privada-sqlite.mjs';

const consulta = criarConsultaPrivadaProvaoSQLite({
  db, // DatabaseSync dedicada, aberta read-only e query_only=ON pelo chamador
  indicePublico, // artefato local confiável do catálogo documental V1
  modo: 'recebimento_privado_declarado',
  versaoRecebimento: 1 // revisão declarada, não prova de recebimento
});
const pagina = consulta.buscar({
  filtros: { edicao: ['2025','2026'], estado: ['candidata_privada_retida'] }
});
~~~

O contrato usa a DDL privada existente: fonte não contém caderno_id. A projeção associa dois documentos por caderno usando a tupla edição, aplicação, série, dia e papel (prova/folha). Cada candidata deve apontar exatamente para esse par original. Somente então ocorre a troca por aliases locais. A aplicação extra do catálogo corresponde ao rótulo reaplicacao da origem privada neste recorte. Não se deduz fonte por nome, número de questão ou por similaridade de hash; duplicatas de ID, tupla ou SHA de fonte neste universo fechado são retidas como falha de consistência.

## Etiquetas controladas (opt-in)

O chamador editorial pode fornecer `manifestoTags` V2 explícito à mesma função. Use o manifesto fechado do contrato em `pesquisa/TAGS-PRIVADAS-PROVAO.md`, não o campo livre `assunto_sugerido` da DB. A omissão mantém o DTO anterior, sem filtros/contagens de etiquetas; `null`, `undefined` explícito, V1, modo incompatível ou preimagem inválida não são omissão: encerram a leitura sem resultado. A projeção SQLite e sua allowlist de SQL são idênticas, sem buscar texto, tags brutas, imagens, respostas ou apoio. O manifesto só é encaminhado ao validador V2 e à consulta em RAM; não é gravado na DB nem criado automaticamente.

~~~js
const consultaComEtiquetas = criarConsultaPrivadaProvaoSQLite({
  db, indicePublico, modo: 'recebimento_privado_declarado', versaoRecebimento: 1,
  manifestoTags // V2, operador autorizado, mesmo índice público e modo de declaração
});
const paginaComEtiquetas = consultaComEtiquetas.buscar({filtros: {
  codigoAssunto: ['mat.geometria-medidas'], estadoEtiqueta: ['sugerida_pendente']
}});
~~~

Os códigos/rótulos controlados só aparecem como metadados sugeridos das candidatas privadas retidas; reservas continuam consultáveis no seu estado original, sem receber etiquetas pesquisáveis. Os registros fora do escopo de candidatas são contados no resumo, não expostos individualmente. A revisão continua somente declarada, sem prova de autoria, QA humana, direitos ou vigência, e o selo da tag não comprova versão dos bytes da questão. O chamador mantém a responsabilidade pelo recotejo da classificação/novo recebimento. Nenhuma mudança em dados de treino, pontuação, publicação ou controle de acesso.

## Seleção privada

A operação aceita somente as tabelas físicas main.fonte, main.questao, main.reserva e main.imagem na conexão dedicada, e somente colunas necessárias à ponte. Não seleciona texto, opções, resposta, resolução, dica, legenda (alt), motivo, pacote, arquivo, nota ou BLOB como conteúdo. Usa length(bytes) para tamanho declarado da mídia, sem abrir a representação ou certificar seus bytes. Os vínculos pertencem à candidata exata; mídia órfã ou linha desconhecida falha fechada. Não há deduplicação de questões por posição isolada, nem reinserção de posição ausente.

A consulta é restrita ao universo nominal completo dos 47 cadernos V1 do índice 2023–2026, 2.112 posições físicas e 2.107 referências públicas. As cinco posições excluídas ficam somente na contagem de reservas fora do índice. Uma DB parcial, duplicata, origem omitida, caderno desconhecido, ausência de coluna ou promoção de gate aborta sem retornar resultado. A leitura acontece em uma transação query_only própria; não altera transações preexistentes do chamador e não grava dados. O snapshot final é imutável e descartável; repetição com a mesma revisão produz metadados equivalentes.

O adaptador não torna uma candidata completa. Não acessa nem devolve enunciado, opções, resposta, solução ou imagem. Todos os estados continuam retidos, com zero aptas, liberadas, pontuáveis e publicadas. Direitos por componente, QA humana, acessibilidade, vigência da folha, autorização de acesso e revogação externa continuam controles distintos, não verificados por este módulo. Qualquer liberação futura depende da fronteira correspondente; nunca use o snapshot como dado de treino, correção ou serviço de aluno.

Teste local (Node 24, node:test): tests/provao-consulta-privada-sqlite.test.mjs. A fixture utiliza a DDL real com fontes sintéticas e sentinelas de payload inacessíveis à seleção. O teste mede o autorizer SQLite, falhas fechadas, consistência da leitura, readback, idempotência e opt-in sintético V2 sem leituras SQL adicionais sem acesso a dados pessoais ou autenticação real. A execução pelo integrador físico e qualquer revisão de acesso devem ser verificadas separadamente.
