# Redação P0 local, somente uma bancada de teste

Recuperado do pacote Prepara-Redacao-P0-Local.zip de 17/12/2026
(SHA-256 591bf9ec1b881a6e88bf30bdd41c1d3e5f9fe8988ee4a21f3845c255aa824101).
O módulo anterior e seus quatro testes HTTP foram recuperados e verificados
pelo manifesto do próprio ZIP. Não foi aplicado o backend consolidado,
o Worker/overlay de staging, a V20, nem a interface antiga.

## Uso e limites

`node --test tests/redacao-p0-local.test.mjs tests/redacao-p0-revogacao.test.mjs tests/redacao-p0-revisao.test.mjs`

- Nenhum processo inicia na importação. A fábrica exige
  `{modo:'somente-fixture-redacao-p0-v1'}`, liga apenas loopback efêmero 127.0.0.1
  e não hospeda o projeto ou arquivos estáticos. Somente as duas amostras
  sintéticas exatas, com SHA-256 conferido, são reconhecidas como documentos.
- O SQLite em memória mantém operação/recibo únicos por titular, não guarda
  uma cópia do upload e perde seus dados no reinício. O mesmo envio recupera
  o mesmo recibo; outro documento com a mesma operação é conflito. A consulta
  explícita por operação permite retomar após resposta de envio perdida,
  sem reenvio arbitrário.
- Três perfis fictícios internos, alunoA, alunoB e revisor, entram apenas
  nesta bancada. O revisor abre uma amostra pendente e publica um comentário
  por recibo. A operação de revisão é única por revisor: mesmo recibo e
  conteúdo recuperam a devolutiva, inclusive após reautenticar a mesma
  identidade; outro recibo ou conteúdo conflita sem gravar. A publicação
  guarda o vínculo interno ao revisor e faz a transição atômica apenas
  quando ainda pendente. Nenhum desses identificadores operacionais de
  revisão sai no DTO. `/fila` mostra somente pendentes, `/historico` somente
  publicadas; só o perfil revisor pode lê-los e o original é acessível
  somente enquanto pendente. Os testes passam comentários sintéticos:
  o módulo **não** sanitiza texto pessoal de operador equivocado. O
  revisor único fictício vê os dois alunos de teste; não equivale a ACL
  de atribuição/multi-revisor real. Alunos veem somente seus próprios
  recibos e devolutivas, nunca fila, histórico de revisão ou originais.
  Sem nota, OCR, IA, e-mail ou credencial real.
- Um teste com 100 Continue demonstra que o cabeçalho da requisição antiga
  pode ser admitido e seu corpo chegar só depois do logout/troca de conta.
  Antes do patch, envio, publicação, consulta e original retornaram
  respectivamente 201/200/200/200 embora a sessão já tivesse sido revogada.
  Agora a sessão é reconfirmada após todo await de leitura do corpo, antes
  de acessar/mutar os registros; os quatro cenários retornam 401, sem efeito.
  O titular ao entrar de novo vê somente o estado confirmado. Um documento
  ou devolutiva entregue antes da revogação não pode ser recolhido.
- Não é login, storage, leitura cross-device ou Redação de produção. O
  entrypoint real do Prepara não importa esta bancada: permanece textarea
  local até o Astra integrar um contrato isolado e testado. Não pendurar
  estas rotas no servidor público, nem expor uma porta/segredos de fixture.

Para produto: adaptar identidade real e autorização revogável, atribuir
revisor por envio, guardar bytes em armazenamento privado com quarentena,
validar tamanho/tipo/conteúdo, prazo de retenção/retirada, logs sem PII,
persistência transacional entre instâncias, revisões de mídia e perda de
resposta, depois browser com duas contas/dispositivos. Não reaproveitar os
perfis fictícios como identidades, não abrir upload/recebimento real para
"testar". A antiga UI/overlay A4/A5 possui outro contrato e ainda exige
reconciliação, não há migração automática. Nenhuma ação externa ou
publicação foi feita.
