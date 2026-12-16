import test from 'node:test';
import assert from 'node:assert/strict';
import {criarConteudo,selarPacote} from '../motor/conteudo.mjs';

// Não representa aula, licença ou aprovação real.
const escopo={prova:'enem',edicao:2026,matriz:'teste',versaoMatriz:1,competencia:'h-x'};
const amostra=(versao=1)=>({
  semana:'piloto',escopo:{...escopo},versao,titulo:'Conteúdo sintético '+versao,segundos:120,
  fontes:[{id:'orig1',tipo:'autoral',licenca:'licenca-propria',url:null,credito:'Crédito de teste'},
    {id:'ref1',tipo:'externa',licenca:'somente-link',url:'https://www.gov.br/inep/pt-br',credito:'Inep'}],
  leitura:{abertura:{fonte:'orig1',texto:'Abertura sintética.'},conceito:{fonte:'orig1',texto:'Conceito sintético.'}},
  itens:Object.fromEntries(['sondagem','transferencia','revisao'].map((k,i)=>
    [k,{id:'q'+i,versao:'v1',ocorrencia:k+'-restrita'}]))
});
const atestar=(p,publicarEm='2026-12-16')=>({sha256:selarPacote(p),publicarEm,
  revisao:{registro:'parecer-q'+p.versao,em:'2026-12-14'},direitos:{registro:'direitos-q'+p.versao,em:'2026-12-15'}});
const consultar={semana:'piloto',escopo};
const hoje='2026-12-16';
const montar=opts=>criarConteudo({competencias:[escopo],pacotes:[amostra()],liberacoes:[],...opts});

test('selo de revisão exato não revela rascunho; datas e ordem de chaves não forjam autorização',()=>{
  const p=amostra(), f=montar();
  assert.deepEqual(f.consultar(consultar,hoje),{estado:'sem_conteudo',aula:null});
  const l=atestar(p);
  assert.equal(selarPacote(Object.fromEntries(Object.entries(p).reverse())),l.sha256);
  assert.equal(montar({liberacoes:[l]}).consultar(consultar,'2026-12-15').estado,'sem_conteudo');
  p.leitura.conceito.texto='Mutação depois do parecer';
  assert.throws(()=>montar({pacotes:[p],liberacoes:[l]}));
  assert.throws(()=>montar({liberacoes:[{...l,direitos:{...l.direitos,em:'2026-12-18'}}]}));
  assert.throws(()=>montar({liberacoes:[{...l,direitos:l.revisao}]}));
  assert.throws(()=>montar({liberacoes:[{...l,docente:'Sem essa afirmação'}]}));
});

test('publicação não vaza chaves, parecer, recibos, item reservado ou competência alternativa',()=>{
  const f=montar({liberacoes:[atestar(amostra())]});
  const a=f.consultar(consultar,hoje);
  assert.equal(a.estado,'disponivel');
  assert.equal(a.aula.pratica,'sem_pratica_disponivel');
  assert.doesNotMatch(JSON.stringify(a),/restrita|parecer-q|direitos-q|gabarito|"itens"/i);
  a.aula.escopo.edicao=2027;
  assert.equal(f.consultar(consultar,hoje).aula.escopo.edicao,2026);
  for (const trocado of [{edicao:2025},{versaoMatriz:2},{prova:'fuvest'},{competencia:'h-y'}])
    assert.deepEqual(f.consultar({semana:'piloto',escopo:{...escopo,...trocado}},hoje),
      {estado:'sem_conteudo',aula:null});
});

test('rascunho novo não oculta versão aprovada; revogar última publicada não ressuscita antiga',()=>{
  const [p,q,r]=[1,2,3].map(amostra);
  const libs=[atestar(p),atestar(q,'2026-12-17'),atestar(r,'2026-12-20')];
  const f=montar({pacotes:[p,q,r],liberacoes:libs,revogados:[{sha256:libs[1].sha256,em:'2026-12-18'}]});
  assert.equal(f.consultar(consultar,hoje).aula.versao,1);
  assert.equal(f.consultar(consultar,'2026-12-17').aula.versao,2);
  assert.equal(f.consultar(consultar,'2026-12-18').estado,'sem_conteudo');
  assert.equal(f.consultar(consultar,'2026-12-20').aula.versao,3);
  assert.equal(montar({pacotes:[p,q],liberacoes:[libs[0]]}).consultar(consultar,'2026-12-20').aula.versao,1);
  assert.throws(()=>montar({pacotes:[p,{...p,titulo:'conteúdo conflitante'}]}));
});

test('não aceita cópia externa, fonte desconhecida, link enganoso, HTML ou variantes do mesmo item',()=>{
  const p=amostra();
  assert.throws(()=>selarPacote({...p,fontes:p.fontes.slice(1)}));
  for (const url of ['https://www.gov.br@teste.example/path','https://www.gov.br.evil.example/path',
    'https://www.gov.br/path?segredo=x','http://www.gov.br/path','https://127.0.0.1/path'])
    assert.throws(()=>selarPacote({...p,fontes:[p.fontes[0],{...p.fontes[1],url}]}));
  assert.throws(()=>selarPacote({...p,fontes:[p.fontes[0],{...p.fontes[1],licenca:'copiar-tudo'}]}));
  assert.throws(()=>selarPacote({...p,leitura:{...p.leitura,abertura:{fonte:'ref1',texto:'Cópia'}}}));
  assert.throws(()=>selarPacote({...p,leitura:{...p.leitura,abertura:{fonte:'orig1',texto:'<a>'}}}));
  assert.throws(()=>selarPacote({...p,itens:{...p.itens,revisao:{...p.itens.revisao,id:p.itens.sondagem.id}}}));
});

test('referências só ao motor no escopo, versão e edição revistos; sem item elegível não parece disponível',()=>{
  const p=amostra(), l=atestar(p);
  const itens=Object.values(p.itens);
  const fonte=(muda={})=>({itensDaSessao:()=>itens.map(r=>({id:r.id,ocorrencias:[{
    ...r,tipo:'objetiva',classificacao:'revisada',correcao:'oficial',resolucao:'revisada',
    prova:'ENEM',edicao:2026,...muda
  }]}))});
  const vinculos=itens.map(ref=>({escopo,ref}));
  const busca={hoje,versao:1,etapa:'revisao',exposicoes:[]};
  const comp=montar({liberacoes:[l],acervo:fonte(),vinculos});
  assert.equal(comp.consultar(consultar,hoje).aula.pratica,'referencias_elegiveis');
  assert.ok(!JSON.stringify(comp.consultar(consultar,hoje)).includes('revisao-restrita'));
  assert.deepEqual(comp.obterReferencia(consultar,busca),{estado:'elegivel',ref:p.itens.revisao});
  assert.equal(comp.obterReferencia(consultar,{...busca,exposicoes:[p.itens.revisao.id]}).estado,'sem_pratica_disponivel');
  assert.equal(comp.obterReferencia(consultar,{...busca,versao:2}).estado,'versao_atualizada');
  for (const altera of [{edicao:2025},{classificacao:'sugerida'},{resolucao:'pendente'},{correcao:'anulada'}]) {
    const f=montar({liberacoes:[l],acervo:fonte(altera),vinculos});
    assert.equal(f.consultar(consultar,hoje).aula.pratica,'sem_pratica_disponivel');
    assert.equal(f.obterReferencia(consultar,busca).ref,null);
  }
});
