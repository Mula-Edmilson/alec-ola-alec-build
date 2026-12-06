import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTransformSkills, readTransformContracts } from './alec-transform-skills.mjs';
const spec = { id: 'clean', gate: [
  { input:'[{"name":" a "}]', expected:'[{"name":"A"}]' },
  { input:'[{"name":"b"}]', expected:'[{"name":"B"}]' },
], trial: [
  { input:'[{"name":" ç "}]', expected:'[{"name":"Ç"}]' },
  { input:'[{"name":"d"}]', expected:'[{"name":"D"}]' },
] };
const program = arg => JSON.stringify({version:1, columns:[{name:'name',expr:arg}]});
const field = {op:'field',name:'name'};
const v1 = program({op:'upper',arg:{op:'trim',arg:field}});
const v2 = program({op:'trim',arg:{op:'upper',arg:field}});
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'alec-transform-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  let enabled = true; const audit = [];
  const config = join(root,'contracts.json');
  writeFileSync(config,JSON.stringify({version:1,contracts:[spec]}));
  const storeRoot = join(root,'skills');
  const open = () => createTransformSkills({root:storeRoot,getContracts:()=>readTransformContracts(config),authorize:()=>enabled,audit:e=>audit.push(e)});
  return {root,storeRoot,config,open,audit,enable:v=>{enabled=v;}};
}
test('independent gate and held-out cases before activation; persisted skill runs on re-open', t => {
  const f=fixture(t), store=f.open();
  assert.deepEqual(store.list(),['clean']);
  assert.throws(()=>store.run('clean','[]'),/not_active/);
  assert.throws(()=>store.activate('clean',program(field)),/fixture_mismatch/);
  const overfit=program({op:'choose',when:{op:'equal',left:field,right:{op:'literal',value:' a '}},yes:{op:'literal',value:'A'},no:{op:'literal',value:'B'}});
  assert.throws(()=>store.activate('clean',overfit),/fixture_mismatch/);
  assert.equal(store.inspect('clean').active,null);
  const activated=store.activate('clean',v1);
  assert.equal(activated.changed,true);
  assert.equal(store.activate('clean',v1).changed,false);
  assert.deepEqual(f.open().run('clean','[{"name":" Mula "}]'),{id:'clean',digest:activated.digest,rolledBack:false,output:'[{"name":"MULA"}]'});
  assert.equal(f.audit.length,1);
});
test('corrupt current version rolls back to independently verified previous version', t => {
  const f=fixture(t),store=f.open(),a=store.activate('clean',v1),b=store.activate('clean',v2);
  writeFileSync(join(f.storeRoot,'clean',b.digest+'.json'),'corrupt');
  const result=f.open().run('clean','[{"name":" X "}]');
  assert.equal(result.rolledBack,true); assert.equal(result.digest,a.digest);
  assert.equal(result.output,'[{"name":"X"}]');
  assert.deepEqual(f.audit.at(-1),{id:'clean',action:'rollback',before:b.digest,after:a.digest});
  writeFileSync(join(f.storeRoot,'clean',a.digest+'.json'),'corrupt');
  assert.throws(()=>f.open().run('clean','[]'),/no_verified_recovery/);
});
test('revocation and scope checks prevent dispatch and never load unapproved contracts', t => {
  const f=fixture(t),store=f.open();store.activate('clean',v1);
  assert.throws(()=>store.activate('../clean',v1),/not_authorized/);
  assert.throws(()=>store.activate('unknown',v1),/contract_not_approved/);
  f.enable(false);assert.deepEqual(store.list(),[]);
  assert.throws(()=>store.run('clean','[]'),/not_authorized/);
  f.enable(true);writeFileSync(f.config,'{"version":1,"contracts":[]}');
  assert.throws(()=>store.run('clean','[]'),/contract_not_approved/);
});
test('duplicate gate and trial inputs cannot be accepted',t=>{
  const f=fixture(t);writeFileSync(f.config,JSON.stringify({version:1,contracts:[{...spec,trial:spec.gate}]}));
  assert.throws(()=>f.open().activate('clean',v1),/duplicate_fixture/);
});

test('repairs a real incorrect restricted program before activation', t=>{
  const f=fixture(t),store=f.open();
  const defective=program({op:'upper',arg:field});
  assert.throws(()=>store.activate('clean',defective),/fixture_mismatch/);
  const result=store.repair('clean',defective);
  assert.equal(result.repaired,true);assert.ok(result.attempts<=48);
  assert.equal(f.open().run('clean','[{"name":" X "}]').output,'[{"name":"X"}]');
});

