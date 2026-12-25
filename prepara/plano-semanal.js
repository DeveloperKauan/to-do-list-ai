// Preferência de estudo exclusivamente local, não um ledger de treino.
// Enum igual ao select Objetivo em workspace.js; nem prova/edição nem goal legado
// são inferidos ou migrados. O chamador fornece um único Storage autorizado.
export const CHAVE_PLANO_SEMANAL = 'prepara:preferencia:plano-semanal:1';
export const OBJETIVOS_PLANO = Object.freeze(['Vestibulares','ENEM','Provão Paulista','Fuvest','Unicamp','Unesp']);
export const DIAS_PLANO = Object.freeze(['seg','ter','qua','qui','sex','sab','dom']);

const exigir = ok => { if (!ok) throw new TypeError('Plano semanal inválido'); };
const campoDados = (v,k) => {
  const d = Object.getOwnPropertyDescriptor(v,k);
  return !!d && d.enumerable && Object.hasOwn(d,'value');
};
const campos = (o,ks) => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
  const proto = Object.getPrototypeOf(o);
  return (proto === Object.prototype || proto === null) &&
    Reflect.ownKeys(o).length === ks.length && ks.every(k=>campoDados(o,k));
};
const registro = dados => Object.freeze(dados);
const temMetodo = (storage,k) => {
  try { return !!storage && typeof storage[k] === 'function'; } catch { return false; }
};

// Snapshot canônico novo; sete dias distintos ordenados, inclusive zeros.
// O total semanal é derivável de semana, não um campo gravado. Nenhum Date,
// identificador de usuário, configuração de sessão ou resultado de estudo.
export function validarPlanoSemanal(candidato) {
  try {
    exigir(campos(candidato,['versao','objetivo','semana']) && candidato.versao === 1 &&
      OBJETIVOS_PLANO.includes(candidato.objetivo));
    const semana = candidato.semana;
    exigir(Array.isArray(semana) && Object.getPrototypeOf(semana) === Array.prototype &&
      semana.length === DIAS_PLANO.length && Reflect.ownKeys(semana).length === DIAS_PLANO.length + 1);
    const minutosPorDia = new Map();
    for (let i=0; i<DIAS_PLANO.length; i++) {
      exigir(campoDados(semana,String(i)));
      const d = semana[i];
      exigir(campos(d,['dia','minutos']) && DIAS_PLANO.includes(d.dia) && !minutosPorDia.has(d.dia) &&
        Number.isSafeInteger(d.minutos) && d.minutos >= 0 && d.minutos <= 1440);
      minutosPorDia.set(d.dia,d.minutos === 0 ? 0 : d.minutos);
    }
    exigir(minutosPorDia.size === DIAS_PLANO.length);
    return registro({versao:1,objetivo:candidato.objetivo,
      semana:Object.freeze(DIAS_PLANO.map(dia=>registro({dia,minutos:minutosPorDia.get(dia)})))});
  } catch {
    throw new TypeError('Plano semanal inválido');
  }
}

// Ausência é exclusivamente getItem === null. Dado ilegível ou fora do schema
// não vira plano vazio, não é migrado e não é eliminado.
export function lerPlano(storage) {
  let bruto;
  if (!temMetodo(storage,'getItem')) return registro({estado:'inconclusivo',plano:null,erro:'leitura'});
  try {
    bruto = storage.getItem(CHAVE_PLANO_SEMANAL);
  } catch {
    return registro({estado:'inconclusivo',plano:null,erro:'leitura'});
  }
  if (bruto === null) return registro({estado:'ausente',plano:null,erro:null});
  try {
    exigir(typeof bruto === 'string');
    return registro({estado:'valido',plano:validarPlanoSemanal(JSON.parse(bruto)),erro:null});
  } catch {
    return registro({estado:'inconclusivo',plano:null,erro:'formato'});
  }
}

// Confirmação pontual por leitura literal no MESMO storage. Não há promessa de
// atomicidade entre abas/storages; falha depois de setItem pode deixar outro
// valor. ultimoConfirmado significa última fotografia válida lida, não rollback.
// Não apagar, restaurar, migrar, repetir gravação ou tocar progresso/treino.
export function salvarPlano(storage,candidato) {
  let normalizado;
  try { normalizado = validarPlanoSemanal(candidato); } catch {}
  const anterior = lerPlano(storage);
  const resultado = (estado,confirmacao,erro,ultimoConfirmado=anterior.plano) =>
    registro({estado,ultimoConfirmado,leituraAnterior:anterior.estado,confirmacao,erro});
  if (!normalizado) return resultado('nao_salvo','sem_escrita','plano_invalido');
  if (anterior.estado === 'inconclusivo')
    return resultado('nao_salvo','sem_escrita',anterior.erro === 'leitura' ? 'leitura_anterior' : 'formato_anterior');
  if (!temMetodo(storage,'setItem')) return resultado('nao_salvo','sem_escrita','escrita_indisponivel');
  const bytes = JSON.stringify(normalizado);
  try {
    storage.setItem(CHAVE_PLANO_SEMANAL,bytes);
  } catch {
    return resultado('nao_salvo','inconclusiva','escrita');
  }
  let releitura;
  try {
    releitura = storage.getItem(CHAVE_PLANO_SEMANAL);
  } catch {
    return resultado('nao_salvo','inconclusiva','releitura');
  }
  if (releitura !== bytes) return resultado('nao_salvo','inconclusiva','releitura_divergente');
  return resultado('salvo','confirmada',null,normalizado);
}
