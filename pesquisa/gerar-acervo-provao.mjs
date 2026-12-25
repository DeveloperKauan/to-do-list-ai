// Projeção pública somente de metadados, derivada dos quatro registros documentais.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { abrirIndiceProvao } from '../prepara/acervo-provao-indice.js';

const anos = [2023,2024,2025,2026];
const exigir = b => { if (!b) throw new Error('Fonte documental Provão incompatível'); };
const campos = (o, ks) => !!o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === ks.length && ks.every(k => Object.hasOwn(o,k));
const idPosicao = (c, n) => c + '-q' + String(n).padStart(2,'0');

export function projetarAcervoProvao(fontes) {
  exigir(Array.isArray(fontes) && fontes.length === 4);
  const origem = new Map();
  const out = {
    schema: 'prepara.provao.referencias.v1',
    edicoes: anos.map(ano => {
      const f = fontes.find(x => x?.edicao === ano);
      exigir(f && f.schema === 'prepara.provao.consulta.v1' && f.prova === 'Provão Paulista Seriado' &&
        f.estado === 'consulta_documental' && f.cadernos && !Array.isArray(f.cadernos) &&
        Array.isArray(f.referencias));
      const cadernos = Object.entries(f.cadernos).sort((a,b) =>
        a[1].serie-b[1].serie ||
        Number(a[1].aplicacao !== 'principal')-Number(b[1].aplicacao !== 'principal') ||
        a[1].dia-b[1].dia);
      const porCaderno = new Map(cadernos.map(([id]) => [id,[]]));
      // As exclusões documentais são confirmadas por ocorrência, não pela letra
      // ou pelo código isolado. C201/000 de 2026 não pertence a este índice.
      const excluidas = new Set();
      if (ano !== 2026) {
        exigir(Array.isArray(f.posicoes_excluidas));
        for (const x of f.posicoes_excluidas) {
          exigir(porCaderno.has(x?.caderno_id) && Number.isSafeInteger(x.posicao_publica));
          const id = idPosicao(x.caderno_id,x.posicao_publica);
          exigir(!excluidas.has(id));
          excluidas.add(id);
        }
      }
      for (const r of f.referencias) {
        const chaves = ['id','caderno_id','posicao_publica','pagina_fisica','idioma_documentado','rotulos_sugeridos'];
        if (ano !== 2026) chaves.push('grupos_contexto_ids');
        exigir(campos(r, chaves) && porCaderno.has(r.caderno_id) &&
          Number.isSafeInteger(r.posicao_publica) && r.id === idPosicao(r.caderno_id,r.posicao_publica) &&
          !origem.has(r.id) && !excluidas.has(r.id));
        const rotulos = r.rotulos_sugeridos;
        exigir(campos(rotulos, ano === 2026 ? ['disciplina','assunto','habilidade'] : ['disciplina']));
        const tupla = [r.posicao_publica, r.pagina_fisica, rotulos.disciplina, r.idioma_documentado];
        if (ano === 2026) tupla.push(rotulos.assunto,rotulos.habilidade);
        porCaderno.get(r.caderno_id).push(tupla);
        origem.set(r.id, {ano, r, c:f.cadernos[r.caderno_id], fonte:f.fonte_indice});
      }
      return {
        edicao: ano,
        fonte: f.fonte_indice,
        cadernos: cadernos.map(([id,c]) => {
          exigir(c.correcao_habilitada === false);
          const itens = porCaderno.get(id).sort((a,b) => a[0]-b[0]);
          if (ano !== 2026) {
            exigir(c.posicoes_fisicas === (c.dia === 1 ? 48 : 42) &&
              c.referencias_documentais === itens.length);
            const reais = new Set(itens.map(t => t[0]));
            const omitidas = Array.from({length:c.posicoes_fisicas},(_,i)=>i+1).filter(n=>!reais.has(n));
            exigir(omitidas.every(n=>excluidas.has(idPosicao(id,n))) &&
              omitidas.length === [...excluidas].filter(x=>x.startsWith(id+'-q')).length);
          }
          // Allowlist: não copiar a folha, textos, grupos de contexto, metadados
          // de publicação de resposta ou qualquer campo editorial privado.
          return {
            id, serie:c.serie, dia:c.dia, aplicacao:c.aplicacao, versao:c.versao,
            codigo:c.codigo, prova:c.prova,
            ...(ano !== 2026 ? {paginas_pdf:c.paginas_pdf} : {}), itens,
          };
        }),
      };
    }),
  };
  const decodificado = abrirIndiceProvao(out);
  exigir(decodificado.itens.length === origem.size);
  // Prova de join 1:1 com a referência e o caderno de origem, inclusive a URL
  // própria e o idioma documentado. Nunca usar semelhança de numeração/tema.
  for (const i of decodificado.itens) {
    const o = origem.get(i.id);
    exigir(o && i.edicao === o.ano && i.cadernoId === o.r.caderno_id &&
      i.numero === o.r.posicao_publica && i.pagina === o.r.pagina_fisica &&
      i.serie === o.c.serie && i.dia === o.c.dia && i.aplicacao === o.c.aplicacao &&
      i.versao === o.c.versao && i.codigo === o.c.codigo &&
      i.url === o.c.prova + '#page=' + o.r.pagina_fisica && i.fonte === o.fonte &&
      i.idiomaDocumentado === o.r.idioma_documentado && i.disciplina === o.r.rotulos_sugeridos.disciplina &&
      (i.edicao === 2026
        ? (i.assunto === o.r.rotulos_sugeridos.assunto && i.habilidade === o.r.rotulos_sugeridos.habilidade)
        : (!Object.hasOwn(i,'assunto') && !Object.hasOwn(i,'habilidade'))));
  }
  return out;
}

export function gerar() {
  const fontes = anos.map(ano =>
    JSON.parse(readFileSync(new URL('../bases/provao-paulista/' + ano + '-v1-consulta.json', import.meta.url), 'utf8')));
  const bytes = JSON.stringify(projetarAcervoProvao(fontes)) + '\n';
  const sha = createHash('sha256').update(bytes).digest('hex');
  const json = new URL('../prepara/acervo-provao.json', import.meta.url);
  const manifesto = new URL('./acervo-provao.sha256', import.meta.url);
  const linha = sha + '  prepara/acervo-provao.json\n';
  if (process.argv[2] === '--check') {
    if (readFileSync(json,'utf8') !== bytes || readFileSync(manifesto,'utf8') !== linha) {
      throw new Error('Acervo público Provão desatualizado: rode node pesquisa/gerar-acervo-provao.mjs');
    }
  } else {
    writeFileSync(json, bytes);
    writeFileSync(manifesto, linha);
  }
  console.log('Provão V1: 47 cadernos / 2.107 referências documentais · ' + sha);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) gerar();
