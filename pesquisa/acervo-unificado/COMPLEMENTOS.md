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
