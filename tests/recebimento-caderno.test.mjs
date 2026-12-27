import test from 'node:test';
import assert from 'node:assert/strict';
import {inspecionarRecebimentoCaderno} from '../motor/recebimento-caderno.mjs';
import {selarArtefatoEditorial,validarLiberacao,selarPacote} from '../motor/conteudo.mjs';

// A única fixture documental original, metadata inteiramente inventada.
const modelo={
  "schema": "prepara.recebimento-caderno-metadados/1",
  "modo": "fixture_sintetica_sem_recebimento",
  "estado": "quarentena",
  "manifesto": {
    "identidade": {
      "prova": "fixture-ficticia-sem-banca",
      "edicao": 2026,
      "anoAplicacao": 2026,
      "aplicacao": "fixture",
      "fase": "fase1",
      "serie": null,
      "dia": 1,
      "caderno": "fixture-caderno",
      "variante": "v1"
    },
    "referenciaConsulta": null,
    "versaoRecebimento": 1,
    "provaRef": "fixture-prova",
    "contagens": {
      "posicoesPorParticipante": 4,
      "ocorrenciasNominais": 4,
      "somenteConsulta": 1,
      "candidatoEstruturadoDeclarado": 1,
      "retidasVisual": 1,
      "retidasPreventivas": 1,
      "anuladasConfirmadas": 0,
      "completas": 0,
      "aptas": 0
    },
    "artefatos": [
      {
        "id": "fixture-prova",
        "papel": "prova",
        "localRef": null,
        "sha256Declarado": null,
        "bytesDeclarados": null,
        "estadoRecebimento": "ausente",
        "vigenciaDeclarada": null
      },
      {
        "id": "fixture-folha",
        "papel": "folha_objetiva",
        "localRef": null,
        "sha256Declarado": null,
        "bytesDeclarados": null,
        "estadoRecebimento": "declarado_sem_verificacao",
        "vigenciaDeclarada": "nao_confirmada"
      },
      {
        "id": "fixture-estrutura-q2",
        "papel": "questao_estruturada",
        "localRef": null,
        "sha256Declarado": null,
        "bytesDeclarados": null,
        "estadoRecebimento": "declarado_sem_verificacao",
        "vigenciaDeclarada": null
      },
      {
        "id": "fixture-estrutura-q3",
        "papel": "questao_estruturada",
        "localRef": null,
        "sha256Declarado": null,
        "bytesDeclarados": null,
        "estadoRecebimento": "declarado_sem_verificacao",
        "vigenciaDeclarada": null
      },
      {
        "id": "fixture-visual-q3",
        "papel": "visual",
        "localRef": null,
        "sha256Declarado": null,
        "bytesDeclarados": null,
        "estadoRecebimento": "ausente",
        "vigenciaDeclarada": null
      }
    ],
    "ocorrencias": [
      {
        "idLocal": "fixture-q1",
        "idCanonico": null,
        "ocorrencia": null,
        "posicao": 1,
        "idioma": null,
        "alinea": null,
        "pagina": 2,
        "tipo": "objetiva",
        "estado": "somente_consulta",
        "situacaoOficial": "nao_confirmada",
        "componentes": {
          "estruturaRef": null,
          "textoBaseRefs": [],
          "visualEstado": "nao_verificado",
          "visualRefs": [],
          "apoioEditorialRef": null
        },
        "folhaVinculo": null,
        "atoRef": null
      },
      {
        "idLocal": "fixture-q2",
        "idCanonico": null,
        "ocorrencia": null,
        "posicao": 2,
        "idioma": null,
        "alinea": null,
        "pagina": 2,
        "tipo": "objetiva",
        "estado": "candidato_estruturado_declarado",
        "situacaoOficial": "nao_confirmada",
        "componentes": {
          "estruturaRef": "fixture-estrutura-q2",
          "textoBaseRefs": [],
          "visualEstado": "nao_verificado",
          "visualRefs": [],
          "apoioEditorialRef": null
        },
        "folhaVinculo": {
          "folhaRef": "fixture-folha",
          "localizador": {
            "posicao": 2,
            "idioma": null,
            "alinea": null
          },
          "estado": "pendente_cotejo"
        },
        "atoRef": null
      },
      {
        "idLocal": "fixture-q3",
        "idCanonico": null,
        "ocorrencia": null,
        "posicao": 3,
        "idioma": null,
        "alinea": null,
        "pagina": 3,
        "tipo": "objetiva",
        "estado": "retida_visual",
        "situacaoOficial": "nao_confirmada",
        "componentes": {
          "estruturaRef": "fixture-estrutura-q3",
          "textoBaseRefs": [],
          "visualEstado": "necessario_pendente",
          "visualRefs": [
            "fixture-visual-q3"
          ],
          "apoioEditorialRef": null
        },
        "folhaVinculo": {
          "folhaRef": "fixture-folha",
          "localizador": {
            "posicao": 3,
            "idioma": null,
            "alinea": null
          },
          "estado": "pendente_cotejo"
        },
        "atoRef": null
      },
      {
        "idLocal": "fixture-q4",
        "idCanonico": null,
        "ocorrencia": null,
        "posicao": 4,
        "idioma": null,
        "alinea": null,
        "pagina": 3,
        "tipo": "objetiva",
        "estado": "retida_preventiva",
        "situacaoOficial": "nao_confirmada",
        "componentes": {
          "estruturaRef": null,
          "textoBaseRefs": [],
          "visualEstado": "nao_verificado",
          "visualRefs": [],
          "apoioEditorialRef": null
        },
        "folhaVinculo": null,
        "atoRef": null
      }
    ]
  },
  "comprovantes": {
    "direitos": null,
    "revisao": null
  },
  "nota": "Fixture inventada. Nenhuma prova, folha, documento, estrutura, imagem ou autorização entregue; posições apenas ilustrativas, sem vínculo canônico, resposta ou permissão. Não executar, importar ou publicar."
};
const fixture=()=>structuredClone(modelo);
const inspecionar=e=>inspecionarRecebimentoCaderno(e);
const invalido=fn=>assert.throws(fn,/Manifesto de recebimento inválido/);
const candidato=e=>e.manifesto.ocorrencias[1];
const consulta=e=>e.manifesto.ocorrencias[0];
const folha=e=>e.manifesto.artefatos[1];
const estrut=e=>e.manifesto.artefatos[2];
const visual=e=>e.manifesto.artefatos[4];
function declarado(e){
  e.modo='recebimento_privado_declarado';e.nota=null;return e;
}
function contagens(e){
  const a=e.manifesto.ocorrencias;
  e.manifesto.contagens={posicoesPorParticipante:new Set(a.map(r=>r.posicao)).size,ocorrenciasNominais:a.length,
    somenteConsulta:a.filter(r=>r.estado==='somente_consulta').length,
    candidatoEstruturadoDeclarado:a.filter(r=>r.estado==='candidato_estruturado_declarado').length,
    retidasVisual:a.filter(r=>r.estado==='retida_visual').length,retidasPreventivas:a.filter(r=>r.estado==='retida_preventiva').length,
    anuladasConfirmadas:0,completas:0,aptas:0};
  return e;
}
const entradaConsulta=(e,patch)=>({...structuredClone(consulta(e)),...patch});
const artefato=(id,papel)=>({id,papel,localRef:null,sha256Declarado:null,bytesDeclarados:null,
  estadoRecebimento:'declarado_sem_verificacao',vigenciaDeclarada:null});
