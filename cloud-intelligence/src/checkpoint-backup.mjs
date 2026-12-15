// Trusted host adapter for encrypted mission and restricted Auto-Heal checkpoints.
// Snapshots are evidence, not executable plans, commands, or recovery authority.
import {createSnapshotBackup} from './memory-backup.mjs';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const digest=/^[0-9a-f]{64}$/;
const missionStates=['ready','running','paused','failed','completed','cancelled'];
const stepStates=['pending','running','verified','failed','uncertain'];
const healStates=['disabled','blocked','no_approved_contracts','budget_unavailable','suspended','cooldown','initializing','monitoring','not_started','no_active_skills'];
const moduleStates=['blocked','revoked','active','initializing','unavailable','suspended','cooldown'];
const int=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.slice().sort().join(',');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=()=>{throw Error('cloud_checkpoint_invalid');};
function missionRow(v){
 if(!v||typeof v.id!=='string'||!uuid.test(v.id)||!missionStates.includes(v.state)||!int(v.revision,2147483647)||v.revision<1||!int(v.updated)||!Array.isArray(v.steps)||v.steps.length>16||v.steps.length===0)fail();
 const counts=Object.fromEntries(stepStates.map(k=>[k,0]));
 for(const s of v.steps){if(!s||!stepStates.includes(s.state))fail();counts[s.state]++;}
 return {id:v.id.toLowerCase(),revision:v.revision,updated:v.updated,state:v.state,counts};
}
export function selectMissionCheckpoint(missions){
 if(!Array.isArray(missions)||missions.length>12)fail();
 const entries=missions.map(missionRow).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(entries.map(e=>e.id)).size!==entries.length)fail();
 return {payload:{version:1,kind:'mission',entries},expiresAt:null};
}
function moduleRow(v){
 if(!v||!moduleStates.includes(v.state))fail();
 if(v.state==='active'&&(typeof v.digest!=='string'||!digest.test(v.digest)))fail();
 return {state:v.state,digest:v.state==='active'?v.digest:null};
}
export function selectHealCheckpoint(v){
 if(!v||v.scope!=='approved_restricted_data_programs_and_javascript_modules'||v.generalCodeRepair!==false||!healStates.includes(v.state)||!['enabled','authorized','auditAvailable','sandboxIntegrity','dispatchEnabled'].every(k=>typeof v[k]==='boolean')||!['configured','active','unavailable'].every(k=>int(v[k],128))||v.active>v.configured||v.unavailable>v.configured||!Array.isArray(v.javascriptModules?.modules)||v.javascriptModules.modules.length>128)fail();
 const modules=v.javascriptModules.modules.map(moduleRow).sort((a,b)=>(a.state+String(a.digest)).localeCompare(b.state+String(b.digest)));
 return {payload:{version:1,kind:'heal',state:v.state,enabled:v.enabled,authorized:v.authorized,auditAvailable:v.auditAvailable,sandboxIntegrity:v.sandboxIntegrity,dispatchEnabled:v.dispatchEnabled,configured:v.configured,active:v.active,unavailable:v.unavailable,modules},expiresAt:null};
}
export function validateCheckpoint(kind,p,expiresAt){
 if(expiresAt!==null||p?.version!==1||p.kind!==kind)fail();
 if(kind==='mission'){
  if(!exact(p,['version','kind','entries'])||!Array.isArray(p.entries)||p.entries.length>12)fail();
  const reconstructed=p.entries.map(e=>{
   if(!exact(e,['id','revision','updated','state','counts'])||!exact(e.counts,stepStates)||!stepStates.every(k=>int(e.counts[k],16)))fail();
   const steps=stepStates.flatMap(state=>Array.from({length:e.counts[state]},()=>({state})));
   return {...e,steps};
  });
  if(!same(selectMissionCheckpoint(reconstructed).payload,p))fail();
 }else if(kind==='heal'){
  if(!exact(p,['version','kind','state','enabled','authorized','auditAvailable','sandboxIntegrity','dispatchEnabled','configured','active','unavailable','modules'])||!Array.isArray(p.modules)||p.modules.some(v=>!exact(v,['state','digest'])))fail();
  if(!same(selectHealCheckpoint({...p,scope:'approved_restricted_data_programs_and_javascript_modules',generalCodeRepair:false,javascriptModules:{modules:p.modules}}).payload,p))fail();
 }else fail();
 return true;
}
export function createCheckpointBackup({kind,...options}={}){
 if(!['mission','heal'].includes(kind))fail();
 return createSnapshotBackup({...options,kind,select:kind==='mission'?selectMissionCheckpoint:selectHealCheckpoint,validate:(p,e)=>validateCheckpoint(kind,p,e),isEmpty:p=>kind==='mission'&&p.entries.length===0});
}
// Compare only; never dispatch, import a command, or assume a remote state is current.
export function compareCheckpoint(kind,remote,local){
 validateCheckpoint(kind,remote,null);
 const current=(kind==='mission'?selectMissionCheckpoint(local):selectHealCheckpoint(local)).payload;
 return {status:same(remote,current)?'matches_local':'review_required',resumeAuthorized:false};
}
