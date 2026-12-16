// Entrada privada e sequencial, sem persistir previsões nem respostas.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {campos, congelar, data, edicoes, hash} from './estimador.mjs';

const MINIMO = 30;
const versao = createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');

function erros() {
  // Histograma do erro absoluto em décimos. Média, viés e RMSE sem arredondamento.
  const hist = new Float64Array(23001);
  let n=0, soma=0, absoluto=0, quadrado=0, cobertos=0, largura=0;
  return {
    incluir(nota, alvo, peso, intervalo) {
      if (nota === null) return;
      const e = nota-alvo;
      n += peso;
      soma += peso*e;
      absoluto += peso*Math.abs(e);
      quadrado += peso*e*e;
      hist[Math.round(Math.abs(e)*10)] += peso;
      if (intervalo) {
        const [min,max] = intervalo;
        if (alvo >= min && alvo <= max) cobertos += peso;
        largura += peso*(max-min);
      }
    },
    resumir(total, eap) {
      function quantil(q) {
        let acumulado=0;
        for (let i=0; i<hist.length; i++) {
          acumulado += hist[i];
          if (acumulado >= Math.ceil(n*q)) return i/10;
        }
        throw new RangeError('Erro fora do domínio.');
      }
      const medidas = n < MINIMO ? null : {
        mae:absoluto/n, rmse:Math.sqrt(quadrado/n), vies:soma/n,
        erroAbsolutoP50:quantil(.5), erroAbsolutoP90:quantil(.9), erroAbsolutoP95:quantil(.95),
        ...(eap && {coberturaIntervalo90:cobertos/n, larguraMedia90:largura/n})
      };
      return {n, abstencoes:total-n, cobertura:total ? n/total : null, medidas};
    }
  };
}

function grupo() {
  const curva = erros(), eap = erros(), comunsCurva = erros(), comunsEap = erros();
  let n = 0;
  return {
    incluir(pred, alvo, peso) {
      n += peso;
      curva.incluir(pred.curva,alvo,peso);
      eap.incluir(pred.eap?.nota ?? null,alvo,peso,pred.eap?.intervalo90);
      if (pred.eap && pred.curva !== null) {
        comunsCurva.incluir(pred.curva,alvo,peso);
        comunsEap.incluir(pred.eap.nota,alvo,peso,pred.eap.intervalo90);
      }
    },
    resumir() {
      const a = comunsCurva.resumir(n,false), b = comunsEap.resumir(n,true);
      return {n, curva:curva.resumir(n,false), eap:eap.resumir(n,true),
        pareado:{n:a.n, curva:a.medidas, eap:b.medidas,
          deltaMae:b.medidas ? b.medidas.mae-a.medidas.mae : null}};
    }
  };
}

// A versão do avaliador também entra no registro prévio. A ordem dos campos faz
// parte do selo. Anote-o fora da máquina de análise ANTES de abrir os rótulos.
function registroDoModelo(modelo) {
  const selo = createHash('sha256').update(modelo.selo).update(versao).digest('hex');
  return {selo, janela:modelo.janela, cadernos:modelo.cadernos};
}

export function registrar(plano) {
  return registroDoModelo(congelar(plano));
}

