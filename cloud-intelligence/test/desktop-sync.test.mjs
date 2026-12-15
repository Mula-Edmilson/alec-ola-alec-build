import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createDesktopCloudSync,requireSnapshotSource} from '../src/desktop-sync.mjs';
import {decryptRecord} from '../src/client.mjs';
const deviceId='12345678-1234-1234-1234-123456789abc',profile={deviceId,endpoint:'https://alec-cloud-intelligence.example.workers.dev/'};
const memory={retentionDays:0,entries:[{id:'abcdefab-abcd-abcd-abcd-abcdefabcdef',category:'note',status:'approved',text:'Synthetic fixture'}]};
const mission=[{id:'abcdefab-abcd-abcd-abcd-abcdefabcdef',revision:1,updated:1000,state:'ready',steps:[{state:'pending'}]}];
const heal={scope:'approved_restricted_data_programs_and_javascript_modules',generalCodeRepair:false,state:'disabled',enabled:false,authorized:true,auditAvailable:true,sandboxIntegrity:true,dispatchEnabled:true,configured:0,active:0,unavailable:0,javascriptModules:{modules:[]}};
test('single idle coordinator rotates kinds and denies all network and vault work when revoked or busy',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'alec-cloud-host-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 let enabled=new Set(),allow=true,idle=true,loads=0,requests=0,hold;
 const key='a'.repeat(64),token='b'.repeat(64),records=new Map(),events=[];
 const credentialStore={load:async name=>{loads++;return name==='cloud-backup-token'?token:key;}};
 const fetcher=async(url,opts)=>{
  requests++;
  if(hold)await hold;
  const path=new URL(url).pathname;
  if(opts.method==='GET'){
   const kind=path.split('/')[3],record=records.get(kind);
   return record?Response.json({record}):Response.json({error:'not_found'},{status:404});
  }
  const m=JSON.parse(opts.body);
  assert.equal(m.id,'desktop-'+deviceId);
  const payload=await decryptRecord({kind:m.kind,id:m.id,revision:m.baseRevision+1,ciphertext:m.ciphertext,keyBytes:Buffer.from(key,'hex')});
  assert.ok(payload);
  records.set(m.kind,{kind:m.kind,record_id:m.id,revision:m.baseRevision+1,deleted:0,ciphertext:m.ciphertext,expires_at:null});
  return Response.json({receipt:{kind:m.kind,record_id:m.id,revision:m.baseRevision+1,deleted:0,seq:requests}});
 };
 const sync=createDesktopCloudSync({profile,credentialStore,files:Object.fromEntries(['memory','mission','heal'].map(k=>[k,join(dir,k+'.json')])),getSnapshots:{memory:()=>memory,mission:()=>mission,heal:()=>heal},enabled:k=>enabled.has(k),authorize:()=>allow,idle:()=>idle,audit:(k,o)=>events.push([k,o]),fetcher});
 assert.equal((await sync.tick()).status,'disabled');assert.equal(loads,0);
 enabled=new Set(['memory','mission','heal']);idle=false;
 assert.equal((await sync.tick()).status,'disabled');assert.equal(requests,0);
 idle=true;
 for(const kind of ['memory','mission','heal'])assert.deepEqual(await sync.tick(),{kind,status:'backed_up'});
 assert.deepEqual(sync.status(),{memory:'backed_up',mission:'backed_up',heal:'backed_up'});
 assert.equal(records.size,3);
 let release;hold=new Promise(r=>release=r);
 const pending=sync.tick();
 assert.equal((await sync.tick()).status,'busy');
 hold=null;release();assert.equal((await pending).status,'current');
 const before=requests;allow=false;assert.equal((await sync.tick()).status,'disabled');assert.equal(requests,before);
 assert.deepEqual(sync.status(),{memory:'disabled',mission:'disabled',heal:'disabled'});
 assert.ok(events.some(e=>e[0]==='heal'&&e[1]==='recorded'));
});
test('missing source file cannot be treated as an intentional empty snapshot',t=>{
 const dir=mkdtempSync(join(tmpdir(),'alec-cloud-source-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'memory.json');
 assert.throws(()=>requireSnapshotSource(file));
 assert.throws(()=>requireSnapshotSource(dir));
 writeFileSync(file,'{}');assert.doesNotThrow(()=>requireSnapshotSource(file));
});
test('generated Desktop glue imports and packages both checkpoint modules',()=>{
 const glue=readFileSync(new URL('../../desktop-redesign/native/releases/1.0.0/mission-sidekick.inc',import.meta.url),'utf8');
 const apply=readFileSync(new URL('../../desktop-redesign/native/releases/1.0.0/apply-mission-engine.mjs',import.meta.url),'utf8');
 assert.match(glue,/ALEC_CLOUD_CHECKPOINTS_ENABLED/);
 assert.match(glue,/requireSnapshotSource\(alecPath\.join\(dir,'alec-adaptive-memory\.json'\)\)/);
 assert.match(glue,/mission:.*alecMissions\(\)\.list\(\)/);
 assert.match(glue,/heal:\(\)=>alecAutoHealStatus\(\)/);
 assert.match(apply,/checkpoint-backup\.mjs/);assert.match(apply,/desktop-sync\.mjs/);
});
