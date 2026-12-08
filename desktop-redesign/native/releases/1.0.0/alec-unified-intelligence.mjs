// Host-only policy for provider handoff. Never grants tool permissions.
const KINDS=new Set(['limit','credit','busy','auth','missing','down']);
const MAX_AGE=60000;
const routeKey=r=>r&&typeof r.provider==='string'&&typeof r.model==='string'&&r.provider.length>0&&r.model.length>0&&r.spec===r.provider+':'+r.model?r.spec:null;
export function createTurnEvidence(){
  let started=false;
  return Object.freeze({
    observe(event){if(event&&['text_delta','toolcall_delta','tool_call_start','tool_call_end','turn_end'].includes(event.type))started=true;},
    get safeToRetry(){return !started;}
  });
}
function eligible(r,available,limited){
  return !!routeKey(r)&&available(r)===true&&limited(r)!==true;
}
export function planProviderHandoff({enabled,evidence,kind,retryCount=0,current,defaultRoute,chain,sessionId,available,limited,unsafe=false,aborted=false,now=Date.now()}){
  if(enabled!==true||evidence?.safeToRetry!==true||!KINDS.has(kind)||retryCount!==0||unsafe||aborted||
    typeof sessionId!=='string'||!sessionId||!routeKey(current)||!routeKey(defaultRoute)||
    !Array.isArray(chain)||chain.length>3)return null;
  // Only a configured candidate, distinct from the failed route. No text-only
  // fallback, no automatically discovered new provider or selected endpoint.
  const next=chain.find(r=>routeKey(r)!==routeKey(current)&&eligible(r,available,limited));
  if(!next)return null;
  return Object.freeze({target:next.spec,source:current.spec,defaultSpec:defaultRoute.spec,sessionId,chainSpecs:Object.freeze(chain.map(routeKey)),expires:now+MAX_AGE});
}
export function resolveProviderHandoff(ticket,{enabled,current,defaultRoute,chain,sessionId,available,limited,unsafe=false,now=Date.now()}){
  if(enabled!==true||unsafe||!ticket||ticket.sessionId!==sessionId||
    ticket.defaultSpec!==routeKey(defaultRoute)||!Number.isFinite(ticket.expires)||ticket.expires<=now||
    ![ticket.source,ticket.defaultSpec].includes(routeKey(current))||!Array.isArray(chain)||chain.length>3)return null;
  if(!Array.isArray(ticket.chainSpecs)||JSON.stringify(ticket.chainSpecs)!==JSON.stringify(chain.map(routeKey)))return null;
  const route=chain.find(r=>routeKey(r)===ticket.target);
  return route&&ticket.target!==ticket.source&&eligible(route,available,limited)?route:null;
}
const norm=text=>typeof text==='string'?text.trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[.!?]+$/u,''): '';
const STATUS=new Set(['estado das missoes','estado das minhas missoes','qual e o estado das missoes','mission status','list missions']);
export function localMissionStatusRequest(text){return STATUS.has(norm(text));}
export function localMissionStatus(items){
  if(!Array.isArray(items)||items.length>12||items.some(m=>!m||!['ready','running','paused','failed','completed','cancelled'].includes(m.state)||!Array.isArray(m.steps)||m.steps.length>16||
    m.steps.some(s=>!['pending','running','verified','failed','uncertain'].includes(s.state))))throw Error('local_mission_status_unavailable');
  const totals={ready:0,running:0,paused:0,failed:0,completed:0,cancelled:0};
  let uncertain=0;for(const m of items){totals[m.state]++;uncertain+=m.steps.filter(s=>s.state==='uncertain').length;}
  return 'Estado local das missões: '+items.length+' no histórico; '+totals.running+' em execução, '+totals.completed+' concluídas, '+totals.paused+' em pausa, '+totals.failed+' falhadas, '+totals.ready+' prontas e '+totals.cancelled+' canceladas. '+uncertain+' passos por confirmar. São checkpoints guardados, não uma nova verificação externa. Nenhuma acção foi repetida.';
}


