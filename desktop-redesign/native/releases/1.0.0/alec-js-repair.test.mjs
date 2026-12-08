import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {createJavaScriptRepair,provisionJavaScriptContracts,readMissionHealth,readCognitiveHealth,readSkillHealth,readProviderErrorPolicy,BUILTIN_MISSION_HEALTH} from './alec-js-repair.mjs';
const ex=(input,expected)=>({input:JSON.stringify(input),expected:JSON.stringify(expected)});
const spec={id:'threshold',source:'n => n > 10',training:[ex(10,true),ex(9,false)],gate:[ex(8,false),ex(11,true)],trial:[ex(-1,false),ex(12,true)],allowModelRepair:true};
// Test double only. Real OS proof is in alec-transform-sandbox-acceptance.
const receipt=(source,inputs)=>({digest:createHash('sha256').update(source).digest('hex'),outputs:inputs.map(input=>{
 try{return {ok:true,value:new Script('JSON.stringify(('+source+')(JSON.parse('+JSON.stringify(input)+')))').runInNewContext(Object.create(null),{timeout:100,contextCodeGeneration:{strings:false,wasm:false}})};}
 catch{return {ok:false,reason:'execution_failed'};}
})});
function fixture(t,contract=spec){
 const root=mkdtempSync(join(tmpdir(),'alec-js-repair-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 let allowed=true,behavior=async(s,i)=>receipt(s,i);const calls=[],events=[],faults=[];
 const config={root,getContracts:()=>[contract],authorize:()=>allowed,audit:e=>events.push(e),notifyFault:(id,reason)=>faults.push({id,reason}),sandbox:{verifyCode:async(s,i)=>{calls.push({source:s,inputs:i});return behavior(s,i);}}};
 return {root,open:()=>createJavaScriptRepair(config),calls,events,faults,allow:v=>allowed=v,behavior:v=>behavior=v};
}
test('local correction reproduces a JavaScript logic defect, proves replacement and persists verified source',async t=>{
 // The failure must be independently reproducible, not just a training mismatch.
 const c={...spec,training:[ex(9,false),ex(11,true)],gate:[ex(10,true),ex(8,false)],trial:[ex(-1,false),ex(12,true)]};
 // Training additionally distinguishes the replacement in this boundary case.
 // A different input representation has the same numeric threshold behavior.
 c.training=[ex("10",true),ex(9,false)];
 const f=fixture(t,c),store=f.open();
 const before=await store.diagnose('threshold');assert.equal(before.state,'fault_reproduced');assert.equal(before.reason,'output_mismatch');
 const fixed=await store.maintain('threshold');assert.equal(fixed.status,'restored');assert.equal(fixed.generated,true);
 assert.notEqual(fixed.digest,createHash('sha256').update(c.source).digest('hex'));
 assert.equal((await f.open().run('threshold','10')).output,'true');
 assert.equal((await f.open().maintain('threshold')).status,'healthy');
 assert.equal(f.open().inspect('threshold').active,fixed.digest);
 const staged=readFileSync(join(f.root,'threshold',fixed.digest+'.js-source'),'utf8');assert.equal(staged,'n => n >= 10');
});
test('model patch ticket is single-use, private gate withheld and wrong patch cannot activate',async t=>{
 const c={...spec,source:'n => false',training:[ex(10,true),ex(9,false)],gate:[ex(8,false),ex(11,true)],trial:[ex(-1,false),ex(12,true)]};
 const f=fixture(t,c),store=f.open(),ticket=await store.prepare('threshold');
 assert.ok(ticket.ticket);assert.equal(ticket.source,c.source);assert.equal(Object.hasOwn(ticket,'gate'),false);
 await assert.rejects(store.submit('threshold',ticket.ticket,'n => true'),/patch_rejected/);
 await assert.rejects(store.submit('threshold',ticket.ticket,'n => n >= 10'),/ticket_invalid/);
 assert.equal(store.inspect('threshold').active,null);
});
test('model correction can activate only after private independent tests and persists revocation',async t=>{
 const f=fixture(t,{...spec,source:'n => false'}),store=f.open(),ticket=await store.prepare('threshold');
 const fixed=await store.submit('threshold',ticket.ticket,'n => n >= 10');
 assert.equal(fixed.generated,true);assert.equal((await f.open().run('threshold','12')).output,'true');
 store.disable('threshold');assert.equal((await f.open().maintain('threshold')).status,'inactive');
 await assert.rejects(f.open().run('threshold','12'),/not_active/);
});
test('unavailable sandbox, stale authority and modified persisted state never certify a repair',async t=>{
 const c={...spec,source:'n => false'};
 const f=fixture(t,c),store=f.open();
 f.behavior(async()=>{throw Error('sandbox offline');});await assert.rejects(store.maintain('threshold'),/sandbox offline/);
 assert.equal(store.inspect('threshold').active,null);
 f.behavior(async(s,i)=>{f.allow(false);return receipt(s,i);});await assert.rejects(store.diagnose('threshold'),/not_authorized/);
 f.allow(true);assert.equal(store.inspect('threshold').active,null);
 f.behavior(async(s,i)=>receipt(s,i));const ticket=await store.prepare('threshold');await store.submit('threshold',ticket.ticket,'n => n >= 10');
 const state=join(f.root,'threshold','state.json');writeFileSync(state,'corrupt');
 await assert.rejects(store.maintain('threshold'));assert.equal(readFileSync(state,'utf8'),'corrupt');
});
test('independent held-out case rejects training-only correction',async t=>{
 const c={...spec,training:[ex("10",true),ex(9,false)],gate:[ex(10,true),ex(8,false)],trial:[ex(-1,false),ex(12,false)]};
 const f=fixture(t,c);await assert.rejects(f.open().maintain('threshold'),/no_verified_patch/);
 assert.equal(f.open().inspect('threshold').active,null);
});

test('approved update preserves verified previous version and rolls back after real file damage',async t=>{
 const c={...spec,source:'n => n >= 10'},f=fixture(t,c),store=f.open();
 const initial=await store.maintain('threshold');
 const update=await store.replace('threshold','n => Number(n) >= 10');
 assert.equal(store.inspect('threshold').previous,initial.digest);
 const file=join(f.root,'threshold',update.digest+'.js-source');
 writeFileSync(file,'damaged updated source');
 const result=await f.open().maintain('threshold');
 assert.equal(result.rolledBack,true);assert.equal(result.digest,initial.digest);
 assert.equal(readFileSync(file,'utf8'),'damaged updated source');
 assert.equal((await f.open().run('threshold','12')).output,'true');
});
test('exact recovery verifies backup and preserves damaged first-version evidence',async t=>{
 const c={...spec,source:'n => n >= 10'},f=fixture(t,c),store=f.open();
 const first=await store.maintain('threshold'),file=join(f.root,'threshold',first.digest+'.js-source');
 writeFileSync(file,'damaged first source');
 const result=await f.open().maintain('threshold');
 assert.equal(result.status,'restored');assert.equal(result.digest,first.digest);
 assert.equal(readFileSync(file,'utf8'),c.source);
 assert.equal(readFileSync(file+'.damaged','utf8'),'damaged first source');
});

test('default real mission health module requires no external configuration and uses only checkpoint data',async t=>{
 const cfg=provisionJavaScriptContracts(undefined);
 assert.equal(cfg.externalState,'not_configured');assert.equal(cfg.contracts[0].id,BUILTIN_MISSION_HEALTH);
 const f=fixture(t,cfg.contracts[0]),store=f.open();
 assert.equal((await store.maintain(BUILTIN_MISSION_HEALTH)).status,'healthy');
 const result=await readMissionHealth(f.open(),[{state:'paused',goal:'PRIVATE_GOAL',steps:[{state:'uncertain',args:{path:'PRIVATE_PATH'}}]}]);
 assert.deepEqual(result.counts,{total:1,ready:0,running:0,paused:1,failed:0,completed:0,cancelled:0,uncertain:1});
 assert.ok(!JSON.stringify(f.calls.at(-1)).includes('PRIVATE'));
 const file=join(f.root,BUILTIN_MISSION_HEALTH,result.digest+'.js-source');
 writeFileSync(file,'corrupt production module');
 assert.equal((await f.open().maintain(BUILTIN_MISSION_HEALTH)).status,'restored');
 assert.equal((await readMissionHealth(f.open(),[])).counts.total,0);
});
test('external invalid or duplicate contract cannot replace build-owned mission module',t=>{
 const f=fixture(t),file=join(f.root,'contracts.json'),builtin=provisionJavaScriptContracts().contracts[0];
 writeFileSync(file,JSON.stringify({version:1,contracts:[{...builtin,source:'()=>null'}]}));
 const bad=provisionJavaScriptContracts(file);
 assert.equal(bad.externalState,'rejected');assert.deepEqual(bad.contracts,provisionJavaScriptContracts().contracts);
 writeFileSync(file,JSON.stringify({version:1,contracts:[spec]}));
 const good=provisionJavaScriptContracts(file);
 assert.equal(good.externalState,'loaded');assert.deepEqual(good.contracts.map(c=>c.id),[BUILTIN_MISSION_HEALTH,'cognitive_health','skill_health','provider_error_policy','threshold']);
});
test('actual mission health result must agree with the independent host reference',async()=>{
 const store={run:async()=>({id:BUILTIN_MISSION_HEALTH,digest:'a'.repeat(64),isolation:'windows_appcontainer',output:'{"total":42}'})};
 await assert.rejects(readMissionHealth(store,[]),/mission_result_unverified/);
});
test('first staging interruption retains inactive checkpoint and failed execution records uncertainty',async t=>{
 const f=fixture(t,{...spec,source:'n => n >= 10'}),store=f.open();
 const folder=join(f.root,'threshold'),digest=createHash('sha256').update('n => n >= 10').digest('hex');
 // A mismatched recovery copy forces a staging failure after the primary
 // source is staged; the state must remain readable and inactive.
 const {mkdirSync}=await import('node:fs');mkdirSync(folder);
 const copy=join(folder,digest+'.js-source.recovery');writeFileSync(copy,'damaged backup');
 await assert.rejects(store.maintain('threshold'),/backup_corrupt/);
 assert.equal(store.inspect('threshold').active,null);
 assert.ok(store.inspect('threshold').revision>0);
 rmSync(copy);
 const repaired=await f.open().maintain('threshold');assert.equal(repaired.status,'healthy');
 f.behavior(async()=>{throw Error('sandbox unavailable');});
 await assert.rejects(f.open().run('threshold','10'),/sandbox unavailable/);
 assert.equal(f.events.at(-1).outcome,'failed_or_uncertain');
});

test('surgical patch is pinned to the reproduced source, line and unique anchor; private gate remains mandatory',async t=>{
 const f=fixture(t,{...spec,source:'n => false'}),store=f.open(),ticket=await store.prepare('threshold');
 const result=await store.submitPatch('threshold',ticket.ticket,{target:'false',replacement:'n >= 10',line:1});
 assert.equal(result.patchLine,1);assert.equal((await f.open().run('threshold','12')).output,'true');
 await assert.rejects(store.submitPatch('threshold',ticket.ticket,{target:'false',replacement:'true',line:1}),/ticket_invalid/);
});
test('ambiguous or stale patch anchors and training-only patches are rejected without activation',async t=>{
 const {applyExactRepair}=await import('./alec-js-repair.mjs');
 assert.throws(()=>applyExactRepair('n=>n+n',{target:'n',replacement:'x',line:1}),/anchor_mismatch/);
 assert.throws(()=>applyExactRepair('n=>false',{target:'false',replacement:'true',line:2}),/anchor_mismatch/);
 const f=fixture(t,{...spec,source:'n => false'}),store=f.open(),ticket=await store.prepare('threshold');
 await assert.rejects(store.submitPatch('threshold',ticket.ticket,{target:'false',replacement:'true',line:1}),/patch_rejected/);
 assert.equal(store.inspect('threshold').active,null);
});

test('observed real mission mismatch triggers priority repair and is independently reproduced before rollback',async t=>{
 const builtin=provisionJavaScriptContracts().contracts[0],f=fixture(t,builtin),store=f.open();
 const first=await store.maintain(BUILTIN_MISSION_HEALTH);
 // This defect is intentionally outside the fixed acceptance examples.
 const bad=builtin.source.replace('return result;','if(items.length===3)result.uncertain=0;return result;');
 const update=await store.replace(BUILTIN_MISSION_HEALTH,bad);
 const actual=Array.from({length:3},()=>({state:'paused',steps:[{state:'uncertain'}]}));
 await assert.rejects(readMissionHealth(store,actual),/mission_result_unverified/);
 assert.deepEqual(f.faults.at(-1),{id:BUILTIN_MISSION_HEALTH,reason:'observed_output_mismatch'});
 assert.equal(store.inspect(BUILTIN_MISSION_HEALTH).active,update.digest);
 const diagnosis=await store.diagnose(BUILTIN_MISSION_HEALTH);
 assert.equal(diagnosis.state,'fault_reproduced');assert.equal(diagnosis.reason,'output_mismatch');
 const fixed=await store.maintain(BUILTIN_MISSION_HEALTH);
 assert.equal(fixed.rolledBack,true);assert.equal(fixed.digest,first.digest);
 assert.equal((await readMissionHealth(store,actual)).counts.uncertain,3);
});
test('damaged source notifies the monitor without running or repeating the user request',async t=>{
 const f=fixture(t,{...spec,source:'n => n >= 10'}),store=f.open();
 const first=await store.maintain('threshold');
 writeFileSync(join(f.root,'threshold',first.digest+'.js-source'),'damaged');
 const calls=f.calls.length;
 await assert.rejects(store.run('threshold','10'),/version_corrupt/);
 assert.equal(f.calls.length,calls);
 assert.deepEqual(f.faults.at(-1),{id:'threshold',reason:'source_integrity'});
 assert.equal((await store.maintain('threshold')).status,'restored');
});

test('a runtime counterexample arriving during a healthy proof is retained for the next maintenance attempt',async t=>{
 const builtin=provisionJavaScriptContracts().contracts[0],f=fixture(t,builtin),store=f.open();
 const first=await store.maintain(BUILTIN_MISSION_HEALTH);
 const bad=builtin.source.replace('return result;','if(items.length===3)result.uncertain=0;return result;');
 const update=await store.replace(BUILTIN_MISSION_HEALTH,bad);
 const actual=Array.from({length:3},()=>({state:'paused',steps:[{state:'uncertain'}]}));
 let injected=false;
 f.behavior(async(s,i)=>{
  if(!injected){injected=true;assert.equal(store.observeMissionFault(actual,update.digest),true);}
  return receipt(s,i);
 });
 await assert.rejects(store.maintain(BUILTIN_MISSION_HEALTH),/stale_state/);
 assert.equal(store.inspect(BUILTIN_MISSION_HEALTH).active,update.digest);
 f.behavior(async(s,i)=>receipt(s,i));
 const fixed=await store.maintain(BUILTIN_MISSION_HEALTH);
 assert.equal(fixed.rolledBack,true);assert.equal(fixed.digest,first.digest);
 assert.equal((await readMissionHealth(store,actual)).counts.uncertain,3);
});

test('repeated distinct corruption of the same approved source preserves each incident and restores service',async t=>{
 const c={...spec,source:'n => n >= 10'},f=fixture(t,c),store=f.open();
 const first=await store.maintain('threshold'),file=join(f.root,'threshold',first.digest+'.js-source');
 writeFileSync(file,'first damaged source');
 assert.equal((await f.open().maintain('threshold')).digest,first.digest);
 writeFileSync(file,'second damaged source');
 const second=await f.open().maintain('threshold');
 assert.equal(second.status,'restored');
 assert.equal(second.digest,first.digest);
 assert.equal(readFileSync(file,'utf8'),c.source);
 assert.equal(readFileSync(file+'.damaged','utf8'),'first damaged source');
 const evidence=file+'.damaged.'+createHash('sha256').update('second damaged source').digest('hex');
 assert.equal(readFileSync(evidence,'utf8'),'second damaged source');
 writeFileSync(file,'second damaged source');
 assert.equal((await f.open().maintain('threshold')).status,'restored');
 assert.equal((await f.open().run('threshold','12')).output,'true');
});

for(const damage of ['missing','corrupt'])test('build-owned logic repair restores original when rollback primary is '+damage,async t=>{
 const builtin=provisionJavaScriptContracts().contracts[0],f=fixture(t,builtin),store=f.open();
 const first=await store.maintain(BUILTIN_MISSION_HEALTH);
 const bad=builtin.source.replace('return result;','if(items.length===3)result.uncertain=0;return result;');
 const update=await store.replace(BUILTIN_MISSION_HEALTH,bad);
 const original=join(f.root,BUILTIN_MISSION_HEALTH,first.digest+'.js-source');
 if(damage==='missing')rmSync(original);else writeFileSync(original,'damaged baseline primary');
 const input=Array.from({length:3},()=>({state:'paused',steps:[{state:'uncertain'}]}));
 await assert.rejects(readMissionHealth(store,input),/mission_result_unverified/);
 const result=await store.maintain(BUILTIN_MISSION_HEALTH);
 assert.equal(result.restoredBaseline,true);
 assert.equal(result.generated,false);
 assert.equal(result.digest,first.digest);
 assert.equal(store.inspect(BUILTIN_MISSION_HEALTH).previous,null);
 assert.equal((await readMissionHealth(f.open(),input)).counts.uncertain,3);
 assert.notEqual(update.digest,result.digest);
 if(damage==='corrupt')assert.equal(readFileSync(original+'.damaged','utf8'),'damaged baseline primary');
});

for(const [id,read,input,expected] of [
 ['cognitive_health',readCognitiveHealth,Array.from({length:3},()=>({verified:2,failed:1,uncertain:1,operation:'PRIVATE'})),{verified:6,failed:3,uncertain:3}],
 ['skill_health',readSkillHealth,Array.from({length:5},()=>({status:'active',name:'PRIVATE'})),{total:5,draft:0,active:5,disabled:0}]
])test(id+' independently rejects live divergence and restores approved baseline from damaged copies',async t=>{
 const spec=provisionJavaScriptContracts().contracts.find(c=>c.id===id),f=fixture(t,spec),store=f.open();
 const initial=await store.maintain(id);
 const bad=spec.source.replace('return result;',id==='cognitive_health'?'if(items.length===3)result.uncertain=0;return result;':'if(items.length===5)result.active=0;return result;');
 await store.replace(id,bad);
 await assert.rejects(read(store,input),/result_unverified/);
 assert.ok(!JSON.stringify(f.calls.at(-1)).includes('PRIVATE'));
 const original=join(f.root,id,initial.digest+'.js-source');
 writeFileSync(original,'damaged primary');
 writeFileSync(original+'.recovery','damaged recovery');
 const recovered=await store.maintain(id);
 assert.equal(recovered.restoredBaseline,true);
 assert.equal(recovered.digest,initial.digest);
 assert.equal(readFileSync(original+'.damaged','utf8'),'damaged primary');
 assert.equal(readFileSync(original+'.recovery.damaged','utf8'),'damaged recovery');
 assert.deepEqual((await read(f.open(),input)).counts,expected);
});


test('provider policy accepts only structured protocol categories and independently rejects a wrong classification',async t=>{
 const spec=provisionJavaScriptContracts().contracts.find(c=>c.id==='provider_error_policy');
 const f=fixture(t,spec),store=f.open();
 await store.maintain(spec.id);
 const receipt=await readProviderErrorPolicy(store,{status:'NOT_FOUND',code:404,message:'PRIVATE_API_KEY'});
 assert.equal(receipt.kind,'provider_model_unavailable');
 assert.equal(JSON.stringify(f.calls).includes('PRIVATE_API_KEY'),false);
 const bad=spec.source.replace('return {kind};','if(c===502)kind="provider_rejected_request";return {kind};');
 await store.replace(spec.id,bad);
 await assert.rejects(readProviderErrorPolicy(store,{code:502}),/provider_error_policy_result_unverified/);
 const recovered=await store.maintain(spec.id);
 assert.equal(recovered.rolledBack,true);
 assert.equal((await readProviderErrorPolicy(store,{code:502})).kind,'provider_overloaded');
});
test('Live provider observer is nonblocking, sanitized and rate limited',async()=>{
 const {setLiveProviderErrorObserver,observeLiveProviderError}=await import('./alec-live-provider-error.mjs');
 const received=[];let release;
 setLiveProviderErrorObserver(async e=>{received.push(e);await new Promise(r=>{release=r;});});
 assert.equal(observeLiveProviderError({status:'NOT_FOUND',code:404,message:'PRIVATE'}),'provider_model_unavailable');
 assert.equal(observeLiveProviderError({status:'PRIVATE',code:999}),'provider_rejected_request');
 await Promise.resolve();
 assert.deepEqual(received,[{status:'NOT_FOUND',code:404}]);
 release();await Promise.resolve();
 assert.equal(observeLiveProviderError({code:429}),'policy_or_quota');
 assert.equal(received.length,1);
});
