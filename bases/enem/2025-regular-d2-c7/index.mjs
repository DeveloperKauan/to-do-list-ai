import {carregarD2Azul} from '../d2-azul.mjs';
import lote from './manifesto.json' with {type:'json'};
import itens from './itens.json' with {type:'json'};

export function carregarEnem2025D2Azul(chave) {
  return carregarD2Azul(lote, itens, [123, 132, 174], chave);
}