const metadata=(a,id,hex)=>Object.assign(a,{localRef:id,sha256Declarado:hex.repeat(64),bytesDeclarados:123,
  estadoRecebimento:'declarado_sem_verificacao'});

test('fixture original: resumo imutável de quarentena, sem provas, IDs ou conteúdo',()=>{
  const e=fixture(),antes=structuredClone(e),r=inspecionar(e);
  assert.deepEqual(e,antes);
  assert.equal(r.estado,'quarentena');assert.equal(r.tipo,'recebimento-caderno-metadados-v1');
  assert.deepEqual(r.contagens,e.manifesto.contagens);
  assert.equal(r.modo,'fixture_sintetica_sem_recebimento');
  assert.equal(r.artefatosListados,5);assert.equal(r.artefatosDeclarados,3);
  assert.equal(r.artefatosAusentes,2);assert.equal(r.artefatosSemVinculo,0);
  assert.deepEqual([r.comprovantesVerificados,r.liberados,r.pontuaveis,r.publicados],[0,0,0,0]);
  assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.contagens));
  assert.match(r.sha256Manifesto,/^[a-f0-9]{64}$/);
  const j=JSON.stringify(r);
  for(const s of [e.nota,e.manifesto.identidade.prova,e.manifesto.provaRef,...e.manifesto.artefatos.map(a=>a.id),...e.manifesto.ocorrencias.map(x=>x.idLocal)])
    assert.ok(!j.includes(s));
  assert.doesNotMatch(j,/"(?:identidade|referenciaConsulta|comprovantes|localRef|folhaVinculo|ocorrencias|nota|gabarito|enunciado|correcao)":/);
});

