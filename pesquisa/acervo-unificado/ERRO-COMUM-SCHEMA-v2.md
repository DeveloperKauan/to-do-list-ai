# Sidecar didático privado — V6, esquema V2, geração 121

Arquivo novo, não atualizar/ALTER/append/overwrite nenhum banco ou sidecar anterior. Requer os módulos revisados `materializar_erro_comum_v5.py`, `consulta_complementos_privados.py`, `consulta_complementos_privados_v2.py` e `consulta_complementos_privados_v3.py` ao lado. V6 importa guardas/DDL fixo e validadores desses arquivos, não DDL de um banco anterior.

Entradas explicitamente seladas: base portátil c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b (416501760B), acesso geração3 7632bf0671be03953ad1fe0946ed45de725e184a3c7160639ff9f939b13d7549 (290816B), didático anterior87 f72537f3d4f413eb2b1b380bd448ec5b9330e23e719e6139ccfd53f17e07e054 (135168B), quatro pares novos JSON autor/QA. Leitura privada owner-only, SHA+size+stat, immutable/query-only/no journal, sem ATTACH, sem reabrir PDF ou consultar chave. Arquivo novo 0600 exclusivo em diretório owner-only fora de checkout real; stdout apenas metadados de resultado/erro. Não HTTP, auth, acessibilidade, nota, score ou release.

## Invocação

```sh
python -B materializar_erro_comum_v6.py \
 --base base.sqlite --acessibilidade acesso72.sqlite --anterior didatico87.sqlite \
 --par autor161.json 94f93c65e8cdeee844189910c6a861d49aeb63ef29d0d29bbeac8f02e4f7aa0c qa161.json 9d8344b28a634b308f35fe0135a15122d757ae6a87ea73cf7b592f502bc8d788 \
 --par autor251.json d06e12f190be2cad908f4974baf4c8281cc1b80577f5d2fdb854b64aa55541b1 qa251.json 7fd21fac62f7d0e393d08506bac6c7570ed731d7cb2e5e7127d0e5b2f069a0dd \
 --par autor351.json 8909188f8af75ccadc324d70cf7b5e0b528286d85b9bd06cec3f5aee1b708a8c qa351.json 99f2a8e5629f2e60830e22bb17e490149414bfa114b3a32a9057ca01c8302e81 \
 --par autor-fisica.json 84dfecfdb37a7d55a6256d5845d872436bc5af0649d5cb1bdfbc186a3689cb7e qa-fisica.json e57dbc609f70586dd7c280767a466187772a3f582f3a42c3b78baad6e8de1cfa \
 --saida didatico121-privado.sqlite
```

Use `--somente-verificar` em vez de `--saida` para construir e validar em RAM sem escrever. Necessita os quatro novos pares exatos, allowlist/cardinalidade/dedupe antes de ler pinos. Não reentrada dos seis antigos: predecessor físico selado foi QA GO, leitor V3 revalida integralmente seus 87 CAS e as 72 representações contra a mesma base, então cópia de colunas whitelist em DDL novo. Antes de transferir, DDL/schema antigos comparados ao V5 fixo. Depois, manifesto comum (mudança explícita de versão + campos predecessor/geração), todas colunas/linhas dos seis lotes e 87 complementos originais são comparados por chave própria. Não lê DDL externo como código; nenhum raw original/BLOB/solução/chave copiado.

## Esquema V2 necessário

A Física multi-caderno tem **um** par autor/QA e **três** cadernos. Repetir em V1 (autor PK/QA unique) exigiria inventar pin ou caderno; proibido. V2:
- `manifesto` schema `prepara-erro-comum-privado-sidecar-v2`, geração4, predecessor87, acesso de origem72 geração3, mesmos gates zero.
- `recebimento` 10 pares autor/QA únicos (6 antigos, 3 Math, 1 Physics) e soma total por pai.
- `lote` 12 child lotes, FK ao par autor/QA/schema, PK autor/QA/caderno. Seis antigos preservados, três Math, três filhos Física por caderno. `complemento_erro_comum` usa DDL fixo idêntico ao V5 e mantém FK composto; 121 IDs únicos, cada lote count e cada recebimento sum verificados.
- `vinculo_acessibilidade` 22 linhas únicas, um ID de erro por representação textual QA anterior, SHA do sidecar de origem 72 e geração3, tipo/versão, digest payload/preimage, autor/QA/parecer/escopo, hash do mesmo asset, bytes/página. Acessibilidade é evidência distinta da redação didática; não alterar sua proposta ou fonte. Caso o futuro leitor use acesso maior, recalcular interseção e confirmar o mesmo vínculo exato preservado (não presumir 22). Não guardar payload, estrutura de transcrição ou preimage brutos.
- `escopo_fisica` 12 linhas; escopo exclusivo redação erro comum, 11 inspeções recorte integral e uma parcial suficiente (C301/2024 Q28). Duas ressalvas da questão anterior mantidas (C211/2024 Q28 e C301/2024 Q31), por ID/enum booleano, sem copiar observação ou conteúdo. Nenhuma atestação de elegibilidade integral, folha definitiva, acessibilidade, direitos ou resolução publicada.

Math22 autor/QA com 18 checks por linha (C161 Q11 e C351 Q15 não incluídas), fonte própria e aplicação exata; Q16 usa somente payload corrigido já no acesso72. Física12 QA schema multi-caderno, 13 checks por item, 3 cadernos próprios D1 Física, seis fontes metadata-only, sem afirmar revalidação física de PDF ou folha. O lote Física2 posterior não incluído. Gates QA humana/direitos/folha definitiva/treino/score/publicação/applicado base sempre 0 e CHECK NOT NULL. SHA e CAS raw preimage SQL NULL verificados, sem retornar resposta ou opções.

## Evidência

16/16 testes sintéticos RAM V6 (`python -B -m unittest -v test_materializar_erro_comum_v6`), com três cadernos dentro de um par, FK cross-caderno, parent/child total adversarial, troca vínculo/ID mantendo total, digest sibling, old row reseal drift, zero gates, visual parcial e ressalva, QA metadata e child ID cruzados, no-read pré-allowlist. Fixture de teste do perfil Física usa mock local dos validadores raw CAS para focar apenas schema/QA/per-child; **smoke real** exerce raw CAS e todos os pinos exatos.

RAM real 121/121, 10 recebimentos, 12 lotes, 87 predecessores iguais campo a campo, 34 novos, vínculo22/escopo12, FK0/integrity OK, readback pós-serialize, SHA `8a666d6ba638167a200c9397821b93df1796be920fc3bc36bf3a057b120e512b`, 225280 bytes. Interseção real com acesso72 =22, união171 (72+121−22), não 193 e não 34 questões novas. Acesso72 e erro87 originais eram disjuntos; só 12 IDs distintos a mais na união. Todos gates zero, nenhuma alteração de base ou leitor, não publicação. O smoke RAM não escreveu arquivo por ambiente read-only; validação física de novo arquivo 0600/no overwrite fica para o operador.
