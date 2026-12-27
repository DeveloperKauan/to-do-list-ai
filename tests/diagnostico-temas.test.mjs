import test from 'node:test';
import assert from 'node:assert/strict';
import {priorizarRevisaoPorTema} from '../motor/evidencia-sessao.mjs';

const mat={disciplina:'Matemática',assunto:'Gráficos',habilidade:'ler-grafico'};
const fis={disciplina:'Física',assunto:'Gráficos',habilidade:'ler-grafico'};
const outra={disciplina:'Matemática',assunto:'Gráficos',habilidade:'comparar-grafico'};
const origem=Date.UTC(2026,11,1), H=3600000;
const em=h=>new Date(origem+h*H).toISOString();
const ref=(id,ocorrencia='az-'+id)=>({id,versao:'v1',ocorrencia});
const item=(id,trilha=mat,extra={})=>({id,segundos:30,ocorrencias:[
  {...ref(id),prova:'ENEM',edicao:2025,tipo:'objetiva',classificacao:'revisada',
    correcao:'oficial',resolucao:'revisada',trilhas:[trilha],...extra}
]});
const alias=(i,trilha=i.ocorrencias[0].trilhas[0])=>({...i,ocorrencias:[
  ...i.ocorrencias,{...i.ocorrencias[0],ocorrencia:'rosa-'+i.id,trilhas:[trilha]}
]});
const feito=(id,h,acertou,extra={})=>({...ref(id),tentativaId:'r-'+id+'-'+h,em:em(h),
  classificacao:'revisada',habilidade:mat.habilidade,correcao:'oficial',
  acertou,dica:false,chute:false,ambiente:'treino',exposicaoInedita:true,...extra});
const pulo=(id,h,motivo=null,extra={})=>({...ref(id),tentativaId:'s-'+id+'-'+h,em:em(h),motivo,...extra});
const ctx=(itens,tentativas=[],extra={})=>({prova:'ENEM',agora:em(100),itens,tentativas,...extra});
const foco=(c,p=[])=>priorizarRevisaoPorTema(c,p,{edicao:2025});
const contar=r=>[r.acertosSemAjuda,r.errosSemAjuda,r.assistidas,r.repetidas,r.inaptas,
  r.pulados,r.naoEstudadoInformadoPendente,r.habilidadesAmostraInsuficiente];

