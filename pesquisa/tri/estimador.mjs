// Laboratório local. A aplicação pública não importa este módulo.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

// Fim do dia em Brasília. Aplicação impressa regular, calendário nacional.
const CALENDARIO = {
  2021: ['11-21', '11-28', '12-01', '12-01'],
  2022: ['11-13', '11-20', '11-23', '11-23'],
  2023: ['11-05', '11-12', '11-14', '11-14'],
  2024: ['11-03', '11-10', '11-14', '11-14'],
  2025: ['11-09', '11-16', '11-13', '11-19']
};
export const edicoes = Object.freeze(Object.keys(CALENDARIO).map(Number));
const versao = createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');

function exigir(ok, erro) {
  if (!ok) throw new TypeError(erro);
}
export function campos(x, lista) {
  exigir(x && Object.getPrototypeOf(x) === Object.prototype &&
    Object.keys(x).length === lista.length && lista.every(k => Object.hasOwn(x,k)),
  'Campos inválidos: use somente o esquema mínimo, sem identificadores.');
}
export function hash(s) {
  return typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
}
export function data(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
}

export function janela(ano, area, fase) {
  exigir(edicoes.includes(ano) && ['LC','CH','CN','MT'].includes(area) &&
    ['prova','gabarito'].includes(fase), 'Edição, área ou fase fora do protocolo.');
  const dia = ['LC','CH'].includes(area) ? 1 : 2;
  const datas = CALENDARIO[ano].map(d => ano + '-' + d);
  return {ano, area, fase, dia, prova:datas[dia-1], corte:datas[dia-1+(fase==='prova'?0:2)]};
}

// O bloco inteiro 2021–25 fica reservado, inclusive nos testes de 2025.
function historicoAnterior(h, j) {
  const curvas = new Map(), perfis = new Map();
  if (h === null) return {curvas, perfis};
  campos(h, ['area','ate','publicadoEm','fonteSha256','regraSha256','curva','origemPerfis','perfis']);
  exigir(h.area === j.area && Number.isInteger(h.ate) && h.ate >= 2009 && h.ate < edicoes[0] &&
    data(h.publicadoEm) && Number(h.publicadoEm.slice(0,4)) >= h.ate &&
    h.publicadoEm < j.prova &&
    hash(h.fonteSha256) && hash(h.regraSha256), 'Histórico não elegível no corte.');
  exigir(Array.isArray(h.curva) && Array.isArray(h.perfis), 'Agregados inválidos.');
  // Um arquivo de 2020 não era necessariamente público em 2021.
  exigir(h.perfis.length===0 ? h.origemPerfis===null :
    h.origemPerfis==='projecao_cega' || (h.origemPerfis==='inep_2020' &&
      h.ate===2020 && h.publicadoEm>='2022-02-19'), 'Perfis indisponíveis ou sem procedência.');
  for (const r of h.curva) {
    campos(r,['validas','acertos','n','media']);
    const id = r.validas + ':' + r.acertos;
    exigir(Number.isInteger(r.validas) && r.validas > 0 && r.validas <= 45 &&
      Number.isInteger(r.acertos) && r.acertos >= 0 && r.acertos <= r.validas &&
      Number.isSafeInteger(r.n) && r.n >= 30 && Number.isFinite(r.media) &&
      r.media >= 0 && r.media <= 1500 && !curvas.has(id), 'Curva inválida ou repetida.');
    curvas.set(id,r.media);
  }
  for (const r of h.perfis) {
    campos(r,['perfil','a','b','c']);
    exigir(typeof r.perfil === 'string' && /^[a-z][a-z0-9_-]{0,30}$/.test(r.perfil) &&
      !perfis.has(r.perfil) && [r.a,r.b,r.c].every(Number.isFinite) &&
      r.a > 0 && r.a <= 10 && Math.abs(r.b) <= 10 && r.c >= 0 && r.c < 1,
    'Perfil 3PL inválido ou repetido.');
    perfis.set(r.perfil,r);
  }
  return {curvas,perfis};
}

