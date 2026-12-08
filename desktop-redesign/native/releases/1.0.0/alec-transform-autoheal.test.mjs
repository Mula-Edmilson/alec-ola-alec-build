import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTransformSkills} from './alec-transform-skills.mjs';
import {createTransformMaintenance,transformMaintenanceEnabled} from './alec-transform-repair.mjs';
import {createEvolutionActivationState} from './alec-evolution-activation-state.mjs';
import {compileTransform} from './alec-transform-runtime.mjs';
import {createSecurityJournal} from './alec-security-journal.mjs';
const example=(n,y)=>({input:JSON.stringify([{name:n}]),expected:JSON.stringify([{name:y}])});
const spec={id:'clean',gate:[example(' a ','A'),example(' b ','B')],trial:[example(' c ','C'),example(' d ','D')]};
const program=expr=>JSON.stringify({version:1,columns:[{name:'name',expr}]});
const field={op:'field',name:'name'},a=program({op:'upper',arg:{op:'trim',arg:field}}),b=program({op:'trim',arg:{op:'upper',arg:field}});
const receipt=(source,inputs)=>{const p=compileTransform(source);return {digest:p.digest,outputs:inputs.map(i=>p.run(i))};};
async function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'alec-isolated-heal-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  let allowed=true,behavior=async(source,inputs)=>receipt(source,inputs);
  const calls=[],events=[];
  const store=createTransformSkills({root,getContracts:()=>[spec],authorize:()=>allowed,audit:e=>events.push(e),sandbox:{async verify(source,inputs,signal){calls.push({source,inputs});return behavior(source,inputs,signal);}}});
  const av=await store.activate('clean',a),bv=await store.activate('clean',b);
  const corrupt=()=>writeFileSync(join(root,'clean',bv.digest+'.json'),'corrupt');
  return {root,store,av,bv,calls,events,corrupt,behavior:v=>behavior=v,allow:v=>allowed=v};
}
test('rollback waits for independent sandbox proof, then persists; sandbox failure leaves faulty pointer untouched',async t=>{
  const f=await fixture(t);f.corrupt();const before=f.store.inspect('clean');
  f.behavior(async()=>{throw Error('sandbox offline');});
  await assert.rejects(f.store.maintain('clean'),/sandbox offline/);
  assert.deepEqual(f.store.inspect('clean'),before);
  f.behavior(async(source,inputs)=>receipt(source,inputs));
  const result=await f.store.maintain('clean');
  assert.equal(result.status,'restored');assert.equal(result.isolation,'windows_appcontainer');
  assert.equal(f.calls.at(-1).source,a);assert.deepEqual(f.calls.at(-1).inputs,[...spec.gate,...spec.trial].map(x=>x.input));
  assert.equal(f.store.inspect('clean').active.digest,f.av.digest);
  assert.equal((await f.store.run('clean','[{"name":" E "}]')).output,'[{"name":"E"}]');
});
test('user run cannot restore corrupted version if maintain permission or sandbox is unavailable',async t=>{
  const f=await fixture(t);f.corrupt();const before=f.store.inspect('clean');
  f.behavior(async()=>{throw Error('sandbox offline');});
  await assert.rejects(f.store.run('clean','[]'),/sandbox offline/);
  assert.deepEqual(f.store.inspect('clean'),before);
  const denied=createTransformSkills({root:f.root,getContracts:()=>[spec],authorize:(_id,action)=>action!=='maintain',sandbox:{verify:async()=>{throw Error('unexpected execution');}}});
  await assert.rejects(denied.run('clean','[]'),/not_authorized/);
  assert.deepEqual(denied.inspect('clean'),before);
});
test('interrupted trial plus corrupt active restores only the previously verified version',async t=>{
  const f=await fixture(t);
  // Construct an interrupted ledger transition using the real ledger API.
  // The pending candidate must never be run, including during recovery.
  const ledger=createEvolutionActivationState({file:join(f.root,'clean','activation.json'),verifyVersion:()=>true,verifyTrial:()=>true});
  ledger.begin({id:'clean',digest:'c'.repeat(64)});
  f.corrupt();const before=f.store.inspect('clean');assert.ok(before.pending);
  const result=await f.store.maintain('clean');
  assert.equal(result.digest,f.av.digest);assert.equal(f.store.inspect('clean').pending,null);
  assert.equal(f.calls.at(-1).source,a);
});
test('maintenance holds the async lock and cannot publish a recovery after stop or revocation',async t=>{
  const f=await fixture(t);f.corrupt();const before=f.store.inspect('clean');
  let release,entered;
  const started=new Promise(r=>entered=r),wait=new Promise(r=>release=r);
  f.behavior(async(source,inputs)=>{entered();await wait;return receipt(source,inputs);});
  const monitor=createTransformMaintenance({store:f.store,enabled:()=>true,canRun:()=>true});
  const work=monitor.tick();await started;
  assert.equal(monitor.tick().status,'disabled_or_busy');
  monitor.stop();release();
  assert.equal((await work).status,'disabled_or_busy');
  assert.deepEqual(f.store.inspect('clean'),before);
  let finish,ready;
  const pending=new Promise(r=>finish=r),begin=new Promise(r=>ready=r);
  f.behavior(async(source,inputs)=>{ready();await pending;return receipt(source,inputs);});
  const recovery=f.store.maintain('clean');await begin;
  f.store.disable('clean');finish();await assert.rejects(recovery,/stale_state/);
  assert.equal(f.store.inspect('clean').active,null);
});
test('normal isolated activation cannot survive revocation of a not-yet-active skill',async t=>{
  const root=mkdtempSync(join(tmpdir(),'alec-isolated-revoke-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  let release,entered;const started=new Promise(r=>entered=r),wait=new Promise(r=>release=r);
  const s=createTransformSkills({root,getContracts:()=>[spec],authorize:()=>true,sandbox:{async verify(source,inputs){entered();await wait;return receipt(source,inputs);}}});
  const pending=s.activate('clean',a);await started;s.disable('clean');release();
  await assert.rejects(pending,/stale_state/);assert.equal(s.inspect('clean').active,null);
});


test('proactive maintenance limits repeated blocked recovery and still serves another contract',async()=>{
 let now=1000,calls=[],events=[];
 const monitor=createTransformMaintenance({store:{list:()=>['faulty','healthy'],maintain:async id=>{
  calls.push(id);if(id==='faulty')throw Error('unavailable sandbox');return {id,status:'healthy'};
 }},enabled:()=>true,canRun:()=>true,clock:()=>now,audit:e=>events.push(e)});
 assert.equal((await monitor.tick()).status,'blocked');
 for(let i=0;i<4;i++)assert.equal((await monitor.tick()).status,'healthy');
 assert.equal(calls.filter(x=>x==='faulty').length,1);
 now+=60000;
 for(let i=0;i<2;i++)await monitor.tick();
 now+=120000;
 for(let i=0;i<2;i++)await monitor.tick();
 now+=3600000;
 for(let i=0;i<6;i++)assert.equal((await monitor.tick()).status,'healthy');
 assert.equal(calls.filter(x=>x==='faulty').length,3);
 assert.equal(events.filter(e=>e.status==='suspended').length,1);
 monitor.stop();
});


test('persistent maintenance charges each attempt before dispatch and retains suspension across restarts',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-maint-budget-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const budgetFile=join(root,'budget.json');let now=1000,calls=0;const events=[];
 const open=()=>createTransformMaintenance({budgetFile,clock:()=>now,enabled:()=>true,canRun:()=>true,auditAttempt:e=>events.push(e),
  store:{list:()=>['faulty'],maintain:async()=>{
   calls++;const saved=JSON.parse(readFileSync(budgetFile,'utf8'));
   assert.equal(saved.entries[0].count,calls);assert.equal(events.at(-1).outcome,'started');
   throw Error('sandbox offline');
  }}});
 assert.equal((await open().tick()).status,'blocked');
 assert.equal((await open().tick()).status,'cooldown_or_suspended');
 now+=60000;assert.equal((await open().tick()).status,'blocked');
 now+=120000;assert.equal((await open().tick()).status,'blocked');
 now+=3600000;assert.equal((await open().tick()).status,'cooldown_or_suspended');
 const saved=open().status().retryBudget;
 assert.deepEqual(saved.map(({id,count,state})=>({id,count,state})),[{id:'faulty',count:3,state:'suspended'}]);
 assert.equal(calls,3);
 assert.deepEqual(events.map(e=>e.outcome),Array(3).fill(['started','failed_or_uncertain']).flat());
 for(let i=0;i<events.length;i+=2)assert.equal(events[i].correlation,events[i+1].correlation);
});
test('persistent recovery lock excludes another monitor and conservatively retains stopped attempt',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-maint-lock-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const budgetFile=join(root,'budget.json');let now=1000;
 let entered,release;const ready=new Promise(r=>entered=r),wait=new Promise(r=>release=r);let calls=0;
 const open=()=>createTransformMaintenance({budgetFile,clock:()=>now,enabled:()=>true,canRun:()=>true,
  store:{list:()=>['clean'],maintain:async()=>{calls++;entered();await wait;return {id:'clean',status:'healthy'};}}});
 const first=open(),pending=first.tick();await ready;
 assert.equal(open().tick().status,'budget_unavailable');
 first.stop();release();assert.equal((await pending).status,'disabled_or_busy');
 assert.equal(open().tick().status,'cooldown_or_suspended');assert.equal(calls,1);
 now+=60000;assert.equal((await open().tick()).status,'healthy');
 assert.deepEqual(JSON.parse(readFileSync(budgetFile,'utf8')).entries,[]);
 mkdirSync(budgetFile+'.writer-lock');
 assert.equal(open().tick().status,'budget_unavailable');assert.equal(calls,2);
});
test('corrupted budget and unavailable audit prevent recovery without resetting evidence',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-maint-corrupt-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const budgetFile=join(root,'budget.json');let calls=0;
 const open=()=>createTransformMaintenance({budgetFile,enabled:()=>true,canRun:()=>true,
  auditAttempt:()=>{throw Error('journal unavailable');},store:{list:()=>['clean'],maintain:()=>{calls++;return {id:'clean',status:'healthy'};}}});
 writeFileSync(budgetFile,'corrupt');
 assert.equal(open().tick().status,'budget_unavailable');assert.equal(readFileSync(budgetFile,'utf8'),'corrupt');
 writeFileSync(budgetFile,JSON.stringify({version:1,entries:[]}));
 assert.equal(open().tick().status,'blocked');assert.equal(calls,0);
 assert.equal(JSON.parse(readFileSync(budgetFile,'utf8')).entries[0].count,1);
});

