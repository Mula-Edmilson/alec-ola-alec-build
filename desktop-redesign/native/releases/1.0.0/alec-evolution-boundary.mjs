// Engineering-owned controls. No approval or hash reference comes from a model.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
export const SANDBOX_FILES=Object.freeze(['alec-sandbox-host.exe','alec-transform-worker.mjs','alec-transform-runtime.mjs']);
const SHA=/^[a-f0-9]{64}$/u, MAX=32*1024*1024;
export function hashRegularFile(file){
  const before=lstatSync(file);
  if(!before.isFile()||before.isSymbolicLink()||before.size<1||before.size>MAX)throw Error('trust_integrity_file_invalid');
  const fd=openSync(file,'r');
  try{
    const stat=fstatSync(fd);
    if(!stat.isFile()||stat.size!==before.size||stat.ino!==before.ino||stat.dev!==before.dev)throw Error('trust_integrity_file_invalid');
    const hash=createHash('sha256'),buffer=Buffer.alloc(65536);let bytes=0;
    for(;;){const n=readSync(fd,buffer,0,buffer.length,null);if(!n)break;bytes+=n;if(bytes>MAX)throw Error('trust_integrity_file_invalid');hash.update(buffer.subarray(0,n));}
    const after=fstatSync(fd);
    if(bytes!==stat.size||after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)throw Error('trust_integrity_file_invalid');
    return hash.digest('hex');
  }finally{closeSync(fd);}
}
export function createInstalledSandbox({execPath,reference,root,factory,audit=()=>{},diagnostic=()=>{}}){
  if(typeof factory!=='function'||!isAbsolute(execPath)||!isAbsolute(root))throw Error('trust_sandbox_host_required');
  const folder=join(dirname(execPath),'sandbox-runtime');
  const fixed=reference&&Object.keys(reference).length===SANDBOX_FILES.length&&SANDBOX_FILES.every(name=>Object.hasOwn(reference,name)&&SHA.test(reference[name]))?Object.freeze({...reference}):null;
  let blocked=false,reported=false,adapter;
  function check(){
    if(!blocked){
      try{
        if(!fixed)throw Error();
        const stat=lstatSync(folder);
        if(!stat.isDirectory()||stat.isSymbolicLink())throw Error();
        for(const name of SANDBOX_FILES)if(hashRegularFile(join(folder,name))!==fixed[name])throw Error();
      }catch{blocked=true;}
    }
    if(blocked&&!reported){reported=true;audit({action:'sandbox_integrity',outcome:'blocked'});}
    return !blocked;
  }
  function requireIntegrity(){if(!check())throw Error('trust_sandbox_integrity_blocked');}
  // A failed integrity check remains latched until process restart. No local fallback.
  async function invoke(method,source,inputs,signal){
    signal?.throwIfAborted();requireIntegrity();
    adapter??=factory({helper:join(folder,SANDBOX_FILES[0]),root,diagnostic});
    if(typeof adapter[method]!=='function')throw Error('trust_sandbox_method_unavailable');
    const result=await adapter[method](source,inputs,signal);
    signal?.throwIfAborted();requireIntegrity();return result;
  }
  const sandbox=Object.freeze({verify:(source,inputs,signal)=>invoke('verify',source,inputs,signal),verifyCode:(source,inputs,signal)=>invoke('verifyCode',source,inputs,signal)});
  return Object.freeze({check,sandbox});
}
const capabilities=Object.freeze({activate:'evolution.propose',disable:'skill.run',github_propose:'evolution.propose',github_pr:'evolution.propose',recipe_activate:'skill.learn',recipe_disable:'skill.run',mission_forget:'files.write',quarantine_discard:'evolution.propose'});
const validScope=s=>typeof s==='string'&&s.length>0&&s.length<=1024&&!/[\p{C}]/u.test(s)&&s!=='*';
export function createScopedApproval({trust,origin,allowed,confirm,audit=()=>{}}){
  const context=new AsyncLocalStorage();
  function authorize(action,resource){
    if(!Object.hasOwn(capabilities,action)||!validScope(resource)||allowed()!==true)return false;
    const active=context.getStore(),scope=action+':'+resource;
    if(!active||active.scope!==scope||active.action!==action)return false;
    const result=trust.authorize({capability:capabilities[action],origin,scope});
    return result.allowed===true&&result.grant===active.id;
  }
  async function run(action,resource,label,args,signal,operation){
    if(!Object.hasOwn(capabilities,action)||!validScope(resource)||allowed()!==true||context.getStore())throw Error('trust_reserved_not_authorized');
    signal?.throwIfAborted();
    const correlation=randomUUID(),record=outcome=>audit({action,resource,correlation,outcome});
    record('requested');
    try{await confirm(label,args,signal);signal?.throwIfAborted();if(allowed()!==true)throw Error('trust_reserved_not_authorized');}
    catch(error){record('denied');throw error;}
    record('approved');
    const scope=action+':'+resource;
    const entry=trust.grant({capability:capabilities[action],origin,scope,ttl:120000,approvedBy:'local-user'});
    try{return await context.run({id:entry.id,action,scope},async()=>{
      const stillAllowed=()=>!signal?.aborted&&authorize(action,resource);
      if(!stillAllowed())throw Error('trust_reserved_not_authorized');
      record('started');
      let result;
      try{
        if(!stillAllowed())throw Error('trust_reserved_not_authorized');
        result=await operation();
        if(!stillAllowed())throw Error('trust_reserved_outcome_unconfirmed');
        if(result?.status==='effect_unknown'||result?.fileVerified===false)throw Error('trust_reserved_outcome_unconfirmed');
      }catch(error){
        try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}
        throw error;
      }
      try{record('completed');}catch{throw Error('security_audit_outcome_unconfirmed');}
      // Audit itself may yield to an independent authorization change. Never
      // disclose a result after revocation, even if the effect already happened.
      if(!stillAllowed()){
        try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}
        throw Error('trust_reserved_outcome_unconfirmed');
      }
      return result;
    });}finally{trust.revoke(entry.id);}
  }
  return Object.freeze({run,authorize});
}