// Grade fixa em theta padronizado, prior N(0,1). Pré-calcula log-verossimilhanças
// por item. Usa log1p e deslocamento pelo máximo para não multiplicar 45 caudas.
function prepararEap(itens) {
  const grade = Float64Array.from({length:321}, (_,i)=>(i-160)/20);
  const base = grade.map(t => -t*t/2);
  const deltas = itens.map(({a,b,c}) => grade.map((t,i) => {
    const z = a*(t-b);
    const logErro = Math.log1p(-c) - Math.max(z,0) - Math.log1p(Math.exp(-Math.abs(z)));
    const logAcerto = Math.log(c + (1-c)/(1+Math.exp(-z)));
    base[i] += logErro;
    return logAcerto-logErro;
  }));
  return corretas => {
    const massa = base.slice();
    for (const pos of corretas) {
      const delta = deltas[pos];
      for (let i=0; i<massa.length; i++) massa[i] += delta[i];
    }
    let max = -Infinity, soma = 0, media = 0;
    for (const log of massa) max = Math.max(max,log);
    for (let i=0; i<massa.length; i++) {
      massa[i] = Math.exp(massa[i]-max);
      soma += massa[i];
      media += grade[i]*massa[i];
    }
    function quantil(q) {
      let f = 0;
      for (let i=0; i<massa.length; i++) {
        f += massa[i];
        if (f >= q*soma) return 500+100*grade[i];
      }
      throw new RangeError('Falha numérica na quadratura.');
    }
    // Intervalo posterior da habilidade nesse modelo; não é intervalo calibrado da nota.
    return {nota:500+100*media/soma, intervalo90:[quantil(.05),quantil(.95)]};
  };
}

function prepararCaderno(t, janela, historico) {
  campos(t,['caderno','idioma','provaSha256','gabarito','perfis']);
  const inicio = janela.dia === 1 ? 1 : 5;
  exigir(Number.isInteger(t.caderno) && t.caderno >= inicio && t.caderno < inicio+4 &&
    (janela.area==='LC' ? ['en','es'].includes(t.idioma) : t.idioma===null) &&
    hash(t.provaSha256), 'Caderno ou idioma incompatível com a área.');
  const g = t.gabarito;
  if (g === null) {
    exigir(t.perfis === null, 'Não atribua perfis sem chave.');
    return {validas:null};
  }
  campos(g,['publicadoEm','sha256','chave']);
  exigir(janela.fase === 'gabarito' && g.publicadoEm === janela.corte && hash(g.sha256) &&
    typeof g.chave === 'string' && /^[A-E-]{45}$/.test(g.chave) && /[A-E]/.test(g.chave),
  'Chave futura, de outra fase ou incompatível com a área.');
  const posicoes = Array.from({length:45}, (_,i)=>i).filter(i => g.chave[i]!=='-');
  if (t.perfis === null) return {chave:g.chave,posicoes,validas:posicoes.length};
  exigir(Array.isArray(t.perfis) && t.perfis.length === 45 && Array.from(t.perfis).every((p,i) =>
    g.chave[i]==='-' ? p===null : typeof p==='string' && historico.perfis.has(p)),
  'Todo item válido precisa de perfil histórico; anulados não recebem perfil.');
  const eap = prepararEap(posicoes.map(i => historico.perfis.get(t.perfis[i])));
  return {chave:g.chave,posicoes,validas:posicoes.length,eap};
}

const abster = motivo => ({acertos:null, curva:null, eap:null, motivo});

export function congelar(config) {
  // Cópia privada: mutações posteriores no manifesto não alteram a previsão.
  const plano = structuredClone(config);
  campos(plano,['ano','area','fase','historico','cadernos']);
  const j = janela(plano.ano, plano.area, plano.fase);
  const h = historicoAnterior(plano.historico,j);
  const provas = new Map(), cobertura = [];
  exigir(Array.isArray(plano.cadernos) && plano.cadernos.length, 'Nenhum caderno.');
  for (const t of plano.cadernos) {
    const p = prepararCaderno(t,j,h);
    const chave = t.caderno+':'+t.idioma;
    exigir(!provas.has(chave), 'Caderno duplicado.');
    provas.set(chave,p);
    cobertura.push({caderno:t.caderno, idioma:t.idioma, validas:p.validas, comPerfis:Boolean(p.eap)});
  }
  const selo = createHash('sha256').update(versao).update(JSON.stringify(plano)).digest('hex');
  function prever(entrada) {
    campos(entrada,['ano','area','caderno','idioma','respostas']);
    const {ano,area,caderno,idioma,respostas} = entrada;
    const p = provas.get(caderno+':'+idioma);
    exigir(ano === j.ano && area === j.area && p && Number.isInteger(caderno) &&
      (area==='LC' ? ['en','es'].includes(idioma) : idioma===null) &&
      typeof respostas === 'string' && /^[A-E.*?]{45}$/.test(respostas),
    'Resposta incompatível com o plano congelado.');
    if (!p.chave) return abster('sem_gabarito');
    const corretas = [];
    for (const [k,i] of p.posicoes.entries()) {
      if (respostas[i]==='?') return abster('resposta_desconhecida');
      if (respostas[i]===p.chave[i]) corretas.push(k);
    }
    const acertos = corretas.length;
    return {acertos, curva:h.curvas.get(p.validas+':'+acertos) ?? null,
      eap:p.eap?.(corretas) ?? null, motivo:null};
  }
  return Object.freeze({janela:Object.freeze(j), selo, versao,
    cadernos:Object.freeze(cobertura.map(Object.freeze)), prever});
}
