# Extensão add-only — leitor editorial privado geração 4

`consulta_complementos_privados_v4.py` ao lado dos leitores V1–V3, sem modificá-los. V4 é opt-in explícito; modos anteriores delegam ao código original e verificam seus próprios pares. Não mistura gerações, não usa valor autoafirmado como autorização, não faz fallback/latest. Arquivos owner-only abertos mode=ro/immutable/query-only, SHA/tamanho/stat e ausência de WAL/journal pelo guarda V1. O processo é local e já confiável; não isola processo hostil do mesmo UID. Sem HTTP, conta, ativação, acessibilidade atestada, score ou publicação.

| Artefato | SHA-256 | Bytes |
|---|---|---:|
| Base única | `c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b` | 416501760 |
| Acesso102 V4 | `1eeaa7b600afb92460d5ae9ae3f571e996602d1fea97c916ddc54a7cc2377f4d` | 401408 |
| Didático121 V4 (schema V2) | `8a666d6ba638167a200c9397821b93df1796be920fc3bc36bf3a057b120e512b` | 225280 |

Predecessores declarados e selados: acesso72 SHA `7632bf0671be03953ad1fe0946ed45de725e184a3c7160639ff9f939b13d7549`, didático87 SHA `f72537f3d4f413eb2b1b380bd448ec5b9330e23e719e6139ccfd53f17e07e054`. Acesso102 geração4 anterior=72; didático121 schema v2/geração4 anterior=87, `acesso_origem_sha256` = acesso72 geração3. Preservação lógica dos predecessores foi verificada no materializador e QA físico; leitor não importa ou escreve predecessores.

```python
from consulta_complementos_privados_v4 import (
    abrir_complementos_privados, MODO_V4, BASE_SHA, ACESS_SHA_V4, ERRO_SHA_V4
)
with abrir_complementos_privados(
    "/diretorio-privado/base.sqlite",
    "/diretorio-privado/acesso102.sqlite",
    "/diretorio-privado/didatico121.sqlite",
    modo=MODO_V4, base_sha256=BASE_SHA,
    acessibilidade_sha256=ACESS_SHA_V4, erros_comuns_sha256=ERRO_SHA_V4,
) as leitor:
    resumo = leitor.resumo()
    meta = leitor.estado("id-documental")
    # Se presente: comandos explícitos e separados; não logar payload.
    representacao = leitor.ler_representacao("id-documental", versao=1)
    complemento = leitor.ler_erro_comum("id-documental")
```

Modos `MODO_V1/MODO_V2/MODO_V3` mantêm os pares SHA daquelas versões; nenhum fallback com V4. O mesmo ID pode ter as duas classes, o que não duplica a questão: `estado` expõe presença/status só, nunca corpo; duas leituras explícitas independentes. O leitor não modifica `tem_texto/tem_opcoes_texto/tem_erro_comum` ou qualquer gate da base.

## Novas validações

- Acesso: 30 novas representações, 15 Provão C161/2026 (extra/reaplicação, identidade própria) e 15 ENEM D2 regular C7 Azul; edição 2020 tem aplicação 2021 confirmada, nenhuma mudança de chave. **C161/2026** admite tabelas apenas nos IDs Q07 (dois cabeçalhos, quatro linhas, duas células cada) e Q13 (cinco cabeçalhos com canto superior esquerdo vazio preservado, uma linha de cinco células). Não preencher canto ausente com categoria imaginada; posição da tabela/figura exata. Normalizações declaradas de quantidade e ID fixos, cada literal visual no campo e cada span nativo conferido via SQL booleano sem retornar texto. Q08/Q10 exigem CAS pós-correção exato da descrição da figura; sem reconstruir/retornar original HOLD. Única equivalência de pontuação em Q08, legenda nativa entre parênteses e frase correspondente, confinada ao ID e digest pós-CAS aprovados. Sem atestação de renderização/acessibilidade. ENEM novo reutiliza a gramática/preimagem de V1 e exige ID/edição/aplicação/caderno/idioma/variante exatos, SQL NULL/asset/própria folha, sem fallback.
- Didático schema V2: 10 recebimentos, 12 lotes child (par autor/QA e caderno exatos, contagem própria), 121 complementos. Os 87 anteriores após check parent/child continuam no caminho V3; 22 novos erros Math ligados à evidência textual anterior por ID/tipo/versão/payload SHA/preimage SHA/autor/QA/parecer/asset/página/bytes; **SHA de origem permanece acesso72**, e a representação preservada no acesso102 precisa ser igual a todos esses hashes e metadata. Isso não converte QA textual em didática (a segunda QA é própria).
- Física 12: um par QA multi-caderno com três filhos explícitos, identidade D1/ling-nat de cada par prova/folha, fonte própria, SQL NULL, hashes de texto/resolução/pacote/asset, proposta e QA; escopo da redação limitado. Doze anotações por ID, uma inspeção parcial suficiente C301 Q28, duas ressalvas anteriores preservadas; flags de elegibilidade integral sempre falsas. Não interpreta o resultado como QA de toda questão, não mostra automaticamente erro antes de resolver. Física2 e futuros complementos não incluídos.

O leitor V4 abre apenas o par exato, verifica manifesto, schema, FK, lotes/pais, todos os itens e hashes, além de conferência pós-leitura individual. As 22 interseções são calculadas pelos IDs, precisam igualar o vínculo de acesso e não são duplicatas no mesmo tipo. Não expõe campos de gabarito/resposta, solução anterior, BLOB, caminhos, preimagem bruto, dados de aluno. Conteúdo proposto disponível só no método explícito, privado, sem log. QA humana/direitos/folha definitiva/acessibilidade integral/score/treino/publicação nunca promovidos; leitura de opção gráfica Fuvest continua parcial e base inalterada.

## Testes

`python -B -m unittest -v test_consulta_complementos_privados test_consulta_complementos_privados_v2 test_consulta_complementos_privados_v3 test_consulta_complementos_privados_v4`: 74/74 fixtures RAM (58 anteriores +16 V4). Delta inclui modos mistos antes de abrir, duas tabelas e canto vazio, spans nativo ausente e visual errado, CAS Q08/Q10 pós-only e campo errado, aplicação 2020/2021 e variante, fallback QA incorreto; parent/child cruzado, SHA origem/current access e versão/asset, duas classes no mesmo ID com comandos separados, Física parcial/ressalva e fonte D1/ling-nat, pós-check antes de retorno. Dados 100% sintéticos, nenhum texto de prova.

Smoke read-only físico **após GO independente dos dois artefatos**: 102/102 representações (97 transcrições propostas, 5 descrições parciais), 121/121 erros comuns, 201/201 estados metadata-only; interseção exata calculada 22, ambos comandos/status presentes e vínculo verificado 22/22; Física 12/12 escopos; 15+15 novos acesso, três tabelas e três correções CAS acumuladas (inclui uma tabela/CAS anterior). Gate0. Delegação V1=92, V2=114, V3=159, classes originais; cinco pares mistos recusados, ID desconhecido e versão bool indisponíveis. 201 IDs existentes distintos, não questões novas nem banco integralmente acessível. Nenhum payload exibido, nenhum arquivo alterado.
