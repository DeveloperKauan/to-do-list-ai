import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {criarConsultaPrivadaProvao} from '../pesquisa/provao-consulta-privada.mjs';
import {abrirIndiceProvao} from '../prepara/acervo-provao-indice.js';
import {selarArtefatoEditorial} from '../motor/conteudo.mjs';
import {pinoVocabularioTagsProvaoV1} from '../pesquisa/provao-tags-privadas.mjs';

const indice=JSON.parse(readFileSync(new URL('../prepara/acervo-provao.json',import.meta.url),'utf8'));
const original=abrirIndiceProvao(indice);
const modo='fixture_sintetica_sem_recebimento';
const sha=x=>createHash('sha256').update(x).digest('hex');
const fixture=(ano=2026,codigo='101')=>{
  const c=indice.edicoes.find(e=>e.edicao===ano).cadernos.find(c=>c.codigo===codigo);
  const caderno_id=c.id, aplicacao=c.aplicacao==='principal'?'principal':'reaplicacao',
    dia=c.dia===1?'ling-nat':'mat-hum',serie=c.serie;
  const f=(papel,paginas)=>({fonte_id:'privado-alias-'+papel,caderno_id,edicao:ano,aplicacao,serie,dia,papel,
    sha256:sha('SENTINELA DOCUMENTO '+papel+c.id),tamanho_bytes:50,paginas,custodia_verificada:1});
  const pos=new Map(c.itens.map(([n,p])=>[n,p]));
  const q=(n,tipo_conteudo)=>({id:c.id+'-q'+String(n).padStart(2,'0'),caderno_id,posicao:n,pagina_pdf:pos.get(n),
    prova_fonte:'privado-alias-prova',folha_fonte:'privado-alias-gabarito',tipo_conteudo,
    revisao_status:'privada_pendente',folha_definitiva:0,treino_ativo:0,pontuavel:0,publicado:0});
  const questoes=[q(1,'texto_conferido'),q(2,'recorte_integral_texto_auxiliar'),q(3,'texto_com_recorte_contexto')];
  const visual=(questao_id,asset_id,tipo,bytes)=>({questao_id,asset_id,tipo,
    sha256:sha(bytes),tamanho_bytes:Buffer.byteLength(bytes)});
  const imagens=[visual(questoes[0].id,'sentinela-asset1','recorte_contexto','SENTINELA VISUAL A'),
    visual(questoes[1].id,'sentinela-asset1','recorte_contexto','SENTINELA VISUAL A'),
    visual(questoes[1].id,'sentinela-asset2','recorte_integral','SENTINELA VISUAL B')];
  const reservas=Array.from({length:(c.dia===1?48:42)-3},(_,i)=>({caderno_id,
    posicao:i+4,pagina_pdf:pos.get(i+4)??null}));
  return {schema:'prepara.provao-rascunho-metadados/1',modo,caderno_id,anoAplicacao:ano,
    versaoRecebimento:1,fontes:[f('prova',c.paginas_pdf??Math.max(...c.itens.map(x=>x[1]))),f('gabarito',1)],
    questoes,imagens,reservas};
};
const abrir=(projecoes=[], m=modo)=>criarConsultaPrivadaProvao({indicePublico:indice,modo:m,projecoes});
const semGates=f=>['conteudoDisponivel','respostaDisponivel','estruturaVerificada','apoioVerificado',
  'folhaDefinitiva','direitosVerificados','qaHumana','treinoAtivo','pontuavel','publicado'].every(k=>f[k]===false);
const consulta=(estado,extras={})=>({filtros:{estado:[estado],...extras}});
const captura=(fn)=>assert.throws(fn,/Consulta privada de revisão inválida|Projeção documental de rascunho inválida|Manifesto de recebimento inválido/);

