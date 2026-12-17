import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const unb=ler('../bases/unb/consulta-2027-2-d1-conhecimentos-i.json');
const ufu=ler('../bases/ufu/consulta-2026-2-tipo-1.json');
function ler(path){return JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));}
const shape=(obj,campos)=>assert.deepEqual(Object.keys(obj).sort(),campos.split(' ').sort());
function verificarContagem(d,porAluno,comuns,porIdioma,refs,idiomas){
  const c=d.cobertura;
  assert(c.questoesPorParticipante===porAluno,'Denominador por participante errado');
  assert.equal(c.comunsPorParticipante+c.porIdiomaEscolhido,c.questoesPorParticipante);
  assert.equal(c.comunsPorParticipante,comuns); assert.equal(c.porIdiomaEscolhido,porIdioma);
  assert.equal(c.referenciasNoRecorte,refs); assert.deepEqual(c.idiomasNoCaderno,idiomas);
}
test('UnB: 20 por participante e 60 só somando as três opções de Conhecimentos I',()=>{
  const conferir=x=>verificarContagem(x,20,0,20,60,['Inglês','Espanhol','Francês']);
  conferir(unb);assert.match(unb.recorte,/Conhecimentos I\./u);
  assert.match(unb.fatos.join(' '),/não abrange Conhecimentos II nem o segundo dia/u);
  const m=structuredClone(unb);m.cobertura.questoesPorParticipante=60;assert.throws(()=>conferir(m),/Denominador/);
});
test('UFU: 65 por participante e apenas as opções que constam no caderno Tipo 1',()=>{
  const conferir=x=>verificarContagem(x,65,60,5,null,['Espanhol','Inglês']);
  conferir(ufu);
  assert.equal(ufu.recorte,'1ª fase, prova objetiva, caderno Tipo 1. A redação não faz parte do recorte.');
  assert.deepEqual(ufu.fatos,[
    'Cada candidato responde 65 questões objetivas: 60 comuns e 5 da língua escolhida entre as opções do caderno.',
    'O caderno Tipo 1 consultado contém as opções de Inglês e Espanhol.',
  ]);
  const m=structuredClone(ufu);m.cobertura.questoesPorParticipante=75;assert.throws(()=>conferir(m),/Denominador/);
});
test('inventário estrito: não carrega dados de item, resposta, arquivos internos ou integração',()=>{
  const autorizadas={
   unb:{
    indice_oficial:'https://www.cebraspe.org.br/vestibulares/vestunb_27/',
    calendario_oficial:'https://cdn.cebraspe.org.br/vestibulares/vestunb_27/arquivos/0608EDE1E1F4682D055DBE91607585EDE8C588152D78C56DB01D42C53F4623D5.html',
    caderno_oficial:'https://cdn.cebraspe.org.br/vestibulares/vestunb_27/arquivos/9B694377DD3F45321F69928C1BBB8AC9BA96DC854F217EF06DA05C69E53C87A3.pdf',
   },
   ufu:{
    comunicado_oficial:'https://comunica.ufu.br/noticias/2026/05/ufu-conclui-provas-do-vestibular-20262-confira-cronograma-e-os-proximos-passos',
    caderno_oficial:'https://www.portalselecao.ufu.br/servicos/arquivo_administrativo/download/3ac44bdb7fb0bbd5c8b3f4db0218d05e',
   },
  };
  for(const p of [unb,ufu]){
   const fonte=autorizadas[p.prova];assert(fonte);
   shape(p,'schema prova edicao titulo recorte cobertura fatos fontes');
   shape(p.cobertura,'questoesPorParticipante comunsPorParticipante porIdiomaEscolhido referenciasNoRecorte idiomasNoCaderno');
   assert.equal(p.schema,'prepara.inventario-documental.v1');
   assert.equal(p.fontes.length,Object.keys(fonte).length);
   for(const f of p.fontes){
    shape(f,'papel url');assert.equal(f.url,fonte[f.papel]);
   }
   assert.deepEqual(Object.fromEntries(p.fontes.map(f=>[f.papel,f.url])),fonte);
   const texto=[p.titulo,p.recorte,...p.fatos];
   assert(texto.every(t=>typeof t==='string'&&t.length<=240));
   assert.doesNotMatch(texto.join(' '),/https?:|\/tmp\/|\/workspace\/|libfile|b812c|3e41fe4|cpf|run[_-]?tag|\bQ\d{1,3}\b|\bpágina\s*\d+|indicador de nota/iu);
  }
});
