import test from 'node:test';
import assert from 'node:assert/strict';
import { criarConsultaBancoPrivado } from '../servidor/banco-privado-local.mjs';
import { fixture } from './banco-privado-imagens-fixture.mjs';

const call=(c,p)=>c(new URLSearchParams(p));
const lista=(c,p={})=>call(c,{acao:'listar',...p});
const ids=r=>r.linhas.map(x=>x.id).sort();

function banco({outroArte=false}={}){
 const d=fixture({comImagens:false});
 d.exec("INSERT INTO provas VALUES('enem','ENEM',2027,2027,NULL,NULL,1,'AZUL',NULL,NULL,6),('fv','FUVEST',2027,2026,NULL,1,1,'V1',NULL,NULL,1),('uc','UNICAMP',2027,2026,NULL,1,1,'QY',NULL,NULL,1);");
 const add=d.prepare("INSERT INTO questoes VALUES(?,?,?,NULL,?,?,NULL,'HOLD','FATUAL_HOLD','Modelo sintético',NULL,NULL,NULL,'Solução sintética',NULL,0,0,0,0)");
 add.run('en-arte','enem',1,'Arte','Manifestação cultural');
 add.run('en-artes','enem',2,'Artes','Composição visual');
 add.run('en-prob','enem',3,'Matemática','Probabilidade condicional');
 add.run('en-est','enem',4,'Matemática','ESTATÍSTICA descritiva');
 add.run('en-med','enem',5,'Matemática','Mediana de uma amostra');
 add.run('fv-artes','fv',1,'Artes','Expressão visual');
 if(outroArte)add.run('uc-arte','uc',1,'Arte','Expressão visual');
 return d;
}

test('faceta virtual Artes une só os dois rótulos ENEM sem duplicar IDs ou trocar a disciplina original',()=>{
 const d=banco();try{
  const c=criarConsultaBancoPrivado(d),all=lista(c);
  assert.equal(all.facetas.disciplina.filter(x=>x==='Artes').length,1);
  assert.equal(all.facetas.disciplina.includes('Arte'),false);
  for(const disciplina of ['Arte','Artes']){
   const l=lista(c,{exame:'ENEM',disciplina});assert.equal(l.total,2);
   assert.deepEqual(ids(l),['en-arte','en-artes']);assert.equal(l.linhas.length,2);
   assert.equal(l.linhas.find(x=>x.id==='en-arte').disciplina,'Arte');
   assert.equal(l.linhas.find(x=>x.id==='en-artes').disciplina,'Artes');
  }
  assert.equal(call(c,{acao:'detalhe',id:'en-arte'}).questao.disciplina,'Arte');
  assert.deepEqual(ids(lista(c,{disciplina:'Artes'})),['en-arte','en-artes','fv-artes']);
  assert.deepEqual(ids(lista(c,{exame:'FUVEST',disciplina:'Artes'})),['fv-artes']);
  assert.equal(lista(c,{exame:'FUVEST',disciplina:'Arte'}).total,0);
  assert.deepEqual(ids(lista(c,{exame:'ENEM',q:'Artes'})),['en-arte','en-artes']);
  assert.throws(()=>d.exec("UPDATE questoes SET disciplina='Artes' WHERE id='en-arte'"),/readonly/i);
 }finally{d.close();}
});
test('outro exame conserva Arte próprio e busca temática usa texto existente, sem inferência de habilidade',()=>{
 const d=banco({outroArte:true});try{
  const c=criarConsultaBancoPrivado(d),all=lista(c);
  assert.ok(all.facetas.disciplina.includes('Arte'));assert.ok(all.facetas.disciplina.includes('Artes'));
  assert.deepEqual(ids(lista(c,{exame:'UNICAMP',disciplina:'Arte'})),['uc-arte']);
  assert.equal(lista(c,{exame:'UNICAMP',disciplina:'Artes'}).total,0);
  assert.deepEqual(ids(lista(c,{exame:'ENEM',q:'Probabilidade'})),['en-prob']);
  assert.deepEqual(ids(lista(c,{exame:'ENEM',q:'estatistica'})),['en-est']);
  assert.deepEqual(ids(lista(c,{exame:'ENEM',q:'mediana'})),['en-med']);
  assert.equal(lista(c,{exame:'ENEM',q:'Habilidade oficial inventada'}).total,0);
  assert.equal(lista(c,{exame:'ENEM',disciplina:"Artes' OR 1=1"}).total,0);
  assert.equal(call(c,{acao:'detalhe',id:'en-est'}).questao.habilidade,null);
 }finally{d.close();}
});
