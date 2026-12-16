# Enem 2025 • regular • 2º dia • caderno 7 azul impresso

[Instituto Nacional de Estudos e Pesquisas Educacionais Anísio Teixeira (Inep) — 2025](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2025) · [Prova](https://download.inep.gov.br/enem/provas_e_gabaritos/2025_PV_impresso_D2_CD7.pdf) · [Gabarito](https://download.inep.gov.br/enem/provas_e_gabaritos/2025_GB_impresso_D2_CD7.pdf)

Este lote cobre as 90 posições do caderno indicado. Há 87 válidas: 43 de Natureza e 44 de Matemática. As [três anulações confirmadas pelo Inep](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2025-tera-tres-questoes-anuladas/) não geram registros. Nenhum outro caderno, idioma, polo de aplicação em data especial, reaplicação ou versão acessível entra neste lote.

As posições anuladas foram confrontadas pelos gabaritos e pelo início dos enunciados nas quatro cores impressas regulares. Na ordem dos cadernos 5 / 6 / 7 / 8, são **121 / 115 / 123 / 132**, **115 / 118 / 132 / 135** e **178 / 172 / 174 / 168**. Esse quadro serve para não importar as mesmas questões por outra cor. Não misturar números de edições distintas: a 129 azul deste ano é válida.

## Evidências e limites

Em 16/12/2026, comparação entre o índice oficial, os PDFs do Inep e a chave indexada na origem via HTTPS: 90/90 letras ou marcações coincidentes. O download local direto dos dois arquivos usou HTTP no mesmo host após erro 503 em HTTPS. O manifesto guarda os links HTTPS publicados pelo Inep e os hashes dos arquivos lidos, não uma assinatura digital da banca. A página do índice é a alternativa se o link de arquivo falhar.

Cada rótulo foi confrontado com a questão no caderno; as etiquetas ficam como sugeridas até curadoria docente. A revisão de classificação é editorial, por IA, não revisão humana nem resolução completa. Não usar estes rótulos para atribuir automaticamente um erro a uma única habilidade. Por exemplo, a 172 combina função logarítmica e otimização de uma expressão quadrática. Sem parâmetro TRI ou estimativa de dificuldade.

O portal aponta [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR); não presumimos licença para adaptar material interno ou redistribuir obras de terceiros. Esta pasta só contém metadados editoriais, créditos, referências e código. Os links abrem o PDF original na página da questão. Não há PDF, excerto de enunciado, alternativa, imagem, letra da chave ou resposta comentada no repositório.

## Uso no servidor

Da raiz, execute `node --test tests/*.test.mjs`. Para verificar os dois arquivos privados, com Python 3 e Poppler:

    python3 bases/enem/2025-regular-d2-c7/verificar.py CAMINHO_PROVA CAMINHO_GABARITO

A opção `--chave-privada` produz a sequência JSON para o servidor. Não a publique, registre em logs ou grave no repositório. O hash é calculado em ordem numérica, sem separador, usando a marcação Anulado nas posições excluídas. Se o Inep atualizar um arquivo, reconferir o lote; não ignorar o bloqueio de integridade.

A busca completa é testada separadamente com a branch `prepara-base-busca`. No checkout dessa branch, acrescente este lote e use:

    import {criarCatalogo} from './catalogo/index.mjs';
    import {carregarEnem2025D2Azul} from './bases/enem/2025-regular-d2-c7/index.mjs';
    const catalogo = criarCatalogo(carregarEnem2025D2Azul());
    const resultado = catalogo.buscar({filtros:{assunto:['Probabilidade']}});

Sem argumento, a busca funciona mas a correção fica pendente. Com a sequência verificada em memória no servidor, a correção usa o gabarito oficial. Só a saída de buscar é destinada ao cliente. A prévia estática não foi conectada a este lote.