test('maintenance defaults on, invalid or explicit off disables, and diagnostics report actual work',async()=>{
 assert.equal(transformMaintenanceEnabled(undefined),true);
 assert.equal(transformMaintenanceEnabled('1'),true);
 for(const value of ['0','false','',null])assert.equal(transformMaintenanceEnabled(value),false);
 const monitor=createTransformMaintenance({enabled:()=>transformMaintenanceEnabled(undefined),canRun:()=>true,store:{list:()=>['clean'],maintain:id=>({id,status:'healthy'})}});
 try{
  assert.equal(monitor.status().running,false);
  assert.equal(monitor.start(),true);
  assert.equal(monitor.status().running,true);
  assert.equal((await monitor.tick()).status,'healthy');
  assert.equal(monitor.status().last.status,'healthy');
 }finally{monitor.stop();}
 assert.equal(monitor.status().running,false);
});

test('first approved isolated version recovers exact corrupted bytes from verified recovery copy',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-first-recovery-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 let allowed=true,sandboxWorks=true;const events=[];
 const open=()=>createTransformSkills({root,getContracts:()=>[spec],authorize:()=>allowed,audit:e=>events.push(e),
  sandbox:{async verify(source,inputs){if(!sandboxWorks)throw Error('sandbox offline');return receipt(source,inputs);}}});
 const store=open(),version=await store.activate('clean',a);
 const file=join(root,'clean',version.digest+'.json');
 const before=store.inspect('clean');assert.equal(before.previous,null);
 assert.equal(readFileSync(file+'.recovery','utf8'),a);
 writeFileSync(file,'damaged');
 sandboxWorks=false;
 await assert.rejects(open().maintain('clean'),/sandbox offline/);
 assert.equal(readFileSync(file,'utf8'),'damaged');
 assert.deepEqual(store.inspect('clean'),before);
 sandboxWorks=true;
 const monitor=createTransformMaintenance({store:open(),enabled:()=>true,canRun:()=>allowed});
 const result=await monitor.tick();
 assert.equal(result.status,'restored');
 assert.equal(result.digest,version.digest);
 assert.equal(readFileSync(file,'utf8'),a);
 assert.equal(readFileSync(file+'.damaged','utf8'),'damaged');
 assert.deepEqual(store.inspect('clean'),before);
 assert.equal((await open().run('clean','[{"name":" X "}]')).output,'[{"name":"X"}]');
 assert.ok(events.some(e=>e.action==='maintain'&&e.outcome==='completed'&&e.after===version.digest));
 allowed=false;assert.equal(monitor.tick().status,'disabled_or_busy');
});

