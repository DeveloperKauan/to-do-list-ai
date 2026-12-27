# Materializador V7 — schema 2, geração didática 176

Extensão add-only local, preserva os arquivos anteriores. Depende dos módulos V5/V6 e leitores privados V1–V4 já selados; não importa DDL ou código do predecessor. V7 usa DDL constante do V6 com mudanças **somente** no manifesto (geração5, âncora acesso geração4 e predecessor121) e CHECK de vínculo para exatamente dois pares origem SHA/geração (72/gen3 ou 102/gen4). Colunas e demais DDL permanecem idênticos.

Inputs privados:
- Base portátil c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b.
- Acesso102 GO físico 1eeaa7b600afb92460d5ae9ae3f571e996602d1fea97c916ddc54a7cc2377f4d.
- Predecessor didático121 GO físico 8a666d6ba638167a200c9397821b93df1796be920fc3bc36bf3a057b120e512b.
- Cinco novos pares autor/QA allowlisted com SHA estrito + dois pinos QA separados para C161/2026.

Modo owner-only, SHA/tamanho/stat via leitor privado, SQLite read-only/immutable/query-only, sem journal/ATTACH ou reabrir fonte, nenhum dado de aluno/chave/corpo ou resposta divulgado. Criação exclusiva 0600 em diretório privado preexistente fora de checkout, sem overwrite. Nenhum endpoint/treino/pontuação/publicação.

```sh
python -B materializar_erro_comum_v7.py \
 --base base.sqlite --acessibilidade acesso102.sqlite --anterior didatico121.sqlite \
 --par fis2-autor.json b2fbe7ba909026de7dd93393b05039472f5caf43f2d4cc3d51f5142f4640620e fis2-qa.json 2d4439f35ccc912d61de41da4df086b907762f5dcd12e63d1864798f37f1afb5 \
 --par fis3-autor.json 620e12b27ec5599ae8da62e996aa06bf19585c76349aeb03c27d1db01f880ad4 fis3-qa.json c06f439829964115e2d08fdb9ed9547188814846ae47047791cc234b3aac102c \
 --par fis4-autor.json 5a5fee7b97c0ce7c3cdd7bafc1b6f9f5ae8da59224cfd963592b3d942245c41d fis4-qa.json edae009edb7eb68d474054a6bb9e0915c04587915f60ad8e427694e0b683ffd9 \
 --par c251-autor.json 8f2e5da21f345489b9ea28e7c7c4a50a4c573ac3a8f1da24c97f7b18266aa9e4 c251-qa.json 68bf144cabbac3532a6c1f8008bef0f7eb3a2cde2a55081604c354b835f36cde \
 --par c161-autor.json 3539ae053cf5a8b24a8c5debe4545d600c149e9dfdcd8a3747ef2ff0f93bf4f5 c161-qa-didatica.json 72755cd7b076e2b0b1b637acdfe4929af7ba22d0271746022ac5abbabb86317b \
 --qa-vinculo-fisico vinculo-c161.json ddb761766bc3875f136a93f175f513d926bf7720ebe1a3f3c963cf9fa0166796 \
 --qa-acesso-fisico acesso102-qa.json 9f99c67afba5e627565b76b1a31e4a3be1a2afec43cda60df061ff08bfd85420 \
 --saida didatico176-privado.sqlite
```

Com `--somente-verificar` valida/constrói/reabre RAM sem escrever. Cinco pares + dois QA físicos exatos antes de ler arquivos; recusa fallback parcial, pair rehash arbitrário, pinos ausentes, incorrect predecessor. V4 reader revalida predecessor121 e acesso102 contra base, inclusive CAS/hashes/estado por ID. Cópia somente whitelist de colunas: 10 recebimentos,12 filhos,121 complementos,22 vínculos acesso72 e12 escopos Física, comparados por suas PKs campo a campo antes/depois; manifesto comum id/base/origem/escopo/gates iguais e campos de versão transição explícita. Nenhum antigo rehash/relabel/append.

## Novos 55

- Física2/3/4: 11+12+7, três respectivos recebimentos multi-caderno; cinco, sete e cinco filhos, mesmo caderno pode aparecer em diferentes autores/QA com IDs disjuntos, não colapsar por caderno. D1/ling-nat e fonte própria; 13 checks Física2/3 e 14 Física4 (disjuncao35Fisica). QA de erro comum apenas, 28 visuais integrais e duas parciais suficientes novas; uma ressalva nova. Mantém os escopos antigos; total Física42 (39 integrais no recorte, 3 parciais suficientes, 3 ressalvas; elegibilidade integral nunca atestada). Perfis não confundidos. Física5 e Química excluídos.
- C251/2025: 13 QA3, principal/principal explícito, ID/caderno/ano próprios, 14 checks, antiga disjunção 45/57/87/121 verificada.
- C161/2026: 12, extra/reaplicação explícito, QA didática original **condicional** permanece historicamente ligada ao recebimento, sem fingir que condição já existia na data. Exige o parecer físico de vínculo separado ddb761… e QA físico acesso102 9f99…; ambos hashes e seu escopo/resultados/conferências e zero gates validados, 117 controles de vínculo, confirmação predecessor121 unchanged. Novo vínculo somente post-CAS Q08/Q10 (digests de campo/estrutura), nunca versão HOLD original, sem original texto. Os dois pinos de prova física permanecem explicitamente no resultado externo e documentação, não substituem QA didática/autor do recebimento nem autor/QA de transcrição da tabela. Novo access origin geração4 SHA102 para 12; 22 antigos acesso72 geração3 inalterados, checked against preserved access102. Cada vínculo inclui ID, tipo, versão, payload/preimage SHA, pinos de autor/QA, parecer/escopo, asset+bytes+página; não renderiza nem atesta acessibilidade.

15 receipts,31 child lots,22 cadernos distintos,176 IDs distintos, 34 vínculos (22+12),42 scope. FK e contagem por filho/pai, partições, SHA de cada texto, todos gates0; interseção exata com acesso102=34, união244 (102+176−34), não 278 e não novas questões. Base e leitor V4 ainda inalterados.

## Evidência

30/30 fixtures RAM (16 V6 antigos +14 V7 delta). Testes incluem schema explicit origin pair, old link relabel mesmo com hash válido, current access sibling digest, preservação old121/escopos/child count, PK cross-caderno, partial promotion, binding ausente/wrong/pendente/predecessor e GO físico errado, perfil QA Física4 obrigatório 14º controle e cross-child. Fixtures puramente sintéticas; vínculo/QA original são verificados fisicamente no smoke, não fabricados por mock. RAM real reconstruído das fontes autorizadas existentes e reaberto: 176/176, 121 predecessores idênticos, 55 novos, FK0, integrity_check ok, digests/gates0, links3×22 e4×12, scopes39/3/3, interseção34/união244. 323584B SHA `b485b77d3f1b9a7ad86fb1d4ee72bd340a6533f37884c248033da6fc66c8d29c` na ordem de construção definida. Sem arquivo escrito pelo autor (ambiente read-only); QA física/0600/Library pela raiz. Nenhuma autorização de produção.
