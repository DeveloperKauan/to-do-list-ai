// Inventário de evidência, não certificação retrospectiva. Nenhum dado de aluno.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {data, edicoes, janela} from './estimador.mjs';

const chamadas = {
  2021: 'https://download.inep.gov.br/assuntos/noticias/institucional/fortalecimento_institucional_inep_atividades_realizadas_dezembro_2021.pdf#page=14',
  2022: 'https://www.gov.br/pt-br/noticias/educacao-e-pesquisa/2022/11/gabarito-oficial-do-exame-foi-divulgado-pelo-inep-nesta-quarta-feira',
  2023: 'https://www.gov.br/secom/pt-br/acompanhe-a-secom/noticias/2023/11/divulgados-os-gabaritos-e-cadernos-de-questoes-do-enem/',
  2024: 'https://www.gov.br/secom/pt-br/acompanhe-a-secom/noticias/2024/11/enem-2024-gabaritos-e-cadernos-de-questoes-estao-disponiveis-no-portal-do-inep',
  2025: 'https://www.gov.br/secom/pt-br/acompanhe-a-secom/noticias/2025/11/enem-2025-divulgados-gabaritos-e-cadernos-de-questoes-do-2o-dia/'
};

function diaBrasilia(iso) {
  if (!iso) return null;
  const normalizado = iso.replace(/([+-]\d{2})$/, '$1:00');
  const ms = Date.parse(normalizado);
  if (!Number.isFinite(ms) || !/(Z|[+-]\d{2}:\d{2})$/.test(normalizado))
    throw new TypeError('Data de metadado sem fuso ou inválida.');
  return new Date(ms-3*3_600_000).toISOString().slice(0,10);
}

function lerPDF(p) {
  const sha256 = createHash('sha256').update(readFileSync(p)).digest('hex');
  const info = execFileSync('pdfinfo',['-isodates',p],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const modificadoEm = diaBrasilia(info.match(/^ModDate:\s+(.+)$/m)?.[1]);
  const criadoEm = diaBrasilia(info.match(/^CreationDate:\s+(.+)$/m)?.[1]);
  const conteudo = execFileSync('pdftotext',['-layout',p,'-'],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  return {sha256, criadoEm, modificadoEm, conteudo};
}

export function posicoesC7(provaTexto, gabaritoTexto) {
  const prova = Array.from(provaTexto.matchAll(/QUESTÃO\s*(\d{2,3})\b/giu), x=>Number(x[1]));
  const gabarito = Array.from(gabaritoTexto.matchAll(/\b(\d{2,3})\s+([A-E]\b|anulad[oa]\b)/gi),
    x=>[Number(x[1]),x[2].length!==1]);
  function exigirPosicoes(numeros) {
    const distintas = new Set(numeros);
    if (numeros.length!==90 || distintas.size!==90 || numeros.some(n=>n<91 || n>180))
      throw new TypeError('Não foi possível reconciliar 90 posições do caderno 7.');
  }
  exigirPosicoes(prova);
  exigirPosicoes(gabarito.map(([n])=>n));
  const anuladas=gabarito.filter(([,anulada])=>anulada).map(([n])=>n).sort((a,b)=>a-b);
  return {posicoes:90, anuladas, validasCN:45-anuladas.filter(n=>n<=135).length,
    validasMT:45-anuladas.filter(n=>n>=136).length};
}

// Metadado não atesta data de publicação nem que o conteúdo foi modificado.
export function avisoTemporal(criadoEm, modificadoEm, corte) {
  if (![criadoEm,modificadoEm].every(d=>d===null || data(d)) || !data(corte))
    throw new TypeError('Data inválida no inventário.');
  if (criadoEm>corte || modificadoEm>corte) return 'metadado_posterior_ao_corte';
  if (!criadoEm || !modificadoEm) return 'metadado_incompleto';
  return 'sem_indicio_de_modificacao_posterior';
}

export function auditarC7(ano, provaPath, gabaritoPath) {
  const {prova:diaProva, corte} = janela(ano,'MT','gabarito');
  const prov = lerPDF(provaPath), gab = lerPDF(gabaritoPath);
  const cabecalhoC7 = /\bCADERNO[ \t]+7\b/iu;
  if (![prov,gab].every(a=>cabecalhoC7.test(a.conteudo) && /\bAzul\b/iu.test(a.conteudo)))
    throw new TypeError('O rótulo 7 azul não consta nos dois documentos.');
  const posicoes = posicoesC7(prov.conteudo,gab.conteudo);
  const versao = ({sha256,criadoEm,modificadoEm}, tipo, diaLimite)=>({
    url:'https://download.inep.gov.br/enem/provas_e_gabaritos/'+ano+'_'+tipo+'_impresso_D2_CD7.pdf',
    sha256, criadoEm, modificadoEm, metadado:avisoTemporal(criadoEm,modificadoEm,diaLimite),
    equivalenciaContemporaneaComprovada:false
  });
  return {
    ano, caderno:7, dia:2, anuncioOficial:chamadas[ano],
    noiteDaProva:{corte:diaProva, gabaritoAindaNaoPublicado:true},
    fimDoDiaDoGabarito:{corte},
    prova:versao(prov,'PV',diaProva), gabarito:versao(gab,'GB',corte), ...posicoes
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try {
    const [ano,prova,gabarito,...resto] = process.argv.slice(2);
    if (!edicoes.includes(Number(ano)) || !prova || !gabarito || resto.length)
      throw new TypeError('Use: proveniencia.mjs <ano 2021–2025> <prova PDF C7> <gabarito PDF C7>');
    console.log(JSON.stringify(auditarC7(Number(ano),resolve(prova),resolve(gabarito)),null,2));
  } catch {
    console.error('Conferência não concluída: verifique ano e os dois PDFs do caderno 7. Nenhum conteúdo privado exibido.');
    process.exitCode=1;
  }
}