test('busca documental sobre projeção validada: facetas, AND/OR, acentos e página estável',()=>{
  const a=fixture(2026,'101'),b=fixture(2025,'151');
  const r=abrir([a,b]);
  assert.equal(r.resumo.candidatasPrivadas,6);
  const c=r.buscar(consulta('candidata_privada_retida',{edicao:['2025','2026']}));
  assert.equal(c.total,6);
  assert.deepEqual(c.itens.map(x=>x.id),[...a.questoes,...b.questoes].map(x=>x.id));
  assert.ok(c.itens.every(semGates));
  assert.equal(c.facetas.edicao.reduce((s,x)=>s+x.total,0),6);
  assert.equal(r.buscar(consulta('candidata_privada_retida',{cadernoId:[a.caderno_id]})).total,3);
  const f=c.itens[0],disc=f.disciplina.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const c1=r.buscar(consulta('candidata_privada_retida',{disciplina:[disc]}));
  assert.ok(c1.itens.some(x=>x.id===f.id));
  const all=r.buscar({filtros:{cadernoId:[a.caderno_id]}});
  assert.equal(all.total,48);assert.equal(all.itens.length,12);assert.equal(all.proximo,12);
  const next=r.buscar({filtros:{cadernoId:[a.caderno_id]},cursor:all.proximo});
  assert.equal(next.itens[0].numero,13);assert.equal(next.proximo,24);
  assert.ok(next.itens.every(x=>!all.itens.some(y=>y.id===x.id)));
  assert.equal(r.buscar({termo:'Q01',filtros:{cadernoId:[a.caderno_id]}}).total,1);
  assert.equal(r.buscar({termo:'SENTINELA DOCUMENTO'}).total,0);
  const porAssunto=c.itens.find(x=>x.assunto!==null && x.habilidade!==null);
  assert.ok(porAssunto);
  const tag=r.buscar({filtros:{cadernoId:[a.caderno_id],assunto:[porAssunto.assunto],habilidade:[porAssunto.habilidade]}});
  assert.ok(tag.itens.some(x=>x.id===porAssunto.id));
});

test('partição nominal não ressuscita exclusões, nem conta posições não recebidas como completas',()=>{
  const a=fixture(2023,'011');const r=abrir([a]);
  assert.equal(r.resumo.referenciasConsulta,2107);
  assert.equal(r.resumo.cadernosProjetados,1);
  assert.equal(r.resumo.posicoesNominaisProjetadas,48);
  assert.equal(r.resumo.reservasForaIndice,1);
  assert.equal(r.resumo.candidatasPrivadas,3);
  assert.equal(r.resumo.reservasReferenciadas,44);
  assert.equal(r.resumo.referenciasSemProjecao,2060);
  for(const k of ['completas','aptas','liberadas','pontuaveis','publicadas']) assert.equal(r.resumo[k],0);
  assert.equal(r.buscar({filtros:{cadernoId:[a.caderno_id]}}).total,47);
  assert.deepEqual(r.previsualizar(a.caderno_id+'-q48'),{modo,estado:'indisponivel',ficha:null});
  const e=abrir();
  assert.equal(e.resumo.referenciasSemProjecao,2107);
  assert.equal(e.resumo.candidatasPrivadas,0);
});

test('prévia por ID é somente metadados; identidade, status e ausência de idioma/tema são preservados',()=>{
  const a=fixture(2024,'151');const r=abrir([a]);
  const f=r.previsualizar(a.questoes[1].id);
  assert.equal(f.estado,'somente_metadados');
  assert.equal(f.ficha.estado,'candidata_privada_retida');
  assert.equal(f.ficha.tipoConteudo,'recorte_integral_texto_auxiliar');
  assert.equal(f.ficha.vinculosMidiaDeclarados,2);
  assert.equal(f.ficha.idiomaDocumentado,null);
  assert.equal(f.ficha.assunto,null);
  assert.equal(f.ficha.habilidade,null);
  assert.ok(semGates(f.ficha));
  const rs=r.previsualizar(a.caderno_id+'-q04').ficha;
  assert.equal(rs.estado,'reserva_privada');
  assert.equal(rs.tipoConteudo,null);assert.equal(rs.vinculosMidiaDeclarados,0);
  const u=original.itens.find(x=>x.cadernoId!==a.caderno_id);
  assert.equal(r.previsualizar(u.id).ficha.estado,'consulta_sem_projecao');
  assert.equal(r.previsualizar(u.id).ficha.vinculosMidiaDeclarados,null);
  assert.equal(r.previsualizar('nao-existe').ficha,null);
  assert.equal(r.previsualizar(a.questoes[2].id).ficha.vinculosMidiaDeclarados,0);
  assert.equal(r.previsualizar(a.questoes[2].id).ficha.estado,'candidata_privada_retida');
  assert.equal(r.buscar({filtros:{cadernoId:[a.caderno_id],idiomaDocumentado:['nao_documentado']}}).total,42);
  const en=original.itens.find(x=>x.idiomaDocumentado==='en');
  assert.ok(en);
  assert.equal(r.previsualizar(en.id).ficha.idiomaDocumentado,'en');
  assert.equal(r.buscar({filtros:{idiomaDocumentado:['pt']}}).total,0);
});

