import { insertExactImage } from "./insert-exact-image.mjs";
// Synthetic Miniflare test adapter only. Never deploy this route.
export default { async fetch(request,env) {
  try {
    const row=JSON.parse(request.headers.get("x-fixture-row"));
    return Response.json(await insertExactImage(env.DB,row,await request.arrayBuffer()));
  } catch(e) {return Response.json({ok:false,error:String(e.message)},{status:422});}
}};
