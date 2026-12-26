# Acervo privado unificado — v1

Este importador gera um SQLite de trabalho editorial com as oito bases privadas existentes (Provão, Enem e seis edições da Fuvest) e o índice de HOLD do Enem. **Não é a base final de produção**. O índice de 4.502 posições nominais inclui 3.334 montagens físicas, das quais uma permanece em HOLD editorial; há 877 reservas, 273 posições HOLD documentais sem montagem e 18 exclusões/anulações. As 275 linhas HOLD sobrepõem posições do Enem e não aumentam o denominador.

O banco preserva as tabelas de origem em namespaces, inclusive valores BLOB, chaves primárias/estrangeiras, DDL, índices e evidências. Na cópia portável, apenas 19 locadores de arquivo em três tabelas de evidência são substituídos por seus SHA; a tabela `entrega_privacidade` registra os digests originais e os digests portáveis. Nenhum corpo, opção, resolução, imagem ou chave é alterado. O catálogo `ocorrencia` não copia corpos de questão ou alternativas: registra filtros, disponibilidade e ponte de origem. `consulta_privada_metadados` é uma view para revisão local, **não uma fronteira de autorização**. `n_assets` conta vínculos por ocorrência, não arquivos únicos; `n_recortes_contexto`, `n_contextos_materiais` e `n_contextos_documentais` são medidas separadas. `tem_texto` é disponibilidade de enunciado textual, não uma garantia de acessibilidade. As tags preservam o rótulo de origem e o assunto autoral em campos distintos. Ausência de idioma documentado e de revisão é NULL, não uma inferência.

## Construção offline

Forneça os nove arquivos privados exatos, nos nomes e subdiretórios registrados em `consolidar.py`, e os quatro JSON documentais de Provão da main `000731dc7e9d56df0091fa0d4c8b01614d04aa42` (ver `manifesto-banco-unificado-v1.json`). O importador rejeita hash, schema, integridade ou contagens divergentes e não sobrescreve um SQLite existente.

```sh
python consolidar.py --root /diretorio/privado/fontes --catalog-dir /diretorio/catalogos --output /diretorio/privado/prepara-unificado.sqlite
```

O output precisa ficar fora de worktrees Git e de qualquer pasta servida pelo site. As fontes são abertas em read-only, os bytes das BLOBs não são impressos ou copiados para colunas duplicadas, e cada tabela é comparada por digest SHA-256 tipado e ordenado por PK. O arquivo gerado é privado, modo 0600, com limpeza das referências de arquivo e verificação posterior dos bytes. A mesma compilação foi reproduzida independentemente; metadados e hashes de linhas são idênticos, embora a organização física de páginas possa mudar o SHA do arquivo SQLite.

## Limites e promoção

Sem autorização independente de direitos e sem folha definitiva/homologação humana aplicável, **nenhuma posição está elegível a treino, pontuação ou publicação**. O catálogo não substitui os PDFs e gabaritos oficiais faltantes, nem prova que os vestibulares nacionais estejam completos. O conteúdo, as imagens, as chaves e os arquivos privados não pertencem ao Git, CDN ou site estático. Não integrar login, redações reais, pagamento ou dados de alunos por meio deste leitor. O único artefato apropriado para o repositório público é o código e o manifesto agregado, sem SQLite bruto.

O leitor editorial local, com API sem HTTP e testes sintéticos, está documentado em [LEITOR.md](LEITOR.md).
