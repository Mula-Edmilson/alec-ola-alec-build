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
  return Object.freeze({target:next.spec,source:current.spec,defaultSpec:defaultRoute.spec,sessionId,expires:now+MAX_AGE});
}
export function resolveProviderHandoff(ticket,{enabled,current,defaultRoute,chain,sessionId,available,limited,unsafe=false,now=Date.now()}){
  if(enabled!==true||unsafe||!ticket||ticket.sessionId!==sessionId||
    ticket.defaultSpec!==routeKey(defaultRoute)||!Number.isFinite(ticket.expires)||ticket.expires<=now||
    ![ticket.source,ticket.defaultSpec].includes(routeKey(current))||!Array.isArray(chain)||chain.length>3)return null;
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
