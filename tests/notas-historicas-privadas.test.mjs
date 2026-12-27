import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, linkSync, mkdtempSync, realpathSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { abrirNotasPrivadas, abrirNotasPrivadasEfemeras, inspecionarPacoteNotasPrivadas } from '../pesquisa/notas-historicas-privadas.mjs';

const schema='prepara.notas-historicas-privadas/1';
const comuns=['grupo','categoria','universidade','curso','campus','turno','semestre','chamada','modalidade_vaga'];
const ms={
 observacao:['pontuacao_final','acertos_1','acertos_2','acertos_3','redacao','classificacao'],
 oferta_referencia:['classificacao','vagas','candidatos','candidatos_por_vaga'],
 agregado:['valor_agregado','denominador'],
};
const fonte=(id='fixture-fonte-a',versao='v1',origem='titular_validada')=>({
 fonte_id:id,versao_fonte:versao,origem,validacao:'fornecida_pelo_titular',
 prova:'fixture-prova',ano_edicao:2098,ano_aplicacao:null,ano_ingresso:2099,
 sha256_fonte:null,modificado_em:'2026-12-25T12:00:00Z',
});
const cel=(v,formatted=null)=>({
 formatted,effective:v===null?null:typeof v==='number'?{numberValue:v}:
 typeof v==='boolean'?{boolValue:v}:{stringValue:v},
});
function registro(tipo,linha=2,extras={}){
 const celulas=Object.fromEntries([...comuns,...ms[tipo]].map(k=>[k,null]));
 Object.assign(celulas,{grupo:cel('G-exemplo','G-exemplo'),categoria:cel('L-exemplo','L-exemplo'),
  curso:cel('Curso sintético','Curso sintético'),campus:cel('Campus exemplo','Campus exemplo'),
  turno:cel('Dia','Dia'),semestre:cel('1º semestre','1º semestre'),chamada:cel('2ª chamada','2ª chamada'),
  modalidade_vaga:cel('Modalidade exemplo','Modalidade exemplo')});
 if(tipo==='observacao')Object.assign(celulas,{pontuacao_final:cel(42.125,'42,125'),
   acertos_1:cel('07','07'),acertos_2:cel(0,'0'),acertos_3:cel('1,234','1,234'),
   redacao:cel(null,''),classificacao:cel('Faixa sintética sem posição inequívoca','Faixa sintética')});
 if(tipo==='agregado')Object.assign(celulas,{valor_agregado:cel(18.5,'18,5'),denominador:cel(22,'22')});
 return {tipo,aba_id:'0',aba_nome:'Aba fictícia',linha,
  normalizados:{grupo:null,categoria:null,semestre:null,chamada:null,universidade_contexto:'IES fictícia'},
  celulas,escalas:Object.fromEntries(ms[tipo].map(k=>[k,'desconhecida'])),campos_retidos:[],
  ...(tipo==='agregado'?{metrica_agregada:'mediana_aprovados_relatada'}:{}),...extras};
}
const pacote=(registros,f=fonte())=>({schema,fonte:f,registros});
const erro=f=>assert.throws(f,/Pacote de notas históricas privadas inválido/);
const conflito=f=>assert.throws(f,/Conflito de versão ou linha de origem/);
const semConteudo=o=>{
 const s=JSON.stringify(o);
 assert.doesNotMatch(s,/fixture-fonte|Curso sintético|Faixa sintética|42[.,]125|Aba fictícia|fonte_id|aba_id|registro_digest/);
 assert.equal(o.publicados,0);
};
const cont=(db,observacao,oferta_referencia,agregado,fontes=1)=>{
 const r=db.resumo();assert.deepEqual(r.porTipo,{observacao,oferta_referencia,agregado});
 assert.equal(r.fontesVersoes,fontes);semConteudo(r);
};

test('três classes separadas, informação do titular não revalidada e nenhum conteúdo no resumo',()=>{
 const rows=[registro('observacao'),registro('oferta_referencia',3),registro('agregado',4)];
 const p=pacote(rows),antes=JSON.stringify(p),r=inspecionarPacoteNotasPrivadas(p);
 assert.deepEqual(r.porTipo,{observacao:1,oferta_referencia:1,agregado:1});
 assert.equal(r.notasReauditadas,0);semConteudo(r);assert.equal(JSON.stringify(p),antes);
 const db=abrirNotasPrivadasEfemeras();
 try{
  const i=db.importar(p);assert.deepEqual(i.inseridos,r.porTipo);semConteudo(i);
  cont(db,1,1,1);
  const rep=db.importar(structuredClone(p));assert.deepEqual(rep.inseridos,{observacao:0,oferta_referencia:0,agregado:0});
  assert.deepEqual(rep.repetidos,r.porTipo);cont(db,1,1,1);
  assert.equal(JSON.stringify(p),antes);
 }finally{db.fechar()}
});

