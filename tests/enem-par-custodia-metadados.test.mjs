import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspecionarParEnemAzul,selarReferenciaEnemAzul} from '../motor/enem-par-custodia-metadados.mjs';

// Identidades e bytes sintéticos. Nenhum PDF, gabarito, exercício ou cadastro real.
const digest=s=>createHash('sha256').update(s).digest('hex');
const byteInfo=(s,paginas,estado='local_declarado')=>({estado,sha256:digest(s),
  bytes:Buffer.byteLength(s),paginas});
const proof=byteInfo('fixture-prova',32), sheet=byteInfo('fixture-folha',1);
const keys=['custodiaRealVerificada','folhaDefinitivaVerificada'];
const zeros=['comprovantesVerificados','anuladasConfirmadas','completas','aptas','liberados','pontuaveis','publicados'];
const fixGates=o=>{
  assert.equal(o.estado,'quarentena');
  for(const k of keys) assert.equal(o[k],false,k);
  for(const k of zeros) assert.equal(o[k],0,k);
  assert.ok(Object.isFrozen(o));
  for(const s of ['letra','resposta','gabarito','localRef','idCanonico','ocorrencia','pagina','sha256Prova','sha256Folha'])
    assert.ok(!Object.hasOwn(o,s),s);
};
function make(dia=1,edicao=2023,exclusions=[]) {
  const identidade={lote:'enem-'+edicao+'-regular-d'+dia+'-c'+(dia===1?1:7),edicao,
    anoAplicacao:edicao===2020?2021:edicao,aplicacao:'regular',dia,caderno:dia===1?'1 Azul':'7 Azul'};
  const posicoesCatalogo=[];
  const excluidas=exclusions.map(numero=>({numero,idioma:null}));
  for(let n=dia===1?1:91;n<=(dia===1?90:180);n++) {
    if(exclusions.includes(n)) continue;
    for(const idioma of dia===1&&n<=5?['en','es']:[null])
      posicoesCatalogo.push({numero:n,idioma,pagina:2+Math.floor((n-(dia===1?1:91))/4)});
  }
  const ref={schema:'prepara.enem-azul-referencia-documental/1',identidade,
    sha256Prova:proof.sha256,sha256Folha:sheet.sha256,posicoesCatalogo,exclusoesCatalogo:excluidas};
  const ent={schema:'prepara.enem-azul-recebimento-documental/1',modo:'fixture_sintetica_sem_recebimento',
    identidade:structuredClone(identidade),sha256Referencia:selarReferenciaEnemAzul(ref),versaoRecebimento:1,
    prova:null,folha:null,posicoesProva:[],posicoesFolha:[]};
  const todasFolha=[...posicoesCatalogo.map(({numero,idioma})=>({numero,idioma})),...excluidas];
  return {ref,ent,todasFolha};
}
function full(x) {
  x.ent.prova={...proof}; x.ent.folha={...sheet};
  x.ent.posicoesProva=structuredClone(x.ref.posicoesCatalogo);
  x.ent.posicoesFolha=structuredClone(x.todasFolha);
  return x;
}
const invalid=fn=>assert.throws(fn,/inválid/iu);