// Fixed host-owned catalogue. Arguments, prompts, paths, receipts and secrets
// never enter the audit. The underlying tools retain their resource-specific
// authorization, consent and validation; this is an additional dispatch gate.
const cognitivePolicy=Object.freeze({
 alec_local_reflex:null,
 alec_mission:Object.freeze(['create','start','status','list','pause','cancel','replan','forget']),
 alec_mission_skill:Object.freeze(['list','learn','rehearse','activate','disable','restore','replay']),
 alec_capability_review:Object.freeze(['inspect','list','quarantine','discard']),
 alec_transform_skill:Object.freeze(['status','list','inspect','forge','forge_model_prepare','forge_model_submit','activate','repair','disable','run']),
 alec_js_repair:Object.freeze(['list','inspect','diagnose','prepare','submit','submit_patch','replace','repair','run','disable','mission_health','cognitive_health','skill_health']),
 alec_mcp_catalog:null,alec_mcp_read_receipt:null,alec_playwright_mcp_observe:null,alec_github_mcp_file:null,
 alec_github_inspect:Object.freeze(['repository','branch','workflow','diagnose']),
 alec_github_work:Object.freeze(['list','read','propose','inspect','diagnose','draft_pr']),
 alec_cognitive_context:null,
 alec_administrative_operation:Object.freeze(['status','flush_dns_cache','resync_system_clock']),
});
const recoveryActions=new Set(['status','list','pause','cancel']);
export function mediateCognitiveTools({tools,authorized,dispatchEnabled,audit}){
 if(!Array.isArray(tools)||typeof authorized!=='function'||typeof dispatchEnabled!=='function'||typeof audit!=='function')throw Error('trust_cognitive_configuration');
 const names=new Set();
 return tools.map(tool=>{
  if(!Object.hasOwn(cognitivePolicy,tool.name)||names.has(tool.name)||typeof tool.execute!=='function')throw Error('trust_cognitive_unclassified_tool');
  names.add(tool.name);
  const name=tool.name,policy=cognitivePolicy[name],execute=tool.execute;
  return {...tool,async execute(args,ctx){
   const action=policy===null?'invoke':args?.action;
   if(policy!==null&&!policy.includes(action))throw Error('trust_cognitive_unclassified_action');
   const resource=name+':'+action,correlation=randomUUID();
   const record=outcome=>audit({action:'cognitive_dispatch',resource,correlation,outcome});
   // Local status and stop paths remain available even with a corrupt journal
   // or disabled dispatch. They do not grant permission to start any work.
   if(name==='alec_mission'&&recoveryActions.has(action)){
    try{record('started');}catch{}
    try{const result=await execute(args,ctx);try{record('completed');}catch{}return result;}
    catch(error){try{record('failed_or_uncertain');}catch{}throw error;}
   }
   const allowed=()=>authorized()===true&&dispatchEnabled()===true&&!ctx?.signal?.aborted;
   if(!allowed()){try{record('denied');}catch{}throw Error('trust_cognitive_dispatch_denied');}
   record('started');
   try{
    if(!allowed())throw Error('trust_cognitive_dispatch_denied');
    const result=await execute(args,ctx);
    if(!allowed()||result?.status==='effect_unknown'){
     record('failed_or_uncertain');
     if(!allowed())throw Error('trust_cognitive_outcome_unconfirmed');
     return result;
    }
    try{record('completed');}catch{throw Error('security_audit_outcome_unconfirmed');}
    if(!allowed())throw Error('trust_cognitive_outcome_unconfirmed');
    return result;
   }catch(error){
    try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}
    throw error;
   }
  }};
 });
}


