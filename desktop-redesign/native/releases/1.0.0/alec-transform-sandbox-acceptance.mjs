// Real standard-user Windows acceptance; no mocked sandbox.
import assert from 'node:assert/strict';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeFileSync,readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createPersistentCognitiveProfile} from './alec-cognitive-profile.mjs';
import {createMissionEngine} from './alec-mission-engine.mjs';
import {localCognitiveStatus,localMissionStatus} from './alec-unified-intelligence.mjs';
import {compileTransform,verifyTransform} from './alec-transform-runtime.mjs';
import {createTransformMaintenance} from './alec-transform-repair.mjs';
import {createTransformSkills} from './alec-transform-skills.mjs';
import {createWindowsTransformSandbox} from './alec-transform-sandbox.mjs';
import {createJavaScriptRepair,provisionJavaScriptContracts,readMissionHealth,readCognitiveHealth,readSkillHealth,readProviderErrorPolicy,BUILTIN_MISSION_HEALTH} from './alec-js-repair.mjs';
const root=resolve(process.argv[2]);
const helper=join(dirname(fileURLToPath(import.meta.url)),'..','sandbox-runtime','alec-sandbox-host.exe');
const example=(input,expected)=>({input:JSON.stringify([{name:input}]),expected:JSON.stringify([{name:expected}])});
const contract={id:'clean',training:[example(' Ana ','ANA'),example(' b ','B')],gate:[example(' c ','C'),example('d ','D')],trial:[example(' é ','É'),example(' f ','F')]};
const sandbox=createWindowsTransformSandbox({helper,root:join(root,'jobs'),diagnostic:event=>console.error('sandbox diagnostic',JSON.stringify(event))});
let allowed=true;
// Exercise actual JavaScript (not the restricted JSON expression language)
// under the same real AppContainer/Job boundary used by installed ALEC.
const jsExample=(input,expected)=>({input:JSON.stringify(input),expected:JSON.stringify(expected)});
const jsContract={id:'threshold',source:'n => n > 10',allowModelRepair:true,
 training:[jsExample("10",true),jsExample(9,false)],gate:[jsExample(10,true),jsExample(8,false)],trial:[jsExample(12,true),jsExample(-1,false)]};
