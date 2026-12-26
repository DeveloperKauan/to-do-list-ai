# Custódia offline de PDFs do Provão (2023–2024)

Ferramenta experimental de pesquisa, não importador para a interface pública, catálogo
de treino ou correção. A base documental existente permanece a autoridade para IDs,
edição, série, aplicação, variante, código, página de início e exclusões. Uma referência,
um cabeçalho encontrado ou um retângulo confirmado nunca vira "questão completa".
Nenhum dado de notas/estudantes é utilizado.

## Pré-condições

- Python com PyMuPDF (testado com 1.26.6); offline, sem OCR, chamadas de serviços ou JavaScript.
- Um único par por execução, obtido na biblioteca autorizada do titular: PDF de prova
  e PDF de sua própria folha. Conferir manualmente o cabeçalho da prova e o da folha,
  edição, série, aplicação, dia, variante/código e correspondência documental; arquivo
  com nome parecido não é prova. Se houver divergência ou falta de fonte, não importar.
- Atestação em recibo JSON fechado. Calcular SHA-256 dos **bytes efetivamente obtidos**
  da base, prova e folha; checksum de metadata do Drive não comprova leitura de bytes.
  Não converter/recompactar PDF para fabricar equivalência; PDF reparado/cifrado é retido.
- Consultar os registros nominais já existentes antes de declarar as reservas conhecidas.
  Reservas visuais/editoriais, de segurança, de direitos, de música e anulação permanecem
  intocadas. Ausência de registro nominal não significa ausência dessas restrições.
- Toda saída é privada, fora de checkout Git real e de diretório de publicação.
  O CLI exige caminho absoluto canônico, diretório POSIX preexistente do próprio
  UID/EUID com modo 0700 e arquivo novo exclusivo (0600), escrito por dir_fd sem
  seguir links. Sondagem local offline de Git nos ancestrais (rev-parse) rejeita
  repositório real mesmo se um marcador inválido estiver em um filho. Marcador
  sozinho não comprova que existe checkout; qualquer falha da sonda que não seja
  explicitamente "not a git repository" impede a escrita. Nada é modificado no Git.
  Entradas precisam ser arquivos regulares, sem links simbólicos em componentes
  e sem FIFO; tamanho/conservação do arquivo conferidos antes/depois da leitura.
  Reutilizar uma saída exige novo nome; não há sobrescrita ou publicação automática.
  Não colar o inventário privado em issues, previews ou logs externos.

## Recibo

Campos exatos (os hashes precisam ser calculados; exemplo esquemático, não usar
marcadores literalmente):

    {
      "schema": "prepara.provao.par-pdf.v1",
      "caderno_id": "<ID exato na base de consulta>",
      "base_sha256": "<SHA256 dos bytes da base>",
      "prova_sha256": "<SHA256 dos bytes da própria prova>",
      "folha_sha256": "<SHA256 dos bytes da própria folha>",
      "origem": "titular_fornecida",
      "identidade_par": "conferida_documentalmente",
      "natureza_folha": "nao_confirmada",
      "reservas_conhecidas": []
    }

Natureza possível: nao_confirmada, preliminar ou definitiva_documentada. O valor é
uma atestação de custódia externa, não decisão computada pelo módulo; mesmo definitiva
não habilita nota. Lista de reservas conhecida contém objetos fechados
{"posicao": <inteiro físico da referência>, "motivo": "<enum de reserva>"}.
Não incluir exclusões que já estão na base (não são referências).
A lista deve ser informada, mesmo vazia após conferência. Não registrar dados pessoais.
A chave de aplicação de 2023 usa primeira/segunda no ID, sem renomear
principal/reaplicacao na metadata.

## Primeira execução

Em checkout autorizado, com os caminhos ajustados para o diretório privado:

    python pesquisa/provao_pdf_custodia.py \
      --base bases/provao-paulista/2024-v1-consulta.json \
      --prova /pasta-privada/prova.pdf --folha /pasta-privada/folha.pdf \
      --recibo /pasta-privada/par.json --saida /pasta-privada/inventario.json

O inventário tem digests, identidade composta, a geometria de cada página, todas
as referências na ordem física, grupos de contexto e exclusões (sem reclassificar
cautela editorial como anulação). Cada página é 1-based no PDF, não a numeração
impressa. Cada retângulo [x0,y0,x1,y1] usa pontos PDF no CropBox local não rotacionado
do PyMuPDF, origem no topo esquerdo, com rotação, CropBox, MediaBox e frame registrados.
Não converter coordenadas de uma screenshot rotacionada ou de outro PDF sem reprojetar
e verificar. O SHA dos bytes da prova/folha prende os locadores à versão analisada.

Detector auxiliar usa exclusivamente linhas isoladas do texto nativo com "QUESTÃO N";
não lê letra da folha, não interpreta item, não infere área, limites do enunciado,
resposta ou chave. Uma linha pode ser falsa coincidência: candidato_na_pagina,
pagina_divergente, ambiguo ou ausente. Não usa OCR, não rasteriza nem mede completude.
Ausência de imagem listada no PDF não demonstra ausência de figura vetorial/escaneada.
Reservas conhecidas não recebem candidatos, e excluídas não recebem referência.
Mesmo uma posição com candidato único exige inspeção manual.

## Revisão local de locadores (sem exportar recortes)

Abrir os PDFs autorizados no visualizador local, conferir o item/posição e todos
os seus componentes de forma manual, incluindo contexto compartilhado,
figuras e eventual continuação. Não montar um novo PDF, não extrair figura
ou partitura, não salvar texto do enunciado/dicas/chave. Em vez disso registrar
retângulos originais ordenados: papel questao, contexto (com grupo_id exato) ou figura.
Nenhum retângulo é inferido automaticamente do cabeçalho. Verificar início físico
e limites; uma referência que depende de contexto terá locador do grupo no início
documentado, sem confundi-lo com outra questão. Se precisar rever a posição no futuro,
abrir a mesma versão pelo hash e ir à página/retângulo, sem reconstruir a prova.

