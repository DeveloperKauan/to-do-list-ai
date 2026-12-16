// Gera a referência por acertos sem abrir gabaritos ou notas de participantes.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {campos, data, edicoes, hash, janela} from './estimador.mjs';

const sha = b=>createHash('sha256').update(b).digest('hex');
const regraSha256 = sha(readFileSync(new URL(import.meta.url)));

function exigir(ok) {
  if (!ok) throw new TypeError('Agregado histórico fora do esquema, duplicado ou indisponível no corte.');
}

export function prepararCurva({ano,area}, lotes) {
  const {prova} = janela(ano,area,'prova');
  exigir(Array.isArray(lotes) && lotes.length>0);
  const fontes = new Map(), grupos = new Map();
  for (const lote of lotes) {
    campos(lote,['edicao','area','publicadoEm','fonteSha256','fonte','celulas']);
    exigir(Number.isInteger(lote.edicao) && lote.edicao>=2009 && lote.edicao<edicoes[0] &&
      lote.area===area && data(lote.publicadoEm) && Number(lote.publicadoEm.slice(0,4))>=lote.edicao &&
      lote.publicadoEm<prova && hash(lote.fonteSha256) &&
      typeof lote.fonte==='string' && /^https:\/\/(download\.inep\.gov\.br\/|www\.gov\.br\/inep\/)[a-zA-Z0-9_./#%-]+$/.test(lote.fonte) &&
      Array.isArray(lote.celulas) && lote.celulas.length>0 && !fontes.has(lote.edicao));
    fontes.set(lote.edicao,lote);
    const vistas=new Set();
    for (const r of lote.celulas) {
      campos(r,['validas','acertos','n','somaDecimos']);
      const id=r.validas+':'+r.acertos;
      // A edição original da nota pode ter uma precisão distinta; use décimos exatos.
      exigir(Number.isInteger(r.validas) && r.validas>=1 && r.validas<=45 &&
        Number.isInteger(r.acertos) && r.acertos>=0 && r.acertos<=r.validas &&
        Number.isSafeInteger(r.n) && r.n>=30 && Number.isSafeInteger(r.somaDecimos) &&
        r.somaDecimos>=0 && r.somaDecimos<=r.n*15000 && !vistas.has(id));
      vistas.add(id);
      if (!grupos.has(id)) grupos.set(id,{validas:r.validas,acertos:r.acertos,n:0,somaDecimos:0});
      const g=grupos.get(id);
      g.n+=r.n;
      g.somaDecimos+=r.somaDecimos;
      exigir(Number.isSafeInteger(g.n) && Number.isSafeInteger(g.somaDecimos));
    }
  }
  const proveniencia = [...fontes.values()].sort((a,b)=>a.edicao-b.edicao)
    .map(({edicao,area,publicadoEm,fonteSha256,fonte,celulas})=>({edicao,area,publicadoEm,fonteSha256,fonte,
      celulasSha256:sha(JSON.stringify([...celulas].sort((a,b)=>a.validas-b.validas||a.acertos-b.acertos)
        .map(({validas,acertos,n,somaDecimos})=>[validas,acertos,n,somaDecimos])))}));
  const curva = [...grupos.values()].sort((a,b)=>a.validas-b.validas||a.acertos-b.acertos)
    .map(({validas,acertos,n,somaDecimos})=>({validas,acertos,n,media:somaDecimos/n/10}));
  const publicadoEm=proveniencia.map(p=>p.publicadoEm).sort().at(-1);
  const historico={area, ate:proveniencia.at(-1).edicao, publicadoEm,
    fonteSha256:sha(JSON.stringify(proveniencia)), regraSha256, curva, origemPerfis:null, perfis:[]};
  return {historico,proveniencia};
}
