import test from 'node:test';
import assert from 'node:assert/strict';
import {projetarPulos, proximoComPulos, classificarAjudaConfirmada} from '../motor/evidencia-sessao.mjs';
import {proximoPasso} from '../motor/sessao.mjs';
import {diagnosticar} from '../motor/aprendizado.mjs';
import {criarCaderno, registrarTentativa, listarRevisoes} from '../motor/caderno.mjs';

const trilha={disciplina:'Fixture',assunto:'Fixture',habilidade:'h-ficticia'};
const agora='2026-12-25T12:00:00.000Z';
const antiga='2026-12-23T12:00:00.000Z';
const depois='2026-12-24T12:00:00.000Z';
const ref=(id,ocorrencia='az-'+id)=>({id,versao:'v1',ocorrencia});
const item=(id,alias=false)=>({id,segundos:20,ocorrencias:[ref(id),...(alias?[ref(id,'outra-cor-'+id)]:[])].map(r=>({...r,prova:'FIXTURE',tipo:'objetiva',correcao:'oficial',resolucao:'revisada',classificacao:'revisada',trilhas:[trilha]}))});
const contexto=(tentativas=[],vistosAntes=[])=>({agora,segundosRestantes:120,prova:'FIXTURE',trilha,itens:['a','b','c'].map((id,i)=>item(id,i===0)),tentativas,vistosAntes});
const pulo=(id='a',args={})=>({tentativaId:'pulo-'+id,...ref(id),em:antiga,motivo:null,...args});
const feito=(id='a',args={})=>({...ref(id),tentativaId:'resposta-'+id,em:depois,ambiente:'treino',correcao:'oficial',acertou:true,dica:false,chute:false,classificacao:'revisada',habilidade:trilha.habilidade,exposicaoInedita:true,...args});
const ajuda=(args={})=>({tentativaId:'recibo-a',...ref('a'),abertaEm:antiga,respondidaEm:depois,capturaCompleta:false,entregas:[],...args});
const entrega=(tipo='dica',args={})=>({entregaId:'entrega-1',tentativaId:'recibo-a',...ref('a'),tipo,em:antiga,...args});

