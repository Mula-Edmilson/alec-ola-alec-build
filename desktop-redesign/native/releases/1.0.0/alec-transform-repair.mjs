// Bounded local repair for the restricted data language. No model or OS execution.
import { compileTransform, verifyTransform } from './alec-transform-runtime.mjs';
import { randomUUID } from 'node:crypto';
import { closeSync,fsyncSync,fstatSync,lstatSync,mkdirSync,openSync,readSync,renameSync,rmSync,rmdirSync,writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const UNARY = ['trim','upper','lower','number'];
const MAX_ATTEMPTS = 48;
function passes(source, fixtures) {
  try { verifyTransform(source, fixtures); return true; } catch { return false; }
}
function* variants(node) {
  for (const op of UNARY) {
    if (op !== node.op) yield {op,arg:node};
    if (UNARY.includes(node.op) && op !== node.op) yield {...node,op};
  }
  if (UNARY.includes(node.op)) yield node.arg;
  for (const key of ['arg','left','right','when','yes','no']) {
    if (!node[key]) continue;
    for (const value of variants(node[key])) yield {...node,[key]:value};
  }
  if (Array.isArray(node.args)) {
    for (let i=0;i<node.args.length;i++) for (const value of variants(node.args[i])) {
      yield {...node,args:node.args.map((arg,j)=>i===j?value:arg)};
    }
  }
}
export function repairTransform(source, gate, trial) {
  // Reject invalid syntax/unknown operations before searching; never repair an escape attempt.
  compileTransform(source);
  if (!Array.isArray(gate) || !Array.isArray(trial) || gate.length<2 || trial.length<2 || gate.length+trial.length>8) throw Error('transform_independent_fixtures_required');
  const independent=[...gate,...trial];
  if (passes(source,gate)) {
    if (!passes(source,independent)) throw Error('transform_repair_trial_rejected');
    return {source,attempts:0,changed:false};
  }
  const original=JSON.parse(source), seen=new Set([source]);
  let attempts=0;
  // Search one structural edit only; held-out trial is tested once, not optimized against.
  for (let i=0;i<original.columns.length;i++) {
    for (const expr of variants(original.columns[i].expr)) {
      const candidate=JSON.stringify({...original,columns:original.columns.map((col,j)=>j===i?{...col,expr}:col)});
      if (seen.has(candidate)) continue;
      if (attempts>=MAX_ATTEMPTS) throw Error('transform_repair_budget_exhausted');
      seen.add(candidate);attempts++;
      if (!passes(candidate,gate)) continue;
      if (!passes(candidate,independent)) throw Error('transform_repair_trial_rejected');
      return {source:candidate,attempts,changed:true};
    }
  }
  throw Error('transform_repair_not_found');
}

// Host-owned retry budget. Reservation is committed before a recovery call.
// The cooperative writer lock spans the async proof; abrupt host termination
// leaves a lock requiring explicit review, never automatic stale-lock deletion.
const MAINTENANCE_ID=/^[a-z][a-z0-9_]{0,47}$/u;
const CATALOG_KEY='@catalog';
const LIMIT=8192,MAX_FAILURES=3;
function createMaintenanceBudget(file){
 let seen=false;
 const lock=file+'.writer-lock';
 const invalid=()=>{throw Error('transform_maintenance_budget_unavailable');};
 function load(){
  let stat;
  try{stat=lstatSync(file);}catch(e){if(e.code==='ENOENT'&&!seen)return new Map();throw e;}
  if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>LIMIT)invalid();
  const fd=openSync(file,'r');let data;
  try{
   const current=fstatSync(fd);
   if(!current.isFile()||current.nlink!==1||current.size!==stat.size||current.ino!==stat.ino||current.dev!==stat.dev)invalid();
   const bytes=Buffer.alloc(LIMIT+1);let n=0;
   while(n<bytes.length){const count=readSync(fd,bytes,n,bytes.length-n,null);if(!count)break;n+=count;}
   if(n!==stat.size||n>LIMIT)invalid();
   const raw=bytes.subarray(0,n),text=raw.toString('utf8');
   if(!Buffer.from(text,'utf8').equals(raw))invalid();
   data=JSON.parse(text);
  }finally{closeSync(fd);}
  seen=true;
  const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
  if(!exact(data,['version','entries'])||data.version!==1||!Array.isArray(data.entries)||data.entries.length>17)invalid();
  const map=new Map();
  for(const row of data.entries){
   if(!exact(row,['key','count','retryAt'])||typeof row.key!=='string'||(row.key!==CATALOG_KEY&&!MAINTENANCE_ID.test(row.key))||map.has(row.key)||
      !Number.isSafeInteger(row.count)||row.count<1||row.count>MAX_FAILURES||!Number.isSafeInteger(row.retryAt)||row.retryAt<0)invalid();
   map.set(row.key,{count:row.count,retryAt:row.retryAt});
  }
  return map;
 }
 function acquire(){
  mkdirSync(dirname(file),{recursive:true,mode:0o700});mkdirSync(lock,{mode:0o700});
  let map;
  try{map=load();}catch(e){rmdirSync(lock);throw e;}
  return {map,save(){
   const data=JSON.stringify({version:1,entries:[...map].map(([key,row])=>({key,...row}))});
   if(Buffer.byteLength(data)>LIMIT)invalid();
   const temp=file+'.'+randomUUID()+'.tmp';let fd,renamed=false;
   try{
    fd=openSync(temp,'wx',0o600);writeFileSync(fd,data,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;
    renameSync(temp,file);renamed=true;seen=true;
   }finally{if(fd!==undefined)closeSync(fd);if(!renamed)rmSync(temp,{force:true});}
  },release(){rmdirSync(lock);}};
 }
 return {acquire,snapshot:load};
}

// Default-on only for host-approved contracts; explicit disable or invalid
// configuration fails closed. No new permissions or contracts are inferred.
export function transformMaintenanceEnabled(value){
 return value===undefined||value==='1';
}
// One contract per tick; no model calls, network or arbitrary actions.
export function createTransformMaintenance({ store, enabled, canRun, audit = () => {}, auditAttempt=()=>{}, intervalMs = 60000, clock=Date.now, budgetFile=null }) {
  if (!store || typeof enabled !== 'function' || typeof canRun !== 'function' || typeof auditAttempt!=='function'||
      (budgetFile!==null&&(typeof budgetFile!=='string'||!budgetFile))||
      typeof clock!=='function'||!Number.isSafeInteger(intervalMs) || intervalMs < 20 || intervalMs > 3600000) throw Error('transform_maintenance_host_required');
  let index = 0, timer = null, wake = null, busy = false, current = null, budgetBlocked=false;
  const priority=new Set();
  let last=null,lastFailure=null,lastRecovery=null;
  const memory=new Map(),disk=budgetFile?createMaintenanceBudget(budgetFile):null;
  function runTick(priorityOnly=false) {
    if (busy || enabled() !== true || canRun() !== true) return {status:'disabled_or_busy'};
    if(budgetBlocked)return {status:'budget_unavailable'};
    let lease;
    try{lease=disk?disk.acquire():{map:memory,save(){},release(){}};}
    catch{return {status:'budget_unavailable'};}
    const failures=lease.map;
    const eligible=key=>{const f=failures.get(key);return !f||(f.count<MAX_FAILURES&&clock()>=f.retryAt);};
    const releaseBudget=()=>{try{lease.release();}catch{budgetBlocked=true;}};
    if(!eligible(CATALOG_KEY)){releaseBudget();return {status:'cooldown_or_suspended'};}
    busy = true;
    const controller=new AbortController();current=controller;
    const guard=()=>current===controller&&!controller.signal.aborted&&enabled()===true&&canRun()===true&&!budgetBlocked;
    let id=null,asyncPending=false,reserved=null,started=false,ended=false;
    const correlation=randomUUID();
    const release=()=>{if(current===controller){current=null;busy=false;releaseBudget();}};
    const persist=()=>{try{lease.save();}catch{budgetBlocked=true;throw Error('transform_maintenance_budget_unavailable');}};
    const reserve=key=>{
      const prior=failures.get(key),count=(prior?.count??0)+1;
      if(count>MAX_FAILURES||(!prior&&failures.size>=17))return null;
      const retryAt=clock()+Math.max(60000,intervalMs)*2**Math.min(count-1,2);
      if(!Number.isSafeInteger(retryAt)||retryAt<0){budgetBlocked=true;throw Error('transform_maintenance_budget_unavailable');}
      const entry={count,retryAt};
      failures.set(key,entry);persist();return entry;
    };
    const record=outcome=>auditAttempt({action:'maintenance',resource:id,correlation,outcome});
    const end=outcome=>{if(started&&!ended){record(outcome);ended=true;}};
    const finish=result=>{
      if(!guard()){end('failed_or_uncertain');return {id,status:'disabled_or_busy'};}
      if(!result||!['healthy','restored','inactive'].includes(result.status)||result.id!==id)throw Error('transform_maintenance_unverified');
      end('completed');
      // Export bounded diagnostic evidence, not source, user data or errors.
      const recovery=result.status==='restored'?{
        id,status:'restored',digest:result.digest,
        ...(result.isolation?{isolation:result.isolation}:{}),
        ...( ['source_integrity','output_mismatch','execution_failed','observed_output_mismatch'].includes(result.reason)?{reason:result.reason}:{}),
        method:result.rolledBack===true?'rollback':result.restoredBaseline===true?'approved_baseline':result.generated===true||result.regenerated===true?'generated_patch':'verified_restore'
      }:null;
      if(recovery)audit(recovery);
      failures.delete(id);persist();
      if(recovery)lastRecovery={...recovery,at:clock()};
      return result;
    };
    // Only fixed diagnostic codes are exposed: arbitrary errors may contain
    // source, file paths, credentials or provider responses.
    const blocked=error=>{
      const codes={
        transform_no_verified_recovery:'no_verified_recovery',
        transform_sandbox_unavailable_or_failed:'sandbox_unavailable',
        transform_sandbox_busy:'sandbox_busy',
        transform_sandbox_stale_state:'concurrent_change',
        transform_not_authorized:'authorization_revoked',
        transform_recovery_not_authorized:'authorization_revoked',
        transform_recovery_not_verified:'verification_failed',
        transform_recovery_evidence_exists:'recovery_evidence_conflict',
        evolution_state_integrity_failed:'ledger_integrity_failed',
        transform_version_limit:'version_limit',
        transform_recovery_copy_invalid:'copy_integrity_failed',
        security_audit_invalid_event:'audit_event_rejected',
        js_repair_no_verified_patch:'no_verified_recovery',
        js_repair_stale_state:'concurrent_change',
        js_repair_not_authorized:'authorization_revoked',
        js_repair_invalid_proof:'verification_failed',
        js_repair_state_invalid:'ledger_integrity_failed',
        js_repair_version_limit:'version_limit',
        js_repair_evidence_conflict:'recovery_evidence_conflict',
        js_repair_backup_corrupt:'copy_integrity_failed',
        js_repair_state_missing:'ledger_integrity_failed',
        js_repair_execution_failed:'verification_failed',
        js_repair_mission_result_unverified:'verification_failed',
        js_repair_cognitive_result_unverified:'verification_failed',
        js_repair_skill_result_unverified:'verification_failed',
        js_repair_provider_error_policy_result_unverified:'verification_failed',
        js_repair_writer_busy_or_interrupted:'concurrent_change'
      };
      const reason=Object.hasOwn(codes,error?.message)?codes[error.message]:'unclassified_failure';
      lastFailure={id,reason,at:clock()};
      if(budgetBlocked)return {id,status:'budget_unavailable'};
      try{end('failed_or_uncertain');}catch{return {id,status:'audit_unavailable'};}
      if(!guard())return {id,status:'disabled_or_busy'};
      const key=id??CATALOG_KEY;
      let entry=reserved;
      try{if(!entry)entry=reserve(key);}catch{return {id,status:'budget_unavailable'};}
      if(!entry)return {id,status:'budget_exhausted'};
      audit({id,status:'blocked',attempt:entry.count,reason});
      if(entry.count===MAX_FAILURES)audit({id,status:'suspended',reason});
      return {id,status:'blocked',reason};
    };
    try{
      const ids=store.list();
      if(!Array.isArray(ids)||ids.length>16||ids.some(id=>typeof id!=='string'||!MAINTENANCE_ID.test(id))||new Set(ids).size!==ids.length)throw Error('transform_maintenance_catalog_limit');
      if(failures.delete(CATALOG_KEY))persist();
      if(!ids.length)return {status:'inactive'};
      // Prioritize faults without resetting a persisted retry budget.
      for(const key of priority){if(!ids.includes(key))priority.delete(key);else if(id===null&&eligible(key)){id=key;priority.delete(key);}}
      if(id===null&&!priorityOnly)for(let i=0;i<ids.length;i++){const next=ids[index++%ids.length];if(eligible(next)){id=next;break;}}
      if(id===null)return {status:'cooldown_or_suspended'};
      if(!guard())return {status:'disabled_or_busy'};
      reserved=reserve(id);
      if(!reserved)return {id,status:'budget_exhausted'};
      record('started');started=true;
      if(!guard()){end('failed_or_uncertain');return {id,status:'disabled_or_busy'};}
      const result=store.maintain(id,controller.signal,guard);
      if(result&&typeof result.then==='function'){
        asyncPending=true;
        return Promise.resolve(result).then(finish).catch(blocked).finally(release);
      }
      return finish(result);
    }catch(error){return blocked(error);}
    finally{if(!asyncPending)release();}
  }
  // Drain already queued work one contract at a time, without bypassing the
  // persisted retry budget. A blocked/cooling queue does not self-reschedule.
  function scheduleWake(){
    if(!timer||busy||wake!==null||!priority.size)return;
    wake=setTimeout(()=>{wake=null;if(!timer)return;try{Promise.resolve(tick(true)).catch(()=>{});}catch{}},250);
    wake.unref?.();
  }
  function tick(priorityOnly=false){
    const result=runTick(priorityOnly===true);
    const observe=value=>{
      last={status:value.status,id:value.id??null,at:clock()};
      if(value.id&&['healthy','restored','inactive','blocked'].includes(value.status))scheduleWake();
      return value;
    };
    return result&&typeof result.then==='function'?result.then(observe):observe(result);
  }
  function status(){
    let retryBudget=null;
    try{retryBudget=[...(disk?disk.snapshot():memory)].map(([id,row])=>({id,count:row.count,retryAt:row.retryAt,state:row.count>=MAX_FAILURES?'suspended':clock()<row.retryAt?'cooldown':'eligible'}));}catch{}
    return {enabled:enabled()===true,running:timer!==null,busy,budgetBlocked:budgetBlocked||retryBudget===null,retryBudget,pendingFaults:priority.size,last:last?{...last}:null,lastFailure:lastFailure?{...lastFailure}:null,lastRecovery:lastRecovery?{...lastRecovery}:null};
  }
  function start() {
    if (timer || enabled() !== true) return false;
    timer = setInterval(() => { try { Promise.resolve(tick()).catch(()=>{}); } catch {} }, intervalMs);
    timer.unref?.();
    return true;
  }
  function request(id){
    if(typeof id!=='string'||!MAINTENANCE_ID.test(id)||enabled()!==true||(!priority.has(id)&&priority.size>=16))return false;
    priority.add(id);
    scheduleWake();
    return true;
  }
  // Local approval and a fresh isolated proof are required to rearm;
  // neither a restart nor a fault notification can reset the budget.
  async function rearm(id,signal,authorize){
    const allowed=()=>enabled()===true&&canRun()===true&&!budgetBlocked&&typeof authorize==='function'&&authorize(id)===true&&!signal?.aborted;
    if(typeof id!=='string'||!MAINTENANCE_ID.test(id)||busy||!allowed())throw Error('transform_maintenance_rearm_not_authorized');
    let lease;
    try{lease=disk?disk.acquire():{map:memory,save(){},release(){}};}catch{throw Error('transform_maintenance_budget_unavailable');}
    busy=true;const controller=new AbortController();current=controller;
    const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
    const guard=()=>current===controller&&!controller.signal.aborted&&allowed();
    const correlation=randomUUID();
    const record=outcome=>auditAttempt({action:'maintenance',resource:id,correlation,outcome});
    let started=false,completed=false;
    try{
      const prior=lease.map.get(id);
      if(!prior||!store.list().includes(id)||!guard())throw Error('transform_maintenance_rearm_not_authorized');
      record('requested');record('started');started=true;
      if(!guard())throw Error('transform_maintenance_rearm_not_authorized');
      const result=await store.maintain(id,controller.signal,guard);
      if(!guard()||result?.id!==id||!['healthy','restored'].includes(result.status)||typeof result.digest!=='string'||!/^[a-f0-9]{64}$/u.test(result.digest))
        throw Error('transform_maintenance_rearm_unverified');
      record('completed');completed=true;
      if(!guard())throw Error('transform_maintenance_rearm_not_authorized');
      audit({id,status:'rearmed',previousAttempts:prior.count,digest:result.digest});
      if(!guard())throw Error('transform_maintenance_rearm_not_authorized');
      lease.map.delete(id);
      try{lease.save();}catch{budgetBlocked=true;throw Error('transform_maintenance_budget_unavailable');}
      priority.delete(id);last={id,status:'rearmed',at:clock()};
      return {...result,maintenanceRearmed:true,previousAttempts:prior.count};
    }catch(error){
      if(started&&!completed)record('failed_or_uncertain');
      throw error;
    }finally{
      signal?.removeEventListener('abort',abort);
      current=null;busy=false;
      try{lease.release();}catch{budgetBlocked=true;}
      scheduleWake();
    }
  }
  function stop() { if (timer) clearInterval(timer); if(wake!==null)clearTimeout(wake);wake=null;timer=null;priority.clear();current?.abort(); }
  return Object.freeze({tick,start,stop,status,request,rearm});
}
