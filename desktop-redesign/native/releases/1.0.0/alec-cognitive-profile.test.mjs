import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPersistentCognitiveProfile} from './alec-cognitive-profile.mjs';
import {createMissionEngine} from './alec-mission-engine.mjs';
const id='12345678-1234-1234-1234-123456789abc';
const DAY=86400000;
function setup(t){
  const root=mkdtempSync(join(tmpdir(),'alec-cognitive-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const file=join(root,'profile.json');let now=1000,cloud=false,allowed=true,missions=[],broken=false,memBroken=false;
  const open=()=>createPersistentCognitiveProfile({file,clock:()=>now,authorize:()=>allowed,
    getMemory:()=>({problem:memBroken?'bad':'',cloud,entries:[{id:'a',status:'approved',text:'Private note'},{id:'b',status:'pending',text:'Pending secret'},{id:'c',status:'approved',text:'conflict'}],conflictIds:['c']}),
    getMissions:()=>{if(broken)throw Error();return missions;},
    getSkills:()=>[{status:'active',name:'Private recipe'}],getTransforms:()=>[{active:true}],getAliases:()=>({aliases:[{name:'Private alias'}]})});
  return {root,file,open,cloud:v=>cloud=v,allow:v=>allowed=v,advance:v=>now+=v,missions:v=>missions=v,broken:v=>broken=v,memBroken:v=>memBroken=v,clock:()=>now};
}
const mission=(state='failed',revision=1,updated=1000)=>({id,revision,updated,goal:'Private document path',state:'failed',steps:[{id:'private_name',operation:'verify_text_file',state}]});
test('persistent identity, explicit consent, distinct authoritative source counts; default never learns or shares',t=>{
  const f=setup(t),s=f.open();f.missions([mission()]);
  const before=s.snapshot();assert.equal(before.episodes.length,0);assert.equal(before.policy.learn,false);
  assert.equal(before.semantic.approved,1);assert.equal(before.semantic.pending,1);
  assert.deepEqual(before.procedural,{recipes:1,transforms:1,aliases:1});
  assert.equal(f.open().snapshot().identity.id,before.identity.id);
  assert.throws(()=>s.modelContext(),/not_authorized/);
  assert.throws(()=>s.setPolicy({learn:true,share:true}),/cloud_consent/);
  assert.equal(s.snapshot().policy.learn,false);
  s.setPolicy({learn:true,share:false});assert.equal(s.snapshot().episodes.length,1);
  f.advance(1);f.missions([mission('verified',2,f.clock())]);s.snapshot();
  const after=f.open().snapshot();assert.equal(after.episodes.length,2);assert.equal(after.lessons[0].failed,1);assert.equal(after.lessons[0].verified,1);
  const raw=readFileSync(f.file,'utf8');for(const value of ['Private note','Pending secret','Private recipe','Private alias','Private document path','private_name'])assert.equal(raw.includes(value),false);
});
test('model context omits all private references and refuses revocation or source failure',t=>{
  const f=setup(t),s=f.open();f.cloud(true);s.setPolicy({learn:true,share:true});f.missions([mission('uncertain')]);
  const result=s.modelContext();assert.equal(result.identity,'ALEC');assert.equal(result.lessons[0].uncertain,1);
  const raw=JSON.stringify(result);assert.ok(!raw.includes(id));assert.ok(!raw.includes(s.snapshot().identity.id));assert.ok(!raw.includes('Private'));
  f.allow(false);assert.throws(()=>s.modelContext(),/not_authorized/);
  f.allow(true);f.cloud(false);assert.throws(()=>s.modelContext(),/not_authorized/);
  f.cloud(true);f.broken(true);assert.throws(()=>s.modelContext(),/not_authorized/);assert.equal(s.snapshot().episodes.length,0);
  f.broken(false);assert.equal(s.snapshot().episodes.length,1);
  f.memBroken(true);assert.throws(()=>s.modelContext(),/not_authorized/);
});
test('forgotten missions and expired episodes disappear; disabling learning clears journal',t=>{
  const f=setup(t),s=f.open();s.setPolicy({learn:true,share:false});f.missions([mission()]);assert.equal(s.snapshot().episodes.length,1);
  f.missions([]);assert.equal(s.snapshot().episodes.length,0);assert.equal(f.open().snapshot().episodes.length,0);
  f.advance(1);f.missions([mission('verified',2,f.clock())]);assert.equal(s.snapshot().episodes.length,1);
  f.advance(31*DAY);assert.equal(s.snapshot().episodes.length,0);
  f.missions([mission('verified',3,f.clock())]);s.snapshot();s.setPolicy({learn:false,share:false});
  assert.equal(f.open().snapshot().episodes.length,0);
});
test('corruption is preserved and no reset or model context is allowed',t=>{
  const f=setup(t);f.open();writeFileSync(f.file,'broken');
  const s=f.open();assert.equal(s.snapshot().available,false);assert.throws(()=>s.setPolicy({learn:true,share:false}),/unavailable/);
  assert.throws(()=>s.modelContext(),/unavailable/);assert.equal(readFileSync(f.file,'utf8'),'broken');
});
test('real mission checkpoints retain failure and verified recovery across restart, without raw goals or args',async t=>{
  const f=setup(t);const file=join(f.root,'missions.json'),profile=f.open();profile.setPolicy({learn:true,share:false});
  const input=join(f.root,'document.txt');writeFileSync(input,'expected');
  const options={file,clock:f.clock,authorize:()=>true,operations:{verify_text_file:{effect:false,normalize:a=>({expected:a.expected}),verify:async a=>readFileSync(input,'utf8')===a.expected}},observed:items=>profile.observe(items)};
  let engine=createMissionEngine(options);
  const step=expected=>({id:'verify',operation:'verify_text_file',args:{expected},dependsOn:[]});
  const item=engine.create('Private goal',[step('wrong')]);await engine.start(item.id).finished;
  f.missions(engine.list());assert.equal(profile.snapshot().lessons[0].failed,1);
  f.advance(1);engine=createMissionEngine(options);engine.replan(item.id,[step('expected')]);await engine.start(item.id).finished;
  f.missions(engine.list());
  const resumed=f.open().snapshot();assert.equal(resumed.lessons[0].failed,1);assert.equal(resumed.lessons[0].verified,1);
  assert.equal(resumed.episodes.length,2);assert.ok(!readFileSync(f.file,'utf8').includes('Private goal'));
  engine.forget(item.id);f.missions(engine.list());assert.equal(f.open().snapshot().episodes.length,0);
});


test('existing profile handles immediately respect persisted consent revocation and never resurrect episodes',t=>{
 const f=setup(t),first=f.open(),second=f.open();
 f.cloud(true);first.setPolicy({learn:true,share:true});f.missions([mission()]);
 assert.equal(second.modelContext().lessons[0].failed,1);
 const identity=first.snapshot().identity.id;
 first.setPolicy({learn:false,share:false});
 assert.throws(()=>second.modelContext(),/not_authorized/);
 second.observe([mission()]);
 const reopened=f.open().snapshot();
 assert.equal(reopened.identity.id,identity);
 assert.deepEqual(reopened.policy,{learn:false,share:false,retentionDays:30});
 assert.deepEqual(reopened.episodes,[]);
});
test('concurrent consent mutation during source access cannot overwrite a newer profile',t=>{
 const f=setup(t),first=f.open();
 f.cloud(true);first.setPolicy({learn:true,share:true});
 let revoke=false;
 const second=createPersistentCognitiveProfile({file:f.file,clock:f.clock,authorize:()=>true,
  getMemory:()=>{if(revoke){revoke=false;first.setPolicy({learn:false,share:false});}return {cloud:true,entries:[]};},
  getMissions:()=>[mission()],getSkills:()=>[],getTransforms:()=>[],getAliases:()=>({aliases:[]})});
 revoke=true;
 assert.throws(()=>second.modelContext(),/not_authorized/);
 assert.equal(f.open().snapshot().policy.learn,false);
});
test('writer lock preserves original identity and policy on interrupted write; no automatic lock removal',t=>{
 const f=setup(t),s=f.open(),before=readFileSync(f.file,'utf8');
 const lock=f.file+'.writer-lock';mkdirSync(lock);
 assert.throws(()=>s.setPolicy({learn:true,share:false}),/writer_busy_or_interrupted/);
 assert.equal(readFileSync(f.file,'utf8'),before);
 assert.equal(f.open().snapshot().policy.learn,false);
 rmSync(lock,{recursive:true});
 s.setPolicy({learn:true,share:false});
 assert.equal(f.open().snapshot().policy.learn,true);
});
test('already-open profile refuses corruption or deletion instead of silently resetting identity',t=>{
 const f=setup(t),s=f.open();
 writeFileSync(f.file,'corrupted');
 assert.equal(s.snapshot().available,false);
 assert.throws(()=>s.setPolicy({learn:true,share:false}),/unavailable/);
 assert.equal(readFileSync(f.file,'utf8'),'corrupted');
});
