# Etiquetas privadas de assunto — contrato de revisão do Provão

Este módulo aditivo define uma proposta mínima de vocabulário controlado V1 e um contrato nominal de vínculos de assunto. Não liga a base privada, a consulta de revisão, o site ou o treino. Não importa fichas, respostas, enunciados, soluções, dicas ou mídia. Não altera o índice público existente nem a classificação sugerida do catálogo. Nenhuma atribuição real está incluída.

## Vocabulário e identidade

`vocabularioTagsProvaoV1` é uma proposta **não oficial**, ampla e não exaustiva. É distinta das habilidades específicas de outros overlays já existentes (por exemplo, o lookup documental de 2025). Não equivale à matriz da banca ou competência comprovada. Cada entrada tem código estável, rótulo amplo fixo e disciplinas documentais compatíveis. A versão e o hash canônico do registro completo estão em `pinoVocabularioTagsProvaoV1`. Não alterar a V1 retroativamente: uma mudança produz versão nova e exige recotejo dos vínculos; ampliar o vocabulário não produz vínculos automaticamente.

O chamador editorial fornece o JSON de catálogo estático confiável, obtido e verificado fora desta função, e um manifesto fechado. O `indiceSha256` é `selarArtefatoEditorial(indicePublico)` (canonicalização existente, não o SHA-256 dos bytes de um arquivo). A validação usa `abrirIndiceProvao` e confere ID, caderno, posição, página, disciplina e idioma documental. Não procura parecido por número, página ou assunto. Posições excluídas e C201/000 não ganham referência por essa camada. Divergência de disciplina precisa de revisão do catálogo, não de alteração implícita pelo vínculo. Idioma null permanece não documentado.

```js
const manifesto = {
  schema: 'prepara.tags-provao-privadas/2',
  modo: 'projecao_privada_declarada',
  estado: 'quarentena',
  indiceSha256: selarArtefatoEditorial(indicePublico),
  vocabulario: { ...pinoVocabularioTagsProvaoV1 },
  versaoLote: 1,
  vinculos: [
    // Exemplo estrutural, preencher com referência exata do índice;
    // só atribuir após cotejo editorial real, não deduzir a partir do ID.
    { referencia: {id, cadernoId, numero, paginaPdf, disciplina, idiomaDocumentado},
      codigos: ['mat.geometria-medidas'],
      estado: 'sugerida_pendente',
      motivoRetencao: null,
      revisao: null }
  ]
};
const consulta = criarTagsPrivadasProvao({indicePublico, manifesto});
const detalhe = consulta.consultar(id);
```

Códigos precisam existir no vocabulário V1 e ser compatíveis com a disciplina. O conjunto tem de 1–6 códigos distintos se houver sugestão, sem texto livre. Estado `sugerida_pendente` requer revisão nula; `retida` exige conjunto vazio e motivo enumerado (`sem_evidencia`, `divergencia_identidade`, `divergencia_disciplina`, `visual_pendente`, `reserva_seguranca`, `reserva_editorial`), sem justificativas brutas. Ausência de vínculo permanece `sem_registro`, diferente de reserva. O modo sintético `fixture_sintetica_sem_efeito` não é declaração real.

## Revisão declarada não é autorização

O contrato de manifestação e selo V2 substitui V1: V1 é recusada, não migrada automaticamente. O vocabulário V1 permanece idêntico. Uma declaração de revisão editorial é apenas um metadado privado. O estado `revisao_editorial_declarada` exige:

```js
revisao: {
  registro: aliasRegistro, // 'rev-' + 16–64 dígitos hex, único no lote, não nome/token
  tipo: 'editorial_declarada_sem_verificacao',
  seloVinculo: selarArtefatoEditorial({
    schema: 'prepara.vinculo-assunto-provao/2',
    modo: manifesto.modo,
    indiceSha256: manifesto.indiceSha256,
    vocabulario: manifesto.vocabulario,
    versaoLote: manifesto.versaoLote,
    referencia,                  // exata e validada
    codigos: [...codigos].sort(), // conjunto canônico
    revisao: {registro: aliasRegistro, tipo: 'editorial_declarada_sem_verificacao'}
  })
}
```

O selo identifica a preimagem documental e recusa reutilização da declaração após mudança de referência, códigos, modo, versão de lote, catálogo, vocabulário, alias de registro ou tipo declarado. Não é assinatura, licença, identidade do revisor, verificação de autenticidade nem QA humana. A política de acesso, o registro durável e o controle monotônico dos lotes são responsabilidade da operação editorial; um snapshot isolado não substitui ledger, custódia ou revogação. O hash do catálogo inteiro pode exigir recotejo ao regenerar o índice (conservador). O selo não é retornado pelo DTO.

`resumo` conta registros, pendentes, revisões declaradas, reservas e ausência. `consultar(id)` devolve apenas metadados sugeridos, códigos/rótulos do vocabulário, estado e gates falsos. Não devolve revisão interna, hash, alias, URL, texto ou dados pessoais. A revisão declarada não torna a etiqueta publicável e nunca habilita questão, correção ou score.

Para conectar à consulta privada existente, a junção futura deverá ser por ID exato, no mesmo snapshot de catálogo, sem substituir disciplina/assunto oficiais e sem preencher reservas ou pendências automaticamente. Tags sugeridas da DB bruta não viram tags controladas por normalização textual cega. O fluxo precisa de proposta de mapeamento por ocorrência e revisão explícita; nunca exportar o `assunto_sugerido` arbitrário nem inferir a liberação da questão por status da tag. Nenhuma integração realizada aqui.

## Teste

`node --test tests/provao-tags-privadas.test.mjs` usa catálogo documental público e **atribuições sintéticas**; testa vocabulário, identidade, versões, ausência, retenção, revisão declarada e privacidade. Não seleciona DB, texto, chave, apoio ou conteúdo pessoal. Sem endpoint, UI, autorização, score, publicação ou dados reais.