test('first isolated version cannot be recovered from a corrupted recovery copy',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-bad-recovery-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const store=createTransformSkills({root,getContracts:()=>[spec],authorize:()=>true,sandbox:{verify:async(source,inputs)=>receipt(source,inputs)}});
 const version=await store.activate('clean',a),file=join(root,'clean',version.digest+'.json');
 writeFileSync(file,'corrupt');writeFileSync(file+'.recovery',b);
 await assert.rejects(store.maintain('clean'),/no_verified_recovery/);
 assert.equal(readFileSync(file,'utf8'),'corrupt');
 assert.equal(store.inspect('clean').active.digest,version.digest);
});

test('real journal accepts recovery records and host-approved regeneration of a new digest when every copy is damaged',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-regenerate-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const approved={...spec,training:[example(' q ','Q'),example(' r ','R')],autoRepair:true};
 const journal=createSecurityJournal({root:join(root,'journal')});
 let allowed=true,proof=true,policy=approved;
 const config={root:join(root,'skills'),getContracts:()=>[policy],authorize:()=>allowed,
  audit:e=>journal.append({action:e.action,outcome:e.outcome??'recorded',resource:e.id,before:e.before??null,after:e.after??e.digest??null}),
  sandbox:{async verify(source,inputs){if(!proof)throw Error('sandbox offline');return receipt(source,inputs);}}};
 const open=()=>createTransformSkills(config),store=open();
 const first=await store.activate('clean',b),file=join(config.root,'clean',first.digest+'.json');
 const state=store.inspect('clean');assert.equal(state.previous,null);
 writeFileSync(file,'bad active');writeFileSync(file+'.recovery','bad recovery');
 policy={...approved,autoRepair:false};
 await assert.rejects(open().maintain('clean'),/no_verified_recovery/);
 policy=approved;proof=false;
 await assert.rejects(open().maintain('clean'),/sandbox offline/);
 assert.deepEqual(store.inspect('clean'),state);
 proof=true;
 const monitor=createTransformMaintenance({store:open(),enabled:()=>true,canRun:()=>allowed,
  auditAttempt:event=>journal.append(event)});
 const result=await monitor.tick();
 assert.equal(result.status,'restored');assert.equal(result.regenerated,true);assert.notEqual(result.digest,first.digest);
 assert.equal(readFileSync(file,'utf8'),'bad active');assert.equal(readFileSync(file+'.recovery','utf8'),'bad recovery');
 assert.equal(open().inspect('clean').active.digest,result.digest);
 assert.equal((await open().run('clean','[{"name":" X "}]')).output,'[{"name":"X"}]');
 assert.equal(journal.status().available,true);
 const records=readFileSync(join(root,'journal','events.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s).body);
 assert.ok(records.some(e=>e.action==='maintain'&&e.outcome==='completed'&&e.before===first.digest&&e.after===result.digest));
});

test('revocation during regeneration proof never switches the active digest',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-regenerate-revoked-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const approved={...spec,training:[example(' q ','Q'),example(' r ','R')],autoRepair:true};
 let revoke=false,allowed=true;
 const store=createTransformSkills({root,getContracts:()=>[approved],authorize:()=>allowed,sandbox:{async verify(source,inputs){if(revoke)allowed=false;return receipt(source,inputs);}}});
 const first=await store.activate('clean',b),file=join(root,'clean',first.digest+'.json');
 writeFileSync(file,'bad');writeFileSync(file+'.recovery','bad');revoke=true;
 await assert.rejects(store.maintain('clean'),/not_authorized/);
 allowed=true;assert.equal(store.inspect('clean').active.digest,first.digest);
 assert.equal(readFileSync(file,'utf8'),'bad');
});

