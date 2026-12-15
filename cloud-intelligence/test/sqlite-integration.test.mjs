// Integration on real SQLite using a D1-shaped adapter. No network or Cloudflare
// credentials. D1 remote SQL evidence remains separate from this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash,randomBytes} from 'node:crypto';
import worker from '../src/worker.mjs';
import {createCloudClient} from '../src/client.mjs';
import {createDurableOutbox} from '../src/outbox.mjs';
import {runScheduledAgent} from '../src/scheduled-agent.mjs';
import {createCheckpointBackup,selectMissionCheckpoint,selectHealCheckpoint,validateCheckpoint,compareCheckpoint} from '../src/checkpoint-backup.mjs';
import {createMissionEngine} from '../../desktop-redesign/native/releases/1.0.0/alec-mission-engine.mjs';
import {createMissionArchiveBackup,readMissionArchive,stageMissionArchive,provisionMissionRecoveryKey,readMissionStore,selectMissionArchive} from '../src/mission-archive.mjs';

function adapter(sqlite){
 function prepare(sql){
  return {bind(...args){
   const statement=sqlite.prepare(sql);
   return {
    async first(){return statement.get(...args)??null;},
    async all(){return {success:true,results:statement.all(...args)};},
    async run(){const result=statement.run(...args);return {success:true,meta:{changes:Number(result.changes)}};}
   };
  }};
 }
 return {prepare,async batch(statements){
  sqlite.exec('BEGIN IMMEDIATE');
  try{const results=[];for(const s of statements)results.push(await s.run());sqlite.exec('COMMIT');return results;}
  catch(e){sqlite.exec('ROLLBACK');throw e;}
 }};
}
function setup(t){
 const sqlite=new DatabaseSync(':memory:');
 t.after(()=>sqlite.close());
 sqlite.exec('PRAGMA foreign_keys=ON');
 for(const name of ['0001_initial.sql','0002_job_observations.sql','0003_pair_grants.sql'])sqlite.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
 const env={DB:adapter(sqlite),ALEC_CLOUD_ENABLED:'1',ALEC_AGENT_ENABLED:'1'};
 const key=randomBytes(32),token=randomBytes(32).toString('hex'),id='device-test';
 const digest=createHash('sha256').update(token).digest('hex');
 sqlite.prepare('INSERT INTO cloud_devices(device_id,token_digest,device_type,scopes,created_at) VALUES(?,?,?,?,?)')
  .run(id,digest,'desktop',JSON.stringify(['memory:read','memory:write']),Math.floor(Date.now()/1000));
 const localFetch=(url,options)=>worker.fetch(new Request(url,options),env);
 const client=(fetcher=localFetch)=>createCloudClient({endpoint:'https://synthetic.invalid/',enabled:()=>true,authorize:()=>true,getToken:()=>token,getKey:()=>key,fetcher});
 return {sqlite,env,client,localFetch,token,id};
}
test('encrypted API round trip, idempotency, revision conflict, tombstone and revocation with real SQLite',async t=>{
 const f=setup(t),c=f.client();
 const payload={text:'synthetic memory only',category:'note'};
 const mutation=await c.seal({kind:'memory',id:'record1',baseRevision:0,payload});
 const first=await c.submit(mutation),replayed=await c.submit(mutation);
 assert.equal(first.seq,replayed.seq);
 assert.deepEqual((await c.read('memory','record1')).payload,payload);
 assert.ok(!JSON.stringify(f.sqlite.prepare('SELECT * FROM cloud_records').all()).includes(payload.text));
 const conflict=await c.seal({kind:'memory',id:'record1',baseRevision:0,payload:{text:'other'}});
 await assert.rejects(c.submit(conflict),e=>e.status===409);
 const next=await c.seal({kind:'memory',id:'record1',baseRevision:1,payload:{text:'updated'}});
 assert.equal((await c.submit(next)).revision,2);
 assert.equal((await c.read('memory','record1')).payload.text,'updated');
 const deletion={kind:'memory',id:'record1',baseRevision:2,ciphertext:null,deleted:true,expiresAt:null};
 assert.equal((await c.submit(deletion)).revision,3);
 assert.equal((await c.read('memory','record1')).deleted,true);
 assert.equal(f.sqlite.prepare('SELECT ciphertext FROM cloud_records').get().ciphertext,null);
 const page=await c.changes(0);
 assert.deepEqual(page.changes.map(x=>x.revision),[1,2,3]);
 assert.equal((await c.changes(page.nextCursor)).changes.length,0);
 const resurrect=await c.seal({kind:'memory',id:'record1',baseRevision:3,payload});
 await assert.rejects(c.submit(resurrect),e=>e.status===409);
 f.sqlite.prepare('UPDATE cloud_devices SET revoked_at=unixepoch() WHERE device_id=?').run(f.id);
 await assert.rejects(c.read('memory','record1'),e=>e.status===401);
});
test('scope denial does not create or disclose records',async t=>{
 const f=setup(t),c=f.client();
 const mutation=await c.seal({kind:'mission',id:'mission1',baseRevision:0,payload:{state:'synthetic'}});
 await assert.rejects(c.submit(mutation),e=>e.status===403);
 await assert.rejects(c.read('mission','mission1'),e=>e.status===403);
 assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM cloud_records').get().n,0);
 assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM cloud_audit WHERE outcome='denied'").get().n,2);
});
test('durable queue reconciles lost response after actual API write without duplicate effect',async t=>{
 const f=setup(t),dir=mkdtempSync(join(tmpdir(),'alec-cloud-integration-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 let now=1000,lose=true;
 const c=f.client(async(url,opts)=>{
  const response=await f.localFetch(url,opts);
  if(lose&&opts.method==='POST'){lose=false;assert.equal(response.status,200);throw Error('synthetic lost response');}
  return response;
 });
 const open=()=>createDurableOutbox({file:join(dir,'queue.json'),client:c,authorize:()=>true,clock:()=>now});
 const sealed=await c.seal({kind:'memory',id:'record2',baseRevision:0,payload:{text:'synthetic'}});
 open().enqueue(sealed);
 assert.equal((await open().flushOne()).status,'unverified');
 assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM cloud_changes').get().n,1);
 now+=60000;
 assert.equal((await open().flushOne()).status,'acknowledged');
 assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM cloud_changes').get().n,1);
 assert.deepEqual(open().status(),[]);
});
test('scheduled metadata job commits observation and reschedules through real SQL transaction',async t=>{
 const f=setup(t),n=2000000000;
 f.sqlite.prepare("INSERT INTO cloud_jobs(job_id,job_type,status,next_run_at,updated_at) VALUES('testjob','mission_monitor','pending',?,?)").run(n,n);
 assert.deepEqual(await runScheduledAgent(f.env,{clock:()=>n}),{status:'observed',processed:1,skipped:0});
 const job=f.sqlite.prepare('SELECT status,attempts,next_run_at,lease_until FROM cloud_jobs').get();
 assert.equal(job.status,'pending');assert.equal(job.attempts,1);assert.equal(job.next_run_at,n+3600);assert.equal(job.lease_until,null);
 const row=f.sqlite.prepare('SELECT sampled,attempt FROM cloud_job_observations').get();
 assert.equal(row.sampled,0);assert.equal(row.attempt,1);
 assert.equal((await runScheduledAgent(f.env,{clock:()=>n})).processed,0);
});

test('paired Android can only read assigned desktop snapshot and cannot write even with broad scopes',async t=>{
 const f=setup(t);
 const owner='owner-one', other='owner-two', phone='phone-one';
 const ownerToken=randomBytes(32).toString('hex'),otherToken=randomBytes(32).toString('hex'),phoneToken=randomBytes(32).toString('hex');
 const insert=f.sqlite.prepare('INSERT INTO cloud_devices(device_id,token_digest,device_type,scopes,created_at) VALUES(?,?,?,?,?)');
 for(const [id,token,type,scopes] of [[owner,ownerToken,'desktop',['memory:read','memory:write']],[other,otherToken,'desktop',['memory:read','memory:write']],[phone,phoneToken,'android',['memory:read']]]){
  insert.run(id,createHash('sha256').update(token).digest('hex'),type,JSON.stringify(scopes),1000);
 }
 const key=randomBytes(32);
 const c=token=>createCloudClient({endpoint:'https://synthetic.invalid/',enabled:()=>true,authorize:()=>true,getToken:()=>token,getKey:()=>key,fetcher:f.localFetch});
 const a=c(ownerToken),b=c(otherToken),p=c(phoneToken);
 await a.submit(await a.seal({kind:'memory',id:'desktop-'+owner,baseRevision:0,payload:{entries:['synthetic owner']}}));
 await b.submit(await b.seal({kind:'memory',id:'desktop-'+other,baseRevision:0,payload:{entries:['synthetic other']}}));
 await assert.rejects(a.read('memory','desktop-'+other),e=>e.status===403);
 await assert.rejects(b.read('memory','desktop-'+owner),e=>e.status===403);
 assert.deepEqual((await a.changes()).changes.filter(x=>x.record_id.startsWith('desktop-')).map(x=>x.record_id),['desktop-'+owner]);
 assert.deepEqual((await b.changes()).changes.filter(x=>x.record_id.startsWith('desktop-')).map(x=>x.record_id),['desktop-'+other]);
 await assert.rejects(p.read('memory','desktop-'+owner),e=>e.status===403);
 assert.equal((await p.changes()).changes.length,0);
 f.sqlite.prepare('INSERT INTO cloud_pair_grants(reader_id,owner_id,record_id,created_at) VALUES(?,?,?,?)').run(phone,owner,'desktop-'+owner,1000);
 assert.deepEqual((await p.read('memory','desktop-'+owner)).payload.entries,['synthetic owner']);
 await assert.rejects(p.read('memory','desktop-'+other),e=>e.status===403);
 assert.deepEqual((await p.changes()).changes.map(x=>x.record_id),['desktop-'+owner]);
 f.sqlite.prepare("UPDATE cloud_devices SET scopes=? WHERE device_id=?").run('["memory:read","memory:write","mission:read"]',phone);
 await assert.rejects(p.submit(await p.seal({kind:'memory',id:'arbitrary',baseRevision:0,payload:{}})),e=>e.status===403);
 await assert.rejects(p.read('mission','arbitrary'),e=>e.status===403);
 f.sqlite.prepare('UPDATE cloud_pair_grants SET revoked_at=1001 WHERE reader_id=?').run(phone);
 await assert.rejects(p.read('memory','desktop-'+owner),e=>e.status===403);
 assert.equal((await p.changes()).changes.length,0);
});

test('encrypted mission and heal checkpoints: real SQLite, isolated owners, no executable data, no automatic resume',async t=>{
 const f=setup(t),deviceId='12345678-1234-1234-1234-123456789abc',other='abcdefab-abcd-abcd-abcd-abcdefabcdef',endpoint='https://alec-cloud-intelligence.example.workers.dev/';
 const scopes=['memory:read','memory:write','mission:read','mission:write','heal:read','heal:write'];
 const token=randomBytes(32).toString('hex'),otherToken=randomBytes(32).toString('hex'),key=randomBytes(32).toString('hex');
 const insert=f.sqlite.prepare('INSERT INTO cloud_devices(device_id,token_digest,device_type,scopes,created_at) VALUES(?,?,?,?,?)');
 for(const [id,secret] of [[deviceId,token],[other,otherToken]])insert.run(id,createHash('sha256').update(secret).digest('hex'),'desktop',JSON.stringify(scopes),1000);
 const dir=mkdtempSync(join(tmpdir(),'alec-checkpoint-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 let allowed=true,requests=0;
 const profile={endpoint,deviceId},credentialStore={load:async name=>name==='cloud-backup-token'?token:key};
 const fetcher=(u,o)=>{requests++;return f.localFetch(u,o)};
 const engine=createMissionEngine({file:join(dir,'missions.json'),operations:{fixture:{normalize:args=>args,effect:false,execute:async()=>({})}},authorize:()=>true});
 engine.create('private goal fixture',[{id:'step-a',operation:'fixture',args:{path:'private-file'},dependsOn:[]}]);
 const heal={scope:'approved_restricted_data_programs_and_javascript_modules',generalCodeRepair:false,state:'monitoring',enabled:true,authorized:true,auditAvailable:true,sandboxIntegrity:true,dispatchEnabled:true,configured:1,active:1,unavailable:0,javascriptModules:{modules:[{id:'private-module',state:'active',digest:'a'.repeat(64),code:'private-code'}]}};
 const backup=(kind,file=kind)=>createCheckpointBackup({kind,profile,credentialStore,file:join(dir,file+'.json'),getSnapshot:()=>kind==='mission'?engine.list():heal,authorize:()=>allowed,audit:()=>{},fetcher});
 assert.equal((await backup('mission').run()).status,'backed_up');
 assert.equal((await backup('heal').run()).status,'backed_up');
 assert.equal((await backup('mission').run()).status,'current');
 const client=secret=>createCloudClient({endpoint,enabled:()=>true,authorize:()=>true,getToken:()=>secret,getKey:()=>Buffer.from(key,'hex'),fetcher});
 const a=client(token),b=client(otherToken);
 const mission=(await a.read('mission','desktop-'+deviceId)).payload,remoteHeal=(await a.read('heal','desktop-'+deviceId)).payload;
 assert.deepEqual(mission,selectMissionCheckpoint(engine.list()).payload);
 assert.deepEqual(remoteHeal,selectHealCheckpoint(heal).payload);
 assert.deepEqual(compareCheckpoint('mission',mission,engine.list()),{status:'matches_local',resumeAuthorized:false});
 assert.deepEqual(compareCheckpoint('mission',mission,[]),{status:'review_required',resumeAuthorized:false});
 assert.throws(()=>validateCheckpoint('heal',{...remoteHeal,code:'private-code'},null));
 assert.doesNotMatch(JSON.stringify([mission,remoteHeal]),/private-|step-a|fixture/);
 for(const kind of ['mission','heal']){
  await assert.rejects(b.read(kind,'desktop-'+deviceId),e=>e.status===403);
  await assert.rejects(b.submit(await b.seal({kind,id:'desktop-'+deviceId,baseRevision:1,payload:{}})),e=>e.status===403);
 }
 assert.equal((await b.changes()).changes.length,0);
 engine.cancel(engine.list()[0].id);
 assert.equal((await backup('mission','fresh').run()).status,'review_required');
 assert.equal((await backup('mission').run()).status,'backed_up');
 const before=requests;allowed=false;assert.equal((await backup('heal').run()).status,'disabled');assert.equal(requests,before);
});

test('agent job provisioning is disabled, idempotent, and does not activate existing jobs',async t=>{
 const f=setup(t);
 const migration=readFileSync(new URL('../migrations/0004_disabled_agent_jobs.sql',import.meta.url),'utf8');
 f.sqlite.exec(migration);
 assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM cloud_jobs WHERE status='disabled'").get().n,4);
 assert.equal((await runScheduledAgent(f.env,{clock:()=>2000000000})).processed,0);
 f.sqlite.prepare("UPDATE cloud_jobs SET status='pending',next_run_at=2000000000 WHERE job_id='alec-reflection'").run();
 f.sqlite.exec(migration);
 assert.equal(f.sqlite.prepare("SELECT status FROM cloud_jobs WHERE job_id='alec-reflection'").get().status,'pending');
 assert.equal((await runScheduledAgent(f.env,{clock:()=>2000000000})).processed,1);
 assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM cloud_jobs WHERE status='disabled'").get().n,3);
});

test('explicit mission archive preserves full encrypted local state, separate key, owner fence and non-executable staging',async t=>{
 const f=setup(t),deviceId='12345678-1234-1234-1234-123456789abc',other='abcdefab-abcd-abcd-abcd-abcdefabcdef',endpoint='https://alec-cloud-intelligence.example.workers.dev/';
 const scope=['memory:read','memory:write','mission:read','mission:write'];
 const token=randomBytes(32).toString('hex'),otherToken=randomBytes(32).toString('hex'),memoryKey=randomBytes(32).toString('hex');
 const insert=f.sqlite.prepare('INSERT INTO cloud_devices(device_id,token_digest,device_type,scopes,created_at) VALUES(?,?,?,?,?)');
 for(const [id,secret] of [[deviceId,token],[other,otherToken]])insert.run(id,createHash('sha256').update(secret).digest('hex'),'desktop',JSON.stringify(scope),1000);
 const dir=mkdtempSync(join(tmpdir(),'alec-archive-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'missions.json'),profile={endpoint,deviceId},vault=new Map([['cloud-backup-token',token],['cloud-backup-key',memoryKey]]);
 const credentialStore={load:async name=>vault.get(name),save:async(name,target,v)=>vault.set(name,v)};
 let allowed=true;const opts={profile,credentialStore,authorize:()=>allowed,audit:()=>{},fetcher:f.localFetch};
 assert.equal((await provisionMissionRecoveryKey(opts)).status,'provisioned');
 assert.notEqual(vault.get('cloud-mission-recovery-key'),memoryKey);
 assert.equal((await provisionMissionRecoveryKey(opts)).status,'existing');
 const engine=createMissionEngine({file,operations:{fixture:{normalize:args=>args,effect:false,verify:async()=>true}},authorize:()=>true});
 engine.create('private goal fixture',[{id:'step-a',operation:'fixture',args:{path:'private-file'},dependsOn:[]}]);
 const backup=()=>createMissionArchiveBackup({...opts,file:join(dir,'queue.json'),getSnapshot:()=>readMissionStore(file)});
 assert.equal((await backup().run()).status,'backed_up');assert.equal((await backup().run()).status,'current');
 const remote=await readMissionArchive(opts);
 assert.deepEqual(remote.payload.store,readMissionStore(file));
 assert.doesNotMatch(JSON.stringify(f.sqlite.prepare('SELECT * FROM cloud_records').all()),/private-file|private goal/);
 const client=(secret,key)=>createCloudClient({endpoint,enabled:()=>true,authorize:()=>true,getToken:()=>secret,getKey:()=>Buffer.from(key,'hex'),fetcher:f.localFetch});
 await assert.rejects(client(otherToken,vault.get('cloud-mission-recovery-key')).read('mission','desktop-'+deviceId+'-recovery'),e=>e.status===403);
 assert.equal((await client(otherToken,memoryKey).changes()).changes.length,0);
 await assert.rejects(client(token,memoryKey).read('mission','desktop-'+deviceId+'-recovery'));
 const target=join(dir,'candidate.mission-recovery-review.json'),receipt=stageMissionArchive({target,verified:remote,authorize:()=>true});
 assert.equal(receipt.resumeAuthorized,false);
 assert.equal(JSON.parse(readFileSync(target,'utf8')).resumeAuthorized,false);
 assert.throws(()=>stageMissionArchive({target,verified:remote,authorize:()=>true}));
 assert.throws(()=>stageMissionArchive({target:file,verified:remote,authorize:()=>true}));
 assert.throws(()=>selectMissionArchive({...remote.payload.store,missions:[{...remote.payload.store.missions[0],goal:'password: fixture'}]}));
 allowed=false;await assert.rejects(readMissionArchive(opts),/denied/);
});
