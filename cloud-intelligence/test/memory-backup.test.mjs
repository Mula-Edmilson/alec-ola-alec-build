import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import worker from '../src/worker.mjs';
import {createMemoryBackup,parseBackupProfile,selectBackupSnapshot,readCloudMemoryRecovery,validateRecoverySnapshot} from '../src/memory-backup.mjs';
import {createCloudClient} from '../src/client.mjs';
const deviceId='12345678-1234-1234-1234-123456789abc';
const id='abcdefab-abcd-abcd-abcd-abcdefabcdef';
const profile={deviceId,endpoint:'https://alec-cloud-intelligence.example.workers.dev/'};
const entry={id,category:'preference',status:'approved',text:'Prefiro chá',provenance:{source:'conversation_typed',createdAt:1000}};
const snapshot=entries=>({retentionDays:0,entries});
function setup(t){
 const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());
 sqlite.exec('PRAGMA foreign_keys=ON');
 for(const name of ['0001_initial.sql','0002_job_observations.sql'])sqlite.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
 const DB={prepare(sql){return {bind(...args){const s=sqlite.prepare(sql);return {
   async first(){return s.get(...args)??null;},async all(){return {success:true,results:s.all(...args)};},
   async run(){const r=s.run(...args);return {success:true,meta:{changes:Number(r.changes)}};}
 };}}}};
 const token=randomBytes(32).toString('hex'),key=randomBytes(32).toString('hex');
 sqlite.prepare('INSERT INTO cloud_devices(device_id,token_digest,device_type,scopes,created_at) VALUES(?,?,?,?,?)')
 .run(deviceId,createHash('sha256').update(token).digest('hex'),'desktop',JSON.stringify(['memory:read','memory:write']),1000);
 const env={DB,ALEC_CLOUD_ENABLED:'1'};
 const dir=mkdtempSync(join(tmpdir(),'alec-backup-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 let state=snapshot([entry]),allowed=true,loads=0,lose=false,changeBeforeWrite=false,now=Date.now();
 const events=[],requests=[];
 const credentialStore={async load(name,target){
  loads++;assert.equal(target,profile.endpoint+':'+deviceId);
  return name==='cloud-backup-token'?token:key;
 }};
 const fetcher=async(url,opts)=>{
  requests.push(opts.method);
  const response=await worker.fetch(new Request(url,opts),env);
  if(lose&&opts.method==='POST'){lose=false;assert.equal(response.status,200);throw Error('lost response');}
  return response;
 };
 const open=(name='queue.json')=>createMemoryBackup({profile,credentialStore,file:join(dir,name),getSnapshot:()=>state,
 authorize:()=>allowed,audit:outcome=>events.push(outcome),clock:()=>now,fetcher});
 const client=createCloudClient({endpoint:profile.endpoint,enabled:()=>true,authorize:()=>true,getToken:()=>token,getKey:()=>Buffer.from(key,'hex'),fetcher});
 const recover=()=>readCloudMemoryRecovery({profile,credentialStore,authorize:()=>allowed,audit:v=>events.push(v),fetcher,clock:()=>now});
 return {sqlite,open,client,recover,events,requests,loads:()=>loads,allow:v=>allowed=v,set:v=>state=v,lose:()=>lose=true,advance:n=>now+=n};
}
test('profile pinned to named Worker; default off, no credentials or network',async t=>{
 assert.equal(parseBackupProfile(undefined),null);
 assert.throws(()=>parseBackupProfile(JSON.stringify({...profile,endpoint:'https://example.com/'})),/profile_invalid/);
 const f=setup(t);f.allow(false);
 assert.deepEqual(await f.open().run(),{status:'disabled'});
 assert.equal(f.loads(),0);assert.equal(f.requests.length,0);
});
test('approved eligible memories only; expiry and conflict rules',()=>{
 const other={...entry,id:'11111111-1111-1111-1111-111111111111',status:'pending'};
 assert.equal(selectBackupSnapshot(snapshot([entry,other])).payload.entries.length,1);
 assert.equal(selectBackupSnapshot({...snapshot([entry]),conflictIds:[id]}).payload.entries.length,0);
 const now=Date.now(),expiresAt=now+90000;
 assert.equal(selectBackupSnapshot({retentionDays:30,entries:[{...entry,expiresAt}]},now).expiresAt,Math.floor(expiresAt/1000));
 assert.throws(()=>selectBackupSnapshot(snapshot([{...entry,text:'password secret'}])),/cloud_memory_invalid/);
});
test('automatic snapshot backup, idempotent replay, change and deletion propagate',async t=>{
 const f=setup(t),recordId='desktop-'+deviceId;
 assert.equal((await f.open().run()).status,'backed_up');
 assert.equal((await f.open().run()).status,'current');
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM cloud_changes').get().n,1);
 assert.ok(!JSON.stringify(f.sqlite.prepare('SELECT * FROM cloud_records').all()).includes(entry.text));
 f.set(snapshot([{...entry,text:'Prefiro café'}]));
 assert.equal((await f.open().run()).status,'backed_up');
 assert.equal((await f.client.read('memory',recordId)).payload.entries[0].text,'Prefiro café');
 f.set(snapshot([]));assert.equal((await f.open().run()).status,'backed_up');
 assert.deepEqual((await f.client.read('memory',recordId)).payload.entries,[]);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM cloud_changes').get().n,3);
 assert.equal(f.events.filter(x=>x==='failed_or_uncertain').length,0);
});
test('lost acknowledgement recovered without duplicate; changed local source supersedes old queued ciphertext',async t=>{
 const f=setup(t);f.lose();
 assert.equal((await f.open().run()).status,'unverified');
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM cloud_changes').get().n,1);
 assert.equal((await f.open().run()).status,'current');
 f.set(snapshot([{...entry,text:'Prefiro café'}]));f.lose();
 assert.equal((await f.open().run()).status,'unverified');
 f.set(snapshot([{...entry,text:'Prefiro sumo'}]));
 assert.equal((await f.open().run()).status,'backed_up');
 assert.equal((await f.client.read('memory','desktop-'+deviceId)).payload.entries[0].text,'Prefiro sumo');
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM cloud_changes').get().n,3);
});
test('expired unknown revision requires review; backup record ownership enforced',async t=>{
 const f=setup(t);await f.open().run();
 f.sqlite.prepare('UPDATE cloud_records SET revision=2,expires_at=1,request_id=? WHERE record_id=?').run('expiry-test','desktop-'+deviceId);
 const read=await f.client.read('memory','desktop-'+deviceId);
 assert.equal(read.expired,true);assert.equal(read.payload,undefined);
 assert.equal((await f.open().run()).status,'review_required');
 const wrong=await f.client.seal({kind:'memory',id:'desktop-other',baseRevision:0,payload:{version:1,entries:[]}});
 await assert.rejects(f.client.submit(wrong),e=>e.status===403);
});

test('missing local lineage never overwrites cloud backup; recovery reads only',async t=>{
 const f=setup(t);assert.equal((await f.open().run()).status,'backed_up');
 f.set(snapshot([]));assert.equal((await f.open('fresh.json').run()).status,'review_required');
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM cloud_changes').get().n,1);
 const before=f.requests.length;
 const recovered=await f.recover();
 assert.equal(recovered.revision,1);assert.equal(recovered.entries[0].text,entry.text);
 assert.equal(recovered.entries[0].status,'approved');assert.deepEqual(f.requests.slice(before),['GET']);
 f.allow(false);await assert.rejects(f.recover(),/not_authorized/);
 f.allow(true);f.set(snapshot(recovered.entries));
 assert.equal((await f.open('fresh.json').run()).status,'current');
 f.set(snapshot([]));assert.equal((await f.open('fresh.json').run()).status,'backed_up');
 assert.deepEqual((await f.client.read('memory','desktop-'+deviceId)).payload.entries,[]);
});
test('recovery rejects altered shape, invalid provenance and expired data',()=>{
 const p=selectBackupSnapshot(snapshot([entry])).payload;
 assert.throws(()=>validateRecoverySnapshot({...p,history:[]},null),/recovery_invalid/);
 assert.throws(()=>validateRecoverySnapshot({...p,entries:[{...p.entries[0],text:'senha privada'}]},null));
 assert.throws(()=>validateRecoverySnapshot({...p,entries:[{...p.entries[0],expiresAt:1}]},1),/recovery_invalid/);
});