test('modo declarado aceita somente nota nula e estado/esquema de quarentena',()=>{
  const f=inspecionar(fixture()),d=inspecionar(declarado(fixture()));
  assert.equal(d.estado,'quarentena');assert.equal(d.modo,'recebimento_privado_declarado');
  assert.notEqual(d.sha256Manifesto,f.sha256Manifesto);
  assert.deepEqual(d.contagens,f.contagens);
  assert.deepEqual([d.comprovantesVerificados,d.liberados,d.pontuaveis,d.publicados],[0,0,0,0]);
  for(const patch of [{estado:'aprovado'},{schema:'outro'},{modo:'publicacao'},{nota:null}])
    invalido(()=>inspecionar({...fixture(),...patch}));
  invalido(()=>inspecionar({...declarado(fixture()),nota:'não é nota de fixture'}));
});

test('identidade exige edição/ano de aplicação explícitos e códigos neutros',()=>{
  for(const patch of [{edicao:0},{anoAplicacao:undefined},{anoAplicacao:'2026'},{prova:'autoral-x'},
    {aplicacao:'https://example.invalid'},{caderno:'../caderno'},{dia:0},{serie:4}]) {
    const e=fixture();Object.assign(e.manifesto.identidade,patch);invalido(()=>inspecionar(e));
  }
  const e=fixture();Object.assign(e.manifesto.identidade,{prova:'enem',aplicacao:'regular',edicao:2020,anoAplicacao:2020});
  invalido(()=>inspecionar(e));
  e.manifesto.identidade.anoAplicacao=2021;
  assert.equal(inspecionar(e).estado,'quarentena');
  e.manifesto.identidade.dia=3;invalido(()=>inspecionar(e));
});

test('ponte de consulta declarada não autoriza alias ou entrada no acervo',()=>{
  const e=fixture();e.manifesto.referenciaConsulta={lote:'fixture-consulta',sha256Manifesto:'a'.repeat(64)};
  const r=inspecionar(e);assert.equal(r.liberados,0);assert.ok(!JSON.stringify(r).includes('fixture-consulta'));
  e.manifesto.referenciaConsulta.sha256Manifesto='invalido';invalido(()=>inspecionar(e));
  const outro=fixture();consulta(outro).idCanonico='questao-fixture';invalido(()=>inspecionar(outro));
  consulta(outro).idCanonico=null;consulta(outro).ocorrencia='occ-fixture';invalido(()=>inspecionar(outro));
});

test('comprovantes estritamente null/null, sem recibos, licença ou flags de correção',()=>{
  for(const k of ['direitos','revisao']){
    for(const v of [{registro:'fixture'},false,true,'fixture']){
      const e=fixture();e.comprovantes[k]=v;invalido(()=>inspecionar(e));
    }
  }
  invalido(()=>inspecionar({...fixture(),comprovantes:null}));
  invalido(()=>inspecionar({...fixture(),liberacao:{}}));
  const e=fixture();e.manifesto.ocorrencias[0].correcao='oficial';invalido(()=>inspecionar(e));
});

test('artefatos tipados e uma única prova, duplicatas e papéis errados rejeitados',()=>{
  const e=fixture();e.manifesto.provaRef='fixture-folha';invalido(()=>inspecionar(e));
  const d=fixture();d.manifesto.artefatos.push(artefato('fixture-prova2','prova'));invalido(()=>inspecionar(d));
  const dup=fixture();dup.manifesto.artefatos.push({...dup.manifesto.artefatos[0],papel:'visual'});invalido(()=>inspecionar(dup));
  const p=fixture();p.manifesto.artefatos[0].papel='chave';invalido(()=>inspecionar(p));
  const m=fixture();candidato(m).componentes.estruturaRef='fixture-folha';invalido(()=>inspecionar(m));
});

