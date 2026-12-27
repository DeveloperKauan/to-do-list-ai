# Leitor offline de complementos privados — V6

Módulo aditivo `consulta_complementos_privados_v6.py`. Leitura local privada, sem alteração da base, dos sidecars, de leitores V1–V5 ou de suas interfaces. Não é endpoint, API de produção, autorização, upload, treino, score, publicação ou acessibilidade atestada. Operador local confiável; não isola outro processo da mesma UID.

## Arquivos físicos exatos

- Base portátil unificada: `c55f1a9e13ace394f10f3d8a6af801286eb44c1c409a2a0e7abee140882b018b` (416501760 B).
- Sidecar acesso158 geração 6: `aa8d233df92eb0075c5c6dd2e5bc0a0ad2711d914b798ef77a830ac20c27f252` (634880 B), QA física GO independente `a4259003e6b176927c10784dc7c6106a75c51468651c3923eabdc518069fc01d`.
- Sidecar didático228 geração 6, schema v3: `f1ee9d3840d3b2b9e1dc035202a5a22585d4de28d45a149105fbc6f370f11c6a` (438272 B), QA física GO independente `493e9e3cda017e2527f0db50ed760469649f2bae6a411076da67aa605e124400`.
- Plano metadados didático228 SHA `01871df44334ea3d3f2de486b554bbf8d86ec4fe12f66ae1bd344e2018bbd030`.
- Ambos predecessores exatos, acesso131 SHA f05420e04f752f8564a78d852d1617d4beee4425b702b851fa2b15bf49583639 e didático176 SHA b485b77d3f1b9a7ad86fb1d4ee72bd340a6533f37884c248033da6fc66c8d29c. Sua imutabilidade foi previamente verificada nas materializações e pareceres físicos. O leitor não abre predecessores para servir V6; revalida pinos atuais, manifestos e joins físicos/semânticos. V1–V5 abrem somente os pares anteriores respectivos.

Reutiliza guardas V1: caminhos absolutos, pasta e arquivo privados do mesmo dono, sem symlink, hardlink, journal, checkout; SHA e tamanho exatos, stamp antes/depois, `mode=ro&immutable=1`, query_only, trusted_schema=OFF, sem SQL arbitrária do chamador, sem ATTACH ou exportação. Valida schema esperado, contagens, fingerprint de IDs, gates e integridade, recibo/filho/QA, fonte, estado, preimage, payload, recorte e SHA, versão/ID. Nenhum score ou dado de gabarito apresentado.

## Uso local

```python
from consulta_complementos_privados_v6 import (
  abrir_complementos_privados, MODO_V6, BASE_SHA, ACESS_SHA_V6, ERRO_SHA_V6
)

with abrir_complementos_privados(base_privada, acesso158, didatico228,
    modo=MODO_V6, base_sha256=BASE_SHA,
    acessibilidade_sha256=ACESS_SHA_V6, erros_comuns_sha256=ERRO_SHA_V6) as leitor:
    resumo = leitor.resumo()
    estado = leitor.estado(id_exato)
    # Somente por leitura editorial explícita, privada e local:
    representacao = leitor.ler_representacao(id_exato, versao=1)
    complemento = leitor.ler_erro_comum(id_exato)
```

Resumo e estado: apenas metadados, sem locadores, chaves, corpos, imagens, respostas ou PII. As leituras explícitas retornam exclusivamente representação proposta ou texto de erro comum autorizado do sidecar (não misturar com base, questão oficial, correção ou score). Não imprimir payload em logs/chat/manifestações públicas. Versão 1 inteira, bool recusado; IDs desconhecidos, reserva/HOLD, pino incorreto, gate aberto, par misturado ou forma inválida retornam indisponível; nenhuma recuperação alternativa. Alteração de arquivo/stamp invalida leitura.

## Escopo e semântica