// Wait for the real scheduler to complete a recovery and commit its retry
// budget. Never call tick(), diagnose(), repair() or maintain() as a trigger.
async function awaitAutomaticRecovery(monitor,id){
 const deadline=Date.now()+90000;
 while(Date.now()<deadline){
  const status=monitor.status();
  if(status.lastRecovery?.id===id&&!status.busy){
   assert.equal(status.lastRecovery.isolation,'windows_appcontainer');
   assert.equal(status.budgetBlocked,false);
   assert.ok(!status.retryBudget.some(row=>row.id===id));
   return status.lastRecovery;
  }
  if(status.lastFailure?.id===id)throw Error('Automatic recovery failed: '+JSON.stringify(status.lastFailure));
  await new Promise(r=>setTimeout(r,50));
 }
 throw Error('Automatic recovery deadline: '+id+' '+JSON.stringify(monitor.status()));
}
const jsRoot=join(root,'javascript-skills');
const jsOpen=()=>createJavaScriptRepair({root:jsRoot,getContracts:()=>[jsContract],authorize:()=>allowed,sandbox});
const jsStore=jsOpen();
assert.equal(jsStore.inspect('threshold').active,null);
const jsMonitor=createTransformMaintenance({store:jsStore,enabled:()=>true,canRun:()=>allowed,budgetFile:join(root,'js-budget.json'),intervalMs:1000});
let jsRecovery;
try{
 assert.equal(jsMonitor.start(),true);
 jsRecovery=await awaitAutomaticRecovery(jsMonitor,'threshold');
}finally{jsMonitor.stop();}
assert.equal(jsRecovery.status,'restored');assert.equal(jsRecovery.method,'generated_patch');
assert.equal(jsRecovery.reason,'output_mismatch');assert.equal(jsRecovery.isolation,'windows_appcontainer');
assert.equal(readFileSync(join(jsRoot,'threshold',jsRecovery.digest+'.js-source'),'utf8'),'n => n >= 10');
assert.equal((await jsOpen().run('threshold','10')).output,'true');
const jsUpdated=await jsStore.replace('threshold','n => Number(n) >= 10');
assert.equal(jsStore.inspect('threshold').previous,jsRecovery.digest);
const jsDamaged=join(jsRoot,'threshold',jsUpdated.digest+'.js-source');
writeFileSync(jsDamaged,'damaged JavaScript source');
const rollbackMonitor=createTransformMaintenance({store:jsOpen(),enabled:()=>true,canRun:()=>allowed,budgetFile:join(root,'js-budget.json'),intervalMs:1000});
let jsRollback;
try{
 assert.equal(rollbackMonitor.start(),true);
 jsRollback=await awaitAutomaticRecovery(rollbackMonitor,'threshold');
}finally{rollbackMonitor.stop();}
assert.equal(jsRollback.method,'rollback');assert.equal(jsRollback.digest,jsRecovery.digest);
assert.equal(readFileSync(jsDamaged,'utf8'),'damaged JavaScript source');
assert.equal((await jsOpen().run('threshold','12')).output,'true');
const noHost=await sandbox.verifyCode("()=>typeof process + ':' + typeof require",['null']);
assert.equal(noHost.outputs[0].value,'"undefined:undefined"');
const noLoop=await sandbox.verifyCode('()=>{while(true){}}',['null']);
assert.equal(noLoop.outputs[0].reason,'execution_timeout');
console.log('PASS: JavaScript logic fault reproduced, locally generated patch independently verified in real AppContainer, persisted, executed and rolled back after source damage.');
// Same build-owned provisioning as the installed runtime, not an injected
// threshold-only contract. Recover a real operational mission-health module.
const built=provisionJavaScriptContracts(undefined);
assert.equal(built.externalState,'not_configured');
const builtRoot=join(root,'builtin-js-skills');
const builtOpen=()=>createJavaScriptRepair({root:builtRoot,getContracts:()=>built.contracts,authorize:()=>allowed,sandbox});
const builtBudget=join(root,'builtin-js-budget.json');
writeFileSync(builtBudget,JSON.stringify({version:1,entries:[{key:BUILTIN_MISSION_HEALTH,count:3,retryAt:1}]}));
const builtMonitor=createTransformMaintenance({store:builtOpen(),enabled:()=>true,canRun:()=>allowed,budgetFile:builtBudget});
assert.equal(builtMonitor.status().retryBudget[0].state,'suspended');
await assert.rejects(builtMonitor.rearm(BUILTIN_MISSION_HEALTH,undefined,()=>false),/not_authorized/);
const rearmed=await builtMonitor.rearm(BUILTIN_MISSION_HEALTH,undefined,()=>true);
assert.equal(rearmed.maintenanceRearmed,true);assert.equal(rearmed.previousAttempts,3);assert.equal(rearmed.isolation,'windows_appcontainer');
assert.deepEqual(JSON.parse(readFileSync(builtBudget,'utf8')).entries,[]);
assert.equal((await builtMonitor.tick()).status,'healthy');
console.log('PASS: persisted suspension rearmed after fresh real AppContainer proof.');
const sampleMissions=[{state:'paused',goal:'PRIVATE_GOAL',steps:[{state:'uncertain',args:{path:'PRIVATE_PATH'}}]}];
const health=await readMissionHealth(builtOpen(),sampleMissions);
assert.equal(health.counts.paused,1);assert.equal(health.counts.uncertain,1);
const builtFile=join(builtRoot,BUILTIN_MISSION_HEALTH,health.digest+'.js-source');
writeFileSync(builtFile,'damaged mission health module');
builtMonitor.request(BUILTIN_MISSION_HEALTH);
assert.equal((await builtMonitor.tick()).status,'restored');
assert.equal((await readMissionHealth(builtOpen(),sampleMissions)).counts.uncertain,1);
assert.equal(readFileSync(builtFile+'.damaged','utf8'),'damaged mission health module');
console.log('PASS: default build-owned mission-health module provisioned without external configuration, executed through AppContainer, recovered and reused.');
// Real production counterexample outside the fixed training/gate/trial set.
// The independent host rejects the wrong answer, and the repair must prove
// the additional live case before reverting to the previous version.
const runtimeFaults=[];
let runtimeMonitor;
const runtimeOpen=()=>createJavaScriptRepair({root:join(root,'runtime-js-skills'),getContracts:()=>built.contracts,authorize:()=>allowed,sandbox,notifyFault:(id,reason)=>{
 runtimeFaults.push({id,reason});
 runtimeMonitor?.request(id);
}});
const runtimeStore=runtimeOpen(),runtimeInitial=await runtimeStore.maintain(BUILTIN_MISSION_HEALTH);
const wrong=built.contracts[0].source.replace('return result;','if(items.length===3)result.uncertain=0;return result;');
await runtimeStore.replace(BUILTIN_MISSION_HEALTH,wrong);
const observedMissions=Array.from({length:3},()=>({state:'paused',steps:[{state:'uncertain'}]}));
runtimeMonitor=createTransformMaintenance({store:runtimeStore,enabled:()=>true,canRun:()=>allowed,budgetFile:join(root,'runtime-js-budget.json'),intervalMs:3600000});
let runtimeRestored;
try{
 assert.equal(runtimeMonitor.start(),true);
 await assert.rejects(readMissionHealth(runtimeStore,observedMissions),/mission_result_unverified/);
 assert.equal(runtimeFaults.at(-1).reason,'observed_output_mismatch');
 // Interval deliberately exceeds the deadline: only the real fault
 // notification can schedule the recovery, without a test-side request.
 runtimeRestored=await awaitAutomaticRecovery(runtimeMonitor,BUILTIN_MISSION_HEALTH);
}finally{runtimeMonitor.stop();}
assert.equal(runtimeRestored.method,'rollback');assert.equal(runtimeRestored.digest,runtimeInitial.digest);
assert.equal((await readMissionHealth(runtimeStore,observedMissions)).counts.uncertain,3);
console.log('PASS: live mission counterexample beyond fixed tests triggered verified JavaScript rollback in real AppContainer.');
 // Repeat with a damaged previous primary. The independent regression must
 // pass the actual counterexample before the baseline can be activated.
 const baselineUpdate=await runtimeStore.replace(BUILTIN_MISSION_HEALTH,wrong);
 const baselineFile=join(root,'runtime-js-skills',BUILTIN_MISSION_HEALTH,runtimeInitial.digest+'.js-source');
 writeFileSync(baselineFile,'damaged baseline primary');
 runtimeMonitor=createTransformMaintenance({store:runtimeStore,enabled:()=>true,canRun:()=>allowed,budgetFile:join(root,'runtime-js-budget.json'),intervalMs:3600000});
 let baselineRestored;
 try{
  assert.equal(runtimeMonitor.start(),true);
  await assert.rejects(readMissionHealth(runtimeStore,observedMissions),/mission_result_unverified/);
  baselineRestored=await awaitAutomaticRecovery(runtimeMonitor,BUILTIN_MISSION_HEALTH);
 }finally{runtimeMonitor.stop();}
 assert.equal(baselineRestored.method,'approved_baseline');
 assert.equal(baselineRestored.digest,runtimeInitial.digest);
 assert.notEqual(baselineUpdate.digest,baselineRestored.digest);
 assert.equal(readFileSync(baselineFile+'.damaged','utf8'),'damaged baseline primary');
 assert.equal((await readMissionHealth(runtimeOpen(),observedMissions)).counts.uncertain,3);
 console.log('PASS: build-owned baseline independently verified and restored with a damaged previous primary in real AppContainer.');