test('declaração de arquivo é integral ou nula, sem custódia, sem path e sem duplicar hash/ref',()=>{
  const e=declarado(fixture());metadata(folha(e),'arquivo-fixture-folha','a');
  const r=inspecionar(e);assert.equal(r.comprovantesVerificados,0);
  assert.ok(!JSON.stringify(r).includes('arquivo-fixture-folha')&&!JSON.stringify(r).includes('a'.repeat(64)));
  for(const patch of [{localRef:'https://example.invalid'}, {localRef:'../fixture'}, {localRef:null},
    {sha256Declarado:null},{sha256Declarado:'A'.repeat(64)},{bytesDeclarados:null},{bytesDeclarados:0},
    {estadoRecebimento:'recebido_verificado'},{estadoRecebimento:'ausente'}]){
    const x=structuredClone(e);Object.assign(folha(x),patch);invalido(()=>inspecionar(x));
  }
  const sameRef=structuredClone(e);metadata(estrut(sameRef),'arquivo-fixture-folha','b');invalido(()=>inspecionar(sameRef));
  const sameDigest=structuredClone(e);metadata(estrut(sameDigest),'arquivo-fixture-estrutura','a');invalido(()=>inspecionar(sameDigest));
});

test('folha ou ato com vigência declarada definitiva continua sem autoridade',()=>{
  const e=declarado(fixture());metadata(folha(e),'arquivo-fixture-folha','a');
  folha(e).vigenciaDeclarada='definitiva';
  const r=inspecionar(e);
  assert.equal(r.contagens.anuladasConfirmadas,0);assert.equal(r.pontuaveis,0);
  const x=fixture();visual(x).vigenciaDeclarada='definitiva';invalido(()=>inspecionar(x));
  const y=fixture();folha(y).estadoRecebimento='ausente';folha(y).vigenciaDeclarada='definitiva';invalido(()=>inspecionar(y));
  const z=fixture();folha(z).vigenciaDeclarada='comprovada';invalido(()=>inspecionar(z));
});

test('posição/idioma/alínea e ID local únicos, sem ocorrência canônica ou estado oficial',()=>{
  const e=fixture();e.manifesto.ocorrencias.push(entradaConsulta(e,{idLocal:'fixture-outra'}));contagens(e);invalido(()=>inspecionar(e));
  const d=fixture();d.manifesto.ocorrencias.push(entradaConsulta(d,{posicao:5}));contagens(d);invalido(()=>inspecionar(d));
  for(const patch of [{posicao:0},{posicao:'1'},{idioma:'ingles'},{alinea:'a'},
    {pagina:-1},{idLocal:'autoral-x'},{estado:'completa'},{situacaoOficial:'anulada_confirmada'}]){
    const x=fixture();Object.assign(consulta(x),patch);invalido(()=>inspecionar(x));
  }
});

test('contagens calculadas da partição declarada, nenhum completo/apto/anulado confirmado',()=>{
  for(const k of Object.keys(fixture().manifesto.contagens)){
    const e=fixture();e.manifesto.contagens[k]++;invalido(()=>inspecionar(e));
  }
  const x=fixture();x.manifesto.contagens.ocorrenciasNominais='4';invalido(()=>inspecionar(x));
});

test('idiomas alternativos não multiplicam posições por participante nem misturam comum',()=>{
  const e=fixture();
  e.manifesto.ocorrencias=[
    entradaConsulta(e,{idLocal:'fixture-p1-en',posicao:1,idioma:'en'}),
    entradaConsulta(e,{idLocal:'fixture-p1-es',posicao:1,idioma:'es'}),
    entradaConsulta(e,{idLocal:'fixture-p2-en',posicao:2,idioma:'en'}),
    entradaConsulta(e,{idLocal:'fixture-p2-es',posicao:2,idioma:'es'}),
    entradaConsulta(e,{idLocal:'fixture-p3',posicao:3,idioma:null})];
  contagens(e);const r=inspecionar(e);
  assert.equal(r.contagens.posicoesPorParticipante,3);assert.equal(r.contagens.ocorrenciasNominais,5);
  const comum=structuredClone(e);comum.manifesto.ocorrencias.push(entradaConsulta(e,{idLocal:'fixture-p1-comum',posicao:1}));
  contagens(comum);invalido(()=>inspecionar(comum));
  const incompleto=structuredClone(e);incompleto.manifesto.ocorrencias.splice(3,1);contagens(incompleto);invalido(()=>inspecionar(incompleto));
});

