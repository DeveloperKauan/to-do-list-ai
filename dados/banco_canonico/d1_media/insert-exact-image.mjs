// Local migration helper; no public route, no credentials or data source.
// Caller passes one already-authorized image row and exact ArrayBuffer.
const INSERT_SQL = "INSERT INTO imagens(id,questao_id,alinea_id,tipo,mime,sha256,tamanho_bytes,dados,alt,origem_json) VALUES(?,?,?,?,?,?,?,?,?,?)";
const READ_SQL = "SELECT id,questao_id,alinea_id,tipo,mime,sha256,tamanho_bytes,alt,origem_json,publicado,treino,pontuavel,typeof(dados) AS storage_type,length(dados) AS stored_bytes,dados FROM imagens WHERE id=?";
const ROW_TEXT = ["id","questao_id","alinea_id","tipo","mime","sha256","alt","origem_json"];
const MAX_ROW_MARGIN = 1_950_000; // conservative below D1 2,000,000 row limit, incl metadata
const validId = x => typeof x==="string" && /^[A-Za-z0-9._:-]{1,300}$/.test(x);
const validSha = x => typeof x==="string" && /^[0-9a-f]{64}$/.test(x);
const bytesOf = x => x instanceof ArrayBuffer ? new Uint8Array(x) : Array.isArray(x) ? Uint8Array.from(x) : ArrayBuffer.isView(x) ? new Uint8Array(x.buffer,x.byteOffset,x.byteLength) : null;
const digest = async x => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",x))).map(b=>b.toString(16).padStart(2,"0")).join("");
function requireValue(ok,msg){if(!ok)throw new Error(msg);}
function validate(row,bytes){
  requireValue(bytes instanceof ArrayBuffer && bytes.byteLength>0,"Expected ArrayBuffer nonempty");
  requireValue(validId(row.id)&&validId(row.questao_id)&&(row.alinea_id===null||validId(row.alinea_id)),"Invalid identity");
  requireValue(validSha(row.sha256)&&Number.isSafeInteger(row.tamanho_bytes)&&row.tamanho_bytes===bytes.byteLength,"Invalid digest/size metadata");
  const png = row.mime==="image/png" && ["ENUNCIADO_RASTER_PRIVADO","FIGURA_PARCIAL_PRIVADA"].includes(row.tipo) && row.alinea_id===null;
  const svg = row.mime==="image/svg+xml" && row.tipo==="SVG_AUTORAL_RESOLUCAO" && validId(row.alinea_id);
  requireValue(png||svg,"Invalid type/MIME relation");
  requireValue(row.publicado===0&&row.treino===0&&row.pontuavel===0,"Private gates required");
  requireValue(row.alt===null||typeof row.alt==="string","Invalid alt");
  requireValue(typeof row.origem_json==="string","Invalid provenance");
  try{JSON.parse(row.origem_json);}catch{throw new Error("Invalid provenance JSON");}
  const n=ROW_TEXT.reduce((acc,k)=>acc+(typeof row[k]==="string"?new TextEncoder().encode(row[k]).length:0),bytes.byteLength+512);
  requireValue(n<=MAX_ROW_MARGIN,"Image plus metadata exceeds conservative D1 row bound");
  const a=new Uint8Array(bytes);
  if(png) requireValue([137,80,78,71,13,10,26,10].every((v,i)=>a[i]===v),"PNG magic");
  // SVGs must already have passed the product's separate safe SVG allowlist;
  // this helper only migrates the exact bytes, never renders or accepts uploads.
}
async function verifyStored(stored,row){
  requireValue(stored&&stored.storage_type==="blob"&&stored.stored_bytes===row.tamanho_bytes,"Readback type/size mismatch");
  for(const k of [...ROW_TEXT,"tamanho_bytes","publicado","treino","pontuavel"])requireValue(stored[k]===row[k],"Readback metadata mismatch");
  const data=bytesOf(stored.dados);
  requireValue(data&&data.byteLength===row.tamanho_bytes&&await digest(data)===row.sha256,"Readback digest mismatch");
}
export async function insertExactImage(db,row,bytes){
  validate(row,bytes);
  requireValue(await digest(bytes)===row.sha256,"Input digest mismatch");
  const prior=await db.prepare(READ_SQL).bind(row.id).first();
  if(prior){await verifyStored(prior,row);return {status:"already_exact",size:row.tamanho_bytes,sha256:row.sha256};}
  const result=await db.prepare(INSERT_SQL).bind(row.id,row.questao_id,row.alinea_id,row.tipo,row.mime,row.sha256,row.tamanho_bytes,bytes,row.alt,row.origem_json).run();
  requireValue(result.success===true&&result.meta?.changes===1,"Insert not one row");
  await verifyStored(await db.prepare(READ_SQL).bind(row.id).first(),row);
  return {status:"inserted",size:row.tamanho_bytes,sha256:row.sha256};
}
