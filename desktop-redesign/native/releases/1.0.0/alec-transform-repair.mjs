// Bounded local repair for the restricted data language. No model or OS execution.
import { compileTransform, verifyTransform } from './alec-transform-runtime.mjs';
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

// One contract per tick; no model calls, network or arbitrary actions. Host opt-in only.
export function createTransformMaintenance({ store, enabled, canRun, audit = () => {}, intervalMs = 60000, clock=Date.now }) {
  if (!store || typeof enabled !== 'function' || typeof canRun !== 'function' ||
      typeof clock!=='function'||!Number.isSafeInteger(intervalMs) || intervalMs < 20 || intervalMs > 3600000) throw Error('transform_maintenance_host_required');
  let index = 0, timer = null, busy = false, current = null;
  const failures = new Map();
  const MAX_FAILURES=3;
  const eligible=key=>{const f=failures.get(key);return !f||(f.count<MAX_FAILURES&&clock()>=f.retryAt);};
  function tick() {
    if (busy || enabled() !== true || canRun() !== true) return {status:'disabled_or_busy'};
    if(!eligible('catalog'))return {status:'cooldown_or_suspended'};
    busy = true;
    const controller=new AbortController();current=controller;
    const guard=()=>current===controller&&!controller.signal.aborted&&enabled()===true&&canRun()===true;
    let id=null,asyncPending=false;
    const release=()=>{if(current===controller){current=null;busy=false;}};
    const finish=result=>{
      if(!guard())return {id,status:'disabled_or_busy'};
      failures.delete(id);
      if(result.status==='restored')audit({id,status:'restored',digest:result.digest,...(result.isolation?{isolation:result.isolation}:{})});
      return result;
    };
    const blocked=()=>{
      if(!guard())return {id,status:'disabled_or_busy'};
      const key=id??'catalog';
      const prior=failures.get(key),count=(prior?.count??0)+1;
      if(!prior&&failures.size>=17)return {id,status:'budget_exhausted'};
      failures.set(key,{count,retryAt:clock()+Math.max(60000,intervalMs)*2**Math.min(count-1,2)});
      audit({id,status:'blocked',attempt:count});
      if(count===MAX_FAILURES)audit({id,status:'suspended'});
      return {id,status:'blocked'};
    };
    try{
      const ids=store.list();
      if(!Array.isArray(ids)||ids.length>16||ids.some(id=>typeof id!=='string'||!/^[a-z][a-z0-9_]{0,47}$/u.test(id))||new Set(ids).size!==ids.length)throw Error('transform_maintenance_catalog_limit');
      failures.delete('catalog');
      if(!ids.length)return {status:'inactive'};
      for(let i=0;i<ids.length;i++){const next=ids[index++%ids.length];if(eligible(next)){id=next;break;}}
      if(id===null)return {status:'cooldown_or_suspended'};
      if(!guard())return {status:'disabled_or_busy'};
      const result=store.maintain(id,controller.signal,guard);
      if(result&&typeof result.then==='function'){
        asyncPending=true;
        return Promise.resolve(result).then(finish).catch(blocked).finally(release);
      }
      return finish(result);
    }catch{return blocked();}
    finally{if(!asyncPending)release();}
  }
  function start() {
    if (timer || enabled() !== true) return false;
    timer = setInterval(() => { try { Promise.resolve(tick()).catch(()=>{}); } catch {} }, intervalMs);
    timer.unref?.();
    return true;
  }
  function stop() { if (timer) clearInterval(timer); timer = null; current?.abort(); }
  return Object.freeze({tick,start,stop});
}