test('DTO e snapshot não revelam aliases, hashes, URLs, payload nem referências mutáveis',()=>{
  const a=fixture();const r=abrir([a]);
  const id=a.questoes[0].id, prev=r.previsualizar(id),
    result=r.buscar(consulta('candidata_privada_retida')), before=JSON.stringify(result);
  const out=JSON.stringify({prev,result,resumo:r.resumo});
  for(const secret of ['privado-alias','sentinela-asset','SENTINELA','https:','sha256',
    'resposta_provisoria','alternativas_json','pacote_json','visualRefs','fontes',
    a.fontes[0].sha256,a.imagens[0].sha256]) assert.ok(!out.includes(secret),secret);
  a.questoes[0].tipo_conteudo='outro';a.imagens.length=0;a.questoes[0].publicado=1;
  assert.equal(JSON.stringify(r.buscar(consulta('candidata_privada_retida'))),before);
  assert.ok([r,r.resumo,result,result.itens,result.itens[0],result.facetas,prev,prev.ficha,
    result.facetas.estado,result.facetas.estado[0]].every(Object.isFrozen));
  assert.deepEqual(Object.keys(r).sort(),['buscar','previsualizar','resumo']);
});

test('modo explícito, caderno duplicado e projeção promovida são recusados',()=>{
  const a=fixture();captura(()=>abrir([a,a]));
  const real=structuredClone(a);real.modo='recebimento_privado_declarado';
  captura(()=>abrir([a,real]));
  captura(()=>abrir([a],real.modo));
  const r=abrir([real],real.modo);
  assert.equal(r.resumo.modo,real.modo);
  assert.equal(r.previsualizar(a.questoes[0].id).modo,real.modo);
  for(const alterar of [
    p=>p.questoes[0].resposta_provisoria='E',
    p=>p.questoes[0].texto='SENTINELA',
    p=>p.imagens[0].bytes=Buffer.from('SENTINELA'),
    p=>p.questoes[0].treino_ativo=1,
    p=>p.questoes[0].folha_definitiva=1,
    p=>p.fontes[1].caderno_id=fixture(2025,'101').caderno_id,
    p=>p.reservas.pop()
  ]){const x=fixture();alterar(x);captura(()=>abrir([x]));}
});

test('filtros fechados, sem entrada oculta, nula, getter ou SQL; ausência não amplia consulta',()=>{
  const r=abrir([fixture()]);let calls=0;
  for(const q of [null,[],{termo:null},{filtros:null},{cursor:null},{cursor:-1},{cursor:'0'},
    {termo:'a\u0000'},{filtros:{resposta:['A']}},{filtros:{estado:[]}},
    {filtros:{disciplina:['']}},{filtros:{edicao:[2026]}},{filtros:{edicao:[' 2026']}},
    {filtros:{estado:['x'.repeat(281)]}},{filtros:{edicao:['2026'],[Symbol('hidden')]:[]}},
    Object.create({filtros:{estado:['candidata_privada_retida']}}),
    Object.defineProperty({},'termo',{get(){calls++;return ''},enumerable:true}),
    Object.defineProperty({filtros:{}},'segredo',{value:'x'}),
    {filtros:{edicao:Object.defineProperty(['2026'],'0',{get(){calls++;return '2026'},enumerable:true})}}
  ]) captura(()=>r.buscar(q));
  assert.equal(calls,0);
  assert.equal(r.buscar({filtros:{edicao:["2026' OR 1=1 --"]}}).total,0);
  assert.equal(r.buscar({filtros:{assunto:['nao_documentado']}}).total,0);
  for(const id of [null,'../x','https://example.com','x y',{}]) captura(()=>r.previsualizar(id));
});

