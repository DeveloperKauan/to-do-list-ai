import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {selarArtefatoEditorial} from '../motor/conteudo.mjs';
import {criarTagsPrivadasProvao,vocabularioTagsProvaoV1,pinoVocabularioTagsProvaoV1}
  from '../pesquisa/provao-tags-privadas.mjs';
const indice=JSON.parse(readFileSync(new URL('../prepara/acervo-provao.json',import.meta.url),'utf8'));
const refs=abrirIndiceProvao(indice).itens;
const modo='fixture_sintetica_sem_efeito';
const pino=pinoVocabularioTagsProvaoV1;
const refDe=r=>({id:r.id,cadernoId:r.cadernoId,numero:r.numero,paginaPdf:r.pagina,
  disciplina:r.disciplina,idiomaDocumentado:r.idiomaDocumentado});
const m1=refs.find(r=>r.edicao===2025&&r.codigo==='251'&&r.disciplina==='Matemática');
const m2=refs.find(r=>r.edicao===2025&&r.codigo==='261'&&r.numero===m1.numero&&r.disciplina==='Matemática');
const en=refs.find(r=>r.idiomaDocumentado==='en');
const b=refs.find(r=>r.edicao===2026&&r.disciplina==='Biologia');
const row=(r,codigos,estado='sugerida_pendente',motivoRetencao=null,revisao=null)=>
  ({referencia:refDe(r),codigos,estado,motivoRetencao,revisao});
const selo=(m,r)=>selarArtefatoEditorial({schema:'prepara.vinculo-assunto-provao/2',
  modo:m.modo,indiceSha256:m.indiceSha256,vocabulario:m.vocabulario,
  versaoLote:m.versaoLote,referencia:r.referencia,codigos:[...r.codigos].sort(),
  revisao:{registro:r.revisao.registro,tipo:r.revisao.tipo}});
function declarar(m,r,registro='rev-abcdef0123456789'){
  r.estado='revisao_editorial_declarada';
  r.revisao={registro,tipo:'editorial_declarada_sem_verificacao',seloVinculo:null};
  r.revisao.seloVinculo=selo(m,r);
}
function fixture(){
  const m={schema:'prepara.tags-provao-privadas/2',modo,estado:'quarentena',
    indiceSha256:selarArtefatoEditorial(indice),vocabulario:{...pino},versaoLote:1,vinculos:[
      row(m1,['mat.geometria-medidas','mat.numeros-proporcionalidade']),
      row(m2,['mat.algebra-funcoes']),
      row(en,['en.compreensao-textual']),
      row(b,[],'retida','reserva_editorial')
    ]};
  declarar(m,m.vinculos[1]);
  return m;
}
const abrir=(m=fixture(),i=indice)=>criarTagsPrivadasProvao({indicePublico:i,manifesto:m});
const invalido=fn=>assert.throws(fn,/Vínculo privado de assunto inválido|Acervo Provão incompatível/);
const gates=f=>['revisaoVerificada','qaHumana','publicavel','treinoAtivo','pontuavel'].every(k=>f[k]===false);

test('vocabulário V1 fechado, versionado, imutável, amplo e declarado não oficial',()=>{
  const v=vocabularioTagsProvaoV1;
  assert.equal(v.estado,'proposta_documental_nao_oficial');
  assert.equal(pino.sha256,selarArtefatoEditorial(v));
  assert.equal(v.versao,1);assert.equal(pino.id,v.id);
  assert.equal(new Set(v.entradas.map(e=>e.codigo)).size,v.entradas.length);
  assert.ok([...new Set(refs.map(r=>r.disciplina))].every(d=>v.entradas.some(e=>e.disciplinas.includes(d))));
  assert.ok([v,v.entradas,v.entradas[0],v.entradas[0].disciplinas,pino].every(Object.isFrozen));
  assert.throws(()=>v.entradas[0].rotulo='SENTINELA');
});

