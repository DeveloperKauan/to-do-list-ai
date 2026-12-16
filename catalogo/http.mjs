import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {criarCatalogo} from './index.mjs';

export function servidor(registros) {
  const {buscar} = criarCatalogo(registros);
  return createServer((req,res)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8');
    const {pathname,searchParams:p} = new URL('http://localhost'+req.url);
    if (pathname !== '/v1/catalog' || req.method !== 'GET') {
      res.writeHead(404).end('{}');
      return;
    }
    try {
      const opts = {termo:p.get('q') ?? ''};
      for (const k of ['limite','cursor','q']) {
        if (!p.has(k)) continue;
        if (p.getAll(k).length !== 1) throw new TypeError();
        if (k !== 'q') {
          if (!/^\d+$/.test(p.get(k))) throw new TypeError();
          opts[k] = Number(p.get(k));
        }
        p.delete(k);
      }
      opts.filtros = Object.fromEntries([...new Set(p.keys())].map(k=>[k,p.getAll(k)]));
      res.end(JSON.stringify(buscar(opts)));
    } catch (err) {
      res.writeHead(err instanceof TypeError ? 400 : 500).end('{"erro":"Não foi possível consultar o catálogo."}');
    }
  });
}
if (import.meta.main) servidor(JSON.parse(readFileSync(process.argv[2],'utf8'))).listen(8787,'127.0.0.1');
