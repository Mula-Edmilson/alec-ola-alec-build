import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createDurableOutbox} from '../src/outbox.mjs';
const sample={kind:'memory',id:'test1',baseRevision:0,ciphertext:'v1.'+'A'.repeat(16)+'.'+'B'.repeat(24),deleted:false,expiresAt:null};
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'alec-outbox-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'outbox.json');let now=1000,allowed=true,mode='offline',sent=[];
 const client={submit:async m=>{sent.push(structuredClone(m));if(mode==='offline')throw Error('offline');if(mode==='conflict')throw Object.assign(Error('conflict'),{status:409});return {kind:m.kind,record_id:m.id,revision:m.baseRevision+1,deleted:Number(m.deleted),seq:1};}};
 return {file,open:()=>createDurableOutbox({file,client,clock:()=>now,authorize:()=>allowed}),advance:ms=>now+=ms,allow:v=>allowed=v,mode:v=>mode=v,sent};
}
test('restart reuses the sealed mutation and acknowledges only verified receipt',async t=>{
 const f=setup(t),a=f.open();assert.deepEqual(a.enqueue(sample),{queued:true,reused:false});
 assert.deepEqual(a.enqueue(sample),{queued:true,reused:true});
 assert.throws(()=>a.enqueue({...sample,ciphertext:sample.ciphertext+'C'}),/record_pending/);
 assert.equal((await a.flushOne()).status,'unverified');assert.equal(f.open().status()[0].attempts,1);
 assert.equal((await f.open().flushOne()).status,'idle');
 f.advance(60000);f.mode('ok');assert.equal((await f.open().flushOne()).status,'acknowledged');
 assert.deepEqual(f.sent,[sample,sample]);assert.deepEqual(f.open().status(),[]);
});
test('conflict retained, no blind retry and denied authority never submits',async t=>{
 const f=setup(t),a=f.open();a.enqueue(sample);f.mode('conflict');
 assert.equal((await a.flushOne()).status,'conflict');f.advance(3600000);
 assert.equal((await f.open().flushOne()).status,'idle');assert.equal(f.open().status()[0].status,'conflict');
 f.allow(false);await assert.rejects(a.flushOne(),/not_authorized/);assert.equal(f.sent.length,1);
});
test('plaintext refused and corrupt file preserved',t=>{
 const f=setup(t),a=f.open();assert.throws(()=>a.enqueue({...sample,ciphertext:'raw'}),/invalid_sealed_mutation/);
 a.enqueue(sample);writeFileSync(f.file,'corrupt');assert.throws(()=>a.status());assert.equal(readFileSync(f.file,'utf8'),'corrupt');
});