test('maintenance classifies confirmed failure without exposing arbitrary exception content',async()=>{
 let error=Error('transform_no_verified_recovery');const events=[];
 const monitor=createTransformMaintenance({enabled:()=>true,canRun:()=>true,store:{list:()=>['clean'],maintain:async()=>{throw error;}},clock:()=>1000,audit:e=>events.push(e)});
 assert.equal((await monitor.tick()).reason,'no_verified_recovery');
 assert.equal(monitor.status().lastFailure.reason,'no_verified_recovery');
 assert.equal(events[0].reason,'no_verified_recovery');
 error=Error('secret path and token');
 const other=createTransformMaintenance({enabled:()=>true,canRun:()=>true,store:{list:()=>['clean'],maintain:async()=>{throw error;}}});
 assert.equal((await other.tick()).reason,'unclassified_failure');
 assert.ok(!JSON.stringify(other.status()).includes('secret'));
});

test('fault notification prioritizes an approved ID but cannot bypass cooldown or revocation',async()=>{
 let now=1000,allowed=true,attempts=0;const order=[];
 const monitor=createTransformMaintenance({enabled:()=>true,canRun:()=>allowed,clock:()=>now,store:{
  list:()=>['first','second'],maintain:id=>{order.push(id);if(id==='second'&&attempts++===0)throw Error('js_repair_no_verified_patch');return {id,status:'healthy'};}
 }});
 assert.equal(monitor.request('../escape'),false);
 assert.equal(monitor.request('second'),true);assert.equal(monitor.request('second'),true);
 assert.equal(monitor.status().pendingFaults,1);
 assert.equal((await monitor.tick()).status,'blocked');
 monitor.request('second');
 assert.equal((await monitor.tick()).id,'first');
 allowed=false;now+=60000;assert.equal(monitor.tick().status,'disabled_or_busy');
 allowed=true;assert.equal((await monitor.tick()).id,'second');
 assert.deepEqual(order,['second','first','second']);
});
test('running monitor wakes on fault without waiting for its normal interval',async()=>{
 let resolve;const called=new Promise(r=>{resolve=r;});
 const monitor=createTransformMaintenance({enabled:()=>true,canRun:()=>true,intervalMs:60000,store:{list:()=>['second'],maintain:id=>{resolve(id);return {id,status:'healthy'};}}});
 let timeout;try{
  monitor.start();monitor.request('second');
  assert.equal(await Promise.race([called,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('wake missing')),2000);})]),'second');
 }finally{clearTimeout(timeout);monitor.stop();}
});


