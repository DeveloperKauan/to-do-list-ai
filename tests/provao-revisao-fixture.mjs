// Somente bancada descartável de revisão documental. Nenhum DB, autenticação,
// arquivo privado, questão completa, resposta ou autorização é recebido.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {criarConsultaPrivadaProvao} from '../pesquisa/provao-consulta-privada.mjs';

const raiz=new URL('../',import.meta.url);
const modo='fixture_sintetica_sem_recebimento';
const pinos=Object.freeze({
 'prepara/acervo-provao.json':'002e044b5f9f948c1d937aca0e123e80229a8438',
 'pesquisa/provao-consulta-privada.mjs':'162d185ec300da192aff819c1beb91ac77e51ae5',
 'pesquisa/provao-rascunho-metadados.mjs':'b7110bfdfd96b2809f91f60c237ccca68da0ffc4',
 'prepara/acervo-provao-indice.js':'545df2f59011b229d24c784e9d48e4501c020528',
 'prepara/acervo-indice.js':'feb3c3743760761d4b84127562c5062e472bfb51',
 'motor/recebimento-caderno.mjs':'aa093e365556f00efeaf9fb712b69509b05d115e',
 'motor/conteudo.mjs':'86b41cc8ede44893ad8a969f31f272ac11a397f8',
 'prepara/style.css':'cb53b8e3dc29d5cc8e65eb9cd2369fba44f2c9ab',
 'prepara/assets/miolo.svg':'29915671b97766ad84fe1593225945b4a3ab9876',
 'prepara/assets/inter.woff2':'58255ad0e6248b24619ed9b4cd37a2643f2020e1',
 'prepara/assets/plus-jakarta-sans.woff2':'133a785937f8333448efcc836946983a320f0c8a',
});
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const sha=x=>createHash('sha256').update(x).digest('hex');
const ler=path=>readFileSync(new URL(path,raiz));
const campos=Object.freeze(['edicao','serie','aplicacao','dia','cadernoId','disciplina','idiomaDocumentado','assunto','habilidade','estado','tipoConteudo']);