test('status e contagem: pendente, revisão só declarada, reserva e ausência; zero promoção',()=>{
  const r=abrir(), f1=r.consultar(m1.id), f2=r.consultar(m2.id), f3=r.consultar(en.id), f4=r.consultar(b.id);
  assert.equal(r.resumo.referenciasConsulta,2107);
  assert.equal(r.resumo.registros,4);
  assert.equal(r.resumo.pendentes,2);
  assert.equal(r.resumo.revisoesDeclaradas,1);
  assert.equal(r.resumo.retidas,1);
  assert.equal(r.resumo.semRegistro,2103);
  assert.equal(r.resumo.vinculosAssunto,4);
  for(const k of ['revisoesVerificadas','qaHumanaVerificada','publicaveis','treinoAtivo','pontuaveis'])
    assert.equal(r.resumo[k],0);
  assert.equal(f1.estado,'sugerida_pendente');
  assert.deepEqual(f1.ficha.assuntos.map(x=>x.codigo),['mat.geometria-medidas','mat.numeros-proporcionalidade']);
  assert.equal(f2.estado,'revisao_editorial_declarada');
  assert.equal(f2.ficha.revisaoEditorialDeclarada,true);
  assert.equal(f3.ficha.assuntos[0].codigo,'en.compreensao-textual');
  assert.equal(f4.estado,'retida');assert.deepEqual(f4.ficha.assuntos,[]);
  assert.ok([f1,f2,f3,f4].every(f=>gates(f.ficha)&&f.ficha.classificacao==='sugerida'));
  const outro=refs.find(x=>![m1.id,m2.id,en.id,b.id].includes(x.id));
  assert.deepEqual(r.consultar(outro.id),{modo,estado:'sem_registro',ficha:null});
  assert.deepEqual(r.consultar('nao-existe'),{modo,estado:'indisponivel',ficha:null});
});

test('identidade exata e exclusões: não cruzar variantes, página, disciplina, língua, ou id',()=>{
  for(const alterar of [
    m=>m.vinculos[0].referencia.id=m2.id,
    m=>m.vinculos[0].referencia.cadernoId=m2.cadernoId,
    m=>m.vinculos[0].referencia.numero++,
    m=>m.vinculos[0].referencia.paginaPdf++,
    m=>m.vinculos[0].referencia.disciplina='Física',
    m=>m.vinculos[2].referencia.idiomaDocumentado=null,
    m=>m.vinculos[0].referencia.id='provao-sp-2025-seed2503-serie2-principal-v1-d2-c251-q05',
    m=>m.vinculos[0].referencia.id='provao-sp-2026-seed2602-serie2-principal-v1-d1-c201-q01',
    m=>m.vinculos.push(structuredClone(m.vinculos[0]))
  ]){const x=fixture();alterar(x);invalido(()=>abrir(x));}
  assert.notEqual(m1.id,m2.id);
  assert.equal(m1.numero,m2.numero);
  assert.notDeepEqual(abrir().consultar(m1.id).ficha.assuntos,abrir().consultar(m2.id).ficha.assuntos);
});

test('código desconhecido, disciplina divergente, livre ou duplicado não é etiqueta',()=>{
  for(const alter of [
    m=>m.vinculos[0].codigos=['mat.inventado'],
    m=>m.vinculos[0].codigos=['bio.ecologia'],
    m=>m.vinculos[0].codigos=['MAT.GEOMETRIA-MEDIDAS'],
    m=>m.vinculos[0].codigos=['mat.geometria-medidas','mat.geometria-medidas'],
    m=>m.vinculos[0].codigos=['texto livre de questão'],
    m=>m.vinculos[0].codigos=[],
    m=>m.vinculos[0].codigos=null,
    m=>m.vinculos[0].rotulo='texto livre',
    m=>m.vinculos[0].referencia.assunto='texto livre',
    m=>m.vinculos[3].codigos=['bio.ecologia'],
    m=>m.vinculos[3].motivoRetencao='explicação livre',
    m=>m.vinculos[0].motivoRetencao='visual_pendente'
  ]){const x=fixture();alter(x);invalido(()=>abrir(x));}
});

