import {carregarD2Azul} from '../d2-azul.mjs';
import lote from './manifesto.json' with {type:'json'};
import itens from './itens.json' with {type:'json'};

export function carregarEnem2020D2Azul() {
  return carregarD2Azul(lote, itens, [135, 157]);
}