// Exercise both additional production modules in the actual Windows sandbox.
for(const [id,read,input,expected] of [
 ['cognitive_health',readCognitiveHealth,Array.from({length:3},()=>({verified:2,failed:1,uncertain:1})),{verified:6,failed:3,uncertain:3}],
 ['skill_health',readSkillHealth,Array.from({length:5},()=>({status:'active'})),{total:5,draft:0,active:5,disabled:0}]
]){
 const contract=built.contracts.find(c=>c.id===id);
 const initial=await runtimeStore.maintain(id);
 const bad=contract.source.replace('return result;',id==='cognitive_health'?'if(items.length===3)result.uncertain=0;return result;':'if(items.length===5)result.active=0;return result;');
 await runtimeStore.replace(id,bad);
 const file=join(root,'runtime-js-skills',id,initial.digest+'.js-source');
 writeFileSync(file,'damaged primary');writeFileSync(file+'.recovery','damaged recovery');
 runtimeMonitor=createTransformMaintenance({store:runtimeStore,enabled:()=>true,canRun:()=>allowed,budgetFile:join(root,'runtime-js-budget.json'),intervalMs:3600000});
 let result;
 try{
  assert.equal(runtimeMonitor.start(),true);
  await assert.rejects(read(runtimeStore,input),/result_unverified/);
  assert.equal(runtimeFaults.at(-1).id,id);
  result=await awaitAutomaticRecovery(runtimeMonitor,id);
 }finally{runtimeMonitor.stop();}
 assert.equal(result.method,'approved_baseline');assert.equal(result.digest,initial.digest);
 assert.equal(readFileSync(file+'.damaged','utf8'),'damaged primary');
 assert.equal(readFileSync(file+'.recovery.damaged','utf8'),'damaged recovery');
 assert.deepEqual((await read(runtimeOpen(),input)).counts,expected);
 console.log('PASS: '+id+' live divergence rejected, approved baseline and recovery copy restored in real AppContainer.');
}
console.log('PASS: real autonomous scheduler generated a JS patch, detected corruption via periodic maintenance, and recovered all three production modules from runtime fault notifications without explicit repair calls.');
// Operational Live policy, not just a health summary. A false provider
// classification passes fixed tests but fails a real, independent observation.
const providerId='provider_error_policy',providerContract=built.contracts.find(c=>c.id===providerId);
const providerInitial=await runtimeStore.maintain(providerId);
const providerBad=providerContract.source.replace('return {kind};','if(c===502)kind="provider_rejected_request";return {kind};');
await runtimeStore.replace(providerId,providerBad);
runtimeMonitor=createTransformMaintenance({store:runtimeStore,enabled:()=>true,canRun:()=>allowed,budgetFile:join(root,'runtime-js-budget.json'),intervalMs:3600000});
try{
 assert.equal(runtimeMonitor.start(),true);
 await assert.rejects(readProviderErrorPolicy(runtimeStore,{code:502,message:'PRIVATE_PROVIDER_TEXT'}),/provider_error_policy_result_unverified/);
 const result=await awaitAutomaticRecovery(runtimeMonitor,providerId);
 assert.equal(result.method,'rollback');assert.equal(result.digest,providerInitial.digest);
}finally{runtimeMonitor.stop();}
assert.equal((await readProviderErrorPolicy(runtimeOpen(),{code:502})).kind,'provider_overloaded');
console.log('PASS: operational Live provider error policy recovered automatically after independent classification mismatch in real AppContainer.');
// Model-supplied surgical patch protocol: real OS proof, no live model
// credentials claimed. The candidate must pass all independent fixtures.
const surgicalContract={...jsContract,id:'surgical',source:'n => false'};
const surgicalStore=createJavaScriptRepair({root:join(root,'surgical-js'),getContracts:()=>[surgicalContract],authorize:()=>allowed,sandbox});
const surgicalTicket=await surgicalStore.prepare('surgical');
const surgical=await surgicalStore.submitPatch('surgical',surgicalTicket.ticket,{target:'false',replacement:'n >= 10',line:1});
assert.equal(surgical.patchLine,1);assert.equal((await surgicalStore.run('surgical','10')).output,'true');
console.log('PASS: exact line-bound JavaScript patch verified in real AppContainer and executed after activation.');
const open=()=>createTransformSkills({root:join(root,'skills'),getContracts:()=>[contract],authorize:()=>allowed,sandbox,modelForgeEnabled:()=>true});
const initial=open();
const activated=await initial.forge('clean');
assert.equal(activated.generated,true);assert.equal(activated.isolation,'windows_appcontainer');
assert.equal(activated.changed,true);
// First-version recovery must work in the real OS boundary even without
// an earlier version to roll back to. Do not let a mocked sandbox count.
const firstFile=join(root,'skills','clean',activated.digest+'.json');
const firstSource=readFileSync(firstFile,'utf8');
const firstState=initial.inspect('clean');
assert.equal(firstState.previous,null);
assert.equal(readFileSync(firstFile+'.recovery','utf8'),firstSource);
writeFileSync(firstFile,'first version corrupted in real Windows acceptance');
const firstBroken=createTransformSkills({root:join(root,'skills'),getContracts:()=>[contract],authorize:()=>true,sandbox:createWindowsTransformSandbox({helper:join(root,'missing.exe'),root:join(root,'jobs')})});
await assert.rejects(firstBroken.maintain('clean'),/sandbox_unavailable_or_failed/);
assert.equal(readFileSync(firstFile,'utf8'),'first version corrupted in real Windows acceptance');
assert.deepEqual(initial.inspect('clean'),firstState);
const firstMonitor=createTransformMaintenance({store:open(),enabled:()=>true,canRun:()=>allowed,budgetFile:join(root,'first-recovery-budget.json')});
const firstRecovery=await firstMonitor.tick();
assert.equal(firstRecovery.status,'restored');
assert.equal(firstRecovery.isolation,'windows_appcontainer');
assert.equal(firstRecovery.digest,activated.digest);
assert.equal(readFileSync(firstFile,'utf8'),firstSource);
assert.equal(readFileSync(firstFile+'.damaged','utf8'),'first version corrupted in real Windows acceptance');
assert.deepEqual(open().inspect('clean'),firstState);
assert.deepEqual(JSON.parse(readFileSync(join(root,'first-recovery-budget.json'),'utf8')).entries,[]);
console.log('PASS: first version exact recovery without previous version after real AppContainer proof; evidence preserved, unavailable sandbox blocked recovery.');
// Regenerate a different version after both copies of the first one fail.
const regenContract={...contract,id:'regenerate',autoRepair:true};
const regenOpen=()=>createTransformSkills({root:join(root,'regenerated-skills'),getContracts:()=>[regenContract],authorize:()=>allowed,sandbox});
const regenStore=regenOpen();
const initialProgram=JSON.stringify({version:1,columns:[{name:'name',expr:{op:'trim',arg:{op:'upper',arg:{op:'field',name:'name'}}}}]});
const initialVersion=await regenStore.activate('regenerate',initialProgram);
const damagedFile=join(root,'regenerated-skills','regenerate',initialVersion.digest+'.json');
writeFileSync(damagedFile,'damaged version');
writeFileSync(damagedFile+'.recovery','damaged recovery copy');
const regenMonitor=createTransformMaintenance({store:regenOpen(),enabled:()=>true,canRun:()=>allowed,budgetFile:join(root,'regenerate-budget.json')});
const regenerated=await regenMonitor.tick();
assert.equal(regenerated.status,'restored');assert.equal(regenerated.regenerated,true);
assert.equal(regenerated.isolation,'windows_appcontainer');assert.notEqual(regenerated.digest,initialVersion.digest);
assert.equal(readFileSync(damagedFile,'utf8'),'damaged version');
assert.equal(readFileSync(damagedFile+'.recovery','utf8'),'damaged recovery copy');
assert.equal(regenOpen().inspect('regenerate').active.digest,regenerated.digest);
assert.equal((await regenOpen().run('regenerate','[{"name":" successful "}]')).output,'[{"name":"SUCCESSFUL"}]');
console.log('PASS: newly generated restricted corrective source independently proved inside real AppContainer and activated after both original copies were damaged.');
const restarted=open();
const actual=await restarted.run('clean','[{"name":" Mula "}]');
assert.equal(actual.output,'[{"name":"MULA"}]');assert.equal(actual.digest,activated.digest);
assert.equal(actual.isolation,'windows_appcontainer');
const remote=await restarted.observe('clean','[{"name":" é "}]');
assert.equal(remote.output,'[{"name":"É"}]');assert.equal(remote.isolation,'windows_appcontainer');
const before=restarted.inspect('clean');
await assert.rejects(restarted.activate('clean','{"version":1,"columns":[{"name":"name","expr":{"op":"fetch"}}]}'),/unknown_operation/);
assert.deepEqual(restarted.inspect('clean'),before);
const broken=createTransformSkills({root:join(root,'skills'),getContracts:()=>[contract],authorize:()=>true,sandbox:createWindowsTransformSandbox({helper:join(root,'missing.exe'),root:join(root,'jobs')})});
await assert.rejects(broken.run('clean','[{"name":" x "}]'),/sandbox_unavailable_or_failed/);
await assert.rejects(broken.forge('clean'),/sandbox_unavailable_or_failed/);
assert.deepEqual(restarted.inspect('clean'),before);
const ticket=restarted.prepareModelForge('clean');
assert.equal(ticket.training.length,2);assert.equal(Object.hasOwn(ticket,'gate'),false);
const source=JSON.stringify({version:1,columns:[{name:'name',expr:{op:'trim',arg:{op:'upper',arg:{op:'field',name:'name'}}}}]});
const model=await restarted.submitModelForge('clean',ticket.ticket,source);
assert.equal(model.generationMethod,'model_candidate');
assert.equal(model.isolation,'windows_appcontainer');assert.equal(model.changed,true);
assert.equal((await open().run('clean','[{"name":" y "}]')).output,'[{"name":"Y"}]');
await assert.rejects(restarted.submitModelForge('clean',ticket.ticket,source),/ticket_invalid/);
// Inject real corruption into the active persisted version, not a mock.
writeFileSync(join(root,'skills','clean',model.digest+'.json'),'corrupt test fixture');
const faulty=restarted.inspect('clean');
assert.equal(faulty.active.digest,model.digest);
assert.equal(faulty.previous.digest,activated.digest);
await assert.rejects(broken.maintain('clean'),/sandbox_unavailable_or_failed/);
assert.deepEqual(restarted.inspect('clean'),faulty);
let maintenanceEnabled=false;const events=[];
const monitor=createTransformMaintenance({store:restarted,enabled:()=>maintenanceEnabled,canRun:()=>allowed,audit:e=>{events.push(e);monitor.stop();},intervalMs:20});
assert.equal(monitor.start(),false);
assert.equal(monitor.tick().status,'disabled_or_busy');
assert.deepEqual(restarted.inspect('clean'),faulty);
maintenanceEnabled=true;
try{
  assert.equal(monitor.start(),true);
  const deadline=Date.now()+30000;
  while(!events.length&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));
}finally{monitor.stop();}
assert.equal(events[0]?.status,'restored');
assert.equal(events[0]?.isolation,'windows_appcontainer');
assert.equal(open().inspect('clean').active.digest,activated.digest);
assert.equal((await open().run('clean','[{"name":" recovered "}]')).output,'[{"name":"RECOVERED"}]');
console.log('PASS: real corrupted persisted skill recovered automatically only after isolated regression proof; unavailable sandbox kept the ledger unchanged.');
// Crash a real host process after a valid candidate has entered the pending
// ledger. The candidate is distinct, verified, but never confirmed active.
const skillDir=join(root,'skills','clean');
const stableSource=readFileSync(join(skillDir,activated.digest+'.json'),'utf8');
const pendingSource=stableSource+'\n',pendingDigest=compileTransform(pendingSource).digest;
assert.notEqual(pendingDigest,activated.digest);
verifyTransform(pendingSource,[...contract.gate,...contract.trial]);
const pendingProof=await sandbox.verify(pendingSource,[...contract.gate,...contract.trial].map(f=>f.input));
assert.equal(pendingProof.digest,pendingDigest);
writeFileSync(join(skillDir,pendingDigest+'.json'),pendingSource,{flag:'wx'});
const ledgerUrl=new URL('./alec-evolution-activation-state.mjs',import.meta.url).href;
const runtimeUrl=new URL('./alec-transform-runtime.mjs',import.meta.url).href;
const crashCode=[
  'import {createEvolutionActivationState} from '+JSON.stringify(ledgerUrl)+';',
  'import {verifyTransform} from '+JSON.stringify(runtimeUrl)+';',
  'import {readFileSync} from "node:fs";import {join} from "node:path";',
  'const [folder,fixturesJSON,digest]=process.argv.slice(1), fixtures=JSON.parse(fixturesJSON);',
  'const verify=v=>{try{return verifyTransform(readFileSync(join(folder,v.digest+".json"),"utf8"),fixtures).digest===v.digest;}catch{return false;}};',
  'const ledger=createEvolutionActivationState({file:join(folder,"activation.json"),verifyVersion:verify,verifyTrial:verify});',
  'ledger.begin({id:"clean",digest});process.stdout.write("PENDING_READY\\n");setInterval(()=>{},1000);'
].join('\n');
const interrupted=spawn(process.execPath,['--input-type=module','-e',crashCode,skillDir,JSON.stringify([...contract.gate,...contract.trial]),pendingDigest],{stdio:['ignore','pipe','pipe'],windowsHide:true});
try{
  const deadline=AbortSignal.timeout(10000);
  const ready=await Promise.race([once(interrupted.stdout,'data',{signal:deadline}).then(([data])=>String(data)),once(interrupted,'exit',{signal:deadline}).then(()=>{throw Error('activation child exited early');})]);
  assert.match(ready,/PENDING_READY/);
  const pending=restarted.inspect('clean');assert.equal(pending.active.digest,activated.digest);assert.equal(pending.pending.digest,pendingDigest);
  const exit=once(interrupted,'exit',{signal:AbortSignal.timeout(10000)});
  assert.equal(interrupted.kill(),true);await exit;
  const executed=[];
  const recovered=createTransformSkills({root:join(root,'skills'),getContracts:()=>[contract],authorize:()=>true,sandbox:{async verify(code,inputs,signal){executed.push(compileTransform(code).digest);return sandbox.verify(code,inputs,signal);}}});
  assert.equal(recovered.inspect('clean').pending.digest,pendingDigest);
  assert.equal((await recovered.maintain('clean')).status,'healthy');
  assert.equal(recovered.inspect('clean').pending,null);
  assert.equal(recovered.inspect('clean').active.digest,activated.digest);
  assert.equal((await recovered.run('clean','[{"name":" after crash "}]')).output,'[{"name":"AFTER CRASH"}]');
  assert.ok(executed.length>=2&&executed.every(d=>d===activated.digest),'Pending candidate must not execute during recovery');
  console.log('PASS: actual terminated activation host preserved stable version; OS-isolated recovery never executed pending candidate.');
}finally{if(interrupted.exitCode===null&&interrupted.signalCode===null)interrupted.kill();}
// Cross-phase acceptance: no provider or credential, real OS-isolated
// transform and a deliberately corrupted active file, persistent mission and
// cognitive index. The operation below is a test-specific read-only adapter;
// it is not a replacement for the product's Normal/Live registry.
const crossStore=open();
const crossSource=stableSource+'\n\n';
const crossVersion=await crossStore.activate('clean',crossSource);
assert.notEqual(crossVersion.digest,activated.digest);
const inputPath=join(root,'cross-phase-input.json');
writeFileSync(inputPath,'[{"name":" cross phase "}]',{flag:'wx'});
const profilePath=join(root,'cross-phase-cognitive.json');
const missionPath=join(root,'cross-phase-missions.json');
let engine,profile;
const opts={
 file:missionPath,authorize:()=>allowed,
 operations:{verify_text_file:{effect:false,normalize:a=>({expected:a.expected}),
  async verify(a,signal){
   const text=readFileSync(inputPath,'utf8');
   const result=await crossStore.observe('clean',text,signal);
   return result.isolation==='windows_appcontainer'&&result.output===a.expected;
  }}},
 observed:items=>profile?.observe(items)
};
const profileOpts={file:profilePath,getMemory:()=>({entries:[],cloud:false}),getMissions:()=>engine.list(),getSkills:()=>[],getTransforms:()=>[{active:crossStore.canObserve('clean')}],getAliases:()=>({aliases:[]}),authorize:()=>allowed};
engine=createMissionEngine(opts);profile=createPersistentCognitiveProfile(profileOpts);
profile.setPolicy({learn:true,share:false});
const identity=profile.snapshot().identity.id;
const plan=[{id:'check',operation:'verify_text_file',args:{expected:'[{"name":"CROSS PHASE"}]'},dependsOn:[]}];
const mission=engine.create('Isolated competency check',plan);
writeFileSync(join(root,'skills','clean',crossVersion.digest+'.json'),'corrupted cross-phase fixture');
await engine.start(mission.id).finished;
assert.equal(engine.status(mission.id).state,'failed');
assert.equal(profile.snapshot().lessons[0].failed,1);
const maintenanceEvents=[];
const recoveryBudget=join(root,'cross-phase-maintenance-budget.json');
const recoveryMonitor=createTransformMaintenance({store:crossStore,budgetFile:recoveryBudget,enabled:()=>true,canRun:()=>allowed,intervalMs:20,
 audit:e=>{maintenanceEvents.push(e);recoveryMonitor.stop();}});