test('preimagem do selo impede reutilização de revisão antiga após mudança de lote, modo, tag, catálogo ou vocabulario',()=>{
  const m=fixture();
  for(const alterar of [
    x=>x.versaoLote++,
    x=>x.modo='projecao_privada_declarada',
    x=>x.vinculos[1].codigos=['mat.estatistica-probabilidade'],
    x=>x.vinculos[1].codigos.push('mat.geometria-medidas'),
    x=>x.vinculos[1].referencia=refDe(refs.find(r=>r.edicao===2024&&r.disciplina==='Matemática')),
    x=>x.vocabulario.versao++,
    x=>x.vocabulario.sha256='0'.repeat(64),
    x=>x.indiceSha256='0'.repeat(64)
  ]){const x=structuredClone(m);alterar(x);invalido(()=>abrir(x));}
  const novo=structuredClone(indice);
  novo.edicoes.find(e=>e.edicao===2026).cadernos[0].itens[0][4]+=' (rev)';
  const x=fixture();
  invalido(()=>abrir(x,novo));
  x.indiceSha256=selarArtefatoEditorial(novo);
  invalido(()=>abrir(x,novo)); // mesmo com novo pino, revisão antiga não se reaproveita
  declarar(x,x.vinculos[1]);
  assert.equal(abrir(x,novo).resumo.revisoesDeclaradas,1);
  const y=fixture();y.versaoLote++;declarar(y,y.vinculos[1]);
  assert.equal(abrir(y).resumo.versaoLote,2);
});

test('revisão não é autoridade: exige declaração própria exata e sem alias reutilizado',()=>{
  for(const alterar of [
    x=>x.vinculos[0].estado='revisao_editorial_declarada',
    x=>x.vinculos[1].revisao=null,
    x=>x.vinculos[1].revisao.tipo='humana_verificada',
    x=>x.vinculos[1].revisao.registro='nome-livre',
    x=>x.vinculos[1].revisao.registro='rev-2222222222222222', // válido, selo antigo
    x=>x.vinculos[1].revisao.seloVinculo='0'.repeat(64),
    x=>x.vinculos[1].revisao.aprovada=true,
    x=>x.vinculos[0].revisao=structuredClone(x.vinculos[1].revisao),
    x=>declarar(x,x.vinculos[0],x.vinculos[1].revisao.registro),
    x=>x.vinculos[3].revisao=structuredClone(x.vinculos[1].revisao),
    x=>x.vinculos[1].estado='aprovada'
  ]){const x=fixture();alterar(x);invalido(()=>abrir(x));}
  const aliasNovo=fixture();
  declarar(aliasNovo,aliasNovo.vinculos[1],'rev-2222222222222222');
  assert.equal(abrir(aliasNovo).resumo.revisoesDeclaradas,1); // declaração nova, ainda não verificada
  const antiga=fixture();antiga.schema='prepara.tags-provao-privadas/1';
  invalido(()=>abrir(antiga)); // V1 não é silenciosamente lida
  const seloAntigo=fixture(), rv=seloAntigo.vinculos[1];
  rv.revisao.seloVinculo=selarArtefatoEditorial({schema:'prepara.vinculo-assunto-provao/1',
    modo:seloAntigo.modo,indiceSha256:seloAntigo.indiceSha256,vocabulario:seloAntigo.vocabulario,
    versaoLote:seloAntigo.versaoLote,referencia:rv.referencia,codigos:[...rv.codigos].sort()});
  invalido(()=>abrir(seloAntigo)); // V1 seal cannot be copied into V2
  const real=fixture();real.modo='projecao_privada_declarada';declarar(real,real.vinculos[1]);
  const r=abrir(real);
  assert.equal(r.consultar(m2.id).modo,real.modo);
  assert.ok(gates(r.consultar(m2.id).ficha));
  assert.equal(r.resumo.revisoesVerificadas,0);
});

