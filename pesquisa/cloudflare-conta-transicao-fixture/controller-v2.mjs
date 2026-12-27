// Test-only browser transition controller. No account, provider, grant or API activation.
// The injected transport carries status only. This is a cooperative UI guard, not authorization.
export const LOCK_NAME="prepara-qa-conta-transicao-v1";
export const GUARD_KEY="prepara-qa-conta-transicao-v1";
export const GUARD_PENDING="pendente";
const ACTIONS=new Set(["admit","renovar","revoke","forget-browser"]);
const CURRENT_ACTIVE="admissao_confirmada";
const CURRENT_ABSENT="sem_concessao_corrente";
const CURRENT_403="acesso_nao_confirmado_403"; // Not identity, absence, or permission to admit/revoke.
const STATUS_TEXT=Object.freeze({
 verificando:"Verificando o acesso…",
 admissao_confirmada:"Acesso confirmado para esta consulta de teste.",
 sem_concessao_corrente:"Nenhuma concessão apresentada nesta consulta.",
 acesso_nao_confirmado_403:"Acesso não confirmado. Se quiser, remova apenas o acesso deste navegador. Isso não revoga a sessão no servidor nem encerra o acesso em outros dispositivos.",
 transicao_pendente:"Mudança em andamento. Aguarde a confirmação.",
 transicao_inconclusiva:"Não foi possível confirmar a mudança. Não tente novamente nesta sessão de teste.",
 ocupado:"Outra aba está verificando ou mudando o acesso. Verifique novamente depois.",
 rever:"O acesso pode ter mudado neste navegador. Verifique antes de continuar.",
 sem_coordenacao:"Não é possível coordenar a mudança com outras abas neste navegador.",
 indisponivel:"Não foi possível confirmar o acesso. Verifique antes de continuar."
});
function parseCurrent(r){
 // An exact empty 403 permits only the explicit local removal attempt. The
 // endpoint still authenticates. It does not establish identity or absence.
 if(r?.status===403&&r.body===null&&r.corpoVazio===true&&
    Object.keys(r).length===3&&["status","body","corpoVazio"].every(k=>Object.hasOwn(r,k)))return CURRENT_403;
 if(!r||r.status!==200||!r.body||typeof r.body!=="object"||Array.isArray(r.body)||
    Object.keys(r.body).length!==1||!Object.hasOwn(r.body,"status"))return null;
 return [CURRENT_ACTIVE,CURRENT_ABSENT].includes(r.body.status)?r.body.status:null;
}
export function criarTransicaoContaFixture({locks,storage,transport,publicar=()=>{}}){
 let estado="rever",emCurso=false,geracao=0;
 function set(s){estado=s;publicar(Object.freeze({status:s,texto:STATUS_TEXT[s]}));return s;}
 function snapshot(){return Object.freeze({status:estado,texto:STATUS_TEXT[estado]});}
 function invalidar(){geracao++;set("rever");}
 function ready(){
   return !!locks&&typeof locks.request==="function"&&!!storage&&
    ["getItem","setItem","removeItem"].every(k=>typeof storage[k]==="function");
 }
 function readGuard(){return storage.getItem(GUARD_KEY);}
 async function readCurrent(){
   try{return parseCurrent(await transport.current());}catch{return null;}
 }
 async function exclusive(work){
   if(emCurso)return estado; // No same-tab queued mutation (including duplicate click).
   if(!ready())return set("sem_coordenacao");
   emCurso=true;
   try{
     // Never queue a stale gesture. The caller must verify and deliberately click again.
     return await locks.request(LOCK_NAME,{mode:"exclusive",ifAvailable:true},async lock=>{
       if(!lock)return set("ocupado");
       let marker;
       try{marker=readGuard();}catch{return set("sem_coordenacao");}
       if(marker!==null)return set("transicao_inconclusiva"); // A prior in-flight request may still arrive.
       return await work();
     });
   }catch{return set("indisponivel");}
   finally{emCurso=false;}
 }
 function verificar(){
   return exclusive(async()=>{
     const g=geracao;set("verificando");
     const curr=await readCurrent();
     if(g!==geracao)return set("rever");
     // Also refuse if a non-cooperative marker appeared during the read.
     if(readGuard()!==null)return set("transicao_inconclusiva");
     return set(curr||"indisponivel");
   });
 }
 function agir(action){
   if(!ACTIONS.has(action))return Promise.resolve(set("indisponivel"));
   return exclusive(async()=>{
     const before=estado,g=geracao;
     const expectedBefore=action==="admit"?CURRENT_ABSENT:
       action==="forget-browser"&&before===CURRENT_403?CURRENT_403:CURRENT_ACTIVE;
     const expectedAfter=(action==="admit"||action==="renovar")?CURRENT_ACTIVE:CURRENT_ABSENT;
     // A status-only previous read is not identity; require another fresh read under lock.
     // In this fixture the injected transport is fixed to one synthetic authority per tab.
     // Only a fresh, explicit forget gesture in the revalidated 403 state is added.
     // If 403 appears during another gesture, display it and require a new gesture.
     if(before!==expectedBefore)return set("rever");
     set("verificando");
     const curr=await readCurrent();
     if(g!==geracao)return set("rever");
     if(curr!==expectedBefore)return set(curr||"indisponivel");
     if(readGuard()!==null)return set("transicao_inconclusiva");
     try{
       storage.setItem(GUARD_KEY,GUARD_PENDING);
       if(readGuard()!==GUARD_PENDING)return set("sem_coordenacao");
     }catch{return set("sem_coordenacao");}
     // Marker is durable across reload/closed tab. No identifiers/cookies/grants are stored.
     set("transicao_pendente");
     // No client timeout/abort, automatic cleanup, retry or second mutation.
     // If any confirmation is inconclusive, LEAVE the marker. Readback alone cannot
     // exclude older headers in flight. Only a controlled fixture reset/new isolated jar can recover.
     let res;
     try{res=await transport.mutar(action);}catch{return set("transicao_inconclusiva");}
     if(!res||res.status!==204||res.corpoVazio!==true)return set("transicao_inconclusiva");
     const after=await readCurrent();
     if(after!==expectedAfter)return set("transicao_inconclusiva");
     try{
       if(readGuard()!==GUARD_PENDING)return set("transicao_inconclusiva");
       storage.removeItem(GUARD_KEY);
       if(readGuard()!==null)return set("transicao_inconclusiva");
     }catch{return set("transicao_inconclusiva");}
     // Late display callbacks cannot reopen a view invalidated during the operation.
     return set(g===geracao?after:"rever");
   });
 }
 return Object.freeze({verificar,agir,invalidar,estado:snapshot});
}
