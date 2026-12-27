# Leitura offline privada de complementos — geração 5

Aditivo: `consulta_complementos_privados_v5.py`; não modifica leitor base, leitores V1–V4, SQLite portátil ou sidecars anteriores. Exclusivo operador local confiável, sem HTTP, autenticação, conta, UI, publicação, pontuação, treinamento ou autoridade editorial. Não isola outro processo hostil do mesmo UID.

## Arquivos exatos

- Base portátil: `c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b`, 416501760 bytes.
- Acesso geração 5: `f05420e04f752f8564a78d852d1617d4beee4425b702b851fa2b15bf49583639`, 524288 bytes; 131 representações; QA físico GO independente SHA `926346e668b1a7ecbf62eee3e8131e30e2123925fd50429f9069cd482af7e3fa`.
- Erros comuns geração 5: `b485b77d3f1b9a7ad86fb1d4ee72bd340a6533f37884c248033da6fc66c8d29c`, 323584 bytes; 176 complementos; QA físico GO independente, 177 linhas anteriores preservadas e 275 novos controles, predecessor 121 exato.
- Gerações anteriores continuam usando os pares próprios, sem conversão, upgrade automático ou mistura. Anteriores de ambos sidecars no manifesto: SHA acesso102 `1eeaa7b600afb92460d5ae9ae3f571e996602d1fea97c916ddc54a7cc2377f4d` e erro121 `8a666d6ba638167a200c9397821b93df1796be920fc3bc36bf3a057b120e512b`.

O módulo é leitor; o recebimento/materialização e a QA física anterior validaram imutabilidade dos predecessores. Não é necessário abrir os arquivos predecessores em toda consulta. Revalida SHA+bytes e forma dos arquivos abertos, schema/manifesto, lotes, recibos, joins, preimage, asset, SHA de payload, gates, versões, IDs e restrição antes de disponibilizar. Usa o abridor V1 somente leitura `mode=ro&immutable=1`, `query_only`, `trusted_schema=OFF`, path absoluto sem symlink/hardlink/checkout lateral ou journal, pasta/arquivo privados, owner local e stamp antes/depois da consulta. Não efetua SQL de cliente, ATTACH, exportação da base, leitura de gabarito, reclassificação ou escrita.

## Uso local

```python
from consulta_complementos_privados_v5 import (
    abrir_complementos_privados, MODO_V5, BASE_SHA, ACESS_SHA_V5, ERRO_SHA_V5
)

with abrir_complementos_privados(base_privada, sidecar_acesso_v5, sidecar_erros_v5,
    modo=MODO_V5, base_sha256=BASE_SHA, acessibilidade_sha256=ACESS_SHA_V5,
    erros_comuns_sha256=ERRO_SHA_V5) as leitor:
    resumo = leitor.resumo()         # somente contagem/metadados
    status = leitor.estado(id_exato) # apenas presença e escopo
    # Somente por gesto explícito de revisão editorial local:
    representacao = leitor.ler_representacao(id_exato, versao=1)
    complemento = leitor.ler_erro_comum(id_exato)
```

Não imprimir os dois últimos em logs, chat, manifestos, Git, frontend ou API. Status e resumo não carregam texto, imagem, chave, localização de arquivo, resolução ou credencial. Versão de representação somente inteiro 1 (bool recusado). IDs sem ocorrência, HOLD, restrição, shape inválido, SHA errada, pair misturado ou gate diferente de zero indisponíveis; nada de fallback ao conteúdo/questão da base. Fechamento, troca de inode, estado ou arquivo inválido interrompem leitura.

### Semântica

- 131 representações: 126 transcrições propostas e cinco descrições visuais parciais Fuvest; 51 Provão, 75 Enem, cinco Fuvest. NÃO atesta acesso integral; não altera flags do original nem converte descrição de opções gráficas em texto nativo.
- C251/2025 doze novos escopos estritos: Q03 tabela agrupada de três colunas e dois grupos 2x3 (canto ausente vazio e cabeçalho impresso apenas no primeiro); Q06 dois diagramas em sequência; Q08 tabela 2x5; Q09 dois blocos de fórmula literal visual e QA focal somente, não integral; Q17 cinco alternativas com inserções literais sem texto nativo, marcadores A–E do PDF confirmados. As outras formas preservam escopo da QA original. Seis normalizações e sete inserções checadas por span/digesto, sem adivinhação. Q11 **não** ganha transcrição. ENEM6/7 17 novos IDs fixos de C7 Azul regular próprio; edição2020 aplicada2021 inequívoca.
- 176 erros comuns: 121 anteriores preservados +55, recibos 15, lotes 31 em 22 cadernos. Cada ocorrência é uma, separada de uma representação. QA redação didática, preimagem SQL NULL original e flag base=0: não alterar base, não imputar erro comum, não fornecer chave. 42 escopos Física (39 recorte integral, três parciais suficientes para redação, três ressalvas), nenhum atesta elegibilidade integral.
- Vínculos formais: 34, sendo 22 que permanecem ancorados ao acesso72 geração3 e 12 que permanecem ancorados ao acesso102 geração4, cada binding conserva tipo/versão, payload/preimage, autor/QA, parecer/escopo, asset/página/digesto. O arquivo atual access131 contém as mesmas evidências; não reetiquetar como QA gen5. Q08/Q10 do C161/2026 são só estruturas pós-CAS já verificadas pela QA específica, não versões HOLD.
- Há 12 IDs C251/2025 com coexistência das duas representações editoriais independentes, sem vínculo formal do erro com a transcrição no recebimento. Expor isso separadamente em estado, sem fabricar QA encadeada. Q11 possui apenas erro didático, não representação. Interseção calculada por ID exato 46 (=34 vínculos +12 coexistências), união 261. 131+176=307 complementos; não são 307 questões novas. Nenhuma fila/estado original ou score alterados.
- Em V5 o status explicita `vinculo_formal_acessibilidade_verificado`, `origem_vinculo_acessibilidade_geracao`, `coexistencia_sem_vinculo_formal`, `qa_escopo_visual_lote_novo`; a última é apenas escopo dos doze C251/2025 e nula em demais, não ausência de QA. Em V1–4 objetos/readback preservados.
- Nenhuma liberação, autoria/QA humana/direito/folha definitiva, conta ou hospedagem. Não transformar reader em endpoint.

## Validação

```sh
python -B -m unittest test_consulta_complementos_privados test_consulta_complementos_privados_v2 test_consulta_complementos_privados_v3 test_consulta_complementos_privados_v4 test_consulta_complementos_privados_v5
```

91/91 testes sintéticos em RAM (74 anteriores +17 novos) passaram. Shape, literal visual, QA focal, ordenação de diagramas, agrupamento, ausência alternativa nativa, Q11, ano de aplicação, ligação formal vs coexistência, corrupção de vínculo/sibling/geração, escopo Física, partições, pós-check e mistura.
Smoke sobre os três arquivos físicos GO: 261/261 status, 131/131 representações e 176/176 erros lidos sem mostrar payload, Q11 apenas erro, Q09 focal, gates0. V1/2/3/4 retornaram 92/114/159/201 IDs; três combinações misturadas recusadas; versão bool e ID ausente indisponíveis. Não acessar corpo fora do escopo ou publicar.
