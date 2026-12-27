// Uso offline. Nunca servir esta pasta de fontes.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {consultaDocumentalComposta} from '../../servidor/consulta-documental-composta.mjs';
import {abrirConsulta} from './consulta.mjs';

if(process.argv.length!==3) throw new Error('Informe uma pasta de saída nova');
const {fonte,registros,versaoLote:lote}=consultaDocumentalComposta();
const {itens,proximo}=fonte.criarCatalogo(registros).buscar({limite:100});
const refs=itens.flatMap(g=>g.ocorrencias);
if(proximo!==null || itens.length!==72 || refs.length!==4146 ||
   refs.some(r=>r.tipo!=='documental' || r.correcao!=='indisponivel' || r.resolucao!=='indisponivel'))
  throw new Error('Lote inesperado');
const json=Buffer.from(JSON.stringify({lote,itens}));
await abrirConsulta(json); // O pino de toda a projeção também protege contra campos extras.
const modulo=readFileSync(new URL('./consulta.mjs',import.meta.url));
const pasta=process.argv[2];
mkdirSync(pasta);
for(const [nome,bytes] of [['catalogo.json',json],['consulta.mjs',modulo]]) {
  writeFileSync(join(pasta,nome),bytes,{flag:'wx'});
  console.log(JSON.stringify({nome,bytes:bytes.length,gzip:gzipSync(bytes).length,
    sha256:createHash('sha256').update(bytes).digest('hex')}));
}