test('SQLite sintético: a seleção fechada conecta a ponte sem selecionar payload ou alterar gates',()=>{
  const e=fixture();const db=new DatabaseSync(':memory:');
  try{
    db.exec(`CREATE TABLE fonte(fonte_id TEXT,caderno_id TEXT,edicao INTEGER,aplicacao TEXT,serie INTEGER,dia TEXT,papel TEXT,
      sha256 TEXT,tamanho_bytes INTEGER,paginas INTEGER,custodia_verificada INTEGER,arquivo TEXT);
      CREATE TABLE questao(id TEXT,caderno_id TEXT,posicao INTEGER,pagina_pdf INTEGER,prova_fonte TEXT,folha_fonte TEXT,
      tipo_conteudo TEXT,revisao_status TEXT,folha_definitiva INTEGER,treino_ativo INTEGER,pontuavel INTEGER,publicado INTEGER,
      texto TEXT,alternativas_json TEXT,resolucao TEXT,resposta_provisoria TEXT);
      CREATE TABLE imagem(questao_id TEXT,asset_id TEXT,tipo TEXT,sha256 TEXT,bytes BLOB,alt TEXT);
      CREATE TABLE reserva(caderno_id TEXT,posicao INTEGER,pagina_pdf INTEGER,motivo TEXT);`);
    const insert=(t,o)=>db.prepare('INSERT INTO '+t+'('+Object.keys(o).join(',')+') VALUES('+Object.keys(o).map(()=>'?').join(',')+')').run(...Object.values(o));
    for(const x of e.fontes) insert('fonte',{...x,arquivo:'SENTINELA PATH'});
    for(const x of e.questoes) insert('questao',{...x,texto:'SENTINELA TEXTO',alternativas_json:'SENTINELA OPÇÕES',
      resolucao:'SENTINELA RESOLUÇÃO',resposta_provisoria:'E'});
    for(const x of e.imagens){
      const {tamanho_bytes,...v}=x;
      insert('imagem',{...v,bytes:Buffer.from(x.asset_id.endsWith('1')?'SENTINELA VISUAL A':'SENTINELA VISUAL B'),alt:'SENTINELA ALT'});
    }
    for(const x of e.reservas) insert('reserva',{...x,motivo:'SENTINELA RESERVA'});
    db.exec('PRAGMA query_only=ON');
    const ler=sql=>db.prepare(sql).all().map(x=>({...x}));
    const p={...e,
      fontes:ler('SELECT fonte_id,caderno_id,edicao,aplicacao,serie,dia,papel,sha256,tamanho_bytes,paginas,custodia_verificada FROM fonte'),
      questoes:ler('SELECT id,caderno_id,posicao,pagina_pdf,prova_fonte,folha_fonte,tipo_conteudo,revisao_status,folha_definitiva,treino_ativo,pontuavel,publicado FROM questao'),
      imagens:ler('SELECT questao_id,asset_id,tipo,sha256,length(bytes) AS tamanho_bytes FROM imagem'),
      reservas:ler('SELECT caderno_id,posicao,pagina_pdf FROM reserva')};
    assert.deepEqual(p,e);
    const snapshot=abrir([p]), expected=abrir([e]);
    assert.deepEqual(snapshot.resumo,expected.resumo);
    assert.deepEqual(snapshot.buscar(consulta('candidata_privada_retida')),expected.buscar(consulta('candidata_privada_retida')));
    assert.equal(snapshot.previsualizar(e.questoes[0].id).ficha.respostaDisponivel,false);
    const n=db.prepare('SELECT count(*) n FROM questao WHERE publicado=0 AND treino_ativo=0 AND pontuavel=0 AND folha_definitiva=0').get().n;
    assert.equal(n,3);
    assert.throws(()=>db.exec('UPDATE questao SET publicado=1'),/readonly/i);
    assert.equal(db.prepare('SELECT resposta_provisoria FROM questao LIMIT 1').get().resposta_provisoria,'E'); // controle sintético, nunca parte do DTO
  }finally{db.close();}
});