test('alíneas discursivas contam posição-pai, sem duplicar pai/alínea ou misturar tipo',()=>{
  const e=fixture();e.manifesto.ocorrencias=[entradaConsulta(e,{idLocal:'fixture-d1a',posicao:1,tipo:'discursiva',alinea:'a'}),
    entradaConsulta(e,{idLocal:'fixture-d1b',posicao:1,tipo:'discursiva',alinea:'b'}),
    entradaConsulta(e,{idLocal:'fixture-d2',posicao:2,tipo:'discursiva'})];
  contagens(e);assert.equal(inspecionar(e).contagens.posicoesPorParticipante,2);
  assert.equal(inspecionar(e).contagens.ocorrenciasNominais,3);
  for(const patch of [{idLocal:'fixture-pai',alinea:null},{idLocal:'fixture-dup',alinea:'a'},
    {idLocal:'fixture-mix',tipo:'objetiva',alinea:null}]){
    const x=structuredClone(e);x.manifesto.ocorrencias.push({...x.manifesto.ocorrencias[0],...patch});contagens(x);invalido(()=>inspecionar(x));
  }
});

test('representação discursiva precisa ser compatível transversalmente entre idiomas',()=>{
  const e=fixture();
  const linha=(id,idioma,alinea)=>entradaConsulta(e,{idLocal:id,posicao:1,tipo:'discursiva',idioma,alinea});
  const com=(...linhas)=>{const x=fixture();x.manifesto.ocorrencias=linhas;return contagens(x)};
  // Contraexemplos: EN como pergunta-pai e ES em partes; ou partes
  // divergentes entre idiomas. Não presumir equivalência por número.
  invalido(()=>inspecionar(com(linha('fixture-en-pai','en',null),
    linha('fixture-es-a','es','a'),linha('fixture-es-b','es','b'))));
  invalido(()=>inspecionar(com(linha('fixture-en-a','en','a'),linha('fixture-en-b','en','b'),
    linha('fixture-es-a','es','a'))));
  invalido(()=>inspecionar(com(linha('fixture-en-a','en','a'),linha('fixture-en-b','en','b'),
    linha('fixture-es-b','es','b'),linha('fixture-es-c','es','c'))));
  const raiz=inspecionar(com(linha('fixture-en-pai','en',null),linha('fixture-es-pai','es',null)));
  assert.equal(raiz.contagens.posicoesPorParticipante,1);assert.equal(raiz.contagens.ocorrenciasNominais,2);
  const partes=inspecionar(com(linha('fixture-en-a','en','a'),linha('fixture-en-b','en','b'),
    linha('fixture-es-b','es','b'),linha('fixture-es-a','es','a')));
  assert.equal(partes.contagens.posicoesPorParticipante,1);assert.equal(partes.contagens.ocorrenciasNominais,4);
  assert.deepEqual([partes.liberados,partes.pontuaveis,partes.publicados],[0,0,0]);
});

test('resumo distingue artefatos listados, declarados, ausentes e sem vínculo',()=>{
  const e=fixture();e.manifesto.artefatos.push(artefato('fixture-contexto-declarado','texto_base'));
  e.manifesto.artefatos.push({...artefato('fixture-contexto-ausente','texto_base'),estadoRecebimento:'ausente'});
  const r=inspecionar(e);
  assert.equal(r.artefatosListados,7);assert.equal(r.artefatosDeclarados,4);
  assert.equal(r.artefatosAusentes,3);assert.equal(r.artefatosSemVinculo,2);
  assert.equal(r.artefatosListados,r.artefatosDeclarados+r.artefatosAusentes);
  assert.equal(r.comprovantesVerificados,0);
});

test('candidato declarado não é consulta, depende da estrutura e visual em estado coerente',()=>{
  const e=fixture();candidato(e).componentes.estruturaRef=null;invalido(()=>inspecionar(e));
  const aus=fixture();estrut(aus).estadoRecebimento='ausente';invalido(()=>inspecionar(aus));
  const semPagina=fixture();candidato(semPagina).pagina=null;invalido(()=>inspecionar(semPagina));
  const mist=fixture();consulta(mist).componentes.estruturaRef='fixture-estrutura-q2';invalido(()=>inspecionar(mist));
  const alias=fixture();alias.manifesto.ocorrencias[2].componentes.estruturaRef='fixture-estrutura-q2';invalido(()=>inspecionar(alias));
  const falta=fixture();candidato(falta).componentes.visualEstado='necessario_pendente';invalido(()=>inspecionar(falta));
  const decl=fixture();candidato(decl).componentes.visualEstado='declarado';invalido(()=>inspecionar(decl));
  const ref=fixture();candidato(ref).componentes.textoBaseRefs=['fixture-visual-q3'];invalido(()=>inspecionar(ref));
});