test('startup queue drains all three requested modules promptly without overlapping work or spinning on cooldown',async()=>{
 const order=[];let concurrent=0,maxConcurrent=0,finish;
 const done=new Promise(resolve=>finish=resolve);
 const monitor=createTransformMaintenance({enabled:()=>true,canRun:()=>true,intervalMs:60000,store:{list:()=>['mission_health','cognitive_health','skill_health'],maintain:async id=>{
  concurrent++;maxConcurrent=Math.max(maxConcurrent,concurrent);order.push(id);
  await new Promise(resolve=>setTimeout(resolve,20));concurrent--;
  if(id==='skill_health')finish();
  return {id,status:'healthy'};
 }}});
 let timeout;try{monitor.start();for(const id of ['mission_health','cognitive_health','skill_health'])monitor.request(id);
 await Promise.race([done,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('startup queue stalled')),5000);})]);
 assert.deepEqual(order,['mission_health','cognitive_health','skill_health']);assert.equal(maxConcurrent,1);
 }finally{clearTimeout(timeout);monitor.stop();}
});


test('approved fresh proof re-arms persisted suspension, preserves audit and resumes maintenance after restart',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-rearm-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const budgetFile=join(root,'budget.json');let now=1000,healthy=false,approved=false,calls=0;const events=[],logs=[];
 const journal=createSecurityJournal({root:join(root,'journal')});
 const open=()=>createTransformMaintenance({budgetFile,clock:()=>now,enabled:()=>true,canRun:()=>true,
 auditAttempt:e=>{journal.append(e);events.push(e);},audit:e=>logs.push(e),
 store:{list:()=>['clean'],maintain:async(id,signal,guard)=>{calls++;assert.equal(guard(),true);if(!healthy)throw Error('transform_sandbox_unavailable_or_failed');return {id,status:'healthy',digest:'a'.repeat(64)};}}});
 for(const advance of [0,60000,120000]){now+=advance;assert.equal((await open().tick()).status,'blocked');}
 const initial=readFileSync(budgetFile,'utf8');const monitor=open();now+=3600000;
 assert.equal((await monitor.tick()).status,'cooldown_or_suspended');assert.equal(calls,3);
 await assert.rejects(monitor.rearm('clean',undefined,()=>approved),/not_authorized/);assert.equal(calls,3);
 approved=true;await assert.rejects(monitor.rearm('clean',undefined,()=>approved),/sandbox_unavailable/);
 assert.equal(readFileSync(budgetFile,'utf8'),initial);
 healthy=true;const result=await monitor.rearm('clean',undefined,()=>approved);
 assert.equal(result.maintenanceRearmed,true);assert.equal(result.previousAttempts,3);
 assert.deepEqual(JSON.parse(readFileSync(budgetFile,'utf8')).entries,[]);
 assert.equal(logs.at(-1).status,'rearmed');assert.equal(journal.status().available,true);
 assert.equal(events.filter(e=>e.outcome==='failed_or_uncertain').length,4);
 assert.equal((await open().tick()).status,'healthy');assert.equal(calls,6);
});

