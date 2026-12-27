// Local authorised migration into already-imported D1 emulator.
// No source corpus output, no remote binding, no hex SQL and no new database.
import {createRequire} from "node:module";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {createReadStream,existsSync,statSync,readFileSync,readdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {strict as assert} from "node:assert";
import {insertExactImage} from "./insert-exact-image.mjs";
const [confirm,snapshotArg,SHA,configArg,persistArg,toolchainArg]=process.argv.slice(2);
assert.equal(confirm,"--local-only","Explicitly opt in to existing local D1 migration");
assert(snapshotArg&&configArg&&persistArg&&toolchainArg&&/^[0-9a-f]{64}$/.test(SHA||""),"Usage: --local-only <sealed-snapshot.sqlite3> <sha256> <local-config.json> <existing-state/v3> <toolchain-package.json>");
const snapshot=resolve(snapshotArg),configPath=resolve(configArg),persistPath=resolve(persistArg),toolchain=resolve(toolchainArg);
const config=JSON.parse(readFileSync(configPath,"utf8")); // require JSON-compatible config, not a remote project
const keysAllowed=new Set(["name","compatibility_date","compatibility_flags","d1_databases","$schema"]);
assert(Object.keys(config).every(k=>keysAllowed.has(k)),"Use a dedicated existing D1-only local config");
assert.equal(config.d1_databases?.length,1);
const binding=config.d1_databases[0];
assert(binding.binding==="DB"&&typeof binding.database_id==="string"&&binding.database_id.length>0&&binding.remote!==true);
assert(existsSync(join(persistPath,"d1"))&&readdirSync(join(persistPath,"d1")).length>0,"No existing local D1 state; do not initialize a database");
assert(statSync(snapshot).isFile()&&statSync(snapshot).size>0);
async function hashFile(p){const h=createHash("sha256");for await(const chunk of createReadStream(p))h.update(chunk);return h.digest("hex");}
assert.equal(await hashFile(snapshot),SHA,"wrong sealed source");
const source=new DatabaseSync(snapshot,{readOnly:true});
const metaCols=["id","questao_id","alinea_id","tipo","mime","sha256","tamanho_bytes","alt","origem_json","publicado","treino","pontuavel"];
const countSrc=name=>source.prepare("SELECT count(*) AS n FROM "+name).get().n;
const expected=Object.fromEntries(["provas","questoes","alternativas","alineas"].map(name=>[name,countSrc(name)]));
expected.respostas=source.prepare("SELECT count(*) AS n FROM respostas r JOIN questoes q ON r.questao_id=q.id WHERE r.representacao=q.tipo_representacao").get().n;
expected.imagens=0; // The existing textual projection must not already contain images.
assert(expected.questoes>0&&expected.provas>0,"Empty source");
const meta=source.prepare("SELECT "+metaCols.join(",")+", length(dados) AS stored_bytes, typeof(dados) AS storage_type FROM imagens ORDER BY id").all();
assert(meta.length>0,"No authorized images to migrate");
const sourceDigests=new Set(meta.map(x=>x.sha256));
assert(meta.every(r=>r.storage_type==="blob"&&r.stored_bytes===r.tamanho_bytes&&r.publicado===0&&r.treino===0&&r.pontuavel===0),"source gates / data shape");
let maxBound=0,totalBytes=0;
for(const r of meta){
  assert(/^[0-9a-f]{64}$/.test(r.sha256)&&r.tamanho_bytes>0);
  assert([r.id,r.questao_id,...(r.alinea_id===null?[]:[r.alinea_id])].every(v=>typeof v==="string"&&/^[A-Za-z0-9._:-]{1,300}$/.test(v)),"bad source ID");
  assert((r.mime==="image/png"&&["ENUNCIADO_RASTER_PRIVADO","FIGURA_PARCIAL_PRIVADA"].includes(r.tipo)&&r.alinea_id===null)||(r.mime==="image/svg+xml"&&r.tipo==="SVG_AUTORAL_RESOLUCAO"&&r.alinea_id!==null),"bad source type");
  JSON.parse(r.origem_json);
  const bound=r.tamanho_bytes+512+metaCols.reduce((n,k)=>n+(typeof r[k]==="string"?Buffer.byteLength(r[k],"utf8"):0),0);
  maxBound=Math.max(maxBound,bound);totalBytes+=r.tamanho_bytes;
  assert(bound<=1950000,"row exceeds conservative D1 bound");
}
const hashIdentity=values=>createHash("sha256").update(JSON.stringify(values)).digest("hex");
const identities=[
  ["provas","SELECT id FROM provas ORDER BY id"],
  ["questoes","SELECT id,prova_id,tipo_representacao FROM questoes ORDER BY id"],
  ["alineas","SELECT id,questao_id FROM alineas ORDER BY id"]
];
const localRequire=createRequire(toolchain);
const {getPlatformProxy}=localRequire("wrangler");
let proxy,inserted=0;
try{
  // The local persisted directory and exact config already exist. Disable all remote bindings
  // and environment file loading. Any mismatch is a hard stop before question data writes.
  proxy=await getPlatformProxy({configPath,persist:{path:persistPath},remoteBindings:false,envFiles:[]});
  const db=proxy.env.DB;
  assert(db&&typeof db.prepare==="function");
  for(const [name,n] of Object.entries(expected)){
    const got=await db.prepare("SELECT count(*) AS n FROM "+name).first();
    assert.equal(got.n,n,"existing local D1 count mismatch: "+name);
  }
  for(const [name,sql] of identities){
    const got=(await db.prepare(sql).all()).results;
    assert.equal(hashIdentity(got),hashIdentity(source.prepare(sql).all()),"existing local D1 identity mismatch: "+name);
  }
  const schemaLocal=(await db.prepare("PRAGMA table_info(imagens)").all()).results;
  const schemaSource=source.prepare("PRAGMA table_info(imagens)").all();
  const normalizeSchema=xs=>xs.map(r=>[r.name,r.type,r.notnull,r.dflt_value,r.pk]);
  assert.deepEqual(normalizeSchema(schemaLocal),normalizeSchema(schemaSource),"image schema divergence");
  const qg=(await db.prepare("SELECT count(*) AS n FROM questoes WHERE publicado!=0 OR treino!=0 OR pontuavel!=0 OR qa_liberacao!=0").first()).n;
  const rg=(await db.prepare("SELECT count(*) AS n FROM respostas WHERE publicado!=0 OR treino!=0 OR pontuavel!=0").first()).n;
  assert(qg===0&&rg===0,"existing local gate mismatch");
  assert.equal((await db.prepare("PRAGMA foreign_key_check").all()).results.length,0,"existing local FK mismatch");
  console.log(JSON.stringify({phase:"preflight_ok",source:SHA,existing_text:expected,images_to_bind:meta.length,unique_digests:sourceDigests.size,totalBytes,maxBound}));
  const stmt=source.prepare("SELECT dados FROM imagens WHERE id=?");
  for(const row of meta){
    const r=stmt.get(row.id);
    assert(r&&ArrayBuffer.isView(r.dados),"missing exact source BLOB");
    const buf=r.dados;
    const exact=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
    assert(exact instanceof ArrayBuffer);
    const result=await insertExactImage(db,row,exact);
    assert.equal(result.status,"inserted");
    inserted++;
  }
  const ready=(await db.prepare("SELECT count(*) AS links, count(DISTINCT sha256) AS digests, sum(tamanho_bytes) AS bytes, sum(publicado) AS p, sum(treino) AS t, sum(pontuavel) AS s FROM imagens").first());
  assert.equal(ready.links,meta.length);assert.equal(ready.digests,sourceDigests.size);assert.equal(ready.bytes,totalBytes);assert(ready.p===0&&ready.t===0&&ready.s===0);
  assert.equal((await db.prepare("PRAGMA foreign_key_check").all()).results.length,0);
  const stored=(await db.prepare("SELECT id,questao_id,alinea_id,tipo,mime,sha256,tamanho_bytes,alt,origem_json,publicado,treino,pontuavel,length(dados) AS stored_bytes,typeof(dados) AS storage_type FROM imagens ORDER BY id").all()).results;
  assert.equal(hashIdentity(stored),hashIdentity(meta),"local stored metadata/identity divergence");
  assert.equal(await hashFile(snapshot),SHA,"sealed source changed");
  console.log(JSON.stringify({phase:"verified",inserted,links:ready.links,unique_digests:ready.digests,bytes:ready.bytes,readback_SHA_each:inserted,gates:[ready.p,ready.t,ready.s],fk:0,remote:false,source_unchanged:true}));
}catch(e){
  console.error(JSON.stringify({phase:"stopped",inserted,error:String(e.message)}));process.exitCode=1;
}finally{await proxy?.dispose();source.close();}