- Access158: 153 transcrições propostas e cinco descrições visuais parciais; 78 Provão/75 Enem/5 Fuvest. 27 novos de Provão somente nos IDs pinados C012/2023 (14) e C151/2025 (13). Formas novas estritas: C012 Q01 fórmula inline literal com contexto nativo após remover somente o símbolo aprovado e 12 rótulos da figura; Q08 lista três itens; Q09 tabela 2x2 mais cinco opções visual-only com ausência nativa comprovada; Q15 figura cinco rótulos. C151 Q06 gráfico e tabela nativa 2x4, Q13 gráfico e tabela literal-visual 2x7 com cabeçalhos ausentes no nativo e serialização literal da tabela (linhas LF e células separadas por barra); outros escopos de QA mantidos. 24 normalizações e 7 inserções literais novas, correspondência de campos/posição/forma/ausência SQL por boolean; não inventar dados de áreas sem texto. O novo lote tem inspeção recorte integral, não acessibilidade integral. C251/2025 Q09 QA focal anterior segue focal; C251 Q11, C012 Q18 e C151 excluídos não ganham transcrição. Não transformar representação gráfica em opções textuais nativas nem alterar flags base.
- Didático228: 176 anteriores +52, seis novos recibos e 36 filhos (total21/67/22 cadernos). Disciplina, edição, dia/variante e fonte própria verificados por ID. QA da redação do erro comum, não questão; preimage SQL NULL e QA independente questão base=0 nos novos52. Nenhuma aplicação à base.
- Física: 45 escopos (42 recorte integral, 3 parcial suficiente, 3 ressalvas anteriores). Nova tabela didática49: 48 recorte integral e 1 parcial, 1 ressalva. Preserva Química C111/2024 Q35 parcial comando/opções e diagrama abstido, Geo C012/2023 Q22 ressalva; Biologia escopo conceitual por item; Geografia/Filo/Socio QA de inspeção em agregado por lote, não inventar exame individual. Todos elegibilidade integral=0. `estado.escopo_redacao_erro_comum` retorna apenas o escopo, ou null quando não existe registro específico, sem afirmar ausência de QA. Leitura erro fornece escopo específico quando aplicável.
- 34 vínculos formais históricos: 22 gen3 acesso72 +12 gen4 acesso102, exatos, sem rotular como 158. Manifesto didático preserva origem formal gen4 separada de comparação contemporânea gen5 access131, não alterar para 158. O atual acesso158 conserva SHA/QA/payload/asset das ligações originais; nenhum vínculo novo. Coexistências sem vínculo formal 39 =12 C251/2025 históricas +27 C012/C151 novas representações convivendo com erro didático antigo independente. Estado e leitura de erro (nessas coexistências) explicitam o fato, jamais fabricando provenance. Conjunto de IDs calculado: interseção73 (=34+39), união313. 386 complementos não são 386 questões novas; os 27 novos access não elevam união131/228 anterior. Nenhuma liberação, QA humana, direito independente, folha definitiva, score, treino, publicação ou acessibilidade integral.

## Testes

```sh
python -B -m unittest test_consulta_complementos_privados test_consulta_complementos_privados_v2 test_consulta_complementos_privados_v3 test_consulta_complementos_privados_v4 test_consulta_complementos_privados_v5 test_consulta_complementos_privados_v6
```

109/109 sintéticos RAM (91 anteriores +18 novos) passaram, incluindo 27 formas, fórmula nativa/contexto, ordem/lista/tabela literal, QA wrong/no fallback, coexistência sem vínculo, escopos parcial/ressalva/disciplina/Física, recheck pós-leitura, identidade do par e versões anteriores. Smoke físico GO: 158 representações e 228 complementos lidos em privado (somente boolean/contagens), 313/313 estados, 73 overlap/34 links/39 coexist, 45+49 escopos, 27 novas coexistências corretas, gates0. V1–V5 delegados: 92/114/159/201/261 IDs exatos; três misturas recusadas, bool e ID desconhecido indisponíveis. Nenhuma modificação física ou publicação por este leitor.
