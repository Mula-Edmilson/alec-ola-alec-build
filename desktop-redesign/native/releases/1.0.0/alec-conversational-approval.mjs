// Resolve only a real pending native permission from new local user input.
const normalize=text=>typeof text==='string'?text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/[.!]+$/u,'').replace(/\s+/g,' '):'';
function singleApprovalDecision(text){
 const t=normalize(text).replace(/^alec[, ]+\s*/u,'');
 if(!t||t.length>180)return null;
 if(/^(?:nao|nao autorizo|nao concedo|nao avances?|nao prossigas?|cancela|cancelar|recuso|nego a permissao|deny|no)$/u.test(t))return false;
 if(/^(?:sim|sim,? (?:avanca|podes avancar|autorizo|concedo|prossegue|pode continuar)|avanca|avance|podes avancar|pode avancar|prossegue|prossiga|continua|continue|podes continuar|pode continuar|autorizo|eu autorizo|autorizo-te|autorizo a operacao|(?:eu )?(?:te )?concedo(?:-te)?(?: (?:a|toda a|toda|todas as) permiss(?:ao|oes))?|(?:eu )?(?:te )?dou(?:-te)? (?:a|toda a|toda|todas as) permiss(?:ao|oes)|(?:eu )?(?:te )?dou(?:-te)? (?:toda a|toda) autonomia|tens (?:a|toda a|toda|todas as) permiss(?:ao|oes)|tens (?:toda a|toda) autonomia|permito|permito-te|podes fazer|yes|allow|go ahead)$/u.test(t))return true;
 return null;
}
// Compound answers are accepted only when every complete clause has the same
// explicit decision. Never turn an ambiguous or conditional utterance into consent.
export function approvalDecision(text){
 const t=normalize(text);
 if(!t||t.length>180||t.includes('?'))return null;
 const direct=singleApprovalDecision(t);if(direct!==null)return direct;
 const clauses=t.split(/[.!;,]+/u).map(x=>x.trim()).filter(Boolean);
 if(clauses.length<2||clauses.length>5)return null;
 const values=clauses.map(singleApprovalDecision);
 return values.every(x=>x===true)?true:values.every(x=>x===false)?false:null;
}
export function isPermissionChoices(choices){
 return Array.isArray(choices)&&choices.length===2&&choices[0]==='Allow'&&/^Don['’]t allow$/u.test(choices[1]);
}
export function createConversationalApproval({clock=Date.now,ttlMs=90000}={}){
 let pending=null;
 function detach(){const p=pending;pending=null;if(p){clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.abort);}return p;}
 function finish(value,decision,source){const p=detach();if(!p)return false;p.settle(value,decision,source);return true;}
 function prune(){if(pending&&(pending.signal?.aborted||clock()>=pending.expiresAt))finish(null,null,pending.signal?.aborted?'cancelled':'expired');}
 function live(scope){prune();return pending&&pending.scope===scope;}
 return Object.freeze({
  open({id,choices,scope,turn=0,signal,settle}){
   prune();
   if(!isPermissionChoices(choices)||!scope||signal?.aborted||pending||typeof settle!=='function')return false;
   const timer=setTimeout(()=>{if(pending?.id===id)finish(null,null,'expired');},ttlMs);timer.unref?.();
   const abort=()=>{if(pending?.id===id)finish(null,null,'cancelled');};
   pending={id,choices,scope,turn,signal,settle,expiresAt:clock()+ttlMs,timer,abort};signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return false;}return true;
  },
  has(scope){return !!live(scope);},
  close(id){if(pending?.id===id)detach();},
  clear(){finish(null,null,'cancelled');},
  consume(text,{scope,source,turn=0,id}={}){
   if(!live(scope)||!['local_voice','local_text','live_voice'].includes(source)||id!==undefined&&id!==pending.id)return false;
   if(source==='live_voice'&&turn<=pending.turn)return false;
   const decision=approvalDecision(text);if(decision===null)return false;
   return finish(pending.choices[decision?0:1],decision,source);
  }
 });
}

// Explicit local settings commands. Never infer a global grant from "go ahead".
export function nativeActionSetting(text){
 const t=normalize(text).replace(/^alec[, ]+\s*/u,'');
 if(/^(?:ac?tiva|ac?tive|autoriza|autorize|autorizo|permite|permito|habilita) (?:as )?(?:ac?coes|operacoes) nativas(?: do alec)?$/u.test(t))return true;
 if(/^(?:desac?tiva|desac?tive|revoga|revogue|revogo|bloqueia) (?:as )?(?:ac?coes|operacoes) nativas(?: do alec)?$/u.test(t))return false;
 if(/^(?:autorizo|permito) (?:a )?(?:edicao|alteracao) de ficheiros e (?:a )?execucao de comandos$/u.test(t))return true;
 return null;
}
export async function applyNativeActionSetting({enabled,allowed,config,apply,persist,verify,audit}){
 if(typeof enabled!=='boolean'||!allowed()||typeof verify!=='function')return {ok:false,reason:'not_authorized'};
 if((config.allowActions===true)===enabled){
  try{if(await verify(enabled)===true&&allowed())return {ok:true,enabled,changed:false};}catch{}
 }
 try{audit('requested');if(!allowed())throw Error('revoked');audit('approved');}
 catch{if(enabled)return {ok:false,reason:'audit_unavailable'};}
 if(!allowed())return {ok:false,reason:'not_authorized'};
 try{
  apply(enabled);await persist();
  if(config.allowActions!==enabled||await verify(enabled)!==true||enabled&&!allowed())throw Error('setting_not_verified');
  audit('completed');return {ok:true,enabled,changed:true};
 }catch{
  try{apply(false);await persist();}catch{}
  try{audit('failed_or_uncertain');}catch{}
  return {ok:false,reason:'setting_not_verified'};
 }
}

// A blocked, not-yet-dispatched operation can resume only after the host has
// obtained consent to the named setting and verified its real activation.
// No retry of a dispatched operation; no change to OS or per-tool policy.
export async function requestNativeActionSetting({allowed,signal,confirm,activate}){
 if(!allowed()||signal?.aborted)return false;
 try{
  if(await confirm()!==true||signal?.aborted||!allowed())return false;
  const result=await activate();
  return result?.ok===true&&result.enabled===true&&!signal?.aborted&&allowed();
 }catch{return false;}
}
