import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {deflateSync} from "node:zlib";
import {createHash} from "node:crypto";
import {strict as assert} from "node:assert";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
const here=dirname(fileURLToPath(import.meta.url));
const canonical=process.argv[2];
const runtime=process.argv[3];
const require=createRequire(join(runtime,"package.json"));
const {Miniflare,convertV4MiniflareOptions}=require("miniflare");
const {build}=require("esbuild");
const hash=b=>createHash("sha256").update(b).digest("hex");
function crc32(bytes){let c=0xffffffff;for(const v of bytes){c^=v;for(let bit=0;bit<8;bit++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([len,t,data,crc]);}
function pngFixture(){
  const width=400,height=400;const raw=Buffer.alloc((width*3+1)*height);
  let state=0x12345678;
  for(let y=0;y<height;y++)for(let x=1;x<=width*3;x++){state=(Math.imul(state,1664525)+1013904223)>>>0;raw[y*(width*3+1)+x]=state>>>24;}
  const ih=Buffer.alloc(13);ih.writeUInt32BE(width);ih.writeUInt32BE(height,4);ih[8]=8;ih[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ih),chunk("IDAT",deflateSync(raw,{level:0})),chunk("IEND",Buffer.alloc(0))]);
}
const png=pngFixture();
const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><title>Fixture original</title>'+Array.from({length:3000},(_,i)=>'<rect x="'+(i%500)+'" y="'+Math.floor(i/500)+'" width="1" height="1" fill="#112233"/>').join("")+'</svg>');
assert(png.length>100000&&svg.length>100000&&png.length<2000000&&svg.length<2000000);
function statements(text){
  let p="",out=[];
  for(const line of text.split("\n")){
    if(!p&&(/^\s*--/.test(line)||!line.trim()))continue;
    p+=line+"\n";
    if(line.trimEnd().endsWith(";")){out.push(p.trim());p="";}
  }
  assert.equal(p.trim(),"");return out;
}
const built=await build({entryPoints:[join(here,"fixture-worker.mjs")],bundle:true,format:"esm",platform:"browser",write:false});
const mf=new Miniflare({...convertV4MiniflareOptions({name:"prepara-media-bind-synthetic",modules:true,script:built.outputFiles[0].text,compatibilityDate:"2026-12-17",host:"127.0.0.1",port:0,cf:false,d1Databases:{DB:"00000000-0000-4000-8000-000000000001"},d1Persist:false,outboundService:()=>new Response(null,{status:503})}),telemetry:{enabled:false}});
try {
  const db=await mf.getD1Database("DB");
  for(const n of ["schema.sql","schema_imagens.sql"])for(const sql of statements(readFileSync(join(canonical,n),"utf8")))await db.prepare(sql).run();
  await db.prepare("INSERT INTO provas(id,exame,edicao,nominal_caderno) VALUES('fixture-p','FICTICIO',0,2)").run();
  for(const [id,pos] of [["fixture-q1",1],["fixture-q2",2]])await db.prepare("INSERT INTO questoes(id,prova_id,posicao,estado_origem,tipo_representacao,autoridade_json,solucao) VALUES(?, 'fixture-p',?,'HOLD','PEDAGOGIA_HOLD_SEM_ENUNCIADO','{}','Solução sintética')").bind(id,pos).run();
  await db.prepare("INSERT INTO alineas(id,questao_id,rotulo,solucao,autoridade_json) VALUES('fixture-a','fixture-q1','a','Solução sintética','{}')").run();
  const row=(id,q,a,t,m,b)=>({id,questao_id:q,alinea_id:a,tipo:t,mime:m,sha256:hash(b),tamanho_bytes:b.length,alt:"Fixture sintética",origem_json:'{"synthetic":true}',publicado:0,treino:0,pontuavel:0});
  const image=row("fixture-img","fixture-q2",null,"ENUNCIADO_RASTER_PRIVADO","image/png",png);
  const diagram=row("fixture-svg","fixture-q1","fixture-a","SVG_AUTORAL_RESOLUCAO","image/svg+xml",svg);
  async function invoke(r,b,expected){
    const ans=await mf.dispatchFetch("http://fixture.invalid/insert",{method:"POST",headers:{"x-fixture-row":JSON.stringify(r)},body:b});
    assert.equal(ans.status,expected);
    return await ans.json();
  }
  const p=await invoke(image,png,200);assert.equal(p.status,"inserted");
  const g=await invoke(diagram,svg,200);assert.equal(g.status,"inserted");
  const d=await invoke(image,png,200);assert.equal(d.status,"already_exact");
  await invoke({...image,id:"bad-hash",sha256:"a".repeat(64)},png,422);
  await invoke({...image,id:"bad-gate",pontuavel:1},png,422);
  await invoke({...image,id:"bad-size",tamanho_bytes:png.length+1},png,422);
  await invoke({...diagram,id:"bad-owner",questao_id:"fixture-q2"},svg,422);
  await invoke({...image,id:"bad-fk",questao_id:"missing"},png,422);
  const oversize=Buffer.alloc(1950200);await invoke(row("bad-row","fixture-q2",null,"ENUNCIADO_RASTER_PRIVADO","image/png",oversize),oversize,422);
  const results=(await db.prepare("SELECT id,typeof(dados) AS storage_type,length(dados) AS bytes,publicado,treino,pontuavel FROM imagens ORDER BY id").all()).results;
  assert.equal(results.length,2);
  assert(results.every(r=>r.storage_type==="blob" && r.publicado===0 && r.treino===0 && r.pontuavel===0));
  assert.equal((await db.prepare("PRAGMA foreign_key_check").all()).results.length,0);
  console.log(JSON.stringify({runtime:require("miniflare/package.json").version,fixtureBytes:{png:png.length,svg:svg.length},success:[p.status,g.status,d.status],rejected:6,stored:results,integrity:"FK clean; exact SHA verified on Worker binding readback",remote:false,corpus:false}));
} finally {await mf.dispose();}
