# Composição privada da jornada de Redação P0

O helper opt-in `tests/redacao-p0-jornada-fixture.mjs` abre a fábrica
P0 conhecida exclusivamente em loopback, com SQLite em memória.
Une os adaptadores de leitura e transação do aluno à **mesma**
sessão de teste, eliminando a possibilidade de cada camada obter seu
próprio perfil ou cookie sem coordenação da montagem. Não é servidor da
UI green, endpoint externo, cliente de produção ou provedor de login.

`iniciarRedacaoP0JornadaFixture({modo:'somente-fixture-jornada-redacao-p0-v1'})`
retorna apenas `{leitor,envio,trocarPerfil,fechar}`. Não exporta URL,
P0 interno, identidade, geração, cookie, chave de sessão, transporte
genérico, rotas de revisor ou acesso a arquivos.

- O driver de teste, não o navegador, chama `trocarPerfil('alunoA'|'alunoB'|null)`.
  O helper invalida o contexto e limpa imediatamente a transação RAM,
  revoga a sessão antiga pela rota P0 /sair e só então admite a nova.
  Cada admissão recebe uma geração nova, inclusive do mesmo titular.
  Uma troca simultânea é rejeitada; resultado de logout/login
  inconclusivo impede outra admissão no mesmo laboratório.
- Os dois adaptadores consultam o mesmo contexto atual. O transporte
  captura sincronamente o cookie da sessão vigente antes de iniciar
  HTTP (nunca após await), usa somente as rotas de sua função,
  origem exata, no-store, timeout e proíbe redirect. O retorno da
  sessão substituída não chega ao perfil novo. Resposta perdida não
  equivale a ausência de commit.
- A mesma geração também tem uma época **separada de leitura**. Cada
  intenção explícita de envio/retirada ou consulta de confirmação abre
  e fecha uma fronteira de leitura. Uma resposta de resumo/devolutiva
  iniciada antes dessa fronteira é descartada mesmo que o titular e a
  geração não mudem. Leituras iniciadas enquanto uma dessas ações está
  pendente são descartadas sem HTTP. Isso não apaga a operação do
  controlador, não cria outra geração, não bloqueia o perfil novo
  por trabalho antigo em voo. Até uma intenção bloqueada pode invalidar
  uma leitura; não é uma nova mutação. Depois de recibo ou comprovante
  confirmado (direto ou por consulta), o driver chama explicitamente
  `leitor.resumo()` / `leitor.devolutiva()` para obter o estado atual
  dessa mesma autoridade. Não estimar o resumo pelo recibo, não atualizar
  automaticamente a partir de um retorno descartado.
- `fechar()` invalida o contexto, aguarda a troca em andamento, tenta
  encerrar o cookie ainda admitido e fecha a fábrica P0. Se uma admissão
  tiver começado quando fechar, a sessão recém-obtida é encerrada em
  vez de instalada. Nenhuma próxima chamada serve dado com autoridade
  encerrada; fechamento repetido retorna a mesma promessa.
- O helper não persiste operações entre admissões. Uma linha de A
  confirmada antes do logout continua no P0 em memória e aparece no
  resumo de A ao voltar, mas o adaptador de mutação começa vazio,
  sem reaproveitar seu identificador. Esse é um limite explícito de
  bancada, não evidência de sincronização ou recuperação de intenção
  em produção. Não criar nova operação sem intenção verificável.

## Validação

`node --test tests/redacao-p0-jornada-fixture.test.mjs`

Oito cenários: leitura e mutação no mesmo estado P0; isolamento A/B
e retorno à mesma conta; descarte de leitura e envio em voo após
invalidação e troca; trocas simultâneas e fechamento durante admissão;
modo explícito; resumo anterior ao envio, devolutiva anterior à retirada,
leitura durante pendência e novo perfil não bloqueado por ação anterior.
Um gancho opcional de teste recebe somente `{rota}` após HTTP real, para
segurar e soltar respostas sem expor DTO ou segredo; o driver o libera
em finally. Executados com os doze testes do adaptador separado (dez
HTTP e dois Mock adversariais). O teste de troca verifica a montagem, suas saídas e isolamento
ao reabrir perfis, não inspeciona o cookie interno. A revogação de
requisições previamente admitidas e corpos HTTP atrasados é provada
pelos testes P0 de servidor existentes; não foi afirmada validação de
revogação, conta, armazenamento, política de revisão ou upload real
na hospedagem final. Nenhum DOM, asset, CSS, app.js ou endpoint
público é alterado por esta composição.
