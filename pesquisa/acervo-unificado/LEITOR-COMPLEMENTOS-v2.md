# Extensão add-only — leitor privado, geração 2

Módulo `consulta_complementos_privados_v2.py` ao lado do V1 publicado `consulta_complementos_privados.py`. O código V1 não é alterado. A função exportada mantém contrato de caminho/hash explícito e, no modo V1, **delega** integralmente ao leitor V1 original. O modo V2 opt-in exige o par V2 completo, sem fallback ou mistura de gerações; SHA incorreto recusa antes de abrir arquivos. É operação editorial local privada, não HTTP, autenticação/autorização de usuário, source runtime, gabarito, acessibilidade atestada, score ou produto publicado.

| Pin | SHA-256 | Bytes |
| --- | --- | ---: |
| Base invariável | `c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b` | 416501760 |
| Acessibilidade V1 | `29b38e7e1cc895a4e9a82b5ecf9f207889754af859cd6fce301cb4f49a7bcb09` | 204800 |
| Erro comum V1 | `691fad663c05adab285ae98e6227108dc37a5d84a2fcdbeb829404eb68c2f46a` | 86016 |
| Acessibilidade V2 | `0e5dc0ccfb62edb862bfbbb8f955392b5c298e355e7dc5cf206c02f5a5a814aa` | 249856 |
| Erro comum V2 | `835782666a7efa0bb370cbae5bd75c30ab9ba4c449d9608d9d65d9cc0a06a09f` | 106496 |

```python
from consulta_complementos_privados_v2 import (
    abrir_complementos_privados, MODO_V2, BASE_SHA, ACESS_SHA_V2, ERRO_SHA_V2
)
with abrir_complementos_privados(
    "/diretorio-privado/base.sqlite",
    "/diretorio-privado/acessibilidade-v2.sqlite",
    "/diretorio-privado/erro-comum-v2.sqlite",
    modo=MODO_V2, base_sha256=BASE_SHA,
    acessibilidade_sha256=ACESS_SHA_V2, erros_comuns_sha256=ERRO_SHA_V2,
) as leitor:
    resumo = leitor.resumo()
    meta = leitor.estado("id-documental")
    # Comandos separados e explícitos, somente revisão privada. Não logar.
    representacao = leitor.ler_representacao("id-documental", versao=1)
    complemento = leitor.ler_erro_comum("id-documental")
```

Modo `MODO_V1` + `ACESS_SHA_V1`, `ERRO_SHA_V1` mantém resultado/API V1. O anterior é preservado pelos materializadores selados, mas o leitor não importa arquivos anteriores, não mescla, não faz latest. V2 confere metadado geração2/anterior SHA para acessibilidade, os quatro lotes por tipo, IDs novos exatos e interseção real dos conjuntos, digest, QA, evidence/parecer por PK, preimagens do banco. Reusa os guards de arquivo e validadores V1 para os 47/45 antigos, separadamente. A base e sidecars são snapshots owner-only, mode=ro/immutable/query-only, stat/digest; não oferece isolamento contra outro processo hostil do mesmo UID.

## Delta V2

- **C161/2024**: dez representações novas, só IDs/autor/QA fixos. Forma de 2 cabeçalhos e cinco linhas com duas células cada, exclusiva Q02; nenhuma transformação ou claim de tabela HTML/renderer. Quatro normalizações de notação visual (Q01/03/11/16) e demais quantidades exatas por ID com shape fechado campo/nativo/visual; cada literal visual está no campo estruturado próprio, nenhuma normalização genérica ou preimage retornada. Q16 exige CAS exclusivo em descrição da figura e os quatro SHA pré/pós de campo/estrutura conhecidos; payload pós-correção somente, nada do original HOLD é reconstruído/retornado. Estado e retorno deixam a estrutura como proposta privada, base continua raster/flags originais, sem acessibilidade integral atestada. Convém ler/descrever a tabela explicitamente quando futuro editor puder fazê-lo, nunca substituir sem revisão.
- **C261/2024**: 12 complementos novos enumerados por ID e par autor/QA. Rótulo `extra` na ocorrência e `reaplicacao` em ambas fontes, não alias global; SQL NULL e indicador zero exigidos, hash de texto/resolução/pacote/asset/prova/folha e estado zero. Retorno separado como erro comum complementar, não dica automática nem alteração de resolução.
- Os outros 47 representações e 45 erros continuam pelo caminho V1 sem novo shape. Fuvest visual continua parcial/contexto pendente1, não vira alternativas textuais. Nenhum gabarito/campo de resposta correta, resolução bruta/BLOB, paths, PII de aluno ou preimages em retorno. Gate humano, direitos, folha, acessibilidade integral, aplicado na base, score/treino/publicação fechados.

## Validação

`python -B -m unittest -v test_consulta_complementos_privados test_consulta_complementos_privados_v2` — 44/44 RAM (30 V1 + 14 delta V2). Fixtures 100% sintéticas. Contraexemplos: mistura de gerações e modo inválido antes acesso; id/pos/tabela em outro registro, contagem/linhas/cabeçalhos duplicados, campo/literal da normalização errado, modo de fonte distinto; autor/QA inválido, CAS Q16 pós-only e campo/pre rejeitado, metadata CAS fora Q16; C261 pos excluída/SQL NULL literal e aplicação errada, postcheck alteração antes de retorno. Teste CAS positivo usa dados/digests fictícios exclusivamente sob mock local, não equivale à prova real. Não modifica pins V1.

Os metadados dos dois candidatos físicos V2 indicam 57 representações (52 transcrições e 5 descrições parciais), 57 erros comuns e interseção nominal 0 (114 IDs preexistentes distintos). Após GO físico independente dos dois artefatos, smoke read-only pela abertura pública V2: 57/57 representações, 57/57 erros comuns, 114/114 estados metadata-only; dez C161 e doze C261, interseção calculada zero, tabela Q02 única, CAS corrigido Q16 presente e um span de normalização, todos gates zero. V1 delegado real retorna 47/45, 92 distintos com a classe original. Mistura de ambos lados recusada, versão bool/ID desconhecido/tipo cruzado indisponível. Nenhuma prova de release, QA humana ou acessibilidade integral. Nenhuma alteração de base/overlay e nenhum output bruto.