test('idempotência por fonte/revisão/aba/linha, sem dedup por valor ou pessoa',()=>{
 const db=abrirNotasPrivadasEfemeras(),a=registro('observacao');
 try{
  db.importar(pacote([a]));db.importar(pacote([{...a,linha:3}]));db.importar(pacote([{...a,aba_id:'1'}]));
  db.importar(pacote([a],fonte('fixture-fonte-b')));db.importar(pacote([a],fonte('fixture-fonte-a','v2')));
  cont(db,5,0,0,3);assert.equal(db.resumo().fontesDistintas,2);
  erro(()=>db.importar(pacote([a,a])));cont(db,5,0,0,3);
  const ordem=Object.fromEntries(Object.entries(a.celulas).reverse());
  assert.equal(db.importar(pacote([{...a,celulas:ordem}])).repetidos.observacao,1);
  cont(db,5,0,0,3);
 }finally{db.fechar()}
});

test('conflitos de origem e mesma linha alterada não sobrescrevem; rollback de todo lote',()=>{
 const db=abrirNotasPrivadasEfemeras(),a=registro('observacao');
 try{
  db.importar(pacote([a]));
  const outra=structuredClone(a);outra.celulas.pontuacao_final=cel(99,'99');
  conflito(()=>db.importar(pacote([registro('oferta_referencia',100),outra])));
  cont(db,1,0,0);
  conflito(()=>db.importar(pacote([registro('oferta_referencia',2)])));
  conflito(()=>db.importar(pacote([registro('observacao',101)],{...fonte(),ano_ingresso:2098})));
  cont(db,1,0,0);
  assert.equal(db.importar(pacote([a])).repetidos.observacao,1);
 }finally{db.fechar()}
});

test('shape fechado, sem campos pessoais, fórmulas, URLs, getters ou células não declaradas',()=>{
 const a=registro('observacao'),p=pacote([a]);
 for(const alter of [
  r=>{r.celulas.campo_indefinido=cel('x')},
  r=>{r.celulas.pontuacao_final={formatted:'x',effective:{formulaValue:'=1'}}},
  r=>{r.celulas.pontuacao_final={formatted:'x',effective:{numberValue:Infinity}}},
  r=>{r.celulas.pontuacao_final={formatted:'x',effective:{numberValue:1,stringValue:'1'}}},
  r=>{r.celulas.curso=cel('https://example.invalid/arquivo')},
  r=>{r.escalas.pontuacao_final=null},
  r=>{r.normalizados.semestre=3},
  r=>{r.celulas.semestre=null;r.normalizados.semestre=1},
  r=>{r.celulas.universidade=cel('IES exemplo')}, // contexto e coluna contraditórios
  r=>{r.campos_retidos=['classificacao']}, // valor ainda presente
  r=>{r.extra_fixture='x'},
  r=>{Object.defineProperty(r,'oculto',{value:'x'})},
 ]){const b=structuredClone(a);alter(b);erro(()=>inspecionarPacoteNotasPrivadas(pacote([b])))}
 let getters=0;
 const b=structuredClone(a);Object.defineProperty(b,'tipo',{enumerable:true,get(){getters++;return 'observacao'}});
 erro(()=>inspecionarPacoteNotasPrivadas(pacote([b])));assert.equal(getters,0);
 const d=structuredClone(a);Object.defineProperty(d.celulas,'curso',{enumerable:true,get(){getters++;return null}});
 erro(()=>inspecionarPacoteNotasPrivadas(pacote([d])));assert.equal(getters,0);
 assert.equal(inspecionarPacoteNotasPrivadas(p).registros,1);
});

test('oferta sem nota não vira observação; modalidade de vaga não é capacidade; oficial só origem declarada',()=>{
 const o=registro('oferta_referencia');
 assert.equal(inspecionarPacoteNotasPrivadas(pacote([o])).porTipo.oferta_referencia,1);
 const indev=structuredClone(o);indev.celulas.pontuacao_final=cel(10);
 erro(()=>inspecionarPacoteNotasPrivadas(pacote([indev])));
 const a=registro('observacao');for(const k of ['pontuacao_final','acertos_1','acertos_2','acertos_3','redacao'])a.celulas[k]=null;
 erro(()=>inspecionarPacoteNotasPrivadas(pacote([a])));
 const g={...registro('agregado'),metrica_agregada:'nota_corte_oficial'};
 erro(()=>inspecionarPacoteNotasPrivadas(pacote([g])));
 assert.equal(inspecionarPacoteNotasPrivadas(pacote([g],fonte('fixture-oficial','v1','oficial_publicada_declarada'))).porTipo.agregado,1);
 const ret=registro('observacao');ret.celulas.classificacao=null;ret.campos_retidos=['classificacao'];
 assert.equal(inspecionarPacoteNotasPrivadas(pacote([ret])).registros,1);
});

