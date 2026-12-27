// Dublê em memória: não carregar na aplicação. Nada aqui representa uma questão real.
// Só implementa os campos exercitados pelos testes; não é um mecanismo de busca.
const grafico = {disciplina:'Matemática', assunto:'Função afim', habilidade:'Interpretar gráficos'};
const azul = {
  id:'f1', ocorrencia:'azul-1', versao:'v1', numero:'1', caderno:'Azul', dia:2,
  prova:'ENEM', edicao:2025, anoAplicacao:2025, tipo:'objetiva', origem:'INEP',
  url:'https://www.gov.br/inep/', permissao:'metadados', publicado:true,
  classificacao:'sugerida', trilhas:[grafico], correcao:'oficial', gabarito:'B',
  fonteCorrecao:'https://download.inep.gov.br/', resolucao:'revisada',
  enunciado:'Qual valor é igual a 1 + 1?',
  opcoes:[...'ABCDE'].map((id,i)=>({id,texto:String(i+1)})),
  solucao:'EXPLICAÇÃO PRIVADA', revisor:'fictício'
};
const escrita = {
  id:'p1', ocorrencia:'fu-p1', versao:'v1', numero:'2a', caderno:'D2', dia:2, fase:2,
  prova:'Fuvest', edicao:2027, anoAplicacao:2026, tipo:'discursiva', origem:'Fuvest',
  url:'https://www.fuvest.br/', permissao:'metadados', publicado:true,
  classificacao:'sugerida', correcao:'pendente', resolucao:'pendente',
  trilhas:[{...grafico, assunto:'Probabilidade', habilidade:'Contar casos'}]
};
export const dados = [
  azul, {...azul, ocorrencia:'rosa-5', caderno:'Rosa', numero:'5', gabarito:'C',
    opcoes:azul.opcoes.map((o,i)=>({...o,texto:'13245'[i]}))}, escrita,
  {...azul, id:'vetado', ocorrencia:'fora', correcao:'anulada'},
  {...escrita,id:'aberta',ocorrencia:'texto'}
];

const campos = ['id','versao','ocorrencia','tipo','prova','caderno','anoAplicacao','edicao',
  'dia','fase','idioma','classificacao','correcao','resolucao','trilhas'];
const normal = v => String(v).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();

function criarCatalogo(registros) {
  const itens = registros.filter(r => r.publicado && r.permissao==='metadados' && r.correcao!=='anulada');
  const versoes=new Map();
  for (const r of itens) {
    if (versoes.has(r.id) && versoes.get(r.id)!==r.versao) throw new TypeError('Duas versões');
    versoes.set(r.id,r.versao);
    if (r.correcao==='oficial' && (!r.fonteCorrecao?.startsWith('https://') ||
        (r.tipo==='objetiva' && !r.gabarito))) throw new TypeError('Chave fictícia inválida');
  }
  return {buscar({cursor=0,limite=100,filtros={},termo=''}={}) {
    const grupos=new Map();
    const pares=Object.entries(filtros);
    if (pares.some(([k])=>![...campos,'disciplina','assunto','habilidade'].includes(k)))
      throw new TypeError('Filtro desconhecido');
    for (const r of itens) {
      if (!r.trilhas.some(t=>normal(t.assunto).includes(normal(termo)) &&
          pares.every(([k,vs])=>{
            const v=campos.includes(k)?r[k]:t[k];
            return v!=null && vs.map(normal).includes(normal(v));
          }))) continue;
      if (!grupos.has(r.id)) grupos.set(r.id,{id:r.id,ocorrencias:[]});
      grupos.get(r.id).ocorrencias.push(Object.fromEntries(campos.map(k=>[k,r[k]])));
    }
    return {total:grupos.size, itens:structuredClone([...grupos.values()].slice(cursor,cursor+limite)),
      proximo:cursor+limite<grupos.size ? cursor+limite : null};
  }};
}
function avaliar(r, t) {
  if (['id','versao','ocorrencia'].some(k=>r[k]!==t[k])) throw new TypeError('Referência');
  if (r.correcao!=='oficial') return {estado:r.correcao,acertou:null};
  if (r.tipo!=='objetiva') return {estado:'revisão necessária',acertou:null};
  return {estado:'oficial',acertou:r.gabarito===t.resposta,explicacao:r.solucao};
}
// Exclusivamente o exercício sintético deste dublê e suas cópias de teste.
function autorizarTentativa(r,versaoLote) {
  const cli=r.prova==='FIXTURE' && r.origem==='SINTETICA' && r.caderno==='Demo';
  const exemplo=dados.slice(0,2).find(d=>d.ocorrencia===r.ocorrencia) ?? azul;
  if ((!cli && (r.prova!==exemplo.prova || r.origem!==exemplo.origem || r.edicao!==exemplo.edicao)) ||
      r.enunciado!==exemplo.enunciado ||
      JSON.stringify(r.opcoes)!==JSON.stringify(exemplo.opcoes)) return null;
  return {id:r.id,versao:r.versao,ocorrencia:r.ocorrencia,versaoLote,
    autorizada:true,completa:true,perfilAlternativas:'A-E'};
}
export const fonte = {criarCatalogo,avaliar,autorizarTentativa};