test('ausência de pulo não altera o motor existente',()=>{
 const c=contexto([feito()]);
 assert.deepEqual(proximoComPulos(c,[]).passo,proximoPasso(c));
 assert.deepEqual(projetarPulos(c,[]).contexto,c);
});
test('pular antes da justificativa é inequívoco e exclui todas as cores sem tentativa',()=>{
 const c=contexto(), pr=projetarPulos(c,[pulo()]);
 assert.equal(proximoPasso(c).id,'a');
 assert.equal(proximoPasso(pr.contexto).id,'b');
 assert.equal(pr.contexto.tentativas.length,0);
 assert.deepEqual(pr.contexto.vistosAntes,['a']);
 assert.equal(pr.pulosParaPlanner[0].motivo,null);
 assert.equal(pr.pulosParaPlanner[0].conteudoAindaNaoEstudado,false);
 assert.equal(pr.pulosParaPlanner[0].estado,'pulado');
 assert.deepEqual(c.vistosAntes,[]);
});
test('justificativa opcional não vira classificação de erro ou métrica de domínio',()=>{
 const pr=projetarPulos(contexto(),[pulo('a',{motivo:'nao-estudei-conteudo'})]);
 assert.equal(pr.pulosParaPlanner[0].conteudoAindaNaoEstudado,true);
 assert.equal(pr.contexto.tentativas.length,0);
 const caderno=pr.contexto.tentativas.reduce(registrarTentativa,criarCaderno());
 assert.deepEqual(listarRevisoes(caderno),[]);
 const [d]=diagnosticar(pr.contexto.tentativas,{agora,habilidades:[trilha.habilidade]});
 assert.equal(d.independentes,0); assert.equal(d.inaptas,0); assert.equal(d.acertos,0);
});
test('pulo idempotente, motivo divergente no mesmo snapshot não é escolhido por conveniência',()=>{
 const p=pulo(), pr=projetarPulos(contexto(),[p,{...p}]);
 assert.equal(pr.pulosParaPlanner.length,1);
 assert.throws(()=>projetarPulos(contexto(),[p,{...p,motivo:'nao-estudei-conteudo'}]),TypeError);
 assert.throws(()=>projetarPulos(contexto(),[p,{...p,id:'b',ocorrencia:'az-b'}]),TypeError);
});
test('pulo rejeita futura/fora do recibo, campos livres e motivos desconhecidos',()=>{
 assert.throws(()=>projetarPulos(contexto(),[pulo('a',{em:'2026-12-26T12:00:00Z'})]),TypeError);
 assert.throws(()=>projetarPulos(contexto(),[pulo('a',{motivo:'texto-livre'})]),TypeError);
 assert.throws(()=>projetarPulos(contexto(),[pulo('a',{observacao:'não previsto'})]),TypeError);
 assert.throws(()=>projetarPulos(contexto([feito()]),[pulo('a',{tentativaId:'resposta-a'})]),TypeError);
});
test('pulo depois de acerto não reescreve evidência histórica nem muda próxima revisão',()=>{
 const a=feito('a',{em:antiga}), c=contexto([a]);
 const p=pulo('a',{em:depois});
 const refaz=projetarPulos(c,[p]);
 assert.equal(refaz.contexto.tentativas[0].exposicaoInedita,true);
 assert.deepEqual(proximoPasso(refaz.contexto),proximoPasso(c));
 assert.equal(a.exposicaoInedita,true);
});
test('pulo anterior (até mesmo empate) conserva exposição canônica em resposta posterior de outra cor',()=>{
 const a=feito('a',{ocorrencia:'outra-cor-a'}), c=contexto([a]);
 for(const em of [antiga,depois]){
  const pr=projetarPulos(c,[pulo('a',{em})]);
  assert.equal(pr.contexto.tentativas[0].exposicaoInedita,false);
  assert.equal(pr.contexto.tentativas[0].acertou,true);
  assert.equal(proximoPasso(pr.contexto).etapa,'transferencia');
  const [m]=diagnosticar(pr.contexto.tentativas,{agora,habilidades:[trilha.habilidade]});
  assert.equal(m.independentes,0); assert.equal(m.repetidas,1);
 }
 assert.equal(a.exposicaoInedita,true);
});
test('pulo fora de ordem de chegada é ordenado pela data, não pela posição de entrada',()=>{
 const pr=projetarPulos(contexto(),[pulo('b',{em:depois}),pulo('a')]);
 assert.deepEqual(pr.pulosParaPlanner.map(p=>p.id),['a','b']);
 assert.equal(proximoPasso(pr.contexto).id,'c');
});
test('tentativas futuras, fora de ordem ou repetidas não passam pela ponte',()=>{
 const a=feito('a',{em:depois}),b=feito('b',{em:antiga});
 assert.throws(()=>projetarPulos(contexto([a,b]),[]),TypeError);
 assert.throws(()=>projetarPulos(contexto([a,a]),[]),TypeError);
 assert.throws(()=>projetarPulos(contexto([feito('a',{em:'2027-01-01T00:00:00Z'})]),[]),TypeError);
});
test('ausência de registro não comprova ausência de ajuda',()=>{
 const r=classificarAjudaConfirmada(ajuda());
 assert.deepEqual(r,{estado:'indeterminada',dica:null,evidenciaValidada:false});
 assert.throws(()=>registrarTentativa(criarCaderno(),feito('a',{dica:r.dica})),TypeError);
 const [m]=diagnosticar([feito('a',{dica:r.dica})],{agora,habilidades:[trilha.habilidade]});
 assert.equal(m.independentes,0); assert.equal(m.inaptas,1);
 assert.equal(proximoPasso(contexto([feito('a',{dica:r.dica})])).etapa,'transferencia');
});
test('captura completa sem entrega até a resposta comprova ausência',()=>{
 const r=classificarAjudaConfirmada(ajuda({capturaCompleta:true}));
 assert.deepEqual(r,{estado:'sem_ajuda_confirmada',dica:false,evidenciaValidada:true});
 const [m]=diagnosticar([feito('a',{dica:r.dica})],{agora,habilidades:[trilha.habilidade]});
 assert.equal(m.independentes,1); assert.equal(m.acertos,1);
});
test('começar, dica, tutor ou resolução antes da resposta são ajuda; não precisa prova de completude',()=>{
 for(const tipo of ['como-comecar','dica','tutor','resolucao']){
  const r=classificarAjudaConfirmada(ajuda({entregas:[entrega(tipo)]}));
  assert.deepEqual(r,{estado:'assistida',dica:true,evidenciaValidada:true});
  const [m]=diagnosticar([feito('a',{dica:r.dica})],{agora,habilidades:[trilha.habilidade]});
  assert.equal(m.independentes,0); assert.equal(m.assistidas,1);
  assert.equal(proximoPasso(contexto([feito('a',{dica:r.dica})])).etapa,'transferencia');
 }
});
test('empate temporal conta ajuda; explicação posterior não modifica resposta',()=>{
 assert.equal(classificarAjudaConfirmada(ajuda({capturaCompleta:true,entregas:[entrega('dica',{em:depois})]})).dica,true);
 const posterior=entrega('resolucao',{em:agora});
 assert.equal(classificarAjudaConfirmada(ajuda({capturaCompleta:true,entregas:[posterior]})).dica,false);
 assert.equal(classificarAjudaConfirmada(ajuda({capturaCompleta:false,entregas:[posterior]})).dica,null);
});
test('entrega idempotente, conflito, recibo/variante errados e horários inválidos recusados',()=>{
 const e=entrega();
 assert.equal(classificarAjudaConfirmada(ajuda({entregas:[e,{...e}]})).dica,true);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({entregas:[e,{...e,tipo:'tutor'}]})),TypeError);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({entregas:[{...e,tentativaId:'outro-recibo'}]})),TypeError);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({entregas:[{...e,versao:'v2'}]})),TypeError);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({entregas:[{...e,ocorrencia:'outra-cor-a'}]})),TypeError);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({entregas:[{...e,tipo:'desconhecida'}]})),TypeError);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({entregas:[{...e,em:'2026-12-22T00:00:00Z'}]})),TypeError);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({respondidaEm:'2026-12-22T00:00:00Z'})),TypeError);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({capturaCompleta:'true'})),TypeError);
 assert.throws(()=>classificarAjudaConfirmada(ajuda({entregas:[{...e,texto:'não aceitar conteúdo'}]})),TypeError);
});