test('revocation or unverified receipt leaves suspension intact',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-rearm-revoke-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const budgetFile=join(root,'budget.json'),saved=JSON.stringify({version:1,entries:[{key:'clean',count:3,retryAt:1}]});writeFileSync(budgetFile,saved);
 let approved=true,valid=false;
 const monitor=createTransformMaintenance({budgetFile,enabled:()=>true,canRun:()=>true,store:{list:()=>['clean'],maintain:async id=>{if(valid)approved=false;return {id,status:'healthy',digest:valid?'a'.repeat(64):null};}}});
 await assert.rejects(monitor.rearm('clean',undefined,()=>approved),/rearm_unverified/);assert.equal(readFileSync(budgetFile,'utf8'),saved);
 valid=true;await assert.rejects(monitor.rearm('clean',undefined,()=>approved),/rearm_unverified/);assert.equal(readFileSync(budgetFile,'utf8'),saved);
});


test('automatic monitor reports bounded recovery evidence only after persisted completion',async t=>{
 const root=mkdtempSync(join(tmpdir(),'alec-recovery-receipt-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const events=[];const budgetFile=join(root,'budget.json');
 const monitor=createTransformMaintenance({budgetFile,enabled:()=>true,canRun:()=>true,audit:e=>events.push(e),
 store:{list:()=>['clean'],maintain:async id=>({id,status:'restored',digest:'a'.repeat(64),isolation:'windows_appcontainer',generated:true,reason:'output_mismatch',source:'PRIVATE_SOURCE'})}});
 assert.equal(monitor.status().lastRecovery,null);
 await monitor.tick();
 const evidence=monitor.status().lastRecovery;
 assert.equal(evidence.method,'generated_patch');assert.equal(evidence.reason,'output_mismatch');
 assert.equal(evidence.isolation,'windows_appcontainer');assert.equal(evidence.digest,'a'.repeat(64));
 assert.equal(JSON.stringify(evidence).includes('PRIVATE_SOURCE'),false);
 assert.deepEqual(JSON.parse(readFileSync(budgetFile,'utf8')).entries,[]);
 assert.equal(events[0].method,'generated_patch');
});
