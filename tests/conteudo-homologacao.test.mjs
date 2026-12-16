import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {iniciarHomologacao} from '../servidor/homologacao.mjs';
import {selarPacote} from '../motor/conteudo.mjs';
import {dados,fonte} from './fonte-ficticia.mjs';

const escopo={prova:'enem',edicao:2025,matriz:'matriz-teste',versaoMatriz:1,competencia:'h-a'};
const escolha={semana:'semana-a',escopo};
const p={...escolha,versao:1,titulo:'Teste de aula',segundos:240,
  fontes:[{id:'propria-1',tipo:'autoral',licenca:'licenca-propria',url:null,credito:'Crédito sintético'}],
  leitura:{abertura:{fonte:'propria-1',texto:'Abertura sintética.'},
    conceito:{fonte:'propria-1',texto:'Explicação sintética.'}},
  itens:{sondagem:null,transferencia:null,revisao:{id:'nao-sair',versao:'v1',ocorrencia:'nao-sair-a'}}};
const l={sha256:selarPacote(p),publicarEm:'2026-12-16',revisao:{registro:'parecer-teste',em:'2026-12-15'},
  direitos:{registro:'direito-teste',em:'2026-12-15'}};
const acervo=dados.slice(0,2).map(r=>({...r,classificacao:'revisada',segundos:20}));
async function preparar(t,liberacoes) {
  let ms=Date.UTC(2026,11,16,2,59);
  const app=await iniciarHomologacao({registros:acervo,fonte,versaoLote:'fixture',
    agora:()=>ms,editorial:{competencias:[escopo],pacotes:[p],liberacoes}});
  t.after(()=>app.fechar());
  const token=app.emitirCredencialLocal();
  return {
    adiantar:n=>{ms+=n;}, post: async (rota,b,credencial=true)=>{
      const r=await fetch(app.url+'/v1/local/'+rota,{method:'POST', body:JSON.stringify(b),
        headers:{'Content-Type':'application/json',...(credencial?{Authorization:'Bearer '+token}:{})}});
      assert.equal(r.headers.get('cache-control'),'no-store');
      return {status:r.status,dados:await r.json()};
    }
  };
}

test('aula só via sessão de homologação, no escopo e após liberação; avaliação bloqueia a leitura',async t=>{
  const c=await preparar(t,[l]);
  assert.equal((await c.post('estudo/aula',escolha,false)).status,401);
  assert.equal((await c.post('estudo/aula',escolha)).dados.estado,'sem_conteudo');
  c.adiantar(60000);
  const {status,dados}=await c.post('estudo/aula',escolha);
  assert.equal(status,200);
  assert.equal(dados.estado,'disponivel');
  assert.equal(dados.aula.pratica,'sem_pratica_disponivel');
  assert.doesNotMatch(JSON.stringify(dados),/nao-sair|parecer-teste|direito-teste/i);
  assert.equal((await c.post('estudo/aula',{...escolha,liberacoes:[l]})).status,400);
  assert.equal((await c.post('estudo/aula',{...escolha,escopo:{...escopo,edicao:2026}})).dados.estado,'sem_conteudo');
  const r=await c.post('rodadas',{operacaoId:randomUUID(),prova:'ENEM',quantidade:1,segundos:60});
  assert.equal(r.dados.situacao,'em_andamento');
  assert.equal((await c.post('estudo/aula',escolha)).status,409);
  await c.post('rodadas/encerrar',{rodadaId:r.dados.rodadaId});
  assert.equal((await c.post('estudo/aula',escolha)).dados.estado,'disponivel');
});

test('rascunho com fontes nunca chega à resposta, mesmo na sessão autenticada localmente',async t=>{
  const c=await preparar(t,[]);
  c.adiantar(60000);
  assert.deepEqual(await c.post('estudo/aula',escolha),{status:200,dados:{estado:'sem_conteudo',aula:null}});
});
