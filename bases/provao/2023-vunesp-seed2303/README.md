# Provão Paulista Seriado 2023 • inventário Vunesp

Em [SEED2303](https://www.vunesp.com.br/SEED2303), abra **Editais e Documentos**. Em 16/12/2026, eram 96 documentos de prova/gabarito: 24 cadernos + 24 gabaritos na primeira aplicação e 24 + 24 na segunda. Cada grupo leva série, dia por área, aplicação e versão. O par do manifesto fora do piloto é uma associação documental a validar, não prova de equivalência, chave definitiva ou mera reordenação. Avisos, relatórios e registros nominais ficaram fora. Não confundir data de publicação da linha, data no cabeçalho, dia temático e data real de aplicação.

## Piloto verificado: 3ª série, primeira aplicação, versão 1

| Código conferido | Dia e área | Caderno no arquivo | Posições | Chave publicada |
|---|---|---:|---:|---|
| 017 | D1: Linguagens e Ciências da Natureza | Cad01, 28 páginas | 48 | V1, rótulo 28/11/2023 |
| 018 | D2: Matemática e Ciências Humanas | Cad01, 26 páginas | 42 | V1, rótulo 30/11/2023 |

Dois parsers conferiram número e página dos 90 itens nos PDFs obtidos pelo próprio índice da Vunesp. As 90 posições e letras convergiram com os metadados privados anteriores do espelho; isso não confirma identidade dos enunciados, imagens, versões ou equivalência dos arquivos. Os hashes identificam apenas os quatro PDFs oficiais lidos. A redação é separada dos 42 itens do D2.

As chaves dos links são publicadas pela banca, mas o documento integral de decisão de recursos ou homologação dessas posições não foi localizado neste cotejo; **não classificamos como gabarito definitivo, não autorizamos pontuação e não incluímos questões no catálogo de estudantes**. A data no PDF não basta para reconstituir a aplicação. O [comunicado contemporâneo do CPS](https://www.cps.sp.gov.br/novo-calendario-do-provao-paulista-comeca-na-proxima-quarta-feira-29/) e o [balanço retrospectivo da Vunesp](https://saresp.vunesp.com.br/provao.html) trazem calendários diferentes. Os códigos esperados fora do piloto foram confrontados com registros secundários e ainda precisam ser lidos no PDF oficial.

Para reproduzir localmente, obtenha os quatro PDFs privados pelos links do manifesto e use Poppler e PyMuPDF:

    python bases/provao/2023-vunesp-seed2303/verificar.py PROVA_D1 CHAVE_D1 PROVA_D2 CHAVE_D2
    node --test tests/provao-2023-inventario.test.mjs

Não redistribuir cadernos, gabaritos, enunciados ou imagens. O pacote consiste em metadados e links e não altera a aplicação.
