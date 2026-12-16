import {carregarD1Azul} from '../d1-azul.mjs';
import manifesto from './manifesto.json' with {type:'json'};
import itens from './itens.json' with {type:'json'};

export function carregarEnem2017D1Azul() {
  return carregarD1Azul(manifesto, itens);
}