test('ordens diferentes e mutação posterior não alteram snapshot, sem mudar catálogo público',()=>{
  const inicial=JSON.stringify(indice);
  const m=fixture();const r=abrir(m);const antes=JSON.stringify(r.consultar(m1.id));
  const y=fixture();y.vinculos.reverse();y.vinculos.find(v=>v.referencia.id===m1.id).codigos.reverse();
  assert.deepEqual(abrir(y).consultar(m1.id),r.consultar(m1.id));
  assert.deepEqual(abrir(y).resumo,r.resumo);
  m.vinculos[0].codigos[0]='bio.ecologia';m.vinculos[0].estado='aprovada';
  assert.equal(JSON.stringify(r.consultar(m1.id)),antes);
  assert.equal(JSON.stringify(indice),inicial);
  const f=r.consultar(m1.id);
  assert.ok([r,r.resumo,f,f.ficha,f.ficha.assuntos,f.ficha.assuntos[0]].every(Object.isFrozen));
});

test('forma fechada e saída allowlist: nenhuma resposta/texto/arquivo/alias/hash ou campo oculto',()=>{
  let chamadas=0;
  for(const alterar of [
    m=>m.resposta_provisoria='E',m=>m.vinculos[0].texto='SENTINELA',m=>m.vinculos[0].liberado=true,
    m=>m.vinculos[0].referencia.url='https://example.com',
    m=>m.vinculos[0].resolucao='SENTINELA',m=>m.vinculos[0].arquivo='SENTINELA',
    m=>Object.defineProperty(m.vinculos[0],'pii',{value:'SENTINELA'}),
    m=>Object.defineProperty(m.vinculos[0],'codigos',{enumerable:true,get(){chamadas++;return []}}),
    m=>Object.defineProperty(m.vinculos[0].referencia,'id',{enumerable:true,get(){chamadas++;return m1.id}}),
    m=>Object.defineProperty(m.vinculos[0].codigos,'0',{enumerable:true,get(){chamadas++;return 'mat.geometria-medidas'}}),
    m=>m.vinculos[Symbol('extra')]='SENTINELA',
    m=>m.vocabulario.rotulos={},m=>m.versaoLote=null,m=>m.estado='publicado'
  ]){const x=fixture();alterar(x);invalido(()=>abrir(x));}
  invalido(()=>criarTagsPrivadasProvao({indicePublico:indice,manifesto:fixture(),segredo:'SENTINELA'}));
  invalido(()=>criarTagsPrivadasProvao(Object.defineProperty({indicePublico:indice},'manifesto',
    {enumerable:true,get(){chamadas++;return fixture()}})));
  assert.equal(chamadas,0);
  const m=fixture(),r=abrir(m);const s=JSON.stringify({resumo:r.resumo,f:r.consultar(m2.id)});
  for(const t of ['SENTINELA','rev-abcdef','seloVinculo','indiceSha256','sha256','https:',
    m.vinculos[1].revisao.seloVinculo,pino.sha256,'resposta_provisoria','arquivo','resolucao'])
    assert.ok(!s.includes(t),t);
  assert.deepEqual(Object.keys(r).sort(),['consultar','resumo']);
  for(const id of [null,{},'../test','https://example.com','x y']) invalido(()=>r.consultar(id));
});

test('manifesto vazio não inventa cobertura nem tags de sugestões existentes',()=>{
  const m=fixture();m.vinculos=[];
  const r=abrir(m);
  assert.equal(r.resumo.semRegistro,2107);
  assert.equal(r.resumo.vinculosAssunto,0);
  assert.equal(r.consultar(m1.id).estado,'sem_registro');
  assert.equal(r.consultar(en.id).ficha,null);
});