test('null explícito rejeitado, somente undefined usa padrão do motor',()=>{
 for(const campo of ['tentativas','vistosAntes']){
  assert.throws(()=>proximoComPulos({...contexto(),[campo]:null},[]),TypeError);
  assert.throws(()=>proximoPasso({...contexto(),[campo]:null}),TypeError);
  assert.deepEqual(proximoComPulos({...contexto(),[campo]:undefined},[]).passo,proximoPasso({...contexto(),[campo]:undefined}));
 }
});
test('pulo com ocorrência de outro ID não pula a questão errada',()=>{
 const errado=pulo('b',{ocorrencia:'az-a'});
 assert.throws(()=>proximoComPulos(contexto(),[errado]),TypeError);
 assert.throws(()=>proximoComPulos(contexto(),[pulo('a'),errado]),TypeError);
 const c=proximoComPulos(contexto(),[pulo('a',{ocorrencia:'outra-cor-a'})]);
 assert.equal(c.passo.id,'b');
 assert.equal(c.pulosParaPlanner[0].vinculoNoContexto,'referencia_conhecida_no_contexto');
});
test('catálogo, tentativa ou outro pulo não podem contradizer ID de ocorrência',()=>{
 const c=contexto();
 const alterado={...c,itens:[...c.itens,item('d')].map(i=>i.id==='d'?{...i,ocorrencias:[{...i.ocorrencias[0],ocorrencia:'az-a'}]}:i)};
 assert.throws(()=>projetarPulos(alterado,[]),TypeError);
 assert.throws(()=>projetarPulos(contexto([feito('b',{ocorrencia:'az-a'})]),[]),TypeError);
 // Mesmo par histórico fora do catálogo não pode ser atribuído a dois IDs.
 const a=pulo('x',{ocorrencia:'historica'});
 const b=pulo('y',{ocorrencia:'historica'});
 assert.throws(()=>projetarPulos(contexto(),[a,b]),TypeError);
 // A versão desatualizada não permite trocar o proprietário canônico.
 assert.throws(()=>projetarPulos(contexto(),[pulo('b',{ocorrencia:'az-a',versao:'v0'})]),TypeError);
 // O histórico confirmado fornece o vínculo; a referência conflitante falha.
 const antigaConfirmada=feito('x',{ocorrencia:'historica-x',versao:'v0'});
 assert.throws(()=>projetarPulos(contexto([antigaConfirmada]),[pulo('y',{ocorrencia:'historica-x',versao:'v0'})]),TypeError);
});
test('referência histórica sem vínculo a item ativo é preservada sem efeito de fila',()=>{
 const p=pulo('x',{ocorrencia:'hist-x',versao:'v0',motivo:'nao-estudei-conteudo'});
 const c=contexto(), r=projetarPulos(c,[p]);
 assert.deepEqual(r.contexto.vistosAntes,[]);
 assert.equal(r.pulosParaPlanner[0].vinculoNoContexto,'historico_sem_preimagem_atual');
 assert.equal(r.pulosParaPlanner[0].motivo,'nao-estudei-conteudo');
 assert.deepEqual(proximoPasso(r.contexto),proximoPasso(c));
});
test('par antigo ou variante removida de item ativo exige preimagem, não presume vínculo',()=>{
 assert.throws(()=>projetarPulos(contexto(),[pulo('a',{versao:'v0'})]),TypeError);
 assert.throws(()=>projetarPulos(contexto(),[pulo('a',{ocorrencia:'historica-a'})]),TypeError);
 const t=feito('a',{ocorrencia:'historica-a',versao:'v0'});
 const r=projetarPulos(contexto([t]),[pulo('a',{ocorrencia:'historica-a',versao:'v0'})]);
 assert.equal(r.pulosParaPlanner[0].vinculoNoContexto,'referencia_conhecida_no_contexto');
 assert.equal(r.contexto.tentativas[0].exposicaoInedita,false);
 assert.equal(t.exposicaoInedita,true);
 // Versão anterior da mesma ocorrência não é invalidada por desatualização.
 const antigo=feito('a',{versao:'v0'});
 assert.equal(projetarPulos(contexto([antigo]),[pulo('a',{versao:'v0'})]).contexto.tentativas[0].exposicaoInedita,false);
});
test('sem ordem autoritativa, dois eventos de resposta no mesmo instante não viram novidade',()=>{
 const z=feito('a',{tentativaId:'z-erro',acertou:false}), a=feito('a',{tentativaId:'a-acerto',acertou:true});
 assert.throws(()=>projetarPulos(contexto([z,a]),[]),TypeError);
 assert.throws(()=>projetarPulos(contexto([a,z]),[]),TypeError);
 // Também não se presume ordem de eventos de IDs distintos no mesmo
 // instante quando poderiam disputar a mesma trilha ou uma explicação.
 assert.throws(()=>projetarPulos(contexto([feito('a'),feito('b')]),[]),TypeError);
});

