// Somente build/revisão. O deploy estático não executa carregadores nem abre chaves.
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {carregarEnem2023D2Azul} from '../bases/enem/2023-regular-d2-c7/index.mjs';
import {carregarEnem2024D2Azul} from '../bases/enem/2024-regular-d2-c7/index.mjs';
import {carregarEnem2025D2Azul} from '../bases/enem/2025-regular-d2-c7/index.mjs';
import {carregarEnem2026D2Azul} from '../bases/enem/2026-regular-d2-c7/index.mjs';
import {carregarEnem2026D1Azul} from '../bases/enem/2026-regular-d1-c1/index.mjs';
import {carregarEnem2025D1Azul} from '../bases/enem/2025-regular-d1-c1/index.mjs';
import {carregarEnem2024D1Azul} from '../bases/enem/2024-regular-d1-c1/index.mjs';
import {carregarEnem2023D1Azul} from '../bases/enem/2023-regular-d1-c1/index.mjs';
import {carregarEnem2022D2Azul} from '../bases/enem/2022-regular-d2-c7/index.mjs';
import {carregarEnem2022D1Azul} from '../bases/enem/2022-regular-d1-c1/index.mjs';
import {carregarEnem2021D2Azul} from '../bases/enem/2021-regular-d2-c7/index.mjs';
import {carregarEnem2021D1Azul} from '../bases/enem/2021-regular-d1-c1/index.mjs';
import {carregarEnem2020D2Azul} from '../bases/enem/2020-regular-d2-c7/index.mjs';
import {carregarEnem2020D1Azul} from '../bases/enem/2020-regular-d1-c1/index.mjs';
import {carregarEnem2019D2Azul} from '../bases/enem/2019-regular-d2-c7/index.mjs';
import {carregarEnem2019D1Azul} from '../bases/enem/2019-regular-d1-c1/index.mjs';
import {carregarEnem2018D2Azul} from '../bases/enem/2018-regular-d2-c7/index.mjs';
import {carregarEnem2018D1Azul} from '../bases/enem/2018-regular-d1-c1/index.mjs';
import {carregarEnem2017D2Azul} from '../bases/enem/2017-regular-d2-c7/index.mjs';
import {carregarEnem2017D1Azul} from '../bases/enem/2017-regular-d1-c1/index.mjs';
import {abrirIndice} from '../prepara/acervo-indice.js';

const cadernos = [carregarEnem2023D2Azul(), carregarEnem2024D2Azul(), carregarEnem2025D2Azul(), carregarEnem2026D2Azul(), carregarEnem2026D1Azul(), carregarEnem2025D1Azul(), carregarEnem2024D1Azul(), carregarEnem2023D1Azul(), carregarEnem2022D2Azul(), carregarEnem2022D1Azul(), carregarEnem2021D2Azul(), carregarEnem2021D1Azul(), carregarEnem2020D2Azul(), carregarEnem2020D1Azul(), carregarEnem2019D2Azul(), carregarEnem2019D1Azul(), carregarEnem2018D2Azul(), carregarEnem2018D1Azul(), carregarEnem2017D2Azul(), carregarEnem2017D1Azul()].map(registros => {
  const { edicao, dia, anoAplicacao } = registros[0];
  const prova = registros[0].url.split('#')[0];
  const itens = registros.map(r => {
    if (r.edicao !== edicao || r.dia !== dia || r.anoAplicacao !== anoAplicacao || r.prova !== 'ENEM' || r.tipo !== 'objetiva' ||
        r.correcao !== 'pendente' || r.resolucao !== 'pendente' ||
        r.classificacao !== 'sugerida' || r.permissao !== 'metadados' || !r.publicado ||
        r.trilhas.length !== 1 || r.url.split('#')[0] !== prova || !/#page=\d+$/.test(r.url)) {
      throw new Error('Inclua apenas ocorrências públicas sem chave, solução ou anulação');
    }
    const { disciplina, assunto, habilidade } = r.trilhas[0];
    const linha = [Number(r.numero), Number(new URL(r.url).hash.slice(6)), disciplina, assunto, habilidade];
    if (dia === 1) linha.push(({ 'Inglês':'en', 'Espanhol':'es' })[r.idioma] ?? null, r.textoBasePagina ?? null);
    return linha;
  });
  return { edicao, prova, itens, ...(anoAplicacao === edicao ? {} : { anoAplicacao }) };
});
abrirIndice(cadernos);
const bytes = JSON.stringify(cadernos) + '\n';
const sha = createHash('sha256').update(bytes).digest('hex');
const json = new URL('../prepara/acervo-enem.json', import.meta.url);
const manifesto = new URL('./acervo-enem.sha256', import.meta.url);
const linha = sha + '  prepara/acervo-enem.json\n';

if (process.argv[2] === '--check') {
  if (readFileSync(json, 'utf8') !== bytes || readFileSync(manifesto, 'utf8') !== linha) {
    throw new Error('Acervo público desatualizado: rode node pesquisa/gerar-acervo.mjs');
  }
} else {
  writeFileSync(json, bytes);
  writeFileSync(manifesto, linha);
}
console.log(cadernos.map(c => c.edicao + (c.prova.includes('_D1_') ? ' dia 1: ' : ' dia 2: ') + c.itens.length).join(', ') + ' · ' + sha);
