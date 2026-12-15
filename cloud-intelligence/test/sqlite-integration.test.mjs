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
 for(const name of ['0001_initial.sql','0002_job_observations.sql'])sqlite.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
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
