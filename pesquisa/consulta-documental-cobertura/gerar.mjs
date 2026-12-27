// Uso offline, pasta nova separada do catalogo.json/consulta.mjs documental.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {projetarCoberturaV3} from './projetar.mjs';
import {abrirCobertura} from './consulta.mjs';

if(process.argv.length!==3)throw new Error('Informe uma pasta de saída nova e separada');
const dados=Buffer.from(JSON.stringify(await projetarCoberturaV3()));
await abrirCobertura(dados); // Fail closed on mixing data and reader generations.
const modulo=readFileSync(new URL('./consulta.mjs',import.meta.url));
const destino=process.argv[2];
mkdirSync(destino,{mode:0o700});
for(const [nome,bytes] of [['cobertura.json',dados],['consulta.mjs',modulo]]){
  writeFileSync(join(destino,nome),bytes,{flag:'wx',mode:0o600});
  console.log(JSON.stringify({nome,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}));
}