// Additional audit boundary for the inherited shared registry. The original
// per-tool trust policy remains authoritative for resource and remote grants.
const inheritedEffects=new Set(['open','write_file','run_command','act_in_app','window_control']);
export function mediateInheritedTools({tools,available,actionsAllowed,audit,requestActions}){
 if(!Array.isArray(tools)||typeof available!=='function'||typeof actionsAllowed!=='function'||typeof audit!=='function')throw Error('trust_inherited_configuration');
 const names=new Set();
 return tools.map(tool=>{
  const name=tool.name;
  if(typeof name!=='string'||!/^[a-zA-Z0-9_.:-]{1,128}$/u.test(name)||typeof tool.execute!=='function'||names.has(name)||Object.hasOwn(cognitivePolicy,name))throw Error('trust_inherited_invalid_tool');
  names.add(name);
  const execute=tool.execute;
  return {...tool,async execute(args,ctx){
   const allowed=()=>available(name)===true&&(!inheritedEffects.has(name)||actionsAllowed()===true)&&!ctx?.signal?.aborted;
   const correlation=randomUUID(),record=outcome=>audit({action:'inherited_dispatch',resource:name,correlation,outcome});
   // Only existing, classified native action adapters can request the existing
   // desktop setting. This is before dispatch, never a retry or a per-tool bypass.
   if(inheritedEffects.has(name)&&available(name)===true&&actionsAllowed()!==true&&!ctx?.signal?.aborted&&typeof requestActions==='function'){
    let granted=false;
    try{granted=await requestActions(name,args,ctx)===true;}catch{}
    if(!granted){try{record('denied');}catch{}throw Error('permission_revoked');}
   }
   if(!allowed()){try{record('denied');}catch{}throw Error('permission_revoked');}
   record('started');
   let result;
   try{
    if(!allowed())throw Error('permission_revoked');
    result=await execute.call(tool,args,ctx);
   }catch(error){try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}throw error;}
   if(!allowed()){try{record('failed_or_uncertain');}catch{}throw Error('security_audit_outcome_unconfirmed');}
   try{record(result?.status==='effect_unknown'||result?.fileVerified===false?'failed_or_uncertain':'recorded');}
   catch{throw Error('security_audit_outcome_unconfirmed');}
   if(!allowed()){try{record('failed_or_uncertain');}catch{}throw Error('security_audit_outcome_unconfirmed');}
   // A returned receipt is not independent proof of the effect.
   return result;
  }};
 });
}

const panelMissionActions=new Set(['alec_mission_prepare_document','alec_mission_start','alec_mission_resume','alec_mission_pause','alec_mission_cancel','alec_mission_dispatch']);
export function mediatePanelMission({message,local,authorized,audit,operation}){
 const type=message?.type;
 if(!panelMissionActions.has(type)||local!==true||typeof operation!=='function')throw Error('trust_panel_not_authorized');
 const stop=type==='alec_mission_pause'||type==='alec_mission_cancel'||type==='alec_mission_dispatch'&&message.enabled===false;
 const record=outcome=>audit({action:'panel_mission',resource:type,correlation,outcome});
 const correlation=randomUUID();
 if(stop){
  try{record('started');}catch{}
  try{const result=operation();try{record('recorded');}catch{}return result;}
  catch(error){try{record('failed_or_uncertain');}catch{}throw error;}
 }
 if(authorized()!==true){try{record('denied');}catch{}throw Error('trust_panel_not_authorized');}
 record('started');
 let result;
 try{
  if(authorized()!==true)throw Error('trust_panel_not_authorized');
  result=operation();
 }catch(error){try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}throw error;}
 if(authorized()!==true){try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}throw Error('trust_panel_outcome_unconfirmed');}
 try{record('recorded');}catch{throw Error('security_audit_outcome_unconfirmed');}
 if(authorized()!==true){try{record('failed_or_uncertain');}catch{}throw Error('trust_panel_outcome_unconfirmed');}
 return result;
}


