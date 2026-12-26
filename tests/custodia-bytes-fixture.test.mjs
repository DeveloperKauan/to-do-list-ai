import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {appendFileSync, chmodSync, linkSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspecionarRecebimentoCaderno} from '../motor/recebimento-caderno.mjs';
import {conferirBytesCustodiaFixture} from '../motor/custodia-bytes-fixture.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const erro=fn=>assert.throws(fn,/Verificação de bytes de fixture inválida\./);

function montar(t) {
  const raiz=realpathSync(mkdtempSync(join(tmpdir(),'prepara-custodia-fixture-')));
  chmodSync(raiz,0o700);
  t.after(()=>rmSync(raiz,{recursive:true,force:true}));
  const tipos=[
    ['doc-prova','prova'],['doc-estrutura','questao_estruturada'],
    ['doc-visual','visual'],['doc-apoio','apoio_editorial'],['doc-folha','folha_objetiva'],
  ];
  const files=tipos.map(([id,papel])=>{
    const nomeArquivo=id+'.bin';
    // Bytes deliberadamente fictícios, sem prova, figura, chave ou dados reais.
    const bytes=Buffer.from('bytes-fixture-'+id);
    writeFileSync(join(raiz,nomeArquivo),bytes,{mode:0o600});
    return {id,papel,nomeArquivo,localRef:'local-'+id,bytes,sha256:sha(bytes)};
  });
  const artefatos=files.map(x=>({id:x.id,papel:x.papel,localRef:x.localRef,
    sha256Declarado:x.sha256,bytesDeclarados:x.bytes.length,estadoRecebimento:'declarado_sem_verificacao',
    vigenciaDeclarada:x.papel==='folha_objetiva'?'nao_confirmada':null}));
  const envelope={schema:'prepara.recebimento-caderno-metadados/1',
    modo:'fixture_sintetica_sem_recebimento',estado:'quarentena',
    nota:'Fixture de conferência de bytes, não uma prova.',
    comprovantes:{direitos:null,revisao:null},
    manifesto:{identidade:{prova:'fixture',edicao:2099,anoAplicacao:2098,aplicacao:'regular',
      fase:'f1',serie:null,dia:1,caderno:'fixture-caderno',variante:'v1'},
      referenciaConsulta:null,versaoRecebimento:1,provaRef:'doc-prova',
      contagens:{posicoesPorParticipante:1,ocorrenciasNominais:1,somenteConsulta:0,
        candidatoEstruturadoDeclarado:1,retidasVisual:0,retidasPreventivas:0,
        anuladasConfirmadas:0,completas:0,aptas:0},
      artefatos,ocorrencias:[{idLocal:'pos-fixture-1',idCanonico:null,ocorrencia:null,posicao:1,
        idioma:null,alinea:null,pagina:1,tipo:'objetiva',estado:'candidato_estruturado_declarado',
        situacaoOficial:'nao_confirmada',componentes:{estruturaRef:'doc-estrutura',textoBaseRefs:[],
          visualEstado:'declarado',visualRefs:['doc-visual'],apoioEditorialRef:'doc-apoio'},
        folhaVinculo:{folhaRef:'doc-folha',localizador:{posicao:1,idioma:null,alinea:null},
          estado:'pendente_cotejo'},atoRef:null}]}};
  const plano={tipo:'plano-leitura-fixture-v1',planoId:'fixture-plano-x',registroOperacao:'fixture-registro-x',
    estado:'fixture_declarada',raizPrivada:raiz,sha256Manifesto:inspecionarRecebimentoCaderno(envelope).sha256Manifesto,
    arquivos:files.map(x=>({localRef:x.localRef,nomeArquivo:x.nomeArquivo,sha256:x.sha256,bytes:x.bytes.length}))};
  return {raiz,files,envelope,plano};
}
const rodar=({envelope,raiz,plano},revogacoes=[])=>conferirBytesCustodiaFixture(envelope,raiz,plano,revogacoes);

test('fixture exclusiva: bytes exatos, resumo de quarentena e nenhum conteúdo',t=>{
  const f=montar(t),r=rodar(f);
  assert.equal(r.estado,'quarentena_bytes_fixture_conferidos');
  assert.equal(r.arquivosConferidos,5);
  assert.equal(r.bytesConferidos,f.files.reduce((n,x)=>n+x.bytes.length,0));
  assert.equal(r.sha256Manifesto,f.plano.sha256Manifesto);
  assert.match(r.sha256Relatorio,/^[a-f0-9]{64}$/);
  assert.ok(Object.isFrozen(r));
  assert.equal(r.custodiaRealVerificada,false);
  assert.deepEqual([r.comprovantesVerificados,r.completas,r.aptas,r.liberados,r.pontuaveis,r.publicados],[0,0,0,0,0,0]);
  const j=JSON.stringify(r);
  for (const x of f.files) {
    for (const segredo of [x.localRef,x.nomeArquivo,x.sha256,x.bytes.toString()])
      assert.ok(!j.includes(segredo));
  }
  assert.ok(!j.includes(f.raiz));
  assert.deepEqual(rodar({...f,plano:{...f.plano,arquivos:[...f.plano.arquivos].reverse()}}),r);
});

