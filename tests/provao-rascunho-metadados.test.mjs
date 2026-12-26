import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {inspecionarProjecaoRascunhoProvao} from '../pesquisa/provao-rascunho-metadados.mjs';

const indice=JSON.parse(readFileSync(new URL('../prepara/acervo-provao.json',import.meta.url),'utf8'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const invalido=x=>assert.throws(()=>inspecionarProjecaoRascunhoProvao(x,indice),
  /Projeção documental de rascunho inválida|Manifesto de recebimento inválido/);
function fixture(ano=2024,codigo='151'){
  const c=indice.edicoes.find(e=>e.edicao===ano).cadernos.find(c=>c.codigo===codigo);
  const caderno_id=c.id, aplicacao=c.aplicacao==='principal'?'principal':'reaplicacao',
    dia=c.dia===1?'ling-nat':'mat-hum', serie=c.serie;
  const f=(papel,paginas)=>({fonte_id:'alias-'+papel,caderno_id,edicao:ano,aplicacao,serie,dia,papel,
    sha256:sha('DOCUMENTO SINTÉTICO '+papel),tamanho_bytes:50,paginas,custodia_verificada:1});
  const pos=new Map(c.itens.map(([n,p])=>[n,p]));
  const q=(n,tipo_conteudo)=>({id:c.id+'-q'+String(n).padStart(2,'0'),caderno_id,posicao:n,pagina_pdf:pos.get(n),
    prova_fonte:'alias-prova',folha_fonte:'alias-gabarito',tipo_conteudo,revisao_status:'privada_pendente',
    folha_definitiva:0,treino_ativo:0,pontuavel:0,publicado:0});
  const questoes=[q(1,'texto_conferido'),q(2,'recorte_integral_texto_auxiliar'),q(3,'texto_com_recorte_contexto')];
  const visual=(questao_id,asset_id,tipo,bytes)=>({questao_id,asset_id,tipo,sha256:sha(bytes),tamanho_bytes:Buffer.byteLength(bytes)});
  const imagens=[visual(questoes[0].id,'asset1','recorte_contexto','IMAGEM FICTÍCIA A'),
    visual(questoes[1].id,'asset1','recorte_contexto','IMAGEM FICTÍCIA A'),
    visual(questoes[1].id,'asset2','recorte_integral','IMAGEM FICTÍCIA B')];
  const reservas=Array.from({length:(c.dia===1?48:42)-3},(_,i)=>({caderno_id,posicao:i+4,pagina_pdf:pos.get(i+4)??null}));
  return {schema:'prepara.provao-rascunho-metadados/1',modo:'fixture_sintetica_sem_recebimento',
    caderno_id,anoAplicacao:ano,versaoRecebimento:1,fontes:[f('prova',c.paginas_pdf??Math.max(...c.itens.map(x=>x[1]))),f('gabarito',1)],questoes,imagens,reservas};
}
const ver=e=>inspecionarProjecaoRascunhoProvao(e,indice);
test('entrega só resumo fechado em quarentena e conserva contexto compartilhado',()=>{
  const e=fixture(), r=ver(e);
  assert.deepEqual(Object.keys(r).sort(),['apoiosComSelo','estruturasComSelo','imagensProjetadas','questoesProjetadas',
    'reservasProjetadas','resumo','visuaisUnicos']);
  assert.equal(r.questoesProjetadas,3); assert.equal(r.reservasProjetadas,39);
  assert.equal(r.imagensProjetadas,3); assert.equal(r.visuaisUnicos,2);
  assert.equal(r.estruturasComSelo,0); assert.equal(r.apoiosComSelo,0);
  assert.equal(r.resumo.artefatosListados,4); assert.equal(r.resumo.artefatosDeclarados,4);
  assert.equal(r.resumo.artefatosSemVinculo,0); assert.equal(r.resumo.estado,'quarentena');
  assert.equal(r.resumo.comprovantesVerificados,0);
  for(const k of ['liberados','pontuaveis','publicados']) assert.equal(r.resumo[k],0);
  assert.deepEqual(r.resumo.contagens,{posicoesPorParticipante:42,ocorrenciasNominais:42,
    somenteConsulta:0,candidatoEstruturadoDeclarado:0,retidasVisual:1,retidasPreventivas:41,
    anuladasConfirmadas:0,completas:0,aptas:0});
  const json=JSON.stringify(r);
  for(const secreto of [e.caderno_id,e.questoes[0].id,e.fontes[0].fonte_id,
    e.fontes[0].sha256,e.imagens[0].sha256,'folhaVinculo','idLocal','estruturaRef','visualRefs'])
    assert.ok(!json.includes(secreto),secreto);
  assert.ok(Object.isFrozen(r) && Object.isFrozen(r.resumo) && Object.isFrozen(r.resumo.contagens));
});
test('projeção SQL sintética nunca seleciona resposta, texto, conteúdo, caminho, alt ou BLOB',()=>{
  const e=fixture(), db=new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE fonte(fonte_id TEXT,caderno_id TEXT,edicao INTEGER,aplicacao TEXT,serie INTEGER,dia TEXT,
      papel TEXT,sha256 TEXT,tamanho_bytes INTEGER,paginas INTEGER,custodia_verificada INTEGER,arquivo TEXT);
      CREATE TABLE questao(id TEXT,caderno_id TEXT,posicao INTEGER,pagina_pdf INTEGER,prova_fonte TEXT,folha_fonte TEXT,
      tipo_conteudo TEXT,revisao_status TEXT,folha_definitiva INTEGER,treino_ativo INTEGER,pontuavel INTEGER,publicado INTEGER,
      texto TEXT,alternativas_json TEXT,como_comecar TEXT,dicas_json TEXT,resolucao TEXT,resposta_provisoria TEXT,pacote_json TEXT);
      CREATE TABLE imagem(questao_id TEXT,asset_id TEXT,tipo TEXT,sha256 TEXT,bytes BLOB,alt TEXT);
      CREATE TABLE reserva(caderno_id TEXT,posicao INTEGER,pagina_pdf INTEGER,motivo TEXT,pacote_json TEXT);`);
    const inserir=(t,o)=>{
      const k=Object.keys(o);
      db.prepare('INSERT INTO '+t+'('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')').run(...Object.values(o));
    };
    for(const f of e.fontes) inserir('fonte',{...f,arquivo:'/privado/sentinela.pdf'});
    for(const q of e.questoes) inserir('questao',{...q,texto:'SENTINELA PRIVADA',alternativas_json:'[]',
      como_comecar:'SENTINELA INÍCIO',dicas_json:'[]',resolucao:'SENTINELA SOLUÇÃO',resposta_provisoria:'E',pacote_json:'{}'});
    for(const a of e.imagens){
      const {tamanho_bytes,...m}=a;
      inserir('imagem',{...m,bytes:Buffer.from(a.asset_id==='asset1'?'IMAGEM FICTÍCIA A':'IMAGEM FICTÍCIA B'),alt:'SENTINELA ALT'});
    }
    for(const r of e.reservas) inserir('reserva',{...r,motivo:'SENTINELA RESERVA',pacote_json:'{}'});
    const ler=sql=>db.prepare(sql).all().map(r=>({...r})); // obter JSON plain
    const p={...e,fontes:ler('SELECT fonte_id,caderno_id,edicao,aplicacao,serie,dia,papel,sha256,tamanho_bytes,paginas,custodia_verificada FROM fonte'),
      questoes:ler('SELECT id,caderno_id,posicao,pagina_pdf,prova_fonte,folha_fonte,tipo_conteudo,revisao_status,folha_definitiva,treino_ativo,pontuavel,publicado FROM questao'),
      imagens:ler('SELECT questao_id,asset_id,tipo,sha256,length(bytes) AS tamanho_bytes FROM imagem'),
      reservas:ler('SELECT caderno_id,posicao,pagina_pdf FROM reserva')};
    assert.deepEqual(p,e); assert.deepEqual(ver(p),ver(e));
    for(const k of ['resposta_provisoria','arquivo','SENTINELA','"bytes":','alternativas_json','pacote_json'])
      assert.ok(!JSON.stringify(p).includes(k));
    assert.equal(db.prepare('SELECT count(*) n FROM questao WHERE publicado=0 AND treino_ativo=0 AND pontuavel=0 AND folha_definitiva=0').get().n,3);
  } finally {db.close();}
});
test('ordem independente e modo sintético não confundido com declaração privada',()=>{
  const a=fixture(), b=structuredClone(a);
  for(const k of ['fontes','questoes','imagens','reservas']) b[k].reverse();
  assert.deepEqual(ver(a),ver(b));
  b.modo='recebimento_privado_declarado';
  const r=ver(b);
  assert.notEqual(r.resumo.sha256Manifesto,ver(a).resumo.sha256Manifesto);
  assert.equal(r.resumo.modo,'recebimento_privado_declarado');
  assert.equal(r.resumo.contagens.aptas,0);
});
test('2023 segunda aplicação e 2024 extra têm identidade separada',()=>{
  const a=fixture(2023,'011'), b=fixture(2024,'161');
  assert.equal(ver(a).resumo.contagens.ocorrenciasNominais,48);
  assert.equal(ver(a).resumo.contagens.anuladasConfirmadas,0);
  assert.equal(ver(b).resumo.contagens.ocorrenciasNominais,42);
  assert.notEqual(ver(a).resumo.sha256Manifesto,ver(b).resumo.sha256Manifesto);
  const errado=fixture(2023,'011');
  errado.fontes[0].aplicacao='principal'; invalido(errado);
  const cruzado=fixture(2024,'161');
  cruzado.fontes[1].caderno_id=fixture().caderno_id; invalido(cruzado);
  // Q48 omitida do índice de consulta nunca vira questão ou anulação nova.
  const omitida=fixture(2023,'011');
  const r=omitida.reservas.pop();
  omitida.questoes.push({...omitida.questoes[0],id:omitida.caderno_id+'-q48',posicao:r.posicao,pagina_pdf:24});
  invalido(omitida);
});
test('rejeita fontes/trocas de folha, edição, série, dia, variante e páginas',()=>{
  for(const editar of [
    x=>x.fontes[1].papel='prova', x=>x.fontes[1].sha256=x.fontes[0].sha256,
    x=>x.fontes[1].fonte_id=x.fontes[0].fonte_id, x=>x.fontes[0].custodia_verificada=0,
    x=>x.fontes[0].edicao=2023, x=>x.fontes[0].serie=3, x=>x.fontes[1].dia='ling-nat',
    x=>x.fontes[0].paginas++, x=>x.questoes[0].folha_fonte='alias-prova',
    x=>x.questoes[0].prova_fonte='alias-gabarito', x=>x.anoAplicacao=2025,
    x=>x.questoes[0].id=x.caderno_id+'-q02',x=>x.questoes[0].pagina_pdf++,
    x=>x.caderno_id=x.caderno_id.replace('-v1-','-v2-')
  ]) {const x=fixture(); editar(x); invalido(x);}
});
test('não aceita duplicação nominal, omissão, reserva/questão sobrepostas ou promoção por status',()=>{
  for(const editar of [
    x=>x.questoes.pop(),x=>x.reservas.pop(),x=>x.reservas[0].posicao=1,
    x=>x.reservas[1].posicao=x.reservas[0].posicao,
    x=>x.questoes[0].revisao_status='revisada',
    ...['folha_definitiva','treino_ativo','pontuavel','publicado'].map(k=>x=>x.questoes[0][k]=1),
    x=>x.questoes[0].publicado=false,x=>x.questoes[0].tipo_conteudo='oficial',
    x=>x.reservas[0].pagina_pdf=1000
  ]) {const x=fixture(); editar(x); invalido(x);}
});
test('imagem órfã, alias duplicado, hash/tamanho incoerente recusados; falta de crop reserva',()=>{
  for(const editar of [
    x=>x.imagens[0].questao_id=x.caderno_id+'-q04',
    x=>x.imagens.push({...x.imagens[0]}),
    x=>x.imagens[1].tamanho_bytes++,
    x=>x.imagens[0].sha256='não-hash',x=>x.imagens[0].tipo='resolucao'
  ]){const x=fixture(); editar(x); invalido(x);}
  const x=fixture(); x.imagens.pop();
  assert.equal(ver(x).resumo.contagens.retidasVisual,2);
  assert.equal(ver(x).resumo.contagens.aptas,0);
});
test('shape fechado proíbe dados brutos, permissões, getters e campos ocultos',()=>{
  let chamadas=0;
  for(const editar of [
    x=>x.questoes[0].resposta_provisoria='A',x=>x.questoes[0].texto='SENTINELA',
    x=>x.imagens[0].bytes=Buffer.from('fixture'),x=>x.imagens[0].alt='SENTINELA',
    x=>x.fontes[0].arquivo='/privado/sentinela',x=>x.reservas[0].motivo='SENTINELA',
    x=>x.direitos={confirmados:true},x=>Object.defineProperty(x.questoes[0],'posicao',{get(){chamadas++;return 1},enumerable:true}),
    x=>Object.defineProperty(x.questoes[0],'resposta_provisoria',{value:'E'}),x=>x.reservas[Symbol('extra')]='raw'
  ]){const x=fixture(); editar(x); invalido(x);}
  assert.equal(chamadas,0);
});

test('recorte de continuação é suplementar, não substitui o início nem pontua',()=>{
  const e=fixture(2024,'201');
  const a=e.imagens.find(x=>x.tipo==='recorte_integral');
  e.imagens.push({...a,asset_id:'continuacao',tipo:'recorte_continuacao',
    sha256:sha('CONTINUAÇÃO FICTÍCIA'),tamanho_bytes:19});
  const r=ver(e);
  assert.equal(r.questoesProjetadas,3); assert.equal(r.imagensProjetadas,4);
  assert.equal(r.resumo.contagens.retidasVisual,1);
  assert.equal(r.resumo.contagens.aptas,0);
  e.imagens=e.imagens.filter(x=>x.tipo!=='recorte_integral');
  const falta=ver(e);
  assert.equal(falta.resumo.contagens.retidasVisual,2);
  assert.equal(falta.resumo.contagens.aptas,0);
});

test('identificador de figura de alternativa preserva caixa sem aceitar caminho',()=>{
  const e=fixture(2024,'101');
  e.imagens[0].asset_id='figura-q31-A';
  assert.equal(ver(e).imagensProjetadas,3);
  e.imagens[0].asset_id='../figura-A';
  invalido(e);
});

test('2025 e 2026 aceitam somente identidade nominal disponível, sem confirmar folha',()=>{
  for (const [ano,codigo] of [[2025,'251'],[2025,'301'],[2026,'101'],[2026,'361']]){
    const e=fixture(ano,codigo), b=ver(e);
    assert.equal(b.resumo.contagens.aptas,0);
    assert.equal(b.resumo.contagens.anuladasConfirmadas,0);
    assert.equal(b.estruturasComSelo,0);
    const ref=e.reservas.find(r=>r.pagina_pdf===null);
    if (ref) {
      e.reservas=e.reservas.filter(r=>r!==ref);
      e.questoes.push({...e.questoes[0],id:e.caderno_id+'-q'+String(ref.posicao).padStart(2,'0'),posicao:ref.posicao});
      invalido(e);
    }
  }
  const e=fixture(2026,'101');
  e.fontes[0].paginas=1; invalido(e);
  const outra=fixture(2026,'101');
  outra.caderno_id=outra.caderno_id.replace('serie1-principal-v1-d1-c101','serie2-principal-v1-d1-c201');
  invalido(outra);
});