test('pulo histórico sem preimagem anterior ou empatado a resposta histórica exige vínculo',()=>{
 const x=feito('x',{ocorrencia:'hist-resposta-x',versao:'v1'});
 const c=contexto([x]);
 for (const em of [antiga,depois]) {
  const p=pulo('x',{ocorrencia:'hist-pulo-x',versao:'v0',em});
  assert.throws(()=>projetarPulos(c,[p]),TypeError);
  assert.throws(()=>proximoComPulos(c,[p]),TypeError);
 }
 const posterior=pulo('x',{ocorrencia:'hist-pulo-x',versao:'v0',em:agora});
 const r=projetarPulos(c,[posterior]);
 assert.equal(r.pulosParaPlanner[0].vinculoNoContexto,'historico_sem_preimagem_atual');
 assert.equal(r.contexto.tentativas[0].exposicaoInedita,true);
 assert.deepEqual(r.contexto.vistosAntes,[]);
 const [m]=diagnosticar(r.contexto.tentativas,{agora,habilidades:[trilha.habilidade]});
 assert.equal(m.independentes,1); assert.equal(m.acertos,1);
});
test('pulo histórico ambíguo entre duas respostas do mesmo ID não passa por ser posterior à primeira',()=>{
 const primeira=feito('x',{ocorrencia:'hist-x',em:antiga,tentativaId:'primeira-x'});
 const segunda=feito('x',{ocorrencia:'hist-x',em:depois,tentativaId:'segunda-x'});
 const c=contexto([primeira,segunda]);
 assert.throws(()=>projetarPulos(c,[pulo('x',{ocorrencia:'hist-pulo-x',versao:'v0',em:'2026-12-24T00:00:00Z'})]),TypeError);
 assert.throws(()=>projetarPulos(c,[pulo('a',{ocorrencia:'hist-pulo-a',versao:'v0',em:agora})]),TypeError);
});
test('vistosAntes não pode contradizer afirmação de novidade de uma resposta',()=>{
 const t=feito('a');
 const c=contexto([t],['a']);
 assert.throws(()=>projetarPulos(c,[]),TypeError);
 assert.throws(()=>proximoComPulos(c,[]),TypeError);
 assert.equal(t.exposicaoInedita,true);
});
test('vistosAntes torna evidência de repetição coerente inclusive quando flag original falta',()=>{
 for (const expo of [undefined,false]) {
  const t=feito('a',{exposicaoInedita:expo});
  const c=contexto([t],['a']);
  const p=projetarPulos(c,[]);
  assert.equal(p.contexto.tentativas[0].exposicaoInedita,false);
  assert.equal(proximoPasso(p.contexto).etapa,'transferencia');
  const [m]=diagnosticar(p.contexto.tentativas,{agora,habilidades:[trilha.habilidade]});
  assert.equal(m.independentes,0); assert.equal(m.repetidas,1); assert.equal(m.acertos,0);
  assert.equal(t.exposicaoInedita,expo);
 }
});
test('resposta anterior do mesmo ID veta novidade posterior na projeção, sem alterar fonte',()=>{
 const a=feito('a',{em:antiga,tentativaId:'primeira-a'}),b=feito('a',{em:depois,ocorrencia:'outra-cor-a',tentativaId:'segunda-a'});
 const p=projetarPulos(contexto([a,b]),[]);
 assert.equal(p.contexto.tentativas[0].exposicaoInedita,true);
 assert.equal(p.contexto.tentativas[1].exposicaoInedita,false);
 assert.equal(b.exposicaoInedita,true);
 const [m]=diagnosticar(p.contexto.tentativas,{agora,habilidades:[trilha.habilidade]});
 assert.equal(m.independentes,1); assert.equal(m.repetidas,1); assert.equal(m.acertos,1);
});
