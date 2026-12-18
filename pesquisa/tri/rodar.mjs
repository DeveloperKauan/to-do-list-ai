// Node 24. Apenas arquivos locais, fora do checkout. Nunca passar respostas em argv.
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {edicoes, janela} from './estimador.mjs';
import {prepararCurva} from './curva.mjs';
import {avaliar, compararPainel, registrar, registrarPainel} from './backtest.mjs';

const [comando, arquivo, selo, fonte] = process.argv.slice(2);
const ler = path => JSON.parse(readFileSync(path,'utf8'));
try {
  let saida;
  if (comando === 'janelas') {
    saida = edicoes.flatMap(ano=>['LC','CH','CN','MT'].map(area=>janela(ano,area,'gabarito')));
  } else if (comando === 'curva') {
    saida = prepararCurva({ano:Number(selo),area:fonte},ler(arquivo));
  } else if (comando === 'congelar') {
    saida = registrar(ler(arquivo));
  } else if (comando === 'painel') {
    saida = registrarPainel(ler(arquivo));
  } else if (comando === 'comparar') {
    saida = compararPainel(ler(arquivo),selo,ler(fonte));
  } else if (comando === 'avaliar') {
    saida = await avaliar(ler(arquivo), selo, ler(fonte), createInterface({input:process.stdin,crlfDelay:Infinity}));
  } else {
    throw new TypeError('Use janelas, curva, congelar, avaliar, painel ou comparar. Consulte pesquisa/tri/README.md.');
  }
  console.log(JSON.stringify(saida,null,2));
} catch (erro) {
  // Erros nativos de JSON ou I/O podem incluir o conteúdo ou caminho privado.
  console.error(erro instanceof TypeError && erro.code === undefined ? erro.message :
    'Falha local: verifique formato, caminhos e dados. Nenhuma linha será exibida.');
  process.exitCode=1;
}