function fixtureTags(a,b){
  const refer=id=>original.itens.find(x=>x.id===id);
  const refDe=r=>({id:r.id,cadernoId:r.cadernoId,numero:r.numero,paginaPdf:r.pagina,
    disciplina:r.disciplina,idiomaDocumentado:r.idiomaDocumentado});
  const row=(id,codigos,estado='sugerida_pendente',motivoRetencao=null)=>({
    referencia:refDe(refer(id)),codigos,estado,motivoRetencao,revisao:null});
  const fora=original.itens.find(x=>x.edicao===2024&&x.disciplina==='Matemática'&&
    ![a.caderno_id,b.caderno_id].includes(x.cadernoId));
  const m={schema:'prepara.tags-provao-privadas/2',modo:'fixture_sintetica_sem_efeito',
    estado:'quarentena',indiceSha256:selarArtefatoEditorial(indice),
    vocabulario:{...pinoVocabularioTagsProvaoV1},versaoLote:1,vinculos:[
      row(a.questoes[0].id,['mat.geometria-medidas','mat.algebra-funcoes']),
      row(a.questoes[1].id,['mat.geometria-medidas']),
      row(a.questoes[2].id,[],'retida','reserva_editorial'),
      row(b.questoes[0].id,['mat.numeros-proporcionalidade']),
      row(b.questoes[1].id,['mat.algebra-funcoes']),
      row(a.caderno_id+'-q04',['mat.geometria-medidas']), // reserva privada; não expor
      row(fora.id,['mat.geometria-medidas']) // sem projeção; não expor
    ]};
  const r=m.vinculos[1],registro='rev-123456789abcdef0',tipo='editorial_declarada_sem_verificacao';
  r.estado='revisao_editorial_declarada';
  r.revisao={registro,tipo,seloVinculo:selarArtefatoEditorial({
    schema:'prepara.vinculo-assunto-provao/2',modo:m.modo,indiceSha256:m.indiceSha256,
    vocabulario:m.vocabulario,versaoLote:m.versaoLote,referencia:r.referencia,
    codigos:[...r.codigos].sort(),revisao:{registro,tipo}})};
  return m;
}
const preparoTags=()=>{
  const a=fixture(2026,'151'),b=fixture(2025,'151');
  const m=fixtureTags(a,b);
  const arg={indicePublico:indice,modo,projecoes:[a,b],manifestoTags:m};
  return {a,b,m,arg,r:criarConsultaPrivadaProvao(arg)};
};
test('tags opt-in: estado e contagem de revisão, sem substituir assunto público nem promover recebimento',()=>{
  const {a,b,m,r}=preparoTags(), f1=r.previsualizar(a.questoes[0].id).ficha,
    f2=r.previsualizar(a.questoes[1].id).ficha,f3=r.previsualizar(a.questoes[2].id).ficha;
  const e=r.resumo.etiquetas;
  assert.equal(e.registrosManifesto,7);assert.equal(e.registrosCandidatas,5);
  assert.equal(e.candidatasPendentes,3);assert.equal(e.candidatasRevisaoDeclarada,1);
  assert.equal(e.candidatasRetidas,1);assert.equal(e.candidatasSemRegistro,1);
  assert.equal(e.registrosForaCandidatas,2);assert.equal(e.vinculosAssuntoCandidatas,5);
  assert.equal(e.revisoesVerificadas,0);assert.equal(e.publicaveis,0);assert.equal(e.pontuaveis,0);
  assert.equal(f1.estado,'candidata_privada_retida');
  assert.equal(f1.etiquetas.estado,'sugerida_pendente');
  assert.deepEqual(f1.etiquetas.assuntos.map(x=>x.codigo),['mat.algebra-funcoes','mat.geometria-medidas']);
  assert.equal(f2.etiquetas.estado,'revisao_editorial_declarada');
  assert.equal(f2.etiquetas.revisaoEditorialDeclarada,true);
  assert.equal(f2.etiquetas.revisaoVerificada,false);
  assert.equal(f2.etiquetas.vocabularioVersao,1);assert.equal(f2.etiquetas.qaHumana,false);
  assert.equal(f3.etiquetas.estado,'retida');assert.deepEqual(f3.etiquetas.assuntos,[]);
  const antiga=r.previsualizar(b.questoes[0].id).ficha;
  assert.equal(antiga.assunto,null);assert.equal(antiga.habilidade,null);
  assert.equal(antiga.etiquetas.assuntos[0].codigo,'mat.numeros-proporcionalidade');
  const ref=original.itens.find(x=>x.id===a.questoes[0].id);
  assert.equal(f1.assunto,ref.assunto??null);assert.equal(f1.habilidade,ref.habilidade??null);
  const ausente=r.previsualizar(b.questoes[2].id).ficha;
  assert.equal(ausente.etiquetas.estado,'sem_registro');assert.deepEqual(ausente.etiquetas.assuntos,[]);
  assert.ok([f1,f2,f3,antiga,ausente].every(semGates));
  assert.ok([f1,f2,f3,antiga,ausente].every(f=>!f.etiquetas.publicavel&&!f.etiquetas.treinoAtivo&&!f.etiquetas.pontuavel));
  const rs=r.previsualizar(a.caderno_id+'-q04').ficha;
  const fora=r.previsualizar(m.vinculos.at(-1).referencia.id).ficha;
  for(const f of [rs,fora]){
    assert.equal(f.etiquetas.estado,'nao_aplicada_neste_recorte');
    assert.deepEqual(f.etiquetas.assuntos,[]);assert.equal(f.etiquetas.classificacao,null);
    assert.equal(f.etiquetas.revisaoEditorialDeclarada,false);
  }
  assert.equal(rs.estado,'reserva_privada');assert.equal(fora.estado,'consulta_sem_projecao');
});