const COGNITIVE_STATUS=new Set(['estado cognitivo','estado da memoria cognitiva','o que aprendeste com as missoes','cognitive status']);
export function localCognitiveStatusRequest(text){return COGNITIVE_STATUS.has(norm(text));}
export function localCognitiveStatus(snapshot){
 if(snapshot?.available!==true||snapshot.version!==1||snapshot.identity?.name!=='ALEC'||typeof snapshot.policy?.learn!=='boolean'||
   !Array.isArray(snapshot.lessons)||snapshot.lessons.length>8)throw Error('local_cognitive_status_unavailable');
 const counts={verified:0,failed:0,uncertain:0};
 for(const lesson of snapshot.lessons){
  for(const key of Object.keys(counts)){
   if(!Number.isSafeInteger(lesson?.[key])||lesson[key]<0||lesson[key]>128)throw Error('local_cognitive_status_unavailable');
   counts[key]+=lesson[key];
  }
 }
 const learning=snapshot.policy.learn?'activa':'desactivada';
 const availability=snapshot.sourceAvailability?.missions===true?'':' A fonte de missões está indisponível; não existem lições consultáveis.';
 const guidance=counts.uncertain?' Reconciliar efeitos incertos antes de repetir.':counts.failed?' Inspeccionar falhas e replanear antes de repetir.':'';
 return 'Identidade local: ALEC. Aprendizagem '+learning+'. Nas lições disponíveis: '+counts.verified+' verificações, '+counts.failed+' falhas e '+counts.uncertain+' efeitos incertos.'+availability+guidance+' Histórico local, não é prova do estado actual. Nenhuma acção executada.';
}