A folha é inspecionada manualmente apenas para localizar a linha correspondente
na sua própria versão; o arquivo de saída contém exclusivamente um locador geométrico,
não a letra ou o conteúdo. Se linha/figura/contexto não foi confirmado, não atestar.

Arquivo de revisão fechado, um item por ID exato. O inventario_sha256 é o digest
emitido pelo inventário original; não confundir com SHA dos bytes JSON no disco.
A ferramenta sempre refaz inventário a partir dos bytes de entrada, verificando
o recibo e a pré-imagem, antes de associar a revisão. Digest é integridade, não
assinatura de autor ou prova de autenticidade. Um inventário arbitrário recebido
de outra fonte não é input ao CLI.

    {
      "schema": "prepara.provao.localizadores-revisados.v1",
      "inventario_sha256": "<digest do inventário não revisado>",
      "itens": [
        {
          "id": "<ID nominal>",
          "decisao": "reserva",
          "motivo": "musica_ou_duvida"
        },
        {
          "id": "<outro ID nominal>",
          "decisao": "localizadores_confirmados",
          "musica": "ausencia_confirmada",
          "seguranca": "sem_reserva_confirmada",
          "leitura": "texto_conferido",
          "visual": "sem_figura_confirmada",
          "recortes_prova": [
            {"papel": "questao", "pagina": 3, "retangulo": [20, 30, 180, 140]}
          ],
          "linha_folha": {"pagina": 1, "retangulo": [10, 20, 80, 30]}
        }
      ]
    }

O exemplo usa coordenadas fictícias, somente para explicar o formato. Não é justificativa
para confirmar nenhuma questão real. Se figura presente, usar visual=figura_presente
e registrar seu locador de papel figura. Se houver contexto, informar
{"papel":"contexto","grupo_id":"<ID exato>","pagina":3,"retangulo":[20,30,180,140]}.
Retângulo exato (página e coordenadas numéricas) de papel questao não pode pertencer
a dois IDs distintos, assim como um locador de linha da folha, inclusive quando os
números forem escritos com inteiros ou decimais equivalentes. Contextos e figuras
podem compartilhar a mesma geometria quando isso for documentalmente correto.
Unicidade exata não prova ausência de sobreposição ou semântica correta; conferir
manualmente e não combinar arquivos de revisões parciais sem revalidar todos juntos.
Página sem texto nativo exige leitura=raster_conferido após conferência visual local;
leitura automática não valida raster. Não marcar confirmação se a triagem de
música ou segurança ainda estiver incerta. Motivos de reserva aceitos:
anulada_documentada, musica_ou_duvida, ilegivel_ou_raster_pendente,
visual_ou_contexto_pendente, editorial_ou_seguranca, direitos_ou_fonte_pendente,
linha_folha_pendente. Reserva não aceita recortes; preexistente não pode ser reaberta.
Sem evidência de anulação documental, usar uma reserva distinta e não alterar a base.

Rodar o mesmo comando com "--revisao /pasta-privada/revisao.json" e outro "--saida".
Sem writes na base ou no PDF original. A associação é uma cópia de metadata;
itens sem revisão permanecem pendentes. Pré-imagem/versão divergente ou entrada
inválida não produz promoção nem retry automático. Arquivo incompleto por falha de
escrita não é uma saída válida (conferir JSON/digest).

## Gate separado

O inventário nunca contém enunciado literal, texto-base, alternativas, chave, imagem,
arquivo recortado, partitura, respostas de aluno, nome de arquivo privado ou caminho.
O CLI não renderiza crop e não cria nenhum artefato além do JSON geométrico privado.
A rights/custody review posterior deve ser feita separadamente sobre a edição exata,
inclusive autores/figuras de terceiros (fontes fornecidas não implicam liberação de
direitos). Conteúdo musical protegido e qualquer recorte de segurança ficam retidos.
Para questão anulada ou chave sem caráter definitivo confirmado, nunca liberar
pontuação. Todos os gates de publicação/treino/correção/nota ficam false, sempre.
Nada deve ser carregado no app ou contado como questão disponível com base neste
inventário. Uma autorização posterior de conteúdo/uso e revisão pedagógica exige
pipeline próprio, não é objeto desta ferramenta.

## Teste

    PYTHONDONTWRITEBYTECODE=1 python -m unittest discover -s tests -p 'test_provao_pdf_custodia.py' -v

Fixtures PDF sintéticas em memória, sem arquivos oficiais, sem PII, sem rede. Testam
marcadores repetidos e em página divergente, exclusão editorial, geometria CropBox e
rotação, raster, integridade de par/versão, revisão/contexto, figuras, reservas,
unicidade global e gates. Os casos de fronteira física exigem diretório temporário
gravável fora de repositório e Git local; usam apenas arquivos/checkout de fixture
isolados para testar FIFO, symlink, modo, escrita exclusiva, sonda Git e CLI completo.
O módulo não foi validado para todos os PDFs reais nem na interface.

### Verificação física em 25/12/2026

20 testes passaram, incluindo CLI sintético com saída exclusiva, entradas não regulares
e conflitos entre IDs. No par C010/2023 fornecido pelo titular, a execução privada do
CLI produziu 42 referências, 40 candidatos de cabeçalho na página e duas reservas
editoriais preservadas. Nenhum retângulo foi automaticamente promovido, nenhuma letra
foi exportada, e todos os gates permaneceram falsos. O resumo estrutural de 24 pares
está no inventário documental; execução real de um par não valida os demais.