try{
 assert.equal(recoveryMonitor.start(),true);
 const until=Date.now()+30000;
 while(!maintenanceEvents.length&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
}finally{recoveryMonitor.stop();}
assert.equal(maintenanceEvents[0]?.status,'restored');
assert.equal(maintenanceEvents[0]?.isolation,'windows_appcontainer');
assert.deepEqual(JSON.parse(readFileSync(recoveryBudget,'utf8')).entries,[]);
assert.equal(open().inspect('clean').active.digest,activated.digest);
engine=createMissionEngine(opts);profile=createPersistentCognitiveProfile(profileOpts);
engine.replan(mission.id,plan);
await engine.start(mission.id).finished;
assert.equal(engine.status(mission.id).state,'completed');
engine=createMissionEngine(opts);profile=createPersistentCognitiveProfile(profileOpts);
const evidence=profile.snapshot();
assert.equal(evidence.identity.id,identity);
assert.equal(evidence.lessons[0].failed,1);
assert.equal(evidence.lessons[0].verified,1);
assert.match(localCognitiveStatus(evidence),/1 verificações, 1 falhas/);
assert.match(localMissionStatus(engine.list()),/1 concluídas/);
assert.equal(evidence.policy.share,false);
assert.throws(()=>profile.modelContext(),/not_authorized/);
console.log('PASS: cross-phase cognitive identity and failure lesson survived restart; real AppContainer skill recovered proactively and the same mission verified after replan without model access.');
allowed=false;await assert.rejects(restarted.run('clean','[]'),/not_authorized/);
console.log('PASS: actual generated skill validated and reused through the native Windows OS boundary; unavailable sandbox and revocation fail closed.');