// A partir daqui, só arquivos sintéticos em pasta temporária privada fora do
// checkout. Executar em ambiente gravável autorizado; não usar arquivos reais.
function pasta(t){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'prepara-notas-privadas-fixture-')));chmodSync(dir,0o700);
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
}

test('arquivo SQLite privado: reabrir, conferir valores/formatados e separação sem interpretação',t=>{
 const dir=pasta(t),c=join(dir,'historico.sqlite');
 const a=registro('observacao'),o=registro('oferta_referencia',3),g=registro('agregado',4);
 const p=pacote([a,o,g]);let db=abrirNotasPrivadas(c);
 try{db.importar(p);cont(db,1,1,1)}finally{db.fechar()}
 assert.equal(statSync(c).mode&0o077,0);
 db=abrirNotasPrivadas(c);
 try{
  assert.deepEqual(db.importar(p).repetidos,{observacao:1,oferta_referencia:1,agregado:1});
  cont(db,1,1,1);
 }finally{db.fechar()}
 const s=new DatabaseSync(c,{readOnly:true});
 try{
  const l=s.prepare('SELECT * FROM notas_linhas WHERE linha=?').get(2);
  assert.equal(l.fonte_id,p.fonte.fonte_id);assert.equal(l.versao_fonte,p.fonte.versao_fonte);assert.equal(l.aba_id,a.aba_id);
  assert.equal(l.universidade_raw,null);assert.equal(l.universidade_contexto,'IES fictícia');
  assert.equal(l.semestre,null);assert.equal(JSON.parse(l.semestre_raw),'1º semestre');
  assert.deepEqual(JSON.parse(l.celulas_json),a.celulas);
  assert.deepEqual(JSON.parse(l.escalas_json),a.escalas);
  assert.deepEqual(JSON.parse(l.campos_retidos_json),[]);
  const m=s.prepare('SELECT * FROM notas_observacoes').get();
  assert.equal(JSON.parse(m.pontuacao_final_raw),42.125);assert.equal(m.pontuacao_final_num,42.125);
  assert.equal(m.pontuacao_final_escala,'desconhecida');
  assert.equal(JSON.parse(m.acertos_1_raw),'07');assert.equal(m.acertos_1_num,7);
  assert.equal(JSON.parse(m.acertos_2_raw),0);assert.equal(m.acertos_2_num,0);
  assert.equal(JSON.parse(m.acertos_3_raw),'1,234');assert.equal(m.acertos_3_num,null);
  assert.equal(m.redacao_raw,null);assert.equal(m.redacao_num,null);
  assert.equal(JSON.parse(m.classificacao_raw),'Faixa sintética sem posição inequívoca');assert.equal(m.classificacao_num,null);
  const of=s.prepare('SELECT * FROM ofertas_referencias').get();
  assert.equal(of.vagas_raw,null);assert.equal(of.vagas_num,null);
  const lo=s.prepare('SELECT modalidade_vaga_raw FROM notas_linhas WHERE linha=3').get();
  assert.equal(JSON.parse(lo.modalidade_vaga_raw),'Modalidade exemplo');
  assert.equal(s.prepare('SELECT metrica_agregada FROM notas_agregados').get().metrica_agregada,'mediana_aprovados_relatada');
  assert.equal(s.prepare("SELECT count(*) AS n FROM notas_observacoes WHERE linha=3").get().n,0);
  assert.equal(s.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{s.close()}
});

test('arquivo fora do checkout e privativo, não seguir links ou abrir BD estranho',t=>{
 const dir=pasta(t),c=join(dir,'historico.sqlite');
 const recusa=p=>assert.throws(()=>abrirNotasPrivadas(p),/Arquivo de notas históricas privadas inválido/);
 recusa(':memory:');recusa('historico.sqlite');
 recusa(fileURLToPath(new URL('../prepara/nao-criar.sqlite',import.meta.url)));
 const db=abrirNotasPrivadas(c);db.fechar();
 const sy=join(dir,'link.sqlite');symlinkSync(c,sy);recusa(sy);
 const hl=join(dir,'hard.sqlite');linkSync(c,hl);recusa(hl);recusa(c);rmSync(hl);
 chmodSync(c,0o644);recusa(c);chmodSync(c,0o600);
 chmodSync(dir,0o755);recusa(c);chmodSync(dir,0o700);
 const estranho=join(dir,'estranho.sqlite');
 const s=new DatabaseSync(estranho);s.exec('CREATE TABLE fixture_estranha(x TEXT) STRICT;');s.close();chmodSync(estranho,0o600);
 recusa(estranho);
 const l=new DatabaseSync(estranho,{readOnly:true});
 try{assert.deepEqual(l.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r=>r.name),['fixture_estranha'])}finally{l.close()}
 const re=abrirNotasPrivadas(c);try{cont(re,0,0,0,0)}finally{re.fechar()}
});
