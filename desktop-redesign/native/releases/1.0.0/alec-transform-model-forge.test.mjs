import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTransformSkills} from './alec-transform-skills.mjs';
import {compileTransform} from './alec-transform-runtime.mjs';
const fixture=(n,y)=>({input:JSON.stringify([{name:n}]),expected:JSON.stringify([{name:y}])});
const contract={id:'clean',training:[fixture(' a ','A'),fixture(' b ','B')],gate:[fixture(' c ','C'),fixture(' d ','D')],trial:[fixture(' e ','E'),fixture(' f ','F')]};
const source=JSON.stringify({version:1,columns:[{name:'name',expr:{op:'trim',arg:{op:'upper',arg:{op:'field',name:'name'}}}}]});
const overfit=JSON.stringify({version:1,columns:[{name:'name',expr:{op:'choose',when:{op:'equal',left:{op:'field',name:'name'},right:{op:'literal',value:' a '}},yes:{op:'literal',value:'A'},no:{op:'literal',value:'B'}}}]});
function setup(t,sandbox=null){
  const root=mkdtempSync(join(tmpdir(),'alec-model-forge-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  let enabled=true,allowed=true,now=1000,spec=structuredClone(contract);
  const events=[];
  const open=()=>createTransformSkills({root,getContracts:()=>[spec],authorize:()=>allowed,modelForgeEnabled:()=>enabled,clock:()=>now,sandbox,audit:e=>events.push(e)});
  return {store:open(),open,events,enable:v=>enabled=v,allow:v=>allowed=v,advance:v=>now+=v,replace:v=>spec=v};
}
test('approved active-model ticket exposes only training; one candidate persists without a second model call',async t=>{
  const f=setup(t),s=f.store;
  const request=s.prepareModelForge('clean');
  assert.deepEqual(request.training,contract.training);
  assert.equal(Object.hasOwn(request,'gate'),false);assert.equal(Object.hasOwn(request,'trial'),false);
  assert.throws(()=>s.prepareModelForge('clean'),/rate_limited/);
  const result=await s.submitModelForge('clean',request.ticket,source);
  assert.equal(result.generationMethod,'model_candidate');assert.equal(result.changed,true);
  assert.equal(f.open().run('clean','[{"name":" G "}]').output,'[{"name":"G"}]');
  await assert.rejects(s.submitModelForge('clean',request.ticket,source),/ticket_invalid/);
  assert.equal(JSON.stringify(f.events).includes('ticket'),false);
});
test('overfitting and arbitrary operations fail without revealing held-out examples or activating',async t=>{
  const f=setup(t),s=f.store,r=s.prepareModelForge('clean');
  await assert.rejects(s.submitModelForge('clean',r.ticket,overfit),{message:'model_forge_candidate_rejected'});
  assert.equal(s.inspect('clean').active,null);
  await assert.rejects(s.submitModelForge('clean',r.ticket,source),/ticket_invalid/);
  f.advance(61000);const next=s.prepareModelForge('clean');
  await assert.rejects(s.submitModelForge('clean',next.ticket,'{"version":1,"columns":[{"name":"name","expr":{"op":"fetch"}}]}'),{message:'model_forge_candidate_rejected'});
  assert.equal(s.inspect('clean').active,null);
});
test('opt-in, permission, expiry, revocation and changed contract invalidate model proposals',async t=>{
  const f=setup(t),s=f.store;
  f.enable(false);assert.throws(()=>s.prepareModelForge('clean'),/disabled/);
  f.enable(true);f.allow(false);assert.throws(()=>s.prepareModelForge('clean'),/not_authorized/);
  f.allow(true);let request=s.prepareModelForge('clean');f.advance(121000);
  await assert.rejects(s.submitModelForge('clean',request.ticket,source),/ticket_expired/);
  request=s.prepareModelForge('clean');s.disable('clean');
  await assert.rejects(s.submitModelForge('clean',request.ticket,source),/ticket_invalid/);
  f.advance(61000);request=s.prepareModelForge('clean');
  f.replace({...contract,trial:[fixture(' g ','G'),fixture(' h ','H')]});
  await assert.rejects(s.submitModelForge('clean',request.ticket,source),/stale_state/);
  assert.equal(s.inspect('clean').active,null);
});
test('approval revoked during isolation refuses activation; a failed sandbox cannot be bypassed',async t=>{
  let release,entered;
  const wait=new Promise(r=>release=r),started=new Promise(r=>entered=r);
  const f=setup(t,{async verify(source,inputs){entered();await wait;const p=compileTransform(source);return {digest:p.digest,outputs:inputs.map(i=>p.run(i))};}});
  const request=f.store.prepareModelForge('clean');
  const pending=f.store.submitModelForge('clean',request.ticket,source);
  await started;f.enable(false);release();
  await assert.rejects(pending,{message:'model_forge_candidate_rejected'});
  assert.equal(f.store.inspect('clean').active,null);
  const blocked=setup(t,{async verify(){throw Error('unavailable');}});
  const r=blocked.store.prepareModelForge('clean');
  await assert.rejects(blocked.store.submitModelForge('clean',r.ticket,source),{message:'model_forge_candidate_rejected'});
  assert.equal(blocked.store.inspect('clean').active,null);
});

test('disable of a still inactive skill invalidates an in-flight model activation',async t=>{
  let release,entered;
  const wait=new Promise(r=>release=r),started=new Promise(r=>entered=r);
  const f=setup(t,{async verify(source,inputs){entered();await wait;const p=compileTransform(source);return {digest:p.digest,outputs:inputs.map(i=>p.run(i))};}});
  const r=f.store.prepareModelForge('clean');
  const work=f.store.submitModelForge('clean',r.ticket,source);
  await started;
  const generation=f.store.inspect('clean').generation;
  f.store.disable('clean');
  assert.equal(f.store.inspect('clean').generation,generation);
  release();await assert.rejects(work,{message:'model_forge_candidate_rejected'});
  assert.equal(f.store.inspect('clean').active,null);
});