test('visual essencial e ato declarados mantêm retenções sem anulação confirmada',()=>{
  const e=fixture();e.manifesto.ocorrencias[2].componentes.visualEstado='nao_verificado';invalido(()=>inspecionar(e));
  const x=fixture();x.manifesto.artefatos.push({...artefato('fixture-ato','ato'),vigenciaDeclarada:'definitiva'});
  x.manifesto.ocorrencias[3].atoRef='fixture-ato';
  const r=inspecionar(x);assert.equal(r.contagens.retidasPreventivas,1);assert.equal(r.contagens.anuladasConfirmadas,0);
  x.manifesto.ocorrencias[3].situacaoOficial='anulada_confirmada';invalido(()=>inspecionar(x));
  const y=fixture();y.manifesto.ocorrencias[3].atoRef='fixture-folha';invalido(()=>inspecionar(y));
});

test('vínculo de folha declara localizador exato e papel, nunca letra/resultado',()=>{
  for(const patch of [{posicao:3},{idioma:'en'},{alinea:'a'}]){
    const e=fixture();Object.assign(candidato(e).folhaVinculo.localizador,patch);invalido(()=>inspecionar(e));
  }
  const x=fixture();candidato(x).folhaVinculo.folhaRef='fixture-prova';invalido(()=>inspecionar(x));
  const p=fixture();candidato(p).folhaVinculo.estado='confirmado';invalido(()=>inspecionar(p));
  const k=fixture();candidato(k).folhaVinculo.resposta='b';invalido(()=>inspecionar(k));
  const n=fixture();candidato(n).tipo='somatoria';invalido(()=>inspecionar(n));
  const d=fixture();candidato(d).tipo='discursiva';invalido(()=>inspecionar(d));
  folha(d).papel='grade_discursiva';d.manifesto.ocorrencias[2].tipo='discursiva';
  assert.equal(inspecionar(d).pontuaveis,0);
});

test('listas e objetos simples, não transportar getters, payload, segredo ou permissões',()=>{
  const e=fixture(),a=e.manifesto.ocorrencias;
  Object.defineProperty(a,'0',{enumerable:true,get(){throw new Error('getter executado')}});
  invalido(()=>inspecionar(e));
  const x=fixture();x.manifesto.ocorrencias=[,consulta(x)];invalido(()=>inspecionar(x));
  const h=fixture();Object.defineProperty(h.manifesto.artefatos[0],'oculto',{value:'fixture'});
  invalido(()=>inspecionar(h));
  for(const k of ['arquivo','enunciado','alternativas','imagem','gabarito','chave','direitosConfirmados','titular','publicado','treino','token']){
    const y=fixture();y.manifesto.artefatos[0][k]='fixture';invalido(()=>inspecionar(y));
  }
});

test('selo de declaração é determinístico, sensível a versão e vínculos; não é release',()=>{
  const e=fixture(),r=inspecionar(e);
  assert.equal(r.sha256Manifesto,selarArtefatoEditorial({tipo:r.tipo,modo:e.modo,documento:e.manifesto}));
  const rev=structuredClone(e);rev.manifesto=Object.fromEntries(Object.entries(rev.manifesto).reverse());
  assert.equal(inspecionar(rev).sha256Manifesto,r.sha256Manifesto);
  const v=fixture();v.manifesto.versaoRecebimento=2;assert.notEqual(inspecionar(v).sha256Manifesto,r.sha256Manifesto);
  const p=fixture();consulta(p).pagina=6;assert.notEqual(inspecionar(p).sha256Manifesto,r.sha256Manifesto);
  const f=fixture();folha(f).vigenciaDeclarada='preliminar';assert.notEqual(inspecionar(f).sha256Manifesto,r.sha256Manifesto);
  assert.throws(()=>validarLiberacao(r),/Artefato editorial inválido/);
  assert.throws(()=>selarPacote(e.manifesto),/Artefato editorial inválido/);
});

test('artefatos declarados sem vínculo e contexto compartilhado não entram em sessão',()=>{
  const e=fixture();e.manifesto.artefatos.push(artefato('fixture-contexto','texto_base'));
  assert.equal(inspecionar(e).artefatosSemVinculo,1);
  candidato(e).componentes.textoBaseRefs=['fixture-contexto'];
  e.manifesto.ocorrencias[2].componentes.textoBaseRefs=['fixture-contexto'];
  const r=inspecionar(e);assert.equal(r.artefatosSemVinculo,0);
  assert.equal(r.liberados,0);assert.equal(r.pontuaveis,0);
  assert.ok(!JSON.stringify(r).includes('fixture-contexto'));
});
