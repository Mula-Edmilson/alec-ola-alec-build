import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptRecord} from '../src/client.mjs';
import {searchCloudMemory,reviewCloudCheckpoint} from '../src/cloud-recovery-review.mjs';
import {createLocalCloudEmbedder} from '../src/local-cloud-embeddings.mjs';
import {createCloudRecallCache} from '../src/recall-cache.mjs';
import {readFileSync} from 'node:fs';
import {selectMissionCheckpoint} from '../src/checkpoint-backup.mjs';
import {selectBackupSnapshot} from '../src/memory-backup.mjs';
const profile={endpoint:'https://alec-cloud-intelligence.example.workers.dev/',deviceId:'12345678-1234-1234-1234-123456789abc'};
const key='a'.repeat(64),token='b'.repeat(64),id='desktop-'+profile.deviceId;
const entries=[{id:'abcdefab-abcd-abcd-abcd-abcdefabcdef',category:'note',text:'Preferência por interfaces minimalistas',status:'approved'},{id:'aabbccdd-abcd-abcd-abcd-abcdefabcdef',category:'project',text:'Aplicação de inventário Aurora',status:'approved'}];
const snapshot=()=>({retentionDays:0,entries});
async function fixture(kind,payload){
 const ciphertext=await encryptRecord({kind,id,revision:2,payload,keyBytes:Buffer.from(key,'hex')});let allowed=true,requests=0;const audit=[];
 const options={profile,credentialStore:{load:async name=>name==='cloud-backup-token'?token:key},authorize:()=>allowed,audit:v=>audit.push(v),fetcher:async(u,o)=>{requests++;assert.equal(o.method,'GET');assert.equal(new URL(u).pathname,'/v1/records/'+kind+'/'+id);assert.equal(o.body,undefined);return Response.json({record:{kind,record_id:id,revision:2,deleted:0,expires_at:null,ciphertext}})}};
 return {options,audit,requests:()=>requests,revoke:()=>{allowed=false}};
}
test('cloud search authenticates snapshot, uses local embeddings, excludes deleted local records and never writes',async()=>{
 const f=await fixture('memory',selectBackupSnapshot(snapshot()).payload);
 const a=await searchCloudMemory({...f.options,query:'minimalistas',localSnapshot:snapshot});assert.equal(a.matches.length,1);assert.equal(a.matches[0].id,entries[0].id);
 const b=await searchCloudMemory({...f.options,query:'stock',embed:async input=>{assert.equal(input.length,2);return [[1,0],[1,0]];},localSnapshot:()=>({retentionDays:0,entries:[entries[1]]})}).catch(e=>{throw e});
 assert.equal(b.matches.length,1);assert.equal(b.matches[0].id,entries[1].id);
 assert.equal(f.requests(),2);
 await assert.rejects(searchCloudMemory({...f.options,query:'Aurora',minRevision:3}),/revision/);
 f.revoke();await assert.rejects(searchCloudMemory({...f.options,query:'Aurora'}),/denied/);
});
test('checkpoint comparison only returns evidence and cannot authorize replay',async()=>{
 const local=[{id:entries[0].id,state:'paused',revision:1,updated:1000,steps:[{state:'uncertain'}]}];
 const f=await fixture('mission',selectMissionCheckpoint(local).payload);
 const a=await reviewCloudCheckpoint({...f.options,kind:'mission',localSnapshot:()=>local});assert.equal(a.status,'matches_local');assert.equal(a.resumeAuthorized,false);
 const b=await reviewCloudCheckpoint({...f.options,kind:'mission',localSnapshot:()=>[]});assert.equal(b.status,'review_required');assert.equal(b.resumeAuthorized,false);
});
test('local embedding is loopback only, validates vector identity, rejects revocation',async()=>{
 let allow=true;const embed=createLocalCloudEmbedder({model:'multilingual-e5-small',authorize:()=>allow,fetcher:async(url,opt)=>{assert.equal(url,'http://127.0.0.1:9931/v1/embeddings');assert.equal(opt.redirect,'error');assert.deepEqual(JSON.parse(opt.body).input,['query: stock','passage: inventário']);return Response.json({data:[{index:1,embedding:[1,0]},{index:0,embedding:[1,0]}]});}});
 assert.deepEqual(await embed(['stock','inventário']),[[1,0],[1,0]]);allow=false;await assert.rejects(embed(['stock','inventário']),/denied/);
});

test('cache refreshes only in background, searches without Worker requests, drops edited entries and expires',async()=>{
 const f=await fixture('memory',selectBackupSnapshot(snapshot()).payload);
 let now=1000,idle=false,local=snapshot(),allowed=true;
 const c=createCloudRecallCache({...f.options,clock:()=>now,maxAgeMs:1000,authorize:()=>allowed,backgroundAllowed:()=>idle,localSnapshot:()=>local});
 assert.equal((await c.refresh()).status,'busy');assert.equal(f.requests(),0);
 assert.equal((await c.search({query:'Aurora',allowed:()=>true})).matches.length,0);
 idle=true;assert.equal((await c.refresh()).status,'verified');assert.equal(f.requests(),1);
 idle=false;
 assert.equal((await c.search({query:'Aurora',allowed:()=>true})).matches.length,1);
 local={retentionDays:0,entries:[entries[0]]};
 assert.equal((await c.search({query:'Aurora',allowed:()=>true})).matches.length,0);
 assert.equal((await c.search({query:'minimalistas',allowed:()=>true})).matches.length,1);
 assert.equal(f.requests(),1);
 now+=1000;assert.equal(c.available(),false);
 idle=true;assert.equal((await c.refresh()).status,'verified');allowed=false;
 assert.equal(c.available(),false);
});
test('actual Normal and Live glue consumes the same optional recall cache and packages dependencies',()=>{
 const glue=readFileSync(new URL('../../desktop-redesign/native/releases/1.0.0/mission-sidekick.inc',import.meta.url),'utf8');
 const apply=readFileSync(new URL('../../desktop-redesign/native/releases/1.0.0/apply-mission-engine.mjs',import.meta.url),'utf8');
 assert.match(glue,/ALEC_CLOUD_RECALL_ENABLED/);
 assert.equal(glue.match(/await alecCloudRecallContext\(query,permitted\)/g)?.length,2);
 assert.match(glue,/await alecCloudRecall\(\)\.refresh\(\)/);
 assert.match(apply,/recall-cache\.mjs/);
});