test('multi etiqueta: OR deduplica posição, AND com filtros; faceta ignora somente própria seleção',()=>{
  const {a,b,r}=preparoTags();
  const q={filtros:{codigoAssunto:['mat.geometria-medidas','mat.algebra-funcoes']}};
  const s=r.buscar(q);
  assert.equal(s.total,3);
  assert.deepEqual(s.itens.map(f=>f.id),[a.questoes[0].id,a.questoes[1].id,b.questoes[1].id]);
  assert.deepEqual(Object.fromEntries(s.facetas.codigoAssunto.map(x=>[x.valor,x.total])),{
    'mat.numeros-proporcionalidade':1,'mat.algebra-funcoes':2,'mat.geometria-medidas':2});
  const t=r.buscar({filtros:{...q.filtros,edicao:['2026']}});
  assert.equal(t.total,2);
  assert.deepEqual(Object.fromEntries(t.facetas.codigoAssunto.map(x=>[x.valor,x.total])),{
    'mat.algebra-funcoes':1,'mat.geometria-medidas':2});
  const u=r.buscar({filtros:{codigoAssunto:['mat.geometria-medidas'],estadoEtiqueta:['revisao_editorial_declarada']}});
  assert.equal(u.total,1);assert.equal(u.itens[0].id,a.questoes[1].id);
  assert.equal(u.facetas.estadoEtiqueta.find(x=>x.valor==='sugerida_pendente').total,1);
  assert.deepEqual(u.facetas.codigoAssunto.map(x=>[x.valor,x.total]),[['mat.geometria-medidas',1]]);
  const v=r.buscar({filtros:{codigoAssunto:['bio.ecologia'],edicao:['2026']}});
  assert.equal(v.total,0);
  assert.equal(v.facetas.codigoAssunto.find(x=>x.valor==='bio.ecologia').total,0);
  assert.equal(r.buscar({filtros:{codigoAssunto:['mat.geometria-medidas'],estado:['reserva_privada']}}).total,0);
  assert.equal(r.buscar({filtros:{codigoAssunto:['mat.geometria-medidas'],estado:['consulta_sem_projecao']}}).total,0);
  const w=r.buscar({termo:'Geometria e medidas',filtros:{codigoAssunto:['mat.geometria-medidas']}});
  assert.equal(w.total,2);assert.ok(w.itens.every(semGates));
});

