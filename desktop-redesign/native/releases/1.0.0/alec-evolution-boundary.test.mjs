import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInstalledSandbox,createScopedApproval,SANDBOX_FILES,hashRegularFile} from './alec-evolution-boundary.mjs';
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
  await ready;assert.equal(boundary.authorize('activate','clean'),false);allowed=false;release();await running;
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
