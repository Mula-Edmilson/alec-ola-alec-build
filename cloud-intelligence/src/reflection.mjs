// Local cognitive reflection over the existing authoritative ALEC snapshots.
// Suggestions are advisory data only. No model, network, command or storage side effects.
const id=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/u;
const op=/^[a-z][a-z0-9_]{0,63}$/u;
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const DAY=86400000;
function count(x){return integer(x)&&x<=10000;}
function identifier(x){return typeof x==='string'&&id.test(x);}
function build({memory,cognitive,missions,now}){
 const items=[];
 if(memory&&!memory.problem&&Array.isArray(memory.entries)&&memory.entries.length<=1000&&Array.isArray(memory.conflictIds)){
  // Consume only conflicts already identified by the authoritative memory store.
  // A conflict is not a determination that either claim is false.
  const conflicts=new Set(memory.conflictIds.filter(identifier));
  const refs=[...new Set(memory.entries.filter(e=>e?.status==='approved'&&identifier(e.id)&&conflicts.has(e.id)&&
    (e.expiresAt==null||(integer(e.expiresAt)&&e.expiresAt>now))).map(e=>e.id))].sort();
  if(refs.length>1)items.push({key:'memory-conflicts',type:'memory_review',priority:3,refs:refs.slice(0,20),
   message:'Há memórias em conflito. Vale a pena confirmar qual continua válida.',classification:'authoritative_conflict_signal'});
 }
 if(cognitive?.available===true&&cognitive.policy?.learn===true&&cognitive.sourceAvailability?.missions===true&&Array.isArray(cognitive.lessons)){
  for(const v of cognitive.lessons.slice(0,8)){
   if(!v||!op.test(v.operation)||!count(v.failed)||!count(v.uncertain)||!count(v.verified))continue;
   if(v.uncertain>0)items.push({key:'uncertain:'+v.operation,type:'verify_effect',priority:4,refs:[],
    message:'Existem efeitos operacionais por confirmar. Verifica o estado antes de repetir.',classification:'observed_operational_pattern',operation:v.operation,count:v.uncertain});
   else if(v.failed>=2)items.push({key:'failure:'+v.operation,type:'diagnose_pattern',priority:2,refs:[],
    message:'Uma operação apresentou falhas repetidas. Sugiro investigar a causa antes de uma nova tentativa.',classification:'observed_operational_pattern',operation:v.operation,count:v.failed});
  }
 }
 if(Array.isArray(missions)&&missions.length<=100){
  for(const m of missions){
   if(!m||!identifier(m.id)||!integer(m.updated)||m.updated>now||now-m.updated<DAY||
      !['paused','review','needs_review'].includes(m.state))continue;
   items.push({key:'mission:'+m.id,type:'review_mission',priority:1,refs:[m.id],
    message:'Uma missão aguarda revisão ou retoma. Posso ajudar a verificar o próximo passo.',classification:'observed_mission_state'});
  }
 }
 const unique=new Map();
 for(const item of items)if(!unique.has(item.key))unique.set(item.key,item);
 return [...unique.values()].sort((a,b)=>b.priority-a.priority||a.key.localeCompare(b.key)).slice(0,32);
}
export function reflectAuthorized({memory,cognitive,missions,now=Date.now(),authorize=()=>false}={}){
 if(!integer(now)||authorize({action:'reflect'})!==true)return {available:false,items:[]};
 const items=build({memory,cognitive,missions,now});
 if(authorize({action:'reflect'})!==true)return {available:false,items:[]};
 return {available:true,items};
}
// Persistence is a host dependency. Store only delivery keys/timestamps, not text.
// Call markDelivered only after the host has actually displayed/spoken the suggestion.
export function createProactiveEngine({authorize=()=>false,readState,writeState,clock=Date.now,cooldownMs=DAY,maxPerDay=3}={}){
 if(typeof readState!=='function'||typeof writeState!=='function'||!integer(cooldownMs)||cooldownMs<3600000||
    !integer(maxPerDay)||maxPerDay<1||maxPerDay>10)throw Error('invalid_proactive_configuration');
 function state(now){
  const s=readState();
  if(!s||s.version!==1||!Array.isArray(s.deliveries)||s.deliveries.length>128||
    s.deliveries.some(d=>!d||typeof d.key!=='string'||d.key.length>112||!integer(d.at)||d.at>now)||
    new Set(s.deliveries.map(d=>d.key)).size!==s.deliveries.length)throw Error('invalid_proactive_state');
  return s.deliveries.filter(d=>now-d.at<Math.max(cooldownMs,DAY));
 }
 let offered=new Map();
 return Object.freeze({
  next(sources){
   offered.clear();
   const now=clock();
   if(!integer(now)||authorize({action:'proactive'})!==true)return {available:false,items:[]};
   const reflection=reflectAuthorized({...sources,now,authorize});
   if(!reflection.available)return {available:false,items:[]};
   const history=state(now),remaining=Math.max(0,maxPerDay-history.filter(d=>now-d.at<DAY).length);
   const items=reflection.items.filter(x=>!history.some(d=>d.key===x.key&&now-d.at<cooldownMs)).slice(0,Math.min(remaining,1));
   if(authorize({action:'proactive'})!==true)return {available:false,items:[]};
   offered=new Map(items.map(x=>[x.key,now]));
   return {available:true,items};
  },
  markDelivered(key){
   const now=clock(),at=offered.get(key);
   if(!integer(now)||at===undefined||now<at||now-at>300000||authorize({action:'proactive'})!==true)return false;
   const history=state(now);
   if(history.filter(d=>now-d.at<DAY).length>=maxPerDay||history.some(d=>d.key===key&&now-d.at<cooldownMs))return false;
   if(authorize({action:'proactive'})!==true)return false;
   const next={version:1,deliveries:[{key,at:now},...history.filter(d=>d.key!==key)].slice(0,128)};
   if(writeState(next)!==true)throw Error('proactive_delivery_unverified');
   offered.delete(key);
   return true;
  }
 });
}
