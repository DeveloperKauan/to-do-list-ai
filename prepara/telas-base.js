// Ganchos compartilhados pelas telas. Quem liga a implementação é telas.js.
export const ganchos = { mudou: () => {}, avisar: () => {}, redesenhar: () => {} };
export const mudou = (mensagem) => ganchos.mudou(mensagem);
export const avisar = (mensagem) => ganchos.avisar(mensagem);
export const redesenhar = (rota) => ganchos.redesenhar(rota);
export function aplicarTema() {
  ganchos.tema?.();
}
