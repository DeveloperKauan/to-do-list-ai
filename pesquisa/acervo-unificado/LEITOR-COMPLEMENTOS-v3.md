# Extensão add-only — leitor editorial privado geração 3

Módulo `consulta_complementos_privados_v3.py` ao lado dos leitores V1 e V2 publicados; nenhuma edição nos anteriores. V3 opt-in explícito; modos V1/V2 delegam para os leitores originais, sem mudança de DTO. Não permite misturar gerações ou usar SHA autoafirmado como autorização. É revisão local privada, não conta, HTTP, treino, score, acessibilidade atestada, gabarito definitivo ou publicação.

| Artefato | SHA-256 | Bytes |
|---|---|---:|
| Base única | `c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b` | 416501760 |
| Acessibilidade V3 | `7632bf0671be03953ad1fe0946ed45de725e184a3c7160639ff9f939b13d7549` | 290816 |
| Erro comum V3 | `f72537f3d4f413eb2b1b380bd448ec5b9330e23e719e6139ccfd53f17e07e054` | 135168 |

Predecessores V2 acessibilidade SHA `0e5dc0ccfb62edb862bfbbb8f955392b5c298e355e7dc5cf206c02f5a5a814aa`, erros SHA `835782666a7efa0bb370cbae5bd75c30ab9ba4c449d9608d9d65d9cc0a06a09f`. Acessibilidade V3 declara geração3 e SHA predecessor exato no manifesto; didático V3 mantém seu DDL e preservação lógica foi provada no materializador e QA independentes. O leitor não importa predecessores, não faz append, não gera outra base, não inventa uma equivalência. Arquivos selados owner-only, SHA/tamanho/stat validados pelos guardas V1, SQLite somente leitura immutable/query-only, sem ATTACH ou endpoint. Escopo operador confiável, não sandbox de processo hostil no mesmo UID.

```python
from consulta_complementos_privados_v3 import (
    abrir_complementos_privados, MODO_V3, BASE_SHA, ACESS_SHA_V3, ERRO_SHA_V3
)
with abrir_complementos_privados(
    "/diretorio-privado/base.sqlite",
    "/diretorio-privado/acessibilidade-v3.sqlite",
    "/diretorio-privado/erro-comum-v3.sqlite",
    modo=MODO_V3, base_sha256=BASE_SHA,
    acessibilidade_sha256=ACESS_SHA_V3, erros_comuns_sha256=ERRO_SHA_V3,
) as leitor:
    resumo = leitor.resumo()
    meta = leitor.estado("id-documental")
    # Somente comandos específicos do operador; não logar payload.
    representacao = leitor.ler_representacao("id-documental", versao=1)
    erro = leitor.ler_erro_comum("id-documental")
```

Os modos `MODO_V1` e `MODO_V2` mantêm seus respectivos pares de SHA constantes e a implementação anterior. V3 verifica lotes e joins por item/versão, preimagens, digest e QA, matriz exata dos 15 novos ENEM e dos 30 novos Provão QA3, além dos anteriores pelo caminho fixo V2/V1. Nem alteração de base, nem promoção de `tem_texto/tem_opcoes_texto/tem_erro_comum` nem substituição do raster/figura.

## Delta

- **ENEM**: 15 novas transcrições propostas (2018/2019/2022/2026), regular nacional C7 Azul, D2, idioma comum, IDs/edição/ano aplicação/variante e QA autor exatos. Mesma estrutura `enunciado/alternativas/estrutura_editorial` e mesmos checks V1 no par de fonte e preimages SQL NULL/hash/asset/contexto; nenhuma gramática nova ou reconstrução de fonte ausente. Rótulos de texto/opções da base continuam zero. QA do material e da transcrição permanecem distintos.
- **Provão**: novos 15 C261/2026 e 15 C361/2024, diferentes de C261/2024 ou C361/2025. Exatamente 15 posições por caderno, edição/série, aplicação documental extra e fonte reaplicação, sem alias genérico. QA3 `prepara.qa_independente.erro_comum.provao.v1` no lote selado, autor/QA e preimage SQL NULL/hashes verificados, novo erro separado. Materializador verificou as 14 checagens por item; leitor não reabre PDFs nem atribui nova QA humana.
- **Anterior**: preserva C161 tabela Q02 e Q16 corrigida, cinco descrições Fuvest parciais com contexto pendente, trânsito V1/V2 sem mudar corpo original. Zero autorização, direitos, folha definitiva, acessibilidade integral, score/treino/publicação. Não retorna chave, resposta, nota individual, dados de aluno, BLOB original, enunciado/solução anterior, paths ou preimage bruto. Propostas permanecem privadas. `estado` somente metadados. Por-ID inválido/mudança de arquivo/versão errada, HOLD ou sem complemento uniformemente indisponível. Não mostra automaticamente dica ou erro antes da resolução.

## Evidência

`python -B -m unittest -v test_consulta_complementos_privados test_consulta_complementos_privados_v2 test_consulta_complementos_privados_v3`: 58/58 fixtures sintéticas RAM, 30 V1 +14 V2 +14 V3, sem conteúdo real. V3 delta: delegação exata dos modos antigos, mistura de gerações antes de abrir, ENEM 15 IDs/ano aplicação/variante/idioma, QA autor e versão, sem fallback, campo resposta malformado após reseal, contexto/folha CAS; duas identidades QA3, QA schema cruzado, posição excluída/ano incorreto, NULL/asset/source, pós-check de arquivo antes de retornar payload.

Smoke nos três arquivos físicos selados **após GO independente**: 72/72 representações (67 transcrições propostas, 5 descrições parciais), 87/87 complementos didáticos, 159/159 estados exclusivamente metadata-only. 15 transcrições +30 erros novos, interseção dos conjuntos calculada 0, 159 IDs preexistentes distintos, nenhuma nova questão no banco. Gate0. V1 retorna 47/45 (92) e classe original; V2 retorna 57/57 (114) e classe original; quatro pares mistos recusados, versão bool, ID desconhecido e etapa cruzada indisponíveis. Nenhum payload exibido, nenhum arquivo alterado. Não implica acessibilidade geral do acervo, produção, conta, direitos ou liberação.