export async function avaliar(plano, selo, origem, linhas) {
  const modelo = congelar(plano);
  const registro = registroDoModelo(modelo);
  if (registro.selo !== selo) throw new TypeError('Plano ou código divergente do registro prévio.');
  const {ano,area,corte} = modelo.janela;
  campos(origem,['ano','area','publicadoEm','arquivoSha256','linhasSha256']);
  if (origem.ano !== ano || origem.area !== area || !data(origem.publicadoEm) ||
      origem.publicadoEm <= corte || !hash(origem.arquivoSha256) || !hash(origem.linhasSha256))
    throw new TypeError('Origem dos alvos incompatível.');
  const total = grupo(), porAcertos = new Map(), observados = new Set();
  const digest = createHash('sha256');
  let recebidas=0, semNota=0, semChave=0, incompletas=0;
  for await (const linha of linhas) {
    if (typeof linha !== 'string' || linha.length > 512) throw new TypeError('Linha inválida.');
    digest.update(linha+'\n');
    let r;
    try { r = JSON.parse(linha); } catch { throw new TypeError('JSON inválido.'); }
    campos(r,['ano','area','caderno','idioma','respostas','nota','n']);
    // Sem repasse do objeto original: nem nota nem frequência são características.
    const pred = modelo.prever({ano:r.ano, area:r.area, caderno:r.caderno,
      idioma:r.idioma, respostas:r.respostas});
    const {nota,n} = r;
    if (!Number.isSafeInteger(n) || n<=0 || !Number.isSafeInteger(recebidas+n) ||
        (nota!==null && (!Number.isFinite(nota) || nota<0 || nota>1500)))
      throw new TypeError('Frequência ou nota oficial inválida.');
    recebidas += n;
    if (nota === null) { semNota += n; continue; }
    observados.add(r.caderno+':'+r.idioma);
    if (pred.motivo === 'sem_gabarito') semChave += n;
    if (pred.motivo === 'resposta_desconhecida') incompletas += n;
    total.incluir(pred,nota,n);
    if (pred.acertos !== null) {
      if (!porAcertos.has(pred.acertos)) porAcertos.set(pred.acertos,grupo());
      porAcertos.get(pred.acertos).incluir(pred,nota,n);
    }
  }
  if (!recebidas || digest.digest('hex') !== origem.linhasSha256)
    throw new TypeError('Recorte vazio ou divergente do hash declarado.');
  const grupos = [...porAcertos].sort(([a],[b])=>a-b)
    .map(([acertos,g])=>({acertos,...g.resumir()}));
  // Não soltar uma linha pequena, nem permitir dedução por diferença no detalhamento.
  const liberar = grupos.every(g=>[g.n,g.curva.n,g.eap.n,g.pareado.n].every(x=>!x || x>=MINIMO));
  return {...registro, arquivoSha256:origem.arquivoSha256, publicadoEm:origem.publicadoEm,
    versoesComNota:observados.size, recebidas, semNota, semChave, incompletas, geral:total.resumir(),
    porAcertos:liberar ? grupos : null};
}

// Um único compromisso para os 5 x 4 cortes, antes de qualquer execução oficial.
// O comparador só conclui sobre a curva histórica especificada, nunca sobre mercado.
export function registrarPainel(planos) {
  if (!Array.isArray(planos) || planos.length !== edicoes.length*4)
    throw new TypeError('São necessários vinte planos.');
  const indices = new Set();
  const registros = planos.map(plano=>{
    const r = registrar(plano);
    const id = r.janela.ano+'-'+r.janela.area;
    if (indices.has(id) || r.janela.fase !== 'gabarito')
      throw new TypeError('Área duplicada ou janela incompatível.');
    indices.add(id);
    return {id, ...r};
  }).sort((a,b)=>a.id.localeCompare(b.id,'en'));
  const selo = createHash('sha256').update(JSON.stringify(registros)).digest('hex');
  return {selo,registros};
}

export function compararPainel(planos, selo, relatorios) {
  const painel = registrarPainel(planos);
  if (painel.selo !== selo || !Array.isArray(relatorios) || relatorios.length !== painel.registros.length)
    throw new TypeError('Painel incompleto ou diferente do registro prévio.');
  const cortes = painel.registros.map(p=>{
    const r = relatorios.find(x=>x.selo===p.selo);
    if (!r) throw new TypeError('Relatório divergente do painel.');
    const {n,pareado} = r.geral;
    const todasVersoes = p.cadernos.length===r.versoesComNota && p.cadernos.length===(p.janela.area==='LC' ? 8 : 4);
    const completo = todasVersoes && n >= MINIMO && pareado.n===n &&
      Number.isFinite(pareado.deltaMae);
    return {id:p.id, n, pares:pareado.n, deltaMae:pareado.deltaMae, completo};
  });
  const conclusao = cortes.some(r=>!r.completo) ? 'inconclusivo' :
    cortes.every(r=>r.deltaMae < 0) ? 'menor_mae_que_a_curva_nos_20_cortes' : 'nao_superou_a_curva_em_todos';
  return {selo,conclusao,cortes};
}
