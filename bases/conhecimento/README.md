# Base de conhecimento do Prepara

Retratos de fontes oficiais por **programa e edição**. Não é o banco de exercícios nem um calendário ao vivo. O primeiro recorte é [Enem 2026](./enem/2026/edital.json), aplicação regular e reaplicação identificada separadamente.

## Ler um registro

- `fontes`: documento, comunicado ou página oficial, com endereço, localizador e estado da verificação. `consultado` significa leitura direta de conteúdo oficial; `corroborado` significa referência normativa complementada por outro conteúdo oficial que confirma o fato; `referenciado` não equivale a leitura integral. Trate as datas de publicação e atualização separadamente da data de conferência.
- `fatos`: valor, período ou regra com referências e âmbito. `temporalidade` é relativa a `conferidoEm`. Um prazo encerrado é histórico. Uma regra do recorte vale apenas para a edição indicada, mesmo se parecer estrutural. Não preencher dúvidas de 2027 com números de 2026.
- `evolucao`: valores que foram substituídos. Não reusar prazo intermediário como prazo vigente. Por exemplo, 12/06 foi o fim das inscrições de 2026 e 22/06 o prazo final do pagamento.
- O produto deve diferenciar prova regular, reaplicação e PPL. O exame não publica os cortes, reservas e pesos da universidade: essas informações exigem registro próprio para oferta, programa e ciclo de ingresso.

Não há cópias integrais, fotos, microdados ou dados pessoais. Não presumir licença de obras citadas. Se uma fonte corrigir o retrato, registrar a alteração e a data em vez de sobrescrever a história sem evidência. Ainda não é uma integração com tutor, UI ou uma calculadora de elegibilidade.

Teste local: `node --test tests/conhecimento-enem.test.mjs`.
