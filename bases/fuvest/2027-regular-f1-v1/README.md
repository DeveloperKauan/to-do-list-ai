# Fuvest 2027 • primeira fase regular • V1

[Acervo da Fuvest](https://www.fuvest.br/vestibular-da-usp/) · [Caderno V1](https://www.fuvest.br/wp-content/uploads/fuvest2027-fase1-prova-V1.pdf) · [Gabarito retificado](https://www.fuvest.br/wp-content/uploads/fuvest2027-fase1-gabarito-retificado.pdf) · [Nota oficial sobre a anulação](https://www.fuvest.br/vestibular-2027-nota-oficial-da-fuvest/)

A edição é **2027**, com primeira fase aplicada em **01/11/2026**. São 80 posições no caderno V1, 79 metadados de questões válidas. A questão 23 da V1 foi anulada na retificação de 04/11/2026. V2/3, V3/66 e V4/45 identificam o mesmo item anulado e não entram. Não se misturam primeira fase, discursivas e redação.

A numeração e a classificação do V1 foram lidas no índice HTTPS da Fuvest e confrontadas com cópia do Curso Objetivo. As 80 correspondências e as 320 posições das quatro chaves foram verificadas entre os dois quadros da fonte oficial e o espelho retificado. O espelho confirma a paginação local com dois parsers; não transferimos sua paginação para o PDF oficial. O download integral primário não respondeu no ambiente de verificação, e não inventamos seu hash: o link aponta à prova oficial inteira. V2–V4 não foram catalogadas novamente.

As tags próprias do Prepara são sugestões de IA, não curadoria docente nem âncoras diagnósticas. Não incluímos PDF, enunciado, imagem, chave ou resolução, nem afirmamos licença de reutilização. A prova permanece passível de consulta pelo link da Fuvest; este lote ainda **não está integrado à busca**.

Para reproduzir o cotejo, use os dois espelhos indicados no manifesto e uma transcrição privada das duas tabelas oficiais (versões e correspondências) e das posições do caderno. O exemplo supõe Python com PyMuPDF e Poppler local, sem upload:

    python bases/fuvest/2027-regular-f1-v1/verificar.py PROVA_ESPELHO CHAVE_ESPELHO EVIDENCIA_PRIVADA
    node --test tests/fuvest-2027-f1.test.mjs