test('plano granular vinculado ao manifesto e à raiz, nunca autorização booleana',t=>{
  const f=montar(t);
  for (const plano of [{...f.plano,autorizado:true},
      {...f.plano,sha256Manifesto:'f'.repeat(64)},
      {...f.plano,raizPrivada:join(f.raiz,'outro')},
      {...f.plano,estado:'revogado'},
      {...f.plano,planoId:'plano-real'}])
    erro(()=>rodar({...f,plano}));
  erro(()=>rodar({...f,raiz:f.raiz+'/.'}));
  const outra=realpathSync(mkdtempSync(join(tmpdir(),'outra-raiz-')));
  chmodSync(outra,0o700);
  t.after(()=>rmSync(outra,{recursive:true,force:true}));
  erro(()=>rodar({...f,raiz:outra,plano:{...f.plano,raizPrivada:outra}}));
  const real={...f.envelope,modo:'recebimento_privado_declarado',nota:null};
  erro(()=>rodar({...f,envelope:real}));
  for (const identidade of [{variante:'v2'},{anoAplicacao:2099},{fase:'f2',dia:2}]) {
    const alterado=structuredClone(f.envelope);
    Object.assign(alterado.manifesto.identidade,identidade);
    erro(()=>rodar({...f,envelope:alterado}));
  }
  erro(()=>conferirBytesCustodiaFixture(f.envelope,f.raiz,f.plano));
});

test('revogação do plano ou do manifesto bloqueia antes de abrir arquivos',t=>{
  const f=montar(t);
  erro(()=>rodar(f,[{planoId:f.plano.planoId,sha256Manifesto:'a'.repeat(64)}]));
  erro(()=>rodar(f,[{planoId:'fixture-plano-outro',sha256Manifesto:f.plano.sha256Manifesto}]));
  erro(()=>rodar(f,[{planoId:'fixture-plano-outro',sha256Manifesto:'a'.repeat(64),autorizado:true}]));
});

test('ref, quantidade, digest/tamanho e nomes do plano precisam ser bijetivos',t=>{
  const f=montar(t),a=f.plano.arquivos;
  for (const arquivos of [
    a.slice(1),[...a,a[0]],[a[0],a[0],...a.slice(2)],
    [{...a[0],nomeArquivo:a[1].nomeArquivo},...a.slice(1)],
    [{...a[0],localRef:'local-desconhecida'},...a.slice(1)],
    [{...a[0],sha256:'a'.repeat(64)},...a.slice(1)],
    [{...a[0],bytes:a[0].bytes+1},...a.slice(1)],
  ]) erro(()=>rodar({...f,plano:{...f.plano,arquivos}}));
});

test('travessia, caminho absoluto e nomes não planos são rejeitados',t=>{
  const f=montar(t),a=f.plano.arquivos;
  for(const nomeArquivo of ['../fora.bin','/tmp/fora.bin','sub/arquivo.bin','sub\\\\arquivo.bin','a..b'])
    erro(()=>rodar({...f,plano:{...f.plano,arquivos:[{...a[0],nomeArquivo},...a.slice(1)]}}));
});

test('divergência real de bytes ou tamanho mantém quarentena',t=>{
  const f=montar(t),x=f.files[0],p=join(f.raiz,x.nomeArquivo);
  writeFileSync(p,Buffer.alloc(x.bytes.length,0x41));
  erro(()=>rodar(f));
  writeFileSync(p,x.bytes);
  appendFileSync(p,'x');
  erro(()=>rodar(f));
  writeFileSync(p,x.bytes);
  assert.equal(rodar(f).arquivosConferidos,5);
});

test('link simbólico, hardlink e diretório não privado não são recibo de bytes',t=>{
  const f=montar(t),x=f.files[0],p=join(f.raiz,x.nomeArquivo),alvo=join(f.raiz,'outro.bin');
  writeFileSync(alvo,x.bytes,{mode:0o600});
  rmSync(p);
  symlinkSync(alvo,p);
  erro(()=>rodar(f));
  rmSync(p);
  linkSync(alvo,p);
  erro(()=>rodar(f));
  rmSync(p); rmSync(alvo);
  writeFileSync(p,x.bytes,{mode:0o600});
  const pastaLink=join(f.raiz,'raiz-link');
  symlinkSync(f.raiz,pastaLink,'dir');
  erro(()=>rodar({...f,raiz:pastaLink,plano:{...f.plano,raizPrivada:pastaLink}}));
  rmSync(pastaLink);
  chmodSync(f.raiz,0o755);
  erro(()=>rodar(f));
  chmodSync(f.raiz,0o700);
  assert.equal(rodar(f).arquivosConferidos,5);
});

test('artefato necessário ausente não pode virar conferência completa por omissão',t=>{
  const f=montar(t),e=structuredClone(f.envelope);
  const v=e.manifesto.artefatos.find(x=>x.papel==='visual');
  Object.assign(v,{localRef:null,sha256Declarado:null,bytesDeclarados:null,estadoRecebimento:'ausente'});
  e.manifesto.ocorrencias[0].estado='retida_visual';
  e.manifesto.ocorrencias[0].componentes.visualEstado='necessario_pendente';
  e.manifesto.contagens.candidatoEstruturadoDeclarado=0;
  e.manifesto.contagens.retidasVisual=1;
  const plano={...f.plano,sha256Manifesto:inspecionarRecebimentoCaderno(e).sha256Manifesto,
    arquivos:f.plano.arquivos.filter(x=>x.localRef!=='local-doc-visual')};
  erro(()=>rodar({...f,envelope:e,plano}));
});

test('não executar getters ou aceitar campos ocultos na autorização declarativa da fixture',t=>{
  const f=montar(t),p={...f.plano};
  Object.defineProperty(p,'registroOperacao',{enumerable:true,get(){throw new Error('getter');}});
  erro(()=>rodar({...f,plano:p}));
  const a={...f.plano.arquivos[0]};
  Object.defineProperty(a,'oculto',{value:'fixture'});
  erro(()=>rodar({...f,plano:{...f.plano,arquivos:[a,...f.plano.arquivos.slice(1)]}}));
});