test('C1: 95 ocorrências, 90 por participante, ausência mantém campos separados',()=>{
  const {ref,ent}=make(); const o=inspecionarParEnemAzul(ref,ent);
  assert.equal(o.ocorrenciasNominais,95); assert.equal(o.posicoesPorParticipante,90);
  assert.equal(o.referenciasCatalogo,95); assert.equal(o.localizadoresProvaPendentes,95);
  assert.equal(o.localizadoresFolhaPendentes,95); assert.equal(o.provaDeclarada,false);
  assert.equal(o.parShaDeclarado,false); fixGates(o);
});
test('folha local isolada: 95 não substituem prova e não liberam',()=>{
  const {ref,ent,todasFolha}=make(1,2019);
  ent.folha={...sheet}; ent.posicoesFolha=todasFolha;
  const o=inspecionarParEnemAzul(ref,ent);
  assert.equal(o.folhaLocalDeclarada,true); assert.equal(o.localizadoresFolhaDeclarados,95);
  assert.equal(o.localizadoresProvaDeclarados,0); assert.equal(o.coberturaNominalDeclarada,false);
  assert.equal(o.parShaDeclarado,false); fixGates(o);
});
test('coluna de idioma ausente não pode ser convertida em comum ou duplicada',()=>{
  const {ref,ent,todasFolha}=make(); ent.folha={...sheet};
  ent.posicoesFolha=[{numero:1,idioma:null}]; invalid(()=>inspecionarParEnemAzul(ref,ent));
  ent.posicoesFolha=[todasFolha[0],todasFolha[0]]; invalid(()=>inspecionarParEnemAzul(ref,ent));
  ent.posicoesFolha=[{numero:1,idioma:'en',letra:'A'}]; invalid(()=>inspecionarParEnemAzul(ref,ent));
});
test('C7: exclusões do catálogo estão fora de prova útil e não são anulações confirmadas',()=>{
  const {ref,ent}=full(make(2,2025,[123,132,174]));
  const o=inspecionarParEnemAzul(ref,ent);
  assert.equal(o.ocorrenciasNominais,90); assert.equal(o.referenciasCatalogo,87);
  assert.equal(o.exclusoesCatalogo,3); assert.equal(o.localizadoresProvaDeclarados,87);
  assert.equal(o.localizadoresFolhaDeclarados,90); assert.equal(o.coberturaNominalDeclarada,true);
  fixGates(o);
  ent.posicoesProva.push({numero:123,idioma:null,pagina:12});
  invalid(()=>inspecionarParEnemAzul(ref,ent));
});
test('C7: não aceita lacuna não documentada, exclusão duplicada ou idioma',()=>{
  for(const mut of [
    r=>r.posicoesCatalogo.pop(),
    r=>r.exclusoesCatalogo.push({numero:123,idioma:null}),
    r=>r.posicoesCatalogo[0].idioma='en',
    r=>r.exclusoesCatalogo.push({numero:91,idioma:null})
  ]) { const {ref}=make(2,2025,[123]); mut(ref); invalid(()=>selarReferenciaEnemAzul(ref)); }
});
test('C1: referência exige conjunto EN/ES exato e proíbe exclusão se recorte não prevê',()=>{
  for(const mut of [
    r=>r.posicoesCatalogo.splice(1,1),
    r=>r.posicoesCatalogo[0].idioma='es',
    r=>r.posicoesCatalogo[10].idioma='en',
    r=>r.exclusoesCatalogo.push({numero:1,idioma:'en'})
  ]) { const {ref}=make(); mut(ref); invalid(()=>selarReferenciaEnemAzul(ref)); }
});
test('2020 edição e aplicação 2021 não são 2021 edição; cadernos e aplicações não se misturam',()=>{
  const {ref,ent}=make(1,2020);
  fixGates(inspecionarParEnemAzul(ref,ent));
  for(const m of [
    e=>e.identidade.anoAplicacao=2020,
    e=>delete e.identidade.anoAplicacao,
    e=>{e.identidade.edicao=2021;e.identidade.lote='enem-2021-regular-d1-c1';},
    e=>e.identidade.caderno='7 Azul',
    e=>e.identidade.aplicacao='reaplicacao',
    e=>e.identidade.dia=2
  ]) { const b=structuredClone(ent); m(b); invalid(()=>inspecionarParEnemAzul(ref,b)); }
});
test('SHA trocado, truncado, outra referência, páginas e tamanho inválidos são recusados',()=>{
  const {ref,ent}=full(make());
  for(const m of [
    e=>e.prova.sha256=sheet.sha256,
    e=>e.folha.sha256='0'.repeat(63),
    e=>e.sha256Referencia='0'.repeat(64),
    e=>e.prova.paginas=1,
    e=>e.folha.bytes=0,
    e=>e.prova.bytes=51*1024*1024,
    e=>e.folha.estado='verificado'
  ]) {const b=structuredClone(ent);m(b);invalid(()=>inspecionarParEnemAzul(ref,b));}
});
test('prova apenas RAM não vira persistente; localizadores não podem existir sem arquivo declarado',()=>{
  const {ref,ent}=make(1,2023);
  ent.prova={...proof,estado:'ram_declarado'};
  ent.posicoesProva=ref.posicoesCatalogo;
  const o=inspecionarParEnemAzul(ref,ent);
  assert.equal(o.provaLocalDeclarada,false); assert.equal(o.provaDeclarada,true);
  assert.equal(o.parShaDeclarado,false); fixGates(o);
  ent.prova=null; invalid(()=>inspecionarParEnemAzul(ref,ent));
});
test('página trocada ou locators duplicados/barrados não são cotejo documental',()=>{
  const {ref,ent}=full(make(2,2023,[164]));
  const wrong=structuredClone(ent);wrong.posicoesProva[0].pagina++;
  invalid(()=>inspecionarParEnemAzul(ref,wrong));
  const twin=structuredClone(ent);twin.posicoesProva.push(twin.posicoesProva[0]);
  invalid(()=>inspecionarParEnemAzul(ref,twin));
  const out=structuredClone(ent);out.posicoesFolha.push({numero:181,idioma:null});
  invalid(()=>inspecionarParEnemAzul(ref,out));
});
test('retomada idempotente e ordem canônica; mudar presença/versão não reutiliza relatório',()=>{
  const {ref,ent}=make(1,2023);
  const a=inspecionarParEnemAzul(ref,ent);
  assert.deepEqual(inspecionarParEnemAzul(ref,structuredClone(ent)),a);
  ent.prova={...proof,estado:'ram_declarado'}; ent.posicoesProva=[ref.posicoesCatalogo[0]];
  const b=inspecionarParEnemAzul(ref,ent);
  assert.notEqual(a.sha256Relatorio,b.sha256Relatorio); assert.equal(a.sha256Referencia,b.sha256Referencia);
  full({ref,ent,todasFolha:ref.posicoesCatalogo.map(({numero,idioma})=>({numero,idioma}))});
  const c=inspecionarParEnemAzul(ref,ent);
  const reord=structuredClone(ent);reord.posicoesProva.reverse();reord.posicoesFolha.reverse();
  const refRev=structuredClone(ref);refRev.posicoesCatalogo.reverse();
  assert.deepEqual(inspecionarParEnemAzul(refRev,reord),c);
  ent.versaoRecebimento=2;const d=inspecionarParEnemAzul(ref,ent);
  assert.notEqual(c.sha256Relatorio,d.sha256Relatorio); assert.equal(c.sha256Referencia,d.sha256Referencia);
  fixGates(d);
});
test('par com SHA declarado e posições parciais não vira cobertura completa',()=>{
  const {ref,ent}=make(2,2024,[129]);
  ent.prova={...proof};ent.folha={...sheet};
  const o=inspecionarParEnemAzul(ref,ent);
  assert.equal(o.parShaDeclarado,true); assert.equal(o.coberturaNominalDeclarada,false);
  assert.equal(o.localizadoresProvaPendentes,89);assert.equal(o.localizadoresFolhaPendentes,90);
  fixGates(o);
});
test('shape fechado na entrada, sem getters, campos de PII/chave, protótipos ou objetos ocultos',()=>{
  const {ref,ent}=full(make());
  for(const m of [
    e=>e.cpf='fixture-pii',
    e=>e.folha.chave='AAAAA',
    e=>e.posicoesProva[0].enunciado='fixture-body',
    e=>Object.defineProperty(e.folha,'oculto',{value:'fixture',enumerable:false}),
    e=>Object.setPrototypeOf(e.prova,{estoque:'fixture'})
  ]){const b=structuredClone(ent);m(b);invalid(()=>inspecionarParEnemAzul(ref,b));}
  const b=structuredClone(ent);let calls=0;
  Object.defineProperty(b.folha,'sha256',{enumerable:true,get(){calls++;return sheet.sha256;}});
  invalid(()=>inspecionarParEnemAzul(ref,b));assert.equal(calls,0);
});
test('modos têm domínios distintos, formato real continua metadados declarados',()=>{
  const {ref,ent}=full(make());
  const o=inspecionarParEnemAzul(ref,ent);
  ent.modo='recebimento_privado_declarado';
  const p=inspecionarParEnemAzul(ref,ent);
  assert.notEqual(o.sha256Manifesto,p.sha256Manifesto);
  assert.notEqual(o.sha256Relatorio,p.sha256Relatorio);fixGates(p);
});
