# Leitor offline de complementos editoriais privados

Módulo add-only, independente do leitor original `consulta_privada.py`. Não altera a base, seu índice/flags, o leitor original, a interface do aluno, a hospedagem ou treino. Não cria ou mescla arquivos. Não é API, autenticação/autorização de usuário, comprovação de acessibilidade, direito, gabarito definitivo ou liberação.

Três arquivos privados selados, abertos separadamente em SQLite URI `mode=ro&immutable=1`, `query_only=ON`, `trusted_schema=OFF`, sem ATTACH. Todos os caminhos explícitos, absolutos canônicos, regulares/owner-only, diretório owner-only, sem hardlink, symlink, checkout real ou sidecars WAL/SHM/journal. Digest e tamanho completos são exigidos **por pins independentes fixos no código**, não pelo valor autoafirmado pelo operador. Stat antes/depois e nas chamadas individuais; não isola processo hostil do mesmo UID. Nenhum escrito, endpoint, PII, logging de payload, publicação.

| Artefato | SHA-256 | Bytes |
| --- | --- | ---: |
| Base portátil v1 | `c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b` | 416501760 |
| Sidecar acessibilidade v1 | `29b38e7e1cc895a4e9a82b5ecf9f207889754af859cd6fce301cb4f49a7bcb09` | 204800 |
| Sidecar erro comum v1 | `691fad663c05adab285ae98e6227108dc37a5d84a2fcdbeb829404eb68c2f46a` | 86016 |

Nova versão, mesmo que válida, exige revisão explícita dos novos pins; não há latest automático, downgrade, fallback para base ou outro caderno/idioma/ocorrência. Os sidecars não substituem a base e não aumentam a contagem de questões.

## Contrato

```python
from pathlib import Path
from consulta_complementos_privados import (
    abrir_complementos_privados, MODO, BASE_SHA, ACESS_SHA, ERRO_SHA
)
# Caminhos de exemplo, escolhidos pelo operador em diretório privado.
with abrir_complementos_privados(
    Path("/diretorio-privado/base.sqlite"),
    Path("/diretorio-privado/acessibilidade.sqlite"),
    Path("/diretorio-privado/erro-comum.sqlite"),
    modo=MODO,
    base_sha256=BASE_SHA,
    acessibilidade_sha256=ACESS_SHA,
    erros_comuns_sha256=ERRO_SHA,
) as leitor:
    resumo = leitor.resumo()                 # somente contagens e gates
    meta = leitor.estado("id-documental")    # somente presença + classe/versão
    # Acionamentos explícitos do operador editorial; não imprimir/logar.
    transcricao_ou_descricao = leitor.ler_representacao("id-documental", versao=1)
    erro = leitor.ler_erro_comum("id-documental")
```

Abertura exige a validação integral das 47 representações +45 complementos, commits/digests per-ID e lotes QA explicitamente selados. Os sidecars têm tabelas esperadas, FK/quick_check, joins por ID/tipo/versão, **uma** evidência/parecer por representação, contagem por lote, autor e QA pin, versão única 1, digest de payload e pré-imagem. Cada leitura explícita revalida o ID com a fonte e o stat. Os 92 IDs distintos nesta geração são complementos de ocorrências preexistentes, não 92 questões novas. `estado` não lê payload, só classificação do sidecar previamente validado. Ausência, HOLD, reserva, exclusão, versão diferente, mudança de arquivo, ligação inválida ou restrição retornam uniformemente `{"situacao":"indisponivel"}` no comando por ID; abertura inviável retorna erro genérico sem caminho/linha. `resumo` depois de fechar ou mudança de arquivo retorna erro genérico. Sem listar corpo em massa.

### Leituras e limites

- **Transcrição privada proposta** (14 Provão, 28 Enem). `payload` exclusivamente a estrutura aprovada, distinta do raster original; base continua com flags originais e recorte. No Provão verifica texto auxiliar/pacote por hash e bytes, alternativas/alt SQL NULL, asset próprio/rect/hash, fonte e folha próprias; no Enem verifica enunciado/alternativas SQL NULL, contexto vazio, hash do alt e asset/rect, par exato e folha byte-exata conforme pré-imagem, sem declarar prova byte-exata quando não era. QA antiga do material não substitui QA da transcrição proposta. Não atesta leitor de tela ou acessibilidade integral.
- **Descrição visual parcial** (5 Fuvest 2018). Mantém `contexto_acessivel_pendente_base=1`; não cria alternativas textuais, substituição da figura, ou transcrição integral. As descrições das cinco alternativas gráficas (quando presentes) têm rótulo/ordinal e hash do body anterior preservados; para figuras parciais sem propostas gráficas, lista vazia. Confere asset ligado à questão, fonte, crop, alt anterior, QA/escopo. Sem alegar folha ou nota definitiva.
- **Erro comum complementar privado** (45 Provão; C012/C151/C361). Método separado da resolução e das dicas. Base `tem_erro_comum=0`, raw `erro_comum IS NULL`; hashes completos do texto/resolução/pacote/asset, prova/folha, ID/caderno/página, revisão e estado base. C361 extra e reaplicação mantidas como rótulos distintos. Novo erro tem digest e QA da redação; não aplica CAS fisicamente, não sincroniza base, não altera pontuação. É para revisão editorial, não para mostrar automaticamente antes de resolução.

Em nenhuma saída há campo de resposta correta, gabarito, score, PII de aluno, URI de arquivo, BLOB, resolução ou texto original da base. A representação contém conteúdo de **proposta** conferida; mantê-la privada. Campos de status separam QA restrita à proposta, QA humana/direitos/folha/treino/pontuação/publicação sempre falsos. UDF SHA recebe temporariamente respectivos conteúdos/bytes em memória para verificar digest; SELECT retorna somente digest/metadados de pré-imagem, não o conteúdo bruto. A sessão editorial não deve usar o retorno como evidência de aprovação de leitura de tela.

## Testes

`python -B -m unittest -v test_consulta_complementos_privados` — 30/30 fixtures 100% sintéticas em RAM. Casos: três slots/payloads e suas diferenças; pré-imagens NULL vs texto, asset/par/contexto/QA/chave/versão; baselines visuais, digest adulterado e re-selado com campo proibido, versões bool/unknown, restrição/HOLD e gates, duplicata de parecer/evidência, SHA externo incorreto antes de abrir, classe/etapa separadas, mudança de arquivo e fechamento. Sem copiar questões ou PII nos testes.

Smoke nos **arquivos privados físicos selados**: abertura com três hashes completos, 47/47 representações, 45/45 erros comuns, 92/92 estados sem payload, 47 = 42 transcrições propostas + 5 descrições parciais. Nenhuma sobreposição entre os 45 e 47 nesta geração; zero gates, 4.502 nominais na base continuam intactos. Também versão incorreta/booleana, ID desconhecido e leitura de tipo diferente indisponíveis. Resultados somente contagem/booleanos, nenhum payload exibido. Não é QA humana nem homologação de aplicação, acessibilidade, hospedagem ou produção.
