// Lê somente bytes locais explicitamente escolhidos. Retrato documental, não
// índice de atos vigentes nem agenda. Nenhuma consulta, cache ou publicação.
import {createHash} from 'node:crypto';

const fuso='America/Sao_Paulo';
const dia=new Intl.DateTimeFormat('sv-SE',{timeZone:fuso,dateStyle:'short'});
const fontesOficiais=new Set(['www.gov.br','www.in.gov.br','mecnormas.mec.gov.br','download.inep.gov.br']);
const leitores=new WeakSet();
export const ehLeitorDeRetrato=x=>leitores.has(x);
const data=d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
const pequeno=(x,n)=>typeof x==='string' && x.trim()===x && x.length>=1 && x.length<=n &&
  !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x);
const digest=(value,n)=>typeof value==='string' && value.length===n && /^[0-9a-f]+$/.test(value);
const opcoes=Object.freeze({
  'inscricoes:regular:fim': {id:'inscricao',rotulo:'Inscrições',retificacao:'fim-inscricao',tipo:'periodo'},
  'inscricoes:regular:pagamento': {id:'taxa',rotulo:'Pagamento da taxa',retificacao:'fim-pagamento',tipo:'valor'},
  'resultado:regular:divulgacao': {id:'resultado-previsto',rotulo:'Divulgação do resultado',tipo:'data'}
});
function exigir(ok) {
  if (!ok) throw new TypeError('Retrato de edital inválido ou sem integridade.');
}
function fonteLida(s) {
  try {
    const u=new URL(s.url);
    return s.orgao==='Inep' && s.estado==='consultado' && pequeno(s.url,900) &&
      pequeno(s.localizador,120) && u.href===s.url && u.protocol==='https:' &&
      fontesOficiais.has(u.hostname) && (u.hostname!=='www.gov.br' || u.pathname.startsWith('/inep/')) &&
      !u.username && !u.password && !u.search && !u.hash && !u.port && u.pathname!=='/';
  } catch { return false; }
}
function consultarFontes(f,base) {
  if (!Array.isArray(f.fontes) || !f.fontes.length) return [];
  return f.fontes.filter(k=>typeof k==='string' && Object.hasOwn(base.fontes,k))
    .map(k=>({s:base.fontes[k],k})).filter(({s})=>fonteLida(s) &&
      ['publicadoEm','atualizadoEm'].every(k=>!Object.hasOwn(s,k) || data(s[k]) && s[k]<=base.conferidoEm));
}
const sem=(motivo)=>({estado:'sem_evidencia',motivo,resultado:null});

export function criarLeitorDeRetrato({bytes,sha256,commit}) {
  exigir(Buffer.isBuffer(bytes) && bytes.length>0 && bytes.length<=96*1024 &&
    digest(sha256,64) && digest(commit,40) && createHash('sha256').update(bytes).digest('hex')===sha256);
  let b;
  try { b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { exigir(false); }
  exigir(b?.schema===1 && b.programa==='ENEM' && b.natureza==='exame-nacional' && b.fuso===fuso &&
    Number.isInteger(b.edicao) && b.edicao>=2009 && b.edicao<=2100 && data(b.conferidoEm) &&
    b.fontes && !Array.isArray(b.fontes) && Array.isArray(b.fatos) && Array.isArray(b.evolucao));
  const fatos=new Map();
  for (const f of b.fatos) {
    exigir(pequeno(f?.id,75) && !fatos.has(f.id));
    fatos.set(f.id,f);
  }
  function consultar(s,agora) {
    if (s?.prova!=='enem' || s.edicao!==b.edicao) return sem('edicao_sem_dados');
    if (!Number.isFinite(Date.parse(agora))) return sem('instante_sem_dados');
    const hoje=dia.format(new Date(agora));
    if (hoje<b.conferidoEm) return sem('retrato_posterior_ao_corte');
    const busca=[s.fase,s.aplicacao,s.evento].join(':');
    if (!Object.hasOwn(opcoes,busca)) return sem('evento_ou_aplicacao_sem_dados');
    const o=opcoes[busca], f=fatos.get(o.id);
    if (!f || f.tipo!==o.tipo || (f.aplicacao && f.aplicacao!==s.aplicacao))
      return sem('evento_ou_aplicacao_sem_dados');
    const lidas=consultarFontes(f,b);
    if (!lidas.length) return sem('sem_fonte_oficial_consultada');

    if (o.retificacao) {
      const v=b.evolucao.filter(e=>e?.campo===o.retificacao);
      if (v.length!==1 || !data(f.fim) || v[0].atual!==f.fim ||
          !Array.isArray(v[0].fontes) || !lidas.some(({k,s})=>v[0].fontes.includes(k) &&
            ['retificacao','comunicado'].includes(s.tipo)))
        return sem('revisao_de_prazo_nao_reconciliada');
    }
    let prazo;
    if (f.temporalidade==='encerrado-na-data-da-checagem' && data(f.fim) && f.fim<b.conferidoEm &&
        (o.tipo!=='periodo' || data(f.inicio) && f.inicio<=f.fim))
      prazo={estado:'encerrado',fim:f.fim,...(o.tipo==='periodo' ? {inicio:f.inicio} : {})};
    else if (f.situacao==='previsto' && f.temporalidade==='previsto-na-data-da-checagem' &&
        data(f.data) && f.data>b.conferidoEm)
      prazo={estado:hoje<f.data ? 'previsto' : 'previsao_sem_confirmacao',data:f.data};
    else return sem('prazo_incompativel_com_retrato');

    return {estado:'referencia_documental',resultado:{tipo:'prazo_do_retrato',rotulo:o.rotulo,prazo,
      recorte:{prova:s.prova,edicao:s.edicao,fase:s.fase,aplicacao:s.aplicacao,evento:s.evento},
      conferidoEm:b.conferidoEm,fonte:lidas.map(({s})=>({url:s.url,localizador:s.localizador})),
      commit,sha256,agendaAoVivo:false,mostrarNaCapa:false}};
  }
  const leitor=Object.freeze({consultar});
  leitores.add(leitor);
  return leitor;
}
