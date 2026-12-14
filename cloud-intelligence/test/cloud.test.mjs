import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import worker,{normalizeMutation} from '../src/worker.mjs';
import {encryptRecord,decryptRecord,createCloudClient,rankSemantic} from '../src/client.mjs';
const keyBytes=randomBytes(32);
const sample={kind:'memory',id:'test:1',revision:1,payload:{text:'synthetic test only'},keyBytes};

test('AES-GCM round trip binds record type, id and revision',async()=>{
 const ciphertext=await encryptRecord(sample);
 assert.notEqual(ciphertext,JSON.stringify(sample.payload));
 assert.deepEqual(await decryptRecord({...sample,ciphertext}),sample.payload);
 await assert.rejects(decryptRecord({...sample,ciphertext,revision:2}));
 await assert.rejects(decryptRecord({...sample,ciphertext,id:'different'}));
 await assert.rejects(decryptRecord({...sample,ciphertext,keyBytes:randomBytes(32)}));
});
test('fresh encryption uses random IV',async()=>{
 assert.notEqual(await encryptRecord(sample),await encryptRecord(sample));
});
test('worker rejects plaintext, unsafe ids, unrecognized actions and tombstone payloads',()=>{
 const v={kind:'memory',id:'test:1',baseRevision:0,deleted:false,ciphertext:'v1.'+'A'.repeat(16)+'.'+'B'.repeat(24),expiresAt:null};
 assert.equal(normalizeMutation(v,1000).id,'test:1');
 for(const bad of [{ciphertext:'plaintext'},{kind:'shell'},{id:'..'},{id:'../x'},{baseRevision:-1},{command:'run'},{deleted:true},{expiresAt:31537001}]){
   assert.throws(()=>normalizeMutation({...v,...bad},1000),/invalid_mutation/);
 }
 assert.equal(normalizeMutation({...v,baseRevision:1,deleted:true,ciphertext:null},1000).deleted,true);
});
test('cloud API is disabled by default and denies missing credentials',async()=>{
 assert.equal((await worker.fetch(new Request('https://test.invalid/'),{})).status,503);
 assert.equal((await worker.fetch(new Request('https://test.invalid/'),{ALEC_CLOUD_ENABLED:'1',DB:{}})).status,401);
});
test('host permission denied before network or credential acquisition',async()=>{
 let fetched=false;
 const client=createCloudClient({endpoint:'https://test.invalid/',getToken:()=>{throw Error('credential should not be read')},getKey:()=>keyBytes,fetcher:()=>{fetched=true;throw Error('unexpected network')}});
 await assert.rejects(client.read('memory','test:1'),/cloud_not_authorized/);
 assert.equal(fetched,false);
});
test('client encrypts before transport, pins origin and validates mutation receipt',async()=>{
 let sent;
 const client=createCloudClient({
  endpoint:'https://test.invalid/',enabled:()=>true,authorize:()=>true,
  getToken:()=> 'a'.repeat(64),getKey:()=>keyBytes,
  fetcher:async(url,opts)=>{
   assert.equal(url,'https://test.invalid/v1/records');
   assert.equal(opts.redirect,'error');
   sent=JSON.parse(opts.body);
   assert.ok(!opts.body.includes('synthetic test only'));
   return Response.json({receipt:{kind:'memory',record_id:'test:1',revision:1,deleted:0,seq:1}});
  }
 });
 const sealed=await client.seal({kind:'memory',id:'test:1',baseRevision:0,payload:sample.payload});
 assert.equal((await client.submit(sealed)).revision,1);
 assert.deepEqual(sent,sealed);
});
test('client refuses receipt for wrong record and fails closed after revocation',async()=>{
 let allowed=true;
 const client=createCloudClient({
  endpoint:'https://test.invalid/',enabled:()=>true,authorize:()=>allowed,
  getToken:()=> 'a'.repeat(64),getKey:()=>keyBytes,
  fetcher:async()=>Response.json({receipt:{kind:'memory',record_id:'other',revision:1,deleted:0,seq:1}})
 });
 const sealed=await client.seal({kind:'memory',id:'test:1',baseRevision:0,payload:sample.payload});
 await assert.rejects(client.submit(sealed),/cloud_receipt_unverified/);
 allowed=false;
 await assert.rejects(client.submit(sealed),/cloud_not_authorized/);
});
test('same-model semantic vectors rank by cosine and omit invalid vectors',()=>{
 assert.deepEqual(rankSemantic([1,0],[{id:'a',vector:[0,1]},{id:'b',vector:[1,0]},{id:'c',vector:[-1,0]},{id:'d',vector:[0,0]},{id:'e',vector:[1]}]).map(x=>x.id),['b','a','c']);
 assert.deepEqual(rankSemantic([0,0],[]),[]);
});