test('maintenance recovers a corrupt active version without a user invocation; disabled mode leaves it alone', async t=>{
  const {createTransformMaintenance}=await import('./alec-transform-repair.mjs');
  const f=fixture(t),store=f.open(),a=store.activate('clean',v1),b=store.activate('clean',v2);
  writeFileSync(join(f.storeRoot,'clean',b.digest+'.json'),'corrupt');
  let enabled=false,allowed=true;const events=[];
  const monitor=createTransformMaintenance({store:f.open(),enabled:()=>enabled,canRun:()=>allowed,audit:e=>events.push(e),intervalMs:20});
  t.after(()=>monitor.stop());
  assert.equal(monitor.start(),false);assert.equal(monitor.tick().status,'disabled_or_busy');
  assert.equal(store.inspect('clean').active.digest,b.digest);
  enabled=true;allowed=false;assert.equal(monitor.tick().status,'disabled_or_busy');
  allowed=true;assert.equal(monitor.start(),true);
  const limit=Date.now()+2000;
  while(!events.length&&Date.now()<limit)await new Promise(resolve=>setTimeout(resolve,20));
  monitor.stop();assert.equal(events[0]?.status,'restored');
  assert.equal(f.open().inspect('clean').active.digest,a.digest);
  assert.equal(f.open().run('clean','[{"name":"Y"}]').output,'[{"name":"Y"}]');
  assert.equal(monitor.tick().status,'healthy');assert.equal(events.length,1);
});

test('read-only observation never activates or rolls back; revocation persists', t=>{
  const f=fixture(t),store=f.open();
  assert.equal(store.canObserve('clean'),false);
  assert.throws(()=>store.observe('clean','[]'),/observation_unavailable/);
  const a=store.activate('clean',v1),b=store.activate('clean',v2);
  assert.equal(store.canObserve('clean'),true);
  assert.deepEqual(store.observe('clean','[{"name":" Mula "}]'),{id:'clean',digest:b.digest,output:'[{"name":"MULA"}]'});
  writeFileSync(join(f.storeRoot,'clean',b.digest+'.json'),'corrupt');
  assert.throws(()=>store.observe('clean','[]'),/observation_unavailable/);
  assert.equal(store.inspect('clean').active.digest,b.digest);
  store.disable('clean');assert.equal(f.open().canObserve('clean'),false);
  assert.throws(()=>f.open().observe('clean','[]'),/observation_unavailable/);
  assert.equal(store.activate('clean',v1).digest,a.digest);
  assert.equal(store.canObserve('clean'),true);
  f.enable(false);assert.equal(store.canObserve('clean'),false);
  assert.throws(()=>store.observe('clean','[]'),/not_authorized/);
});

test('forge creates a new persisted skill without submitted source; gate and trial are independent',t=>{
  const f=fixture(t),store=f.open();
  assert.throws(()=>store.forge('clean'),/forge_training_required/);
  const training=[{input:'[{"name":" Eva "}]',expected:'[{"name":"EVA"}]'},{input:'[{"name":" f "}]',expected:'[{"name":"F"}]'}];
  writeFileSync(f.config,JSON.stringify({version:1,contracts:[{...spec,training}]}));
  const result=store.forge('clean');
  assert.equal(result.generated,true);assert.equal(result.changed,true);assert.equal(result.trainingRows,2);
  assert.equal(f.open().run('clean','[{"name":" Mula "}]').output,'[{"name":"MULA"}]');
  assert.equal(f.open().forge('clean').changed,false);
  f.enable(false);assert.throws(()=>store.forge('clean'),/not_authorized/);
});
test('forge refuses a program that fits training but fails independent acceptance, and rejects overlapping data',t=>{
  const f=fixture(t),store=f.open();
  const training=[{input:'[{"name":"e"}]',expected:'[{"name":"e"}]'},{input:'[{"name":"f"}]',expected:'[{"name":"f"}]'}];
  writeFileSync(f.config,JSON.stringify({version:1,contracts:[{...spec,training}]}));
  assert.throws(()=>store.forge('clean'),/fixture_mismatch/);
  assert.equal(store.inspect('clean').active,null);
  writeFileSync(f.config,JSON.stringify({version:1,contracts:[{...spec,training:spec.gate}]}));
  assert.throws(()=>readTransformContracts(f.config),/forge_training_gate_overlap/);
});