function projetarFixture(indice,ano,codigo) {
  // Identidade pública real, recebimento e ocorrências candidatas INTEIRAMENTE
  // SINTÉTICOS. Estes rótulos não descrevem a revisão real dos cadernos.
  const c=indice.edicoes.find(e=>e.edicao===ano).cadernos.find(c=>c.codigo===codigo);
  const cid=c.id, aplicacao=c.aplicacao==='principal'?'principal':'reaplicacao',
    dia=c.dia===1?'ling-nat':'mat-hum', serie=c.serie, pos=new Map(c.itens.map(([n,p])=>[n,p]));
  const fonte=(papel,paginas)=>({fonte_id:'fixture-alias-'+papel,caderno_id:cid,edicao:ano,
    aplicacao,serie,dia,papel,sha256:sha('SENTINELA DOCUMENTO '+papel+cid),tamanho_bytes:50,paginas,custodia_verificada:1});
  const questao=(n,tipo_conteudo)=>({id:cid+'-q'+String(n).padStart(2,'0'),caderno_id:cid,
    posicao:n,pagina_pdf:pos.get(n),prova_fonte:'fixture-alias-prova',folha_fonte:'fixture-alias-gabarito',
    tipo_conteudo,revisao_status:'privada_pendente',folha_definitiva:0,treino_ativo:0,pontuavel:0,publicado:0});
  const questoes=[questao(1,'texto_conferido'),questao(2,'recorte_integral_texto_auxiliar'),questao(3,'texto_com_recorte_contexto')];
  const visual=(questao_id,asset_id,tipo,bytes)=>({questao_id,asset_id,tipo,sha256:sha(bytes),tamanho_bytes:Buffer.byteLength(bytes)});
  const imagens=[
    visual(questoes[0].id,'fixture-asset1','recorte_contexto','SENTINELA VISUAL A'),
    visual(questoes[1].id,'fixture-asset1','recorte_contexto','SENTINELA VISUAL A'),
    visual(questoes[1].id,'fixture-asset2','recorte_integral','SENTINELA VISUAL B'),
  ];
  const reservas=Array.from({length:(c.dia===1?48:42)-3},(_,i)=>({caderno_id:cid,posicao:i+4,pagina_pdf:pos.get(i+4)??null}));
  return {schema:'prepara.provao-rascunho-metadados/1',modo,caderno_id:cid,anoAplicacao:ano,versaoRecebimento:1,
    fontes:[fonte('prova',c.paginas_pdf??Math.max(...c.itens.map(x=>x[1]))),fonte('gabarito',1)],questoes,imagens,reservas};
}
export function criarRevisaoFixture(){
  for(const [p,h] of Object.entries(pinos)) if(blob(ler(p))!==h) throw new TypeError('Dependência da fixture divergente: '+p);
  const indicePublico=JSON.parse(ler('prepara/acervo-provao.json'));
  return criarConsultaPrivadaProvao({indicePublico,modo,
    projecoes:[projetarFixture(indicePublico,2026,'101'),projetarFixture(indicePublico,2023,'011')]});
}
const cabecalhos={
 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
 'Content-Security-Policy':"default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
 'Referrer-Policy':'no-referrer'
};
function resposta(res,status,mime,body){
  res.writeHead(status,{...cabecalhos,'Content-Type':mime});res.end(body);
}
function json(res,status,body){resposta(res,status,'application/json; charset=utf-8',JSON.stringify(body));}
function lerConsulta(p){
  if([...p.keys()].some(k=>!['q','cursor',...campos].includes(k))||p.getAll('q').length>1||p.getAll('cursor').length>1)
    throw new TypeError('Filtro inválido');
  const cursor=p.get('cursor')??'0';
  if(!/^(0|[1-9]\d*)$/.test(cursor))throw new TypeError('Cursor inválido');
  return {termo:p.get('q')??'',cursor:Number(cursor),
    filtros:Object.fromEntries(campos.filter(k=>p.has(k)).map(k=>[k,p.getAll(k)]))};
}
// Nenhum parâmetro seleciona outro modo ou fonte. Somente loopback, porta
// efêmera, recursos fixos e consultas GET à memória sintética.
export async function iniciarRevisaoFixture(){
  const consulta=criarRevisaoFixture();
  const estaticos=new Map([
    ['/',['tests/provao-revisao-fixture.html','text/html; charset=utf-8']],
    ['/review.js',['tests/provao-revisao-fixture.js','text/javascript; charset=utf-8']],
    ['/review.css',['tests/provao-revisao-fixture.css','text/css; charset=utf-8']],
    ['/style.css',['prepara/style.css','text/css; charset=utf-8']],
    ['/assets/miolo.svg',['prepara/assets/miolo.svg','image/svg+xml']],
    ['/assets/inter.woff2',['prepara/assets/inter.woff2','font/woff2']],
    ['/assets/plus-jakarta-sans.woff2',['prepara/assets/plus-jakarta-sans.woff2','font/woff2']],
  ].map(([k,[p,mime]])=>[k,{bytes:ler(p),mime}]));
  const server=createServer((req,res)=>{
    if(req.method!=='GET'){json(res,405,{erro:'operacao_indisponivel'});return}
    try{
      if(typeof req.url!=='string'||req.url.length>8192||!req.url.startsWith('/')||req.url.startsWith('//'))
        throw new TypeError('Consulta inválida');
      const u=new URL(req.url,'http://127.0.0.1');
      if(u.pathname==='/fixture/resumo'&&!u.search){json(res,200,consulta.resumo);return}
      if(u.pathname==='/fixture/buscar'){json(res,200,consulta.buscar(lerConsulta(u.searchParams)));return}
      if(u.pathname==='/fixture/ficha'&&[...u.searchParams.keys()].join(',')==='id'){
        json(res,200,consulta.previsualizar(u.searchParams.get('id')));return
      }
      const a=!u.search?estaticos.get(u.pathname):null;
      if(a){resposta(res,200,a.mime,a.bytes);return}
      json(res,404,{erro:'indisponivel'});
    }catch{json(res,400,{erro:'consulta_invalida'});}
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  return Object.freeze({url,pinos:Object.keys(pinos).length,
    fechar:()=>new Promise((ok,falha)=>server.close(e=>e?falha(e):ok()))});
}
