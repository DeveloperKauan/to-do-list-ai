# Enem 2022 MT: previsão e controle retrospectivo são coisas diferentes

**Ainda 0/20 cortes com notas oficiais avaliadas.** Esta auditoria identifica a prova, a diferença de máscaras e a forma da escala retrospectiva. Não usa notas de pessoas. Não altera o estimador prospectivo nem o que ele vê no dia simulado.

## Insumos e janelas

| Fonte e data | O que sustenta | Uso no backtest de 2022 |
|---|---|---|
| [Aplicação regular e anúncio de 23/11/2022](https://www.gov.br/pt-br/noticias/educacao-e-pesquisa/2022/11/gabarito-oficial-do-exame-foi-divulgado-pelo-inep-nesta-quarta-feira) e [PDF atual do gabarito C7](https://download.inep.gov.br/enem/provas_e_gabaritos/2022_GB_impresso_D2_CD7.pdf) | Divulgação depois da prova de 20/11. PDF atual marca **157** como anulada, mas traz uma alternativa para **141**. São 44 questões de MT válidas segundo a cópia pública. | Noite da prova: sem a chave oficial. Fim de 23/11: só a versão então disponível. O anúncio não atesta a identidade dos bytes atuais. |
| [microEnem: versão com dados de 2019/2022](https://github.com/inepoficial/microEnem/commit/8004d5f82c7496badddc307d4858f952ea2d2d3a), de 27/12/2023 no histórico | A tabela de itens para o código 1075 já marca **141 e 157** com IN_ITEM_ABAN. | Não retroagir essa máscara ou os parâmetros de 2022. O campo prova exclusão no cálculo do pacote, **não** comprova uma segunda anulação pública nem quando ela teria sido anunciada. |
| [microEnem: commit 4012dfc](https://github.com/inepoficial/microEnem/tree/4012dfca65a683a353d725a36b647bda8f9d62e6), de 20/09/2024 no histórico | Mesmas duas exclusões em MT, 43 itens no controle. O [código do pacote](https://github.com/inepoficial/microEnem/blob/4012dfca65a683a353d725a36b647bda8f9d62e6/R/calc.nota.R) usa EAP, grade de 40 pontos em [-4,4] e transformação própria por área. As constantes de MT não equivalem à escala genérica do laboratório. | Controle do cálculo posterior, sem valor de boletim. Não reutilizar constantes sem evidência de fonte pública no corte. A regra de branco do pacote também foi registrada depois, no [commit de 03/04/2024](https://github.com/inepoficial/microEnem/commit/2f0cd4c23c206e84fa88fa4e192b049d59338db4). |
| [Microdados oficiais](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/enem) | Fonte do alvo oficial. Catálogo indica ajuste da base de itens 2022 em 08/08/2024. | A nota final entra **somente na avaliação**. Não usar parâmetros, frequências ou gabaritos posteriores desse pacote como características. |

Conciliação executada: **1075 é o C7 azul regular; 1155 é o azul de reaplicação/PPL**. São 45/45 posições compatíveis com os gabaritos correspondentes e apenas 9/45 quando trocados. O nome da cor não basta. A tabela identifica as posições e os arquivos por hash, não usa dados de candidatos.

## Contraprova opcional, completamente offline

O [verificador](contraprova-2022.py) lê seis arquivos locais com SHA-256 fixado:

- os PDFs dos gabaritos [regular](https://download.inep.gov.br/enem/provas_e_gabaritos/2022_GB_impresso_D2_CD7.pdf) e [reaplicação/PPL](https://download.inep.gov.br/enem/provas_e_gabaritos/2022_GB_reaplicacao_PPL_D2_CD7.pdf), segundo dia, C7;
- data/itens.rda no commit 8004d5f; data/itens.rda, data/dic.cad.rda e data/constantes.rda no commit 4012dfc.

O código e o dicionário públicos são referências para a verificação. As fontes binárias ficam fora do Git; não identificamos licença própria do pacote para redistribuí-lo. O executor não usa rede e não devolve letras, vetores, coeficientes ou parâmetros dos itens. Só lê arquivos compatíveis com os hashes conhecidos.

```sh
python3 pesquisa/tri/contraprova-2022.py \
  --regular "$REGULAR" --reaplicacao "$REAPLICACAO" \
  --itens-inicial "$ITENS_2023" --itens "$ITENS_2024" \
  --dic-cad "$DIC_CAD" --constantes "$CONSTANTES"
python3 -B -m unittest discover -s tests -p 'tri_*.py' -v
```

Requer Python 3.10+ e pdftotext (só para o verificador nos PDFs). Não executa R nem o pacote microEnem: recalcula a expressão 3PL/EAP descrita pela fonte pública, com constantes lidas localmente. Dois vetores **artificiais**, ambos com 21 acertos entre os 43 itens, deram **471,5** e **747,6** no controle; a fórmula genérica daria **478,0** e **691,0**. Produto direto e log-verossimilhança concordaram em θ com tolerância inferior a 10⁻¹². Refinar a grade mudou menos de 0,001 ponto nesses dois casos. São testes numéricos com itens reais e **respostas sintéticas**, não boletins, acurácia, precisão prospectiva ou validação dos 20 cortes.

## O que desbloqueia a primeira medição real

1. Certificar a chave e prova públicas contemporâneas para o C7 regular, com corte explícito. Uma versão posterior de cálculo não muda retroativamente a entrada.
2. Fixar baseline histórico obtido de artefatos disponíveis no corte; perfis do candidato precisam de regra cega e fonte permitida. Sem perfis elegíveis a curva só pode ser avaliada como baseline. Lacrar plano, código, fontes e critérios antes de ver a nota-alvo.
3. Obter a projeção oficial mínima autorizada: no Enem 2022 MT, filtrar o 1075 e presença 1; padrão de respostas e nota final da mesma observação. Executar do lado do custodiante quando necessário, sem exportar padrões, identificadores ou notas individuais. O ZIP respondeu 503; não há recorte mínimo utilizável nesta revisão. Um valor calculado pelo pacote **não** substitui o alvo.
4. Confrontar candidatos nas mesmas observações e publicar só extratos agregados permitidos, com denominador, abstenções e erros; distinguir resultado piloto de comparação nos 20 cortes. Um caderno de Matemática avaliado é piloto, não cobertura integral do corte, nem prova de superioridade de mercado.