test('tags desligadas por omissão; recusa null, manifesto V1, modo cruzado e código livre',()=>{
  const {a,m,arg,r}=preparoTags(), antigo=abrir([a]);
  assert.equal(Object.hasOwn(antigo.resumo,'etiquetas'),false);
  assert.equal(Object.hasOwn(antigo.previsualizar(a.questoes[0].id).ficha,'etiquetas'),false);
  assert.equal(Object.hasOwn(antigo.buscar().facetas,'codigoAssunto'),false);
  captura(()=>antigo.buscar({filtros:{codigoAssunto:['mat.geometria-medidas']}}));
  captura(()=>antigo.buscar({filtros:{estadoEtiqueta:['sugerida_pendente']}}));
  captura(()=>r.buscar({filtros:{codigoAssunto:['mat.geometria-medidas','mat.geometria-medidas']}}));
  captura(()=>r.buscar({filtros:{codigoAssunto:['qualquer texto']}}));
  captura(()=>r.buscar({filtros:{codigoAssunto:['MAT.GEOMETRIA-MEDIDAS']}}));
  captura(()=>r.buscar({filtros:{estadoEtiqueta:['publicada']}}));
  captura(()=>criarConsultaPrivadaProvao({...arg,manifestoTags:null}));
  const velho=structuredClone(m);velho.schema='prepara.tags-provao-privadas/1';
  captura(()=>criarConsultaPrivadaProvao({...arg,manifestoTags:velho}));
  const cruzado=structuredClone(m);cruzado.modo='projecao_privada_declarada';
  cruzado.vinculos=cruzado.vinculos.filter(x=>!x.revisao); // válida, sem selo dependente do modo
  captura(()=>criarConsultaPrivadaProvao({...arg,manifestoTags:cruzado}));
  const excluida=structuredClone(m);excluida.vinculos[0].referencia.id='provao-sp-2025-seed2503-serie2-principal-v1-d2-c251-q05';
  assert.throws(()=>criarConsultaPrivadaProvao({...arg,manifestoTags:excluida}),/Vínculo privado de assunto inválido/);
});

test('modo declarado compatível com projeção sintética de forma: sem revisão verificada',()=>{
  const {a,b,m}=preparoTags();
  const mode='recebimento_privado_declarado';a.modo=b.modo=mode;
  m.modo='projecao_privada_declarada';
  const v=m.vinculos[1],{registro,tipo}=v.revisao;
  v.revisao.seloVinculo=selarArtefatoEditorial({schema:'prepara.vinculo-assunto-provao/2',
    modo:m.modo,indiceSha256:m.indiceSha256,vocabulario:m.vocabulario,versaoLote:m.versaoLote,
    referencia:v.referencia,codigos:[...v.codigos].sort(),revisao:{registro,tipo}});
  const r=criarConsultaPrivadaProvao({indicePublico:indice,modo:mode,projecoes:[a,b],manifestoTags:m});
  const f=r.previsualizar(a.questoes[1].id).ficha;
  assert.equal(f.modo,mode);assert.equal(f.etiquetas.modo,m.modo);
  assert.equal(f.etiquetas.revisaoEditorialDeclarada,true);assert.equal(f.etiquetas.revisaoVerificada,false);
  assert.ok(semGates(f));assert.equal(r.resumo.etiquetas.qaHumanaVerificada,0);
});

test('snapshot de tags imutável e DTO não revela nomes de documento, aliases, selo, hashes ou conteúdo',()=>{
  const {a,m,r}=preparoTags(), q={filtros:{codigoAssunto:['mat.geometria-medidas']}};
  const antes=r.buscar(q), f=r.previsualizar(a.questoes[1].id).ficha;
  const out=JSON.stringify({f,resumo:r.resumo,antes});
  for(const t of ['rev-123456789abcdef0','seloVinculo','indiceSha256','sha256','https:',
    m.vinculos[1].revisao.seloVinculo,pinoVocabularioTagsProvaoV1.sha256,
    'resposta_provisoria','resolucao','SENTINELA']) assert.ok(!out.includes(t),t);
  m.vinculos[0].codigos=[];m.vinculos[1].revisao.registro='rev-9999999999999999';
  assert.deepEqual(r.buscar(q),antes);
  assert.ok([f.etiquetas,f.etiquetas.assuntos,f.etiquetas.assuntos[0],r.resumo.etiquetas,
    antes.facetas.codigoAssunto,antes.facetas.codigoAssunto[0]].every(Object.isFrozen));
});