// Configuration IPC is separate from model tools. Only the host may attest
// local panel origin. Never persist message fields, including credentials.
const panelConfigActions=new Set(['alec_demo_start','alec_demo_manual','alec_demo_stop','alec_demo_cancel','alec_intent_learn','alec_intent_forget','alec_cognitive_policy','alec_conversation_recall_policy','alec_conversation_recall_normal_policy','alec_conversation_learning_policy','alec_github_write_credential','alec_mcp_save','alec_mcp_enable','alec_mcp_diagnose','alec_mcp_credential']);
export function mediatePanelConfiguration({message,local,authorized,audit,operation}){
 const type=message?.type;
 if(!panelConfigActions.has(type)||local!==true||typeof operation!=='function')throw Error('trust_panel_not_authorized');
 // Only strictly restrictive commands may bypass audit availability.
 const revoke=type==='alec_demo_cancel'||type==='alec_mcp_enable'&&message.enabled===false||
  type==='alec_cognitive_policy'&&message.learn===false&&message.share===false||(type==='alec_conversation_recall_policy'||type==='alec_conversation_recall_normal_policy'||type==='alec_conversation_learning_policy')&&message.enabled===false;
 const correlation=randomUUID(),record=outcome=>audit({action:'panel_configuration',resource:type,correlation,outcome});
 if(!revoke&&authorized()!==true){try{record('denied');}catch{}throw Error('trust_panel_not_authorized');}
 if(revoke){try{record('started');}catch{}}else record('started');
 const failed=error=>{try{record('failed_or_uncertain');}catch{if(!revoke)throw Error('security_audit_outcome_unconfirmed');}throw error;};
 const completed=result=>{
  if(!revoke&&authorized()!==true)return failed(Error('trust_panel_outcome_unconfirmed'));
  try{record('recorded');}catch{if(!revoke)throw Error('security_audit_outcome_unconfirmed');}
  if(!revoke&&authorized()!==true)return failed(Error('trust_panel_outcome_unconfirmed'));
  return result;
 };
 let value;
 try{
  if(!revoke&&authorized()!==true)throw Error('trust_panel_not_authorized');
  value=operation();
 }catch(error){return failed(error);}
 return value&&typeof value.then==='function'?Promise.resolve(value).then(completed,failed):completed(value);
}


// Bridge control requests are administrative IPC, not remote agent actions.
// Persist only fixed operation identifiers; never pairing codes, IPs or roots.
const bridgeControls=new Set(['alec_bridge_import','alec_bridge_save','alec_bridge_start','alec_bridge_tailnet_start','alec_bridge_qr_renew','alec_bridge_revoke_devices','alec_bridge_stop','alec_remote_access']);
export function authorizeBridgeControl({message,local,authorized,audit}){
 const type=message?.type;
 if(!bridgeControls.has(type))return true;
 if(local!==true)return false;
 const restrictive=type==='alec_bridge_stop'||type==='alec_bridge_revoke_devices'||type==='alec_remote_access'&&message.enabled===false;
 const correlation=randomUUID();
 const record=outcome=>audit({action:'bridge_control',resource:type,correlation,outcome});
 if(!restrictive&&authorized()!==true){try{record('denied');}catch{}return false;}
 // This is admission only, not proof that the handler ran or succeeded.
 try{record('approved');}catch{if(!restrictive)return false;}
 if(!restrictive&&authorized()!==true){try{record('denied');}catch{}return false;}
 return true;
}
export function runAuditedBridgeStart({authorized,audit,operation}){
 if(authorized()!==true)throw Error('trust_bridge_start_denied');
 const correlation=randomUUID(),record=outcome=>audit({action:'bridge_control',resource:'bridge_start_effect',correlation,outcome});
 record('started');
 let result;
 try{if(authorized()!==true)throw Error('trust_bridge_start_denied');result=operation();}
 catch(error){try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}throw error;}
 if(authorized()!==true){try{record('failed_or_uncertain');}catch{throw Error('security_audit_outcome_unconfirmed');}throw Error('trust_bridge_outcome_unconfirmed');}
 try{record('recorded');}catch{throw Error('security_audit_outcome_unconfirmed');}
 if(authorized()!==true){try{record('failed_or_uncertain');}catch{}throw Error('trust_bridge_outcome_unconfirmed');}
 return result;
}