const AUTOHEAL_STATUS=new Set(['apresenta o estado real do auto-heal','apresenta o estado real do auto heal','qual e o estado real do auto-heal','qual e o estado real do auto heal','qual e o estado do auto-heal','qual e o estado do auto heal','estado do auto-heal','estado do auto heal','auto-heal status','auto heal status','o auto-heal esta a funcionar','o auto heal esta a funcionar','auto-heal esta a funcionar','auto heal esta a funcionar','o auto-heal funciona','o auto heal funciona','o auto-heal esta activo','o auto heal esta activo','o auto-heal esta ativo','o auto heal esta ativo']);
export function localAutoHealStatusRequest(text){return AUTOHEAL_STATUS.has(norm(text));}
export function localAutoHealStatus(s){
 const integrated=s?.scope==='approved_restricted_data_programs_and_javascript_modules';
 if((!integrated&&s?.scope!=='approved_restricted_data_programs')||s.generalCodeRepair!==false||typeof s.enabled!=='boolean'||
    !Number.isSafeInteger(s.configured)||s.configured<0||s.configured>16||!Number.isSafeInteger(s.active)||s.active<0||s.active>s.configured||
    !Number.isSafeInteger(s.unavailable)||s.unavailable<0||s.active+s.unavailable>s.configured)throw Error('local_autoheal_status_unavailable');
 const states={disabled:'desactivado',no_approved_contracts:'sem contratos autorizados',blocked:'bloqueado pelas verificações de segurança ou autorização',no_active_skills:'sem competências activas',budget_unavailable:'orçamento de manutenção indisponível',monitoring:'monitorização activa',not_started:'monitorização ainda não iniciada',initializing:'inicialização em curso',suspended:'manutenção suspensa após falhas repetidas',cooldown:'em espera entre tentativas'};
 if(!Object.hasOwn(states,s.state))throw Error('local_autoheal_status_unavailable');
 const gates=s.authorized===true&&s.auditAvailable===true&&s.sandboxIntegrity===true&&s.dispatchEnabled===true;
 const js=s.javascriptModules;
 let detail='';
 if(integrated){
  const moduleStates={active:'activo',initializing:'por inicializar',suspended:'suspenso após falhas repetidas',cooldown:'em espera entre tentativas',revoked:'revogado',blocked:'bloqueado',unavailable:'indisponível'};
  if(!js||!Number.isSafeInteger(js.configured)||js.configured<0||js.configured>16||
   !Number.isSafeInteger(js.active)||js.active<0||js.active>js.configured||
   !Number.isSafeInteger(js.unavailable)||js.unavailable<0||js.active+js.unavailable>js.configured||
   !Array.isArray(js.modules)||js.modules.length!==js.configured||!Object.hasOwn(states,js.state)||
   js.modules.some(m=>!m||typeof m.id!=='string'||!/^[a-z][a-z0-9_]{0,47}$/u.test(m.id)||!Object.hasOwn(moduleStates,m.state)||(m.state==='active'?!/^[a-f0-9]{64}$/u.test(m.digest):m.digest!==null))||
   new Set(js.modules.map(m=>m.id)).size!==js.configured||
   js.modules.filter(m=>m.state==='active').length!==js.active||
   js.modules.filter(m=>['blocked','unavailable','suspended'].includes(m.state)).length!==js.unavailable||
   (!gates&&js.active>0)||
   (js.state==='monitoring'&&(!gates||s.enabled!==true||js.monitor?.running!==true)))throw Error('local_autoheal_status_unavailable');
  const known=['mission_health','cognitive_health','skill_health','provider_error_policy'];
  detail=' Sandbox (integridade): '+(s.sandboxIntegrity===true?'verificada':'não confirmada')+'.'+
   ' Módulos JavaScript autorizados: '+js.configured+' configurados, '+js.active+' activos, '+js.unavailable+' indisponíveis. Estado: '+states[js.state]+'.'+
   known.flatMap(id=>{const m=js.modules.find(v=>v.id===id);return m?[id+': '+moduleStates[m.state]+'.']:[];}).join(' ').replace(/^(.+)/u,' $1')+
   (js.externalState==='rejected'?' Configuração externa rejeitada; mantêm-se apenas os módulos integrados.':'')+
   (Number.isSafeInteger(js.monitor?.pendingFaults)&&js.monitor.pendingFaults>=0?' Pedidos prioritários pendentes: '+js.monitor.pendingFaults+'.':'');
 }
 if(s.state==='monitoring'&&(!gates||s.enabled!==true||(!integrated||s.configured>0)&&(s.active===0||s.monitor?.running!==true)||integrated&&s.configured===0&&js.state!=='monitoring'))throw Error('local_autoheal_status_unavailable');
 const outcomes={healthy:'competência saudável',restored:'competência recuperada',inactive:'competência inactiva',blocked:'recuperação bloqueada',disabled_or_busy:'indisponível ou ocupado',cooldown_or_suspended:'em espera ou suspenso',budget_unavailable:'orçamento indisponível',budget_exhausted:'orçamento esgotado',audit_unavailable:'auditoria indisponível'};
 const reasons={no_verified_recovery:'não existe recuperação verificada',sandbox_unavailable:'sandbox indisponível',sandbox_busy:'sandbox ocupado',concurrent_change:'estado alterado durante a prova',authorization_revoked:'autorização revogada',verification_failed:'verificação falhou',recovery_evidence_conflict:'conflito com evidência anterior',ledger_integrity_failed:'integridade do registo falhou',version_limit:'limite de versões',copy_integrity_failed:'cópia corrompida',audit_event_rejected:'evento de auditoria rejeitado',unclassified_failure:'falha sem causa confirmada'};
 const last=s.monitor?.last?.status,lastFailure=s.monitor?.lastFailure?.reason;
 const jsonState=integrated&&s.configured===0?(s.enabled?'sem contratos autorizados':'desactivado'):states[s.state];
 return 'Auto-Heal de competências JSON: '+jsonState+'. '+s.configured+' contratos autorizados; '+s.active+' competências activas; '+s.unavailable+' indisponíveis.'+
 (Object.hasOwn(outcomes,last)?' Último ciclo: '+outcomes[last]+'.':' Ainda não existe resultado de manutenção consultável.')+
 (Object.hasOwn(reasons,lastFailure)?' Última falha registada: '+reasons[lastFailure]+'.':'')+
 (integrated?detail:Number.isSafeInteger(s.javascriptModules?.configured)&&Number.isSafeInteger(s.javascriptModules?.active)?' Módulos JavaScript autorizados: '+s.javascriptModules.configured+' configurados, '+s.javascriptModules.active+' activos. Estado: '+(Object.hasOwn(states,s.javascriptModules.state)?states[s.javascriptModules.state]:'indisponível')+'.'+(s.javascriptModules.externalState==='rejected'?' Configuração externa rejeitada; mantêm-se apenas os módulos integrados.':'')+(Number.isSafeInteger(s.javascriptModules.monitor?.pendingFaults)?' Falhas prioritárias pendentes: '+s.javascriptModules.monitor.pendingFaults+'.':''):'')+
 ' A reparação automática está limitada a módulos evolutivos autorizados; a reparação geral do código do ALEC não está implementada integralmente.';
}


// The shared native registry returns structured receipts; gg-agent's tool
// protocol accepts strings or a content-block envelope. Adapt only at the
// conversation-engine boundary, after the original authorization and audit.
export function adaptNormalToolResults(tools){
 if(!Array.isArray(tools))throw Error('normal_tool_registry_unavailable');
 return tools.map(tool=>({...tool,execute:async(...args)=>{
  const result=await tool.execute(...args);
  if(typeof result==='string')return result;
  if(!result||typeof result!=='object'||Array.isArray(result))throw Error('normal_tool_result_invalid');
  if(Object.hasOwn(result,'content')){
   if(!Array.isArray(result.content))throw Error('normal_tool_result_invalid');
   return result;
  }
  const proto=Object.getPrototypeOf(result);
  if(proto!==Object.prototype&&proto!==null)throw Error('normal_tool_result_invalid');
  const text=JSON.stringify(result);
  if(typeof text!=='string')throw Error('normal_tool_result_invalid');
  return {content:[{type:'text',text}],...(result.isError===true||result.ok===false||result.success===false||result.error?{isError:true}:{})};
 }}));
}
