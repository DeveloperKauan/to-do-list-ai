# Complementos editoriais privados do banco unificado v1

Os dois materializadores deste diretório geram SQLite complementares, em armazenamento privado, para a cópia portátil v1 já entregue ao operador. Eles não substituem nem alteram o banco original, não abrem fontes de prova na internet e não integram uma API ou a interface do aluno.

- `materializar_acessibilidade.py`: 47 representações aprovadas em QA editorial restrita, das quais 42 transcrições estruturadas (14 Provão e 28 Enem) e cinco descrições visuais parciais da Fuvest. Mantém o recorte original e não declara acessibilidade integral. A evidência vincula o item exato, a fonte, o recorte, preimagem, payload e parecer; a versão é explícita.
- `materializar_erro_comum.py`: complementos didáticos autorais para 45 questões do Provão em três lotes de quinze. Mantém os campos originais nulos e as soluções existentes intactas; cada novo texto tem hash e parecer, e os rótulos de aplicação/extra da ocorrência e reaplicação da fonte permanecem distintos.

Prepare os pinos privados exatos de autor/QA e informe o SHA-256 da base, conforme as instruções do operador. Use `--help` para os argumentos. A geração de arquivo é exclusiva, com pasta privada e modo 0600; sem `--output` (acessibilidade) ou com `--somente-verificar` (erro comum), a verificação ocorre em memória. Use apenas os pares expressamente aceitos na versão de cada script. Um lote adicional exige novos pinos e revisão do manifesto; não aceite um hash calculado unilateralmente como autorização.

O código inclui checagens de vínculo por ID, variante/ocorrência, preimagens, hashes, cardinalidade, integridade, ausência de BLOBs e gates. O artefato de acessibilidade preserva a distinção entre transcrição, notação visual conferida e descrição parcial. O erro comum é apoio autoral, não correção ou chave. Não publicar banco ou complementos no GitHub, não colocar em front-end público e não usar como autorização de cobrança, pontuação, treino ou coleta de dados. A existência de QA editorial não equivale a QA humana, direitos independentes, folha definitiva ou conformidade de acessibilidade.

Nenhum item novo foi incorporado à contagem de 4.502 posições do banco original; são melhorias complementares privadas. A leitura do site, a sincronização, a validação humana e o uso por alunos continuam tarefas separadas.

## Verificações do código

Em diretório isolado com os scripts e testes:

```sh
PREPARA_SIDECAR_SCRIPT=./materializar_acessibilidade.py python -B test_sidecar_guards.py
python -B -m unittest -q test_materializar_erro_comum
```

As fixtures são sintéticas. Verificações contra os pinos e o banco reais ocorreram apenas na custódia privada, sem logs de conteúdo. Artefatos complementares selados: acessibilidade 204.800 B, SHA-256 `29b38e7e1cc895a4e9a82b5ecf9f207889754af859cd6fce301cb4f49a7bcb09`; erro comum 86.016 B, SHA-256 `691fad663c05adab285ae98e6227108dc37a5d84a2fcdbeb829404eb68c2f46a`. Tamanho/hash físico podem variar após uma reconstrução em outra versão de SQLite; valide novamente a custódia e as linhas por digest.

## Segunda geração dos complementos (26/12)

- Acessibilidade: 57 representações, 52 transcrições e 5 descrições visuais parciais; acrescenta 10 do C161/2024 (9 originais e uma descrição visual corrigida por CAS e QA independente, sem alterar o restante). Requer o sidecar anterior selado, verifica todas as linhas antigas e registra geração 2. Uma tabela textual de 2×5 e normalizações visuais são tipos explícitos; não as confundir com integral concordância na camada PDF ou atestado de leitor de tela. Arquivo privado 249.856 bytes, SHA-256 `0e5dc0ccfb62edb862bfbbb8f955392b5c298e355e7dc5cf206c02f5a5a814aa`. Versão do materializador V5, 5 testes sintéticos e 12 contraprovas independentes; 508 controles físicos QA, zero flags.
- Erro comum: 57 complementos (45 preservados e 12 C261/2024). Veja `ERRO-COMUM.md` para a extensão V4. Arquivo privado 106.496 bytes, SHA-256 `835782666a7efa0bb370cbae5bd75c30ab9ba4c449d9608d9d65d9cc0a06a09f`. Sem alterar a base ou o arquivo anterior.

Os pinos do leitor são por geração; não misture conjuntos. O leitor publicado para v1 permanece estritamente vinculado aos dois arquivos v1. Integração de v2 exige revisão separada do novo contrato.

## Terceira geração de representações (26/12)

72 representações (67 transcrições e 5 descrições visuais parciais), das quais 24 Provão, 43 Enem e 5 Fuvest. O lote 4 de Enem acrescenta 15 transcrições conferidas visualmente e em QA independente. O materializador V6 conserva as 57 anteriores integralmente, exige os cinco lotes e o predecessor exato para a nova geração. O arquivo privado de 290.816 bytes tem SHA `7632bf0671be03953ad1fe0946ed45de725e184a3c7160639ff9f939b13d7549`, 565 controles físicos QA, 6 testes sintéticos e 10 testes de guarda independentes. Todas as 72 posições retidas na triagem de ENEM permaneceram intocadas. Nenhuma alteração na quantidade de questões da base, nenhuma declaração de acesso integral ou autorização de uso público. O leitor v2 ainda é vinculado ao par de arquivos da segunda geração.

## Quarta geração de representações (26/12)

102 representações privadas: 97 transcrições e cinco descrições visuais parciais, 39 Provão/58 Enem/5 Fuvest. Acrescenta 15 do Provão C161/2026 e 15 do Enem lote 5. Em C161/2026, 13 originais têm GO e duas descrições só têm GO após CAS literal de QA (Q08 e Q10); não aceitar as pós-imagens antigas. O materializador V7 exige sete lotes, predecessor72 selado e preserva 221 registros anteriores; saída privada 401.408 bytes SHA `1eeaa7b600afb92460d5ae9ae3f571e996602d1fea97c916ddc54a7cc2377f4d`. QA independente 1.024 controles e 16 guardas, 9 testes sintéticos físicos da raiz. Não confundir a presença de tabela ou normalizações visuais com acessibilidade integral. O novo complemento didático de 121 usa schema V2 multi-caderno, documentado em `ERRO-COMUM-SCHEMA-v2.md`; vínculos de acesso72 provêm do arquivo histórico selado e a nova geração preserva as linhas originais. O leitor de cada geração precisa de seus próprios hashes.

## Quinta geração de representações (26/12)

131 representações: 126 transcrições e 5 descrições visuais parciais; 51 Provão, 75 Enem, 5 Fuvest. Acrescenta 12 de C251/2025 e 17 dos lotes 6/7 de Enem. O materializador V8 exige os dez lotes e predecessor102 exato, conserva todas as 313 linhas anteriores (sete lotes e representações/evidências/pareceres) e valida os novos formatos por ocorrência. A Q09 de C251/2025 conserva inspeção focal de fórmulas, não atesta conteúdo integral; as inserções visuais ficam distintas da camada textual nativa. As 214 posições Enem retidas na triagem cumulativa não são itens liberados; 71 foram retidas por metadados sem inspeção visual. Arquivo privado 524.288 B SHA `f05420e04f752f8564a78d852d1617d4beee4425b702b851fa2b15bf49583639`; 12 sintéticos da raiz, 20 contraprovas independentes, 131 verificações físicas. Base e gerações anteriores preservadas, zero ativação. Não confundir representação editorial com acessibilidade integral.