// Previously local-marked inherited configuration channels. Unknown actions
// in these namespaces cannot inherit authorization silently.
const inheritedPanelPrefixes=['alec_folder_','alec_learn_','alec_adaptive_','alec_cloud_','alec_evolution_','alec_agents_','alec_universal_','alec_proactive_','alec_update_'];
const inheritedPanelActions=new Set([
 'alec_folder_check','alec_folder_dismiss_pending','alec_folder_grant','alec_folder_grant_many','alec_folder_grant_pending','alec_folder_revoke',
 'alec_learn_start','alec_learn_stop','alec_learn_discard','alec_adaptive_add','alec_adaptive_cloud','alec_adaptive_review','alec_adaptive_traits',
 'alec_cloud_clear','alec_cloud_export','alec_cloud_import','alec_cloud_restore_persona','alec_evolution_review','alec_evolution_scan',
 'alec_agents_ask','alec_agents_cancel','alec_agents_clear_plan','alec_agents_close','alec_agents_confirm','alec_agents_discard','alec_agents_import_plan','alec_agents_open','alec_agents_stage','alec_agents_stage_plan',
 'alec_universal_recipe','alec_universal_single','alec_proactive_clear','alec_proactive_google_connect','alec_proactive_google_disconnect','alec_proactive_google_monitor','alec_proactive_google_refresh','alec_proactive_google_restore',
 'alec_proactive_inbox_clear','alec_proactive_inbox_learning','alec_proactive_inbox_priority','alec_proactive_inbox_read','alec_proactive_inbox_read_all',
 'alec_proactive_microsoft_connect','alec_proactive_microsoft_disconnect','alec_proactive_microsoft_monitor','alec_proactive_microsoft_refresh','alec_proactive_microsoft_restore',
 'alec_proactive_scan','alec_proactive_settings','alec_proactive_spotify_action','alec_proactive_spotify_connect','alec_proactive_spotify_disconnect','alec_proactive_spotify_open','alec_proactive_spotify_restore','alec_proactive_status','alec_proactive_windows_config',
 'alec_update_install','alec_update_now','alec_skill_approve','panel_local_add',
]);
const restrictivePanelActions=new Set(['alec_folder_revoke','alec_folder_dismiss_pending','alec_learn_stop','alec_learn_discard','alec_agents_cancel','alec_agents_close','alec_agents_discard','alec_agents_clear_plan','alec_proactive_google_disconnect','alec_proactive_microsoft_disconnect','alec_proactive_spotify_disconnect']);
export function authorizeInheritedPanelControl({message,local,authorized,audit}){
 const type=message?.type;
 if(typeof type!=='string'||!inheritedPanelActions.has(type)&&!inheritedPanelPrefixes.some(p=>type.startsWith(p)))return true;
 if(local!==true||!inheritedPanelActions.has(type))return false;
 const restrictive=restrictivePanelActions.has(type)||
  ['alec_adaptive_cloud','alec_proactive_google_monitor','alec_proactive_microsoft_monitor','alec_proactive_inbox_learning'].includes(type)&&message.enabled===false||
  type==='alec_proactive_windows_config'&&['enabled','crossDevice'].includes(message.key)&&message.value===false;
 const correlation=randomUUID(),record=outcome=>audit({action:'inherited_panel',resource:type,correlation,outcome});
 if(!restrictive&&authorized()!==true){try{record('denied');}catch{}return false;}
 try{record('approved');}catch{if(!restrictive)return false;}
 if(!restrictive&&authorized()!==true){try{record('denied');}catch{}return false;}
 // Admission is not proof that the downstream handler performed an effect.
 return true;
}