test('separa erro independente, assistência, repetição, pulo e amostra; não mistura trilhas homônimas',()=>{
  const itens=[alias(item('a')),item('b'),item('c'),item('d'),item('e'),item('f',fis),item('g',fis),item('h',outra)];
  const c=ctx(itens,[feito('a',1,true),feito('a',2,true,{ocorrencia:'rosa-a',exposicaoInedita:false}),
    feito('b',3,false,{dica:true}),feito('c',4,true,{dica:null}),feito('d',5,false)]);
  const p=[pulo('e',6),pulo('f',7,'nao-estudei-conteudo'),pulo('g',8)];
  const antes=JSON.stringify([c,p]),resultado=foco(c,p);
  assert.equal(resultado.length,2);
  assert.deepEqual(resultado.map(r=>[r.disciplina,r.proximoPasso]),[
    ['Matemática','rever_erro_observado'],['Física','estudar_conteudo_informado']]);
  assert.deepEqual(contar(resultado[0]),[1,1,1,1,1,1,0,2]);
  assert.deepEqual(contar(resultado[1]),[0,0,0,0,0,2,1,1]);
  assert.equal(JSON.stringify([c,p]),antes);
  assert.doesNotMatch(JSON.stringify(resultado),/gabarito|tentativaId|ocorrencia|taxa|TRI|dominio|nota/i);
});
test('pulo antes da resposta de outra variante não volta a ser acerto independente; sinalização não estudado é encerrada',()=>{
  const c=ctx([alias(item('a'))],[feito('a',20,true,{ocorrencia:'rosa-a',exposicaoInedita:false})]);
  const [r]=foco(c,[pulo('a',10,'nao-estudei-conteudo'),pulo('a',11,'nao-estudei-conteudo')]);
  assert.deepEqual(contar(r),[0,0,0,1,0,1,0,1]);
  assert.equal(r.proximoPasso,'coletar_evidencia');
});
test('corte explícito da prova/edição, correção vigente e habilidade histórica; nenhum rótulo fabricado',()=>{
  const itens=[item('a'),item('b',mat,{edicao:2024}),item('c',mat,{prova:'Fuvest'}),
    item('d',mat,{classificacao:'sugerida'}),item('e',mat,{correcao:'anulada'}),item('f')];
  const c=ctx(itens,[feito('a',1,true,{habilidade:'divergente'}),feito('b',2,true),feito('c',3,true),
    feito('d',4,true),feito('e',5,true),feito('f',6,true,{correcao:'pendente'})]);
  const [r]=foco(c,[pulo('b',9,'nao-estudei-conteudo')]);
  assert.deepEqual(contar(r),[0,0,0,0,1,0,0,1]);
  assert.equal(r.proximoPasso,'coletar_evidencia');
  assert.throws(()=>priorizarRevisaoPorTema(c,[],{edicao:null}),TypeError);
  assert.throws(()=>priorizarRevisaoPorTema({...c,prova:' '},[],{edicao:2025}),TypeError);
});
test('três acertos de duas habilidades não viram uma única evidência suficiente; revisão usa o motor existente',()=>{
  const itens=[item('a'),item('b'),item('c',outra),item('d',fis),item('e',fis),item('f',fis)];
  const c=ctx(itens,[feito('a',1,true),feito('b',2,true),
    feito('c',3,true,{habilidade:outra.habilidade}),feito('d',4,true),feito('e',5,true),feito('f',6,true)]);
  const res=foco(c);
  assert.equal(res[0].disciplina,'Física');
  assert.equal(res[0].habilidadesAmostraInsuficiente,0);
  assert.equal(res[0].proximoPasso,'revisar_em_exemplo_novo');
  assert.equal(res[1].acertosSemAjuda,3);
  assert.equal(res[1].habilidadesAmostraInsuficiente,2);
  assert.equal(res[1].proximoPasso,'coletar_evidencia');
});
test('pulo sem motivo e evento no instante do corte não se tornam falta de estudo nem erro; contexto antigo não entra na janela',()=>{
  const c=ctx([item('a'),item('b'),item('c'),item('d')],[feito('a',0,true),feito('d',800,true)],{agora:em(800)});
  const [r]=foco(c,[pulo('b',1,'nao-estudei-conteudo'),pulo('c',799),pulo('d',800)]);
  assert.deepEqual(contar(r),[0,0,0,0,0,1,0,1]);
  assert.equal(r.proximoPasso,'retomar_conteudo_pulado');
});
test('variante com classificação divergente permanece sem evidência e não quebra demais temas',()=>{
  const c=ctx([alias(item('a'),fis),item('b'),item('c',fis)],[feito('a',1,true)]);
  const res=foco(c,[pulo('a',3,'nao-estudei-conteudo')]);
  assert.equal(res.length,2);
  assert.ok(res.every(r=>r.acertosSemAjuda===0 && r.pulados===0 && r.proximoPasso==='coletar_evidencia'));
});
test('nome da prova com espaço e acento é preservado; acerto assistido recomenda exemplo novo',()=>{
  const c=ctx([item('a',mat,{prova:'Provão Paulista'})],[feito('a',1,true,{chute:true})],
    {prova:'Provão Paulista'});
  const [r]=foco(c);
  assert.equal(r.prova,'Provão Paulista');
  assert.deepEqual(contar(r),[0,0,1,0,0,0,0,1]);
  assert.equal(r.proximoPasso,'tentar_exemplo_novo_sem_ajuda');
});
test('pulo e resposta conflitantes ou evento futuro são recusados pela projeção existente',()=>{
  const c=ctx([item('a')],[feito('a',1,true)]);
  assert.throws(()=>foco(c,[pulo('a',2,null,{tentativaId:'r-a-1'})]),TypeError);
  assert.throws(()=>foco(c,[pulo('a',101)]),TypeError);
});
