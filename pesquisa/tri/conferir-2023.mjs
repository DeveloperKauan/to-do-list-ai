// Audita o caminho PDF → caderno → máscara de anulação. Sem respostas de alunos.
import {readFileSync} from 'node:fs';
import {carregarEnem2023D2Azul} from '../../bases/enem/2023-regular-d2-c7/index.mjs';
import lote from '../../bases/enem/2023-regular-d2-c7/manifesto.json' with {type:'json'};
import {registrar} from './backtest.mjs';

try {
  const letras = JSON.parse(readFileSync(0,'utf8'));
  carregarEnem2023D2Azul(letras); // Confere SHA-256 e posição 164 antes de fatiar.
  const resumo = ['CN','MT'].map((area,i)=>{
    const chave = letras.slice(i*45,(i+1)*45).map(x=>x==='Anulado' ? '-' : x).join('');
    return registrar({ano:2023, area, fase:'gabarito', historico:null, cadernos:[{
      caderno:7, idioma:null, provaSha256:lote.prova.sha256, perfis:null,
      gabarito:{publicadoEm:'2023-11-14', sha256:lote.gabarito.sha256, chave}
    }]});
  });
  console.log(JSON.stringify({tipo:'conferencia_estrutural_sem_notas',resumo},null,2));
} catch {
  console.error('A chave não confere. Verifique os dois PDFs oficiais com verificar.py.');
  process.exitCode=1;
}
