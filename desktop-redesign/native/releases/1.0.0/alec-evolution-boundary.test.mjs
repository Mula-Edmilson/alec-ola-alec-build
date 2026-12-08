import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInstalledSandbox,createScopedApproval,mediateInheritedTools,mediateCognitiveTools,mediatePanelMission,mediatePanelConfiguration,authorizeBridgeControl,authorizeInheritedPanelControl,runAuditedBridgeStart,SANDBOX_FILES,hashRegularFile} from './alec-evolution-boundary.mjs';
import {createTrust} from '../../alec-trust.mjs';
function setup(t){
  const root=mkdtempSync(join(tmpdir(),'alec-trust-boundary-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const folder=join(root,'sandbox-runtime');mkdirSync(folder);
  for(const name of SANDBOX_FILES)writeFileSync(join(folder,name),'trusted fixture '+name);
  const reference=Object.fromEntries(SANDBOX_FILES.map(n=>[n,hashRegularFile(join(folder,n))]));
  let calls=0;const events=[];
  const open=(ref=reference)=>createInstalledSandbox({execPath:join(root,'renamed-host.exe'),root:join(root,'jobs'),reference:ref,
    factory:({helper})=>{assert.equal(helper,join(folder,SANDBOX_FILES[0]));return {async verify(){calls++;return {digest:'fixture',outputs:[]};}};},audit:e=>events.push(e)});
  return {root,folder,reference,open,events,calls:()=>calls};
}
test('renamed host still requires the fixed sandbox; missing reference fails before adapter invocation',async t=>{
  const f=setup(t),b=f.open();assert.equal(b.check(),true);
  await b.sandbox.verify('{}',['[]']);assert.equal(f.calls(),1);
  const blocked=f.open(null);assert.equal(blocked.check(),false);
  await assert.rejects(blocked.sandbox.verify('{}',['[]']),/integrity_blocked/);assert.equal(f.calls(),1);
});
test('adulterated and missing component fail closed, with sticky denial until restart',async t=>{
  const f=setup(t),b=f.open();assert.ok(b.check());
  const target=join(f.folder,SANDBOX_FILES[1]);
  writeFileSync(target,'tampered');await assert.rejects(b.sandbox.verify('{}',['[]']),/integrity_blocked/);
  writeFileSync(target,'trusted fixture '+SANDBOX_FILES[1]);assert.equal(b.check(),false);assert.equal(f.calls(),0);
  const fresh=f.open();assert.ok(fresh.check());
  renameSync(target,target+'.old');await assert.rejects(fresh.sandbox.verify('{}',['[]']),/integrity_blocked/);
  assert.equal(f.calls(),0);assert.equal(f.events.length,2);
});
test('integrity rechecked after asynchronous worker result; no receipt after tamper',async t=>{
  const f=setup(t);const b=createInstalledSandbox({execPath:join(f.root,'host.exe'),root:f.root,reference:f.reference,
    factory:()=>({async verify(){writeFileSync(join(f.folder,SANDBOX_FILES[2]),'changed');return {outputs:[]};}})});
  await assert.rejects(b.sandbox.verify('{}',['[]']),/integrity_blocked/);
});
test('reserved grants are explicit, resource/action scoped, async-context bound, and revoked on exit',async()=>{
  const trust=createTrust(),origin={kind:'desktop',id:'local',verified:true};let confirms=0,allowed=true,release,entered;
  const ready=new Promise(r=>{entered=r;}),wait=new Promise(r=>{release=r;});
  const boundary=createScopedApproval({trust,origin,allowed:()=>allowed,confirm:async()=>{confirms++;}});
  assert.equal(boundary.authorize('activate','clean'),false);
  const running=boundary.run('activate','clean','approval',{},undefined,async()=>{
    assert.equal(boundary.authorize('activate','clean'),true);
    assert.equal(boundary.authorize('activate','other'),false);
    assert.equal(boundary.authorize('disable','clean'),false);
    entered();await wait;
    assert.equal(boundary.authorize('activate','clean'),false);
  });
  await ready;assert.equal(boundary.authorize('activate','clean'),false);allowed=false;release();await assert.rejects(running,/outcome_unconfirmed/);
  assert.equal(confirms,1);assert.equal(trust.list().length,0);
});
test('denied confirmation, cancelled signal and revoked host never create a reserved grant',async()=>{
  const trust=createTrust(),origin={kind:'desktop',id:'local',verified:true};
  let calls=0,enabled=true;const b=createScopedApproval({trust,origin,allowed:()=>enabled,confirm:async()=>{throw Error('denied');}});
  await assert.rejects(b.run('activate','clean','approval',{},undefined,()=>calls++),/denied/);
  enabled=false;await assert.rejects(b.run('activate','clean','approval',{},undefined,()=>calls++),/not_authorized/);
  const c=createScopedApproval({trust,origin,allowed:()=>true,confirm:async()=>{}});
  await assert.rejects(c.run('activate','clean','approval',{},AbortSignal.abort(),()=>calls++));
  assert.equal(calls,0);assert.equal(trust.list().length,0);
});


test('reserved effect already performed is never reported successful after real grant expiry',async t=>{
 const f=setup(t),file=join(f.root,'effect.txt');let now=1000;const trust=createTrust({clock:()=>now}),events=[];
 const b=createScopedApproval({trust,origin:{kind:'desktop',id:'local',verified:true},allowed:()=>true,confirm:async()=>{},audit:e=>events.push(e)});
 await assert.rejects(b.run('activate','clean','approval',{},undefined,async()=>{
   writeFileSync(file,'one effect',{flag:'wx'});now+=120001;return {status:'verified'};
 }),/outcome_unconfirmed/);
 assert.equal(readFileSync(file,'utf8'),'one effect');
 assert.deepEqual(events.map(e=>e.outcome),['requested','approved','started','failed_or_uncertain']);
 assert.equal(new Set(events.map(e=>e.correlation)).size,1);
 assert.equal(trust.list().length,0);
});
test('reserved admission rechecks after journal start and never dispatches on revocation',async()=>{
 let allowed=true,calls=0;const trust=createTrust(),events=[];
 const b=createScopedApproval({trust,origin:{kind:'desktop',id:'local',verified:true},allowed:()=>allowed,confirm:async()=>{},
 audit:e=>{events.push(e);if(e.outcome==='started')allowed=false;}});
 await assert.rejects(b.run('activate','clean','approval',{},undefined,()=>calls++),/not_authorized/);
 assert.equal(calls,0);assert.equal(events.at(-1).outcome,'failed_or_uncertain');assert.equal(trust.list().length,0);
});
test('inherited catalogue rejects duplicates and cognitive name collisions and captures executable at admission',async()=>{
 let calls=0;const tool={name:'open',execute:async()=>{calls++;return {status:'verified'};}};
 const opts={available:()=>true,actionsAllowed:()=>true,audit:()=>{}};
 assert.throws(()=>mediateInheritedTools({...opts,tools:[tool,tool]}),/invalid_tool/);
 assert.throws(()=>mediateInheritedTools({...opts,tools:[{...tool,name:'alec_mission'}]}),/invalid_tool/);
 const [wrapped]=mediateInheritedTools({...opts,tools:[tool]});
 tool.execute=()=>assert.fail('replacement bypass');
 assert.equal((await wrapped.execute({},{})).status,'verified');assert.equal(calls,1);
});
test('inherited and cognitive results withheld if authorization revoked by durable completion callback',async()=>{
 let allowed=true;const events=[];
 const audit=e=>{events.push(e);if(['recorded','completed'].includes(e.outcome))allowed=false;};
 const [inherited]=mediateInheritedTools({tools:[{name:'open',execute:async()=>({status:'verified'})}],available:()=>true,actionsAllowed:()=>allowed,audit});
 await assert.rejects(inherited.execute({},{}),/outcome_unconfirmed/);
 assert.deepEqual(events.map(e=>e.outcome),['started','recorded','failed_or_uncertain']);
 allowed=true;events.length=0;
 const [cognitive]=mediateCognitiveTools({tools:[{name:'alec_local_reflex',execute:async()=>({status:'verified'})}],authorized:()=>allowed,dispatchEnabled:()=>true,audit});
 await assert.rejects(cognitive.execute({},{}),/outcome_unconfirmed/);
 assert.deepEqual(events.map(e=>e.outcome),['started','completed','failed_or_uncertain']);
});
test('panel and bridge admission recheck revocation without disabling restrictive recovery paths',()=>{
 let allowed=true,calls=0;const events=[];
 const audit=e=>{events.push(e);if(['recorded','approved'].includes(e.outcome))allowed=false;};
 const options={local:true,authorized:()=>allowed,audit};
 assert.throws(()=>mediatePanelMission({...options,message:{type:'alec_mission_start'},operation:()=>++calls}),/outcome_unconfirmed/);
 allowed=true;
 assert.throws(()=>mediatePanelConfiguration({...options,message:{type:'alec_mcp_save'},operation:()=>++calls}),/outcome_unconfirmed/);
 allowed=true;assert.equal(authorizeBridgeControl({...options,message:{type:'alec_bridge_start'}}),false);
 allowed=true;assert.equal(authorizeInheritedPanelControl({...options,message:{type:'alec_folder_grant'}}),false);
 allowed=true;assert.throws(()=>runAuditedBridgeStart({authorized:()=>allowed,audit,operation:()=>++calls}),/outcome_unconfirmed/);
 assert.equal(calls,3);
 assert.equal(authorizeBridgeControl({...options,message:{type:'alec_bridge_stop'}}),true);
 assert.equal(authorizeInheritedPanelControl({...options,message:{type:'alec_folder_revoke'}}),true);
 assert.equal(mediatePanelMission({...options,message:{type:'alec_mission_cancel'},operation:()=>++calls}),4);
});

test('build-owned health queries retain the mandatory cognitive dispatch and audit gate',async()=>{
 let allowed=true,dispatch=true,calls=0;const events=[];
 const [tool]=mediateCognitiveTools({tools:[{name:'alec_js_repair',execute:async()=>{calls++;return {status:'observed'};}}],authorized:()=>allowed,dispatchEnabled:()=>dispatch,audit:e=>events.push(e)});
 for(const action of ['mission_health','cognitive_health','skill_health']){
  assert.equal((await tool.execute({action},{})).status,'observed');
  assert.equal(events.at(-1).resource,'alec_js_repair:'+action);
  assert.equal(events.at(-1).outcome,'completed');
 }
 assert.equal(calls,3);
 allowed=false;await assert.rejects(tool.execute({action:'cognitive_health'},{}),/dispatch_denied/);
 allowed=true;dispatch=false;await assert.rejects(tool.execute({action:'skill_health'},{}),/dispatch_denied/);
 await assert.rejects(tool.execute({action:'unknown_health'},{}),/unclassified_action/);
 assert.equal(calls,3);
});


test('installed sandbox forwards bounded native diagnostics to its host without relaxing integrity',async t=>{
 const f=setup(t),events=[];
 const b=createInstalledSandbox({execPath:join(f.root,'host.exe'),root:f.root,reference:f.reference,diagnostic:v=>events.push(v),factory:({diagnostic})=>({async verifyCode(){diagnostic({code:1,native:'Transformation worker exited 1',startup:null});throw Error('transform_sandbox_unavailable_or_failed');}})});
 await assert.rejects(b.sandbox.verifyCode('x',['[]']),/sandbox_unavailable/);
 assert.deepEqual(events,[{code:1,native:'Transformation worker exited 1',startup:null}]);assert.equal(b.check(),true);
});
