# Jornada manual de Redação, composição privada P0

Bancada opt-in Node em `tests/redacao-p0-jornada-manual-fixture.mjs`,
separada do launcher green já pinado. Composição dos adaptadores
existentes de aluno (envio/retirada + leitura) e revisor manual
em **uma única autoridade** P0/SQLite em memória via HTTP loopback.
Não altera app, UI, rota pública, assets, launcher anterior ou
módulos de produção. Não serve browser.

`iniciarRedacaoP0JornadaManualFixture({
modo:'somente-fixture-jornada-manual-redacao-p0-v1'
})` retorna `{alunoA,alunoB,revisor,fechar}` somente ao driver
Node de teste. Os dois canais de estudante são admitidos e encerrados
separadamente, com perfil fixo e geração própria. O revisor único
fictício tem seu canal separado. Nenhum método de admissão aceita
titular, papel, cookie ou argumento do cliente. A fábrica não
exporta URL, credencial, cookie, geração, segredo, P0 interno ou
transporte arbitrário. Não reutilizar esta composição como autorização
real ou API da UI.

- Cada transporte captura sincronamente a sessão da camada antes
  de HTTP, no mesmo loopback P0, com no-store, origem exata, timeout e
  sem redirect. Cada nova admissão revoga a anterior, limpa estado RAM
  do respectivo controlador e usa nova geração. Admissões concorrentes
  do mesmo canal são recusadas; uma transição inconclusiva impede
  nova admissão. Fechamento invalida as sessões, aguarda transições,
  revoga e encerra o P0.
- Os alunos mantêm épocas de leitura por admissão para suas ações de
  envio/retirada/readback. A publicação manual do revisor (e consulta
  explícita de confirmação) abre uma fronteira **adicional** de leitura
  para ambos os alunos: resumo/devolutiva em voo anterior é descartado
  mesmo com a geração de aluno intacta. Durante ação pendente do
  revisor não abrir leitura. Após resultado confirmado, cada aluno
  solicita novamente seu resumo/devolutiva na própria sessão. A não
  precisa relogar para receber sua correção e B não a recebe.
- De modo simétrico, ações de envio/retirada/readback dos alunos
  invalidam a época da fila/original do revisor. Uma fila antiga não
  pode sugerir abertura de original, e um original aberto antes da
  fronteira não autoriza nova publicação por este driver até atualizar
  a fila e reabrir o recibo. A proteção é conservadora inclusive para
  uma ação bloqueada ou de outro aluno: não inferir titular do recibo.
  Uma publicação já transmitida pode ter sido confirmada antes de
  retirada posterior; se a resposta vier depois da fronteira da fila,
  a composição a descarta e o estado de revisão antigo não se projeta
  como ativo. Releia a fila, nunca repita mutação por conta própria.
- O recibo/comprovante permanece no controlador do aluno de mesma
  admissão. A prova de retirada refere-se só à linha ativa P0; não
  a exclusão física. O controlador de revisor distingue confirmação
  direta de observação de conteúdo compatível no histórico, pois o
  histórico não contém operação de revisão. Não restaurar
  associação de outro login, não declarar cross-device real.
- O gancho opcional `aguardarRespostaFixture` recebe apenas
  `{camada,rota}` depois de HTTP de teste, para segurar uma resposta
  sem entregar seu conteúdo/cookie/recibo/identidade. Seu uso é
  exclusivamente do driver autorizado, que deve soltar em finally.

## Evidência executável

`node --test tests/redacao-p0-jornada-manual-fixture.test.mjs`

Seis cenários físicos na fábrica P0 real sintética: A envia PDF, revisor
lê a amostra e publica comentário manual, A consulta na mesma sessão,
B permanece isolado e A retira; depois B tem seu próprio envio. A
leitura anterior à publicação, a fila anterior ao envio, o original
anterior à retirada, a publicação em voo que perde vigência visual
após retirada, a nova geração do revisor com original em voo e o
fechamento durante admissão são exercitados com resposta HTTP real.
Nenhum retorno descartado contém dado antigo. Não ocorreu perda de
resposta real, upload real ou conta real. Não simula nota, OCR, IA,
consentimento, ACL de múltiplos revisores, persistência ou produção.
