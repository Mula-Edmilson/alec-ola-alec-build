import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTransformSkills} from './alec-transform-skills.mjs';
import {createTransformMaintenance} from './alec-transform-repair.mjs';
import {createEvolutionActivationState} from './alec-evolution-activation-state.mjs';
import {compileTransform} from './alec-transform-runtime.mjs';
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
